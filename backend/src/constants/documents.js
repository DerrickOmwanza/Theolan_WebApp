/**
 * Single source of truth for order-document enums and numbering.
 *
 * The CHECK constraints in migration 20240101000021_create_order_documents.js
 * mirror these lists. Per CLAUDE.md rule 9, if a list here changes you must add
 * a NEW migration that widens the constraint — never edit the old one.
 *
 * Background: Docs/DOCUMENTS_AND_REPORTS_SPEC.md, audit log #92.
 */

// The kinds of paperwork the system generates against an order.
export const DOCUMENT_TYPES = ['quotation', 'invoice', 'receipt'];

// Lifecycle of a generated document. 'void' is a soft-delete — a document
// number is never reused, so a mistake is voided, not removed.
export const DOCUMENT_STATUSES = ['draft', 'sent', 'accepted', 'void'];

// Per-type prefix for the human-readable, gapless document number, e.g.
// "OQ-0007". Deliberately distinct from the "24xx" series the client's phone
// app ("Quotation Maker") produces, so the two number spaces never collide.
export const DOCUMENT_NUMBER_PREFIX = {
  quotation: 'OQ',
  invoice: 'OI',
  receipt: 'OR',
};

// Minimum zero-padding of the numeric part ("OQ-0007"). Numbers past 9999 keep
// counting ("OQ-10000") — the pad is a floor, not a ceiling.
export const DOCUMENT_NUMBER_PAD = 4;

// Currency. The business quotes in Kenyan shillings only.
export const DOCUMENT_CURRENCY = 'KES';

// The business does not charge VAT — confirmed by the client's real quotations,
// which carry no tax line (Docs/DOCUMENTS_AND_REPORTS_SPEC.md). grand_total is a
// plain sum of line totals. Changing this is a schema + template change, not a
// runtime toggle.
export const VAT_RATE = 0;

// Upper bound on line items per document — guards PDF generation from stalling
// the event loop on the 1 GB production host.
export const LINE_ITEMS_MAX = 60;

/**
 * Format a counter value into a document number, e.g. ('quotation', 7) -> 'OQ-0007'.
 */
export const formatDocumentNumber = (type, n) => {
  const prefix = DOCUMENT_NUMBER_PREFIX[type];
  if (!prefix) throw new Error(`Unknown document type: ${type}`);
  return `${prefix}-${String(n).padStart(DOCUMENT_NUMBER_PAD, '0')}`;
};
