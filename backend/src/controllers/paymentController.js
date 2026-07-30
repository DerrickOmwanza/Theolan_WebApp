import Joi from 'joi';
import PaymentService from '../services/paymentService.js';
import { asyncHandler, ValidationError } from '../middlewares/errorHandler.js';
import { normalizePhone } from '../utils/auth.js';

const initiatePaymentSchema = Joi.object({
  order_id: Joi.string().uuid().required(),
  amount_kes: Joi.number().positive().required(),
  phone_number: Joi.string().trim().required()
});

/**
 * A payment received outside the app, recorded by staff.
 *
 * 'mpesa' IS permitted here: a customer may pay the paybill directly rather
 * than through the in-app STK push, and that still needs recording.
 */
const manualPaymentSchema = Joi.object({
  order_id: Joi.string().uuid().required().messages({
    'string.guid': 'A valid order is required'
  }),
  amount_kes: Joi.number().positive().required().messages({
    'number.positive': 'Amount must be greater than zero',
    'any.required': 'Amount is required'
  }),
  method: Joi.string().valid('bank_transfer', 'cheque', 'cash', 'mpesa').required().messages({
    'any.only': 'Method must be one of: bank transfer, cheque, cash, M-Pesa'
  }),
  reference: Joi.string().trim().max(255).allow('', null).optional(),
  paid_at: Joi.date().iso().max('now').optional().messages({
    'date.max': 'Payment date cannot be in the future'
  })
});

// A reason is REQUIRED. Reversing money without recording why would leave the
// audit trail useless when someone asks about it months later.
const reversePaymentSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'string.empty': 'A reason for the reversal is required',
    'any.required': 'A reason for the reversal is required',
    'string.min': 'Please give a slightly fuller reason'
  })
});

const validate = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
  if (error) {
    const details = error.details.map((d) => ({ field: d.context?.key, issue: d.message }));
    throw new ValidationError(error.details[0].message, details);
  }
  return value;
};

const PaymentController = {

  /**
   * POST /api/v1/payments/initiate-stk
   * Trigger M-Pesa STK Push for payment.
   * @access Private (client)
   */
  initiateSTK: asyncHandler(async (req, res) => {
    const { order_id, amount_kes, phone_number } = validate(initiatePaymentSchema, req.body);

    const normalizedPhone = normalizePhone(phone_number);
    if (!normalizedPhone) {
      throw new ValidationError('Invalid phone number format');
    }

    const result = await PaymentService.initiatePayment(
      order_id,
      amount_kes,
      normalizedPhone,
      req.user.id
    );
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/payments/status/:checkoutRequestId
   * Poll payment status after STK Push (frontend tracks payment progress).
   * @access Private (client)
   */
  getPaymentStatus: asyncHandler(async (req, res) => {
    const { checkoutRequestId } = req.params;
    const result = await PaymentService.getPaymentStatus(checkoutRequestId, req.user.id);
    res.status(200).json(result);
  }),

  /**
   * POST /api/v1/payments/mpesa-callback
   * Webhook for M-Pesa payment callback (Safaricom initiates).
   * @access Public (Safaricom server-to-server)
   */
  mpesaCallback: asyncHandler(async (req, res) => {
    const result = await PaymentService.processCallback(req.body);
    res.status(200).json({ success: true, ...result });
  }),

  /**
   * POST /api/v1/payments/admin/process-expired
   * Manually trigger processing of expired/abandoned STK Push payments.
   * @access Private (admin only)
   */
  /**
   * POST /api/v1/payments/manual
   * Record a bank transfer, cheque, cash or direct-paybill payment.
   */
  recordManualPayment: asyncHandler(async (req, res) => {
    const data = validate(manualPaymentSchema, req.body);
    const result = await PaymentService.recordManualPayment(data);
    res.status(201).json(result);
  }),

  /**
   * GET /api/v1/payments/order/:orderId
   * List payments recorded against an order (admin).
   */
  listForOrder: asyncHandler(async (req, res) => {
    const result = await PaymentService.listForOrder(req.params.orderId);
    res.status(200).json(result);
  }),

  /**
   * POST /api/v1/payments/:id/reverse
   * Reverse a successful payment — bounced cheque, dispute, M-Pesa reversal.
   */
  reversePayment: asyncHandler(async (req, res) => {
    const { reason } = validate(reversePaymentSchema, req.body);
    const result = await PaymentService.reversePayment(req.params.id, reason);
    res.status(200).json(result);
  }),

  processExpired: asyncHandler(async (req, res) => {
    const result = await PaymentService.processExpiredPayments();
    res.status(200).json({
      success: true,
      data: result,
      message: `Processed ${result.processed} expired payments (${result.cancelled} cancelled, ${result.errors} errors)`
    });
  })
};

export default PaymentController;
