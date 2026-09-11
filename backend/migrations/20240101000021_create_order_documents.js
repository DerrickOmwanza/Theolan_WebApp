/**
 * Migration: order line items + generated documents + a gapless number counter
 *
 * Foundation for BL-27 (quotation / invoice / receipt generation). See
 * Docs/DOCUMENTS_AND_REPORTS_SPEC.md and audit log #92.
 *
 * Three tables:
 *
 * 1. order_line_items — the itemised table on a quotation/invoice. The client's
 *    real quotations use bespoke free-text descriptions with free-form units
 *    ("3.1 M²", "91.25 square foot", "2"), NOT structured catalogue rows, so this
 *    is an editable list the admin controls. Pre-filled from the Quote Estimator
 *    where an order came from it; every field stays editable.
 *
 * 2. order_documents — one row per generated document. The PDF is regenerated on
 *    demand from this row + the line items; pdf_url is populated only for a
 *    document that was actually emailed (an immutable record of what the client
 *    received). No VAT column — the business does not charge VAT (confirmed by
 *    the samples); grand_total_kes is the plain sum of line totals.
 *
 * 3. document_counters — one row per document type holding the last number
 *    issued. The service increments it under SELECT ... FOR UPDATE (same locking
 *    pattern as the payment code, CLAUDE.md rule 10) so numbers are gapless even
 *    under concurrent generation — a bare Postgres sequence would gap on
 *    rollback.
 *
 * The enum lists below MIRROR backend/src/constants/documents.js. Per CLAUDE.md
 * rule 9, if that file changes, add a NEW migration — do not edit this one.
 */

const DOCUMENT_TYPES = ['quotation', 'invoice', 'receipt'];
const DOCUMENT_STATUSES = ['draft', 'sent', 'accepted', 'void'];
const CURRENCIES = ['KES'];

/** Build a single-quoted, escaped IN (...) list. */
const inList = (values) => values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');

export async function up(knex) {
  // ============================================================
  // ORDER LINE ITEMS
  // ============================================================
  await knex.schema.createTable('order_line_items', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('order_id')
      .notNullable()
      .references('id')
      .inTable('orders')
      .onDelete('CASCADE');
    table.integer('position').notNullable().defaultTo(0);
    table.text('description').notNullable();
    // Quantities can be areas ("91.25", "3.1") or plain counts. 4 dp is ample.
    table.decimal('quantity', 14, 4).notNullable();
    // Free-form: "M²", "square foot", "pcs", or null for a bare count.
    table.string('unit', 30);
    table.decimal('unit_price_kes', 12, 2).notNullable();
    table.decimal('line_total_kes', 12, 2).notNullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.check('quantity >= 0', [], 'order_line_items_quantity_nonneg_check');
    table.check('unit_price_kes >= 0', [], 'order_line_items_unit_price_nonneg_check');
    table.check('line_total_kes >= 0', [], 'order_line_items_line_total_nonneg_check');
  });

  await knex.raw(
    'CREATE INDEX idx_order_line_items_order_id_position ON order_line_items(order_id, position)'
  );

  // ============================================================
  // ORDER DOCUMENTS
  // ============================================================
  await knex.schema.createTable('order_documents', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('order_id')
      .notNullable()
      .references('id')
      .inTable('orders')
      .onDelete('CASCADE');
    table.string('type', 20).notNullable();
    table.string('number', 32).notNullable().unique();
    table.string('status', 20).notNullable().defaultTo('draft');
    table.string('currency', 3).notNullable().defaultTo('KES');
    table.decimal('grand_total_kes', 12, 2).notNullable();
    table.text('notes');
    table.text('pdf_url');
    table.timestamp('issued_at').notNullable().defaultTo(knex.fn.now());
    table.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.check(`type IN (${inList(DOCUMENT_TYPES)})`, [], 'order_documents_type_check');
    table.check(`status IN (${inList(DOCUMENT_STATUSES)})`, [], 'order_documents_status_check');
    table.check(`currency IN (${inList(CURRENCIES)})`, [], 'order_documents_currency_check');
    table.check('grand_total_kes >= 0', [], 'order_documents_grand_total_nonneg_check');
  });

  await knex.raw('CREATE INDEX idx_order_documents_order_id ON order_documents(order_id)');
  await knex.raw('CREATE INDEX idx_order_documents_type ON order_documents(type)');
  await knex.raw('CREATE INDEX idx_order_documents_status ON order_documents(status)');

  // ============================================================
  // DOCUMENT COUNTERS  (one row per type — key is the primary key, like settings)
  // ============================================================
  await knex.schema.createTable('document_counters', (table) => {
    table.string('type', 20).notNullable().primary();
    table.integer('last_number').notNullable().defaultTo(0);
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.check('last_number >= 0', [], 'document_counters_last_number_nonneg_check');
  });

  await knex('document_counters').insert(
    DOCUMENT_TYPES.map((type) => ({ type, last_number: 0 }))
  );

  // ============================================================
  // updated_at triggers
  // ============================================================
  await knex.raw(`
    CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);

  for (const t of ['order_line_items', 'order_documents', 'document_counters']) {
    await knex.raw(`
      CREATE TRIGGER trg_${t}_set_updated_at
      BEFORE UPDATE ON ${t}
      FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp()
    `);
  }
}

export async function down(knex) {
  for (const t of ['order_line_items', 'order_documents', 'document_counters']) {
    await knex.raw(`DROP TRIGGER IF EXISTS trg_${t}_set_updated_at ON ${t}`);
  }
  // Drop the function only if no other table still uses it.
  await knex.raw('DROP FUNCTION IF EXISTS set_updated_at_timestamp()');

  await knex.schema.dropTableIfExists('order_line_items');
  await knex.schema.dropTableIfExists('order_documents');
  await knex.schema.dropTableIfExists('document_counters');
}
