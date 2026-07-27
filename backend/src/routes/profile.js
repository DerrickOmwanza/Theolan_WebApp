import express from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middlewares/authMiddleware.js';
import ProfileController from '../controllers/profileController.js';

const router = express.Router();

/**
 * Phone-change OTP requests actually send SMS, which costs money. The
 * /api/v1/profile router is NOT behind the authLimiter used for /auth, so
 * without this an authenticated user could spam SMS to arbitrary numbers.
 */
const phoneChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'RATE_LIMITED',
    message: 'Too many phone change requests. Please try again in 15 minutes.'
  }
});

/**
 * @route   GET /api/v1/profile/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', protect, ProfileController.getProfile);

/**
 * @route   PATCH /api/v1/profile/me
 * @desc    Update user profile
 * @access  Private
 */
router.patch('/me', protect, ProfileController.updateProfile);

/**
 * @route   POST /api/v1/profile/change-password
 * @desc    Change user password
 * @access  Private
 */
router.post('/change-password', protect, ProfileController.changePassword);

/**
 * @route   POST /api/v1/profile/phone/request
 * @desc    Step 1 of changing phone number — sends an OTP to the NEW number.
 *          Requires the current password; nothing changes at this stage.
 * @access  Private
 *
 * Body: { "new_phone": "+254712345678", "current_password": "..." }
 */
router.post('/phone/request', protect, phoneChangeLimiter, ProfileController.requestPhoneChange);

/**
 * @route   POST /api/v1/profile/phone/confirm
 * @desc    Step 2 — verifies the OTP, applies the change, and revokes ALL
 *          sessions, since the login identifier has changed.
 * @access  Private
 *
 * Body: { "new_phone": "+254712345678", "code": "123456" }
 */
router.post('/phone/confirm', protect, ProfileController.confirmPhoneChange);

export { router as profileRoutes };
export default router;
