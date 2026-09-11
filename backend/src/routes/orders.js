import express from 'express';
import OrderController from '../controllers/orderController.js';
import DocumentController from '../controllers/documentController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

/**
 * @route   POST /api/v1/orders
 * @desc    Create a new order
 * @access  Private (client)
 */
router.post('/', protect, OrderController.createOrder);

/**
 * @route   GET /api/v1/orders
 * @desc    List client's orders
 * @access  Private (client)
 * @query   status, limit, offset
 */
router.get('/', protect, OrderController.listOrders);

/**
 * @route   GET /api/v1/orders/admin
 * @desc    Admin lists all orders
 * @access  Private (admin only)
 */
router.get('/admin', protect, authorize('admin'), OrderController.adminListOrders);

/**
 * @route   PATCH /api/v1/orders/:id/pricing
 * @desc    Admin sets the official price after a site visit (deposit = 40%).
 *          Declared BEFORE '/:id' so the more specific path matches first.
 * @access  Private (admin only)
 */
router.patch('/:id/pricing', protect, authorize('admin'), OrderController.updateOrderPricing);

/**
 * @route   PATCH /api/v1/orders/:id/installation
 * @desc    Set the installation date and/or the technician fitting it
 * @access  Private (admin only)
 */
router.patch(
  '/:id/installation',
  protect,
  authorize('admin'),
  OrderController.scheduleInstallation
);

/**
 * @route   GET /api/v1/orders/:id/line-items
 * @desc    List the itemised table on an order (BL-27)
 * @access  Private (admin only)
 */
router.get('/:id/line-items', protect, authorize('admin'), DocumentController.listLineItems);

/**
 * @route   PUT /api/v1/orders/:id/line-items
 * @desc    Replace the itemised table on an order (full replace, not a
 *          partial update — matches the admin's one-form-one-save workflow)
 * @access  Private (admin only)
 */
router.put('/:id/line-items', protect, authorize('admin'), DocumentController.replaceLineItems);

/**
 * @route   POST /api/v1/orders/:id/documents
 * @desc    Generate a quotation / invoice / receipt from the order's
 *          current line items (BL-27)
 * @access  Private (admin only)
 */
router.post('/:id/documents', protect, authorize('admin'), DocumentController.generateDocument);

/**
 * @route   GET /api/v1/orders/:id/documents
 * @desc    List documents generated for an order
 * @access  Private (admin only)
 */
router.get('/:id/documents', protect, authorize('admin'), DocumentController.listDocuments);

/**
 * @route   PATCH /api/v1/orders/:id/documents/:documentId
 * @desc    Void a document. Its number is retained, never reused.
 * @access  Private (admin only)
 */
router.patch(
  '/:id/documents/:documentId',
  protect,
  authorize('admin'),
  DocumentController.updateDocumentStatus
);

/**
 * @route   GET /api/v1/orders/:id/documents/:documentId/pdf
 * @desc    Stream the rendered PDF for a document
 * @access  Private (admin only — customer route lands with the send flow)
 */
router.get(
  '/:id/documents/:documentId/pdf',
  protect,
  authorize('admin'),
  DocumentController.downloadPdf
);

/**
 * @route   POST /api/v1/orders/:id/documents/:documentId/send
 * @desc    Email the PDF to the customer (attachment) and mark it delivered
 * @access  Private (admin only)
 */
router.post(
  '/:id/documents/:documentId/send',
  protect,
  authorize('admin'),
  DocumentController.sendDocument
);

/**
 * @route   GET /api/v1/orders/:id/my-documents
 * @desc    The logged-in customer's own delivered documents (sent/accepted
 *          only — a draft or voided document never appears here)
 * @access  Private (client — own orders only)
 */
router.get('/:id/my-documents', protect, DocumentController.customerListDocuments);

/**
 * @route   GET /api/v1/orders/:id/my-documents/:documentId/pdf
 * @desc    Customer's own document download
 * @access  Private (client — own orders only)
 */
router.get(
  '/:id/my-documents/:documentId/pdf',
  protect,
  DocumentController.customerDownloadPdf
);

/**
 * @route   PATCH /api/v1/orders/:id
 * @desc    Admin updates order status (state machine)
 * @access  Private (admin only)
 */
router.patch('/:id', protect, authorize('admin'), OrderController.updateOrderStatus);

/**
 * @route   GET /api/v1/orders/:id
 * @desc    Get order detail with timeline
 * @access  Private (client — own orders only)
 */
router.get('/:id', protect, OrderController.getOrder);

export { router as orderRoutes };
export default router;
