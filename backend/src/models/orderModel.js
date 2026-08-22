import { db } from '../config/database.js';

/**
 * Order Model
 * Data access layer for orders and order events (timeline).
 */
const OrderModel = {
  // ============================================================
  // Order Queries
  // ============================================================

  create: async (orderData) => {
    const [order] = await db('orders').insert(orderData).returning('*');
    return order;
  },

  findById: (id) => {
    return db('orders').where({ id }).first();
  },

  /**
   * Get orders for a client with optional filters.
   */
  findByClient: async (clientId, { status, limit = 20, offset = 0 } = {}) => {
    let query = db('orders').where('client_id', clientId).orderBy('created_at', 'desc');

    let countQuery = db('orders').where('client_id', clientId).count('id as total');

    if (status) {
      query = query.where({ status });
      countQuery = countQuery.where({ status });
    }

    const [data, countResult] = await Promise.all([
      query.limit(limit).offset(offset),
      countQuery.first()
    ]);

    return { data, total: parseInt(countResult.total, 10) };
  },

  /**
   * Get all orders for admin (with optional filters).
   * Includes client name and phone for admin view.
   */
  adminFindAll: async ({ status, limit = 20, offset = 0 } = {}) => {
    let query = db('orders')
      .select(
        'orders.*',
        'users.name as client_name',
        'users.phone as client_phone',
        // Needed so the admin list can show and prefill the assigned installer.
        'technicians.name as technician_name',
        'technicians.phone as technician_phone'
      )
      .leftJoin('users', 'orders.client_id', 'users.id')
      .leftJoin('technicians', 'orders.assigned_technician_id', 'technicians.id')
      .orderBy('orders.created_at', 'desc');

    // 🔴 MUST be qualified as `orders.status`.
    //
    // `technicians` also has a `status` column, so once this query gained its
    // technicians join (installation scheduling, audit #50) an unqualified
    // `.where({ status })` became "column reference status is ambiguous" and
    // Postgres rejected the whole query. The endpoint 500'd, the frontend's
    // `data?.data?.data || []` fell back to an empty array, and every status
    // tab in the admin dashboard reported "No orders found" while the orders
    // sat there in the database. "All" kept working because it applies no
    // filter — which is exactly why this looked like a display bug.
    if (status) {
      query = query.where({ 'orders.status': status });
    }

    const queryWithLimit = query.limit(limit).offset(offset);

    // No join here, so `status` is unambiguous — but qualify it anyway so the
    // two halves cannot drift if a join is ever added to this one too.
    const countQuery = db('orders').count('id as total');

    if (status) {
      countQuery.where({ 'orders.status': status });
    }

    const [data, countResult] = await Promise.all([queryWithLimit, countQuery.first()]);

    return { data, total: parseInt(countResult.total, 10) };
  },

  update: async (id, updates) => {
    const [order] = await db('orders')
      .where({ id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');
    return order;
  },

  /**
   * Generate the next order reference number (ORD001, ORD002, ...).
   */
  getLatestReferenceNumber: async () => {
    const result = await db('orders').max('reference_number as latest').first();
    return result?.latest || null;
  },

  // ============================================================
  // Order Events (Timeline)
  // ============================================================

  /**
   * @param {Object} eventData
   * @param {import('knex').Knex.Transaction} [trx] - join an existing
   *   transaction. Payment application passes this so the balance change and
   *   the timeline entry explaining it commit together; without it the event
   *   could be written for a balance update that then failed.
   */
  addEvent: async (eventData, trx = db) => {
    // Set all other events for this order to is_current = false
    await trx('order_events').where({ order_id: eventData.order_id }).update({ is_current: false });

    const [event] = await trx('order_events')
      .insert({ ...eventData, is_current: true })
      .returning('*');
    return event;
  },

  getEvents: (orderId) => {
    return db('order_events').where({ order_id: orderId }).orderBy('occurred_at', 'asc');
  },

  // ============================================================
  // Payment Summary Queries
  // ============================================================

  /**
   * Get total paid amount for an order from completed payments.
   */
  getTotalPaid: async (orderId) => {
    const result = await db('payments')
      .where({ order_id: orderId, status: 'success' })
      .sum('amount_kes as total')
      .first();
    return parseFloat(result?.total || 0);
  },

  // ============================================================
  // Analytics Methods
  // ============================================================

  /**
   * Money ACTUALLY RECEIVED — the sum of successful payments.
   *
   * 🔴 This previously summed `total_price_kes` across non-cancelled orders,
   * which is the value of orders PLACED, not revenue. Under the client's model
   * — 40% deposit, balance in stages — most live orders are only part paid, so
   * the figure overstated income by whatever was still owed. An owner reading
   * "KES 2,000,000 revenue" when KES 800,000 had arrived would plan against
   * money that does not exist. A confidently wrong number is worse than none.
   *
   * Read from `payments` rather than `orders.paid_amount_kes` because payments
   * carry `paid_at`, so the same source can answer "how much" and "when" and
   * the two can never disagree. Reversed payments are excluded automatically:
   * their status is no longer 'success'.
   */
  getTotalRevenue: async () => {
    const result = await db('payments')
      .where({ status: 'success' })
      .sum('amount_kes as total')
      .first();
    return parseFloat(result?.total || 0);
  },

  /**
   * Value of everything sold that has NOT yet been received — the outstanding
   * book. Kept separate from revenue on purpose: both are useful, but only if
   * the owner can tell them apart.
   */
  getOutstandingValue: async () => {
    // NOTE: `.sum(db.raw('... as total'))` puts the alias INSIDE sum(), which
    // is a Postgres syntax error and 500s the whole revenue endpoint. Use
    // select+raw so the alias lands outside the aggregate.
    const result = await db('orders')
      .whereNotIn('status', ['cancelled'])
      .select(
        db.raw('COALESCE(SUM(total_price_kes - COALESCE(paid_amount_kes, 0)), 0) as total')
      )
      .first();
    return parseFloat(result?.total || 0);
  },

  /**
   * Total value of orders placed (excluding cancelled) — the pipeline.
   * This is what `getTotalRevenue` used to return, under an honest name.
   */
  getPipelineValue: async () => {
    const result = await db('orders')
      .whereNotIn('status', ['cancelled'])
      .sum('total_price_kes as total')
      .first();
    return parseFloat(result?.total || 0);
  },

  /**
   * Revenue ACTUALLY RECEIVED, split by product category.
   *
   * 🔴 Two defects fixed here, both visible on screen at once: this chart
   * totalled KES 75,080 while the "Revenue Received" card directly above it
   * read KES 62.
   *
   *   1. It summed `total_price_kes` — order value, not money received — under
   *      a heading that says "Revenue". Same mistake as the old
   *      getTotalRevenue (#68).
   *   2. It had NO cancelled-order filter, so roughly KES 45,000 of cancelled
   *      work was counted as income. That is why it exceeded even the order
   *      book.
   *
   * Category now prefers the real `products.category` via `product_id`, and
   * falls back to matching the free-text summary for rows created before
   * product_id was persisted (#70).
   */
  getRevenueByCategory: async () => {
    return await db
      .raw(
        `
      SELECT
        COALESCE(pr.category,
          CASE
            WHEN o.product_summary ILIKE '%window%'     THEN 'windows'
            WHEN o.product_summary ILIKE '%door%'       THEN 'doors'
            WHEN o.product_summary ILIKE '%curtain%'    THEN 'curtain_walls'
            WHEN o.product_summary ILIKE '%partition%'  THEN 'partitions'
            WHEN o.product_summary ILIKE '%balustrade%' THEN 'balustrades'
            ELSE 'other'
          END
        ) as category,
        COALESCE(SUM(pay.amount_kes), 0) as total
      FROM orders o
      LEFT JOIN products pr ON pr.id = o.product_id
      LEFT JOIN payments pay ON pay.order_id = o.id AND pay.status = 'success'
      WHERE o.status != 'cancelled'
      GROUP BY 1
      HAVING COALESCE(SUM(pay.amount_kes), 0) > 0
      ORDER BY 2 DESC
    `
      )
      .then((r) => r.rows || []);
  },

  getRevenueByTechnician: async () => {
    return await db('orders')
      .leftJoin('technicians', 'orders.assigned_technician_id', 'technicians.id')
      .select(db.raw("COALESCE(technicians.name, 'Unassigned') as technician_name"))
      .sum('orders.total_price_kes as total')
      .groupBy('technicians.name')
      .orderBy('total', 'desc');
  },

  getPaymentStatusBreakdown: async () => {
    const rows = await db('orders')
      .select('payment_status')
      .count('id as count')
      .groupBy('payment_status');
    const breakdown = { unpaid: 0, deposit_received: 0, paid_in_full: 0 };
    for (const row of rows) {
      if (breakdown[row.payment_status] !== undefined) {
        breakdown[row.payment_status] = parseInt(row.count, 10);
      }
    }
    return breakdown;
  },

  /**
   * Revenue per month for the last 12 months, by WHEN THE MONEY ARRIVED.
   *
   * 🔴 Previously this summed order totals grouped by the order's creation
   * date. That answered "what did we sell that month" while being labelled
   * revenue — and an order created in January but paid in March counted
   * entirely in January, so the trend line described the wrong month.
   *
   * Now grouped on `payments.paid_at`, which is when the money actually
   * landed. Falls back to `created_at` for any historic row where `paid_at`
   * was never populated, so early records still appear rather than vanishing.
   */
  getMonthlyRevenueTrend: async () => {
    return await db
      .raw(
        `
      SELECT
        EXTRACT(YEAR FROM COALESCE(paid_at, created_at)) as year,
        EXTRACT(MONTH FROM COALESCE(paid_at, created_at)) as month,
        COALESCE(SUM(amount_kes), 0) as total
      FROM payments
      WHERE status = 'success'
        AND COALESCE(paid_at, created_at) >= NOW() - INTERVAL '12 months'
      GROUP BY 1, 2
      ORDER BY 1, 2
    `
      )
      .then((r) => r.rows || []);
  },

  /**
   * Customers ranked by what they have ACTUALLY PAID.
   *
   * Built for the client's stated goal of rewarding customers: a reward based
   * on orders placed would benefit someone who ordered and never paid, so the
   * ranking uses successful payments only.
   *
   * Returns masked-free data deliberately — this is an admin-only screen and
   * staff need to know who to call. It is never logged.
   */
  getTopCustomers: async (limit = 10) => {
    return await db
      .raw(
        `
      SELECT
        u.id,
        u.name,
        u.phone,
        COALESCE(SUM(p.amount_kes), 0) as total_paid,
        COUNT(DISTINCT o.id) as order_count,
        MAX(o.created_at) as last_order_at
      FROM users u
      JOIN orders o ON o.client_id = u.id AND o.status != 'cancelled'
      LEFT JOIN payments p ON p.order_id = o.id AND p.status = 'success'
      WHERE u.role = 'client' AND u.deleted_at IS NULL
      GROUP BY u.id, u.name, u.phone
      HAVING COUNT(DISTINCT o.id) > 0
      ORDER BY total_paid DESC, order_count DESC
      LIMIT ?
    `,
        [limit]
      )
      .then((r) => r.rows || []);
  },

  /**
   * What customers actually ask for, by product — demand, not opinion.
   *
   * Joins through `product_id` where set, falling back to the free-text
   * `product_summary` so quote-calculator orders (which record the product)
   * and older rows both count.
   */
  getProductDemand: async (limit = 10) => {
    return await db
      .raw(
        `
      SELECT
        -- Prefer the catalogue product. For orders created before product_id
        -- was persisted (#70) fall back to the FIRST segment of the free-text
        -- summary, which the quote calculator builds as "<product name>, 1.6m
        -- x 2.0m, ...". Without this every historic row collapsed into one
        -- meaningless "Other / custom" bucket.
        COALESCE(pr.name, NULLIF(TRIM(SPLIT_PART(o.product_summary, ',', 1)), ''), 'Other / custom') as product,
        COALESCE(pr.category,
          CASE
            WHEN o.product_summary ILIKE '%window%'     THEN 'windows'
            WHEN o.product_summary ILIKE '%door%'       THEN 'doors'
            WHEN o.product_summary ILIKE '%curtain%'    THEN 'curtain_walls'
            WHEN o.product_summary ILIKE '%partition%'  THEN 'partitions'
            WHEN o.product_summary ILIKE '%balustrade%' THEN 'balustrades'
            ELSE 'other'
          END
        ) as category,
        COUNT(o.id) as order_count,
        COALESCE(SUM(o.total_price_kes), 0) as total_value
      FROM orders o
      LEFT JOIN products pr ON pr.id = o.product_id
      WHERE o.status != 'cancelled'
      GROUP BY 1, 2
      ORDER BY order_count DESC, total_value DESC
      LIMIT ?
    `,
        [limit]
      )
      .then((r) => r.rows || []);
  },

  getFunnelStats: async () => {
    const rows = await db('orders').select('status').count('id as count').groupBy('status');
    const stats = {
      quoted: 0,
      confirmed: 0,
      fabrication: 0,
      ready: 0,
      installed: 0,
      cancelled: 0
    };
    for (const row of rows) {
      if (stats[row.status] !== undefined) {
        stats[row.status] = parseInt(row.count, 10);
      }
    }
    return stats;
  },

  /**
   * Average days an order spends in fabrication.
   *
   * Measured from the timeline event "Status changed to fabrication" to
   * "Status changed to ready" (admin advances the pipeline). Only orders that
   * completed that pair and are not cancelled are included. Returns 0 when
   * no completed cycles exist yet — that is empty data, not a failure.
   */
  getAvgFabricationTime: async () => {
    const result = await db.raw(`
      SELECT
        COALESCE(
          ROUND(
            AVG(EXTRACT(EPOCH FROM (r.ready_at - f.fab_at)) / 86400.0)::numeric,
            1
          ),
          0
        ) AS avg_days,
        COUNT(*)::int AS sample_count
      FROM (
        SELECT order_id, MIN(occurred_at) AS fab_at
        FROM order_events
        WHERE lower(title) = 'status changed to fabrication'
        GROUP BY order_id
      ) f
      INNER JOIN (
        SELECT order_id, MIN(occurred_at) AS ready_at
        FROM order_events
        WHERE lower(title) = 'status changed to ready'
        GROUP BY order_id
      ) r ON r.order_id = f.order_id
      INNER JOIN orders o ON o.id = f.order_id AND o.status != 'cancelled'
      WHERE r.ready_at > f.fab_at
    `);

    const row = result.rows?.[0];
    return {
      avg_days: parseFloat(row?.avg_days) || 0,
      sample_count: parseInt(row?.sample_count, 10) || 0
    };
  }
};

export default OrderModel;
