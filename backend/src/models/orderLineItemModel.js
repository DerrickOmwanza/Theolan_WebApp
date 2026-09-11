import { db } from '../config/database.js';

/**
 * Order Line Item Model
 *
 * The itemised rows behind a quotation/invoice (BL-27). The client's real
 * quotations use bespoke free-text descriptions with free-form units ("3.1
 * M²", "91.25 square foot"), not structured catalogue rows, so this is an
 * admin-editable list rather than something derived automatically.
 *
 * Every write here accepts an optional `trx` (default `db`) so it can join a
 * transaction started by the caller — CLAUDE.md rule 10, same pattern as
 * OrderModel.addEvent and the payment-locking code.
 */
const OrderLineItemModel = {
  listByOrder: (orderId, trx = db) =>
    trx('order_line_items').where({ order_id: orderId }).orderBy('position', 'asc'),

  /** Delete every line item on an order — used before a full replace. */
  deleteByOrder: (orderId, trx = db) =>
    trx('order_line_items').where({ order_id: orderId }).del(),

  insertMany: (rows, trx = db) =>
    trx('order_line_items').insert(rows).returning('*'),

  sumTotalByOrder: async (orderId, trx = db) => {
    const result = await trx('order_line_items')
      .where({ order_id: orderId })
      .sum('line_total_kes as total')
      .first();
    return parseFloat(result?.total || 0);
  }
};

export default OrderLineItemModel;
