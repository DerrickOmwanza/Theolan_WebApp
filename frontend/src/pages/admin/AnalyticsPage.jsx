import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "../../services/api.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import { useAuth } from "../../contexts/AuthContext.jsx";

// ============================================================
// Chart Placeholder Component
// ============================================================

function ChartPlaceholder({ title, value, subtitle, color = "cobalt" }) {
  const colorClasses = {
    cobalt: "text-cobalt",
    green: "text-green-400",
    amber: "text-amber-400",
    silver: "text-silver-400",
  };

  return (
    /* min-h keeps every tile in a row the same height even when a label wraps
       to two lines ("Repeat Customers" did, its neighbour didn't). Text scales
       down on phones — text-3xl made "KES 0" dominate a narrow card. */
    <div className="card flex flex-col justify-between min-h-[7rem] sm:min-h-[8rem]">
      <h3 className="font-body text-xs sm:text-sm font-medium text-silver-500 leading-snug">
        {title}
      </h3>
      <div>
        <div className={`text-2xl sm:text-3xl font-bold ${colorClasses[color]}`}>
          {value}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-silver-600 mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Bar Chart Placeholder (for trends)
// ============================================================

function BarChart({ data, title }) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="card">
      <h3 className="text-lg font-semibold text-warmwhite mb-4">{title}</h3>
      <div className="space-y-2">
        {data.map((item, index) => (
          <div key={index} className="flex items-center gap-3">
            <span className="text-sm text-silver-500 w-20">{item.label}</span>
            <div className="flex-1 bg-charcoal-700 rounded-full h-6 overflow-hidden">
              <div
                className="h-full bg-cobalt transition-all"
                style={{
                  width: `${Math.round((item.value / maxValue) * 100)}%`,
                }}
              />
            </div>
            <span className="text-sm text-silver-400 w-16 text-right">
              {item.value.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// Ranked list — top customers, product demand
// ============================================================

/**
 * `emptyHint` matters more than it looks. A blank panel reads as "broken" and
 * generates a support call; "No orders recorded yet" reads as "working, waiting
 * for data". The analytics page showed a wall of KES 0 with no way to tell
 * which of the two it was.
 */
function RankedList({ title, rows, emptyHint, renderRow }) {
  return (
    <div className="card">
      <h3 className="text-lg font-semibold text-warmwhite mb-4">{title}</h3>
      {!rows || rows.length === 0 ? (
        <p className="text-sm text-silver-500 py-2">{emptyHint}</p>
      ) : (
        <div className="divide-y divide-charcoal-600">{rows.map(renderRow)}</div>
      )}
    </div>
  );
}

function formatKes(n) {
  return `KES ${(Number(n) || 0).toLocaleString()}`;
}

function formatDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ============================================================
// Analytics Dashboard Page
// ============================================================

export default function AnalyticsPage() {
  const { user } = useAuth();

  // Revenue analytics
  const { data: revenueData, isLoading: revenueLoading } = useQuery({
    queryKey: ["analytics", "revenue"],
    queryFn: () => analyticsApi.getRevenue(),
    enabled: !!user && user.role === "admin",
  });

  // Booking analytics
  const { data: bookingData, isLoading: bookingLoading } = useQuery({
    queryKey: ["analytics", "bookings"],
    queryFn: () => analyticsApi.getBookings(),
    enabled: !!user && user.role === "admin",
  });

  // Order analytics
  const { data: orderData, isLoading: orderLoading } = useQuery({
    queryKey: ["analytics", "orders"],
    queryFn: () => analyticsApi.getOrders(),
    enabled: !!user && user.role === "admin",
  });

  // Load dashboard (all analytics combined)
  const { data: dashboardData } = useQuery({
    queryKey: ["analytics", "dashboard"],
    queryFn: () => analyticsApi.getDashboard(),
    enabled: !!user && user.role === "admin",
  });

  if (!user || user.role !== "admin") {
    return (
      <div className="card text-center py-12">
        <p className="text-silver-400">Admin access required</p>
      </div>
    );
  }

  if (revenueLoading || bookingLoading || orderLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // 🔴 THIS IS WHY EVERY CARD READ 0, WHATEVER WAS IN THE DATABASE.
  //
  // The axios response interceptor returns `response` untouched, and the API
  // wraps every payload as { success, data }. So the metrics live at
  // response.data.data — the convention every other page follows
  // (`data?.data?.data` in OrdersPage, OrderDetailPage, AdminOrdersPage).
  //
  // This page unwrapped ONE LEVEL SHORT: `revenueData?.data` is the
  // { success, data } envelope, so `.total_revenue_kes` was undefined and the
  // `|| 0` fallbacks rendered a full page of zeros. It looked exactly like
  // "no data yet", which is why it went unnoticed — a real booking and a real
  // KES 12 payment both existed while the page insisted there were none.
  const revenue = dashboardData?.data?.data?.revenue || revenueData?.data?.data || {};
  const bookings = dashboardData?.data?.data?.bookings || bookingData?.data?.data || {};
  const orders = dashboardData?.data?.data?.orders || orderData?.data?.data || {};

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
          Analytics Dashboard
        </h2>
        <p className="text-silver-400">Business metrics and performance</p>
      </div>

      {/* Revenue Metrics */}
      <section>
        <h3 className="text-xl font-semibold text-warmwhite mb-4">Revenue</h3>
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Received and owed are shown SIDE BY SIDE deliberately. The old
              single "Total Revenue" card summed order totals, so it silently
              included money that had not arrived. Splitting them means the
              owner can never mistake the order book for income. */}
          <ChartPlaceholder
            title="Revenue Received"
            value={formatKes(revenue.total_revenue_kes)}
            subtitle="Money actually paid"
            color="green"
          />
          <ChartPlaceholder
            title="Still Owed"
            value={formatKes(revenue.outstanding_kes)}
            subtitle="On active orders"
            color="amber"
          />
          <ChartPlaceholder
            title="Order Book"
            value={formatKes(revenue.pipeline_value_kes)}
            subtitle="Received + owed"
            color="cobalt"
          />
          <ChartPlaceholder
            title="Paid in Full"
            value={revenue.payment_status_breakdown?.paid_in_full || 0}
            subtitle={`${revenue.payment_status_breakdown?.deposit_received || 0} on deposit · ${revenue.payment_status_breakdown?.unpaid || 0} unpaid`}
            color="silver"
          />
        </div>

        {/* Revenue by Product */}
        {revenue.revenue_by_product &&
          revenue.revenue_by_product.length > 0 && (
            <div className="mt-6">
              <BarChart
                title="Revenue by Product Category"
                data={revenue.revenue_by_product.map((p) => ({
                  label: p.category,
                  value: p.total_kes,
                }))}
              />
            </div>
          )}
      </section>

      {/* Booking Metrics */}
      <section>
        <h3 className="text-xl font-semibold text-warmwhite mb-4">Bookings</h3>
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <ChartPlaceholder
            title="Total Bookings"
            value={bookings.total_bookings || 0}
            color="cobalt"
          />
          <ChartPlaceholder
            title="Completion Rate"
            value={`${bookings.completion_rate_percent || 0}%`}
            color="green"
          />
          <ChartPlaceholder
            title="No-Show Rate"
            value={`${bookings.no_show_rate_percent || 0}%`}
            color="amber"
          />
          <ChartPlaceholder
            title="Busiest Day"
            value={bookings.busiest_days?.[0]?.date || "-"}
            subtitle={`${bookings.busiest_days?.[0]?.booking_count || 0} bookings`}
            color="silver"
          />
        </div>

        {/* Technician Utilization */}
        {bookings.technician_utilization && (
          <div className="mt-6">
            <BarChart
              title="Technician Utilization"
              data={bookings.technician_utilization.map((t) => ({
                label: t.technician,
                value: t.assigned_count,
              }))}
            />
          </div>
        )}
      </section>

      {/* Order Metrics */}
      <section>
        <h3 className="text-xl font-semibold text-warmwhite mb-4">Orders</h3>
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <ChartPlaceholder
            title="In Fabrication"
            value={orders.order_funnel?.fabrication || 0}
            color="cobalt"
          />
          <ChartPlaceholder
            title="Ready for Install"
            value={orders.order_funnel?.ready || 0}
            color="amber"
          />
          <ChartPlaceholder
            title="Avg Fab Time"
            value={`${orders.avg_fabrication_time_days || 0} days`}
            subtitle={
              (orders.avg_fabrication_sample_count || 0) > 0
                ? `Across ${orders.avg_fabrication_sample_count} completed job${
                    orders.avg_fabrication_sample_count === 1 ? "" : "s"
                  } (fab → ready)`
                : "No jobs have completed fabrication yet"
            }
            color="silver"
          />
          <ChartPlaceholder
            title="Repeat Customers"
            value={`${orders.repeat_customer_rate_percent || 0}%`}
            color="green"
          />
        </div>

        {/* Order Funnel */}
        {orders.order_funnel && (
          <div className="mt-6">
            <BarChart
              title="Order Funnel"
              data={[
                { label: "Quoted", value: orders.order_funnel.quoted || 0 },
                {
                  label: "Confirmed",
                  value: orders.order_funnel.confirmed || 0,
                },
                {
                  label: "Fabrication",
                  value: orders.order_funnel.fabrication || 0,
                },
                { label: "Ready", value: orders.order_funnel.ready || 0 },
                {
                  label: "Installed",
                  value: orders.order_funnel.installed || 0,
                },
              ]}
            />
          </div>
        )}
      </section>

      {/* Customers and demand — the marketing half of this page */}
      <section>
        <h3 className="text-xl font-semibold text-warmwhite mb-4">
          Customers &amp; Demand
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Ranked by money actually PAID, not orders placed — rewarding a
              customer who ordered and never paid would be worse than not
              rewarding anyone. */}
          <RankedList
            title="Top Customers by Spend"
            rows={orders.top_customers}
            emptyHint="No customer payments recorded yet. This fills in as customers pay."
            renderRow={(c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-warmwhite truncate">
                    {c.name}
                  </p>
                  <p className="text-xs text-silver-500">
                    {c.order_count} order{c.order_count === 1 ? "" : "s"} · last{" "}
                    {formatDate(c.last_order_at)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-green-400 whitespace-nowrap">
                  {formatKes(c.total_paid_kes)}
                </span>
              </div>
            )}
          />

          <RankedList
            title="Most Requested Products"
            rows={orders.product_demand}
            emptyHint="No orders recorded yet. This shows which products customers actually ask for."
            renderRow={(p) => (
              <div
                key={`${p.product}-${p.category}`}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-warmwhite truncate">
                    {p.product}
                  </p>
                  <p className="text-xs text-silver-500 capitalize">
                    {String(p.category).replace(/_/g, " ")}
                  </p>
                </div>
                <div className="text-right whitespace-nowrap">
                  <p className="text-sm font-semibold text-cobalt-300">
                    {p.order_count} order{p.order_count === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-silver-500">
                    {formatKes(p.total_value_kes)}
                  </p>
                </div>
              </div>
            )}
          />
        </div>
      </section>
    </div>
  );
}
