import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers,
  Plus,
  Search,
  X,
  Trash2,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  Utensils,
  RefreshCw,
  Check,
  AlertTriangle,
  Coffee,
  IceCream,
  Pizza,
  ShieldAlert,
  GripVertical,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  getVendorMyCategories,
  getVendorGlobalCategories,
  addVendorMyCategories,
  patchVendorMyCategoryStatus,
  deleteVendorMyCategory,
  reorderVendorMyCategories,
} from "../../src/api/vendorApi";
import {
  VendorPageHeader,
  vendorPrimaryButton,
  vendorSecondaryButton,
} from "../components/VendorUI";

// ─── Type configuration ──────────────────────────────────────
const TYPE_CONFIG = {
  Food: {
    label: "Food",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    icon: Pizza,
  },
  Beverage: {
    label: "Beverage",
    badge: "bg-cyan-50 text-cyan-700 border-cyan-200",
    icon: Coffee,
  },
  Dessert: {
    label: "Dessert",
    badge: "bg-pink-50 text-pink-700 border-pink-200",
    icon: IceCream,
  },
  Other: {
    label: "Other",
    badge: "bg-slate-50 text-slate-700 border-slate-200",
    icon: Layers,
  },
};

// ─── Helper: Build full image URL ──────────────────────────
const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

