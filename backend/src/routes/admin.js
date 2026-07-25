import express from 'express';
import AdminController from '../controllers/adminController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

/**
 * @route   POST /api/v1/admin/invite
 * @desc    Create a new admin invite (only for existing admins)
 * @access  Protected - require('admin')
 *
 * USAGE:
 * POST https://olan-backend-alsj.onrender.com/api/v1/admin/invite
 * Headers: { "Content-Type": "application/json", "Authorization": "Bearer <token>" }
 * Body: {
 *   "invited_name": "New Admin Name",
 *   "invited_phone": "+254712345678",
 *   "invited_email": "newadmin@example.com"
 * }
 * Response: { invite_link: "https://olanallumint.co.ke/admin/activate/<token>" }
 */
router.post('/invite', protect, authorize('admin'), AdminController.inviteAdmin);

/**
 * @route   GET /api/v1/admin/invite/:token
 * @desc    Validate invite token and return basic info
 * @access  Public
 */
router.get('/invite/:token', AdminController.validateInvite);

/**
 * @route   POST /api/v1/admin/invite/:token/activate
 * @desc    Activate invite and create admin account
 * @access  Public
 *
 * USAGE:
 * POST https://olan-backend-alsj.onrender.com/api/v1/admin/invite/<token>/activate
 * Headers: { "Content-Type": "application/json" }
 * Body: {
 *   "password": "SecurePassword123"
 * }
 */
router.post('/invite/:token/activate', AdminController.activateAdmin);

export default router;
