import { db } from '../config/database.js';
import logger from '../middlewares/logger.js';
import { maskPhone } from '../utils/redact.js';

/**
 * User Model
 * Data access layer for users, OTP codes, and refresh tokens.
 * All database queries are centralized here — services never query directly.
 */
const UserModel = {
  // ============================================================
  // User Queries
  // ============================================================

  findById: (id) => {
    return db('users').where({ id, deleted_at: null }).first();
  },

  findByPhone: (phone) => {
    return db('users').where({ phone, deleted_at: null }).first();
  },

  findByEmail: (email) => {
    return db('users').where({ email, deleted_at: null }).first();
  },

  create: async (userData) => {
    const [user] = await db('users').insert(userData).returning('*');
    return user;
  },

  update: async (id, updates) => {
    const [user] = await db('users')
      .where({ id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');
    return user;
  },

  /**
   * List all admin accounts (excludes soft-deleted).
   * Password hashes are never selected.
   */
  listAdmins: () => {
    return db('users')
      .select(
        'id',
        'name',
        'phone',
        'email',
        'is_active',
        'phone_verified',
        'last_login_at',
        'created_at'
      )
      .where({ role: 'admin', deleted_at: null })
      .orderBy('created_at', 'asc');
  },

  /**
   * Count active, non-deleted admins.
   * Used to prevent deactivating the last remaining admin.
   */
  countActiveAdmins: async () => {
    const [row] = await db('users')
      .where({ role: 'admin', is_active: true, deleted_at: null })
      .count({ count: '*' });
    return parseInt(row.count, 10);
  },

  // ============================================================
  // OTP Queries
  // ============================================================

  saveOTP: (otpData) => {
    return db('otp_codes').insert(otpData);
  },

  /**
   * Find a valid (unused, unexpired) OTP code.
   * Enforces brute-force protection: rejects if attempts >= max.
   *
   * @param {string} phone - Normalized phone number
   * @param {string} code - OTP code entered by user
   * @param {string} type - OTP type (signup, login, password_reset)
   * @param {number} maxAttempts - Max allowed attempts (default 5)
   * @returns {Promise<Object|null>} - OTP record or null
   */
  findValidOTP: async (phone, code, type, maxAttempts = 5) => {
    // Find the most recent OTP of this type for this phone
    const otp = await db('otp_codes')
      .where({ phone, type, is_used: false })
      .where('expires_at', '>', new Date())
      .orderBy('created_at', 'desc')
      .first();

    if (!otp) {
      return null; // No valid OTP exists (expired or doesn't exist)
    }

    // Check brute-force: too many attempts
    if (otp.attempts >= maxAttempts) {
      logger.warn('OTP brute-force limit reached', { phone: maskPhone(phone), type, attempts: otp.attempts });
      return null;
    }

    // Increment attempt counter
    await db('otp_codes')
      .where({ id: otp.id })
      .update({ attempts: otp.attempts + 1 });

    // Check if code matches
    if (otp.code !== code) {
      return null; // Wrong code, but attempts incremented
    }

    return otp;
  },

  markOTPUsed: (id) => {
    return db('otp_codes')
      .where({ id })
      .update({
        is_used: true,
        used_at: db.fn.now()
      });
  },

  /**
   * Invalidate all existing OTPs for a phone/type combination.
   * Used when generating a new OTP to prevent reuse of old ones.
   */
  invalidatePreviousOTPs: (phone, type) => {
    return db('otp_codes')
      .where({ phone, type, is_used: false })
      .update({ is_used: true, used_at: db.fn.now() });
  },

  /**
   * Delete OTP codes and refresh tokens that can never be used again.
   *
   * WHY: nothing in this codebase ever pruned these. Every login inserts a
   * refresh_tokens row and every verification inserts an otp_codes row, both
   * kept forever — a slow leak that grows the database and gradually slows
   * queries over the years.
   *
   * Called opportunistically from normal request paths rather than a cron job,
   * because Render's free tier spins the service down when idle and a scheduled
   * task may simply never run (the same reasoning as the booking slot horizon).
   *
   * Deliberately conservative — only removes rows that are already dead:
   *   - OTPs that are expired or used, older than the retention window
   *   - refresh tokens that are expired or revoked, older than the window
   * Active sessions and valid codes are never touched.
   *
   * @param {number} retentionDays - grace period, keeps recent rows for audit
   * @returns {Promise<{otps: number, tokens: number}>} rows deleted
   */
  pruneExpiredAuthRows: async (retentionDays = 7) => {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const otps = await db('otp_codes')
      .where('created_at', '<', cutoff)
      .andWhere((qb) => qb.where('is_used', true).orWhere('expires_at', '<', db.fn.now()))
      .del();

    const tokens = await db('refresh_tokens')
      .where('created_at', '<', cutoff)
      .andWhere((qb) => qb.where('is_revoked', true).orWhere('expires_at', '<', db.fn.now()))
      .del();

    return { otps, tokens };
  },

  // ============================================================
  // Refresh Token Queries
  // ============================================================

  saveRefreshToken: (tokenData) => {
    return db('refresh_tokens').insert(tokenData);
  },

  findRefreshToken: (token) => {
    return db('refresh_tokens')
      .where({ token, is_revoked: false })
      .where('expires_at', '>', new Date())
      .first();
  },

  revokeRefreshToken: (token) => {
    return db('refresh_tokens')
      .where({ token })
      .update({ is_revoked: true });
  },

  revokeAllUserTokens: (userId) => {
    return db('refresh_tokens')
      .where({ user_id: userId, is_revoked: false })
      .update({ is_revoked: true });
  },

  // ============================================================
  // Analytics Methods
  // ============================================================

  getRepeatCustomerStats: async () => {
    const totalResult = await db('users')
      .where({ role: 'client', deleted_at: null })
      .count('id as total')
      .first();
    const total = parseInt(totalResult.total, 10) || 0;

    // Repeat customers = clients with more than one order
    const repeatResult = await db('orders')
      .select('client_id')
      .count('id as order_count')
      .groupBy('client_id')
      .having(db.raw('COUNT(id) > 1'));
    const repeat = repeatResult.length;

    const rate = total > 0 ? ((repeat / total) * 100).toFixed(1) : 0;
    return { total, repeat, rate };
  }
};

export default UserModel;
