import TechnicianModel from '../models/technicianModel.js';
import { db } from '../config/database.js';
import { ValidationError, NotFoundError, ConflictError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';

/**
 * Technician management.
 *
 * Staff could only be added or changed with direct SQL before this — untenable
 * for handover, since the business needs to add fitters, correct a phone number
 * and retire someone who has left, all without a developer. Audit log #50.
 *
 * REMOVAL POLICY: `assigned_technician_id` on bookings and orders is a foreign
 * key with no ON DELETE clause, so Postgres refuses to delete anyone who has
 * ever been assigned. That is the right behaviour — deleting them would erase
 * who attended past jobs. So:
 *   - "Remove" from the UI DEACTIVATES: they disappear from assignment
 *     dropdowns, but history and existing assignments stay intact.
 *   - Permanent deletion is allowed ONLY for a technician never assigned to
 *     anything, which covers a record added by mistake.
 */
const TechnicianService = {
  /**
   * @param {boolean} includeInactive - admin management needs the full list;
   *   assignment dropdowns want active staff only.
   */
  list: async (includeInactive = false) => {
    const query = db('technicians').orderBy('name', 'asc');
    if (!includeInactive) {
      query.where({ status: 'active' });
    }
    const technicians = await query.select(
      'id',
      'name',
      'phone',
      'email',
      'color_code',
      'status'
    );

    // How many jobs each is tied to — drives whether the UI may offer a
    // permanent delete, and warns before deactivating someone with work booked.
    const rows = await db.raw(
      `SELECT t.id,
              (SELECT COUNT(*) FROM bookings b WHERE b.assigned_technician_id = t.id)::int AS booking_count,
              (SELECT COUNT(*) FROM orders o WHERE o.assigned_technician_id = t.id)::int AS order_count
       FROM technicians t`
    );
    const counts = Object.fromEntries(
      rows.rows.map((r) => [r.id, { bookings: r.booking_count, orders: r.order_count }])
    );

    return {
      success: true,
      data: technicians.map((t) => ({
        ...t,
        assignment_counts: counts[t.id] || { bookings: 0, orders: 0 },
        can_delete:
          (counts[t.id]?.bookings || 0) === 0 && (counts[t.id]?.orders || 0) === 0
      }))
    };
  },

  create: async ({ name, phone, email, color_code }) => {
    const existing = await db('technicians').where({ phone }).first();
    if (existing) {
      throw new ConflictError(`${existing.name} already uses that phone number`);
    }

    const [technician] = await db('technicians')
      .insert({
        name,
        phone,
        email: email || null,
        color_code: color_code || '#0055CC',
        status: 'active'
      })
      .returning('*');

    logger.info('Technician created', { technicianId: technician.id, name });
    return { success: true, data: technician };
  },

  update: async (id, updates) => {
    const technician = await TechnicianModel.findById(id);
    if (!technician) {
      throw new NotFoundError('Technician not found');
    }

    if (updates.phone && updates.phone !== technician.phone) {
      const clash = await db('technicians').where({ phone: updates.phone }).first();
      if (clash) {
        throw new ConflictError(`${clash.name} already uses that phone number`);
      }
    }

    const [updated] = await db('technicians')
      .where({ id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    logger.info('Technician updated', { technicianId: id, fields: Object.keys(updates) });
    return { success: true, data: updated };
  },

  /**
   * Permanent deletion — refused if they have ever been assigned, because that
   * history belongs to the customer's record, not just ours.
   */
  remove: async (id) => {
    const technician = await TechnicianModel.findById(id);
    if (!technician) {
      throw new NotFoundError('Technician not found');
    }

    const [{ bookings, orders }] = (
      await db.raw(
        `SELECT (SELECT COUNT(*) FROM bookings WHERE assigned_technician_id = ?)::int AS bookings,
                (SELECT COUNT(*) FROM orders   WHERE assigned_technician_id = ?)::int AS orders`,
        [id, id]
      )
    ).rows;

    if (bookings > 0 || orders > 0) {
      throw new ValidationError(
        `${technician.name} is assigned to ${bookings} booking(s) and ${orders} order(s), ` +
          `so the record cannot be deleted without losing that history. ` +
          `Deactivate them instead — they will no longer appear for new assignments.`
      );
    }

    await db('technicians').where({ id }).del();
    logger.info('Technician deleted', { technicianId: id, name: technician.name });
    return { success: true, data: { id, deleted: true } };
  }
};

export default TechnicianService;
