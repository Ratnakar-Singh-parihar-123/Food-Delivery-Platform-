import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  Ban,
  CheckCircle2,
  Eye,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Star,
  Store,
  Wifi,
} from "lucide-react";
import {
  blockVendorApi,
  getAllVendorsApi,
  unblockVendorApi,
} from "../../src/api/adminApi";
import {
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  AdminPagination,
  AdminSearchInput,
  AdminStatCard,
  AdminSurface,
  AdminTableWrapper,
  fmBtnDanger,
  fmBtnPrimary,
  fmBtnSecondary,
} from "./ui/AdminUI";

const STATIC_BASE =
  import.meta.env?.VITE_STATIC_BASE || "http://localhost:9000";

/* ─── Springs (shared with rest of app) ───────────────── */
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
      delayChildren: 0.04,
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
  {
    key: "total",
    label: "Listed Vendors",
    icon: Store,
    tone: "orange",
    subtitleKey: "categorySubtitle",
  },
  {
    key: "online",
    label: "Online Now",
    icon: Wifi,
    tone: "emerald",
    subtitle: "Accepting orders",
  },
  {
    key: "active",
    label: "Active Accounts",
    icon: CheckCircle2,
    tone: "blue",
    subtitle: "Enabled on page",
  },
  {
    key: "blocked",
    label: "Blocked",
    icon: Ban,
    tone: "rose",
    subtitle: "Inactive on page",
  },
];

const buildImageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${STATIC_BASE}${clean}`;
};

/* ═══════════════════════════════════════════════════════
   VENDOR DETAIL MODAL
   ═══════════════════════════════════════════════════════ */
function VendorDetailModal({ open, vendor, onClose, onBlock, onUnblock }) {
  if (!open || !vendor) return null;
  const imageUrl = buildImageUrl(vendor.profileImage);

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={vendor.businessName}
      subtitle={`${vendor.businessType || "Vendor"} • ${vendor.ownerFirstName || ""} ${vendor.ownerLastName || ""}`.trim()}
      icon={Store}
      size="lg"
      footer={
        <>
          <motion.div
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
          >
            <button type="button" onClick={onClose} className={fmBtnSecondary}>
              Close
            </button>
          </motion.div>
          {vendor.isActive ? (
            <motion.div
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
            >
              <button
                type="button"
                onClick={() => onBlock(vendor._id)}
                className={fmBtnDanger}
              >
                <Ban className="w-4 h-4" />
                Block Vendor
              </button>
            </motion.div>
          ) : (
            <motion.div
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
            >
              <button
                type="button"
                onClick={() => onUnblock(vendor._id)}
                className={fmBtnPrimary}
              >
                <CheckCircle2 className="w-4 h-4" />
                Unblock Vendor
              </button>
            </motion.div>
          )}
        </>
      }
    >
      <motion.div
        variants={modalContainer}
        initial="hidden"
        animate="visible"
        className="space-y-5"
      >
        {/* Hero row */}
        <motion.div
          variants={modalItem}
          className="flex flex-wrap items-center gap-4 p-4 border rounded-2xl border-slate-200 bg-gradient-to-br from-slate-50/90 to-white"
        >
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={vendor.businessName}
              className="h-16 w-16 rounded-2xl object-cover ring-2 ring-[#e85d3a]/20"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fdf6f0] text-xl font-bold text-[#e85d3a] ring-1 ring-[#e85d3a]/20">
              {vendor.businessName?.charAt(0)?.toUpperCase() || "V"}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-bold truncate text-slate-900">
              {vendor.businessName}
            </h3>
            <p className="text-xs capitalize text-slate-500">
              {vendor.businessType} • Owner: {vendor.ownerFirstName}{" "}
              {vendor.ownerLastName}
            </p>
            <div className="flex flex-wrap gap-2 mt-2">
              <AdminBadge status={vendor.isOnline ? "Online" : "Offline"} />
              <AdminBadge status={vendor.isActive ? "Active" : "Blocked"} />
            </div>
          </div>
        </motion.div>

        {/* Contact + Performance */}
        <motion.div
          variants={modalItem}
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <div className="p-4 space-y-3 bg-white border rounded-2xl border-slate-200">
            <h4 className="text-xs font-bold tracking-wider uppercase text-slate-400">
              Contact Information
            </h4>
            <div className="space-y-2.5 text-sm">
              <motion.div
                whileHover={{ x: 2 }}
                transition={springSnappy}
                className="flex items-center gap-2.5 text-slate-700"
              >
                <Mail className="w-4 h-4 shrink-0 text-slate-400" />
                <span className="truncate">{vendor.email || "—"}</span>
              </motion.div>
              <motion.div
                whileHover={{ x: 2 }}
                transition={springSnappy}
                className="flex items-center gap-2.5 text-slate-700"
              >
                <Phone className="w-4 h-4 shrink-0 text-slate-400" />
                <span>{vendor.phone || "—"}</span>
              </motion.div>
              {vendor.address && (
                <motion.div
                  whileHover={{ x: 2 }}
                  transition={springSnappy}
                  className="flex items-start gap-2.5 text-slate-600"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    {[
                      vendor.address.addressLine,
                      vendor.address.landmark,
                      vendor.address.city,
                      vendor.address.state,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    {vendor.address.pincode
                      ? ` - ${vendor.address.pincode}`
                      : ""}
                  </span>
                </motion.div>
              )}
            </div>
          </div>

          <div className="p-4 space-y-3 bg-white border rounded-2xl border-slate-200">
            <h4 className="text-xs font-bold tracking-wider uppercase text-slate-400">
              Performance
            </h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Orders</span>
                <span className="font-bold fm-tabular text-slate-900">
                  {vendor.totalOrders || 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Earnings</span>
                <span className="font-bold fm-tabular text-slate-900">
                  ₹{Number(vendor.totalEarnings || 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Rating</span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {vendor.rating || "N/A"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Commission</span>
                <span className="font-bold fm-tabular text-slate-900">
                  {vendor.commissionPercentage || 0}%
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* About */}
        {vendor.description && (
          <motion.div
            variants={modalItem}
            className="p-4 border rounded-2xl border-slate-200 bg-slate-50/70"
          >
            <h4 className="mb-1 text-xs font-bold tracking-wider uppercase text-slate-400">
              About
            </h4>
            <p className="text-sm text-slate-700">{vendor.description}</p>
          </motion.div>
        )}
      </motion.div>
    </AdminModal>
  );
}

/* ═══════════════════════════════════════════════════════
   VENDOR LIST BY TYPE
   ═══════════════════════════════════════════════════════ */
const VendorListByType = ({ businessType, title, subtitle }) => {
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchVendors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        businessType,
        page,
        limit: rowsPerPage,
        ...(debouncedSearch && { search: debouncedSearch }),
      };
      const res = await getAllVendorsApi(params);
      const list = res.data?.vendors || res.vendors || [];
      setVendors(list);
      setTotal(
        res.data?.pagination?.total ??
          res.data?.total ??
          res.total ??
          list.length,
      );
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load vendors");
      setVendors([]);
    } finally {
      setLoading(false);
    }
  }, [businessType, page, rowsPerPage, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVendors();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchVendors]);

  const handleBlock = async (id, reason = "") => {
    try {
      await blockVendorApi(id, reason);
      toast.success("Vendor blocked successfully");
      fetchVendors();
      setModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to block vendor");
    }
  };

  const handleUnblock = async (id) => {
    try {
      await unblockVendorApi(id);
      toast.success("Vendor unblocked successfully");
      fetchVendors();
      setModalOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to unblock vendor");
    }
  };

  const handleView = (vendor) => {
    setSelectedVendor(vendor);
    setModalOpen(true);
  };

  const stats = {
    total: vendors.length,
    active: vendors.filter((v) => v.isActive).length,
    online: vendors.filter((v) => v.isOnline).length,
    blocked: vendors.filter((v) => !v.isActive).length,
  };

  const statValues = {
    total: total || stats.total,
    online: stats.online,
    active: stats.active,
    blocked: stats.blocked,
  };

  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* ─── Header ─────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
      >
        <AdminPageHeader
          badge="Partner Directory"
          icon={Store}
          title={title}
          subtitle={subtitle}
          actions={
            <motion.button
              type="button"
              onClick={fetchVendors}
              disabled={loading}
              whileHover={loading ? {} : { y: -1, scale: 1.02 }}
              whileTap={loading ? {} : { scale: 0.97 }}
              transition={springSnappy}
              className={fmBtnSecondary}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin text-[#e85d3a]" : ""}`}
              />
              Refresh
            </motion.button>
          }
        />
      </motion.div>

      {/* ─── Error ──────────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={springSoft}
          >
            <AdminErrorBanner message={error} onRetry={fetchVendors} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Stat Cards ─────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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
                value={statValues[card.key]}
                subtitle={
                  card.subtitleKey === "categorySubtitle"
                    ? `${businessType} category`
                    : card.subtitle
                }
                icon={Icon}
                tone={card.tone}
              />
            </motion.div>
          );
        })}
      </div>

      {/* ─── Filters ────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.2 }}
      >
        <AdminSurface>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <AdminSearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClear={() => setSearchTerm("")}
              placeholder={`Search ${title.toLowerCase()} by name, owner, email or phone...`}
              ariaLabel={`Search ${title}`}
            />
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Rows:</span>
              <select
                aria-label="Rows per page"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(parseInt(e.target.value, 10));
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-[#e85d3a] focus:ring-4 focus:ring-[#e85d3a]/10"
              >
                {[5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </AdminSurface>
      </motion.div>

      {/* ─── Table ──────────────────────────────── */}
      {loading && vendors.length === 0 ? (
        <AdminLoadingState label={`Loading ${title.toLowerCase()}...`} />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.25 }}
        >
          <AdminTableWrapper ariaLabel={`${title} table`}>
            <table className="w-full text-sm text-left border-collapse">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-semibold tracking-wider text-slate-500 uppercase backdrop-blur-xs">
                <tr>
                  <th className="px-4 py-3.5">#</th>
                  <th className="px-4 py-3.5">Business</th>
                  <th className="px-4 py-3.5">Owner</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <AdminEmptyState
                        icon={Store}
                        title={`No ${title.toLowerCase()} found`}
                        description="Try clearing your search filter."
                      />
                    </td>
                  </tr>
                ) : (
                  vendors.map((vendor, idx) => {
                    const rowNumber = (page - 1) * rowsPerPage + idx + 1;
                    const imageUrl = buildImageUrl(vendor.profileImage);
                    return (
                      <motion.tr
                        key={vendor._id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: Math.min(idx * 0.02, 0.25),
                          duration: 0.32,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={() => handleView(vendor)}
                        className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                      >
                        <td className="fm-tabular px-4 py-3.5 text-xs font-semibold text-slate-500">
                          {rowNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={vendor.businessName}
                                className="object-cover w-10 h-10 transition-transform duration-200 shrink-0 rounded-xl ring-1 ring-slate-200 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fdf6f0] text-sm font-bold text-[#e85d3a] ring-1 ring-[#e85d3a]/15 transition-colors group-hover:bg-[#e85d3a]/10">
                                {vendor.businessName
                                  ?.charAt(0)
                                  ?.toUpperCase() || "V"}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                                {vendor.businessName}
                              </p>
                              <p className="text-xs capitalize text-slate-500">
                                {vendor.businessType}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {vendor.ownerFirstName} {vendor.ownerLastName}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-800">
                            {vendor.email}
                          </p>
                          <p className="text-xs text-slate-500">
                            {vendor.phone}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AdminBadge
                              status={vendor.isOnline ? "Online" : "Offline"}
                            />
                            {!vendor.isActive && (
                              <AdminBadge status="Blocked" />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <motion.button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleView(vendor);
                              }}
                              whileHover={{ scale: 1.12, y: -1 }}
                              whileTap={{ scale: 0.9 }}
                              transition={springSnappy}
                              title="View details"
                              className="flex items-center justify-center w-8 h-8 transition-colors bg-white border rounded-lg border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                            >
                              <Eye className="w-4 h-4" />
                            </motion.button>
                            {vendor.isActive ? (
                              <motion.button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleBlock(vendor._id);
                                }}
                                whileHover={{ scale: 1.12, y: -1 }}
                                whileTap={{ scale: 0.9 }}
                                transition={springSnappy}
                                title="Block vendor"
                                className="flex items-center justify-center w-8 h-8 transition-colors border rounded-lg border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white"
                              >
                                <Ban className="w-4 h-4" />
                              </motion.button>
                            ) : (
                              <motion.button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUnblock(vendor._id);
                                }}
                                whileHover={{ scale: 1.12, y: -1 }}
                                whileTap={{ scale: 0.9 }}
                                transition={springSnappy}
                                title="Unblock vendor"
                                className="flex items-center justify-center w-8 h-8 transition-colors border rounded-lg border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </motion.button>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </tbody>
            </table>

            <AdminPagination
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={setPage}
              itemLabel="vendors"
            />
          </AdminTableWrapper>
        </motion.div>
      )}

      <VendorDetailModal
        open={modalOpen}
        vendor={selectedVendor}
        onClose={() => {
          setModalOpen(false);
          setSelectedVendor(null);
        }}
        onBlock={handleBlock}
        onUnblock={handleUnblock}
      />
    </div>
  );
};

export default VendorListByType;
