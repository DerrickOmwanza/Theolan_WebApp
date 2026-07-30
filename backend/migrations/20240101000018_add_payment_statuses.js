/**
 * Migration 18 — widen payments.status, and allow reversals.
 *
 * TWO problems fixed here.
 *
 * 1. 🔴 A LATENT BUG. The constraint permitted only
 *    ('pending', 'success', 'failed'), but paymentService writes
 *    `status: 'cancelled'` when an expired STK push is reconciled. Every such
 *    write violated the CHECK constraint and threw — and the error was caught
 *    and logged, so expired payments could NEVER be marked cancelled and stayed
 *    'pending' forever. Same family as audit #36/#38/#40: application code and
 *    database constraint drifted apart, and the failure was silent.
 *
 * 2. Reversals need a status of their own. Safaricom can reverse a payment, a
 *    cheque can bounce, and a payment can be disputed — but paid_amount_kes
 *    could only ever increase, and amount_kes has a `> 0` CHECK so a negative
 *    correcting entry was impossible. 'reversed' lets a payment be voided
 *    without deleting the record, keeping the audit trail intact.
 *
 * Derived from the values the application actually writes, following the
 * approach established in migration 14.
 */

const STATUSES = ['pending', 'success', 'failed', 'cancelled', 'reversed'];

const quoted = (values) => values.map((v) => `'${v}'`).join(', ');

export async function up(knex) {
  await knex.raw(`
    ALTER TABLE payments
    DROP CONSTRAINT IF EXISTS payments_status_check
  `);

  await knex.raw(`
    ALTER TABLE payments
    ADD CONSTRAINT payments_status_check
    CHECK (status IN (${quoted(STATUSES)}))
  `);
}

export async function down(knex) {
  // Fails if any row uses a widened value — intentional. Reverting must not
  // silently invalidate payment records.
  await knex.raw(`
    ALTER TABLE payments
    DROP CONSTRAINT IF EXISTS payments_status_check
  `);

  await knex.raw(`
    ALTER TABLE payments
    ADD CONSTRAINT payments_status_check
    CHECK (status IN ('pending', 'success', 'failed'))
  `);
}
