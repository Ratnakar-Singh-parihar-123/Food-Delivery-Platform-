import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers,
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  Store,
  Utensils,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  Coffee,
  IceCream,
  Pizza,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import toast from "react-hot-toast";

import {
  getGlobalCategories,
  createGlobalCategory,
  updateGlobalCategory,
  patchGlobalCategoryStatus,
  deleteGlobalCategory,
} from "../../src/api/adminApi";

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
      staggerChildren: 0.05,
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

/* ─── Type configuration ──────────────────────────────── */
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

const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://"))
    return imagePath;
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const KPI_CARDS = [
  {
    key: "total",
    label: "Total Categories",
    icon: Layers,
    tone: "orange",
    suffix: "Platform catalog",
  },
  {
    key: "active",
    label: "Active Categories",
    icon: CheckCircle2,
    tone: "emerald",
    suffix: "Available to stores",
  },
  {
    key: "inactive",
    label: "Inactive",
    icon: AlertCircle,
    tone: "slate",
    suffix: "Hidden from new selection",
  },
  {
    key: "vendors",
    label: "Stores Using",
    icon: Store,
    tone: "blue",
    suffix: "Vendor assignments",
  },
  {
    key: "items",
    label: "Linked Dishes",
    icon: Utensils,
    tone: "purple",
    suffix: "Total food items",
  },
];

