import Joi from 'joi';
import OrderService from '../services/orderService.js';
import PaymentService from '../services/paymentService.js';
import { asyncHandler, ValidationError } from '../middlewares/errorHandler.js';

const ORDER_STATUSES = ['quoted', 'confirmed', 'fabrication', 'ready', 'installed', 'cancelled'];

const createOrderSchema = Joi.object({
  product_summary: Joi.string().trim().min(3).max(500).required(),
  // 🔴 WAS MISSING — and `stripUnknown: true` therefore deleted it silently.
  // The quote calculator has always sent product_id, the column and its index
  // have existed since migration 10, and every order still stored NULL. The
  // API returned 200 and discarded it, so "Most Requested Products" reported
  // every single order as "Other / custom" and the client's whole reason for
  // wanting analytics — knowing what customers prefer — was defeated.
  // This is hard rule #7, now for the THIRD time (profile updates, gallery
  // edits, and here).
  product_id: Joi.string().uuid().allow(null).optional(),
  dimensions_notes: Joi.string().trim().max(2000).allow('', null).optional(),
  total_price_kes: Joi.number().positive().required(),
  deposit_amount_kes: Joi.number().positive().allow(null).optional()
});

const updateOrderSchema = Joi.object({
  status: Joi.string()
    .valid(...ORDER_STATUSES)
    .required(),
  milestone_title: Joi.string().trim().max(255).allow('', null).optional(),
  milestone_description: Joi.string().trim().max(2000).allow('', null).optional()
});

// The official price, set by an admin after the site visit. Deposit is optional
// — it defaults to 40% of the total in the service layer.
const updatePricingSchema = Joi.object({
  total_price_kes: Joi.number().positive().required().messages({
    'number.positive': 'Total price must be greater than zero',
    'any.required': 'Total price is required'
  }),
  deposit_amount_kes: Joi.number().positive().allow(null).optional()
});

// Installation scheduling. Both fields optional so a date can be set before a
// fitter is allocated, or vice versa — but at least one must be present.
const scheduleInstallationSchema = Joi.object({
  scheduled_installation_at: Joi.date().iso().allow(null).optional().messages({
    'date.format': 'Installation date must be a valid date'
  }),
  technician_id: Joi.string().uuid().allow(null).optional().messages({
    'string.guid': 'A valid technician must be selected'
  })
}).or('scheduled_installation_at', 'technician_id');

const listOrdersQuerySchema = Joi.object({
  status: Joi.string()
    .valid(...ORDER_STATUSES)
    .optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0)
});

const validate = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
  if (error) {
    const details = error.details.map((d) => ({
      field: d.context?.key,
      issue: d.message
    }));
    throw new ValidationError(error.details[0].message, details);
  }
  return value;
};

const OrderController = {
  /**
   * POST /api/v1/orders
   * Create a new order.
   * @access Private (client)
   */
  createOrder: asyncHandler(async (req, res) => {
    const data = validate(createOrderSchema, req.body);
    const result = await OrderService.createOrder(req.user.id, data);
    res.status(201).json(result);
  }),

  /**
   * GET /api/v1/orders
   * List client's orders with optional filters.
   * @access Private (client)
   */
  listOrders: asyncHandler(async (req, res) => {
    const options = validate(listOrdersQuerySchema, req.query);
    const result = await OrderService.getClientOrders(req.user.id, options);
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/orders/:id
   * Get order detail with timeline.
   * @access Private (client — own orders only)
   */
  getOrder: asyncHandler(async (req, res) => {
    const result = await OrderService.getOrderDetail(req.params.id, req.user.id);
    res.status(200).json(result);
  }),

  /**
   * PATCH /api/v1/orders/:id
   * Admin updates order status (state machine enforced).
   * @access Private (admin only — enforced by route middleware)
   */
  updateOrderStatus: asyncHandler(async (req, res) => {
    const { status, milestone_title, milestone_description } = validate(
      updateOrderSchema,
      req.body
    );
    const result = await OrderService.transitionStatus(req.params.id, status, {
      milestone_title,
      milestone_description
    });
    res.status(200).json(result);
  }),

  /**
   * GET /api/v1/orders/admin
   * Admin lists all orders with optional filters.
   * @access Private (admin only)
   */
  /**
   * PATCH /api/v1/orders/:id/pricing
   * Admin sets the official price after a site visit. Deposit defaults to 40%.
   */
  updateOrderPricing: asyncHandler(async (req, res) => {
    const data = validate(updatePricingSchema, req.body);
    const result = await OrderService.updatePricing(req.params.id, data);
    res.status(200).json(result);
  }),

  /**
   * PATCH /api/v1/orders/:id/installation
   * Set when the installation happens and who is fitting it.
   */
  scheduleInstallation: asyncHandler(async (req, res) => {
    const data = validate(scheduleInstallationSchema, req.body);
    const result = await OrderService.scheduleInstallation(req.params.id, data);
    res.status(200).json(result);
  }),

  adminListOrders: asyncHandler(async (req, res) => {
    const options = validate(listOrdersQuerySchema, req.query);
    const result = await OrderService.adminListOrders(options);

    // Housekeeping — recovers payments whose M-Pesa callback never arrived, so
    // money a customer actually paid gets credited even if their browser closed
    // before the poll resolved. Throttled, not awaited, cannot fail this request.
    PaymentService.maybeReconcilePendingPayments();

    res.status(200).json(result);
  })
};

export default OrderController;
