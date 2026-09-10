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
 * Response: { invite_link: "https://theolanalumint.co.ke/admin/activate/<token>" }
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

/**
 * @route   GET /api/v1/admin/invites
 * @desc    List recent invites (tokens are never returned)
 * @access  Protected - require('admin')
 *
 * NOTE: registered as '/invites' (plural) so it cannot collide with the
 * public '/invite/:token' route above.
 */
router.get('/invites', protect, authorize('admin'), AdminController.listInvites);

/**
 * @route   DELETE /api/v1/admin/invites/:id
 * @desc    Revoke a pending invite — its link stops working immediately
 * @access  Protected - require('admin')
 */
router.delete(
  '/invites/:id',
  protect,
  authorize('admin'),
  AdminController.revokeInvite
);

/**
 * @route   GET /api/v1/admin/admins
 * @desc    List all admin accounts
 * @access  Protected - require('admin')
 */
router.get('/admins', protect, authorize('admin'), AdminController.listAdmins);

/**
 * @route   PATCH /api/v1/admin/admins/:id/status
 * @desc    Activate or deactivate an admin account
 * @access  Protected - require('admin')
 *
 * Body: { "is_active": false }
 *
 * Refuses to change your own status, and refuses to deactivate the last
 * active admin.
 */
router.patch(
  '/admins/:id/status',
  protect,
  authorize('admin'),
  AdminController.updateAdminStatus
);

export default router;
