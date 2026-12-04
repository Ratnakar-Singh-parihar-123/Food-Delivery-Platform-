import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Select from "react-select";
import {
  X,
  Edit,
  Trash2,
  Plus,
  AlertCircle,
  Package,
  Store,
  ShoppingBag,
  Layers,
  Sparkles,
} from "lucide-react";
import {
  getExploreCategories,
  createExploreCategory,
  updateExploreCategory,
  deleteExploreCategory,
  getSuggestions,
  getAllVendors,
  getAllMenuItems,
} from "../../src/api/adminApi";
import { AdminConfirmDialog } from "../components/ui/AdminUI";

/* ─── Springs ─────────────────────────────────────────── */
const springSmooth = { type: "spring", stiffness: 320, damping: 32, mass: 0.9 };
const springSoft = { type: "spring", stiffness: 260, damping: 26 };
const springSnappy = { type: "spring", stiffness: 480, damping: 34, mass: 0.7 };

/* ─── Emojis ────────────────────────────────────────────── */
const EMOJIS = [
  "🔥",
  "✨",
  "⭐",
  "💎",
  "🎯",
  "🏆",
  "💯",
  "🚀",
  "🍕",
  "🍔",
  "🌮",
  "🥗",
  "🍣",
  "🍜",
  "🍰",
  "🧁",
  "🍦",
  "🍩",
  "☕",
  "🍵",
  "🍷",
  "🍸",
  "🍹",
  "🍺",
  "🌶️",
  "🧄",
  "🧀",
  "🥩",
  "🍗",
  "🍤",
  "🍚",
  "🍱",
  "🥘",
  "🍲",
  "🥣",
  "🧇",
  "🥞",
  "🧈",
  "🥐",
  "🥖",
  "🌭",
  "🥪",
  "🥙",
  "🧆",
  "🥮",
  "🍡",
  "🍢",
  "🍥",
];

/* ─── Helper: image URL ────────────────────────────────── */
const getImageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = import.meta.env.VITE_API_BASE || "http://localhost:9000";
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
};

/* ─── Stagger variants ────────────────────────────────── */
const rowContainer = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.04 } },
};
const rowItem = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 300, damping: 26 },
  },
};

/* ═══════════════════════════════════════════════════════
   DETAIL MODAL
   ═══════════════════════════════════════════════════════ */
