/**
 * Migration 19 — add 'partially_paid' to orders.payment_status.
 *
 * WHY: the allowed values were ('unpaid', 'deposit_received', 'paid_in_full'),
 * so the application had no way to express "some money received, but less than
 * the deposit". It therefore treated ANY non-zero payment as
 * 'deposit_received' — a KES 5 payment against a KES 20 deposit displayed as
 * "Deposit Paid".
 *
 * That matters under the client's model: a 40% deposit starts the work, so a
 * status claiming the deposit is settled when it is not could put a barely-paid
 * job into fabrication. Staged balance payments have the same problem — every
 * one of them reported as 'deposit_received' regardless of how much was owed.
 *
 * Order of meaning, most to least paid:
 *   paid_in_full     — paid >= total
 *   deposit_received — paid >= required deposit
 *   partially_paid   — 0 < paid < required deposit   ← NEW
 *   unpaid           — nothing received
 *
 * Values derived from what the application writes, per migration 14's approach.
 */

const STATUSES = ['unpaid', 'partially_paid', 'deposit_received', 'paid_in_full'];

const quoted = (values) => values.map((v) => `'${v}'`).join(', ');

export async function up(knex) {
  await knex.raw(`
    ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS orders_payment_status_check
  `);

  await knex.raw(`
    ALTER TABLE orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN (${quoted(STATUSES)}))
  `);

  // BACKFILL: correct orders already mislabelled 'deposit_received' when less
  // than the required deposit has actually been received. Without this, existing
  // orders keep claiming the deposit is settled until some later payment
  // happens to recalculate them.
  //
  // Uses the stored deposit_amount where present, otherwise 40% of the total —
  // the same fallback as the service layer.
  const [{ count }] = await knex.raw(`
    WITH corrected AS (
      UPDATE orders
      SET payment_status = 'partially_paid'
      WHERE payment_status = 'deposit_received'
        AND paid_amount_kes > 0
        AND paid_amount_kes < COALESCE(deposit_amount, ROUND(total_price_kes * 0.4))
      RETURNING 1
    )
    SELECT COUNT(*)::int AS count FROM corrected
  `).then((r) => r.rows);

  if (count > 0) {
    // eslint-disable-next-line no-console
    console.log(`Migration 19: corrected ${count} order(s) from 'deposit_received' to 'partially_paid'`);
  }
}

export async function down(knex) {
  // Fails if any order is 'partially_paid' — intentional, rather than silently
  // misreporting those orders as something else.
  await knex.raw(`
    ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS orders_payment_status_check
  `);

  await knex.raw(`
    ALTER TABLE orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('unpaid', 'deposit_received', 'paid_in_full'))
  `);
}
