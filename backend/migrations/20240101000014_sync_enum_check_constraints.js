/**
 * Migration: Bring enum CHECK constraints in line with the application
 *
 * WHY:
 * Several CHECK constraints were widened by hand in TablePlus during earlier
 * sessions (product categories, finishes, booking service types) and were never
 * written into a migration. The result is schema drift: the live database is
 * correct, but the migration files are not, so ANY freshly migrated environment
 * — a staging database, or another provider migration like the June move from
 * Render to Neon — comes up with the original narrow rules and silently rejects
 * most of the catalogue.
 *
 * This migration is the single source of truth for those enums. The values
 * below are taken from the application's own validation lists:
 *   - CATEGORIES / FINISHES  → backend/src/controllers/productController.js
 *   - SERVICE_TYPES / PROPERTY_TYPES → backend/src/controllers/bookingController.js
 * If those lists change, change this file too and add a new migration.
 *
 * ALSO FIXES A LIVE BUG:
 * `bookings_property_type_check` still only allowed residential/commercial,
 * while both the booking form and the Joi schema offer 'industrial'. Booking a
 * site visit for an industrial property passed validation and was then rejected
 * by Postgres. Adding 'industrial' here closes that gap.
 *
 * SAFETY:
 * Every set below is a superset of both the original migration values and the
 * values applied manually, so no existing row can be invalidated. ADD CONSTRAINT
 * validates existing rows regardless, so this fails loudly rather than silently.
 * DROP ... IF EXISTS first makes it idempotent and independent of whatever state
 * a given database happens to be in.
 */

const CATEGORIES = [
  'windows',
  'doors',
  'curtain_walls',
  'partitions',
  'balustrades',
  'stainless_steel_railings',
  'frameless_glass',
  'gypsum_ceilings',
  'kitchen_cabinets',
  'floor_tiling'
];

const FINISHES = [
  'mill',
  'silver',
  'black',
  'champagne',
  'bronze',
  'clear',
  'brushed',
  'white',
  'wood_effect',
  'natural'
];

// NOTE: bookings use 'curtain_wall' (singular) while products use
// 'curtain_walls' (plural). That inconsistency predates this migration and is
// preserved deliberately — changing it would break existing rows.
const SERVICE_TYPES = [
  'windows',
  'doors',
  'curtain_wall',
  'partitions',
  'balustrades',
  'glazing',
  'aluminium_fabrications',
  'stainless_steel_railings',
  'frameless_glass',
  'gypsum_ceilings',
  'kitchen_cabinets',
  'floor_tiling'
];

const PROPERTY_TYPES = ['residential', 'commercial', 'industrial'];

// Original values from migrations 000004 and 000005, used by down()
const ORIGINAL = {
  products_category_check: ['windows', 'doors', 'curtain_walls', 'partitions', 'balustrades'],
  products_finish_check: ['mill', 'silver', 'black', 'champagne', 'bronze'],
  gallery_photos_category_check: ['windows', 'doors', 'curtain_walls', 'partitions', 'balustrades'],
  gallery_photos_finish_check: ['mill', 'silver', 'black', 'champagne', 'bronze'],
  bookings_service_type_check: [
    'windows',
    'doors',
    'curtain_wall',
    'partitions',
    'balustrades',
    'glazing'
  ],
  bookings_property_type_check: ['residential', 'commercial']
};

const TARGETS = [
  { table: 'products', column: 'category', constraint: 'products_category_check', values: CATEGORIES },
  { table: 'products', column: 'finish', constraint: 'products_finish_check', values: FINISHES },
  {
    table: 'gallery_photos',
    column: 'category',
    constraint: 'gallery_photos_category_check',
    values: CATEGORIES
  },
  {
    table: 'gallery_photos',
    column: 'finish',
    constraint: 'gallery_photos_finish_check',
    values: FINISHES
  },
  {
    table: 'bookings',
    column: 'service_type',
    constraint: 'bookings_service_type_check',
    values: SERVICE_TYPES
  },
  {
    table: 'bookings',
    column: 'property_type',
    constraint: 'bookings_property_type_check',
    values: PROPERTY_TYPES
  }
];

/** Build an IN (...) list with single-quoted, escaped values. */
const inList = (values) => values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');

const applyConstraints = async (knex, targets) => {
  for (const { table, column, constraint, values } of targets) {
    await knex.raw(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${constraint}`);
    await knex.raw(
      `ALTER TABLE ${table} ADD CONSTRAINT ${constraint} CHECK (${column} IN (${inList(values)}))`
    );
  }
};

export async function up(knex) {
  await applyConstraints(knex, TARGETS);
}

export async function down(knex) {
  // Reverting will FAIL if any row now uses a value outside the original narrow
  // set — which is correct. Silently deleting or rewriting live catalogue rows
  // would be far worse than a loud rollback error.
  await applyConstraints(
    knex,
    TARGETS.map((t) => ({ ...t, values: ORIGINAL[t.constraint] }))
  );
}
