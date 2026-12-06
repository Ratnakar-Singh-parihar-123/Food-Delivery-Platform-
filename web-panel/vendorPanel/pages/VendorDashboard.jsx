import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  CircleAlert,
  Clock3,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  Star,
  Utensils,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import toast from "react-hot-toast";
import {
  getVendorDashboardApi,
  getVendorLiveOrdersApi,
  getVendorSettlementSummaryApi,
} from "../../src/api/vendorApi";
import { getApiError } from "../../src/api/getApiError";
import { useVendor } from "../../src/context/VendorContext";
import {
  VendorEmptyState,
  VendorPageHeader,
  VendorStatusBadge,
  VendorSurface,
  vendorSecondaryButton,
} from "../components/VendorUI";
import "./VendorDashboard.css";

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const count = (value) => new Intl.NumberFormat("en-IN").format(Number(value) || 0);

const getRows = (result) => result?.data?.recent || [];

function MetricCard({ label, value, note, icon: Icon, tone = "orange", to }) {
  const content = (
    <>
      <div className="vendor-metric-copy">
        <span className="vendor-metric-label">{label}</span>
        <strong className="vendor-metric-value">{value}</strong>
        {note ? <span className="vendor-metric-note">{note}</span> : null}
      </div>
      <span className={`vendor-metric-icon vendor-metric-icon--${tone}`}>
        <Icon size={19} aria-hidden="true" />
      </span>
    </>
  );
  return to ? (
    <Link className="vendor-metric-card" to={to}>
      {content}
      <ArrowUpRight className="vendor-metric-link-icon" size={15} aria-hidden="true" />
    </Link>
  ) : (
    <div className="vendor-metric-card">{content}</div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="vendor-dashboard-skeleton" aria-label="Loading dashboard">
      <div className="vendor-skeleton vendor-skeleton--heading" />
      <div className="vendor-metric-grid">
        {Array.from({ length: 8 }, (_, index) => (
          <div className="vendor-skeleton vendor-skeleton--metric" key={index} />
        ))}
      </div>
      <div className="vendor-dashboard-grid">
        <div className="vendor-skeleton vendor-skeleton--panel" />
        <div className="vendor-skeleton vendor-skeleton--panel" />
      </div>
    </div>
  );
}

function RevenueTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="vendor-chart-tooltip">
      <strong>{label}</strong>
      <span>{money(payload[0].value)}</span>
    </div>
  );
}

