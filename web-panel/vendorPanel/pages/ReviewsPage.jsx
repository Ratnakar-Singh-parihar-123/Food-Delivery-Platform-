import { useState } from "react";
import {
  Star,
  Sparkles,
  TrendingUp,
  MessageSquare,
  ThumbsUp,
  Award,
  AlertCircle,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { motion } from "framer-motion";
import { useVendor } from "../../src/context/VendorContext";
import { VendorPageHeader, VendorSurface } from "../components/VendorUI";

export default function ReviewsPage() {
  const { vendor } = useVendor();
  const currentRating =
    vendor?.rating === undefined || vendor?.rating === null
      ? null
      : Number(vendor.rating).toFixed(1);

  return (
    <div className="max-w-4xl space-y-6 pb-12 mx-auto">
      {/* ─── Header ─── */}
      <VendorPageHeader
        eyebrow="Customer experience"
        icon={Star}
        title="Customer Ratings & Feedback"
        subtitle={`Monitor diner ratings and kitchen satisfaction scores for ${
          vendor?.businessName || "your restaurant"
        }.`}
      />

      {/* ─── Overall Rating Hero Card ─── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-white rounded-3xl shadow-xl flex flex-col justify-between text-center md:text-left">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-100">
              Store Rating
            </span>
            <div className="flex items-baseline justify-center md:justify-start gap-2 mt-2">
              <span className="text-5xl font-black">{currentRating ?? "—"}</span>
              {currentRating !== null && (
                <span className="text-amber-200 text-base font-bold">/ 5.0</span>
              )}
            </div>

            <div className="flex items-center justify-center md:justify-start gap-1 my-3 text-amber-200">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`w-5 h-5 ${
                    star <= Math.round(Number(currentRating))
                      ? "fill-white text-white"
                      : "text-amber-200/50"
                  }`}
                />
              ))}
            </div>
          </div>

          <p className="text-xs text-amber-100 font-medium">
            Based on verified customer delivery experiences.
          </p>
        </div>

        {/* Rating Breakdown & Highlights */}
        <div className="md:col-span-2 p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
          <h3 className="text-base font-black text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
            <ThumbsUp className="w-5 h-5 text-orange-500" /> Kitchen Quality Performance
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Food Taste & Freshness</span>
                <span className="text-emerald-600">98% Positive</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full w-[98%]" />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>Packaging & Spillage Protection</span>
                <span className="text-emerald-600">95% Positive</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full w-[95%]" />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-bold text-slate-700 mb-1">
                <span>On-Time Kitchen Handover</span>
                <span className="text-orange-600">92% Positive</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-orange-500 rounded-full w-[92%]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Best Practices & Operational Advice ─── */}
      <div className="p-6 bg-white border border-slate-100 shadow-sm rounded-3xl space-y-4">
        <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
          <Award className="w-5 h-5 text-orange-500" /> Pro Tips to Maintain 4.5+ Rating
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-50 rounded-2xl space-y-1.5">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Tamper-Proof Packaging
            </h4>
            <p className="text-slate-500 leading-relaxed">
              Use spill-proof containers and seal packets with restaurant tape to avoid transit spills.
            </p>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl space-y-1.5">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Cooking Notes Attention
            </h4>
            <p className="text-slate-500 leading-relaxed">
              Always double-check customer spice levels and cutlery preferences before sealing orders.
            </p>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl space-y-1.5">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Fast Kitchen Handover
            </h4>
            <p className="text-slate-500 leading-relaxed">
              Mark orders ready when cooked so the assigned delivery rider can pick up immediately.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