const TONE_STYLES = {
  orange: {
    accent: "text-orange-600",
    iconBg: "bg-orange-50 text-orange-600",
    value: "text-slate-900",
  },
  emerald: {
    accent: "text-emerald-600",
    iconBg: "bg-emerald-50 text-emerald-600",
    value: "text-emerald-600",
  },
  slate: {
    accent: "text-slate-500",
    iconBg: "bg-slate-100 text-slate-500",
    value: "text-slate-500",
  },
  blue: {
    accent: "text-blue-600",
    iconBg: "bg-blue-50 text-blue-600",
    value: "text-blue-600",
  },
  purple: {
    accent: "text-purple-600",
    iconBg: "bg-purple-50 text-purple-600",
    value: "text-purple-600",
  },
};

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    totalCategories: 0,
    activeCategories: 0,
    inactiveCategories: 0,
    totalItemsAssigned: 0,
    totalVendorsUsing: 0,
  });

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 12;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [detailCategory, setDetailCategory] = useState(null);
  const [deleteConfirmCat, setDeleteConfirmCat] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    type: "Food",
    displayOrder: 0,
    status: "Active",
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [formError, setFormError] = useState("");
  const fileInputRef = useRef(null);

  const fetchCategories = useCallback(
    async (showLoader = false) => {
      try {
        if (showLoader) setLoading(true);
        else setRefreshing(true);

        const res = await getGlobalCategories({
          page,
          limit,
          search: search.trim() || undefined,
          type: typeFilter !== "all" ? typeFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
        });

        const list = res?.data || [];
        setCategories(Array.isArray(list) ? list : []);
        setTotalPages(res?.pagination?.totalPages || 1);
        setTotalCount(res?.pagination?.total || list.length);

        if (res?.stats) {
          setStats(res.stats);
        }
      } catch (err) {
        console.error("Failed to fetch global categories:", err);
        toast.error("Failed to load global categories");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, search, typeFilter, statusFilter],
  );

  useEffect(() => {
    let ignore = false;
    void Promise.resolve().then(() => {
      if (!ignore) fetchCategories(true);
    });
    return () => {
      ignore = true;
    };
  }, [fetchCategories]);

  const openCreateModal = () => {
    setEditingCategory(null);
    setFormData({
      name: "",
      description: "",
      type: "Food",
      displayOrder: 0,
      status: "Active",
    });
    setImageFile(null);
    setImagePreview(null);
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (cat) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name || "",
      description: cat.description || "",
      type: cat.type || "Food",
      displayOrder: cat.displayOrder || 0,
      status: cat.status || (cat.isActive ? "Active" : "Inactive"),
    });
    setImageFile(null);
    setImagePreview(cat.image ? buildImageUrl(cat.image) : null);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError("Category image must be smaller than 5MB");
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!formData.name.trim()) {
      setFormError("Category name is required");
      return;
    }

    try {
      setSubmitting(true);
      const data = new FormData();
      data.append("name", formData.name.trim());
      data.append("description", formData.description.trim());
      data.append("type", formData.type);
      data.append("displayOrder", String(formData.displayOrder || 0));
      data.append("status", formData.status);
      data.append("isActive", String(formData.status === "Active"));

      if (imageFile) {
        data.append("image", imageFile);
      }

      if (editingCategory) {
        await updateGlobalCategory(editingCategory._id, data);
        toast.success(
          `Category "${formData.name.trim()}" updated successfully!`,
        );
      } else {
        await createGlobalCategory(data);
        toast.success(
          `Category "${formData.name.trim()}" created successfully!`,
        );
      }

      setIsModalOpen(false);
      await fetchCategories(false);
    } catch (err) {
      console.error("Save category error:", err);
      setFormError(
        err?.response?.data?.message ||
          "Failed to save category. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (cat) => {
    const nextStatus = cat.status === "Active" ? "Inactive" : "Active";
    try {
      setStatusUpdatingId(cat._id);
      await patchGlobalCategoryStatus(cat._id, nextStatus);
      toast.success(
        `"${cat.name}" is now ${nextStatus === "Active" ? "Active" : "Inactive"}`,
      );
      setCategories((prev) =>
        prev.map((c) =>
          c._id === cat._id
            ? { ...c, status: nextStatus, isActive: nextStatus === "Active" }
            : c,
        ),
      );
      setStats((prev) => ({
        ...prev,
        activeCategories:
          nextStatus === "Active"
            ? prev.activeCategories + 1
            : Math.max(prev.activeCategories - 1, 0),
        inactiveCategories:
          nextStatus === "Inactive"
            ? prev.inactiveCategories + 1
            : Math.max(prev.inactiveCategories - 1, 0),
      }));
    } catch (err) {
      console.error("Status toggle error:", err);
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteConfirmCat) return;
    try {
      setSubmitting(true);
      await deleteGlobalCategory(deleteConfirmCat._id);
      toast.success(
        `Category "${deleteConfirmCat.name}" deleted successfully!`,
      );
      setDeleteConfirmCat(null);
      await fetchCategories(false);
    } catch (err) {
      console.error("Delete category error:", err);
      toast.error(
        err?.response?.data?.message ||
          "Could not delete category. It may be linked to active items.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* ═══════════════════════════════════════════════════════
     RENDER
  ═══════════════════════════════════════════════════════ */
  return (
    <div className="mx-auto space-y-6 max-w-7xl pb-14">
      {/* ─── Page Header ─── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col justify-between gap-4 p-6 bg-white border shadow-sm rounded-3xl border-slate-100 sm:flex-row sm:items-center"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <motion.div
              whileHover={{ scale: 1.06, rotate: -3 }}
              whileTap={{ scale: 0.94 }}
              transition={springSnappy}
              className="rounded-2xl border border-orange-100 bg-orange-50 p-2.5 text-orange-600 shadow-xs"
            >
              <Layers className="w-6 h-6" />
            </motion.div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                Global Categories
              </h1>
              <p className="text-xs text-slate-400">
                Manage platform-wide food categories, usage metrics, and partner
                store catalogs
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center">
          <motion.button
            type="button"
            onClick={() => fetchCategories(false)}
            whileHover={{ y: -1, scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            transition={springSnappy}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            title="Refresh list"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </motion.button>

          <motion.button
            type="button"
            onClick={openCreateModal}
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={springSnappy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-shadow hover:shadow-lg hover:shadow-orange-500/30"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" /> Create Category
          </motion.button>
        </div>
      </motion.div>

      {/* ─── KPI Cards ─── */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        {KPI_CARDS.map((kpi, idx) => {
          const Icon = kpi.icon;
          const tone = TONE_STYLES[kpi.tone];
          let value = 0;
          if (kpi.key === "total") value = stats.totalCategories || totalCount;
          if (kpi.key === "active") value = stats.activeCategories;
          if (kpi.key === "inactive") value = stats.inactiveCategories;
          if (kpi.key === "vendors") value = stats.totalVendorsUsing;
          if (kpi.key === "items") value = stats.totalItemsAssigned;

          return (
            <motion.div
              key={kpi.key}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: idx * 0.045,
                type: "spring",
                stiffness: 300,
                damping: 24,
              }}
              whileHover={{ y: -2 }}
              className={`rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${
                kpi.key === "items" ? "col-span-2 lg:col-span-1" : ""
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wider ${tone.accent}`}
                >
                  {kpi.label}
                </span>
                <div className={`rounded-lg p-1.5 ${tone.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className={`text-2xl font-black ${tone.value}`}>{value}</p>
              <span className="text-[10px] text-slate-400">{kpi.suffix}</span>
            </motion.div>
          );
        })}
      </div>

      {/* ─── Filters Bar ─── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.2 }}
        className="flex flex-col items-stretch justify-between gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:flex-row md:items-center"
      >
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search categories by name or description..."
            className="w-full py-2 pl-10 pr-8 text-xs transition border outline-none rounded-xl border-slate-200 bg-slate-50 focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
          />
          <AnimatePresence>
            {search && (
              <motion.button
                type="button"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={springSnappy}
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.85 }}
                onClick={() => setSearch("")}
                className="absolute -translate-y-1/2 right-3 top-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 text-xs font-bold rounded-xl bg-slate-100 text-slate-600">
            {["all", "Food", "Beverage", "Dessert", "Other"].map((t) => {
              const isActive = typeFilter === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTypeFilter(t);
                    setPage(1);
                  }}
                  className="relative px-3 py-1 capitalize transition-colors rounded-lg"
                >
                  {isActive && (
                    <motion.span
                      layoutId="type-filter-pill"
                      transition={springSnappy}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span
                    className={`relative ${
                      isActive ? "text-orange-600" : "hover:text-slate-900"
                    }`}
                  >
                    {t}
                  </span>
                </button>
              );
            })}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 outline-none transition focus:border-orange-500"
          >
            <option value="all">All Status</option>
            <option value="Active">Active Only</option>
            <option value="Inactive">Inactive Only</option>
          </select>
        </div>
      </motion.div>

      {/* ─── Categories Table ─── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.25 }}
        className="overflow-hidden bg-white border shadow-sm rounded-3xl border-slate-100"
      >
        {loading ? (
          <div className="flex min-h-[350px] items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
              <p className="text-xs font-bold text-slate-500">
                Loading global categories...
              </p>
            </div>
          </div>
        ) : categories.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="p-4 mb-3 text-orange-500 rounded-full bg-orange-50">
              <Layers className="w-8 h-8" />
            </div>
            <h3 className="text-sm font-black text-slate-800">
              No Categories Found
            </h3>
            <p className="max-w-sm mt-1 text-xs text-slate-400">
              {search || typeFilter !== "all" || statusFilter !== "all"
                ? "No categories match the selected filter criteria. Try clearing search filters."
                : "No global food categories have been created yet. Click 'Create Category' to add one."}
            </p>
            <motion.button
              type="button"
              whileHover={{ y: -1, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={springSnappy}
              onClick={openCreateModal}
              className="px-4 py-2 mt-4 text-xs font-bold text-white transition-colors bg-orange-500 rounded-xl hover:bg-orange-600"
            >
              + Add Category
            </motion.button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-slate-600">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Description</th>
                  <th className="px-4 py-3.5 text-center">Order</th>
                  <th className="px-4 py-3.5 text-center">Stores</th>
                  <th className="px-4 py-3.5 text-center">Items</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat, idx) => {
                  const typeInfo = TYPE_CONFIG[cat.type] || TYPE_CONFIG.Food;
                  const TypeIcon = typeInfo.icon;
                  const imgUrl = buildImageUrl(cat.image);

                  return (
                    <motion.tr
                      key={cat._id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: Math.min(idx * 0.02, 0.25),
                        duration: 0.32,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      onClick={() => setDetailCategory(cat)}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-[#fdf6f0]/60 active:bg-[#fdf6f0]"
                    >
                      {/* Category */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center justify-center w-10 h-10 overflow-hidden transition-transform border border-orange-100 shadow-xs shrink-0 rounded-xl bg-orange-50 group-hover:scale-105">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={cat.name}
                                className="object-cover w-full h-full"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <span className="text-lg">
                                {cat.icon || "🍽️"}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-900 transition-colors group-hover:text-[#d44d2b]">
                              {cat.name}
                            </p>
                            <p className="font-mono text-[10px] text-slate-400">
                              /
                              {cat.slug ||
                                cat.name?.toLowerCase().replace(/\s+/g, "-")}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Type */}
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${typeInfo.badge}`}
                        >
                          <TypeIcon className="w-3 h-3" />
                          {cat.type || "Food"}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="max-w-xs truncate px-4 py-3.5 text-[11px] text-slate-500">
                        {cat.description || "—"}
                      </td>

                      {/* Display order */}
                      <td className="px-4 py-3.5 text-center">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          #{cat.displayOrder ?? 0}
                        </span>
                      </td>

                      {/* Stores */}
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                          <Store className="w-3 h-3 text-blue-500" />
                          {cat.vendorCount ?? 0}
                        </span>
                      </td>

                      {/* Items */}
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700">
                          <Utensils className="w-3 h-3 text-purple-500" />
                          {cat.itemCount ?? 0}
                        </span>
                      </td>

                      {/* Status toggle */}
                      <td className="px-4 py-3.5 text-center">
                        <motion.button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleStatus(cat);
                          }}
                          disabled={statusUpdatingId === cat._id}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.94 }}
                          transition={springSnappy}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition-colors ${
                            cat.status === "Active"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          {statusUpdatingId === cat._id ? (
                            <LoaderCircle className="w-3 h-3 animate-spin" />
                          ) : (
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                cat.status === "Active"
                                  ? "bg-emerald-500"
                                  : "bg-slate-400"
                              }`}
                            />
                          )}
                          {cat.status || "Active"}
                        </motion.button>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailCategory(cat);
                            }}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800"
                            title="View details"
                          >
                            <Eye className="w-4 h-4" />
                          </motion.button>

                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(cat);
                            }}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                            title="Edit category"
                          >
                            <Edit2 className="w-4 h-4" />
                          </motion.button>

                          <motion.button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmCat(cat);
                            }}
                            whileHover={{ scale: 1.12, y: -1 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springSnappy}
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            title="Delete category"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 text-xs border-t border-slate-100 bg-slate-50/60">
            <span className="text-slate-400">
              Showing page <strong className="text-slate-700">{page}</strong> of{" "}
              <strong className="text-slate-700">{totalPages}</strong> (
              {totalCount} total)
            </span>

            <div className="flex items-center gap-1.5">
              <motion.button
                type="button"
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                transition={springSnappy}
                className="rounded-lg border border-slate-200 bg-white p-1.5 transition-colors hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page >= totalPages}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                transition={springSnappy}
                className="rounded-lg border border-slate-200 bg-white p-1.5 transition-colors hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
        )}
      </motion.div>

      {/* ═══════════════════════════════════════════════════
          CREATE / EDIT MODAL
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 12 }}
              transition={springSmooth}
              className="relative w-full max-w-lg overflow-hidden bg-white border shadow-2xl rounded-3xl border-slate-100"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="p-2 text-orange-600 rounded-xl bg-orange-50">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">
                    {editingCategory
                      ? "Edit Global Category"
                      : "New Global Category"}
                  </h3>
                </div>
                <motion.button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  whileHover={{ scale: 1.1, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                  transition={springSnappy}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
                <AnimatePresence>
                  {formError && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, y: -4, height: 0 }}
                      className="flex items-center gap-2 p-3 overflow-hidden text-xs text-red-600 border border-red-200 rounded-2xl bg-red-50"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Name */}
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="e.g. North Indian, Biryani, Juices..."
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none transition focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                  />
                  <AnimatePresence>
                    {formData.name && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-1 overflow-hidden font-mono text-[10px] text-slate-400"
                      >
                        Slug: /
                        {formData.name
                          .toLowerCase()
                          .trim()
                          .replace(/[^a-z0-9]+/g, "-")}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>

                {/* Type + Order */}
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Type *
                    </label>
                    <select
                      value={formData.type}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          type: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs transition border outline-none rounded-xl border-slate-200 bg-slate-50 text-slate-700 focus:border-orange-500"
                    >
                      <option value="Food">Food</option>
                      <option value="Beverage">Beverage</option>
                      <option value="Dessert">Dessert</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Display Order
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.displayOrder}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          displayOrder: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none transition focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Short description for customer discovery & filtering..."
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none transition focus:border-orange-500 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>

                {/* Image */}
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Category Banner / Icon Image
                  </label>
                  <div className="flex items-center gap-3">
                    <AnimatePresence mode="wait" initial={false}>
                      {imagePreview ? (
                        <motion.div
                          key="preview"
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.8, opacity: 0 }}
                          transition={springSnappy}
                          className="relative w-16 h-16 overflow-hidden border group shrink-0 rounded-xl border-slate-200"
                        >
                          <img
                            src={imagePreview}
                            alt="Category preview"
                            className="object-cover w-full h-full"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setImageFile(null);
                              setImagePreview(null);
                            }}
                            className="absolute inset-0 flex items-center justify-center text-white transition opacity-0 bg-slate-900/60 group-hover:opacity-100"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="upload"
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.8, opacity: 0 }}
                          transition={springSnappy}
                          onClick={() => fileInputRef.current?.click()}
                          whileHover={{ scale: 1.05, borderColor: "#e85d3a" }}
                          whileTap={{ scale: 0.95 }}
                          className="flex flex-col items-center justify-center w-16 h-16 transition-colors border-2 border-dashed cursor-pointer shrink-0 rounded-xl border-slate-200 bg-slate-50 text-slate-400 hover:bg-slate-100"
                        >
                          <UploadCloud className="w-5 h-5" />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex-1 space-y-1">
                      <motion.button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        whileHover={{ y: -1, scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        transition={springSnappy}
                        className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                      >
                        {imagePreview ? "Change Image" : "Upload Image"}
                      </motion.button>
                      <p className="text-[10px] text-slate-400">
                        PNG, JPG or WebP up to 5MB. Recommended: 400x400 square.
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="hidden"
                      />
                    </div>
                  </div>
                </div>

                {/* Status toggle */}
                <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-3.5">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      Category Availability
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Active categories can be added to vendor store menus
                    </p>
                  </div>
                  <motion.button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        status:
                          prev.status === "Active" ? "Inactive" : "Active",
                      }))
                    }
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    transition={springSnappy}
                    className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      formData.status === "Active"
                        ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                        : "border-slate-300 bg-slate-200 text-slate-600"
                    }`}
                  >
                    {formData.status}
                  </motion.button>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
                  <motion.button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    transition={springSnappy}
                    className="px-4 py-2 text-xs font-bold transition-colors rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileHover={submitting ? {} : { y: -1, scale: 1.02 }}
                    whileTap={submitting ? {} : { scale: 0.97 }}
                    transition={springSnappy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition-shadow hover:shadow-lg hover:shadow-orange-500/30 disabled:opacity-50"
                  >
                    {submitting && (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {editingCategory ? "Save Changes" : "Create Category"}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════════
          CATEGORY DETAILS MODAL (staggered reveal)
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {detailCategory && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDetailCategory(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 12 }}
              transition={springSmooth}
              className="relative w-full max-w-md overflow-hidden bg-white border shadow-2xl rounded-3xl border-slate-100"
            >
              <motion.div
                variants={modalContainer}
                initial="hidden"
                animate="visible"
                className="flex flex-col"
              >
                {/* Hero */}
                <motion.div
                  variants={modalItem}
                  className="relative overflow-hidden h-36 bg-gradient-to-r from-orange-400 to-amber-400"
                >
                  {detailCategory.image ? (
                    <img
                      src={buildImageUrl(detailCategory.image)}
                      alt={detailCategory.name}
                      className="object-cover w-full h-full"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-full h-full text-5xl">
                      {detailCategory.icon || "🍽️"}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                  <motion.button
                    type="button"
                    onClick={() => setDetailCategory(null)}
                    whileHover={{ scale: 1.1, rotate: 90 }}
                    whileTap={{ scale: 0.9 }}
                    transition={springSnappy}
                    className="absolute right-3 top-3 rounded-full bg-black/40 p-1.5 text-white transition-colors hover:bg-black/60"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </motion.div>

                <div className="p-6 space-y-4">
                  <motion.div variants={modalItem}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-black text-slate-900">
                        {detailCategory.name}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          TYPE_CONFIG[detailCategory.type]?.badge ||
                          TYPE_CONFIG.Food.badge
                        }`}
                      >
                        {detailCategory.type || "Food"}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400">
                      ID: {detailCategory._id}
                    </p>
                    <p className="mt-2 text-xs text-slate-600">
                      {detailCategory.description || "No description provided."}
                    </p>
                  </motion.div>

                  <motion.div
                    variants={modalItem}
                    className="grid grid-cols-2 gap-3 text-xs"
                  >
                    <motion.div
                      whileHover={{ y: -2, scale: 1.02 }}
                      className="p-3 transition-shadow rounded-xl bg-slate-50 hover:shadow-sm"
                    >
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Vendor Stores
                      </span>
                      <p className="text-base font-black text-blue-600">
                        {detailCategory.vendorCount ?? 0}
                      </p>
                    </motion.div>
                    <motion.div
                      whileHover={{ y: -2, scale: 1.02 }}
                      className="p-3 transition-shadow rounded-xl bg-slate-50 hover:shadow-sm"
                    >
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Linked Food Items
                      </span>
                      <p className="text-base font-black text-purple-600">
                        {detailCategory.itemCount ?? 0}
                      </p>
                    </motion.div>
                  </motion.div>

                  <motion.div
                    variants={modalItem}
                    className="flex justify-end pt-2"
                  >
                    <motion.button
                      type="button"
                      onClick={() => {
                        const cat = detailCategory;
                        setDetailCategory(null);
                        openEditModal(cat);
                      }}
                      whileHover={{ y: -1, scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      transition={springSnappy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-orange-600"
                    >
                      Edit Category
                      <ArrowRight className="h-3.5 w-3.5" />
                    </motion.button>
                  </motion.div>
                </div>
              </motion.div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════════
          DELETE CONFIRMATION MODAL
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {deleteConfirmCat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDeleteConfirmCat(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 12 }}
              transition={springSmooth}
              className="relative w-full max-w-md p-6 space-y-4 overflow-hidden bg-white border shadow-2xl rounded-3xl border-slate-100"
            >
              <motion.div
                variants={modalContainer}
                initial="hidden"
                animate="visible"
                className="space-y-4"
              >
                {deleteConfirmCat.vendorCount > 0 ||
                deleteConfirmCat.itemCount > 0 ? (
                  <>
                    <motion.div
                      variants={modalItem}
                      className="flex items-center gap-3 text-amber-600"
                    >
                      <div className="rounded-2xl bg-amber-50 p-2.5">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          Category Cannot Be Deleted
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Active dependencies found
                        </p>
                      </div>
                    </motion.div>

                    <motion.p
                      variants={modalItem}
                      className="text-xs leading-relaxed text-slate-600"
                    >
                      <strong>&quot;{deleteConfirmCat.name}&quot;</strong> is
                      currently used by{" "}
                      <strong className="text-blue-600">
                        {deleteConfirmCat.vendorCount} store(s)
                      </strong>{" "}
                      and linked to{" "}
                      <strong className="text-purple-600">
                        {deleteConfirmCat.itemCount} menu item(s)
                      </strong>
                      . Deleting it would break live vendor menus.
                    </motion.p>

                    <motion.div
                      variants={modalItem}
                      className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-800"
                    >
                      💡 <strong>Recommended action:</strong> Deactivate this
                      category instead. Existing items will remain intact, but
                      new assignments will be blocked.
                    </motion.div>

                    <motion.div
                      variants={modalItem}
                      className="flex items-center justify-end gap-2 pt-2"
                    >
                      <motion.button
                        type="button"
                        onClick={() => setDeleteConfirmCat(null)}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        transition={springSnappy}
                        className="px-4 py-2 text-xs font-bold transition-colors rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                      >
                        Close
                      </motion.button>
                      <motion.button
                        type="button"
                        onClick={() => {
                          const cat = deleteConfirmCat;
                          setDeleteConfirmCat(null);
                          handleToggleStatus(cat);
                        }}
                        whileHover={{ y: -1, scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        transition={springSnappy}
                        className="px-4 py-2 text-xs font-bold transition-colors rounded-xl bg-amber-100 text-amber-700 hover:bg-amber-200"
                      >
                        Deactivate Category
                      </motion.button>
                    </motion.div>
                  </>
                ) : (
                  <>
                    <motion.div
                      variants={modalItem}
                      className="flex items-center gap-3 text-red-600"
                    >
                      <div className="rounded-2xl bg-red-50 p-2.5">
                        <Trash2 className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          Delete Global Category?
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          This action cannot be undone
                        </p>
                      </div>
                    </motion.div>

                    <motion.p
                      variants={modalItem}
                      className="text-xs text-slate-600"
                    >
                      Are you sure you want to permanently delete{" "}
                      <strong>&quot;{deleteConfirmCat.name}&quot;</strong>? This
                      category is not assigned to any vendor stores.
                    </motion.p>

                    <motion.div
                      variants={modalItem}
                      className="flex items-center justify-end gap-2 pt-2"
                    >
                      <motion.button
                        type="button"
                        onClick={() => setDeleteConfirmCat(null)}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        transition={springSnappy}
                        className="px-4 py-2 text-xs font-bold transition-colors rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                      >
                        Cancel
                      </motion.button>
                      <motion.button
                        type="button"
                        onClick={handleDeleteCategory}
                        disabled={submitting}
                        whileHover={submitting ? {} : { y: -1, scale: 1.02 }}
                        whileTap={submitting ? {} : { scale: 0.97 }}
                        transition={springSnappy}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                      >
                        {submitting && (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Confirm Delete
                      </motion.button>
                    </motion.div>
                  </>
                )}
              </motion.div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
