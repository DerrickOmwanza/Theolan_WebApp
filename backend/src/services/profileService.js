import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import UserModel from '../models/userModel.js';
import { ValidationError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';
import { normalizePhone, isValidKenyanPhone } from '../utils/auth.js';
import { sendSMS } from './smsService.js';

const BCRYPT_SALT_ROUNDS = 10;
const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 10;

// OTP type for phone-change verification. `otp_codes.type` is an unconstrained
// varchar, so this needs no migration.
const PHONE_CHANGE_OTP_TYPE = 'phone_change';

/**
 * Generate a cryptographically random numeric OTP code.
 * Mirrors the private helper of the same name in authService.js — kept local
 * rather than shared to avoid editing the auth flow for this feature.
 */
const generateOTPCode = () => {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH) - 1;
  return crypto.randomInt(min, max + 1).toString();
};

const ProfileService = {
  /**
   * GET /api/v1/profile/me
   * Get current user profile
   */
  getProfile: async (userId) => {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new ValidationError('User not found');
    }

    return {
      success: true,
      data: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        notification_preference: user.notification_preference,
        phone_verified: user.phone_verified,
        created_at: user.created_at
      }
    };
  },

  /**
   * UPDATE /api/v1/profile/me
   * Update user profile information
   */
  updateProfile: async (userId, updates) => {
    const { name, email, notification_preference } = updates;

    // Build update object
    const updateData = {};

    if (name) {
      updateData.name = name;
    }

    if (email) {
      // Check if email is already used by another user
      const existingUser = await UserModel.findByEmail(email);
      if (existingUser && existingUser.id !== userId) {
        throw new ValidationError('Email already in use');
      }
      updateData.email = email;
    }

    if (notification_preference) {
      updateData.notification_preference = notification_preference;
    }

    const user = await UserModel.update(userId, updateData);

    logger.info('Profile updated', { userId });

    return {
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        notification_preference: user.notification_preference
      }
    };
  },

  /**
   * PASSWORD CHANGE /api/v1/profile/change-password
   * Change user password (requires current password)
   */
  changePassword: async (userId, currentPassword, newPassword) => {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new ValidationError('User not found');
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      throw new ValidationError('Current password is incorrect');
    }

    // Hash new password
    const password_hash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

    // Update password
    await UserModel.update(userId, { password_hash });

    // Revoke all refresh tokens (force re-login on all devices)
    await UserModel.revokeAllUserTokens(userId);

    logger.info('Password changed', { userId });

    return {
      success: true,
      message: 'Password changed successfully. Please log in again.'
    };
  },

  // ============================================================
  // Phone Change (two-step: request OTP, then confirm)
  // ============================================================

  /**
   * STEP 1 — POST /api/v1/profile/phone/request
   *
   * Sends a verification OTP to the NEW number. Nothing is changed yet.
   *
   * Requires the current password: `otp_codes` rows carry no user_id, so
   * possession of a valid session alone must not be enough to retarget the
   * login identifier. This mirrors changePassword's existing guard.
   */
  requestPhoneChange: async (userId, rawNewPhone, currentPassword) => {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new ValidationError('User not found');
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      throw new ValidationError('Current password is incorrect');
    }

    const newPhone = normalizePhone(rawNewPhone);
    if (!newPhone || !isValidKenyanPhone(newPhone)) {
      throw new ValidationError(
        'Phone number must be a valid East African number (e.g. +254XXXXXXXXX)'
      );
    }

    if (newPhone === user.phone) {
      throw new ValidationError('That is already your phone number');
    }

    const existingUser = await UserModel.findByPhone(newPhone);
    if (existingUser) {
      throw new ValidationError('That phone number is already registered');
    }

    await UserModel.invalidatePreviousOTPs(newPhone, PHONE_CHANGE_OTP_TYPE);

    const otpCode = generateOTPCode();
    const expires_at = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await UserModel.saveOTP({
      phone: newPhone,
      code: otpCode,
      type: PHONE_CHANGE_OTP_TYPE,
      expires_at
    });

    const smsSent = await sendSMS(
      newPhone,
      `Your Olan Aluminium phone verification code is: ${otpCode}. Expires in ${OTP_EXPIRY_MINUTES} minutes.`
    );

    if (process.env.NODE_ENV === 'development' || !smsSent.sent) {
      logger.debug('DEV phone-change OTP - check server logs', {
        phone: newPhone,
        code: otpCode
      });
    }

    logger.info('Phone change requested', { userId });

    return {
      success: true,
      message: `Verification code sent to ${newPhone}`,
      data: { new_phone: newPhone, expires_in_minutes: OTP_EXPIRY_MINUTES }
    };
  },

  /**
   * STEP 2 — POST /api/v1/profile/phone/confirm
   *
   * Verifies the OTP sent to the new number, then applies the change and
   * revokes every session — the login identifier has changed, so all existing
   * sessions must be re-established.
   */
  confirmPhoneChange: async (userId, rawNewPhone, code) => {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new ValidationError('User not found');
    }

    const newPhone = normalizePhone(rawNewPhone);
    if (!newPhone || !isValidKenyanPhone(newPhone)) {
      throw new ValidationError('Invalid phone number');
    }

    const otp = await UserModel.findValidOTP(newPhone, code, PHONE_CHANGE_OTP_TYPE);
    if (!otp) {
      throw new ValidationError('Invalid or expired verification code');
    }

    // Re-check ownership at commit time — someone else could have registered
    // this number between the request and the confirmation.
    const existingUser = await UserModel.findByPhone(newPhone);
    if (existingUser && existingUser.id !== userId) {
      throw new ValidationError('That phone number is already registered');
    }

    await UserModel.markOTPUsed(otp.id);

    const updated = await UserModel.update(userId, {
      phone: newPhone,
      phone_verified: true,
      phone_verified_at: new Date()
    });

    // The login identifier changed — every existing session is now stale.
    await UserModel.revokeAllUserTokens(userId);

    logger.info('Phone number changed', { userId });

    return {
      success: true,
      message: 'Phone number updated. Please log in again with your new number.',
      data: { phone: updated.phone }
    };
  }
};

export default ProfileService;
