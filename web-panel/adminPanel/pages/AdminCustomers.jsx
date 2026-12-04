import React, { useState, useEffect, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  getCustomers,
  getCustomerStats,
  blockCustomer,
  unblockCustomer,
  updateCustomerStatus,
} from "../../src/api/adminCustomerApi";
import {
  Users,
  UserCheck,
  UserX,
  UserMinus,
  RefreshCw,
  Eye,
  Ban,
  Unlock,
  Power,
  PowerOff,
  MapPin,
  Calendar,
} from "lucide-react";
import {
  AdminPageHeader,
  AdminStatCard,
  AdminSurface,
  AdminSearchInput,
  AdminTableWrapper,
  AdminBadge,
  AdminLoadingState,
  AdminEmptyState,
  AdminErrorBanner,
  AdminPagination,
  AdminModal,
  AdminConfirmDialog,
  fmBtnSecondary,
} from "../components/ui/AdminUI";

const STATIC_BASE =
  import.meta.env.VITE_STATIC_BASE || "http://localhost:9000/api/2026";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Modal stagger variants ──────────────────────────── */
const modalContainer = {
  hidden: { opacity: 0, scale: 0.97, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 28,
      staggerChildren: 0.055,
      delayChildren: 0.03,
    },
  },
};

const modalItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

/* ─── Stat cards config ───────────────────────────────── */
const STAT_CARDS = [
  { key: "total", label: "Total Customers", icon: Users, tone: "orange" },
  { key: "active", label: "Active", icon: UserCheck, tone: "emerald" },
  { key: "blocked", label: "Blocked", icon: UserX, tone: "rose" },
  { key: "inactive", label: "Inactive", icon: UserMinus, tone: "slate" },
];

const getImageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${STATIC_BASE}${cleanPath}`;
};

const formatDate = (date) => {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/* ─── Avatar ──────────────────────────────────────────── */
function CustomerAvatar({ customer, size = "sm" }) {
  const dim = size === "lg" ? "h-14 w-14" : "h-9 w-9";
  const textSize = size === "lg" ? "text-xl" : "text-sm";
  const src = customer.profileImage ? getImageUrl(customer.profileImage) : null;
  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#fdf6f0] ${
        size === "sm"
          ? "transition-transform duration-200 group-hover:scale-105"
          : ""
      }`}
    >
      {src ? (
        <img
          src={src}
          alt={customer.firstName}
          className="object-cover w-full h-full"
          onError={(e) => {
            e.target.style.display = "none";
            e.target.nextSibling.style.display = "flex";
          }}
        />
      ) : null}
      <div
        className={`h-full w-full ${src ? "hidden" : "flex"} items-center justify-center ${textSize} font-bold text-[#e85d3a]`}
      >
        {customer.firstName?.[0]?.toUpperCase() || "U"}
      </div>
    </div>
  );
}