export default function AddCategory() {
  // My Store Categories state
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'active' | 'inactive'
  const [togglingId, setTogglingId] = useState(null);

  // Global Categories Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [globalCategories, setGlobalCategories] = useState([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalSearch, setModalSearch] = useState("");
  const [modalTypeFilter, setModalTypeFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [addingCategories, setAddingCategories] = useState(false);

  // Delete modal state
  const [deleteConfirmCat, setDeleteConfirmCat] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // ─── Fetch My Store Categories ─────────────────────────────
  const fetchMyCategories = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const res = await getVendorMyCategories();
      const list =
        res?.data?.categories ||
        res?.categories ||
        (Array.isArray(res?.data) ? res.data : []);
      setCategories(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("Failed to load store categories:", err);
      toast.error("Failed to load your store categories");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    void Promise.resolve().then(() => {
      if (!ignore) fetchMyCategories(true);
    });
    return () => {
      ignore = true;
    };
  }, [fetchMyCategories]);

  // ─── Fetch Global Categories for Selection ─────────────────
  const fetchGlobalCategories = async () => {
    try {
      setModalLoading(true);
      const res = await getVendorGlobalCategories();
      const list = res?.data || (Array.isArray(res) ? res : []);
      setGlobalCategories(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("Failed to fetch global categories:", err);
      toast.error("Could not load global categories");
    } finally {
      setModalLoading(false);
    }
  };

  const openAddCategoryModal = async () => {
    setSelectedIds(new Set());
    setModalSearch("");
    setModalTypeFilter("all");
    setIsModalOpen(true);
    await fetchGlobalCategories();
  };

  // ─── Multi-select toggle ───────────────────────────────────
  const handleToggleSelect = (catId, isAlreadyAssigned) => {
    if (isAlreadyAssigned) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  // ─── Drag & Drop Reordering for Store Categories ───────────
  const [draggedCatIndex, setDraggedCatIndex] = useState(null);

  const handleCategoryDragStart = (e, index) => {
    setDraggedCatIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleCategoryDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleCategoryDrop = async (e, dropIndex) => {
    e.preventDefault();
    if (draggedCatIndex === null || draggedCatIndex === dropIndex) {
      setDraggedCatIndex(null);
      return;
    }

    const reordered = [...categories];
    const [movedItem] = reordered.splice(draggedCatIndex, 1);
    reordered.splice(dropIndex, 0, movedItem);
    setCategories(reordered);
    setDraggedCatIndex(null);

    try {
      await reorderVendorMyCategories(reordered.map((c) => c._id));
      toast.success("Category order updated!");
    } catch (err) {
      console.error("Reorder failed:", err);
      toast.error("Could not save new category order");
      fetchMyCategories(false);
    }
  };

  // ─── Modal Drag & Drop Selection ──────────────────────────
  const [modalDraggedCat, setModalDraggedCat] = useState(null);
  const [isModalDropActive, setIsModalDropActive] = useState(false);

  const handleModalDragStart = (e, gc) => {
    if (gc.isAssigned) return;
    setModalDraggedCat(gc);
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("application/json", JSON.stringify(gc));
  };

  const handleModalDropZoneDrop = (e) => {
    e.preventDefault();
    setIsModalDropActive(false);
    let cat = modalDraggedCat;
    if (!cat) {
      try {
        const raw = e.dataTransfer.getData("application/json");
        if (raw) cat = JSON.parse(raw);
      } catch (err) {
        console.error("Drop json error:", err);
      }
    }
    if (cat && !cat.isAssigned) {
      setSelectedIds((prev) => new Set([...prev, cat._id]));
      toast.success(`"${cat.name}" added to selection`);
      setModalDraggedCat(null);
    }
  };

  // ─── Add Selected Categories to Store ──────────────────────
  const handleAddSelectedCategories = async () => {
    if (selectedIds.size === 0) {
      toast.error("Please select at least one category to add.");
      return;
    }

    try {
      setAddingCategories(true);
      const res = await addVendorMyCategories({
        globalCategoryIds: Array.from(selectedIds),
      });

      toast.success(res?.message || "Categories added to your store!");
      setIsModalOpen(false);
      setSelectedIds(new Set());
      await fetchMyCategories(false);
    } catch (err) {
      console.error("Add categories error:", err);
      toast.error(
        err?.response?.data?.message || "Failed to add categories to store",
      );
    } finally {
      setAddingCategories(false);
    }
  };

  // ─── Toggle Store Category Active Status ───────────────────
  const handleToggleCategoryStatus = async (cat) => {
    try {
      setTogglingId(cat._id);
      const nextActive = !cat.isActive;
      await patchVendorMyCategoryStatus(cat._id, nextActive);

      toast.success(`Category "${cat.name}" is now ${nextActive ? "Active" : "Inactive"}`);
      setCategories((prev) =>
        prev.map((c) => (c._id === cat._id ? { ...c, isActive: nextActive } : c)),
      );
    } catch (err) {
      console.error("Status update error:", err);
      toast.error(err?.response?.data?.message || "Failed to update category status");
    } finally {
      setTogglingId(null);
    }
  };

  // ─── Remove Store Category ─────────────────────────────────
  const handleDeleteCategory = async () => {
    if (!deleteConfirmCat) return;
    try {
      setDeleting(true);
      await deleteVendorMyCategory(deleteConfirmCat._id);
      toast.success(`Category "${deleteConfirmCat.name}" removed from your store!`);
      setDeleteConfirmCat(null);
      await fetchMyCategories(false);
    } catch (err) {
      console.error("Delete category error:", err);
      toast.error(
        err?.response?.data?.message || "Failed to remove category from store",
      );
    } finally {
      setDeleting(false);
    }
  };

  // ─── Filtered Store Categories ─────────────────────────────
  const filteredCategories = useMemo(() => {
    let result = [...categories];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q),
      );
    }

    if (statusFilter === "active") {
      result = result.filter((c) => c.isActive && !c.isAdminInactive);
    } else if (statusFilter === "inactive") {
      result = result.filter((c) => !c.isActive || c.isAdminInactive);
    }

    return result;
  }, [categories, search, statusFilter]);

  // ─── Filtered Global Categories for Modal ──────────────────
  const filteredGlobalCategories = useMemo(() => {
    let result = [...globalCategories];

    if (modalSearch.trim()) {
      const q = modalSearch.trim().toLowerCase();
      result = result.filter(
        (gc) =>
          gc.name?.toLowerCase().includes(q) ||
          gc.description?.toLowerCase().includes(q),
      );
    }

    if (modalTypeFilter !== "all") {
      result = result.filter((gc) => gc.type === modalTypeFilter);
    }

    return result;
  }, [globalCategories, modalSearch, modalTypeFilter]);

  // ─── Summary Counts ────────────────────────────────────────
  const stats = useMemo(() => {
    const total = categories.length;
    const active = categories.filter((c) => c.isActive && !c.isAdminInactive).length;
    const inactive = categories.filter((c) => !c.isActive || c.isAdminInactive).length;
    const totalDishes = categories.reduce((sum, c) => sum + (c.itemCount || 0), 0);
    return { total, active, inactive, totalDishes };
  }, [categories]);

  return (
    <div className="space-y-6 pb-14 max-w-7xl mx-auto">
      {/* ─── Page Header ─── */}
      <VendorPageHeader
        eyebrow="Catalog organization"
        icon={Layers}
        title="My Categories"
        subtitle="Assign global categories and reorder how customers discover your menu."
        actions={
          <>
          <button
            onClick={() => fetchMyCategories(false)}
            className={`${vendorSecondaryButton} px-3`}
            title="Refresh categories"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            onClick={openAddCategoryModal}
            className={vendorPrimaryButton}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Add Category
          </button>
          </>
        }
      />

      {/* ─── Metric KPI Cards ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Store Categories
            </span>
            <div className="p-1.5 rounded-lg bg-orange-50 text-orange-600">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900">{stats.total}</p>
          <span className="text-[10px] text-slate-400">Assigned to store</span>
        </div>

        <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
              Active in Menu
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-600">{stats.active}</p>
          <span className="text-[10px] text-slate-400">Available to customers</span>
        </div>

        <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Inactive
            </span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-500">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-500">{stats.inactive}</p>
          <span className="text-[10px] text-slate-400">Paused or suspended</span>
        </div>

        <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">
              Assigned Dishes
            </span>
            <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <Utensils className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-purple-600">{stats.totalDishes}</p>
          <span className="text-[10px] text-slate-400">Food items organized</span>
        </div>
      </div>

      {/* ─── Search & Status Filters ─── */}
      <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your store categories..."
            className="w-full pl-10 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600 self-start sm:self-center">
          {[
            { id: "all", label: "All" },
            { id: "active", label: "Active" },
            { id: "inactive", label: "Inactive" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1 rounded-lg capitalize transition ${
                statusFilter === tab.id
                  ? "bg-white text-orange-600 shadow-xs"
                  : "hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ─── Categories Cards Grid ─── */}
      {loading ? (
        <div className="flex items-center justify-center min-h-[350px] bg-white border border-slate-100 rounded-3xl">
          <div className="flex flex-col items-center gap-3">
            <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
            <p className="text-xs font-bold text-slate-500">Loading your store categories...</p>
          </div>
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center bg-white border border-slate-100 shadow-sm rounded-3xl">
          <div className="p-4 mb-3 rounded-full bg-orange-50 text-orange-500">
            <Layers className="w-8 h-8" />
          </div>
          <h3 className="text-base font-black text-slate-900">
            {categories.length === 0
              ? "No Categories in Your Store Yet"
              : "No Matching Categories Found"}
          </h3>
          <p className="mt-1 text-xs text-slate-400 max-w-sm">
            {categories.length === 0
              ? "Browse admin-created global categories and add them to your store so you can start listing dishes."
              : "No categories match your search criteria. Try a different search term or filter."}
          </p>
          <button
            onClick={openAddCategoryModal}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Add Categories Now
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCategories.map((cat, index) => {
            const typeInfo = TYPE_CONFIG[cat.type] || TYPE_CONFIG.Food;
            const TypeIcon = typeInfo.icon;
            const imgUrl = buildImageUrl(cat.image || cat.icon);
            const isDragging = draggedCatIndex === index;

            return (
              <div
                key={cat._id}
                draggable={true}
                onDragStart={(e) => handleCategoryDragStart(e, index)}
                onDragOver={handleCategoryDragOver}
                onDrop={(e) => handleCategoryDrop(e, index)}
                className={`p-5 bg-white border rounded-3xl transition flex flex-col justify-between space-y-4 group select-none ${
                  isDragging
                    ? "opacity-40 border-dashed border-orange-400 bg-orange-50/50 scale-[0.98]"
                    : "border-slate-100 shadow-sm hover:shadow-md hover:border-orange-200"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="cursor-grab active:cursor-grabbing p-1 text-slate-300 hover:text-slate-600 rounded"
                        title="Drag to reorder category"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>
                      <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={cat.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <span className="text-2xl">🍽️</span>
                        )}
                      </div>
                      <div>
                        <h4 className="font-black text-slate-900 text-sm">
                          {cat.name}
                        </h4>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border mt-0.5 ${typeInfo.badge}`}
                        >
                          <TypeIcon className="w-3 h-3" />
                          {cat.type || "Food"}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => setDeleteConfirmCat(cat)}
                      className="p-2 text-slate-300 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                      title="Remove from store"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-2 min-h-[32px]">
                    {cat.description || "No description provided."}
                  </p>

                  {/* Admin Inactive Notice */}
                  {cat.isAdminInactive && (
                    <div className="mt-2.5 flex items-center gap-2 p-2 bg-amber-50 border border-amber-200 rounded-xl text-[10px] text-amber-800 font-bold">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                      <span>Platform Suspended: Deactivated by admin</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-purple-700 bg-purple-50 px-2.5 py-1 rounded-xl font-bold">
                    <Utensils className="w-3.5 h-3.5 text-purple-500" />
                    <span>{cat.itemCount || 0} food items</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-400">
                      {cat.isActive ? "Active" : "Inactive"}
                    </span>
                    <button
                      onClick={() => handleToggleCategoryStatus(cat)}
                      disabled={togglingId === cat._id}
                      className={`w-10 h-5.5 rounded-full transition-colors p-0.5 flex items-center ${
                        cat.isActive && !cat.isAdminInactive
                          ? "bg-emerald-500 justify-end"
                          : "bg-slate-200 justify-start"
                      }`}
                    >
                      {togglingId === cat._id ? (
                        <LoaderCircle className="w-4 h-4 text-white animate-spin mx-auto" />
                      ) : (
                        <motion.div
                          layout
                          className="w-4 h-4 rounded-full bg-white shadow-xs"
                        />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Add Category Modal (Browse Global Categories) ─── */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-orange-50 text-orange-600">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Add Categories to Store
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Select one or multiple verified global categories to enable for your dishes
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Filters */}
              <div className="p-4 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="Search global food categories..."
                    className="w-full pl-10 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-orange-500 transition"
                  />
                  {modalSearch && (
                    <button
                      onClick={() => setModalSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center bg-white border border-slate-200 p-1 rounded-xl text-xs font-bold text-slate-600">
                  {["all", "Food", "Beverage", "Dessert", "Other"].map((t) => (
                    <button
                      key={t}
                      onClick={() => setModalTypeFilter(t)}
                      className={`px-3 py-1 rounded-lg capitalize transition ${
                        modalTypeFilter === t
                          ? "bg-orange-500 text-white shadow-xs"
                          : "hover:text-slate-900"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Categories Selection Grid */}
              <div className="p-6 overflow-y-auto flex-1 space-y-3">
                {/* Drag & Drop Selection Target */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsModalDropActive(true);
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setIsModalDropActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setIsModalDropActive(false);
                  }}
                  onDrop={handleModalDropZoneDrop}
                  className={`p-3 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-xs ${
                    isModalDropActive
                      ? "border-orange-500 bg-orange-50/80 ring-4 ring-orange-200/50 scale-[1.01]"
                      : selectedIds.size > 0
                      ? "border-orange-200 bg-orange-50/30"
                      : "border-dashed border-slate-300 bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-2 rounded-xl transition ${
                        isModalDropActive
                          ? "bg-orange-500 text-white animate-bounce"
                          : "bg-orange-100 text-orange-600"
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 text-xs">
                        {isModalDropActive
                          ? "Release to Add to Selection!"
                          : "Drag Categories Here to Select"}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Drag from below into this zone, or tap cards to select
                      </p>
                    </div>
                  </div>
                  {selectedIds.size > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-orange-500 text-white font-extrabold text-[11px] shadow-xs shrink-0">
                      {selectedIds.size} Selected
                    </span>
                  )}
                </div>

                {modalLoading ? (
                  <div className="flex items-center justify-center min-h-[250px]">
                    <div className="flex flex-col items-center gap-3">
                      <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
                      <p className="text-xs font-bold text-slate-500">
                        Loading available categories...
                      </p>
                    </div>
                  </div>
                ) : filteredGlobalCategories.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    No active categories found matching your search.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredGlobalCategories.map((gc) => {
                      const typeInfo = TYPE_CONFIG[gc.type] || TYPE_CONFIG.Food;
                      const TypeIcon = typeInfo.icon;
                      const isSelected = selectedIds.has(gc._id);
                      const isAlreadyAssigned = Boolean(gc.isAssigned);
                      const imgUrl = buildImageUrl(gc.image);

                      return (
                        <div
                          key={gc._id}
                          draggable={!isAlreadyAssigned}
                          onDragStart={(e) => handleModalDragStart(e, gc)}
                          onClick={() => handleToggleSelect(gc._id, isAlreadyAssigned)}
                          className={`relative p-3.5 rounded-2xl border transition text-xs flex flex-col justify-between gap-3 ${
                            isAlreadyAssigned
                              ? "bg-slate-50/80 border-slate-200 opacity-60 cursor-not-allowed"
                              : isSelected
                              ? "bg-orange-50/70 border-orange-500 shadow-xs cursor-pointer ring-1 ring-orange-500"
                              : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 cursor-grab active:cursor-grabbing"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={gc.name}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                <span className="text-lg">{gc.icon || "🍽️"}</span>
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <h5 className="font-black text-slate-900 text-xs truncate">
                                {gc.name}
                              </h5>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold border mt-0.5 ${typeInfo.badge}`}
                              >
                                <TypeIcon className="w-2.5 h-2.5" />
                                {gc.type || "Food"}
                              </span>
                            </div>

                            {/* Checkbox indicator */}
                            <div
                              className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition ${
                                isAlreadyAssigned
                                  ? "bg-slate-200 border-slate-300 text-slate-600"
                                  : isSelected
                                  ? "bg-orange-500 border-orange-500 text-white shadow-xs"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {(isSelected || isAlreadyAssigned) && (
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              )}
                            </div>
                          </div>

                          {gc.description && (
                            <p className="text-[11px] text-slate-400 line-clamp-1">
                              {gc.description}
                            </p>
                          )}

                          {isAlreadyAssigned && (
                            <div className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md self-start">
                              <CheckCircle2 className="w-3 h-3 text-slate-400" /> Already in Store
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/80 shrink-0 text-xs">
                <span className="font-bold text-slate-600">
                  <strong className="text-orange-600 font-black">
                    {selectedIds.size}
                  </strong>{" "}
                  categories selected
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleAddSelectedCategories}
                    disabled={selectedIds.size === 0 || addingCategories}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
                  >
                    {addingCategories ? (
                      <LoaderCircle className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    )}
                    Add to My Store
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Delete Confirmation Modal (Dependency Guard) ─── */}
      <AnimatePresence>
        {deleteConfirmCat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmCat(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4"
            >
              {deleteConfirmCat.itemCount > 0 ? (
                <>
                  <div className="flex items-center gap-3 text-amber-600">
                    <div className="p-2.5 rounded-2xl bg-amber-50">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-sm">
                        Cannot Remove Category
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Dishes are currently assigned
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    You have{" "}
                    <strong className="text-purple-600 font-black">
                      {deleteConfirmCat.itemCount} food item(s)
                    </strong>{" "}
                    listed under &quot;{deleteConfirmCat.name}&quot;. To maintain menu integrity, you
                    must delete or reassign those dishes to another category before removing this
                    one.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      onClick={() => setDeleteConfirmCat(null)}
                      className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                    >
                      Understood
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 text-red-600">
                    <div className="p-2.5 rounded-2xl bg-red-50">
                      <Trash2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-sm">
                        Remove Category from Store?
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Remove &quot;{deleteConfirmCat.name}&quot;
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600">
                    Are you sure you want to remove{" "}
                    <strong>&quot;{deleteConfirmCat.name}&quot;</strong> from your store? You can
                    always re-add it later from Global Categories.
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      onClick={() => setDeleteConfirmCat(null)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleDeleteCategory}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-500 hover:bg-red-600 rounded-xl transition disabled:opacity-50"
                    >
                      {deleting && (
                        <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                      )}
                      Remove Category
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
