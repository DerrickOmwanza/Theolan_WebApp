import { db } from '../config/database.js';
import crypto from 'crypto';

/**
 * AdminInvite Model
 * Data access layer for admin invite records.
 */
const AdminInviteModel = {
  /**
   * Generate a secure random token for invites.
   */
  generateToken: () => {
    return crypto.randomBytes(32).toString('hex');
  },

  /**
   * Create a new admin invite.
   */
  create: async (data, expiresInHours = 48) => {
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + expiresInHours);
    const [invite] = await db('admin_invites').insert({
      invited_name: data.invited_name,
      invited_phone: data.invited_phone,
      invited_email: data.invited_email,
      invited_by: data.invited_by,
      token: AdminInviteModel.generateToken(),
      expires_at: expiresAt
    }).returning('*');
    return invite;
  },

  /**
   * Find invite by token.
   */
  findByToken: (token) => {
    return db('admin_invites').where({ token }).first();
  },

  /**
   * Find valid (non-expired, non-activated) invite by token.
   */
  findValidByToken: async (token) => {
    const invite = await db('admin_invites')
      .where({ token })
      .andWhere('status', 'pending')
      .andWhere('expires_at', '>', db.fn.now())
      .first();
    return invite;
  },

  /**
   * Mark an invite as activated.
   */
  markAsActivated: async (token) => {
    await db('admin_invites')
      .where({ token })
      .update({
        status: 'activated',
        activated_at: db.fn.now()
      });
  },

  /**
   * Expire invitations that have passed their expiry time.
   */
  expireOldInvites: async () => {
    const result = await db('admin_invites')
      .where('status', 'pending')
      .andWhere('expires_at', '<', db.fn.now())
      .update({ status: 'expired' });
    return result;
  },

  /**
   * Delete an invite (for cleanup).
   */
  delete: async (token) => {
    await db('admin_invites').where({ token }).del();
  }
};

export default AdminInviteModel;