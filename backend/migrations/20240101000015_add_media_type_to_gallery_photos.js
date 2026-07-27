/**
 * Migration: Add media_type to gallery_photos
 *
 * WHY:
 * The application has always written a `media_type` column ('image' | 'video')
 * when creating gallery records — see ProductService.uploadGalleryPhoto — and
 * the frontend reads it to decide whether to render a <video> or an <img>
 * (ImageGalleryItem.jsx, FeaturedProjects.jsx, GalleryPage.jsx, AdminGalleryPage.jsx).
 *
 * But the column exists in NO migration. It was evidently added by hand to the
 * old Render database, so when the database moved to Neon (#28) it did not come
 * with it. Every gallery upload since then has failed with:
 *
 *   column "media_type" of relation "gallery_photos" does not exist
 *
 * That is why gallery_photos is empty and could not simply be refilled — the
 * upload path itself was broken. Fourth instance of the same root cause; see
 * #18, #36 and #37, and methodology note 10.
 *
 * SAFETY:
 * Idempotent via hasColumn. NOT NULL with a default is safe here regardless of
 * row count, since every existing row would take the 'image' default — which is
 * correct, as videos are the exception and are always set explicitly.
 */

export async function up(knex) {
  const hasColumn = await knex.schema.hasColumn('gallery_photos', 'media_type');
  if (hasColumn) {
    console.log('media_type already exists on gallery_photos - migration is idempotent');
    return;
  }

  await knex.schema.alterTable('gallery_photos', (table) => {
    table.string('media_type', 20).notNullable().defaultTo('image');
  });

  // Matches the only two values the application ever writes.
  await knex.raw(
    `ALTER TABLE gallery_photos
     ADD CONSTRAINT gallery_photos_media_type_check
     CHECK (media_type IN ('image', 'video'))`
  );

  // The public gallery and admin list both filter/branch on this column.
  await knex.raw('CREATE INDEX idx_gallery_photos_media_type ON gallery_photos(media_type)');
}

export async function down(knex) {
  const hasColumn = await knex.schema.hasColumn('gallery_photos', 'media_type');
  if (!hasColumn) return;

  await knex.raw('DROP INDEX IF EXISTS idx_gallery_photos_media_type');
  await knex.raw(
    'ALTER TABLE gallery_photos DROP CONSTRAINT IF EXISTS gallery_photos_media_type_check'
  );
  await knex.schema.alterTable('gallery_photos', (table) => {
    table.dropColumn('media_type');
  });
}
