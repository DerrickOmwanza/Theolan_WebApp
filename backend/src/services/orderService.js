import OrderModel from '../models/orderModel.js';
import TechnicianModel from '../models/technicianModel.js';
import UserModel from '../models/userModel.js';
// Channel-aware delivery with an email rescue — shared with bookings and
// payments so every customer notification reaches Safaricom users.
import { notifyClient } from './notificationService.js';
import { ValidationError, NotFoundError, AuthorizationError } from '../middlewares/errorHandler.js';
import logger from '../middlewares/logger.js';

// ============================================================
// Order State Machine
// Valid transitions: from → [allowed next states]
// ============================================================

// Deposit taken before work begins, as a fraction of the total price.
// 40% was specified by the client; the balance is paid in stages as the job
// progresses, recorded by staff as payments arrive.
const DEPOSIT_PERCENTAGE = 0.40;

const VALID_TRANSITIONS = {
  quoted: ['confirmed', 'cancelled'],
  confirmed: ['fabrication', 'cancelled'],
  fabrication: ['ready', 'cancelled'],
  ready: ['installed', 'cancelled'],
  installed: [],
  cancelled: []
};

/**
 * Generate the next order reference number (ORD001, ORD002, ...).
 */
const generateReferenceNumber = async () => {
  const latest = await OrderModel.getLatestReferenceNumber();
  if (!latest) return 'ORD001';
  const match = latest.match(/^ORD(\d+)$/);
  const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
  return `ORD${nextNum.toString().padStart(3, '0')}`;
};

