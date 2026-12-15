import {
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  X,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  LoaderCircle,
  Utensils,
  LayoutGrid,
  List,
  ChevronDown,
  Sparkles,
  Layers,
  Clock,
  IndianRupee,
  RefreshCw,
  Upload,
  Check,
  Flame,
  Filter,
  GripVertical,
  Tag,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";

import { useVendor } from "../../src/context/VendorContext";
import {
  getVendorItems,
  addVendorItem,
  updateVendorItem,
  deleteVendorItem,
  getVendorCategories,
  getVendorMyCategories,
  getVendorGlobalCategories,
  addVendorMyCategories,
  addVendorCategory,
  updateVendorCategory,
  deleteVendorCategory,
  getGlobalCategories,
} from "../../src/api/vendorApi";
import { getIcons } from "../../src/api/iconApi";
import {
  VendorPageHeader,
  vendorPrimaryButton,
  vendorSecondaryButton,
} from "../components/VendorUI";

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

// ─── Helper: Safe array extractor ──────────────────────────
const extractArray = (res, ...fallbackKeys) => {
  if (!res) return [];
  const payload = res?.data ?? res;
  if (Array.isArray(payload)) return payload;
  for (const key of fallbackKeys) {
    if (Array.isArray(payload?.[key])) return payload[key];
    if (Array.isArray(payload?.data?.[key])) return payload.data[key];
  }
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

// ─── Stat Metric Card ──────────────────────────────────────
const MenuStatCard = ({ label, value, icon: Icon, color = "orange" }) => {
  const colorStyles = {
    orange: "border-orange-200/80 bg-orange-50/40 text-orange-600",
    emerald: "border-emerald-200/80 bg-emerald-50/40 text-emerald-600",
    amber: "border-amber-200/80 bg-amber-50/40 text-amber-600",
    blue: "border-blue-200/80 bg-blue-50/40 text-blue-600",
  };

  return (
    <div className="p-4 bg-white border border-slate-100 shadow-xs rounded-2xl flex items-center justify-between">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="mt-0.5 text-2xl font-black text-slate-900">{value}</p>
      </div>
      <div className={`p-2.5 rounded-xl border ${colorStyles[color] || colorStyles.orange}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
};

// ─── Item Form Modal with Drag-and-Drop Category Selection ───────────────────────
function ItemFormModal({
  item,
  categories = [],
  globalCategories = [],
  onClose,
  onSave,
  onManageCategories,
  onCategoryAssigned,
}) {
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeGlobalCategories = Array.isArray(globalCategories) ? globalCategories : [];

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    categoryId: "",
    foodCategory: "",
    price: "",
    image: null,
    isAvailable: true,
    preparationTime: "",
    isVeg: "",
  });

  const [imagePreview, setImagePreview] = useState("");
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [addOns, setAddOns] = useState([]);
  const [birthdayPackage, setBirthdayPackage] = useState({
    enabled: false,
    allowCustomMessage: false,
    maxCustomMessageLength: 120,
  });

  // Drag-and-drop & Category selection states
  const [draggedCategory, setDraggedCategory] = useState(null);
  const [isDropZoneActive, setIsDropZoneActive] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryTypeFilter, setCategoryTypeFilter] = useState("all");
  const [assigningCategory, setAssigningCategory] = useState(false);

  // Eligible platform categories: active and valid
  const eligibleGlobalCategories = useMemo(() => {
    return safeGlobalCategories.filter((gc) => {
      return gc.status !== "Inactive" && gc.isActive !== false;
    });
  }, [safeGlobalCategories]);

  // Filtered categories for tray
  const filteredCategories = useMemo(() => {
    let list = [...eligibleGlobalCategories];

    if (categorySearch.trim()) {
      const q = categorySearch.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q)
      );
    }

    if (categoryTypeFilter !== "all") {
      list = list.filter((c) => c.type === categoryTypeFilter);
    }

    return list;
  }, [eligibleGlobalCategories, categorySearch, categoryTypeFilter]);

  // Selected Category Object for display in Drop Zone
  const selectedCategoryObj = useMemo(() => {
    if (!formData.categoryId && !formData.foodCategory) return null;

    // Check vendor store categories first
    const storeCat = safeCategories.find(
      (c) => c._id === formData.categoryId || c._id === formData.foodCategory
    );

    // Then check global categories
    const globalCat = safeGlobalCategories.find(
      (gc) =>
        gc._id === formData.foodCategory ||
        gc._id === formData.categoryId ||
        gc._id === (storeCat?.globalCategoryId?._id || storeCat?.globalCategoryId) ||
        gc._id === (storeCat?.globalCategory?._id || storeCat?.globalCategory)
    );

    if (storeCat || globalCat) {
      return {
        _id: storeCat?._id || globalCat?._id,
        name: storeCat?.name || globalCat?.name || "Selected Category",
        image: globalCat?.image || storeCat?.icon || storeCat?.image || "",
        icon: globalCat?.icon || storeCat?.icon || "🍽️",
        type: globalCat?.type || storeCat?.type || "Food",
        description: globalCat?.description || storeCat?.description || "",
        isStoreAssigned: Boolean(storeCat),
        isGlobal: Boolean(globalCat),
      };
    }

    return null;
  }, [formData.categoryId, formData.foodCategory, safeCategories, safeGlobalCategories]);

  // Populate data when editing an item or initializing
  useEffect(() => {
    if (item) {
      setFormData({
        name: item.name || "",
        description: item.description || "",
        categoryId: item.categoryId?._id || item.categoryId || "",
        foodCategory: item.foodCategory?._id || item.foodCategory || "",
        price: item.price !== undefined ? String(item.price) : "",
        image: null,
        isAvailable: item.isAvailable !== undefined ? item.isAvailable : true,
        preparationTime: item.preparationTime == null ? "" : String(item.preparationTime),
        isVeg:
          typeof item.isVeg === "boolean" ? String(item.isVeg) : "",
      });
      setAddOns((item.addOns || []).map((addOn) => ({
        _id: addOn._id,
        name: addOn.name || "",
        price: String(addOn.price ?? ""),
        required: Boolean(addOn.required),
        maxQuantity: Number(addOn.maxQuantity || 1),
        isAvailable: addOn.isAvailable !== false,
      })));
      setBirthdayPackage({
        enabled: Boolean(item.birthdayPackage?.enabled),
        allowCustomMessage: Boolean(item.birthdayPackage?.allowCustomMessage),
        maxCustomMessageLength: Number(item.birthdayPackage?.maxCustomMessageLength || 120),
      });
      setImagePreview(item.image ? buildImageUrl(item.image) : "");
      setRemoveExistingImage(false);
    } else {
      setFormData({
        name: "",
        description: "",
        categoryId: "",
        foodCategory: "",
        price: "",
        image: null,
        isAvailable: true,
        preparationTime: "",
        isVeg: "",
      });
      setAddOns([]);
      setBirthdayPackage({
        enabled: false,
        allowCustomMessage: false,
        maxCustomMessageLength: 120,
      });
      setImagePreview("");
      setRemoveExistingImage(false);
    }
  }, [item]);

  // Handle standard input change
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    setFormError("");
  };

  // Handle Category Selection (via drag-drop or click)
  const handleSelectCategory = async (cat) => {
    if (!cat) return;

    // Check if category already matches a vendor store category
    const storeCat = safeCategories.find((c) => {
      const cGlobalId =
        c.globalCategoryId?._id ||
        c.globalCategory?._id ||
        c.globalCategoryId ||
        c.globalCategory;
      return (
        c._id === cat._id ||
        (cGlobalId && cGlobalId.toString() === cat._id.toString()) ||
        (c.name && c.name.toLowerCase() === cat.name.toLowerCase())
      );
    });

    if (storeCat) {
      setFormData((prev) => ({
        ...prev,
        categoryId: storeCat._id,
        foodCategory: cat._id || storeCat.globalCategoryId?._id || storeCat.globalCategory?._id || "",
      }));
      setFormError("");
      toast.success(`Category "${cat.name}" selected`);
      return;
    }

    // It's an active global category not yet in store categories
    setFormData((prev) => ({
      ...prev,
      categoryId: cat._id,
      foodCategory: cat._id,
    }));
    setFormError("");

    // Auto-assign global category to store via existing API
    try {
      setAssigningCategory(true);
      const res = await addVendorMyCategories({ globalCategoryIds: [cat._id] });
      const createdList = res?.data || (Array.isArray(res) ? res : []);
      if (Array.isArray(createdList) && createdList.length > 0) {
        const createdCat = createdList[0];
        setFormData((prev) => ({
          ...prev,
          categoryId: createdCat._id,
          foodCategory: cat._id,
        }));
        if (onCategoryAssigned) {
          onCategoryAssigned(createdCat);
        }
        toast.success(`Category "${cat.name}" added to your store & selected!`);
      } else {
        toast.success(`Category "${cat.name}" selected`);
      }
    } catch (err) {
      // If already assigned or network error, backend addVendorMenuItem handles auto-assignment safely
      console.log("Category selection set; auto-linking on save");
      toast.success(`Category "${cat.name}" selected`);
    } finally {
      setAssigningCategory(false);
    }
  };

  // Drag handlers
  const handleDragStart = (e, cat) => {
    setDraggedCategory(cat);
    try {
      e.dataTransfer.effectAllowed = "copyMove";
      e.dataTransfer.setData("application/json", JSON.stringify(cat));
      e.dataTransfer.setData("text/plain", cat._id);
    } catch (err) {
      console.error("Drag start error:", err);
    }
  };

  const handleDragEnd = () => {
    setDraggedCategory(null);
    setIsDropZoneActive(false);
  };

  const handleDropZoneOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    if (!isDropZoneActive) {
      setIsDropZoneActive(true);
    }
  };

  const handleDropZoneEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropZoneActive(true);
  };

  const handleDropZoneLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDropZoneActive(false);
  };

  const handleDropZoneDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropZoneActive(false);

    let catData = draggedCategory;
    if (!catData) {
      try {
        const rawJson = e.dataTransfer.getData("application/json");
        if (rawJson) catData = JSON.parse(rawJson);
      } catch (err) {
        const id = e.dataTransfer.getData("text/plain");
        if (id) {
          catData =
            safeGlobalCategories.find((g) => g._id === id) ||
            safeCategories.find((c) => c._id === id);
        }
      }
    }

    if (catData) {
      handleSelectCategory(catData);
      setDraggedCategory(null);
    }
  };

  // Clear selected category
  const handleRemoveCategory = () => {
    setFormData((prev) => ({
      ...prev,
      categoryId: "",
      foodCategory: "",
    }));
    toast("Category removed. Drag another category to assign.", { icon: "ℹ️" });
  };

  // Image upload
  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setFormError("Image size must be less than 5MB");
        return;
      }
      setFormData((prev) => ({ ...prev, image: file }));
      setRemoveExistingImage(false);
      const reader = new FileReader();
      reader.onload = (ev) => setImagePreview(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setFormData((prev) => ({ ...prev, image: null }));
    setImagePreview("");
    setRemoveExistingImage(Boolean(item?.image));
  };

  // Submit form
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!formData.name.trim()) {
      setFormError("Please enter dish name.");
      return;
    }
    if (!formData.price || isNaN(formData.price) || Number(formData.price) <= 0) {
      setFormError("Please enter a valid price greater than 0.");
      return;
    }
    if (!formData.categoryId && !formData.foodCategory) {
      setFormError("Please select or drag a category for this dish.");
      return;
    }

    try {
      setSubmitting(true);
      const submitData = new FormData();
      submitData.append("name", formData.name.trim());
      submitData.append("description", formData.description.trim());
      submitData.append("categoryId", formData.categoryId || formData.foodCategory);
      if (formData.foodCategory) {
        submitData.append("foodCategory", formData.foodCategory);
      }
      submitData.append("price", parseFloat(formData.price));
      submitData.append("isAvailable", formData.isAvailable);
      submitData.append("preparationTime", formData.preparationTime ?? "");
      submitData.append("isVeg", formData.isVeg);
      submitData.append(
        "addOns",
        JSON.stringify(
          addOns.map((addOn) => ({
            ...(addOn._id ? { _id: addOn._id } : {}),
            name: addOn.name.trim(),
            price: Number(addOn.price),
            required: addOn.required,
            maxQuantity: Number(addOn.maxQuantity),
            isAvailable: addOn.isAvailable,
          })),
        ),
      );
      submitData.append(
        "birthdayPackage",
        JSON.stringify(birthdayPackage),
      );
      if (formData.image instanceof File) {
        submitData.append("image", formData.image);
      }
      if (removeExistingImage) {
        submitData.append("removeImage", "true");
      }

      await onSave(submitData);
      onClose();
    } catch (err) {
      console.error("Modal save error:", err);
      setFormError(err?.response?.data?.message || err?.message || "Failed to save menu item.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="relative w-full max-w-2xl my-auto max-h-[92vh] overflow-y-auto bg-white border border-slate-200/90 rounded-3xl shadow-2xl p-5 sm:p-7"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-orange-50 text-orange-600 border border-orange-100">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900">
                {item ? "Edit Menu Dish" : "Add New Dish"}
              </h3>
              <p className="text-xs text-slate-400">
                {item ? "Update item pricing, category, and availability" : "Add a new dish to your menu catalog"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error banner */}
        {formError && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-xs">
          {/* Dish Name */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Dish Name *
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="e.g. Special Chicken Biryani, Butter Paneer, Mango Lassi"
              required
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-100 transition font-medium"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Short description of ingredients, taste, or portion size..."
              rows={2}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-100 transition resize-none"
            />
          </div>

          {/* ─── Drag & Drop Category Assignment Area ─── */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Dish Category *
                </label>
                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                  (Drag & drop or tap to select)
                </span>
              </div>
              {onManageCategories && (
                <button
                  type="button"
                  onClick={onManageCategories}
                  className="text-[10px] font-bold text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1"
                >
                  <Layers className="w-3 h-3" />
                  Manage Store Categories
                </button>
              )}
            </div>

            {/* 1. Droppable Zone */}
            <div
              onDragOver={handleDropZoneOver}
              onDragEnter={handleDropZoneEnter}
              onDragLeave={handleDropZoneLeave}
              onDrop={handleDropZoneDrop}
              className={`relative rounded-2xl border-2 transition-all p-3.5 flex items-center justify-between min-h-[72px] ${
                isDropZoneActive
                  ? "border-orange-500 bg-orange-50/80 ring-4 ring-orange-200/60 scale-[1.01] shadow-md"
                  : selectedCategoryObj
                  ? "border-emerald-200 bg-emerald-50/30"
                  : "border-dashed border-slate-300 bg-slate-50/70 hover:border-orange-300"
              }`}
            >
              {selectedCategoryObj ? (
                <div className="flex items-center justify-between w-full gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center overflow-hidden shrink-0">
                      {selectedCategoryObj.image ? (
                        <img
                          src={buildImageUrl(selectedCategoryObj.image)}
                          alt={selectedCategoryObj.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span className="text-2xl">{selectedCategoryObj.icon || "🍽️"}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-black text-slate-900 truncate">
                          {selectedCategoryObj.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Selected
                        </span>
                        {selectedCategoryObj.type && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            {selectedCategoryObj.type}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {selectedCategoryObj.description || "Verified Category ready for dish assignment"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleRemoveCategory}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition"
                      title="Clear and pick another category"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2.5 w-full text-center py-1">
                  <div
                    className={`p-2 rounded-xl transition ${
                      isDropZoneActive
                        ? "bg-orange-500 text-white animate-bounce"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="text-left">
                    <p className="text-xs font-black text-slate-700">
                      {isDropZoneActive ? "Release to Drop Category!" : "Drop Category Here"}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Drag any category from below, or tap one to choose
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Global Categories Palette (Draggable tray) */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2.5">
              {/* Search & Type filter pills */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                    placeholder="Search available categories..."
                    className="w-full pl-8 pr-6 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-orange-500 transition"
                  />
                  {categorySearch && (
                    <button
                      type="button"
                      onClick={() => setCategorySearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0 text-[10px] font-bold">
                  {["all", "Food", "Beverage", "Dessert", "Other"].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCategoryTypeFilter(tab)}
                      className={`px-2.5 py-1 rounded-lg transition capitalize shrink-0 ${
                        categoryTypeFilter === tab
                          ? "bg-orange-500 text-white shadow-2xs"
                          : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {/* Draggable Category Chips Grid */}
              <div className="max-h-44 overflow-y-auto pr-1">
                {filteredCategories.length === 0 ? (
                  <div className="py-4 text-center text-slate-400 text-xs">
                    No active categories found matching &quot;{categorySearch}&quot;
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {filteredCategories.map((cat) => {
                      const isSelected =
                        formData.categoryId === cat._id ||
                        formData.foodCategory === cat._id ||
                        (cat.vendorCategoryId && formData.categoryId === cat.vendorCategoryId);
                      const isDragging = draggedCategory?._id === cat._id;

                      return (
                        <div
                          key={cat._id}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, cat)}
                          onDragEnd={handleDragEnd}
                          onClick={() => handleSelectCategory(cat)}
                          className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-grab active:cursor-grabbing transition select-none group relative ${
                            isDragging
                              ? "opacity-40 border-dashed border-orange-400 bg-orange-50/50 scale-95"
                              : isSelected
                              ? "border-emerald-400 bg-emerald-50 text-emerald-900 font-bold shadow-2xs"
                              : "border-slate-200 bg-white hover:border-orange-300 hover:bg-orange-50/30 text-slate-700"
                          }`}
                          title="Drag into drop zone or click to select"
                        >
                          <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 shrink-0" />
                          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                            {cat.image ? (
                              <img
                                src={buildImageUrl(cat.image)}
                                alt={cat.name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <span className="text-sm">{cat.icon || "🍽️"}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold truncate leading-tight">
                              {cat.name}
                            </p>
                            <span className="text-[9px] text-slate-400 block truncate">
                              {cat.type || "Food"}
                            </span>
                          </div>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Price & Preparation Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Price (₹) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                  ₹
                </span>
                <input
                  type="number"
                  name="price"
                  step="0.01"
                  min="0"
                  value={formData.price}
                  onChange={handleChange}
                  placeholder="0.00"
                  required
                  className="w-full pl-7 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Prep Time (mins, optional)
              </label>
              <div className="relative">
                <input
                  type="number"
                  name="preparationTime"
                  min="1"
                  max="120"
                  value={formData.preparationTime}
                  onChange={handleChange}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
                />
                <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Dietary classification
            </label>
            <select
              name="isVeg"
              value={formData.isVeg}
              onChange={handleChange}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            >
              <option value="">Not specified</option>
              <option value="true">Vegetarian</option>
              <option value="false">Non-vegetarian</option>
            </select>
            <p className="mt-1 text-[10px] text-slate-400">
              Unspecified dishes won’t appear while a customer’s Veg Filter is on.
            </p>
          </div>

          <section className="space-y-3 rounded-2xl border border-orange-100 bg-orange-50/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Birthday package add-ons</h3>
                <p className="text-[11px] text-slate-500">The server recalculates add-on prices at checkout.</p>
              </div>
              <button
                type="button"
                onClick={() => setAddOns((current) => [...current, {
                  name: "",
                  price: "",
                  required: false,
                  maxQuantity: 1,
                  isAvailable: true,
                }])}
                className="rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs font-bold text-orange-700"
              >
                Add option
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={birthdayPackage.enabled}
                onChange={(event) => setBirthdayPackage((current) => ({
                  ...current,
                  enabled: event.target.checked,
                  allowCustomMessage: event.target.checked && current.allowCustomMessage,
                }))}
              />
              Mark this product as a birthday package
            </label>
            {birthdayPackage.enabled && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={birthdayPackage.allowCustomMessage}
                  onChange={(event) => setBirthdayPackage((current) => ({
                    ...current,
                    allowCustomMessage: event.target.checked,
                  }))}
                />
                Allow a customer cake message
              </label>
            )}
            {birthdayPackage.allowCustomMessage && (
              <label className="block text-xs font-semibold text-slate-700">
                Maximum message length
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={birthdayPackage.maxCustomMessageLength}
                  onChange={(event) => setBirthdayPackage((current) => ({
                    ...current,
                    maxCustomMessageLength: event.target.value,
                  }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2"
                />
              </label>
            )}
            {addOns.map((addOn, index) => (
              <div key={addOn._id || `new-${index}`} className="grid gap-2 rounded-xl border border-orange-100 bg-white p-3 sm:grid-cols-[1fr_110px_100px_auto]">
                <input
                  value={addOn.name}
                  onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))}
                  maxLength={60}
                  placeholder="Candles, topper, greeting card"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={addOn.price}
                  onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, price: event.target.value } : item))}
                  placeholder="Price ₹"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={addOn.maxQuantity}
                  onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, maxQuantity: event.target.value } : item))}
                  aria-label="Maximum add-on quantity"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button type="button" onClick={() => setAddOns((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="rounded-lg px-2 text-red-600" aria-label="Remove add-on">
                  <X className="h-4 w-4" />
                </button>
                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 sm:col-span-4">
                  <input
                    type="checkbox"
                    checked={Boolean(addOn.required)}
                    onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, required: event.target.checked } : item))}
                  />
                  Required in every order
                </label>
              </div>
            ))}
          </section>

          {/* Image Upload Area */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Food Item Image
            </label>
            {imagePreview ? (
              <div className="relative w-full h-36 rounded-2xl overflow-hidden border border-slate-200 group">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="object-cover w-full h-full"
                />
                <button
                  type="button"
                  onClick={removeImage}
                  className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-xl shadow-md hover:bg-red-700 transition"
                  title="Remove image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-slate-200 hover:border-orange-400 bg-slate-50/60 hover:bg-orange-50/20 rounded-2xl cursor-pointer transition">
                <Upload className="w-5 h-5 text-slate-400 group-hover:text-orange-500 mb-1" />
                <span className="text-xs font-bold text-slate-600">
                  Upload food photo
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">
                  PNG, JPG or WEBP up to 5MB
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Availability Switch */}
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div>
              <p className="text-xs font-bold text-slate-800">In-Stock & Available</p>
              <p className="text-[10px] text-slate-400">
                Customers can order this dish when turned on
              </p>
            </div>
            <input
              type="checkbox"
              name="isAvailable"
              checked={formData.isAvailable}
              onChange={handleChange}
              className="w-4 h-4 text-orange-600 rounded-md border-slate-300 focus:ring-orange-500 cursor-pointer"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || assigningCategory}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
            >
              {submitting || assigningCategory ? (
                <>
                  <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" /> {item ? "Update Dish" : "Add Dish"}
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── MAIN VENDOR MENU COMPONENT ─────────────────────────────
export default function VendorMenu() {
  const navigate = useNavigate();
  const { vendor } = useVendor();
  const vendorId = vendor?._id || vendor?.id;

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [globalCategories, setGlobalCategories] = useState([]);
  const [icons, setIcons] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState("all"); // 'all' | 'available' | 'out_of_stock'
  const [viewMode, setViewMode] = useState("grid"); // 'grid' | 'table'

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // ─── Fetch All Menu Data with Safe Array Normalization ───
  const fetchMenuData = useCallback(
    async (showLoader = true) => {
      if (!vendorId) {
        setLoading(false);
        setError("Vendor identification missing. Please log in.");
        return;
      }

      try {
        if (showLoader) setLoading(true);
        else setRefreshing(true);

        const [itemsRes, myCategoriesRes, categoriesRes, globalRes, iconsRes] =
          await Promise.all([
            getVendorItems(vendorId),
            getVendorMyCategories().catch(() => null),
            getVendorCategories(vendorId).catch(() => null),
            getVendorGlobalCategories().catch(() =>
              getGlobalCategories().catch(() => [])
            ),
            getIcons().catch(() => []),
          ]);

        const parsedItems = extractArray(itemsRes, "items");
        const parsedMyCategories = extractArray(myCategoriesRes, "categories");
        const parsedFallbackCategories = extractArray(categoriesRes, "categories");
        const parsedCategories =
          parsedMyCategories.length > 0 ? parsedMyCategories : parsedFallbackCategories;
        const parsedIcons = extractArray(iconsRes, "icons");
        const parsedGlobal = extractArray(globalRes, "categories", "data");

        setItems(parsedItems);
        setCategories(parsedCategories);
        setIcons(parsedIcons);
        setGlobalCategories(parsedGlobal);
        setError("");
      } catch (err) {
        console.error("❌ VendorMenu fetch error:", err);
        setError(err?.response?.data?.message || "Failed to load menu data. Please retry.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [vendorId],
  );

  useEffect(() => {
    fetchMenuData(true);
  }, [fetchMenuData]);

  // ─── Add / Edit Item Handler ───
  const handleSaveItem = async (formData) => {
    if (!vendorId) return;
    if (selectedItem) {
      await updateVendorItem(vendorId, selectedItem._id, formData);
      toast.success("Dish updated successfully!");
    } else {
      await addVendorItem(vendorId, formData);
      toast.success("Dish added to your menu!");
    }
    await fetchMenuData(false);
  };

  // ─── Delete Item Handler ───
  const handleDeleteItem = async (itemId) => {
    if (!vendorId || !itemId) return;
    try {
      await deleteVendorItem(vendorId, itemId);
      toast.success("Dish removed from menu.");
      setDeleteConfirmId(null);
      await fetchMenuData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete item.");
    }
  };

  // ─── Toggle In-Stock / Out-of-Stock Status ───
  const handleToggleAvailability = async (item) => {
    if (!vendorId || !item) return;
    const nextAvailability = !item.isAvailable;
    try {
      const updateData = new FormData();
      updateData.append("isAvailable", nextAvailability);
      await updateVendorItem(vendorId, item._id, updateData);

      setItems((prev) =>
        prev.map((it) =>
          it._id === item._id ? { ...it, isAvailable: nextAvailability } : it,
        ),
      );

      if (nextAvailability) {
        toast.success(`${item.name} is now Available`);
      } else {
        toast(`${item.name} marked Out of Stock`, { icon: "⏸️" });
      }
    } catch (err) {
      toast.error("Failed to update availability status.");
      fetchMenuData(false);
    }
  };

  // ─── Filtered Items Memo ───
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (item.name || "").toLowerCase().includes(q);
        const matchesDesc = (item.description || "").toLowerCase().includes(q);
        const matchesCategory = (item.categoryId?.name || "").toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesCategory) return false;
      }

      // Category filter
      if (selectedCategoryFilter !== "all") {
        const catId = item.categoryId?._id || item.categoryId;
        if (catId !== selectedCategoryFilter) return false;
      }

      // Availability filter
      if (availabilityFilter === "available" && !item.isAvailable) return false;
      if (availabilityFilter === "out_of_stock" && item.isAvailable) return false;

      return true;
    });
  }, [items, searchQuery, selectedCategoryFilter, availabilityFilter]);

  // Statistics counts
  const totalCount = items.length;
  const inStockCount = items.filter((it) => it.isAvailable).length;
  const outOfStockCount = totalCount - inStockCount;

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading food catalog...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Top Header & Primary Controls ─── */}
      <VendorPageHeader
        eyebrow="Menu & catalog"
        icon={Utensils}
        title="Menu & Food Catalog"
        subtitle={`${totalCount} items · Create dishes, update prices, manage ingredients, and control availability.`}
        actions={
          <>
          <button
            onClick={() => fetchMenuData(false)}
            className={`${vendorSecondaryButton} px-3`}
            title="Refresh menu catalog"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            onClick={() => {
              setSelectedItem(null);
              setModalOpen(true);
            }}
            className={vendorPrimaryButton}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Add Menu Item
          </button>
          </>
        }
      />

      {/* ─── Menu Stats Overview ─── */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <MenuStatCard
          label="Total Dishes"
          value={totalCount}
          icon={Utensils}
          color="orange"
        />
        <MenuStatCard
          label="Available Dishes"
          value={inStockCount}
          icon={CheckCircle2}
          color="emerald"
        />
        <MenuStatCard
          label="Out of Stock"
          value={outOfStockCount}
          icon={AlertCircle}
          color="amber"
        />
        <MenuStatCard
          label="Store Categories"
          value={categories.length}
          icon={Layers}
          color="blue"
        />
      </div>

      {/* ─── Search, Filters & View Toggle Bar ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 bg-white border border-slate-100 shadow-sm rounded-2xl">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          {/* Search Bar */}
          <div className="relative min-w-[220px] sm:min-w-[280px] flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes by name or category..."
              className="w-full pl-10 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="min-w-[140px]">
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 transition"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Availability Filter */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs font-bold">
            <button
              onClick={() => setAvailabilityFilter("all")}
              className={`px-3 py-1 rounded-lg transition ${
                availabilityFilter === "all"
                  ? "bg-white text-orange-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              All
            </button>
            <button
              onClick={() => setAvailabilityFilter("available")}
              className={`px-3 py-1 rounded-lg transition ${
                availabilityFilter === "available"
                  ? "bg-white text-emerald-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Available
            </button>
            <button
              onClick={() => setAvailabilityFilter("out_of_stock")}
              className={`px-3 py-1 rounded-lg transition ${
                availabilityFilter === "out_of_stock"
                  ? "bg-white text-amber-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Out of Stock
            </button>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 self-end lg:self-center">
          <div className="flex items-center p-1 bg-slate-100 rounded-xl">
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-lg transition ${
                viewMode === "grid"
                  ? "bg-white text-orange-600 shadow-xs"
                  : "text-slate-400 hover:text-slate-700"
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-lg transition ${
                viewMode === "table"
                  ? "bg-white text-orange-600 shadow-xs"
                  : "text-slate-400 hover:text-slate-700"
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ─── Menu Catalog Content (Grid or Table) ─── */}
      {filteredItems.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-100 rounded-3xl">
          <Utensils className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
          <h4 className="mt-3 text-base font-black text-slate-800">No dishes found</h4>
          <p className="mt-1 text-xs text-slate-400">
            {searchQuery
              ? `No items matching "${searchQuery}". Try adjusting filters.`
              : "Start by adding your first food dish to the menu catalog."}
          </p>
          <button
            onClick={() => {
              setSelectedItem(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 mt-4 text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" /> Add Menu Item
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* ─── GRID VIEW ─── */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const imageUrl = buildImageUrl(item.image);
            return (
              <motion.div
                key={item._id}
                layout
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="flex flex-col bg-white border border-slate-100 rounded-2xl shadow-xs overflow-hidden hover:shadow-md transition-all group"
              >
                {/* Image & Quick Badges */}
                <div className="relative w-full h-44 bg-slate-100 overflow-hidden">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={item.name}
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-300"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center w-full h-full text-slate-300">
                      <ImageIcon className="w-10 h-10" />
                      <span className="text-[10px] font-semibold text-slate-400 mt-1">
                        No food image
                      </span>
                    </div>
                  )}

                  {/* Price Tag */}
                  <div className="absolute bottom-2.5 left-2.5 px-3 py-1 rounded-xl bg-slate-900/90 text-white font-black text-xs shadow-md backdrop-blur-xs">
                    ₹{Number(item.price || 0).toFixed(2)}
                  </div>

                  {/* Availability Badge */}
                  <div className="absolute top-2.5 right-2.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs ${
                        item.isAvailable
                          ? "bg-emerald-500 text-white"
                          : "bg-red-500 text-white"
                      }`}
                    >
                      {item.isAvailable ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      <span>{item.categoryId?.name || "General"}</span>
                      {item.foodCategory?.name && (
                        <>
                          <span>•</span>
                          <span className="text-orange-600">{item.foodCategory.name}</span>
                        </>
                      )}
                    </div>

                    <h4 className="text-sm font-black text-slate-900 line-clamp-1">{item.name}</h4>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {item.description || "Freshly cooked to order with authentic spices."}
                    </p>
                  </div>

                  {/* Bottom Controls */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    {/* Instant Availability Toggle */}
                    <button
                      onClick={() => handleToggleAvailability(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition ${
                        item.isAvailable
                          ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          : "text-slate-600 bg-slate-100 hover:bg-slate-200"
                      }`}
                      title="Toggle availability"
                    >
                      {item.isAvailable ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Available
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-slate-400" /> Out of stock
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setSelectedItem(item);
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                        title="Edit dish details"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(item._id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete dish"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* ─── TABLE VIEW ─── */
        <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="pb-3 pl-2">Dish</th>
                <th className="pb-3">Category</th>
                <th className="pb-3">Price</th>
                <th className="pb-3">Prep Time</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 pr-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredItems.map((item) => {
                const imageUrl = buildImageUrl(item.image);
                return (
                  <tr key={item._id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 pl-2">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={item.name}
                              className="object-cover w-full h-full"
                            />
                          ) : (
                            <div className="flex items-center justify-center w-full h-full text-slate-300">
                              <ImageIcon className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                          <p className="text-[11px] text-slate-400 line-clamp-1 max-w-xs">
                            {item.description || "No description provided"}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {item.categoryId?.name || "General"}
                      </span>
                    </td>

                    <td className="py-3 font-bold text-slate-900">
                      ₹{Number(item.price || 0).toFixed(2)}
                    </td>

                    <td className="py-3 text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {item.preparationTime ? `${item.preparationTime} mins` : "Not provided"}
                      </span>
                    </td>

                    <td className="py-3">
                      <button
                        onClick={() => handleToggleAvailability(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                          item.isAvailable
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-red-50 text-red-600 border border-red-200"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.isAvailable ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {item.isAvailable ? "Available" : "Out of stock"}
                      </button>
                    </td>

                    <td className="py-3 pr-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => {
                            setSelectedItem(item);
                            setModalOpen(true);
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(item._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── ADD / EDIT MODAL ─── */}
      <AnimatePresence>
        {modalOpen && (
          <ItemFormModal
            item={selectedItem}
            categories={categories}
            globalCategories={globalCategories}
            onClose={() => {
              setModalOpen(false);
              setSelectedItem(null);
            }}
            onSave={handleSaveItem}
            onManageCategories={() => navigate("/vendor/add/categories")}
            onCategoryAssigned={(newCat) => {
              setCategories((prev) => {
                if (prev.some((c) => c._id === newCat._id)) return prev;
                return [...prev, newCat];
              });
            }}
          />
        )}
      </AnimatePresence>

      {/* ─── DELETE CONFIRMATION DIALOG ─── */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-sm p-6 bg-white border border-slate-100 rounded-3xl shadow-xl text-center"
            >
              <div className="p-3 mx-auto text-red-600 bg-red-50 rounded-2xl w-fit mb-3">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-900">Delete Menu Item?</h3>
              <p className="mt-1 text-xs text-slate-500">
                This item will be permanently removed from your customer-facing menu catalog.
              </p>
              <div className="flex items-center justify-center gap-2 mt-5">
                <button
                  onClick={() => setDeleteConfirmId(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDeleteItem(deleteConfirmId)}
                  className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
