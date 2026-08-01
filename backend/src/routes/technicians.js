import express from 'express';
import TechnicianModel from '../models/technicianModel.js';
import { protect, authorize } from '../middlewares/authMiddleware.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

const router = express.Router();

/**
 * @route   GET /api/v1/technicians
 * @desc    List active technicians, for assignment dropdowns
 * @access  Private (admin only)
 *
 * Deliberately admin-only: technician phone numbers are staff contact details
 * and should not be exposed on public endpoints.
 */
router.get(
  '/',
  protect,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const technicians = await TechnicianModel.findAllActive();
    res.status(200).json({
      success: true,
      data: technicians.map((t) => ({
        id: t.id,
        name: t.name,
        phone: t.phone,
        email: t.email,
        color_code: t.color_code
      }))
    });
  })
);

export { router as technicianRoutes };
