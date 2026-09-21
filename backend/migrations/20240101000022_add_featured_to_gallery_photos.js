/**
 * Migration 22 — add `featured` to gallery_photos.
 *
 * WHY: the gallery page's "Featured Projects" strip asked the API for
 * `featured=true`, but nothing in the backend knew what "featured" meant — no
 * column, no query filter, no admin control. The Joi query schema silently
 * dropped the parameter (stripUnknown), so the API returned 200 with the six
 * newest photos, which are the same six that open the main grid directly below.
 * The component's own comment claimed "admin controls which images are featured
 * via backend"; that control never existed. Audit #128.
 *
 * BACKFILL: the six newest published photos are marked featured, because that is
 * exactly what the strip has been showing. Nothing changes on screen at deploy
 * time; the admin can then choose. Runs only when the column is being added, so a
 * re-run never overwrites the admin's later choices.
 *
 * The "at most 6 featured" rule is enforced in ProductService (with a readable
 * error), not as a database constraint.
 */

export async function up(knex) {
  const hasColumn = await knex.schema.hasColumn('gallery_photos', 'featured');
  if (hasColumn) {
    console.log('featured already exists on gallery_photos - migration is idempotent');
    return;
  }

  await knex.schema.alterTable('gallery_photos', (table) => {
    table.boolean('featured').notNullable().defaultTo(false);
  });

  await knex.raw(`
    UPDATE gallery_photos
    SET featured = true
    WHERE id IN (
      SELECT id FROM gallery_photos
      WHERE published = true
      ORDER BY created_at DESC
      LIMIT 6
    )
  `);
}

export async function down(knex) {
  const hasColumn = await knex.schema.hasColumn('gallery_photos', 'featured');
  if (!hasColumn) return;

  await knex.schema.alterTable('gallery_photos', (table) => {
    table.dropColumn('featured');
  });
}
