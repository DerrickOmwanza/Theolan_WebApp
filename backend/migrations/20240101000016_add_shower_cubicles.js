/**
 * Migration: Add "shower_cubicles" as a category and a booking service type
 *
 * WHY:
 * The client's own intake form lists shower cubicles twice as a service they
 * offer, and the gallery contains shower cubicle photos, but no category or
 * service type existed for it (flagged in audit log #23, never actioned).
 *
 * Adds 'shower_cubicles' to:
 *   - products_category_check
 *   - gallery_photos_category_check
 *   - bookings_service_type_check
 *
 * NOT added to product/gallery categories: 'aluminium_fabrications'. It is a
 * BOOKING SERVICE TYPE only. Two frontend dropdowns wrongly offered it as a
 * category, which failed at the API — those lists are being corrected rather
 * than the value being promoted.
 *
 * Mirrors:
 *   - backend/src/controllers/productController.js  CATEGORIES
 *   - backend/src/controllers/bookingController.js  SERVICE_TYPES
 *   - frontend/src/data/taxonomy.js
 *
 * SAFETY:
 * Each new set is a strict superset of the current one, so no existing row can
 * be invalidated. DROP ... IF EXISTS then ADD keeps it idempotent.
 */

const CATEGORIES = [
  'windows',
  'doors',
  'curtain_walls',
  'partitions',
  'balustrades',
  'shower_cubicles',
  'stainless_steel_railings',
  'frameless_glass',
  'gypsum_ceilings',
  'kitchen_cabinets',
  'floor_tiling'
];

// Bookings use 'curtain_wall' (singular) — preserved deliberately.
const SERVICE_TYPES = [
  'windows',
  'doors',
  'curtain_wall',
  'partitions',
  'balustrades',
  'glazing',
  'shower_cubicles',
  'aluminium_fabrications',
  'stainless_steel_railings',
  'frameless_glass',
  'gypsum_ceilings',
  'kitchen_cabinets',
  'floor_tiling'
];

// Previous values, for down()
const PREVIOUS_CATEGORIES = CATEGORIES.filter((c) => c !== 'shower_cubicles');
const PREVIOUS_SERVICE_TYPES = SERVICE_TYPES.filter((s) => s !== 'shower_cubicles');

const inList = (values) => values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');

const apply = async (knex, categories, serviceTypes) => {
  const targets = [
    { table: 'products', column: 'category', constraint: 'products_category_check', values: categories },
    {
      table: 'gallery_photos',
      column: 'category',
      constraint: 'gallery_photos_category_check',
      values: categories
    },
    {
      table: 'bookings',
      column: 'service_type',
      constraint: 'bookings_service_type_check',
      values: serviceTypes
    }
  ];

  for (const { table, column, constraint, values } of targets) {
    await knex.raw(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${constraint}`);
    await knex.raw(
      `ALTER TABLE ${table} ADD CONSTRAINT ${constraint} CHECK (${column} IN (${inList(values)}))`
    );
  }
};

export async function up(knex) {
  await apply(knex, CATEGORIES, SERVICE_TYPES);
}

export async function down(knex) {
  // Will fail if any row already uses 'shower_cubicles' — correct, since
  // silently rewriting live rows would be worse than a loud rollback error.
  await apply(knex, PREVIOUS_CATEGORIES, PREVIOUS_SERVICE_TYPES);
}
