import express from 'express';
import PaymentController from '../controllers/paymentController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

/**
 * @route   POST /api/v1/payments/initiate-stk
 * @desc    Trigger M-Pesa STK Push for payment
 * @access  Private (client)
 */
router.post('/initiate-stk', protect, PaymentController.initiateSTK);

/**
 * @route   GET /api/v1/payments/status/:checkoutRequestId
 * @desc    Poll payment status after STK Push (for frontend to track payment progress)
 * @access  Private (client)
 */
router.get('/status/:checkoutRequestId', protect, PaymentController.getPaymentStatus);

/**
 * @route   POST /api/v1/payments/mpesa-callback
 * @desc    Webhook for M-Pesa payment callback (Safaricom server-to-server)
 * @access  Public (no auth — Safaricom initiates)
 */
router.post('/mpesa-callback', PaymentController.mpesaCallback);

/**
 * @route   POST /api/v1/payments/admin/process-expired
 * @desc    Manually trigger processing of expired/abandoned STK Push payments
 * @access  Private (admin only)
 */
/**
 * @route   POST /api/v1/payments/manual
 * @desc    Record a payment received outside the app — bank transfer, cheque,
 *          cash, or a paybill payment made directly rather than via STK push.
 * @access  Private (admin only)
 */
router.post('/manual', protect, authorize('admin'), PaymentController.recordManualPayment);

/**
 * @route   GET /api/v1/payments/order/:orderId
 * @desc    List payments against an order
 * @access  Private (admin only)
 */
router.get('/order/:orderId', protect, authorize('admin'), PaymentController.listForOrder);

/**
 * @route   POST /api/v1/payments/:id/reverse
 * @desc    Reverse a successful payment (bounced cheque, dispute, reversal)
 * @access  Private (admin only)
 */
router.post('/:id/reverse', protect, authorize('admin'), PaymentController.reversePayment);

router.post('/admin/process-expired', protect, authorize('admin'), PaymentController.processExpired);

export { router as paymentRoutes };
export default router;
