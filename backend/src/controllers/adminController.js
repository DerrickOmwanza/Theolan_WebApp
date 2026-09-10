import Joi from 'joi';
import bcrypt from 'bcryptjs';
import UserModel from '../models/userModel.js';
import AdminInviteModel from '../models/adminInviteModel.js';
import {
  asyncHandler,
  ValidationError,
  NotFoundError,
  AuthorizationError
} from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';
import { normalizePhone, isValidKenyanPhone } from '../utils/auth.js';

const BCRYPT_SALT_ROUNDS = 10;

// ============================================================
// Validation Schemas (Joi)
// ============================================================

const passwordSchema = Joi.string()
  .required()
  .min(8)
  .pattern(/[A-Z]/, 'uppercase letter')
  .pattern(/[a-z]/, 'lowercase letter')
  .pattern(/[0-9]/, 'digit')
  .messages({
    'string.min': 'Password must be at least 8 characters',
    'string.pattern.name': 'Password must contain at least one {#name}'
  });

const inviteAdminSchema = Joi.object({
  invited_name: Joi.string().trim().min(2).max(255).required(),
  invited_phone: Joi.string().required(),
  invited_email: Joi.string().email().required()
});

const activateAdminSchema = Joi.object({
  password: passwordSchema
});

const adminStatusSchema = Joi.object({
  is_active: Joi.boolean().required()
});

const uuidSchema = Joi.string().uuid().required();

const validate = (schema, body) => {
  const { error, value } = schema.validate(body, { abortEarly: false, stripUnknown: true });
  if (error) {
    const details = error.details.map((d) => ({
      field: d.context?.key,
      issue: d.message
    }));
    throw new ValidationError(error.details[0].message, details);
  }
  return value;
};

// ============================================================
// Admin Controller - Invite System (replaces old setup endpoint)
// ============================================================