const OrderService = {
  /**
   * Create a new order (typically after a confirmed booking + quotation).
   *
   * @param {string} clientId - User UUID (the client placing the order)
   * @param {Object} input - Order details
   * @returns {Promise<Object>} Created order with reference number
   */
  createOrder: async (clientId, input) => {
    const { product_summary, product_id, dimensions_notes, total_price_kes, deposit_amount_kes } =
      input;

    if (total_price_kes <= 0) {
      throw new ValidationError('Total price must be greater than 0');
    }

    const reference_number = await generateReferenceNumber();

    const order = await OrderModel.create({
      client_id: clientId,
      product_summary,
      // Persisted so analytics can join to products.category instead of
      // guessing from free text. Nullable: admin-created orders may have no
      // catalogue product.
      product_id: product_id || null,
      dimensions_notes: dimensions_notes || null,
      status: 'quoted',
      total_price_kes,
      paid_amount_kes: 0,
      payment_status: 'unpaid',
      deposit_amount: deposit_amount_kes || null,
      reference_number
    });

    // Create initial timeline event
    await OrderModel.addEvent({
      order_id: order.id,
      title: 'Order created',
      description: `Quote generated for ${product_summary}. Total: KES ${total_price_kes.toLocaleString()}.`,
      occurred_at: new Date()
    });

    logger.info('Order created', {
      orderId: order.id,
      referenceNumber: reference_number,
      clientId,
      totalKes: total_price_kes
    });

    return {
      success: true,
      data: {
        id: order.id,
        reference_number: order.reference_number,
        product_summary: order.product_summary,
        status: order.status,
        total_price_kes: parseFloat(order.total_price_kes),
        payment_status: order.payment_status,
        created_at: order.created_at
      }
    };
  },

  /**
   * List orders for a client.
   *
   * @param {string} clientId - Authenticated user's UUID
   * @param {Object} options - { status, limit, offset }
   * @returns {Promise<Object>} Paginated order list
   */
  getClientOrders: async (clientId, { status, limit = 20, offset = 0 } = {}) => {
    const { data, total } = await OrderModel.findByClient(clientId, { status, limit, offset });

    const orders = await Promise.all(
      data.map((o) => ({
        id: o.id,
        reference_number: o.reference_number,
        product_summary: o.product_summary,
        status: o.status,
        total_price_kes: parseFloat(o.total_price_kes),
        paid_amount_kes: parseFloat(o.paid_amount_kes),
        payment_status: o.payment_status,
        created_at: o.created_at,
        updated_at: o.updated_at,
        scheduled_installation_at: o.scheduled_installation_at
      }))
    );

    return {
      success: true,
      data: orders,
      pagination: { total, limit, offset }
    };
  },

  /**
   * Admin: List all orders with optional filters.
   *
   * @param {Object} options - { status, limit, offset }
   * @returns {Promise<Object>} Paginated order list with client info
   */
  adminListOrders: async ({ status, limit = 20, offset = 0 } = {}) => {
    const { data, total } = await OrderModel.adminFindAll({ status, limit, offset });

    const orders = data.map((o) => ({
      id: o.id,
      reference_number: o.reference_number,
      product_summary: o.product_summary,
      status: o.status,
      total_price_kes: parseFloat(o.total_price_kes),
      paid_amount_kes: parseFloat(o.paid_amount_kes),
      payment_status: o.payment_status,
      created_at: o.created_at,
      updated_at: o.updated_at,
      scheduled_installation_at: o.scheduled_installation_at,
      // Same key as the order-detail endpoint, so the admin UI reads one shape.
      assigned_technician: o.technician_name
        ? {
            id: o.assigned_technician_id,
            name: o.technician_name,
            phone: o.technician_phone
          }
        : null,
      client: o.client_name
        ? {
            name: o.client_name,
            phone: o.client_phone
          }
        : null
    }));

    return {
      success: true,
      data: orders,
      pagination: { total, limit, offset }
    };
  },

  /**
   * Get order detail with full timeline.
   * Clients can only view their own orders.
   *
   * @param {string} orderId - Order UUID
   * @param {string} clientId - Authenticated user's UUID
   * @returns {Promise<Object>} Order detail with timeline
   */
  getOrderDetail: async (orderId, clientId) => {
    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    // Clients can only view their own orders
    if (order.client_id !== clientId) {
      throw new AuthorizationError('You can only view your own orders');
    }

    // Get timeline events
    const events = await OrderModel.getEvents(orderId);
    const timeline = events.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      occurred_at: e.occurred_at,
      is_current: e.is_current
    }));

    // Resolve the assigned installer, if there is one.
    const technician = order.assigned_technician_id
      ? await TechnicianModel.findById(order.assigned_technician_id)
      : null;

    return {
      success: true,
      data: {
        id: order.id,
        reference_number: order.reference_number,
        product_summary: order.product_summary,
        dimensions_notes: order.dimensions_notes,
        status: order.status,
        total_price_kes: parseFloat(order.total_price_kes),
        paid_amount_kes: parseFloat(order.paid_amount_kes),
        // The deposit required before work begins (40% of the total). This was
        // MISSING from the response, so the customer's dashboard could only ever
        // show the full price — the deposit figure existed in the database and
        // was used to charge them, but was never sent to the client.
        deposit_amount_kes: order.deposit_amount ? parseFloat(order.deposit_amount) : null,
        payment_status: order.payment_status,
        scheduled_installation_at: order.scheduled_installation_at,
        // Was hardcoded null with "will be populated when admin assigns" — but
        // nothing assigned, and nothing read it back either. Now that
        // scheduleInstallation() exists, actually resolve the technician or the
        // customer still sees nobody. Audit log #50.
        assigned_technician: technician
          ? { id: technician.id, name: technician.name, phone: technician.phone }
          : null,
        created_at: order.created_at,
        updated_at: order.updated_at,
        timeline
      }
    };
  },

  /**
   * Transition order status (validates state machine).
   * Used by admin to advance orders through the pipeline.
   *
   * @param {string} orderId - Order UUID
   * @param {string} newStatus - Target status
   * @param {Object} options - { milestone_title, milestone_description }
   * @returns {Promise<Object>} Updated order
   */
  transitionStatus: async (orderId, newStatus, { milestone_title, milestone_description } = {}) => {
    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    // Validate state machine transition
    const allowed = VALID_TRANSITIONS[order.status];
    if (!allowed || !allowed.includes(newStatus)) {
      throw new ValidationError(
        `Cannot transition from '${order.status}' to '${newStatus}'. Allowed: ${(allowed || []).join(', ') || 'none'}`
      );
    }

    const updated = await OrderModel.update(orderId, { status: newStatus });

    // Add timeline event
    const title = milestone_title || `Status changed to ${newStatus}`;
    await OrderModel.addEvent({
      order_id: orderId,
      title,
      description: milestone_description || null,
      occurred_at: new Date()
    });

    logger.info('Order status transitioned', {
      orderId,
      from: order.status,
      to: newStatus,
      referenceNumber: order.reference_number
    });

    return {
      success: true,
      data: {
        id: updated.id,
        status: updated.status,
        updated_at: updated.updated_at
      }
    };
  },

  /**
   * Schedule the installation: when it happens and who is fitting it.
   *
   * `scheduled_installation_at` and `assigned_technician_id` have existed on
   * orders since the beginning and were read back in the API, but NOTHING ever
   * set them — so a customer whose order reached 'ready' could not be told when
   * anyone was coming, or who. Audit log #50.
   *
   * Either field may be set independently: a date can be agreed before a fitter
   * is allocated, and vice versa.
   *
   * @param {string} orderId
   * @param {Object} input - { scheduled_installation_at?, technician_id? }
   */
  scheduleInstallation: async (orderId, { scheduled_installation_at, technician_id }) => {
    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    if (order.status === 'cancelled') {
      throw new ValidationError('Cannot schedule installation for a cancelled order');
    }

    let technician = null;
    if (technician_id) {
      technician = await TechnicianModel.findById(technician_id);
      if (!technician) {
        throw new NotFoundError('Technician not found');
      }
      if (technician.status !== 'active') {
        throw new ValidationError(`${technician.name} is not an active technician`);
      }
    }

    const updates = {};
    if (scheduled_installation_at !== undefined) {
      updates.scheduled_installation_at = scheduled_installation_at
        ? new Date(scheduled_installation_at)
        : null;
    }
    if (technician_id !== undefined) {
      updates.assigned_technician_id = technician_id || null;
    }

    if (Object.keys(updates).length === 0) {
      throw new ValidationError('Nothing to update');
    }

    const updated = await OrderModel.update(orderId, updates);

    const when = updated.scheduled_installation_at
      ? new Date(updated.scheduled_installation_at).toLocaleString('en-KE', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'UTC'
        })
      : null;

    const parts = [];
    if (when) parts.push(`Installation scheduled for ${when}`);
    if (technician) parts.push(`${technician.name} will carry out the work`);
    const summary = parts.join('. ') + '.';

    await OrderModel.addEvent({
      order_id: orderId,
      title: when ? 'Installation scheduled' : 'Installer assigned',
      description: summary,
      occurred_at: new Date()
    });

    const client = await UserModel.findById(order.client_id);
    if (client) {
      notifyClient({
        user: client,
        contactMethod: client.notification_preference || 'sms',
        subject: `Installation details — ${order.reference_number}`,
        heading: when ? 'Your installation is scheduled' : 'Your installer has been assigned',
        text:
          `The Olan Alum-int Ltd: ${summary} ` +
          `Order ${order.reference_number}. Call 0712916504 with any questions.`
      }).catch((err) => {
        logger.error('Installation notification failed (non-blocking)', {
          orderId,
          error: err.message
        });
      });
    }

    logger.info('Installation scheduled', {
      orderId,
      referenceNumber: order.reference_number,
      scheduledFor: updated.scheduled_installation_at,
      technicianId: technician_id || null
    });

    return {
      success: true,
      data: {
        id: updated.id,
        scheduled_installation_at: updated.scheduled_installation_at,
        assigned_technician: technician
          ? { id: technician.id, name: technician.name, phone: technician.phone }
          : null
      }
    };
  },

  /**
   * Set the OFFICIAL price on a quote, after the site visit.
   *
   * Business rule (confirmed with the client): a customer may request a quote
   * online using their own measurements, but the official price comes from the
   * business after a site visit. The figure a customer submits is therefore an
   * estimate; this is where it becomes real.
   *
   * The deposit is 40% of the total by default. An explicit deposit may be
   * passed to override it for a job that is negotiated differently.
   *
   * LOCKED AFTER CONFIRMATION: pricing can only change while the order is still
   * 'quoted'. Once an admin confirms it, the customer has committed to a figure
   * and it must not move underneath them.
   *
   * @param {string} orderId
   * @param {Object} input - { total_price_kes, deposit_amount_kes? }
   * @returns {Promise<Object>} Updated order pricing
   */
  updatePricing: async (orderId, { total_price_kes, deposit_amount_kes } = {}) => {
    const order = await OrderModel.findById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    if (order.status !== 'quoted') {
      throw new ValidationError(
        `Pricing can only be changed while an order is still a quote. This order is '${order.status}'.`
      );
    }

    // Use the admin's explicit deposit if they gave one; otherwise default to
    // 40%. `deposit_amount_kes` is `Joi.number().positive().allow(null).optional()`,
    // so "not given" is either undefined or null — a `typeof === 'number'` check
    // covers both without the `!= null` that fails the repo's strict eqeqeq rule.
    const deposit =
      typeof deposit_amount_kes === 'number'
        ? deposit_amount_kes
        : Math.round(Number(total_price_kes) * DEPOSIT_PERCENTAGE);

    if (deposit > Number(total_price_kes)) {
      throw new ValidationError('Deposit cannot be greater than the total price');
    }

    const updated = await OrderModel.update(orderId, {
      total_price_kes,
      deposit_amount: deposit
    });

    await OrderModel.addEvent({
      order_id: orderId,
      title: 'Official quote issued',
      description:
        `Final price confirmed after site visit: KES ${Number(total_price_kes).toLocaleString()}. ` +
        `Deposit required to begin: KES ${deposit.toLocaleString()} ` +
        `(${Math.round(DEPOSIT_PERCENTAGE * 100)}%).`,
      occurred_at: new Date()
    });

    logger.info('Order pricing updated', {
      orderId,
      referenceNumber: order.reference_number,
      from: order.total_price_kes,
      to: total_price_kes,
      deposit
    });

    return {
      success: true,
      data: {
        id: updated.id,
        total_price_kes: parseFloat(updated.total_price_kes),
        deposit_amount: updated.deposit_amount ? parseFloat(updated.deposit_amount) : null,
        status: updated.status,
        updated_at: updated.updated_at
      }
    };
  }
};

export default OrderService;
