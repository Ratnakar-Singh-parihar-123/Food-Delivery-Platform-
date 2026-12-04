import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Trash2,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Award,
  Sparkles,
  Utensils,
  Image as ImageIcon,
  IndianRupee,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import { useVendor } from "../../src/context/VendorContext";
import {
  getVendorPopularFoods,
  addPopularFood,
  removePopularFood,
  getVendorMenuItems,
} from "../../src/api/vendorApi";

// Safe image builder
const buildImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const baseUrl = import.meta.env.VITE_STATIC_BASE || "http://localhost:9000";
  const path = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const extractArray = (res, ...fallbackKeys) => {
  if (!res) return [];
  const payload = res?.data ?? res;
  if (Array.isArray(payload)) return payload;
  for (const k of fallbackKeys) {
    if (Array.isArray(payload?.[k])) return payload[k];
    if (Array.isArray(payload?.data?.[k])) return payload.data[k];
  }
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

export default function VendorPopularFoods() {
  const { vendor } = useVendor();
  const vendorId = vendor?._id || vendor?.id;

  const [popularFoods, setPopularFoods] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [removeConfirmId, setRemoveConfirmId] = useState(null);

  const fetchData = async (showLoader = true) => {
    if (!vendorId) return;
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const [popularRes, menuRes] = await Promise.all([
        getVendorPopularFoods().catch(() => []),
        getVendorMenuItems(vendorId).catch(() => []),
      ]);

      setPopularFoods(extractArray(popularRes, "popularFoods"));
      setMenuItems(extractArray(menuRes, "items"));
    } catch (err) {
      console.error("Popular foods error:", err);
      toast.error("Failed to load popular foods.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData(true);
  }, [vendorId]);

  const handleAdd = async () => {
    if (!selectedItemId) {
      toast.error("Please select a dish from your menu.");
      return;
    }
    setSubmitting(true);
    try {
      await addPopularFood(selectedItemId);
      toast.success("Dish added to popular highlights!");
      setSelectedItemId("");
      await fetchData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to mark as popular.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (popularFoodId) => {
    try {
      await removePopularFood(popularFoodId);
      toast.success("Removed from popular dishes.");
      setRemoveConfirmId(null);
      await fetchData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to remove dish.");
    }
  };

  // Filter available items that aren't already popular
  const availableToAdd = useMemo(() => {
    const existingItemIds = new Set(
      popularFoods.map((pf) => pf.menuItem?._id || pf.menuItem || pf._id),
    );
    return menuItems.filter((item) => !existingItemIds.has(item._id));
  }, [menuItems, popularFoods]);

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading popular dishes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-2xl bg-orange-50 text-orange-600">
              <Award className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Popular & Bestseller Dishes
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-200">
              {popularFoods.length} Featured
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Showcase your best dishes on the customer home page carousel for higher orders.
          </p>
        </div>

        <button
          onClick={() => fetchData(false)}
          className="p-2.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition self-start sm:self-center"
          title="Refresh popular dishes"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ─── Add Popular Dish Selector ─── */}
      <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl">
        <h3 className="text-sm font-black text-slate-900 mb-3 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-orange-500" /> Feature a Menu Item
        </h3>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="flex-1 w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:bg-white transition"
          >
            <option value="">Select a dish from your menu catalog...</option>
            {availableToAdd.map((it) => (
              <option key={it._id} value={it._id}>
                {it.name} — ₹{it.price} ({it.categoryId?.name || "General"})
              </option>
            ))}
          </select>

          <button
            onClick={handleAdd}
            disabled={submitting || !selectedItemId}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl shadow-md shadow-orange-500/20 hover:brightness-105 transition disabled:opacity-50"
          >
            {submitting ? (
              <LoaderCircle className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4 stroke-[2.5]" />
            )}
            Add to Bestsellers
          </button>
        </div>
      </div>

      {/* ─── Featured Dishes Grid ─── */}
      {popularFoods.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-100 rounded-3xl">
          <Award className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
          <h4 className="mt-3 text-base font-black text-slate-800">No popular dishes featured</h4>
          <p className="mt-1 text-xs text-slate-400">
            Highlight your signature dishes above to get more customer orders.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {popularFoods.map((pf) => {
            const item = pf.menuItem || pf;
            const imageUrl = buildImageUrl(item.image);

            return (
              <div
                key={pf._id}
                className="flex flex-col bg-white border border-slate-100 rounded-2xl shadow-xs overflow-hidden hover:shadow-md transition-all"
              >
                <div className="relative w-full h-40 bg-slate-100">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={item.name}
                      className="object-cover w-full h-full"
                    />
                  ) : (
                    <div className="flex items-center justify-center w-full h-full text-slate-300">
                      <ImageIcon className="w-8 h-8" />
                    </div>
                  )}

                  <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white shadow-xs">
                    <Sparkles className="w-2.5 h-2.5" /> Bestseller
                  </div>

                  <div className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-lg bg-slate-900/90 text-white font-black text-xs">
                    ₹{item.price || 0}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 line-clamp-1">{item.name}</h4>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {item.description || "Highlighted signature specialty."}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {item.categoryId?.name || "General"}
                    </span>
                    <button
                      onClick={() => setRemoveConfirmId(pf._id)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── REMOVE CONFIRMATION MODAL ─── */}
      <AnimatePresence>
        {removeConfirmId && (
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
              <h3 className="text-base font-black text-slate-900">Remove from Bestsellers?</h3>
              <p className="mt-1 text-xs text-slate-500">
                This item will no longer appear in customer highlighted recommendations.
              </p>
              <div className="flex items-center justify-center gap-2 mt-5">
                <button
                  onClick={() => setRemoveConfirmId(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleRemove(removeConfirmId)}
                  className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition"
                >
                  Confirm Remove
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
