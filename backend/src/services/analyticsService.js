import OrderModel from '../models/orderModel.js';
import UserModel from '../models/userModel.js';
import BookingModel from '../models/bookingModel.js';

const AnalyticsService = {
  // ============================================================
  // Revenue Analytics
  // ============================================================

  /**
   * Get revenue metrics: total, by product, by technician, payment status.
   */
  getRevenueAnalytics: async () => {
    // Money actually received. NOT the value of orders placed — see
    // OrderModel.getTotalRevenue for why that distinction cost a rewrite.
    const totalRevenue = await OrderModel.getTotalRevenue();

    // Reported alongside it, never merged into it: what has been sold but not
    // yet collected, and the full order book.
    const outstanding = await OrderModel.getOutstandingValue();
    const pipeline = await OrderModel.getPipelineValue();

    // Revenue by product category
    const revenueByProduct = await OrderModel.getRevenueByCategory();

    // Revenue by technician
    const revenueByTech = await OrderModel.getRevenueByTechnician();

    // Payment status breakdown
    const paymentBreakdown = await OrderModel.getPaymentStatusBreakdown();

    // Monthly trend (last 12 months)
    const monthlyTrend = await OrderModel.getMonthlyRevenueTrend();

    return {
      success: true,
      data: {
        total_revenue_kes: parseFloat(totalRevenue) || 0,
        outstanding_kes: parseFloat(outstanding) || 0,
        pipeline_value_kes: parseFloat(pipeline) || 0,
        revenue_by_product: revenueByProduct.map((r) => ({
          category: r.category,
          total_kes: parseFloat(r.total) || 0
        })),
        revenue_by_technician: revenueByTech.map((r) => ({
          technician: r.technician_name || 'Unassigned',
          total_kes: parseFloat(r.total) || 0
        })),
        payment_status_breakdown: {
          unpaid: parseInt(paymentBreakdown.unpaid) || 0,
          deposit_received: parseInt(paymentBreakdown.deposit_received) || 0,
          paid_in_full: parseInt(paymentBreakdown.paid_in_full) || 0
        },
        monthly_trend: monthlyTrend.map((m) => ({
          month: m.month,
          year: m.year,
          total_kes: parseFloat(m.total) || 0
        }))
      }
    };
  },

  // ============================================================
  // Booking Analytics
  // ============================================================

  /**
   * Get booking metrics: completion rate, no-show rate, technician utilization.
   */
  getBookingAnalytics: async () => {
    // Completion rate (completed vs total)
    const completionStats = await BookingModel.getCompletionStats();

    // No-show rate (bookings not shown up)
    const noShowStats = await BookingModel.getNoShowStats();

    // Technician utilization
    const techStats = await BookingModel.getTechnicianUtilization();

    // Busiest days (by booking count)
    const busiestDays = await BookingModel.getBusiestDays();

    return {
      success: true,
      data: {
        total_bookings: parseInt(completionStats.total) || 0,
        completed_bookings: parseInt(completionStats.completed) || 0,
        completion_rate_percent: parseFloat(completionStats.rate) || 0,
        no_show_count: parseInt(noShowStats.count) || 0,
        no_show_rate_percent: parseFloat(noShowStats.rate) || 0,
        technician_utilization: techStats.map((t) => ({
          technician: t.name,
          assigned_count: parseInt(t.assigned) || 0
        })),
        busiest_days: busiestDays.map((d) => ({
          date: d.date,
          booking_count: parseInt(d.count) || 0
        }))
      }
    };
  },

  // ============================================================
  // Order Analytics
  // ============================================================

  /**
   * Get order funnel, fabrication time, repeat customer rate.
   */
  getOrderAnalytics: async () => {
    // Order funnel (count by status)
    const funnelStats = await OrderModel.getFunnelStats();

    // Average fabrication time (days between timeline events fab → ready)
    const avgFabricationTime = await OrderModel.getAvgFabricationTime();

    // Repeat customer rate
    const repeatCustomerStats = await UserModel.getRepeatCustomerStats();

    // Who spends, and what sells. Both ranked by real behaviour rather than
    // intent: customers by money actually paid, products by orders actually
    // placed. This is the data behind "which customers do we reward" and
    // "which products do we stock and promote".
    const [topCustomers, productDemand] = await Promise.all([
      OrderModel.getTopCustomers(10),
      OrderModel.getProductDemand(10)
    ]);

    return {
      success: true,
      data: {
        top_customers: topCustomers.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          total_paid_kes: parseFloat(c.total_paid) || 0,
          order_count: parseInt(c.order_count, 10) || 0,
          last_order_at: c.last_order_at
        })),
        product_demand: productDemand.map((p) => ({
          product: p.product,
          category: p.category,
          order_count: parseInt(p.order_count, 10) || 0,
          total_value_kes: parseFloat(p.total_value) || 0
        })),
        order_funnel: {
          quoted: parseInt(funnelStats.quoted) || 0,
          confirmed: parseInt(funnelStats.confirmed) || 0,
          fabrication: parseInt(funnelStats.fabrication) || 0,
          ready: parseInt(funnelStats.ready) || 0,
          installed: parseInt(funnelStats.installed) || 0,
          cancelled: parseInt(funnelStats.cancelled) || 0
        },
        avg_fabrication_time_days: parseFloat(avgFabricationTime.avg_days) || 0,
        avg_fabrication_sample_count:
          parseInt(avgFabricationTime.sample_count, 10) || 0,
        total_customers: parseInt(repeatCustomerStats.total) || 0,
        repeat_customers: parseInt(repeatCustomerStats.repeat) || 0,
        repeat_customer_rate_percent: parseFloat(repeatCustomerStats.rate) || 0
      }
    };
  }
};

export default AnalyticsService;
