/**
 * Migration: Create admin_invites table
 *
 * Used by POST /api/v1/admin/invite endpoint to store pending admin invitations.
 * Invites contain all info needed to create a new admin user account.
 */

export async function up(knex) {
  await knex.schema.createTable('admin_invites', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('invited_name', 255).notNullable();
    table.string('invited_phone', 20).notNullable();
    table.string('invited_email', 255).notNullable();
    table.uuid('invited_by').references('id').inTable('users').onDelete('SET NULL');
    table.string('token', 64).notNullable().unique();
    table.timestamp('expires_at').notNullable();
    table.timestamp('activated_at');
    table.enu('status', ['pending', 'activated', 'expired']).notNullable().defaultTo('pending');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });

  // Indexes for common queries
  await knex.raw('CREATE INDEX idx_admin_invites_token ON admin_invites(token)');
  await knex.raw('CREATE INDEX idx_admin_invites_status ON admin_invites(status)');
  await knex.raw('CREATE INDEX idx_admin_invites_email ON admin_invites(invited_email)');
  await knex.raw('CREATE INDEX idx_admin_invites_expires_at ON admin_invites(expires_at)');
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('admin_invites');
}