function CategoryDetailModal({ category, onClose }) {
  if (!category) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        transition={springSmooth}
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute z-10 p-2 transition-colors rounded-full text-slate-400 bg-slate-100 top-5 right-5 hover:bg-slate-200 hover:text-slate-700"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <span className="flex items-center justify-center w-16 h-16 text-4xl border shadow-sm bg-slate-50 rounded-2xl border-slate-100">
              {category.icon}
            </span>
            <div>
              <h2 className="text-2xl font-black text-slate-900">
                {category.title}
              </h2>
              <p className="text-sm text-slate-500">
                {category.description || "No description provided"}
              </p>
              <div className="flex items-center gap-3 mt-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    category.isActive
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-red-50 text-red-700 ring-1 ring-red-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      category.isActive ? "bg-emerald-500" : "bg-red-500"
                    }`}
                  />
                  {category.isActive ? "Active" : "Inactive"}
                </span>
                <span className="text-xs font-medium text-slate-400">
                  Order #{category.displayOrder || 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Vendors */}
        <div className="mt-6">
          <h3 className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
            <Store className="w-3.5 h-3.5" />
            Vendors ({category.vendors?.length || 0})
          </h3>
          <div className="grid grid-cols-1 gap-3 mt-3 sm:grid-cols-2">
            {category.vendors?.map((vendor) => (
              <div
                key={vendor._id}
                className="flex items-center gap-3 p-3 border rounded-xl border-slate-100 bg-slate-50/50"
              >
                {vendor.profileImage ? (
                  <img
                    src={getImageUrl(vendor.profileImage)}
                    alt={vendor.businessName}
                    className="object-cover w-10 h-10 border rounded-full border-slate-200"
                  />
                ) : (
                  <div className="flex items-center justify-center w-10 h-10 text-sm font-bold text-orange-500 bg-orange-100 rounded-full">
                    {vendor.businessName?.charAt(0) || "V"}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate text-slate-900">
                    {vendor.businessName}
                  </p>
                  <p className="text-xs truncate text-slate-500">
                    {vendor.address?.city}, {vendor.address?.state}
                  </p>
                </div>
              </div>
            ))}
            {(!category.vendors || category.vendors.length === 0) && (
              <p className="col-span-2 text-sm text-slate-400">
                No vendors assigned
              </p>
            )}
          </div>
        </div>

        {/* Items */}
        <div className="mt-6">
          <h3 className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-400">
            <Package className="w-3.5 h-3.5" />
            Menu Items ({category.items?.length || 0})
          </h3>
          <div className="grid grid-cols-1 gap-3 mt-3 sm:grid-cols-2">
            {category.items?.map((item) => (
              <div
                key={item._id}
                className="flex items-center gap-3 p-3 border rounded-xl border-slate-100 bg-slate-50/50"
              >
                {item.image ? (
                  <img
                    src={getImageUrl(item.image)}
                    alt={item.name}
                    className="object-cover w-12 h-12 border rounded-lg border-slate-200"
                  />
                ) : (
                  <div className="flex items-center justify-center w-12 h-12 text-sm font-bold text-purple-500 bg-purple-100 rounded-lg">
                    {item.name?.charAt(0) || "I"}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-xs truncate text-slate-500">
                    ₹{item.price} ·{" "}
                    {item.vendorId?.businessName || "Unknown vendor"}
                  </p>
                </div>
              </div>
            ))}
            {(!category.items || category.items.length === 0) && (
              <p className="col-span-2 text-sm text-slate-400">
                No items assigned
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════ */
export default function AdminExplore() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);
  const [form, setForm] = useState({
    title: "",
    icon: "",
    description: "",
    vendors: [],
    items: [],
    displayOrder: 0,
    isActive: true,
  });

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [deleteCategory, setDeleteCategory] = useState(null);

  /* ─── Close emoji picker ────────────────────────────── */
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(e.target)
      ) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /* ─── Fetch Data ────────────────────────────────────── */
  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [cats, vend, items] = await Promise.all([
        getExploreCategories(),
        getAllVendors(),
        getAllMenuItems(),
      ]);

      setCategories(cats?.data || cats || []);

      const vendorsData = vend?.data?.vendors || vend?.data || vend || [];
      setVendors(vendorsData);

      const menuItemsData = items?.data?.items || items?.data || items || [];
      setMenuItems(menuItemsData);
    } catch (error) {
      console.error("Error fetching data:", error);
      alert("Failed to load data. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  /* ─── Form Handlers ────────────────────────────────── */
  const resetForm = () => {
    setForm({
      title: "",
      icon: "",
      description: "",
      vendors: [],
      items: [],
      displayOrder: 0,
      isActive: true,
    });
    setEditingId(null);
    setShowEmojiPicker(false);
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (category) => {
    setForm({
      title: category.title,
      icon: category.icon,
      description: category.description || "",
      vendors: category.vendors.map((v) => v._id || v),
      items: category.items.map((i) => i._id || i),
      displayOrder: category.displayOrder || 0,
      isActive: category.isActive,
    });
    setEditingId(category._id);
    setModalOpen(true);
    setShowEmojiPicker(false);
  };

  const handleAutoSuggest = async () => {
    try {
      const res = await getSuggestions();
      if (res.success) {
        const suggestedVendors = res.data.vendors.map((v) => v._id);
        const suggestedItems = res.data.items.map((i) => i._id);
        setForm((prev) => ({
          ...prev,
          vendors: suggestedVendors,
          items: suggestedItems,
        }));
      }
    } catch (error) {
      alert("Failed to get suggestions");
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSelectChange = (field, selectedOptions) => {
    const values = selectedOptions
      ? selectedOptions.map((opt) => opt.value)
      : [];
    setForm((prev) => ({ ...prev, [field]: values }));
  };

  const selectEmoji = (emoji) => {
    setForm((prev) => ({ ...prev, icon: emoji }));
    setShowEmojiPicker(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.icon) {
      alert("Title and icon are required.");
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        title: form.title.trim(),
        icon: form.icon,
        description: form.description.trim(),
        vendors: form.vendors,
        items: form.items,
        displayOrder: Number(form.displayOrder),
        isActive: form.isActive,
      };
      if (editingId) {
        await updateExploreCategory(editingId, payload);
      } else {
        await createExploreCategory(payload);
      }
      await fetchAllData();
      setModalOpen(false);
      resetForm();
    } catch (error) {
      console.error(error);
      alert("Failed to save category");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id, e) => {
    e.stopPropagation();
    setDeleteCategory(id);
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCategory) return;
    const id = deleteCategory;
    setDeleteCategory(null);
    try {
      await deleteExploreCategory(id);
      await fetchAllData();
    } catch (error) {
      alert("Delete failed");
    }
  };

  const handleRowClick = (category) => {
    setSelectedCategory(category);
    setDetailModalOpen(true);
  };

  /* ─── Select Options ────────────────────────────────── */
  const vendorOptions = vendors.map((v) => ({
    value: v._id,
    label: v.businessName || v.name || "Unnamed Vendor",
    image: v.profileImage ? getImageUrl(v.profileImage) : null,
  }));

  const itemOptions = menuItems.map((i) => ({
    value: i._id,
    label: i.name || "Unnamed Item",
    vendorName: i.vendorId?.businessName || "",
    image: i.image ? getImageUrl(i.image) : null,
  }));

  const formatVendorOption = (option) => (
    <div className="flex items-center gap-2">
      {option.image ? (
        <img
          src={option.image}
          alt={option.label}
          className="object-cover w-5 h-5 border rounded-full border-slate-200"
        />
      ) : (
        <div className="flex items-center justify-center w-5 h-5 rounded-full bg-orange-100 text-[10px] font-bold text-orange-500">
          {option.label.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="text-sm">{option.label}</span>
    </div>
  );

  const formatItemOption = (option) => (
    <div className="flex items-center gap-2">
      {option.image ? (
        <img
          src={option.image}
          alt={option.label}
          className="object-cover w-6 h-6 border rounded border-slate-200"
        />
      ) : (
        <div className="flex items-center justify-center w-6 h-6 rounded bg-purple-100 text-[10px] font-bold text-purple-500">
          {option.label.charAt(0).toUpperCase()}
        </div>
      )}
      <div>
        <span className="text-sm font-medium">{option.label}</span>
        {option.vendorName && (
          <span className="ml-1 text-xs text-slate-400">
            ({option.vendorName})
          </span>
        )}
      </div>
    </div>
  );

  /* ─── Loading ────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={springSmooth}
          className="relative flex items-center justify-center w-16 h-16 bg-white shadow-sm rounded-2xl ring-1 ring-slate-200"
        >
          <div className="absolute inset-0 border-4 border-orange-100 rounded-2xl animate-spin border-t-orange-500" />
          <ShoppingBag className="relative w-6 h-6 text-orange-500" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-6">
      {/* ═══════════════════════════════════════════════════
          PAGE HEADER
      ═══════════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col justify-between gap-4 p-6 bg-white border shadow-sm rounded-3xl border-slate-200/60 sm:flex-row sm:items-center"
      >
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-orange-500" />
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Explore Categories
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-[10px] font-bold text-orange-600 ring-1 ring-orange-200">
              {categories.length} Total
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Manage categories shown in the "Explore Near You" section on the
            app.
          </p>
        </div>
        <motion.button
          onClick={openCreateModal}
          whileHover={{ y: -2, scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          transition={springSnappy}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white transition-all bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/25 hover:shadow-lg hover:shadow-orange-500/35"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </motion.button>
      </motion.div>

      {/* ═══════════════════════════════════════════════════
          FULL-WIDTH TABLE
      ═══════════════════════════════════════════════════ */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.1 }}
        className="w-full overflow-hidden bg-white border shadow-sm rounded-3xl border-slate-200/60"
      >
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Icon
                </th>
                <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Title
                </th>
                <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Description
                </th>
                <th className="px-6 py-4 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Vendors
                </th>
                <th className="px-6 py-4 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Items
                </th>
                <th className="px-6 py-4 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Order
                </th>
                <th className="px-6 py-4 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Status
                </th>
                <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Actions
                </th>
              </tr>
            </thead>
            <motion.tbody
              variants={rowContainer}
              initial="hidden"
              animate="visible"
              className="bg-white divide-y divide-slate-100"
            >
              <AnimatePresence>
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center">
                        <div className="p-4 rounded-full bg-slate-50">
                          <ShoppingBag className="w-8 h-8 text-slate-300" />
                        </div>
                        <p className="mt-3 text-sm font-bold text-slate-700">
                          No categories yet
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Create your first explore category to get started.
                        </p>
                        <button
                          onClick={openCreateModal}
                          className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 hover:text-orange-700"
                        >
                          <Plus className="w-3.5 h-3.5" /> Create Category
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <motion.tr
                      key={cat._id}
                      variants={rowItem}
                      exit={{ opacity: 0 }}
                      onClick={() => handleRowClick(cat)}
                      className="transition-colors cursor-pointer group hover:bg-orange-50/40"
                    >
                      <td className="px-6 py-4">
                        <span className="flex items-center justify-center w-10 h-10 text-xl border rounded-xl bg-slate-50 border-slate-100">
                          {cat.icon}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-bold transition-colors text-slate-900 group-hover:text-orange-600">
                          {cat.title}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs text-slate-500 line-clamp-1 max-w-[250px]">
                          {cat.description || "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                          <Store className="w-3 h-3" />
                          {cat.vendors?.length || 0}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-700">
                          <Package className="w-3 h-3" />
                          {cat.items?.length || 0}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600">
                          #{cat.displayOrder || 0}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            cat.isActive
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-red-50 text-red-700 ring-1 ring-red-200"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              cat.isActive ? "bg-emerald-500" : "bg-red-500"
                            }`}
                          />
                          {cat.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <motion.button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(cat);
                            }}
                            whileHover={{ y: -1, scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            className="p-2 transition-colors bg-white border rounded-lg text-slate-400 border-slate-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </motion.button>
                          <motion.button
                            onClick={(e) => handleDelete(cat._id, e)}
                            whileHover={{ y: -1, scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            className="p-2 transition-colors bg-white border rounded-lg text-slate-400 border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </td>
                    </motion.tr>
                  ))
                )}
              </AnimatePresence>
            </motion.tbody>
          </table>
        </div>
      </motion.div>

      {/* ═══════════════════════════════════════════════════
          CREATE / EDIT MODAL
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md"
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              transition={springSmooth}
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-3xl p-6 shadow-2xl sm:p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-black text-slate-900">
                    {editingId ? "Edit Category" : "Add New Category"}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {editingId
                      ? "Update the category details below."
                      : "Fill in the details to create a new category."}
                  </p>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 transition-colors rounded-full text-slate-400 bg-slate-100 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      Title *
                    </label>
                    <input
                      type="text"
                      name="title"
                      value={form.title}
                      onChange={handleChange}
                      placeholder="e.g. Trending Now"
                      className="w-full px-4 py-2.5 text-sm transition-all border border-slate-200 rounded-xl outline-none bg-slate-50 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                      required
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      Icon (emoji) *
                    </label>
                    <div className="relative">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          name="icon"
                          value={form.icon}
                          onChange={handleChange}
                          placeholder="🔥"
                          maxLength={2}
                          className="w-full px-4 py-2.5 text-sm transition-all border border-slate-200 rounded-xl outline-none bg-slate-50 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                          className="flex items-center justify-center text-lg transition-colors border w-11 h-11 border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100"
                        >
                          😊
                        </button>
                      </div>
                      <AnimatePresence>
                        {showEmojiPicker && (
                          <motion.div
                            ref={emojiPickerRef}
                            initial={{ opacity: 0, y: -8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8, scale: 0.95 }}
                            transition={springSnappy}
                            className="absolute right-0 z-50 w-64 p-2 mt-2 bg-white border shadow-xl rounded-2xl border-slate-200"
                          >
                            <div className="grid grid-cols-8 gap-0.5">
                              {EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => selectEmoji(emoji)}
                                  className="flex items-center justify-center text-base transition-colors rounded-lg w-7 h-7 hover:bg-orange-50"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                    Description
                  </label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows="2"
                    placeholder="Brief description shown to users..."
                    className="w-full px-4 py-2.5 text-sm transition-all border border-slate-200 rounded-xl outline-none resize-none bg-slate-50 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-500/10"
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                    Assign Vendors
                  </label>
                  <Select
                    isMulti
                    options={vendorOptions}
                    value={vendorOptions.filter((opt) =>
                      form.vendors.includes(opt.value),
                    )}
                    onChange={(selected) =>
                      handleSelectChange("vendors", selected)
                    }
                    placeholder="Search and select vendors..."
                    formatOptionLabel={formatVendorOption}
                    classNamePrefix="react-select"
                    styles={{
                      control: (base) => ({
                        ...base,
                        borderRadius: "0.75rem",
                        borderColor: "#e2e8f0",
                        minHeight: "46px",
                        backgroundColor: "#f8fafc",
                        boxShadow: "none",
                        "&:hover": { borderColor: "#fb923c" },
                      }),
                      option: (base, { isFocused }) => ({
                        ...base,
                        backgroundColor: isFocused ? "#fff7ed" : "transparent",
                        borderRadius: "0.5rem",
                      }),
                    }}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                    Assign Menu Items
                  </label>
                  <Select
                    isMulti
                    options={itemOptions}
                    value={itemOptions.filter((opt) =>
                      form.items.includes(opt.value),
                    )}
                    onChange={(selected) =>
                      handleSelectChange("items", selected)
                    }
                    placeholder="Search and select menu items..."
                    formatOptionLabel={formatItemOption}
                    classNamePrefix="react-select"
                    styles={{
                      control: (base) => ({
                        ...base,
                        borderRadius: "0.75rem",
                        borderColor: "#e2e8f0",
                        minHeight: "46px",
                        backgroundColor: "#f8fafc",
                        boxShadow: "none",
                        "&:hover": { borderColor: "#fb923c" },
                      }),
                      option: (base, { isFocused }) => ({
                        ...base,
                        backgroundColor: isFocused ? "#fff7ed" : "transparent",
                        borderRadius: "0.5rem",
                      }),
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 p-4 border rounded-2xl bg-slate-50 border-slate-200/60">
                  <div className="w-24">
                    <label className="block mb-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      Order
                    </label>
                    <input
                      type="number"
                      name="displayOrder"
                      value={form.displayOrder}
                      onChange={handleChange}
                      min="0"
                      className="w-full px-3 py-2 text-sm transition-all bg-white border outline-none border-slate-200 rounded-xl focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      name="isActive"
                      id="isActive"
                      checked={form.isActive}
                      onChange={handleChange}
                      className="w-4 h-4 text-orange-500 rounded border-slate-300 focus:ring-orange-400"
                    />
                    <label
                      htmlFor="isActive"
                      className="text-sm font-semibold cursor-pointer text-slate-700"
                    >
                      Active (visible to customers)
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-100">
                  <motion.button
                    type="button"
                    onClick={handleAutoSuggest}
                    whileHover={{ y: -1, scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-blue-600 bg-blue-50 rounded-xl hover:bg-blue-100 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    Auto-Suggest
                  </motion.button>
                  <div className="flex gap-2">
                    <motion.button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      className="px-5 py-2.5 text-sm font-bold text-slate-600 transition-colors bg-white border rounded-xl border-slate-200 hover:bg-slate-50"
                    >
                      Cancel
                    </motion.button>
                    <motion.button
                      type="submit"
                      disabled={submitting}
                      whileHover={submitting ? {} : { y: -1, scale: 1.02 }}
                      whileTap={submitting ? {} : { scale: 0.98 }}
                      className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/25 hover:shadow-lg hover:shadow-orange-500/35 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submitting && (
                        <span className="w-4 h-4 border-2 rounded-full animate-spin border-white/30 border-t-white" />
                      )}
                      {editingId ? "Update Category" : "Create Category"}
                    </motion.button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════════
          DETAIL MODAL
      ═══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {detailModalOpen && selectedCategory && (
          <CategoryDetailModal
            category={selectedCategory}
            onClose={() => {
              setDetailModalOpen(false);
              setSelectedCategory(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════════
          DELETE CONFIRM DIALOG
      ═══════════════════════════════════════════════════ */}
      <AdminConfirmDialog
        open={Boolean(deleteCategory)}
        onClose={() => setDeleteCategory(null)}
        onConfirm={confirmDeleteCategory}
        title="Delete explore category"
        message="Are you sure you want to permanently delete this category? Existing customer discovery links will no longer show this category."
        confirmLabel="Delete Category"
        tone="danger"
      />
    </div>
  );
}
