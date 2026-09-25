import Joi from 'joi';
import DocumentService from '../services/documentService.js';
import { asyncHandler, ValidationError } from '../middlewares/errorHandler.js';
import { DOCUMENT_TYPES, LINE_ITEMS_MAX } from '../constants/documents.js';

// Kept intentionally permissive on `unit` (free text) and `quantity`/
// `unit_price_kes` (any non-negative number) — the client's real quotations
// mix square-foot areas, m², and bare counts, decided per line by the admin.
//
// One exception: a unit is a LABEL ("sqm", "m²", "pcs"), never a number. The
// template prints `quantity unit`, so a number typed into the Unit box came out as
// "1 6" on a real quotation and invoice — quantity 1, unit "6" — which reads as a
// bug. Only digits/spaces/punctuation is refused; "4 Meter Sqr" and "sq ft" pass.
// Audit #133.
const NUMBER_ONLY = /^[\d\s.,]+$/;
const lineItemSchema = Joi.object({
  description: Joi.string().trim().min(1).max(500).required(),
  quantity: Joi.number().positive().required().messages({
    'number.positive': 'Quantity must be greater than zero'
  }),
  unit: Joi.string()
    .trim()
    .max(30)
    .allow('', null)
    .custom((value, helpers) => (NUMBER_ONLY.test(value) ? helpers.error('string.unitIsNumber') : value))
    .messages({
      'string.unitIsNumber':
        'Unit must be a label such as sqm, m² or pcs. Enter the number in the Qty box.'
    })
    .optional(),
  unit_price_kes: Joi.number().min(0).required()
});

const replaceLineItemsSchema = Joi.object({
  items: Joi.array().items(lineItemSchema).min(1).max(LINE_ITEMS_MAX).required()
});

const generateDocumentSchema = Joi.object({
  type: Joi.string()
    .valid(...DOCUMENT_TYPES)
    .required(),
  notes: Joi.string().trim().max(2000).allow('', null).optional()
});

const updateDocumentStatusSchema = Joi.object({
  // Only the void transition is exposed here for now — 'sent'/'accepted' are
  // set by the (not yet built) delivery flow, not by hand.
  status: Joi.string().valid('void').required()
});

const validate = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
  if (error) {
    const details = error.details.map((d) => ({ field: d.context?.key, issue: d.message }));
    throw new ValidationError(error.details[0].message, details);
  }
  return value;
};

const DocumentController = {
  /**
   * GET /api/v1/orders/:id/line-items
   * @access Private (admin only — enforced by route middleware)
   */
  listLineItems: asyncHandler(async (req, res) => {
    const result = await DocumentService.listLineItems(req.params.id);
    res.status(200).json(result);
  }),

  /**
   * PUT /api/v1/orders/:id/line-items
   * Full replace of the itemised table on an order.
   * @access Private (admin only)
   */
  replaceLineItems: asyncHandler(async (req, res) => {
    const { items } = validate(replaceLineItemsSchema, req.body);
    const result = await DocumentService.replaceLineItems(req.params.id, items);
    res.status(200).json(result);
  }),

  /**
   * POST /api/v1/orders/:id/documents
   * Generate a quotation / invoice / receipt from the order's current line
   * items.
   * @access Private (admin only)
   */
  generateDocument: asyncHandler(async (req, res) => {
    const { type, notes } = validate(generateDocumentSchema, req.body);
    const result = await DocumentService.generateDocument(req.params.id, {
      type,
      notes,
      createdBy: req.user.id
    });
    res.status(201).json(result);
  }),

  /**
   * GET /api/v1/orders/:id/documents
   * @access Private (admin only)
   */
  listDocuments: asyncHandler(async (req, res) => {
    const result = await DocumentService.listDocumentsForOrder(req.params.id);
    res.status(200).json(result);
  }),

  /**
   * PATCH /api/v1/orders/:id/documents/:documentId
   * Void a document. The number is retained, never reused.
   * @access Private (admin only)
   */
  updateDocumentStatus: asyncHandler(async (req, res) => {
    validate(updateDocumentStatusSchema, req.body);
    const result = await DocumentService.voidDocument(req.params.documentId);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/orders/:id/documents/:documentId/pdf
   * Stream the rendered PDF. Regenerated fresh on every call — nothing is
   * cached — from the document's frozen totals + its line items.
   * @access Private (admin only)
   */
  downloadPdf: asyncHandler(async (req, res) => {
    const { buffer, filename } = await DocumentService.renderPdf(req.params.documentId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }),

  /**
   * POST /api/v1/orders/:id/documents/:documentId/send
   * Email the PDF to the customer (attachment) and mark it delivered.
   * @access Private (admin only)
   */
  sendDocument: asyncHandler(async (req, res) => {
    const result = await DocumentService.sendDocument(req.params.documentId);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/orders/:id/my-documents
   * The logged-in customer's own documents — only ones actually delivered
   * (sent/accepted). A draft or a voided document never appears here.
   * @access Private (client — own orders only)
   */
  customerListDocuments: asyncHandler(async (req, res) => {
    const result = await DocumentService.listCustomerDocuments(req.params.id, req.user.id);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/orders/:id/my-documents/:documentId/pdf
   * @access Private (client — own orders only)
   */
  customerDownloadPdf: asyncHandler(async (req, res) => {
    const { buffer, filename } = await DocumentService.renderPdfForCustomer(
      req.params.id,
      req.params.documentId,
      req.user.id
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  })
};

export default DocumentController;
