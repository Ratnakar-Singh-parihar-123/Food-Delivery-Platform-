import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Ban,
  Bike,
  CheckCircle2,
  Eye,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Star,
  ToggleLeft,
  ToggleRight,
  Unlock,
  Users,
} from "lucide-react";
import {
  getAllRidersApi,
  getRiderStatsApi,
  getRiderByIdApi,
  blockRiderApi,
  unblockRiderApi,
  updateRiderStatusApi,
  approveRiderApi,
  rejectRiderApi,
  verifyRiderDocumentApi,
  rejectRiderDocumentApi,
} from "../../src/api/adminApi";
import { useNavigate } from "react-router-dom";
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
  AdminDrawer,
  AdminConfirmDialog,
  fmBtnPrimary,
  fmBtnSecondary,
} from "../components/ui/AdminUI";

const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "http://localhost:9000";

const fmSelect =
  "min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition focus:border-[#e85d3a] focus:outline-none focus:ring-3 focus:ring-[#e85d3a]/15 cursor-pointer";

/* ─── Springs (shared with rest of app) ───────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Drawer stagger variants ─────────────────────────── */
const drawerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.055, delayChildren: 0.08 },
  },
};

const drawerItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

function RiderAvatar({ rider }) {
  const src = rider.profileImage
    ? rider.profileImage.startsWith("http")
      ? rider.profileImage
      : `${API_ORIGIN}${rider.profileImage}`
    : null;
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fdf6f0] text-[#e85d3a] transition-transform group-hover:scale-105">
      {src ? (
        <img
          src={src}
          alt={rider.firstName}
          className="object-cover w-full h-full"
        />
      ) : (
        <Bike className="w-5 h-5" />
      )}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <motion.div
      whileHover={{ y: -2, scale: 1.02 }}
      transition={springSnappy}
      className="p-4 transition-shadow rounded-xl bg-slate-50 hover:shadow-sm"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium capitalize text-slate-800">
        {value || "—"}
      </p>
    </motion.div>
  );
}

/* ─── Stat cards config ───────────────────────────────── */
const STAT_CARDS = [
  { key: "total", label: "Total Riders", icon: Users, tone: "orange" },
  { key: "approved", label: "Approved", icon: CheckCircle2, tone: "emerald" },
  { key: "online", label: "Online Now", icon: Bike, tone: "blue" },
  { key: "available", label: "Available", icon: MapPin, tone: "amber" },
];

