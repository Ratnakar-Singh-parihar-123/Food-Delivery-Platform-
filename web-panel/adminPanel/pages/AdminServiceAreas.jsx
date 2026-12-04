import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Clock,
  Edit,
  LoaderCircle,
  MapPin,
  MapPinned,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  createServiceArea,
  deleteServiceArea,
  getServiceAreas,
  toggleServiceAreaStatus,
  updateServiceArea,
} from "../../src/api/adminApi";
import {
  AdminBadge,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  AdminSearchInput,
  AdminStatCard,
  AdminSurface,
  AdminTableWrapper,
  fmBtnPrimary,
  fmBtnSecondary,
  fmInputClass,
} from "../components/ui/AdminUI";

export default function AdminServiceAreas() {
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filterActive, setFilterActive] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    latitude: "",
    longitude: "",
    radius: 5000,
    deliveryCharge: 0,
    minOrderAmount: 0,
    estimatedDeliveryTime: 30,
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAreas = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search) params.search = search;
      if (filterActive !== "all") params.isActive = filterActive === "active";
      const res = await getServiceAreas(params);
      setAreas(res.data.areas || []);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load service areas");
    } finally {
      setLoading(false);
    }
  }, [search, filterActive]);

  useEffect(() => {
    fetchAreas();
  }, [fetchAreas]);

  const openCreateModal = () => {
    setEditingArea(null);
    setFormData({
      name: "",
      latitude: "",
      longitude: "",
      radius: 5000,
      deliveryCharge: 0,
      minOrderAmount: 0,
      estimatedDeliveryTime: 30,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (area) => {
    setEditingArea(area);
    setFormData({
      name: area.name,
      latitude: area.location?.coordinates?.[1] ?? "",
      longitude: area.location?.coordinates?.[0] ?? "",
      radius: area.radius || 5000,
      deliveryCharge: area.deliveryCharge || 0,
      minOrderAmount: area.minOrderAmount || 0,
      estimatedDeliveryTime: area.estimatedDeliveryTime || 30,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const handleToggle = async (area) => {
    try {
      await toggleServiceAreaStatus(area._id, !area.isActive);
      toast.success(
        `${area.name} ${area.isActive ? "deactivated" : "activated"}`,
      );
      fetchAreas();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to toggle status");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await deleteServiceArea(deleteTarget._id);
      toast.success("Service area deleted");
      setDeleteTarget(null);
      fetchAreas();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!formData.name.trim()) errors.name = "Name is required";
    if (!formData.latitude && formData.latitude !== 0)
      errors.latitude = "Latitude is required";
    if (!formData.longitude && formData.longitude !== 0)
      errors.longitude = "Longitude is required";
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        latitude: parseFloat(formData.latitude),
        longitude: parseFloat(formData.longitude),
        radius: parseInt(formData.radius, 10),
        deliveryCharge: parseFloat(formData.deliveryCharge),
        minOrderAmount: parseFloat(formData.minOrderAmount),
        estimatedDeliveryTime: parseInt(formData.estimatedDeliveryTime, 10),
      };
      if (editingArea) {
        await updateServiceArea(editingArea._id, payload);
        toast.success("Service area updated");
      } else {
        await createServiceArea(payload);
        toast.success("Service area created");
      }
      setModalOpen(false);
      fetchAreas();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save service area");
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = areas.filter((a) => a.isActive).length;
  const inactiveCount = areas.length - activeCount;

  if (loading && areas.length === 0) {
    return <AdminLoadingState label="Loading delivery zones..." />;
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Geo-Coverage"
        icon={MapPinned}
        title="Service Areas"
        subtitle="Configure active delivery zones, coverage radii, delivery fees, and ETA windows."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={fetchAreas}
              className={fmBtnSecondary}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className={fmBtnPrimary}
            >
              <Plus className="h-4 w-4" />
              Add Service Area
            </button>
          </div>
        }
      />

      <AdminErrorBanner message={error} onRetry={fetchAreas} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminStatCard
          label="Total Zones"
          value={areas.length}
          subtitle="Configured territories"
          icon={MapPinned}
          tone="orange"
        />
        <AdminStatCard
          label="Active Zones"
          value={activeCount}
          subtitle="Accepting orders"
          icon={CheckCircle2}
          tone="emerald"
        />
        <AdminStatCard
          label="Paused Zones"
          value={inactiveCount}
          subtitle="Temporarily offline"
          icon={Clock}
          tone="amber"
        />
      </div>

      <AdminSurface>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <AdminSearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search service areas by name..."
            ariaLabel="Search service areas"
          />
          <select
            aria-label="Filter service areas by status"
            value={filterActive}
            onChange={(e) => setFilterActive(e.target.value)}
            className={`${fmInputClass} sm:w-48`}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </AdminSurface>

      <AdminTableWrapper ariaLabel="Service areas list">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-semibold tracking-wider text-slate-500 uppercase backdrop-blur-xs">
            <tr>
              <th className="px-4 py-3.5">Zone Name</th>
              <th className="px-4 py-3.5">Coordinates</th>
              <th className="px-4 py-3.5">Radius</th>
              <th className="px-4 py-3.5">Delivery Fee</th>
              <th className="px-4 py-3.5">Min Order</th>
              <th className="px-4 py-3.5">Est. ETA</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {areas.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <AdminEmptyState
                    icon={MapPinned}
                    title="No service areas found"
                    description="Create a new service area to define delivery coverage."
                    action={
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className={fmBtnPrimary}
                      >
                        <Plus className="h-4 w-4" />
                        Add Area
                      </button>
                    }
                  />
                </td>
              </tr>
            ) : (
              areas.map((area) => (
                <tr key={area._id} className="transition hover:bg-slate-50/70">
                  <td className="px-4 py-3.5 font-semibold text-slate-900">
                    {area.name}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-[#e85d3a]" />
                      {area.location?.coordinates?.[1]?.toFixed(4)},{" "}
                      {area.location?.coordinates?.[0]?.toFixed(4)}
                    </span>
                  </td>
                  <td className="fm-tabular px-4 py-3.5 text-slate-700">
                    {area.radius}m
                  </td>
                  <td className="fm-tabular px-4 py-3.5 font-semibold text-slate-900">
                    ₹{area.deliveryCharge}
                  </td>
                  <td className="fm-tabular px-4 py-3.5 text-slate-700">
                    ₹{area.minOrderAmount}
                  </td>
                  <td className="fm-tabular px-4 py-3.5 text-slate-700">
                    {area.estimatedDeliveryTime} min
                  </td>
                  <td className="px-4 py-3.5">
                    <AdminBadge
                      status={area.isActive ? "Active" : "Inactive"}
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggle(area)}
                        title={area.isActive ? "Deactivate" : "Activate"}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                      >
                        {area.isActive ? (
                          <PowerOff className="h-4 w-4 text-amber-600" />
                        ) : (
                          <Power className="h-4 w-4 text-emerald-600" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(area)}
                        title="Edit area"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-[#e85d3a]"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(area)}
                        title="Delete area"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </AdminTableWrapper>

      {/* Create / Edit Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingArea ? "Edit Service Area" : "Add Service Area"}
        subtitle="Define center coordinates, radius, and delivery pricing parameters."
        icon={MapPinned}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="area-name"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Zone Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="area-name"
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className={fmInputClass}
              placeholder="e.g., Indore City"
            />
            {formErrors.name && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {formErrors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="area-lat"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Latitude <span className="text-rose-500">*</span>
              </label>
              <input
                id="area-lat"
                type="number"
                step="any"
                value={formData.latitude}
                onChange={(e) =>
                  setFormData({ ...formData, latitude: e.target.value })
                }
                className={fmInputClass}
                placeholder="22.7196"
              />
              {formErrors.latitude && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {formErrors.latitude}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="area-lng"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Longitude <span className="text-rose-500">*</span>
              </label>
              <input
                id="area-lng"
                type="number"
                step="any"
                value={formData.longitude}
                onChange={(e) =>
                  setFormData({ ...formData, longitude: e.target.value })
                }
                className={fmInputClass}
                placeholder="75.8577"
              />
              {formErrors.longitude && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {formErrors.longitude}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="area-radius"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Radius (meters)
              </label>
              <input
                id="area-radius"
                type="number"
                value={formData.radius}
                onChange={(e) =>
                  setFormData({ ...formData, radius: e.target.value })
                }
                className={fmInputClass}
              />
            </div>
            <div>
              <label
                htmlFor="area-eta"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Est. Delivery Time (min)
              </label>
              <input
                id="area-eta"
                type="number"
                value={formData.estimatedDeliveryTime}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    estimatedDeliveryTime: e.target.value,
                  })
                }
                className={fmInputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="area-charge"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Delivery Charge (₹)
              </label>
              <input
                id="area-charge"
                type="number"
                step="0.5"
                value={formData.deliveryCharge}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    deliveryCharge: e.target.value,
                  })
                }
                className={fmInputClass}
              />
            </div>
            <div>
              <label
                htmlFor="area-min-order"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Min Order Amount (₹)
              </label>
              <input
                id="area-min-order"
                type="number"
                step="0.5"
                value={formData.minOrderAmount}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    minOrderAmount: e.target.value,
                  })
                }
                className={fmInputClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={fmBtnSecondary}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={fmBtnPrimary}
            >
              {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {editingArea ? "Save Changes" : "Create Service Area"}
            </button>
          </div>
        </form>
      </AdminModal>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete Service Area"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Vendors inside this zone may lose active delivery coverage.`}
        confirmLabel="Delete Zone"
        loading={deleting}
      />
    </div>
  );
}
