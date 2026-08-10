import { db } from '../config/database.js';

/**
 * Payment Model
 * Data access layer for payment transactions.
 */
const PaymentModel = {

  create: async (paymentData) => {
    const [payment] = await db('payments').insert(paymentData).returning('*');
    return payment;
  },

  findById: (id) => {
    return db('payments').where({ id }).first();
  },

  findByOrderId: (orderId) => {
    return db('payments')
      .where({ order_id: orderId })
      .orderBy('created_at', 'desc');
  },

  findByCheckoutRequestId: (checkoutRequestId) => {
    return db('payments')
      .where({ mpesa_checkout_request_id: checkoutRequestId })
      .first();
  },

  findByTransactionId: (transactionId) => {
    return db('payments')
      .where({ transaction_id: transactionId })
      .first();
  },

  update: async (id, updates) => {
    const [payment] = await db('payments')
      .where({ id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');
    return payment;
  },

  /**
   * Claim a pending payment and mark it successful — ATOMICALLY.
   *
   * 🔴 THIS IS WHAT STOPS A PAYMENT BEING CREDITED TWICE.
   *
   * A payment can be confirmed by three independent routes: Safaricom's
   * callback, the customer's browser polling for status, and the reconciliation
   * sweep when an admin opens Orders. That redundancy is deliberate — a lost
   * callback used to mean money debited with no record (audit #48).
   *
   * Each route previously guarded with `if (payment.status === 'pending')` and
   * then acted. That is a check-then-act race: the browser polls every 3
   * seconds for 90 seconds, and the callback typically lands inside that
   * window, so BOTH could read 'pending', both pass the guard, and both credit
   * the order. The customer's balance would fall by twice what they paid.
   *
   * Putting the condition in the WHERE clause makes the database the arbiter.
   * Exactly one caller can transition pending → success; every other caller
   * gets 0 rows back and must not apply anything.
   *
   * @returns {Promise<Object|null>} the claimed row, or null if already claimed
   */
  markSuccessIfPending: async (id, updates = {}) => {
    const rows = await db('payments')
      .where({ id, status: 'pending' })
      .update({
        ...updates,
        status: 'success',
        updated_at: db.fn.now()
      })
      .returning('*');

    // Empty array = another route got here first. NOT an error — it is the
    // redundancy working as designed.
    return rows[0] || null;
  }
};

export default PaymentModel;
