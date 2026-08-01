import { db } from '../config/database.js';

/**
 * Technician queries.
 *
 * The technicians table, its seed data and its colour codes have existed since
 * migration 2 and are joined into bookings and orders — but nothing ever
 * assigned one, so `assigned_technician_id` was always null on both. This model
 * exists to close that gap. See audit log #50.
 */
const TechnicianModel = {
  /**
   * Active technicians only — an inactive one must not appear in an assignment
   * dropdown, though existing assignments to them still resolve via findById.
   */
  findAllActive: () => {
    return db('technicians')
      .where({ status: 'active' })
      .orderBy('name', 'asc')
      .select('id', 'name', 'phone', 'email', 'color_code', 'status');
  },

  findById: (id) => {
    return db('technicians').where({ id }).first();
  }
};

export default TechnicianModel;
