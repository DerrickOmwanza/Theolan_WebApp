/**
 * Migration: Relax phone format CHECK constraints to all East African codes
 *
 * WHY:
 * The original constraints (migrations 000001 and 000002) only allowed Kenyan
 * numbers: '^\+254[0-9]{9}$'. But both the frontend (CountryPhoneInput +
 * utils/validation.js) and the backend (utils/auth.js EAST_AFRICAN_PHONE_REGEX)
 * accept 19 East African country codes. A Tanzanian or Ugandan number would
 * therefore pass every application-level check and then be rejected by Postgres
 * — the same two-layer validation trap already hit with product categories and
 * booking service types.
 *
 * This aligns the database with utils/auth.js. The pattern below is a direct
 * translation of EAST_AFRICAN_PHONE_REGEX; if one changes, change the other.
 *
 * SAFETY:
 * ADD CONSTRAINT validates existing rows, so this migration will fail loudly
 * rather than silently accept bad data. Every existing row is +254, which the
 * new pattern still matches, so no data change is required.
 */

// Mirrors EAST_AFRICAN_PHONE_REGEX in backend/src/utils/auth.js
const EA_PHONE_PATTERN = String.raw`^\+(254[17]\d{8}|255[67]\d{8}|256[7]\d{8}|250[7]\d{8}|257[7]\d{7}|211[9]\d{8}|251[97]\d{8}|252[97]\d{8}|253[7]\d{7}|291[178]\d{6}|261[3]\d{8}|258[8]\d{8}|260[97]\d{8}|263[7]\d{8}|265[17]\d{8}|230[5]\d{6}|269[3]\d{6}|243[89]\d{8}|248[2]\d{6})$`;

const KENYA_ONLY_PATTERN = String.raw`^\+254[0-9]{9}$`;

const TARGETS = [
  { table: 'users', constraint: 'users_phone_format_check' },
  { table: 'technicians', constraint: 'technicians_phone_format_check' }
];

export async function up(knex) {
  for (const { table, constraint } of TARGETS) {
    // DROP ... IF EXISTS keeps this idempotent and safe to re-run
    await knex.raw(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${constraint}`);
    await knex.raw(
      `ALTER TABLE ${table} ADD CONSTRAINT ${constraint} CHECK (phone ~ '${EA_PHONE_PATTERN}')`
    );
  }
}

export async function down(knex) {
  // NOTE: this will fail if any non-Kenyan phone numbers have been stored by
  // the time it runs — which is the correct behaviour, since silently dropping
  // valid accounts would be worse.
  for (const { table, constraint } of TARGETS) {
    await knex.raw(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${constraint}`);
    await knex.raw(
      `ALTER TABLE ${table} ADD CONSTRAINT ${constraint} CHECK (phone ~ '${KENYA_ONLY_PATTERN}')`
    );
  }
}
