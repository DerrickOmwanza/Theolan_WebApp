import { db } from '../config/database.js';

/**
 * Order Document Model
 *
 * Generated quotations / invoices / receipts against an order (BL-27), plus
 * the gapless per-type number counter. The PDF itself is not stored here — it
 * is regenerated on demand from this row + its line items; `pdf_url` is only
 * populated for a document that was actually emailed (an immutable record of
 * what the client received).
 */
const OrderDocumentModel = {
  create: async (data, trx = db) => {
    const [doc] = await trx('order_documents').insert(data).returning('*');
    return doc;
  },

  findById: (id, trx = db) => trx('order_documents').where({ id }).first(),

  listByOrder: (orderId, trx = db) =>
    trx('order_documents').where({ order_id: orderId }).orderBy('issued_at', 'desc'),

  updateStatus: async (id, status, trx = db) => {
    const [doc] = await trx('order_documents')
      .where({ id })
      .update({ status, updated_at: trx.fn.now() })
      .returning('*');
    return doc;
  },

  setPdfUrl: async (id, pdfUrl, trx = db) => {
    const [doc] = await trx('order_documents')
      .where({ id })
      .update({ pdf_url: pdfUrl, updated_at: trx.fn.now() })
      .returning('*');
    return doc;
  },

  /**
   * Claim the next number for a document type. MUST be called inside a
   * transaction — `forUpdate()` locks the counter row so two concurrent
   * generations of the same type can never receive the same number, and a
   * transaction that later rolls back never consumed one (unlike a bare
   * Postgres sequence, which gaps on rollback). CLAUDE.md rule 10.
   *
   * @param {string} type - one of DOCUMENT_TYPES (constants/documents.js)
   * @param {import('knex').Knex.Transaction} trx - required, not optional
   * @returns {Promise<number>} the claimed number (format it with
   *   formatDocumentNumber before storing/displaying)
   */
  lockAndIncrementCounter: async (type, trx) => {
    const row = await trx('document_counters').where({ type }).forUpdate().first();
    if (!row) {
      throw new Error(`Unknown document counter type: ${type}`);
    }
    const next = row.last_number + 1;
    await trx('document_counters')
      .where({ type })
      .update({ last_number: next, updated_at: trx.fn.now() });
    return next;
  }
};

export default OrderDocumentModel;
