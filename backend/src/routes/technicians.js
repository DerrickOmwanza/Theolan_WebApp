import express from 'express';
import Joi from 'joi';
import TechnicianService from '../services/technicianService.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';
import { asyncHandler, ValidationError } from '../middlewares/errorHandler.js';

const router = express.Router();

// Mirrors the database CHECK constraints exactly (migration 2). Keeping these
// in step is what stops the "app accepts it, database rejects it" failures
// recorded in audit #36, #38 and #48.
const PHONE_PATTERN = /^\+254[0-9]{9}$/;
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const createSchema = Joi.object({
  name: Joi.string().trim().min(2).max(255).required().messages({
    'string.empty': 'Name is required'
  }),
  phone: Joi.string().trim().pattern(PHONE_PATTERN).required().messages({
    'string.pattern.base': 'Phone must be in the form +254XXXXXXXXX',
    'string.empty': 'Phone number is required'
  }),
  email: Joi.string().trim().email().allow('', null).optional(),
  color_code: Joi.string().trim().pattern(COLOR_PATTERN).optional().messages({
    'string.pattern.base': 'Colour must be a hex value such as #0055CC'
  })
});

const updateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(255).optional(),
  phone: Joi.string().trim().pattern(PHONE_PATTERN).optional().messages({
    'string.pattern.base': 'Phone must be in the form +254XXXXXXXXX'
  }),
  email: Joi.string().trim().email().allow('', null).optional(),
  color_code: Joi.string().trim().pattern(COLOR_PATTERN).optional().messages({
    'string.pattern.base': 'Colour must be a hex value such as #0055CC'
  }),
  status: Joi.string().valid('active', 'inactive').optional()
}).min(1);

const validate = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
  if (error) {
    throw new ValidationError(error.details[0].message);
  }
  return value;
};

/**
 * @route   GET /api/v1/technicians
 * @desc    List technicians. ?include_inactive=true for the management screen;
 *          active only (the default) for assignment dropdowns.
 * @access  Private (admin only — exposes staff contact details)
 */
router.get(
  '/',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const includeInactive = req.query.include_inactive === 'true';
    const result = await TechnicianService.list(includeInactive);
    res.status(200).json(result);
  })
);

/**
 * @route   POST /api/v1/technicians
 * @access  Private (admin only)
 */
router.post(
  '/',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const data = validate(createSchema, req.body);
    const result = await TechnicianService.create(data);
    res.status(201).json(result);
  })
);

/**
 * @route   PATCH /api/v1/technicians/:id
 * @desc    Edit details, or set status to deactivate/reactivate
 * @access  Private (admin only)
 */
router.patch(
  '/:id',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const data = validate(updateSchema, req.body);
    const result = await TechnicianService.update(req.params.id, data);
    res.status(200).json(result);
  })
);

/**
 * @route   DELETE /api/v1/technicians/:id
 * @desc    Permanent removal — refused if they have ever been assigned
 * @access  Private (admin only)
 */
router.delete(
  '/:id',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const result = await TechnicianService.remove(req.params.id);
    res.status(200).json(result);
  })
);

export { router as technicianRoutes };
