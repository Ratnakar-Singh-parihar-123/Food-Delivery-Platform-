import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { MapPin, RefreshCw, Search, X } from "lucide-react";
import {
  getVendorServiceAreaRequests,
  reviewVendorServiceAreaRequest,
} from "../../src/api/adminApi";
import {
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
  AdminSurface,
  fmBtnPrimary,
  fmBtnSecondary,
  fmInputClass,
} from "../components/ui/AdminUI";

export default function AdminServiceAreaRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getVendorServiceAreaRequests({ status });
      setRequests(response?.data?.requests || []);
    } catch (loadError) {
      setError(loadError?.response?.data?.message || "Unable to load service-area requests.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (request) => {
    try {
      await reviewVendorServiceAreaRequest(request._id, "approved");
      toast.success("Service area approved.");
      await load();
    } catch (reviewError) {
      toast.error(reviewError?.response?.data?.message || "Unable to approve request.");
    }
  };

  const reject = async () => {
    if (!rejectTarget || rejectionReason.trim().length < 5) {
      toast.error("Add a clear rejection reason.");
      return;
    }
    try {
      await reviewVendorServiceAreaRequest(
        rejectTarget._id,
        "rejected",
        rejectionReason.trim(),
      );
      toast.success("Service area rejected.");
      setRejectTarget(null);
      setRejectionReason("");
      await load();
    } catch (reviewError) {
      toast.error(reviewError?.response?.data?.message || "Unable to reject request.");
    }
  };

  const filtered = requests.filter((request) => {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    const vendor = request.vendorId;
    return [
      request.name,
      vendor?.businessName,
      vendor?.ownerFirstName,
      vendor?.ownerLastName,
      ...request.pinCodes,
      ...request.localities,
    ].some((value) => String(value || "").toLowerCase().includes(needle));
  });

  if (loading) return <AdminLoadingState label="Loading service-area requests..." />;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Geo Coverage"
        icon={MapPin}
        title="Service Area Requests"
        subtitle="Review vendor location and radius requests before activation."
        actions={
          <button type="button" className={fmBtnSecondary} onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />
      <AdminErrorBanner message={error} onRetry={load} />

      <AdminSurface>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${fmInputClass} !mt-0 pl-9`}
              placeholder="Search vendor, PIN code or locality"
            />
          </div>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={`${fmInputClass} !mt-0`}
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Vendor</th>
                <th className="px-5 py-3 text-left">Area</th>
                <th className="px-5 py-3 text-right">Coordinates</th>
                <th className="px-5 py-3 text-right">Radius</th>
                <th className="px-5 py-3 text-left">PIN / locality</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((request) => (
                <tr key={request._id}>
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">
                      {request.vendorId?.businessName ||
                        `${request.vendorId?.ownerFirstName || ""} ${request.vendorId?.ownerLastName || ""}`.trim() ||
                        String(request.vendorId)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{String(request.vendorId?._id || request.vendorId)}</p>
                  </td>
                  <td className="px-5 py-4 font-semibold">{request.name}</td>
                  <td className="px-5 py-4 text-right font-mono text-xs">
                    {request.latitude.toFixed(5)}, {request.longitude.toFixed(5)}
                  </td>
                  <td className="px-5 py-4 text-right">{(request.radiusMetres / 1000).toFixed(1)} km</td>
                  <td className="px-5 py-4">
                    <p className="text-xs">{request.pinCodes?.join(", ") || "—"}</p>
                    <p className="mt-1 text-xs text-slate-500">{request.localities?.join(", ") || "—"}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize">
                      {request.status}
                    </span>
                    {request.rejectionReason && (
                      <p className="mt-2 max-w-48 text-xs text-rose-600">{request.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {request.status === "pending" ? (
                      <div className="flex justify-end gap-2">
                        <button type="button" className={fmBtnSecondary} onClick={() => setRejectTarget(request)}>
                          Reject
                        </button>
                        <button type="button" className={fmBtnPrimary} onClick={() => approve(request)}>
                          Approve
                        </button>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    No service-area requests match this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AdminSurface>

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-950">Reject service area</h3>
              <button type="button" onClick={() => setRejectTarget(null)} className="rounded-lg p-2 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-500">{rejectTarget.name}</p>
            <label className="mt-4 block text-xs font-bold text-slate-600">
              Rejection reason
              <textarea
                value={rejectionReason}
                onChange={(event) => setRejectionReason(event.target.value)}
                className={`${fmInputClass} min-h-24`}
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={fmBtnSecondary} onClick={() => setRejectTarget(null)}>Cancel</button>
              <button type="button" className={fmBtnPrimary} onClick={reject}>Reject request</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