export default function AdminRiders({ initialWorkStatus = "" }) {
  const navigate = useNavigate();
  const [riders, setRiders] = useState([]);
  const [stats, setStats] = useState({});
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [workStatus, setWorkStatus] = useState(initialWorkStatus);
  const [vehicleType, setVehicleType] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [selectedRider, setSelectedRider] = useState(null);
  const [error, setError] = useState("");
  const [blockDialog, setBlockDialog] = useState(null);
  const [blockLoading, setBlockLoading] = useState(false);
  const [documentRejectDialog, setDocumentRejectDialog] = useState(null);
  const [documentRejectLoading, setDocumentRejectLoading] = useState(false);

  const loadData = async (selectedPage = page) => {
    try {
      setLoading(true);
      setError("");
      const [riderResponse, statsResponse] = await Promise.all([
        getAllRidersApi({
          page: selectedPage,
          limit: 20,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(approvalStatus ? { approvalStatus } : {}),
          ...(workStatus ? { workStatus } : {}),
          ...(vehicleType ? { vehicleType } : {}),
        }),
        getRiderStatsApi(),
      ]);
      setRiders(riderResponse?.data?.riders || []);
      setPagination(riderResponse?.data?.pagination || {});
      setStats(statsResponse?.data || {});
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load riders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(page);
  }, [page, approvalStatus, workStatus, vehicleType]);

  const openDetails = async (riderId) => {
    try {
      setActionLoading(riderId);
      const response = await getRiderByIdApi(riderId);
      setSelectedRider({
        ...(response?.data?.rider || {}),
        documents: response?.data?.documents || [],
      });
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to load rider");
    } finally {
      setActionLoading("");
    }
  };

  const verifyDocument = async (document) => {
    if (!selectedRider) return;
    try {
      setActionLoading(document._id);
      await verifyRiderDocumentApi(selectedRider._id, document._id);
      setSelectedRider((previous) => ({
        ...previous,
        documents: previous.documents.map((item) =>
          item._id === document._id
            ? { ...item, status: "verified", rejectionReason: "" }
            : item,
        ),
      }));
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to verify document");
    } finally {
      setActionLoading("");
    }
  };

  const rejectDocument = async (reason) => {
    if (!documentRejectDialog || !selectedRider) return;
    try {
      setDocumentRejectLoading(true);
      await rejectRiderDocumentApi(
        selectedRider._id,
        documentRejectDialog._id,
        reason,
      );
      setSelectedRider((previous) => ({
        ...previous,
        approvalStatus: "pending",
        documents: previous.documents.map((item) =>
          item._id === documentRejectDialog._id
            ? { ...item, status: "rejected", rejectionReason: reason }
            : item,
        ),
      }));
      setDocumentRejectDialog(null);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to reject document");
    } finally {
      setDocumentRejectLoading(false);
    }
  };

  const approveRider = async () => {
    if (!selectedRider) return;
    try {
      setActionLoading(selectedRider._id);
      await approveRiderApi(selectedRider._id);
      setSelectedRider((previous) => ({
        ...previous,
        approvalStatus: "approved",
        kycStatus: "verified",
      }));
      await loadData(page);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to approve rider");
    } finally {
      setActionLoading("");
    }
  };

  const toggleActive = async (rider) => {
    try {
      setActionLoading(rider._id);
      const next = !rider.isActive;
      await updateRiderStatusApi(rider._id, next);
      setRiders((prev) =>
        prev.map((item) =>
          item._id === rider._id
            ? {
                ...item,
                isActive: next,
                ...(next ? {} : { isOnline: false, isAvailable: false }),
              }
            : item,
        ),
      );
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to update rider");
    } finally {
      setActionLoading("");
    }
  };

  const handleBlock = async (reason) => {
    if (!blockDialog) return;
    try {
      setBlockLoading(true);
      await blockRiderApi(blockDialog._id, reason);
      setRiders((prev) =>
        prev.map((item) =>
          item._id === blockDialog._id
            ? {
                ...item,
                isBlocked: true,
                blockReason: reason,
                isOnline: false,
                isAvailable: false,
              }
            : item,
        ),
      );
      setBlockDialog(null);
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to block rider");
    } finally {
      setBlockLoading(false);
    }
  };

  const unblock = async (rider) => {
    try {
      setActionLoading(rider._id);
      await unblockRiderApi(rider._id);
      setRiders((prev) =>
        prev.map((item) =>
          item._id === rider._id
            ? { ...item, isBlocked: false, blockReason: "" }
            : item,
        ),
      );
    } catch (err) {
      setError(err?.response?.data?.message || "Unable to unblock rider");
    } finally {
      setActionLoading("");
    }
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
          badge="Delivery Management"
          icon={Bike}
          title="All Riders"
          subtitle="Manage delivery partners, KYC status, and rider accounts."
          actions={
            <>
              <motion.div
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={springSnappy}
              >
                <button
                  onClick={() => loadData(page)}
                  className={fmBtnSecondary}
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>
              </motion.div>
              <motion.div
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={springSnappy}
              >
                <button
                  onClick={() => navigate("/admin/riders/add")}
                  className={fmBtnPrimary}
                >
                  <Plus className="w-4 h-4" />
                  Add Rider
                </button>
              </motion.div>
            </>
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
                value={stats[card.key] ?? 0}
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
            <AdminErrorBanner message={error} onRetry={() => loadData(page)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Filters ────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.2 }}
      >
        <AdminSurface>
          <div className="flex flex-col gap-3 xl:flex-row">
            <AdminSearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => {
                setSearch("");
                loadData(1);
              }}
              placeholder="Search name, email, phone or vehicle..."
            />
            <select
              value={approvalStatus}
              onChange={(e) => {
                setApprovalStatus(e.target.value);
                setPage(1);
              }}
              className={fmSelect}
            >
              <option value="">All Approval Status</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
            <select
              value={workStatus}
              onChange={(e) => {
                setWorkStatus(e.target.value);
                setPage(1);
              }}
              className={fmSelect}
            >
              <option value="">All Work Status</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="available">Available</option>
              <option value="blocked">Blocked</option>
            </select>
            <select
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value);
                setPage(1);
              }}
              className={fmSelect}
            >
              <option value="">All Vehicles</option>
              <option value="bike">Bike</option>
              <option value="scooter">Scooter</option>
              <option value="bicycle">Bicycle</option>
              <option value="ev_bike">EV Bike</option>
            </select>
            <motion.div
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
            >
              <button onClick={() => loadData(1)} className={fmBtnPrimary}>
                <Search className="w-4 h-4" />
                Search
              </button>
            </motion.div>
          </div>
        </AdminSurface>
      </motion.div>

      {/* ─── Table ──────────────────────────────── */}
      {loading ? (
        <AdminLoadingState label="Loading riders..." />
      ) : riders.length === 0 ? (
        <AdminEmptyState
          icon={Bike}
          title="No riders found"
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.25 }}
        >
          <AdminTableWrapper ariaLabel="Riders table">
            <table className="w-full min-w-[1100px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3.5">Rider</th>
                  <th className="px-5 py-3.5">Vehicle</th>
                  <th className="px-5 py-3.5">City</th>
                  <th className="px-5 py-3.5">Approval</th>
                  <th className="px-5 py-3.5">Work Status</th>
                  <th className="px-5 py-3.5">Deliveries</th>
                  <th className="px-5 py-3.5">Rating</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {riders.map((rider, idx) => (
                  <motion.tr
                    key={rider._id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: Math.min(idx * 0.02, 0.25),
                      duration: 0.32,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => openDetails(rider._id)}
                    className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <RiderAvatar rider={rider} />
                        <div>
                          <p className="font-semibold text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                            {rider.firstName} {rider.lastName}
                          </p>
                          <p className="text-xs text-slate-400">
                            {rider.phone}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm font-medium capitalize text-slate-700">
                        {rider.vehicle?.type?.replace(/_/g, " ") || "N/A"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {rider.vehicle?.number}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600">
                      {rider.address?.city || "N/A"}
                    </td>
                    <td className="px-5 py-4">
                      <AdminBadge status={rider.approvalStatus} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1">
                        <AdminBadge
                          status={rider.isOnline ? "online" : "offline"}
                        />
                        {rider.isAvailable && <AdminBadge status="available" />}
                        {rider.isBlocked && <AdminBadge status="blocked" />}
                      </div>
                    </td>
                    <td className="px-5 py-4 font-mono text-sm font-semibold text-slate-700">
                      {rider.stats?.completedDeliveries || 0}
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {rider.rating?.average || 0}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <motion.button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetails(rider._id);
                          }}
                          disabled={actionLoading === rider._id}
                          whileHover={{ scale: 1.12, y: -1 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springSnappy}
                          className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"
                          title="View Details"
                        >
                          {actionLoading === rider._id ? (
                            <LoaderCircle className="w-4 h-4 animate-spin" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleActive(rider);
                          }}
                          disabled={actionLoading === rider._id}
                          whileHover={{ scale: 1.12, y: -1 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springSnappy}
                          className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg hover:bg-emerald-50 disabled:opacity-50"
                          title={rider.isActive ? "Deactivate" : "Activate"}
                        >
                          {rider.isActive ? (
                            <ToggleRight className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-slate-400" />
                          )}
                        </motion.button>
                        {rider.isBlocked ? (
                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              unblock(rider);
                            }}
                            disabled={actionLoading === rider._id}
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
                            onClick={(e) => {
                              e.stopPropagation();
                              setBlockDialog(rider);
                            }}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="flex items-center justify-center w-8 h-8 transition-colors rounded-lg text-rose-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Block"
                          >
                            <Ban className="w-4 h-4" />
                          </motion.button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
            <AdminPagination
              page={page}
              totalPages={pagination.pages}
              total={pagination.total}
              onPageChange={(p) => setPage(p)}
              itemLabel="riders"
            />
          </AdminTableWrapper>
        </motion.div>
      )}

      {/* ═══════════════════════════════════════════════════
          RIDER DETAIL DRAWER — staggered cascade
      ═══════════════════════════════════════════════════ */}
      <AdminDrawer
        open={!!selectedRider}
        onClose={() => setSelectedRider(null)}
        title={
          selectedRider
            ? `${selectedRider.firstName} ${selectedRider.lastName}`
            : ""
        }
        subtitle="Rider details"
      >
        {selectedRider && (
          <motion.div
            variants={drawerContainer}
            initial="hidden"
            animate="visible"
            className="space-y-4"
          >
            {/* Hero */}
            <motion.div
              variants={drawerItem}
              className="flex items-center gap-4"
            >
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[#fdf6f0] text-[#e85d3a] ring-2 ring-white shadow-sm">
                {selectedRider.profileImage ? (
                  <img
                    src={
                      selectedRider.profileImage.startsWith("http")
                        ? selectedRider.profileImage
                        : `${API_ORIGIN}${selectedRider.profileImage}`
                    }
                    alt={selectedRider.firstName}
                    className="object-cover w-full h-full"
                  />
                ) : (
                  <Bike className="w-8 h-8" />
                )}
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">
                  {selectedRider.firstName} {selectedRider.lastName}
                </p>
                <div className="flex gap-2 mt-1">
                  <AdminBadge status={selectedRider.approvalStatus} />
                  <AdminBadge
                    status={selectedRider.isOnline ? "online" : "offline"}
                  />
                </div>
              </div>
            </motion.div>

            {/* Info grid */}
            <motion.div
              variants={drawerItem}
              className="grid grid-cols-2 gap-3"
            >
              <InfoRow label="Email" value={selectedRider.email} />
              <InfoRow label="Phone" value={selectedRider.phone} />
              <InfoRow
                label="Vehicle"
                value={selectedRider.vehicle?.type?.replace(/_/g, " ")}
              />
              <InfoRow
                label="Vehicle Number"
                value={selectedRider.vehicle?.number}
              />
              <InfoRow
                label="Licence"
                value={selectedRider.drivingLicenseNumber}
              />
              <InfoRow label="KYC Status" value={selectedRider.kycStatus} />
              <InfoRow
                label="Total Earnings"
                value={`₹${selectedRider.earnings?.total || 0}`}
              />
              <InfoRow
                label="Completed Deliveries"
                value={selectedRider.stats?.completedDeliveries || 0}
              />
              <div className="col-span-2">
                <InfoRow
                  label="Address"
                  value={`${selectedRider.address?.addressLine || ""}, ${selectedRider.address?.city || ""}`}
                />
              </div>
            </motion.div>

            <motion.div variants={drawerItem} className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-slate-900">Rider documents</p>
                <AdminBadge status={selectedRider.kycStatus || "pending"} />
              </div>
              {selectedRider.documents?.length ? (
                <div className="grid grid-cols-1 gap-3">
                  {selectedRider.documents.map((document) => {
                    const url = `${API_ORIGIN}/api/2026/admin/riders/${selectedRider._id}/documents/${document._id}/file`;
                    return (
                      <div
                        key={document._id}
                        className="overflow-hidden border rounded-xl border-slate-200"
                      >
                        {url && (
                          <a href={url} target="_blank" rel="noreferrer">
                            <img
                              src={url}
                              alt={document.type}
                              className="h-44 w-full object-contain bg-slate-50"
                            />
                          </a>
                        )}
                        <div className="space-y-2 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold capitalize text-slate-800">
                              {document.type.replace(/_/g, " ")}
                            </p>
                            <AdminBadge status={document.status} />
                          </div>
                          {document.rejectionReason && (
                            <p className="text-xs text-rose-600">
                              Rejection reason: {document.rejectionReason}
                            </p>
                          )}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => verifyDocument(document)}
                              disabled={actionLoading === document._id}
                              className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => setDocumentRejectDialog(document)}
                              className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                            >
                              Reject
                            </button>
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700"
                              >
                                Open
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  No documents uploaded.
                </p>
              )}
              <button
                type="button"
                onClick={approveRider}
                disabled={actionLoading === selectedRider._id}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                Approve rider
              </button>
            </motion.div>
          </motion.div>
        )}
      </AdminDrawer>

      {/* Block Confirm Dialog */}
      <AdminConfirmDialog
        open={!!blockDialog}
        onClose={() => setBlockDialog(null)}
        onConfirm={handleBlock}
        title="Block Rider"
        message={`Block ${blockDialog?.firstName} ${blockDialog?.lastName}? They will not be able to receive new orders.`}
        confirmLabel="Block Rider"
        requireInput
        inputLabel="Block Reason"
        inputPlaceholder="Enter reason for blocking..."
        tone="danger"
        loading={blockLoading}
      />
      <AdminConfirmDialog
        open={!!documentRejectDialog}
        onClose={() => setDocumentRejectDialog(null)}
        onConfirm={rejectDocument}
        title="Reject document"
        message="Enter the exact reason that will be shown to the rider."
        confirmLabel="Reject document"
        requireInput
        inputLabel="Rejection reason"
        inputPlaceholder="Explain what needs to be corrected..."
        tone="danger"
        loading={documentRejectLoading}
      />
    </div>
  );
}
