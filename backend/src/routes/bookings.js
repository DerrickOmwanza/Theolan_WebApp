import express from 'express';
import BookingController from '../controllers/bookingController.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

// ============================================================
// PUBLIC ENDPOINTS (no authentication required)
// ============================================================

/**
 * @route   GET /api/v1/bookings/available-slots
 * @desc    Get available time slots for the booking form
 * @access  Public
 * @query   start_date (ISO), end_date (ISO)
 */
router.get('/available-slots', BookingController.getAvailableSlots);

// ============================================================
// PROTECTED ENDPOINTS (require authentication)
// ============================================================

/**
 * @route   POST /api/v1/bookings
 * @desc    Create a new site visit booking
 * @access  Private (client)
 */
router.post('/', protect, BookingController.createBooking);

/**
 * @route   GET /api/v1/bookings
 * @desc    List client's bookings
 * @access  Private (client)
 * @query   status, limit, offset
 */
router.get('/', protect, BookingController.listBookings);

/**
 * @route   GET /api/v1/bookings/admin
 * @desc    Admin lists all bookings with optional filters
 * @access  Private (admin only)
 */
router.get('/admin', protect, authorize('admin'), BookingController.adminListBookings);

/**
 * @route   GET /api/v1/bookings/:id
 * @desc    Get a single booking detail
 * @access  Private (client — own bookings only)
 * NOTE: This route must come AFTER specific routes like /admin and /available-slots
 * to avoid matching those paths as if they were IDs.
 */
router.get('/:id', protect, BookingController.getBooking);

/**
 * @route   PATCH /api/v1/bookings/:id
 * @desc    Cancel or reschedule a booking
 * @access  Private (client — own bookings only)
 */
/**
 * @route   PATCH /api/v1/bookings/:id/technician
 * @desc    Assign or clear the technician attending this visit
 * @access  Private (admin only)
 *
 * Declared BEFORE '/:id' so the more specific path matches first.
 */
router.patch(
  '/:id/technician',
  protect,
  authorize('admin'),
  BookingController.assignTechnician
);

router.patch('/:id', protect, BookingController.updateBooking);

export { router as bookingRoutes };
export default router;
