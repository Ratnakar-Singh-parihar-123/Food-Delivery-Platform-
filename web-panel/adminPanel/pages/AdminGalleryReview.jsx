import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import {
  getVendorGalleryReviewsApi,
  moderateVendorGalleryImageApi,
} from "../../src/api/adminApi";
import { buildImageUrl } from "../../src/utils/helpers";
import { AdminPageHeader } from "../components/ui/AdminUI";

const PAGE_SIZE = 24;

function GalleryImagePreview({ src, alt }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!src);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label="Image preview unavailable"
        className="flex h-full w-full items-center justify-center bg-slate-100 px-4 text-center text-sm font-medium text-slate-500"
      >
        Image preview unavailable
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-slate-200"
        />
      )}
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open full-size image: ${alt}`}
        className="block h-full w-full"
      >
        <img
          src={src}
          alt={alt}
          className={`h-full w-full object-cover ${loaded ? "" : "opacity-0"}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      </a>
    </div>
  );
}

export default function AdminGalleryReview() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState([]);
  const [pagination, setPagination] = useState({ pages: 0, total: 0 });
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getVendorGalleryReviewsApi({
        status,
        page,
        limit: PAGE_SIZE,
      });
      setEntries(response?.data?.entries || []);
      setPagination(response?.data?.pagination || { pages: 0, total: 0 });
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Restaurant gallery images could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const moderate = async (entry, nextStatus) => {
    const key = `${entry.vendorId}:${entry.image._id}`;
    const reason = (reasons[key] || "").trim();
    if (nextStatus === "rejected" && !reason) {
      setError("Enter a rejection reason before rejecting an image.");
      return;
    }
    setBusyId(key);
    setError("");
    setNotice("");
    try {
      await moderateVendorGalleryImageApi(entry.vendorId, entry.image._id, {
        status: nextStatus,
        reason,
      });
      setNotice(`Image ${nextStatus}.`);
      await load();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "The image moderation decision could not be saved.",
      );
    } finally {
      setBusyId("");
    }
  };

  return (
    <main className="mx-auto max-w-[1600px] space-y-5">
      <AdminPageHeader
        badge="Vendor content"
        icon={ImageIcon}
        title="Restaurant gallery review"
        subtitle="Review restaurant photos before they appear in customer-facing profiles."
        actions={
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <section className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            {pagination.total} images
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            New uploads remain hidden from customers until approved.
          </p>
        </div>
        <label className="text-xs font-semibold text-slate-600">
          Review status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
              setNotice("");
            }}
            className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-52"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="all">All images</option>
          </select>
        </label>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin" />
          Loading gallery submissions…
        </div>
      ) : entries.length ? (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => {
            const key = `${entry.vendorId}:${entry.image._id}`;
            const currentStatus = entry.image.moderationStatus || "approved";
            return (
              <article
                key={key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative aspect-[4/3] bg-slate-100">
                  <GalleryImagePreview
                    key={`${key}:${entry.image.url || ""}`}
                    src={buildImageUrl(entry.image.url)}
                    alt={
                      entry.image.altText ||
                      `${entry.businessName} restaurant`
                    }
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold capitalize text-white">
                    {entry.image.category || "additional"}
                    {entry.image.isCover ? " · Cover" : ""}
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-700">
                    {currentStatus}
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-slate-900">
                      {entry.businessName}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {entry.image.altText || "No image description provided"}
                    </p>
                  </div>
                  {currentStatus === "rejected" && entry.image.moderationReason && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      Reason: {entry.image.moderationReason}
                    </p>
                  )}
                  {currentStatus !== "approved" && (
                    <label className="block text-xs font-semibold text-slate-600">
                      Rejection reason
                      <textarea
                        rows={2}
                        value={reasons[key] || ""}
                        onChange={(event) =>
                          setReasons((current) => ({
                            ...current,
                            [key]: event.target.value,
                          }))
                        }
                        maxLength={500}
                        placeholder="Required when rejecting"
                        className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  )}
                  {currentStatus !== "approved" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => moderate(entry, "approved")}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {busyId === key ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyId) || !(reasons[key] || "").trim()}
                        onClick={() => moderate(entry, "rejected")}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-rose-600 px-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {busyId === key ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <X className="h-4 w-4" />
                        )}
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-bold text-slate-800">No images to review</h2>
          <p className="mt-1 text-sm text-slate-500">
            There are no restaurant images in this status.
          </p>
        </div>
      )}

      {pagination.pages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs text-slate-500">
            Page {page} of {pagination.pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.pages || loading}
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