export default function VendorDashboard() {
  const { vendor } = useVendor();
  const [dashboard, setDashboard] = useState(null);
  const [liveOrders, setLiveOrders] = useState([]);
  const [settlements, setSettlements] = useState(null);
  const [settlementError, setSettlementError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const [dashboardResult, liveResult, settlementResult] =
        await Promise.allSettled([
          getVendorDashboardApi(),
          getVendorLiveOrdersApi(),
          getVendorSettlementSummaryApi(),
        ]);

      if (dashboardResult.status === "rejected") {
        throw dashboardResult.reason;
      }

      const nextDashboard = dashboardResult.value?.data;
      if (!nextDashboard) {
        throw new Error("Dashboard response did not contain vendor data.");
      }
      setDashboard(nextDashboard);
      setError("");

      if (liveResult.status === "fulfilled") {
        setLiveOrders(liveResult.value?.data?.orders || []);
      } else {
        console.error("Vendor live orders unavailable:", liveResult.reason);
      }

      if (settlementResult.status === "fulfilled") {
        setSettlements(settlementResult.value?.data || null);
        setSettlementError("");
      } else {
        console.error("Vendor settlement summary unavailable:", settlementResult.reason);
        setSettlements(null);
        setSettlementError(getApiError(settlementResult.reason, "Settlement data is unavailable."));
      }
    } catch (loadError) {
      console.error("Vendor dashboard request failed:", loadError);
      setError(getApiError(loadError, "Could not load dashboard data."));
      if (showSpinner) toast.error(getApiError(loadError, "Dashboard refresh failed."));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadDashboard(), 0);
    const interval = window.setInterval(() => void loadDashboard(), 30_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadDashboard]);

  const stats = dashboard?.stats || {};
  const popularItems = dashboard?.popularItems || [];
  const recentOrders = dashboard?.recentOrders || [];
  const statusBreakdown = dashboard?.statusBreakdown || {};
  const finance = settlements?.metrics;
  const payoutHistory = getRows(settlements);
  const trendData = (dashboard?.revenueTrends || []).map((item) => ({
    ...item,
    revenue: Number(item.revenue) || 0,
  }));

  if (!dashboard && !error) return <DashboardSkeleton />;

  if (error && !dashboard) {
    return (
      <VendorSurface className="vendor-dashboard-error">
        <CircleAlert size={24} aria-hidden="true" />
        <h2>Dashboard data couldn’t load</h2>
        <p>{error}</p>
        <button
          type="button"
          className={vendorSecondaryButton}
          onClick={() => void loadDashboard(true)}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Try again
        </button>
      </VendorSurface>
    );
  }

  return (
    <div className="vendor-dashboard">
      <VendorPageHeader
        eyebrow="Your business at a glance"
        title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${vendor?.businessName || "Partner"}`}
        subtitle="Live performance and operations from your FoodMitra account."
        icon={Utensils}
        actions={
          <>
            <Link to="/vendor/new/orders" className={vendorSecondaryButton}>
              <ShoppingBag size={16} aria-hidden="true" />
              Live orders <span className="vendor-live-count">{count(liveOrders.length)}</span>
            </Link>
            <button
              type="button"
              className={vendorSecondaryButton}
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
              aria-label="Refresh dashboard data"
            >
              <RefreshCw size={16} className={refreshing ? "vendor-spin" : ""} />
              <span className="vendor-refresh-label">Refresh</span>
            </button>
          </>
        }
      />

      {error ? (
        <div className="vendor-inline-error" role="status">
          <CircleAlert size={16} aria-hidden="true" />
          Some dashboard data could not be refreshed. Showing the last loaded data.
        </div>
      ) : null}

      <section className="vendor-dashboard-welcome" aria-label="Store status">
        <div>
          <span className={`vendor-store-indicator ${vendor?.isOnline ? "is-online" : ""}`} />
          <div>
            <p className="vendor-overline">Store status</p>
            <h2>{vendor?.isOnline && vendor?.acceptingOrders ? "Open for orders" : "Not accepting orders"}</h2>
            <p className="vendor-welcome-detail">
              {count(liveOrders.length)} live {liveOrders.length === 1 ? "order" : "orders"} need attention.
            </p>
          </div>
        </div>
        <div className="vendor-welcome-actions">
          <Link to="/vendor/new/orders">Review incoming orders <ArrowUpRight size={16} /></Link>
        </div>
      </section>

      <section className="vendor-metric-grid" aria-label="Business summary">
        <MetricCard
          label="Orders today"
          value={count(stats.todayOrders)}
          note={`${count(stats.totalOrders)} total orders`}
          icon={ShoppingBag}
          to="/vendor/all/orders"
        />
        <MetricCard
          label="Awaiting acceptance"
          value={count(stats.pendingOrders)}
          note="Orders needing a response"
          icon={Clock3}
          tone="amber"
          to="/vendor/new/orders"
        />
        <MetricCard
          label="In preparation"
          value={count(stats.acceptedOrders)}
          note="Active order lifecycle"
          icon={ChefHat}
          tone="blue"
          to="/vendor/preparing"
        />
        <MetricCard
          label="Completed today"
          value={count(stats.completedToday)}
          note={`${count(stats.completedOrders)} completed overall`}
          icon={CheckCircle2}
          tone="green"
          to="/vendor/order/history"
        />
        <MetricCard
          label="Revenue today"
          value={money(stats.todayRevenue)}
          note="Delivered orders"
          icon={IndianRupee}
          tone="green"
          to="/vendor/earnings"
        />
        <MetricCard
          label="Revenue · last 7 days"
          value={money(stats.weeklyRevenue)}
          note="Delivered orders"
          icon={Banknote}
          tone="blue"
          to="/vendor/earnings"
        />
        <MetricCard
          label="Revenue this month"
          value={money(stats.monthlyRevenue)}
          note="Delivered orders"
          icon={IndianRupee}
          tone="purple"
          to="/vendor/earnings"
        />
        <MetricCard
          label="Platform commission this month"
          value={money(stats.monthlyPlatformCommission)}
          note="Delivered orders"
          icon={IndianRupee}
          tone="blue"
          to="/vendor/earnings"
        />
        <MetricCard
          label="Pending vendor settlement"
          value={finance ? money(finance.pending) : "Unavailable"}
          note={settlementError || "Based on recorded settlements"}
          icon={Package}
          tone="amber"
          to="/vendor/earnings"
        />
      </section>

      <section className="vendor-dashboard-grid">
        <VendorSurface className="vendor-dashboard-panel vendor-revenue-panel">
          <div className="vendor-panel-heading">
            <div>
              <p className="vendor-overline">Sales performance</p>
              <h2>Revenue over the last 7 days</h2>
            </div>
            <Link to="/vendor/earnings" className="vendor-text-link">
              Earnings <ArrowUpRight size={15} />
            </Link>
          </div>
          {trendData.length ? (
            <div className="vendor-revenue-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#edf0f3" vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#82909f", fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: "#82909f", fontSize: 11 }} tickFormatter={(value) => `₹${value}`} />
                  <Tooltip content={<RevenueTooltip />} />
                  <Area type="monotone" dataKey="revenue" stroke="#df6345" strokeWidth={2.5} fill="#df6345" fillOpacity={0.09} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <VendorEmptyState
              icon={IndianRupee}
              title="No sales trend yet"
              description="Delivered order revenue will appear here."
            />
          )}
        </VendorSurface>

        <VendorSurface className="vendor-dashboard-panel vendor-operations-panel">
          <div className="vendor-panel-heading">
            <div>
              <p className="vendor-overline">Order operations</p>
              <h2>Current order status</h2>
            </div>
            <Link to="/vendor/all/orders" className="vendor-text-link">
              Orders <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="vendor-status-list">
            {[
              ["New", statusBreakdown.placed || 0, "placed"],
              ["Confirmed", statusBreakdown.confirmed || 0, "confirmed"],
              ["Preparing", statusBreakdown.preparing || 0, "preparing"],
              ["Ready for pickup", statusBreakdown.ready_for_pickup || 0, "ready_for_pickup"],
              ["Out for delivery", (statusBreakdown.rider_assigned || 0) + (statusBreakdown.picked_up || 0) + (statusBreakdown.on_the_way || 0), "on_the_way"],
            ].map(([label, amount, status]) => (
              <div className="vendor-status-row" key={status}>
                <span>{label}</span>
                <VendorStatusBadge status={status} label={count(amount)} />
              </div>
            ))}
          </div>
          <div className="vendor-status-footer">
            <span>Cancelled / rejected</span>
            <strong>{count(stats.cancelledOrders)}</strong>
          </div>
        </VendorSurface>
      </section>

      <section className="vendor-dashboard-grid vendor-dashboard-grid--lower">
        <VendorSurface className="vendor-dashboard-panel">
          <div className="vendor-panel-heading">
            <div>
              <p className="vendor-overline">Customer favourites</p>
              <h2>Popular menu items</h2>
            </div>
            <Link to="/vendor/menu" className="vendor-text-link">
              Manage menu <ArrowUpRight size={15} />
            </Link>
          </div>
          {popularItems.length ? (
            <div className="vendor-popular-list">
              {popularItems.map((item, index) => (
                <div className="vendor-popular-row" key={`${item.name}-${index}`}>
                  <span className="vendor-popular-rank">{index + 1}</span>
                  <div className="vendor-popular-copy">
                    <strong>{item.name}</strong>
                    <span>{count(item.quantity)} sold this month</span>
                  </div>
                  <span className="vendor-popular-revenue">{money(item.revenue)}</span>
                </div>
              ))}
            </div>
          ) : (
            <VendorEmptyState
              icon={Utensils}
              title="No completed sales this month"
              description="Items from delivered orders will show up here."
            />
          )}
        </VendorSurface>

        <VendorSurface className="vendor-dashboard-panel">
          <div className="vendor-panel-heading">
            <div>
              <p className="vendor-overline">Bookings and reputation</p>
              <h2>Customer experience</h2>
            </div>
            <Star size={18} className="vendor-heading-icon" aria-hidden="true" />
          </div>
          <div className="vendor-rating-summary">
            <strong>{Number(vendor?.rating || 0).toFixed(1)}</strong>
            <span><Star size={16} fill="currentColor" aria-hidden="true" /></span>
            <p>From {count(vendor?.totalRatings)} customer ratings</p>
          </div>
          <div className="vendor-booking-summary">
            <Link to="/vendor/table-bookings">
              <CalendarDays size={17} aria-hidden="true" />
              <span>Table reservations</span>
              <strong>{count(dashboard?.bookingSummary?.tableBookings)}</strong>
            </Link>
            <Link to="/vendor/event-bookings">
              <CalendarDays size={17} aria-hidden="true" />
              <span>Event bookings</span>
              <strong>{count(dashboard?.bookingSummary?.eventBookings)}</strong>
            </Link>
          </div>
          <p className="vendor-cod-note">
            COD collection is assigned to riders and reconciled separately; this account has no vendor-level COD balance.
          </p>
        </VendorSurface>
      </section>

      <VendorSurface className="vendor-dashboard-panel vendor-table-panel">
        <div className="vendor-panel-heading">
          <div>
            <p className="vendor-overline">Live operations</p>
            <h2>Recent orders</h2>
          </div>
          <Link to="/vendor/all/orders" className="vendor-text-link">
            View all orders <ArrowUpRight size={15} />
          </Link>
        </div>
        {recentOrders.length ? (
          <div className="vendor-table-scroll">
            <table className="vendor-dashboard-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.slice(0, 6).map((order) => (
                  <tr
                    key={order._id}
                  >
                    <td className="vendor-order-number">
                      <Link to={`/vendor/orders/${order._id}`}>
                        #{order.orderNumber || String(order._id).slice(-8)}
                      </Link>
                    </td>
                    <td>{order.customer?.firstName ? `${order.customer.firstName} ${order.customer.lastName || ""}` : order.deliveryAddress?.name || "Customer"}</td>
                    <td className="vendor-order-items">
                      {(order.items || []).map((item) => `${item.quantity}× ${item.name}`).join(", ") || "—"}
                    </td>
                    <td>{money(order.pricing?.grandTotal)}</td>
                    <td><VendorStatusBadge status={order.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <VendorEmptyState
            icon={ShoppingBag}
            title="No orders yet"
            description="New customer orders will appear here."
          />
        )}
      </VendorSurface>

      <VendorSurface className="vendor-dashboard-panel vendor-table-panel">
        <div className="vendor-panel-heading">
          <div>
            <p className="vendor-overline">Settlements</p>
            <h2>Recent payout activity</h2>
          </div>
          <Link to="/vendor/earnings" className="vendor-text-link">
            Earnings and payouts <ArrowUpRight size={15} />
          </Link>
        </div>
        {settlementError ? (
          <div className="vendor-inline-error" role="status">
            <CircleAlert size={16} aria-hidden="true" /> {settlementError}
          </div>
        ) : payoutHistory.length ? (
          <div className="vendor-payout-list">
            {payoutHistory.slice(0, 4).map((entry) => (
              <div className="vendor-payout-row" key={entry._id}>
                <span className="vendor-payout-icon"><Banknote size={17} /></span>
                <div>
                  <strong>{entry.orderId?.orderNumber ? `Order #${entry.orderId.orderNumber}` : "Vendor settlement"}</strong>
                  <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString("en-IN") : "Date unavailable"}</span>
                </div>
                <strong>{money(entry.netPayable)}</strong>
                <VendorStatusBadge status={entry.status} />
              </div>
            ))}
          </div>
        ) : (
          <VendorEmptyState
            icon={Banknote}
            title="No payout activity"
            description="Recorded settlement history will appear here."
          />
        )}
      </VendorSurface>

      <div className="vendor-dashboard-footer">
        <span><Package size={14} /> Data is scoped to your vendor account.</span>
        <span><Clock3 size={14} /> Dashboard refreshes every 30 seconds.</span>
      </div>
    </div>
  );
}
