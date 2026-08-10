import PaymentModel from '../models/paymentModel.js';
import OrderModel from '../models/orderModel.js';
import { initiateSTKPush, parseCallbackMetadata, querySTKPushStatus } from './mpesaService.js';
// Channel-aware delivery with an email rescue — shared with bookings so both
// flows reach Safaricom customers. Payment notices used to be SMS-only.
import { notifyClient } from './notificationService.js';
import UserModel from '../models/userModel.js';
import { db } from '../config/database.js';
import { ValidationError, NotFoundError, AuthorizationError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';

/**
 * Apply a successful payment to its order: balance, payment status, order
 * status, timeline entry and client notification.
 *
 * SHARED by the M-Pesa callback and by manually recorded payments (bank
 * transfer, cheque, cash). Both channels must behave identically — the client
 * accepts all of them, so a balance that only updates for M-Pesa would be
 * permanently wrong.
 *
 * 🔴 FIXES A STATE-MACHINE BUG. The previous inline version did:
 *      status: newPaymentStatus === 'paid_in_full' ? 'confirmed' : order.status
 * which forced ANY fully-paid order back to 'confirmed', bypassing
 * VALID_TRANSITIONS because it writes through OrderModel.update directly. Under
 * the client's model — 40% deposit, balance paid in stages — the final payment
 * arrives during 'fabrication' or 'ready', so this would have dragged orders
 * BACKWARDS in the pipeline during normal operation.
 *
 * Correct rule: a payment only ever advances 'quoted' → 'confirmed', and only
 * once the required deposit has been met. Later stages are driven by staff.
 *
 * @param {Object} args
 * @param {string} args.orderId
 * @param {number|string} args.amountKes - amount of THIS payment
 * @param {string} args.reference - human-readable reference for the timeline
 * @returns {Promise<{paidAmount:number,paymentStatus:string,orderStatus:string}|null>}
 */
const applyPaymentToOrder = async ({ orderId, amountKes, reference }) => {
  const amount = parseFloat(amountKes);

  // 🔴 EVERYTHING THAT TOUCHES THE BALANCE HAPPENS INSIDE ONE TRANSACTION,
  // AND THE ORDER ROW IS LOCKED FIRST.
  //
  // This used to read the order, add the amount in JavaScript, and write the
  // total back. Two payments applied at the same moment both read the same
  // starting figure and the second write overwrote the first — the customer
  // paid twice and the business recorded once. A lost update here is lost
  // revenue, and nothing in the app would ever have revealed it.
  //
  // `forUpdate()` takes a row-level lock, so a second concurrent application
  // waits here instead of racing, and reads the balance the first one wrote.
  // The order update and the timeline event commit together or not at all —
  // previously the event could be written while the balance update failed.
  //
  // The customer notification is deliberately OUTSIDE this block: it is not
  // part of the money, it must not hold a database lock open on a network
  // call, and it must never fire for a transaction that later rolls back.
  const outcome = await db.transaction(async (trx) => {
    const order = await trx('orders').where({ id: orderId }).forUpdate().first();
    if (!order) {
      logger.error('Payment applied to a missing order', { orderId });
      return null;
    }

    const previousPaid = parseFloat(order.paid_amount_kes || 0);
    const newPaidAmount = previousPaid + amount;
    const totalPrice = parseFloat(order.total_price_kes);

    const depositRequired = depositRequiredFor(order, totalPrice);
    const paymentStatus = derivePaymentStatus(newPaidAmount, totalPrice, depositRequired);

    // Only ever a forward move, and only out of 'quoted'.
    const depositMet = newPaidAmount >= depositRequired;
    const orderStatus =
      order.status === 'quoted' && depositMet ? 'confirmed' : order.status;

    await trx('orders')
      .where({ id: orderId })
      .update({
        paid_amount_kes: newPaidAmount,
        payment_status: paymentStatus,
        status: orderStatus,
        updated_at: trx.fn.now()
      });

    // Written inside the transaction, on the SAME locked row, so the balance
    // and the audit trail that explains it can never disagree.
    const balance = Math.max(0, totalPrice - newPaidAmount);
    let description = `${reference}. Paid to date: KES ${newPaidAmount.toLocaleString()} of KES ${totalPrice.toLocaleString()}.`;
    description += balance > 0 ? ` Balance: KES ${balance.toLocaleString()}.` : ' Fully paid.';
    if (orderStatus !== order.status) {
      description += ' Deposit received — order confirmed, fabrication begins soon.';
    }

    await OrderModel.addEvent(
      {
        order_id: order.id,
        title: `Payment received: KES ${amount.toLocaleString()}`,
        description,
        occurred_at: new Date()
      },
      trx
    );

    return { order, newPaidAmount, totalPrice, paymentStatus, orderStatus, balance };
  });

  if (!outcome) return null;

  const { order, newPaidAmount, paymentStatus, orderStatus, balance } = outcome;

  const client = await UserModel.findById(order.client_id);
  if (client) {
    const msg =
      `The Olan Alum-int Ltd: Ksh ${amount.toLocaleString()} payment received for Order ` +
      `${order.reference_number}. ` +
      (balance > 0
        ? `Balance: Ksh ${balance.toLocaleString()}.`
        : 'Fully paid — thank you.');

    // Channel-aware, with an email rescue. This used to call sendSMS directly,
    // so Safaricom customers were never told their money had been received.
    notifyClient({
      user: client,
      contactMethod: client.notification_preference || 'sms',
      subject: `Payment received — ${order.reference_number}`,
      heading: 'We have received your payment',
      text: msg
    }).catch((err) => {
      logger.error('Payment confirmation notification failed (non-blocking)', {
        error: err.message
      });
    });
  }

  logger.info('Payment applied to order', {
    orderId: order.id,
    amount,
    paidAmount: newPaidAmount,
    paymentStatus,
    orderStatus,
    balance
  });

  return { paidAmount: newPaidAmount, paymentStatus, orderStatus };
};

/**
 * Derive an order's payment_status from what has actually been received.
 *
 * Single source of truth, used when applying AND when reversing a payment, so
 * the two can never disagree.
 *
 * 'deposit_received' means the deposit really has been received. Previously any
 * non-zero amount was labelled that way, so KES 5 against a KES 20 deposit
 * displayed as "Deposit Paid" — see migration 19.
 *
 * @param {number} paid - total received
 * @param {number} total - order total
 * @param {number} depositRequired - deposit needed before work begins
 */
const derivePaymentStatus = (paid, total, depositRequired) => {
  if (paid >= total) return 'paid_in_full';
  if (depositRequired > 0 && paid >= depositRequired) return 'deposit_received';
  if (paid > 0) return 'partially_paid';
  return 'unpaid';
};

/**
 * The deposit an order requires before work begins. Falls back to 40% when it
 * was never set explicitly (older orders, or ones created before pricing).
 */
const depositRequiredFor = (order, totalPrice) =>
  order.deposit_amount ? parseFloat(order.deposit_amount) : Math.round(totalPrice * 0.4);

// Opportunistic reconciliation of orphaned payments.
//
// A payment whose callback never arrives, and whose customer closed the tab
// before the poll resolved it, is real money with no record against the order.
// Run from a normal admin request path rather than a cron job — Render's free
// tier spins the service down and scheduled work may never fire, the same
// reasoning as the booking slot horizon and the auth-row pruning.
/**
 * M-Pesa result codes that mean the payment is FINALLY dead, so polling can
 * stop. Anything else — including "transaction is being processed" and DS
 * timeouts — means Safaricom has no verdict yet and the customer may still be
 * entering their PIN.
 *
 *   1032  Request cancelled by user
 *      1  Insufficient balance
 *   2001  Wrong PIN / invalid initiator
 *   1019  Transaction expired
 */
const TERMINAL_FAILURE_CODES = [1032, 1, 2001, 1019];

const RECONCILE_INTERVAL_MS = 10 * 60 * 1000; // at most every 10 minutes
let lastReconcileAt = 0;

const PaymentService = {
  /**
   * Initiate M-Pesa STK Push for an order payment.
   *
   * @param {string} orderId - Order UUID
   * @param {number} amountKes - Payment amount in KES
   * @param {string} phoneNumber - Client phone number (+254XXXXXXXXX)
   * @param {string} clientId - Authenticated user's UUID
   * @returns {Promise<Object>} STK Push result
   */
  initiatePayment: async (orderId, amountKes, phoneNumber, clientId) => {
    // Verify order exists and belongs to client
    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }
    if (order.client_id !== clientId) {
      throw new ValidationError('You can only pay for your own orders');
    }

    // Validate amount
    if (amountKes <= 0) {
      throw new ValidationError('Amount must be greater than 0');
    }

    const remaining = parseFloat(order.total_price_kes) - parseFloat(order.paid_amount_kes);
    if (amountKes > remaining) {
      throw new ValidationError(
        `Amount exceeds remaining balance of KES ${remaining.toLocaleString()}`
      );
    }

    // Determine payment type
    let paymentType = 'full';
    if (parseFloat(order.paid_amount_kes) === 0 && amountKes < parseFloat(order.total_price_kes)) {
      paymentType = 'deposit';
    } else if (parseFloat(order.paid_amount_kes) > 0) {
      paymentType = 'final';
    }

    // Create pending payment record
    const payment = await PaymentModel.create({
      order_id: orderId,
      amount_kes: amountKes,
      method: 'mpesa',
      payment_type: paymentType,
      status: 'pending',
      mpesa_phone: phoneNumber
    });

    // Initiate STK Push
    const stkResult = await initiateSTKPush(
      phoneNumber,
      amountKes,
      order.reference_number,
      `Payment for order ${order.reference_number}`
    );

    if (stkResult.success) {
      // Store the checkout request ID for callback matching
      await PaymentModel.update(payment.id, {
        mpesa_checkout_request_id: stkResult.checkoutRequestId
      });

      logger.info('Payment STK Push initiated', {
        paymentId: payment.id,
        orderId,
        amount: amountKes,
        checkoutRequestId: stkResult.checkoutRequestId
      });

      return {
        success: true,
        data: {
          checkout_request_id: stkResult.checkoutRequestId,
          message: stkResult.message,
          expires_in_seconds: 120
        }
      };
    }

    // STK Push failed — mark payment as failed
    await PaymentModel.update(payment.id, { status: 'failed' });
    throw new ValidationError(stkResult.message || 'Payment initiation failed');
  },

  /**
   * Get payment status by checkout request ID.
   * Used by frontend to poll after STK Push until callback resolves.
   *
   * @param {string} checkoutRequestId - M-Pesa CheckoutRequestID
   * @param {string} clientId - Authenticated user's UUID (ownership check)
   * @returns {Promise<Object>} Payment status
   */
  getPaymentStatus: async (checkoutRequestId, clientId) => {
    const payment = await PaymentModel.findByCheckoutRequestId(checkoutRequestId);
    if (!payment) {
      throw new NotFoundError('Payment not found');
    }

    // Verify ownership through the order (payments table references orders, not clients directly)
    if (payment.order_id) {
      const order = await OrderModel.findById(payment.order_id);
      if (order && order.client_id !== clientId) {
        throw new AuthorizationError('You can only check your own payments');
      }
    }

    let current = payment;

    // 🔴 DO NOT rely on the callback alone.
    //
    // This used to return the stored row and nothing more. If Safaricom's
    // callback never arrived — common in sandbox, and possible in production
    // whenever the callback URL is unreachable or Render is asleep — the row
    // stayed 'pending' forever. The customer was debited, the frontend polled
    // until it timed out, and the order was never credited. Real money in, no
    // record of it.
    //
    // So when the row is still pending, ASK Safaricom directly. This makes
    // payment confirmation self-correcting: the poll the frontend already
    // performs now reconciles the payment by itself.
    if (payment.status === 'pending') {
      try {
        const query = await querySTKPushStatus(checkoutRequestId);

        // ResultCode 0 = the customer completed the payment
        if (query?.resultCode === '0' || query?.resultCode === 0) {
          logger.warn('Payment confirmed by direct query — callback never arrived', {
            checkoutRequestId,
            paymentId: payment.id
          });

          // Claim atomically. If the callback landed in the same instant,
          // it wins and this returns null — we must NOT credit again.
          const claimed = await PaymentModel.markSuccessIfPending(payment.id, {
            mpesa_result_code: '0',
            mpesa_result_description: query.resultDesc || 'Confirmed via status query',
            paid_at: new Date()
          });

          if (claimed) {
            await applyPaymentToOrder({
              orderId: payment.order_id,
              amountKes: payment.amount_kes,
              reference: `M-Pesa (confirmed by status query)`
            });
          } else {
            logger.info('Status query lost the race — already credited elsewhere', {
              paymentId: payment.id
            });
          }

          current = await PaymentModel.findById(payment.id);
        } else if (TERMINAL_FAILURE_CODES.includes(Number(query?.resultCode))) {
          // Only a KNOWN, FINAL failure ends the payment here.
          //
          // 🔴 This previously failed on ANY non-zero code. While the customer
          // is still reading the prompt on their handset, Safaricom's query
          // returns a non-terminal code ("the transaction is being processed",
          // or a DS timeout) — so the FIRST poll, three seconds after the push,
          // marked the payment failed. The customer had about five seconds to
          // enter a PIN before the app gave up on them.
          //
          // Anything not in this list means "no verdict yet": leave it pending
          // and let the 90-second countdown run. Same principle as the
          // reconciliation path — never guess about money.
          await PaymentModel.update(payment.id, {
            status: 'failed',
            mpesa_result_code: String(query.resultCode),
            mpesa_result_description: query.resultDesc || 'Failed per status query'
          });
          current = await PaymentModel.findById(payment.id);
        } else if (query?.resultCode !== undefined && query?.resultCode !== null) {
          logger.info('STK still in flight — no verdict yet, continuing to poll', {
            checkoutRequestId,
            resultCode: query.resultCode,
            resultDesc: query.resultDesc
          });
        }
      } catch (err) {
        // Never fail the status check because the query failed; the caller just
        // keeps polling and the callback may still arrive.
        logger.error('STK status query failed (non-blocking)', {
          checkoutRequestId,
          error: err.message
        });
      }
    }

    return {
      success: true,
      data: {
        id: current.id,
        status: current.status,
        amount_kes: parseFloat(current.amount_kes),
        payment_type: current.payment_type,
        mpesa_receipt: current.transaction_id || null,
        created_at: current.created_at,
        updated_at: current.updated_at
      }
    };
  },

  /**
   * Process M-Pesa callback webhook from Safaricom.
   * Idempotent: duplicate callbacks are safely ignored.
   *
   * @param {Object} callbackBody - Safaricom stkCallback payload
   * @returns {Promise<Object>} Processing result
   */
  processCallback: async (callbackBody) => {
    const stkCallback = callbackBody?.Body?.stkCallback;
    if (!stkCallback) {
      throw new ValidationError('Invalid callback payload');
    }

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = stkCallback;

    // Find the payment record by checkout request ID
    const payment = await PaymentModel.findByCheckoutRequestId(CheckoutRequestID);
    if (!payment) {
      logger.warn('M-Pesa callback for unknown checkout request', { CheckoutRequestID });
      return { result_code: 0 }; // Acknowledge to prevent retries
    }

    // Idempotency: skip if already processed
    if (payment.status !== 'pending') {
      logger.info('M-Pesa callback already processed', {
        paymentId: payment.id,
        currentStatus: payment.status
      });
      return { result_code: 0 };
    }

    if (ResultCode === 0) {
      // Payment successful
      const metadata = parseCallbackMetadata(CallbackMetadata?.Item);

      // The `payment.status !== 'pending'` check above is necessary but NOT
      // sufficient — it is a check-then-act, and the customer's browser may be
      // polling this same payment right now. Claim it in the database.
      const claimed = await PaymentModel.markSuccessIfPending(payment.id, {
        transaction_id: metadata.mpesaReceipt,
        mpesa_result_code: '0',
        mpesa_result_description: ResultDesc,
        paid_at: new Date()
      });

      if (!claimed) {
        logger.info('Callback lost the race — payment already credited', {
          paymentId: payment.id
        });
        return { result_code: 0 };
      }

      // Apply to the order using the SAME logic as manually recorded payments,
      // so the two channels can never drift apart.
      const result = await applyPaymentToOrder({
        orderId: payment.order_id,
        amountKes: payment.amount_kes,
        reference: `M-Pesa receipt: ${metadata.mpesaReceipt || 'N/A'}`
      });

      logger.info('M-Pesa payment processed successfully', {
        paymentId: payment.id,
        orderId: payment.order_id,
        amount: payment.amount_kes,
        receipt: metadata.mpesaReceipt,
        newPaymentStatus: result?.paymentStatus
      });
    } else {
      // Payment failed or cancelled
      await PaymentModel.update(payment.id, {
        status: 'failed',
        mpesa_result_code: ResultCode.toString(),
        mpesa_result_description: ResultDesc
      });

      logger.warn('M-Pesa payment failed', {
        paymentId: payment.id,
        resultCode: ResultCode,
        resultDesc: ResultDesc
      });
    }

    return { result_code: 0 };
  },

  /**
   * Record a payment received OUTSIDE the app — bank transfer, cheque or cash.
   *
   * The client accepts M-Pesa, bank deposits, cheques and paybill. Only M-Pesa
   * flowed through the system before this, so any other method left the order's
   * balance permanently wrong. Staff now record them here and the order updates
   * exactly as it would for M-Pesa.
   *
   * Cheques are recorded when received; if one bounces, record a correcting
   * entry rather than editing history.
   *
   * @param {Object} input
   * @param {string} input.order_id
   * @param {number} input.amount_kes
   * @param {'bank_transfer'|'cheque'|'cash'} input.method
   * @param {string} [input.reference] - bank ref, cheque number, receipt number
   * @param {string} [input.paid_at] - ISO date; defaults to now
   * @returns {Promise<Object>}
   */
  recordManualPayment: async ({ order_id, amount_kes, method, reference, paid_at }) => {
    const order = await OrderModel.findById(order_id);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    if (order.status === 'cancelled') {
      throw new ValidationError('Cannot record a payment against a cancelled order');
    }

    const totalPrice = parseFloat(order.total_price_kes);
    const alreadyPaid = parseFloat(order.paid_amount_kes || 0);
    const amount = parseFloat(amount_kes);

    if (alreadyPaid + amount > totalPrice) {
      throw new ValidationError(
        `That would overpay the order. Total is KES ${totalPrice.toLocaleString()}, ` +
          `already paid KES ${alreadyPaid.toLocaleString()}, ` +
          `so at most KES ${(totalPrice - alreadyPaid).toLocaleString()} can be recorded.`
      );
    }

    // Classify using the SAME vocabulary as the STK push path above
    // ('full' | 'deposit' | 'final') rather than inventing a new term.
    let paymentType = 'full';
    if (alreadyPaid === 0 && amount < totalPrice) {
      paymentType = 'deposit';
    } else if (alreadyPaid > 0) {
      paymentType = 'final';
    }

    const payment = await PaymentModel.create({
      order_id,
      amount_kes: amount,
      method,
      transaction_id: reference || null,
      payment_type: paymentType,
      status: 'success',
      paid_at: paid_at ? new Date(paid_at) : new Date()
    });

    const methodLabels = {
      bank_transfer: 'Bank transfer',
      cheque: 'Cheque',
      cash: 'Cash',
      // 'mpesa' recorded HERE means the customer paid the bank paybill directly
      // rather than through the in-app prompt. Without this entry the raw value
      // 'mpesa' was shown in the payment history, and since paybill deposits are
      // the main route until Safaricom go-live, that label is seen constantly.
      mpesa: 'M-Pesa paybill'
    };
    const label = methodLabels[method] || method;

    const applied = await applyPaymentToOrder({
      orderId: order_id,
      amountKes: amount,
      reference: reference ? `${label} (${reference})` : label
    });

    logger.info('Manual payment recorded', {
      orderId: order_id,
      paymentId: payment.id,
      method,
      amount,
      paymentType
    });

    return {
      success: true,
      data: {
        payment_id: payment.id,
        order_id,
        amount_kes: amount,
        method,
        payment_type: paymentType,
        paid_amount_kes: applied?.paidAmount ?? alreadyPaid + amount,
        payment_status: applied?.paymentStatus,
        order_status: applied?.orderStatus,
        balance_kes: Math.max(0, totalPrice - (applied?.paidAmount ?? alreadyPaid + amount))
      }
    };
  },

  /**
   * Process expired/abandoned STK Push payments.
   * Called by cron job to clean up pending payments that never received a callback.
   *
   * STK Push prompts expire after 2 minutes on the user's phone.
   * We give a 5-minute grace period before marking as cancelled.
   *
   * @returns {Promise<Object>} Processing summary
   */
  /**
   * Reverse a successful payment: a bounced cheque, a disputed transaction, an
   * M-Pesa reversal, or a mistaken entry.
   *
   * WHY THIS EXISTS: paid_amount_kes could only ever increase, and amount_kes
   * has a `> 0` CHECK constraint, so a negative correcting entry was impossible.
   * There was no way to undo a payment at all. A bounced cheque would have left
   * the order permanently showing money the business never received.
   *
   * The payment record is NOT deleted — it is marked 'reversed' so the audit
   * trail survives. The order's paid amount and payment status are recalculated
   * from scratch rather than adjusted, so they cannot drift.
   *
   * The order's PIPELINE status is deliberately left alone: if fabrication has
   * begun, a bounced cheque is a commercial problem, not a reason for software
   * to un-manufacture something. Staff decide whether to move it back.
   *
   * ⚠️ THIS IS BOOKKEEPING, NOT A REFUND. It moves no money and calls no payment
   * API. Deliberately so: M-Pesa funds paid into a till CANNOT be reversed by
   * the business — the customer must contact Safaricom, who verify with the till
   * holder, and it is often refused. Safaricom also does not notify this app
   * when it reverses a transaction, so such reversals must be recorded here by
   * hand once the business learns of them.
   *
   * @param {string} paymentId
   * @param {string} reason - why it was reversed (required, for the audit trail)
   */
  reversePayment: async (paymentId, reason) => {
    const payment = await PaymentModel.findById(paymentId);
    if (!payment) {
      throw new NotFoundError('Payment not found');
    }

    if (payment.status !== 'success') {
      throw new ValidationError(
        `Only a successful payment can be reversed. This one is '${payment.status}'.`
      );
    }

    await PaymentModel.update(paymentId, {
      status: 'reversed',
      mpesa_result_description: `REVERSED: ${reason}`
    });

    const amount = parseFloat(payment.amount_kes);

    // Reversal takes the SAME row lock as applying a payment. Both write
    // orders.paid_amount_kes, so without a shared lock a reversal and an
    // incoming payment can interleave and one silently overwrites the other —
    // exactly the divergence hard rule #10 exists to prevent.
    const reversal = await db.transaction(async (trx) => {
      const order = await trx('orders').where({ id: payment.order_id }).forUpdate().first();
      if (!order) {
        logger.error('Reversed a payment whose order is missing', { paymentId });
        return null;
      }

      // Recalculate from the surviving successful payments rather than subtracting,
      // so the total can never drift out of step with the payment records.
      // Read inside the lock, or the sum can be stale before it is written.
      const successful = await trx('payments')
        .where({ order_id: order.id, status: 'success' })
        .sum({ total: 'amount_kes' })
        .first();

      const paidAmount = parseFloat(successful?.total || 0);
      const totalPrice = parseFloat(order.total_price_kes);

      const paymentStatus = derivePaymentStatus(
        paidAmount,
        totalPrice,
        depositRequiredFor(order, totalPrice)
      );

      await trx('orders')
        .where({ id: order.id })
        .update({
          paid_amount_kes: paidAmount,
          payment_status: paymentStatus,
          updated_at: trx.fn.now()
        });

      await OrderModel.addEvent(
        {
          order_id: order.id,
          title: `Payment reversed: KES ${amount.toLocaleString()}`,
          description:
            `${reason}. Paid to date is now KES ${paidAmount.toLocaleString()} of ` +
            `KES ${totalPrice.toLocaleString()}. ` +
            `Outstanding: KES ${Math.max(0, totalPrice - paidAmount).toLocaleString()}.`,
          occurred_at: new Date()
        },
        trx
      );

      return { order, paidAmount, totalPrice, paymentStatus };
    });

    if (!reversal) {
      return { success: true, data: { payment_id: paymentId, status: 'reversed' } };
    }

    const { order, paidAmount, totalPrice, paymentStatus } = reversal;

    const client = await UserModel.findById(order.client_id);
    if (client) {
      const msg =
        `The Olan Alum-int Ltd: a payment of Ksh ${amount.toLocaleString()} on Order ` +
        `${order.reference_number} has been reversed. Outstanding: Ksh ` +
        `${Math.max(0, totalPrice - paidAmount).toLocaleString()}. Call 0712916504 with any questions.`;

      notifyClient({
        user: client,
        contactMethod: client.notification_preference || 'sms',
        subject: `Payment reversed — ${order.reference_number}`,
        heading: 'A payment on your order has been reversed',
        text: msg
      }).catch((err) => {
        logger.error('Reversal notification failed (non-blocking)', { error: err.message });
      });
    }

    logger.warn('Payment reversed', {
      paymentId,
      orderId: order.id,
      amount,
      reason,
      paidAmount,
      paymentStatus
    });

    return {
      success: true,
      data: {
        payment_id: paymentId,
        status: 'reversed',
        order_id: order.id,
        paid_amount_kes: paidAmount,
        payment_status: paymentStatus,
        balance_kes: Math.max(0, totalPrice - paidAmount)
      }
    };
  },

  /**
   * List payments for an order, so staff can see what to reverse.
   */
  listForOrder: async (orderId) => {
    const payments = await PaymentModel.findByOrderId(orderId);
    return {
      success: true,
      data: payments.map((p) => ({
        id: p.id,
        amount_kes: parseFloat(p.amount_kes),
        method: p.method,
        status: p.status,
        payment_type: p.payment_type,
        reference: p.transaction_id || null,
        note: p.mpesa_result_description || null,
        paid_at: p.paid_at,
        created_at: p.created_at
      }))
    };
  },

  /**
   * Fire-and-forget reconciliation, throttled. Safe to call on every admin
   * request. Never awaited, never throws — it must not slow or break the caller.
   */
  maybeReconcilePendingPayments: () => {
    if (Date.now() - lastReconcileAt < RECONCILE_INTERVAL_MS) return;
    lastReconcileAt = Date.now();

    PaymentService.processExpiredPayments()
      .then((summary) => {
        if (summary.recovered > 0 || summary.cancelled > 0) {
          logger.info('Opportunistic payment reconciliation ran', summary);
        }
      })
      .catch((err) => {
        logger.error('Payment reconciliation failed', { error: err.message });
      });
  },

  processExpiredPayments: async () => {
    const FIVE_MINUTES_AGO = new Date(Date.now() - 5 * 60 * 1000);

    // Find all pending payments older than 5 minutes
    const pendingPayments = await db('payments')
      .where({ status: 'pending' })
      .where('created_at', '<', FIVE_MINUTES_AGO)
      .select('id', 'mpesa_checkout_request_id', 'order_id', 'amount_kes');

    if (pendingPayments.length === 0) {
      return { processed: 0, cancelled: 0, errors: 0 };
    }

    let recovered = 0;
    let cancelled = 0;
    let unresolved = 0;
    let errors = 0;

    for (const payment of pendingPayments) {
      try {
        // Query Daraja API for the actual status
        const queryResult = await querySTKPushStatus(payment.mpesa_checkout_request_id);

        // 🔴 Safaricom returns ResultCode as a STRING ("0"), so the previous
        // `queryResult.resultCode !== 0` was true even for SUCCESSFUL payments
        // and marked them 'cancelled'. Combined with there being no success
        // branch at all, this endpoint would have written off real money that a
        // customer had actually paid. Normalise before comparing.
        const raw = queryResult?.resultCode;
        const code = raw === undefined || raw === null || raw === '' ? null : Number(raw);

        if (code === 0) {
          // The customer DID pay and no callback ever arrived. Credit it.
          const claimed = await PaymentModel.markSuccessIfPending(payment.id, {
            mpesa_result_code: '0',
            mpesa_result_description:
              queryResult.resultDesc || 'Recovered by reconciliation',
            paid_at: new Date()
          });

          if (!claimed) {
            logger.info('Reconciliation lost the race — already credited', {
              paymentId: payment.id
            });
            continue;
          }

          await applyPaymentToOrder({
            orderId: payment.order_id,
            amountKes: payment.amount_kes,
            reference: 'M-Pesa (recovered by reconciliation)'
          });

          logger.warn('Orphaned payment RECOVERED — money had been paid but never credited', {
            paymentId: payment.id,
            checkoutRequestId: payment.mpesa_checkout_request_id,
            amount: payment.amount_kes
          });

          recovered++;
        } else if (code !== null && Number.isFinite(code)) {
          // A definite failure: 1 cancelled by user, 2 insufficient funds, etc.
          await PaymentModel.update(payment.id, {
            status: 'cancelled',
            mpesa_result_code: String(code),
            mpesa_result_description: queryResult.resultDesc
          });

          logger.info('Expired payment cancelled', {
            paymentId: payment.id,
            checkoutRequestId: payment.mpesa_checkout_request_id,
            resultCode: code,
            resultDesc: queryResult.resultDesc
          });

          cancelled++;
        } else {
          // Safaricom gave no usable verdict. LEAVE IT PENDING — do not guess.
          logger.warn('Payment status still unresolved, left pending for review', {
            paymentId: payment.id,
            checkoutRequestId: payment.mpesa_checkout_request_id,
            queryResult
          });
          unresolved++;
        }
      } catch (error) {
        // 🔴 Previously this marked the payment 'cancelled' on any query error,
        // reasoning "callback likely lost". That silently writes off money the
        // customer may genuinely have paid. A failed query tells us NOTHING
        // about whether the payment succeeded — so leave it pending and retry
        // on the next run.
        logger.error('Payment status query failed, left pending for retry', {
          paymentId: payment.id,
          checkoutRequestId: payment.mpesa_checkout_request_id,
          error: error.message
        });

        errors++;
      }
    }

    logger.info('Expired payment processing complete', {
      total: pendingPayments.length,
      recovered,
      cancelled,
      unresolved,
      errors
    });

    return {
      processed: pendingPayments.length,
      recovered,
      cancelled,
      unresolved,
      errors
    };
  }
};

export default PaymentService;
