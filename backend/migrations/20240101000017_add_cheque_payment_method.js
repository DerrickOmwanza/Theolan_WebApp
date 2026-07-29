/**
 * Migration 17 — allow 'cheque' as a payment method.
 *
 * WHY: the client accepts M-Pesa, bank deposits, cheques and paybill. The
 * payments table already permitted 'mpesa', 'bank_transfer' and 'cash', but
 * NOT 'cheque' — so recording a cheque payment would have failed on the CHECK
 * constraint. Paybill needs no new value: it runs on the same M-Pesa rail.
 *
 * Follows the pattern established in migration 14 — DROP IF EXISTS then ADD, so
 * this is safe to re-run and does not depend on the constraint's current state.
 *
 * DOWN is deliberately unsafe-by-default: it will fail if any row already uses
 * 'cheque', rather than silently deleting payment records.
 */

const METHODS = ['mpesa', 'bank_transfer', 'cash', 'cheque'];

const quoted = (values) => values.map((v) => `'${v}'`).join(', ');

export async function up(knex) {
  await knex.raw(`
    ALTER TABLE payments
    DROP CONSTRAINT IF EXISTS payments_method_check
  `);

  await knex.raw(`
    ALTER TABLE payments
    ADD CONSTRAINT payments_method_check
    CHECK (method IN (${quoted(METHODS)}))
  `);
}

export async function down(knex) {
  // Will error if cheque payments exist — intentional. Reverting must not
  // silently invalidate real payment records.
  await knex.raw(`
    ALTER TABLE payments
    DROP CONSTRAINT IF EXISTS payments_method_check
  `);

  await knex.raw(`
    ALTER TABLE payments
    ADD CONSTRAINT payments_method_check
    CHECK (method IN ('mpesa', 'bank_transfer', 'cash'))
  `);
}
