import Joi from 'joi';
import bcrypt from 'bcryptjs';
import UserModel from '../models/userModel.js';
import AdminInviteModel from '../models/adminInviteModel.js';
import { asyncHandler, ValidationError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';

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

    // Check if user already exists
    const existingUser = await UserModel.findByPhone(invited_phone);
    if (existingUser) {
      throw new ValidationError('User with this phone number already exists');
    }

    // Create invite
    const invite = await AdminInviteModel.create({
      invited_name,
      invited_phone,
      invited_email,
      invited_by: req.user?.id // Get from authenticated admin
    });

    // Construct invite link (frontend URL + token)
    const inviteLink = `${process.env.FRONTEND_URL || 'https://olanallumint.co.ke'}/admin/activate/${invite.token}`;

    logger.info('Admin invite created', {
      invited_email,
      invited_by: req.user?.id
    });

    res.status(201).json({
      success: true,
      message: 'Admin invite created successfully',
      data: {
        invited_name,
        invited_phone,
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
  })
};

export default AdminController;
