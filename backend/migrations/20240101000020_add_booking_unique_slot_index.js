/**
 * Migration: Add the partial unique index that stops a site-visit slot being
 * double-booked at the database level.
 *
 * WHY:
 * `BookingModel.findConflict()` checks for an existing non-cancelled booking at
 * the same `scheduled_at` before inserting — but that is a check-then-act, so
 * two requests for the last free slot can both pass the check and both insert
 * (TOCTOU). Audit log #9 closed this by creating
 *
 *   CREATE UNIQUE INDEX idx_bookings_unique_scheduled_active
 *   ON bookings (scheduled_at) WHERE status <> 'cancelled'
 *
 * ...directly on the OLD Render database. It was never written to a migration,
 * so — exactly like the service-type constraint (#18), `media_type` (#38) and
 * the empty `time_slots` (#37) — it did not survive the move to Neon.
 * `pg_indexes` on the live database confirms it is currently ABSENT: the only
 * thing standing between the app and a double-booked slot right now is the
 * racy application check. This migration is the durable fix. Methodology note 10.
 *
 * DEFINITION:
 * Partial on `WHERE status <> 'cancelled'`, matching `findConflict`'s
 * `.whereNot('status', 'cancelled')` exactly — a cancelled booking frees its
 * slot, everything else (scheduled / completed / no_show) holds it. At most one
 * live booking per timestamp.
 *
 * SAFETY:
 * Pre-flighted against production before shipping — zero groups of >1
 * non-cancelled bookings share a `scheduled_at`, so the index builds cleanly.
 * If a future environment DOES contain a violation the CREATE will fail loudly,
 * which is correct: silently picking a winner would be worse. Idempotent via
 * `IF NOT EXISTS`. Plain (non-CONCURRENT) build so it is safe inside knex's
 * migration transaction; the table is tiny.
 */

export async function up(knex) {
  await knex.raw(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_scheduled_active
    ON bookings (scheduled_at)
    WHERE status <> 'cancelled'
  `);
}

export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS idx_bookings_unique_scheduled_active');
}
