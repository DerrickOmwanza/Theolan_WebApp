import Joi from 'joi';
import BookingService from '../services/bookingService.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { validate } from '../utils/validate.js';

// ============================================================
// Validation Schemas
// ============================================================

// Mirrors frontend/src/data/taxonomy.js SERVICE_TYPES and bookings_service_type_check.
// NOTE: bookings use 'curtain_wall' (singular) while product categories use
// 'curtain_walls' (plural) — a pre-existing inconsistency, preserved on purpose.
const SERVICE_TYPES = ['windows', 'doors', 'curtain_wall', 'partitions', 'balustrades', 'glazing', 'shower_cubicles', 'aluminium_fabrications', 'stainless_steel_railings', 'frameless_glass', 'gypsum_ceilings', 'kitchen_cabinets', 'floor_tiling'];
const PROPERTY_TYPES = ['residential', 'commercial', 'industrial'];
// 'whatsapp' is deliberately NOT accepted for new bookings — it was offered
// without any integration behind it, so it silently became an SMS. See #51.
//
// The DATABASE constraint still permits it, on purpose: existing bookings hold
// that value and a migration narrowing the constraint would fail against them.
// notificationService still handles it for those legacy rows.
const CONTACT_METHODS = ['sms', 'email'];
const BOOKING_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'];

const createBookingSchema = Joi.object({
  service_type: Joi.string()
    .valid(...SERVICE_TYPES)
    .required()
    .messages({ 'any.only': 'Service type must be one of: ' + SERVICE_TYPES.join(', ') }),
  property_type: Joi.string()
    .valid(...PROPERTY_TYPES)
    .optional(),
  location: Joi.string()
    .trim()
    .min(3)
    .max(255)
    .required()
    .messages({ 'string.empty': 'Location is required' }),
  scheduled_at: Joi.date().iso().greater('now').required().messages({
    'date.greater': 'Booking must be scheduled for a future date/time',
    'date.format': 'scheduled_at must be a valid ISO 8601 date'
  }),
  contact_method: Joi.string()
    .valid(...CONTACT_METHODS)
    .optional()
    .default('sms'),
  notes: Joi.string().trim().max(1000).allow('', null).optional()
});

const updateBookingSchema = Joi.object({
  status: Joi.string()
    .valid('scheduled', 'cancelled')
    .required()
    .messages({ 'any.only': 'Clients can only set status to scheduled or cancelled' }),
  reason: Joi.string().trim().max(500).allow('', null).optional(),
  scheduled_at: Joi.date()
    .iso()
    .greater('now')
    .optional()
    .messages({ 'date.greater': 'New date/time must be in the future' })
}).or('status', 'scheduled_at');

const availableSlotsQuerySchema = Joi.object({
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional()
});

/**
 * Admins can also close a visit out.
 *
 * 🔴 'completed' and 'no_show' existed in the database CHECK constraint, in the
 * filter tabs and in the analytics counts — but NOTHING could ever set them,
 * because this was the only update path and it permitted only scheduled and
 * cancelled. Every past visit therefore stayed "Scheduled" forever, those two
 * filter tabs were permanently empty, and analytics always reported zero
 * completed bookings. Audit log #56.
 */
const adminUpdateBookingSchema = Joi.object({
  status: Joi.string()
    .valid('scheduled', 'cancelled', 'completed', 'no_show')
    .required(),
  reason: Joi.string().trim().max(500).allow('', null).optional(),
  scheduled_at: Joi.date()
    .iso()
    .greater('now')
    .optional()
    .messages({ 'date.greater': 'New date/time must be in the future' })
}).or('status', 'scheduled_at');

// null clears the assignment; a UUID assigns that technician.
const assignTechnicianSchema = Joi.object({
  technician_id: Joi.string().uuid().allow(null).required().messages({
    'string.guid': 'A valid technician must be selected',
    'any.required': 'technician_id is required (send null to unassign)'
  })
});

const listBookingsQuerySchema = Joi.object({
  status: Joi.string()
    .valid(...BOOKING_STATUSES)
    .optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0)
});

// ============================================================
// Booking Controller
// ============================================================

const BookingController = {
  /**
   * GET /api/v1/bookings/available-slots
   * Get available time slots for a date range.
   * @access Public (used by booking form before login)
   */
  getAvailableSlots: asyncHandler(async (req, res) => {
    const { start_date, end_date } = validate(availableSlotsQuerySchema, req.query);
    const result = await BookingService.getAvailableSlots(start_date, end_date);
    res.status(200).json(result);
  }),

  /**
   * POST /api/v1/bookings
   * Create a new site visit booking.
   * @access Private (requires authentication)
   */
  createBooking: asyncHandler(async (req, res) => {
    const data = validate(createBookingSchema, req.body);
    const result = await BookingService.createBooking(req.user.id, data);
    res.status(201).json(result);
  }),

  /**
   * GET /api/v1/bookings
   * List client's bookings with optional filters.
   * @access Private
   */
  listBookings: asyncHandler(async (req, res) => {
    const options = validate(listBookingsQuerySchema, req.query);
    const result = await BookingService.getClientBookings(req.user.id, options);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/bookings/:id
   * Get a single booking detail.
   * @access Private
   */
  getBooking: asyncHandler(async (req, res) => {
    const result = await BookingService.getBookingById(req.params.id, req.user.id);
    res.status(200).json(result);
  }),

  /**
   * PATCH /api/v1/bookings/:id
   * Cancel or reschedule a booking.
   * @access Private
   */
  updateBooking: asyncHandler(async (req, res) => {
    const isAdminAction = req.user?.role === 'admin';
    // Admins may additionally close a visit out as completed or no_show.
    // Clients remain limited to rescheduling or cancelling their own booking.
    const updates = validate(
      isAdminAction ? adminUpdateBookingSchema : updateBookingSchema,
      req.body
    );
    const result = await BookingService.updateBooking(req.params.id, req.user.id, updates, isAdminAction);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/bookings/admin
   * Admin lists all bookings with optional filters.
   * @access Private (admin only)
   */
  /**
   * PATCH /api/v1/bookings/:id/technician
   * Assign or clear the technician attending a site visit.
   */
  assignTechnician: asyncHandler(async (req, res) => {
    const { technician_id } = validate(assignTechnicianSchema, req.body);
    const result = await BookingService.assignTechnician(req.params.id, technician_id);
    res.status(200).json(result);
  }),

  adminListBookings: asyncHandler(async (req, res) => {
    const options = validate(listBookingsQuerySchema, req.query);
    const result = await BookingService.adminListBookings(options);
    res.status(200).json(result);
  })
};

export default BookingController;
