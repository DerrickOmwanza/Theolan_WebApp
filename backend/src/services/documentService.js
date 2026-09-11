import { renderToBuffer } from '@react-pdf/renderer';
import { db } from '../config/database.js';
import OrderModel from '../models/orderModel.js';
import OrderLineItemModel from '../models/orderLineItemModel.js';
import OrderDocumentModel from '../models/orderDocumentModel.js';
import UserModel from '../models/userModel.js';
import { ValidationError, NotFoundError, AuthorizationError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';
import { maskEmail } from '../utils/redact.js';
import { DOCUMENT_TYPES, LINE_ITEMS_MAX, formatDocumentNumber } from '../constants/documents.js';
import { buildDocumentPdfElement } from '../pdf/documentTemplate.js';
import { uploadDocument } from './cloudinary.js';
import EmailService from './emailService.js';

// A customer never sees a document still being drafted, and a voided one is a
// superseded mistake — not something to hand them. Only these two statuses
// represent something the business actually stands behind.
const CUSTOMER_VISIBLE_STATUSES = ['sent', 'accepted'];

/** Round to 2dp the way every other money figure in the app is stored. */
const round2 = (n) => Math.round(n * 100) / 100;

const serializeLineItem = (item) => ({
  id: item.id,
  order_id: item.order_id,
  position: item.position,
  description: item.description,
  quantity: parseFloat(item.quantity),
  unit: item.unit,
  unit_price_kes: parseFloat(item.unit_price_kes),
  line_total_kes: parseFloat(item.line_total_kes),
  created_at: item.created_at,
  updated_at: item.updated_at
});

const serializeDocument = (doc) => ({
  id: doc.id,
  order_id: doc.order_id,
  type: doc.type,
  number: doc.number,
  status: doc.status,
  currency: doc.currency,
  grand_total_kes: parseFloat(doc.grand_total_kes),
  notes: doc.notes,
  pdf_url: doc.pdf_url,
  issued_at: doc.issued_at,
  created_by: doc.created_by,
  created_at: doc.created_at,
  updated_at: doc.updated_at
});

const DocumentService = {
  /**
   * Replace every line item on an order in one go — a full replace, not an
   * incremental edit, because that is how the admin actually works: fill in
   * the itemised table on one form, save once. Keeps `position` dense
   * (1..N) with no gaps to reason about on every save.
   *
   * `line_total_kes` is always COMPUTED here (quantity × unit price), never
   * taken from the request — CLAUDE.md rule 10, one code path for money, so
   * a typo in a submitted total can never silently disagree with its own
   * quantity and price.
   *
   * @param {string} orderId
   * @param {Array<{description:string, quantity:number, unit?:string, unit_price_kes:number}>} items
   */
  replaceLineItems: async (orderId, items) => {
    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Order not found');

    if (!Array.isArray(items) || items.length === 0) {
      throw new ValidationError('At least one line item is required');
    }
    if (items.length > LINE_ITEMS_MAX) {
      throw new ValidationError(`No more than ${LINE_ITEMS_MAX} line items are allowed`);
    }

    const rows = items.map((item, index) => {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unit_price_kes);
      return {
        order_id: orderId,
        position: index + 1,
        description: item.description.trim(),
        quantity,
        unit: item.unit?.trim() || null,
        unit_price_kes: round2(unitPrice),
        line_total_kes: round2(quantity * unitPrice)
      };
    });

    const saved = await db.transaction(async (trx) => {
      await OrderLineItemModel.deleteByOrder(orderId, trx);
      return OrderLineItemModel.insertMany(rows, trx);
    });

    logger.info('Order line items replaced', { orderId, count: saved.length });

    return { success: true, data: saved.map(serializeLineItem) };
  },

  listLineItems: async (orderId) => {
    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Order not found');

    const items = await OrderLineItemModel.listByOrder(orderId);
    return { success: true, data: items.map(serializeLineItem) };
  },

  /**
   * Generate a numbered document (quotation / invoice / receipt) for an
   * order, from its CURRENT line items. The grand total is computed and
   * frozen into the document row — a later edit to the line items does not
   * retroactively change a document already issued, matching how a paper
   * quotation works.
   *
   * Numbering is gapless: the per-type counter is locked with
   * `SELECT ... FOR UPDATE` and incremented in the SAME transaction as the
   * document insert (`OrderDocumentModel.lockAndIncrementCounter`), so two
   * concurrent generations can never receive the same number, and a
   * generation that fails partway never consumes one — a bare Postgres
   * sequence would gap on rollback. CLAUDE.md rule 10, same pattern as the
   * payment code (`applyPaymentToOrder`).
   *
   * @param {string} orderId
   * @param {Object} input
   * @param {'quotation'|'invoice'|'receipt'} input.type
   * @param {string} [input.notes]
   * @param {string} [input.createdBy] - admin user id
   */
  generateDocument: async (orderId, { type, notes, createdBy }) => {
    if (!DOCUMENT_TYPES.includes(type)) {
      throw new ValidationError(`Unknown document type: ${type}`);
    }

    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Order not found');
    if (order.status === 'cancelled') {
      throw new ValidationError('Cannot generate a document for a cancelled order');
    }

    const doc = await db.transaction(async (trx) => {
      const items = await OrderLineItemModel.listByOrder(orderId, trx);
      if (items.length === 0) {
        throw new ValidationError('Add at least one line item before generating a document');
      }

      const grandTotal = round2(
        items.reduce((sum, item) => sum + parseFloat(item.line_total_kes), 0)
      );

      const claimedNumber = await OrderDocumentModel.lockAndIncrementCounter(type, trx);
      const number = formatDocumentNumber(type, claimedNumber);

      return OrderDocumentModel.create(
        {
          order_id: orderId,
          type,
          number,
          grand_total_kes: grandTotal,
          notes: notes?.trim() || null,
          created_by: createdBy || null
        },
        trx
      );
    });

    logger.info('Order document generated', {
      orderId,
      documentId: doc.id,
      type: doc.type,
      number: doc.number,
      grandTotalKes: parseFloat(doc.grand_total_kes)
    });

    return { success: true, data: serializeDocument(doc) };
  },

  listDocumentsForOrder: async (orderId) => {
    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Order not found');

    const docs = await OrderDocumentModel.listByOrder(orderId);
    return { success: true, data: docs.map(serializeDocument) };
  },

  getDocument: async (documentId) => {
    const doc = await OrderDocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');
    return { success: true, data: serializeDocument(doc) };
  },

  /**
   * Void a document. A document's number is NEVER reused or deleted —
   * voiding is the correction path (mirrors how the client corrects a paper
   * quotation today: cross it out, issue a new one), keeping the number
   * sequence an honest audit trail rather than a rewritten one.
   */
  voidDocument: async (documentId) => {
    const doc = await OrderDocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');

    if (doc.status === 'void') {
      return { success: true, data: serializeDocument(doc) };
    }

    const updated = await OrderDocumentModel.updateStatus(documentId, 'void');
    logger.info('Order document voided', { documentId, number: doc.number });

    return { success: true, data: serializeDocument(updated) };
  },

  /**
   * Render a document to a PDF buffer, regenerated fresh from the current
   * order_documents row + its line items every call — nothing is cached, so
   * this always reflects the frozen grand_total_kes and notes the document
   * was issued with (@react-pdf/renderer is pure JS, no headless browser —
   * safe on the 1 GB production host).
   *
   * The recipient block comes from `users` (name/phone/email) — company and
   * postal address are not collected by the app today, so those lines are
   * simply omitted rather than fabricated.
   *
   * @param {string} documentId
   * @returns {Promise<{buffer: Buffer, filename: string, document: Object}>}
   */
  renderPdf: async (documentId) => {
    const doc = await OrderDocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');

    const [order, lineItems] = await Promise.all([
      OrderModel.findById(doc.order_id),
      OrderLineItemModel.listByOrder(doc.order_id)
    ]);
    if (!order) throw new NotFoundError('Order not found for this document');

    const client = await UserModel.findById(order.client_id);

    const element = buildDocumentPdfElement({
      document: serializeDocument(doc),
      lineItems: lineItems.map(serializeLineItem),
      recipient: {
        name: client?.name || 'Customer',
        phone: client?.phone || null,
        email: client?.email || null
      }
    });

    const buffer = await renderToBuffer(element);

    logger.info('Order document PDF rendered', {
      documentId,
      number: doc.number,
      bytes: buffer.length
    });

    return { buffer, filename: `${doc.number}.pdf`, document: serializeDocument(doc) };
  },

  /**
   * A customer's own documents — only the ones the business has actually
   * delivered (`sent` or `accepted`). A draft the admin hasn't finished, or a
   * document that was voided, is never shown to the customer.
   */
  listCustomerDocuments: async (orderId, clientId) => {
    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Order not found');
    if (order.client_id !== clientId) {
      throw new AuthorizationError('You can only view your own documents');
    }

    const docs = await OrderDocumentModel.listByOrder(orderId);
    const visible = docs.filter((d) => CUSTOMER_VISIBLE_STATUSES.includes(d.status));
    return { success: true, data: visible.map(serializeDocument) };
  },

  /**
   * Render a document for the CUSTOMER download button. Same PDF as the admin
   * path, but ownership and status are enforced first — a customer cannot
   * fetch another client's document, or one still in draft / voided. Reports
   * "not found" rather than "forbidden" for those two blocked cases so the
   * response doesn't confirm a document's existence/state to someone probing.
   */
  renderPdfForCustomer: async (orderId, documentId, clientId) => {
    const doc = await OrderDocumentModel.findById(documentId);
    if (!doc || doc.order_id !== orderId || !CUSTOMER_VISIBLE_STATUSES.includes(doc.status)) {
      throw new NotFoundError('Document not found');
    }

    const order = await OrderModel.findById(orderId);
    if (!order) throw new NotFoundError('Document not found');
    if (order.client_id !== clientId) {
      throw new AuthorizationError('You can only download your own documents');
    }

    return DocumentService.renderPdf(documentId);
  },

  /**
   * Deliver a document to the customer by email: render the PDF, upload an
   * immutable copy to Cloudinary (raw resource — only documents that were
   * actually sent get a `pdf_url`; everything else regenerates on demand),
   * mark it `sent` (leaves `accepted` alone — a resend after acceptance
   * doesn't regress the status), and attach the PDF to an email via the
   * existing Brevo path. Requires the customer to have an email on file —
   * there is no channel that can carry a PDF attachment other than email.
   */
  sendDocument: async (documentId) => {
    const doc = await OrderDocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Document not found');
    if (doc.status === 'void') {
      throw new ValidationError('Cannot send a voided document');
    }

    const order = await OrderModel.findById(doc.order_id);
    if (!order) throw new NotFoundError('Order not found for this document');

    const client = await UserModel.findById(order.client_id);
    if (!client?.email) {
      throw new ValidationError(
        'This customer has no email on file — the document cannot be delivered by email. ' +
          'It has still been generated and can be downloaded from the admin panel.'
      );
    }

    const { buffer, filename } = await DocumentService.renderPdf(documentId);

    const upload = await uploadDocument(buffer, { public_id: doc.number });

    const nextStatus = doc.status === 'draft' ? 'sent' : doc.status;

    const updated = await db.transaction(async (trx) => {
      await trx('order_documents')
        .where({ id: documentId })
        .update({ pdf_url: upload.url, status: nextStatus, updated_at: trx.fn.now() });

      await OrderModel.addEvent(
        {
          order_id: order.id,
          title: `${doc.type === 'invoice' ? 'Invoice' : doc.type === 'receipt' ? 'Receipt' : 'Quotation'} ${doc.number} sent`,
          description: `Emailed to ${maskEmail(client.email)}.`,
          occurred_at: new Date()
        },
        trx
      );

      return OrderDocumentModel.findById(documentId, trx);
    });

    const emailResult = await EmailService.sendDocument(
      client.email,
      { type: doc.type, number: doc.number, grand_total_kes: parseFloat(doc.grand_total_kes) },
      buffer,
      filename
    );

    logger.info('Order document sent', {
      documentId,
      number: doc.number,
      orderId: order.id,
      emailSent: emailResult.success
    });

    return { success: true, data: serializeDocument(updated), emailSent: emailResult.success };
  }
};

export default DocumentService;
