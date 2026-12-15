import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, RefreshCw } from "lucide-react";
import { getSupportTickets } from "../../src/api/adminDashboardApi";
import { getPlatformConfiguration, updatePlatformConfiguration } from "../../src/api/adminApi";
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
  AdminTableWrapper,
  fmBtnSecondary,
} from "../components/ui/AdminUI";

export default function AdminSupportTickets() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [platform, setPlatform] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getSupportTickets();
      setTickets(Array.isArray(response?.data) ? response.data : []);
      const platformResponse = await getPlatformConfiguration();
      setPlatform(platformResponse?.data || null);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          "Could not load support-ticket summary.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const saveSupport = async (event) => {
    event.preventDefault();
    if (!platform?.support) return;
    setSaving(true);
    setError("");
    try {
      await updatePlatformConfiguration({ support: platform.support });
      await loadTickets();
    } catch (requestError) {
      setError(requestError?.response?.data?.message || "Could not save support configuration.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <AdminPageHeader
        badge="Customer & Partner Support"
        icon={LifeBuoy}
        title="Support Tickets Summary"
        subtitle="Real-time summary of open support escalations exposed by the Admin dashboard endpoint."
        actions={
          <button
            type="button"
            onClick={loadTickets}
            disabled={loading}
            className={fmBtnSecondary}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#e85d3a]" : ""}`} />
            Refresh
          </button>
        }
      />

      {platform?.support && (
        <form onSubmit={saveSupport} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900">Vendor Support & Helpline Management</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {["phone", "whatsapp", "email"].map((channel) => (
              <label key={channel} className="space-y-1 text-xs font-bold text-slate-600">
                <span className="capitalize">{channel}</span>
                <input
                  value={platform.support[channel]?.value || ""}
                  onChange={(event) => setPlatform((current) => ({
                    ...current,
                    support: {
                      ...current.support,
                      [channel]: { ...current.support[channel], value: event.target.value },
                    },
                  }))}
                  className="block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 font-normal">
                  <input
                    type="checkbox"
                    checked={Boolean(platform.support[channel]?.enabled)}
                    onChange={(event) => setPlatform((current) => ({
                      ...current,
                      support: {
                        ...current.support,
                        [channel]: { ...current.support[channel], enabled: event.target.checked },
                      },
                    }))}
                  />
                  Enabled
                </label>
              </label>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              placeholder="Support hours"
              value={platform.support.supportHours || ""}
              onChange={(event) => setPlatform((current) => ({ ...current, support: { ...current.support, supportHours: event.target.value } }))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Available days (comma separated)"
              value={(platform.support.availableDays || []).join(", ")}
              onChange={(event) => setPlatform((current) => ({ ...current, support: { ...current.support, availableDays: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) } }))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <textarea
              placeholder="Support instructions"
              value={platform.support.instructions || ""}
              onChange={(event) => setPlatform((current) => ({ ...current, support: { ...current.support, instructions: event.target.value } }))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              rows={3}
            />
            <textarea
              placeholder="Support conditions"
              value={platform.support.conditions || ""}
              onChange={(event) => setPlatform((current) => ({ ...current, support: { ...current.support, conditions: event.target.value } }))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              rows={3}
            />
          </div>
          <button type="submit" disabled={saving} className={`${fmBtnSecondary} inline-flex`}>
            {saving ? "Saving..." : "Save Support Configuration"}
          </button>
        </form>
      )}

      <AdminErrorBanner message={error} onRetry={loadTickets} />

      {loading ? (
        <AdminLoadingState label="Loading support tickets..." />
      ) : (
        <AdminTableWrapper ariaLabel="Open support tickets">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-[11px] font-semibold tracking-wider text-slate-500 uppercase backdrop-blur-xs">
              <tr>
                <th className="px-5 py-3.5">Ticket ID</th>
                <th className="px-5 py-3.5">Issue Summary</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5 text-right">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <AdminEmptyState
                      icon={LifeBuoy}
                      title="No open tickets"
                      description="All support inquiries in the summary queue are resolved."
                    />
                  </td>
                </tr>
              ) : (
                tickets.map((ticket, idx) => (
                  <tr
                    key={ticket.id || idx}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-4 font-mono text-xs font-bold text-[#e85d3a]">
                      {ticket.id || "—"}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-900">
                      {ticket.issue || "—"}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {ticket.type || "General"}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          String(ticket.priority).toLowerCase() === "high"
                            ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                            : String(ticket.priority).toLowerCase() === "medium"
                              ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                              : "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
                        }`}
                      >
                        {ticket.priority || "Low"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </AdminTableWrapper>
      )}
    </div>
  );
}