function InfoPair({ label, value }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 capitalize">
        {value || "—"}
      </p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   CUSTOMER DETAIL MODAL — cascade reveal
   ═══════════════════════════════════════════════════════ */
function CustomerDetailModal({ customer, isOpen, onClose }) {
  if (!isOpen || !customer) return null;
  return (
    <AdminModal
      open={isOpen}
      onClose={onClose}
      title={`${customer.firstName} ${customer.lastName}`}
      subtitle={`Customer ID: ...${customer._id?.slice(-8)}`}
      size="lg"
    >
      <motion.div
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        className="space-y-5"
      >
        {/* Avatar + status */}
        <motion.div variants={modalItem} className="flex items-center gap-4">
          <CustomerAvatar customer={customer} size="lg" />
          <div className="space-y-1.5">
            <p className="text-lg font-bold text-slate-900">
              {customer.firstName} {customer.lastName}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <AdminBadge status={customer.isActive ? "active" : "inactive"} />
              {customer.isBlocked && <AdminBadge status="blocked" />}
              <AdminBadge
                status={customer.isEmailVerified ? "verified" : "pending"}
                label={
                  customer.isEmailVerified ? "Email Verified" : "Unverified"
                }
              />
            </div>
          </div>
        </motion.div>

        {/* Contact grid */}
        <motion.div
          variants={modalItem}
          className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50"
        >
          <InfoPair label="Email" value={customer.email} />
          <InfoPair label="Phone" value={customer.phone} />
          <InfoPair label="Gender" value={customer.gender} />
          <InfoPair
            label="Date of Birth"
            value={
              customer.dateOfBirth
                ? new Date(customer.dateOfBirth).toLocaleDateString()
                : null
            }
          />
        </motion.div>

        {/* Stat tiles */}
        <motion.div variants={modalItem} className="grid grid-cols-3 gap-3">
          {[
            { label: "Total Orders", value: customer.totalOrders || 0 },
            {
              label: "Total Spent",
              value: `₹${customer.totalSpent?.toFixed(0) || 0}`,
            },
            { label: "Coins", value: customer.totalCoins || 0 },
          ].map((s) => (
            <motion.div
              key={s.label}
              whileHover={{ y: -2, scale: 1.02 }}
              transition={springSnappy}
              className="p-4 text-center transition-shadow bg-white border shadow-xs rounded-2xl border-slate-100 hover:shadow-md"
            >
              <p className="font-mono text-2xl font-bold text-slate-900">
                {s.value}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {s.label}
              </p>
            </motion.div>
          ))}
        </motion.div>

        {/* Timestamps */}
        <motion.div
          variants={modalItem}
          className="space-y-1 text-xs text-slate-400"
        >
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3 h-3" /> Joined:{" "}
            {formatDate(customer.createdAt)}
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3 h-3" /> Last Login:{" "}
            {formatDate(customer.lastLoginAt)}
          </div>
        </motion.div>

        {/* Addresses */}
        {customer.addresses?.length > 0 && (
          <motion.div variants={modalItem}>
            <p className="mb-2 text-xs font-semibold tracking-wider uppercase text-slate-500">
              Saved Addresses
            </p>
            <div className="space-y-2">
              {customer.addresses.map((addr, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: 0.3 + idx * 0.05,
                    type: "spring",
                    stiffness: 300,
                    damping: 26,
                  }}
                  whileHover={{ x: 2 }}
                  className="flex items-start gap-2 p-3 transition-colors rounded-xl bg-slate-50 hover:bg-slate-100/70"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#e85d3a]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {addr.label}
                    </p>
                    <p className="text-xs text-slate-500">{addr.addressLine}</p>
                    <p className="text-xs text-slate-500">
                      {addr.city}, {addr.state} - {addr.pincode}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </motion.div>
    </AdminModal>
  );
}

/* ═══════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════ */
export default function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [limit] = useState(10);
  const [actionLoading, setActionLoading] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [blockDialog, setBlockDialog] = useState(null);
  const [blockLoading, setBlockLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [statsRes, customersRes] = await Promise.all([
        getCustomerStats(),
        getCustomers({ page, limit, search: searchTerm }),
      ]);
      setStats(statsRes.data);
      setCustomers(customersRes.data.customers);
      setTotalPages(customersRes.data.totalPages || 1);
      setTotalCustomers(
        customersRes.data.total || customersRes.data.customers?.length || 0,
      );
    } catch (err) {
      console.error("Error fetching customer data:", err);
      setError(err?.response?.data?.message || "Failed to load customers.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleBlock = async (reason) => {
    if (!blockDialog) return;
    try {
      setBlockLoading(true);
      await blockCustomer(blockDialog._id, reason);
      await fetchData();
      setBlockDialog(null);
    } catch {
      alert("Failed to block customer.");
    } finally {
      setBlockLoading(false);
    }
  };

  const handleUnblock = async (customerId) => {
    try {
      setActionLoading(customerId);
      await unblockCustomer(customerId);
      await fetchData();
    } catch {
      alert("Failed to unblock customer.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleStatusToggle = async (customerId, currentStatus) => {
    const newStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      setActionLoading(customerId);
      await updateCustomerStatus(customerId, newStatus);
      await fetchData();
    } catch {
      alert("Failed to update status.");
    } finally {
      setActionLoading(null);
    }
  };

  const openModal = (customer) => {
    setSelectedCustomer(customer);
    setIsModalOpen(true);
  };
  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedCustomer(null);
  };

  return (
    <div className="space-y-5">
      {/* ─── Header ─────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
      >
        <AdminPageHeader
          badge="Customer Management"
          icon={Users}
          title="All Customers"
          subtitle="View and manage all registered customers."
          actions={
            <motion.div
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
            >
              <button onClick={() => fetchData()} className={fmBtnSecondary}>
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
            </motion.div>
          }
        />
      </motion.div>

      {/* ─── Stats ──────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_CARDS.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.key}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: idx * 0.045,
                type: "spring",
                stiffness: 300,
                damping: 24,
              }}
            >
              <AdminStatCard
                label={card.label}
                value={stats?.[card.key] ?? 0}
                icon={Icon}
                tone={card.tone}
                loading={loading}
              />
            </motion.div>
          );
        })}
      </div>

      {/* ─── Error ──────────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={springSoft}
          >
            <AdminErrorBanner message={error} onRetry={fetchData} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Search ─────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.2 }}
      >
        <AdminSurface>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <AdminSearchInput
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              onClear={() => {
                setSearchTerm("");
                setPage(1);
              }}
              placeholder="Search by name, email, phone..."
            />
            <div className="text-xs whitespace-nowrap text-slate-400">
              {totalCustomers} customers
            </div>
          </div>
        </AdminSurface>
      </motion.div>

      {/* ─── Table ──────────────────────────────── */}
      {loading && customers.length === 0 ? (
        <AdminLoadingState label="Loading customers..." />
      ) : customers.length === 0 ? (
        <AdminEmptyState
          icon={Users}
          title="No customers found"
          description="Try adjusting your search criteria."
        />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.25 }}
        >
          <AdminTableWrapper ariaLabel="Customers table">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Phone</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Blocked</th>
                  <th className="px-5 py-3.5">Orders</th>
                  <th className="sticky right-0 bg-slate-50/80 px-5 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                <AnimatePresence initial={false}>
                  {customers.map((customer, index) => (
                    <motion.tr
                      key={customer._id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{
                        delay: Math.min(index * 0.02, 0.25),
                        duration: 0.32,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                      onClick={() => openModal(customer)}
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <CustomerAvatar customer={customer} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                              {customer.firstName} {customer.lastName}
                            </p>
                            <p className="text-xs text-slate-400">
                              ...{customer._id?.slice(-6)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[160px] truncate px-5 py-4 text-sm text-slate-600">
                        {customer.email}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">
                        {customer.phone || "—"}
                      </td>
                      <td className="px-5 py-4">
                        <AdminBadge
                          status={customer.isActive ? "active" : "inactive"}
                        />
                      </td>
                      <td className="px-5 py-4">
                        {customer.isBlocked ? (
                          <AdminBadge status="blocked" />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-sm font-semibold text-slate-700">
                        {customer.totalOrders || 0}
                      </td>
                      <td className="sticky right-0 px-5 py-4 bg-white border-l border-slate-100">
                        <div
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {customer.isBlocked ? (
                            <motion.button
                              type="button"
                              onClick={() => handleUnblock(customer._id)}
                              disabled={actionLoading === customer._id}
                              whileHover={{ scale: 1.12, y: -1 }}
                              whileTap={{ scale: 0.9 }}
                              transition={springSnappy}
                              className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg text-emerald-500 hover:bg-emerald-50 disabled:opacity-50"
                              title="Unblock"
                            >
                              <Unlock className="w-4 h-4" />
                            </motion.button>
                          ) : (
                            <motion.button
                              type="button"
                              onClick={() => setBlockDialog(customer)}
                              whileHover={{ scale: 1.12, y: -1 }}
                              whileTap={{ scale: 0.9 }}
                              transition={springSnappy}
                              className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg text-rose-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Block"
                            >
                              <Ban className="w-4 h-4" />
                            </motion.button>
                          )}
                          <motion.button
                            type="button"
                            onClick={() =>
                              handleStatusToggle(
                                customer._id,
                                customer.isActive ? "active" : "inactive",
                              )
                            }
                            disabled={actionLoading === customer._id}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg hover:bg-amber-50 disabled:opacity-50"
                            title={
                              customer.isActive ? "Deactivate" : "Activate"
                            }
                          >
                            {customer.isActive ? (
                              <Power className="w-4 h-4 text-slate-400" />
                            ) : (
                              <PowerOff className="w-4 h-4 text-amber-500" />
                            )}
                          </motion.button>
                          <motion.button
                            type="button"
                            onClick={() => openModal(customer)}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="flex items-center justify-center w-8 h-8 text-blue-400 transition-colors rounded-lg hover:bg-blue-50 hover:text-blue-600"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>

            {totalPages > 1 && (
              <AdminPagination
                page={page}
                totalPages={totalPages}
                total={totalCustomers}
                onPageChange={(p) => setPage(p)}
                itemLabel="customers"
              />
            )}
          </AdminTableWrapper>
        </motion.div>
      )}

      {/* ─── Customer Detail Modal ─────────────── */}
      <CustomerDetailModal
        customer={selectedCustomer}
        isOpen={isModalOpen}
        onClose={closeModal}
      />

      {/* ─── Block Confirm Dialog ──────────────── */}
      <AdminConfirmDialog
        open={!!blockDialog}
        onClose={() => setBlockDialog(null)}
        onConfirm={handleBlock}
        title="Block Customer"
        message={`Block ${blockDialog?.firstName} ${blockDialog?.lastName}? They won't be able to place orders.`}
        confirmLabel="Block Customer"
        requireInput
        inputRequired={false}
        inputLabel="Block Reason (optional)"
        inputPlaceholder="Enter reason for blocking..."
        tone="danger"
        loading={blockLoading}
      />
    </div>
  );
}