const AdminController = {
  /**
   * POST /api/v1/admin/invite
   * Create a new admin invite (admin-only).
   * Returns invite link for admin to share.
   */
  inviteAdmin: asyncHandler(async (req, res) => {
    const { invited_name, invited_phone, invited_email } = validate(inviteAdminSchema, req.body);

    // Normalize and validate the phone up front, using the same helpers the
    // signup flow uses. Without this, a badly formatted number is only caught
    // by the users table CHECK constraint at ACTIVATION time — i.e. after the
    // invitee has already set a password, which is a terrible place to fail.
    const normalizedPhone = normalizePhone(invited_phone);
    if (!normalizedPhone || !isValidKenyanPhone(normalizedPhone)) {
      throw new ValidationError(
        'Phone number must be a valid East African number (e.g. +254XXXXXXXXX)'
      );
    }

    // Check if user already exists
    const existingUser = await UserModel.findByPhone(normalizedPhone);
    if (existingUser) {
      throw new ValidationError('User with this phone number already exists');
    }

    // Create invite — store the NORMALIZED phone, since this is the value the
    // user account will be created with at activation time.
    const invite = await AdminInviteModel.create({
      invited_name,
      invited_phone: normalizedPhone,
      invited_email,
      invited_by: req.user?.id // Get from authenticated admin
    });

    // Construct invite link (frontend URL + token)
    const inviteLink = `${process.env.FRONTEND_URL || 'https://theolanalumint.co.ke'}/admin/activate/${invite.token}`;

    logger.info('Admin invite created', {
      invited_email,
      invited_by: req.user?.id
    });

    res.status(201).json({
      success: true,
      message: 'Admin invite created successfully',
      data: {
        invited_name,
        invited_phone: normalizedPhone,
        invited_email,
        invite_link: inviteLink,
        expires_at: invite.expires_at
      }
    });
  }),

  /**
   * GET /api/v1/admin/invite/:token
   * Validate an invite token and return basic info.
   * Public endpoint - no auth required.
   */
  validateInvite: asyncHandler(async (req, res) => {
    const { token } = req.params;

    const invite = await AdminInviteModel.findValidByToken(token);
    if (!invite) {
      throw new ValidationError('Invalid, expired, or already used invite token');
    }

    res.json({
      success: true,
      data: {
        invited_name: invite.invited_name,
        invited_email: invite.invited_email,
        expires_at: invite.expires_at
      }
    });
  }),

  /**
   * POST /api/v1/admin/invite/:token/activate
   * Activate an invite and create the admin account.
   * Public endpoint - no auth required.
   */
  activateAdmin: asyncHandler(async (req, res) => {
    const { token } = req.params;
    const { password } = validate(activateAdminSchema, req.body);

    // Get valid invite
    const invite = await AdminInviteModel.findValidByToken(token);
    if (!invite) {
      throw new ValidationError('Invalid, expired, or already used invite token');
    }

    // Check if user already exists (race condition protection)
    const existingUser = await UserModel.findByPhone(invite.invited_phone);
    if (existingUser) {
      throw new ValidationError('User already exists for this phone number');
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    // Create admin user
    const user = await UserModel.create({
      name: invite.invited_name,
      phone: invite.invited_phone,
      email: invite.invited_email,
      password_hash,
      role: 'admin',
      phone_verified: true,
      phone_verified_at: new Date(),
      is_active: true,
      notification_preference: 'sms'
    });

    // Mark invite as activated
    await AdminInviteModel.markAsActivated(token);

    logger.info('Admin account activated via invite', {
      userId: user.id,
      invited_email: invite.invited_email
    });

    res.status(201).json({
      success: true,
      message: 'Admin account created successfully. Please login.',
      data: {
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role
      }
    });
  }),

  // ============================================================
  // Admin Management
  // ============================================================

  /**
   * GET /api/v1/admin/admins
   * List all admin accounts (admin-only).
   */
  listAdmins: asyncHandler(async (req, res) => {
    const admins = await UserModel.listAdmins();

    res.json({
      success: true,
      data: {
        admins,
        // Lets the UI reason about the last-admin rule without a second call
        active_count: admins.filter((a) => a.is_active).length,
        current_admin_id: req.user?.id
      }
    });
  }),

  /**
   * PATCH /api/v1/admin/admins/:id/status
   * Activate or deactivate an admin account (admin-only).
   *
   * Guards, in order:
   *   1. Target must exist and be an admin
   *   2. You cannot change your own status (prevents self-lockout)
   *   3. You cannot deactivate the last active admin (prevents total lockout)
   *
   * These are enforced here, not just in the UI — the UI can be bypassed.
   */
  updateAdminStatus: asyncHandler(async (req, res) => {
    const { error: idError } = uuidSchema.validate(req.params.id);
    if (idError) {
      throw new ValidationError('Invalid admin id');
    }
    const { id } = req.params;
    const { is_active } = validate(adminStatusSchema, req.body);

    const target = await UserModel.findById(id);
    if (!target || target.role !== 'admin') {
      throw new NotFoundError('Admin account not found');
    }

    if (req.user?.id === id) {
      throw new AuthorizationError(
        'You cannot change the status of your own account'
      );
    }

    if (is_active === false) {
      const activeAdmins = await UserModel.countActiveAdmins();
      if (activeAdmins <= 1 && target.is_active) {
        throw new ValidationError(
          'Cannot deactivate the last active admin — the dashboard would become unreachable'
        );
      }
    }

    const updated = await UserModel.update(id, { is_active });

    // Kill existing sessions immediately on deactivation. The auth middleware
    // already rejects inactive users, but revoking refresh tokens stops the
    // deactivated account from silently minting new access tokens.
    if (is_active === false) {
      await UserModel.revokeAllUserTokens(id);
    }

    logger.info('Admin status changed', {
      targetUserId: id,
      is_active,
      changedBy: req.user?.id
    });

    res.json({
      success: true,
      message: is_active
        ? 'Admin account reactivated'
        : 'Admin account deactivated',
      data: {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: updated.email,
        is_active: updated.is_active
      }
    });
  }),

  /**
   * GET /api/v1/admin/invites
   * List recent invites (admin-only). Tokens are never returned.
   */
  listInvites: asyncHandler(async (req, res) => {
    // Flip any lapsed 'pending' rows to 'expired' first so the list is honest
    // about which links still work.
    await AdminInviteModel.expireOldInvites();
    const invites = await AdminInviteModel.listRecent();

    res.json({
      success: true,
      data: { invites }
    });
  }),

  /**
   * DELETE /api/v1/admin/invites/:id
   * Revoke a pending invite (admin-only) — the link stops working immediately.
   */
  revokeInvite: asyncHandler(async (req, res) => {
    const { error: idError } = uuidSchema.validate(req.params.id);
    if (idError) {
      throw new ValidationError('Invalid invite id');
    }
    const { id } = req.params;

    const existing = await AdminInviteModel.findById(id);
    if (!existing) {
      throw new NotFoundError('Invite not found');
    }
    if (existing.status !== 'pending') {
      throw new ValidationError(
        `This invite is already ${existing.status} and cannot be revoked`
      );
    }

    const revoked = await AdminInviteModel.revokeById(id);

    logger.info('Admin invite revoked', {
      inviteId: id,
      revokedBy: req.user?.id
    });

    res.json({
      success: true,
      message: 'Invite revoked — the link no longer works',
      data: revoked
    });
  })
};

export default AdminController;
