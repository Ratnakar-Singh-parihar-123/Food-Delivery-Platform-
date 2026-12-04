import { useEffect, useState, useMemo } from "react";
import {
  Search,
  Users,
  LoaderCircle,
  AlertCircle,
  Phone,
  RefreshCw,
  ShoppingBag,
  IndianRupee,
  Calendar,
  X,
  ExternalLink,
} from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";

import { getVendorCustomersApi } from "../../src/api/vendorApi";

export default function VendorCustomers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  const fetchCustomers = async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      else setRefreshing(true);

      const response = await getVendorCustomersApi();
      const list = response?.data?.customers || (Array.isArray(response?.data) ? response.data : []);
      setCustomers(list);
    } catch (err) {
      console.error("Customers error:", err);
      toast.error(err?.response?.data?.message || "Failed to load customers.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCustomers(true);
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.toLowerCase().trim();
    return customers.filter((item) => {
      const name = `${item.customer?.firstName || ""} ${
        item.customer?.lastName || ""
      }`.toLowerCase();
      const phone = (item.customer?.phone || "").toLowerCase();
      return name.includes(q) || phone.includes(q);
    });
  }, [customers, search]);

  const totalSpentAll = useMemo(() => {
    return customers.reduce((sum, c) => sum + Number(c.totalSpent || 0), 0);
  }, [customers]);

  if (loading) {
    return (
      <div className="flex min-h-[450px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading your customer base...</p>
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
              <Users className="w-6 h-6" />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Customer Relationships
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-50 text-orange-600 border border-orange-200">
              {customers.length} Diners
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Insights on repeat customer orders, spending, and order history with your restaurant.
          </p>
        </div>

        <button
          onClick={() => fetchCustomers(false)}
          className="p-2.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition self-start sm:self-center"
          title="Refresh customers"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ─── Metrics ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Unique Customers
          </p>
          <h3 className="mt-1 text-2xl font-black text-slate-900">{customers.length}</h3>
          <p className="mt-1 text-xs text-emerald-600 font-semibold">Active diner base</p>
        </div>

        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Repeat Diners (2+ Orders)
          </p>
          <h3 className="mt-1 text-2xl font-black text-orange-600">
            {customers.filter((c) => (c.totalOrders || 0) > 1).length}
          </h3>
          <p className="mt-1 text-xs text-slate-400 font-semibold">Loyal customer count</p>
        </div>

        <div className="p-5 bg-white border border-slate-100 rounded-3xl shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Customer Spending
          </p>
          <h3 className="mt-1 text-2xl font-black text-slate-900">₹{totalSpentAll.toFixed(2)}</h3>
          <p className="mt-1 text-xs text-blue-600 font-semibold">Lifetime gross revenue</p>
        </div>
      </div>

      {/* ─── Search ─── */}
      <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-2xl flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer by name or phone..."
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
        <p className="text-xs text-slate-400 font-semibold hidden sm:block">
          Showing {filtered.length} customers
        </p>
      </div>

      {/* ─── Table ─── */}
      <div className="p-4 bg-white border border-slate-100 shadow-sm rounded-3xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Users className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
            <h4 className="mt-3 text-base font-black text-slate-800">No customers found</h4>
            <p className="mt-1 text-xs text-slate-400">
              Customers who order from your restaurant will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="pb-3 pl-2">Customer Name</th>
                  <th className="pb-3">Phone</th>
                  <th className="pb-3">Total Orders</th>
                  <th className="pb-3">Delivered</th>
                  <th className="pb-3">Total Spent</th>
                  <th className="pb-3 pr-2">Last Order Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filtered.map((item, idx) => (
                  <tr key={item.customer?._id || idx} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 pl-2">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center font-bold text-xs uppercase">
                          {item.customer?.firstName?.charAt(0) || "C"}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-sm">
                            {item.customer?.firstName} {item.customer?.lastName || ""}
                          </p>
                          <span className="text-[10px] text-slate-400 font-mono">
                            ID: {String(item.customer?._id || "").slice(-6)}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5">
                      {item.customer?.phone ? (
                        <a
                          href={`tel:${item.customer.phone}`}
                          className="font-bold text-slate-700 hover:text-orange-600 inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3 text-slate-400" />
                          {item.customer.phone}
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3.5 font-bold text-slate-900">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-800">
                        {item.totalOrders || 1} orders
                      </span>
                    </td>

                    <td className="py-3.5 font-semibold text-emerald-600">
                      {item.deliveredOrders || 0} completed
                    </td>

                    <td className="py-3.5 font-black text-slate-900 text-sm">
                      ₹{Number(item.totalSpent || 0).toFixed(2)}
                    </td>

                    <td className="py-3.5 pr-2 text-slate-400">
                      {item.lastOrderAt
                        ? format(new Date(item.lastOrderAt), "dd MMM yyyy, hh:mm a")
                        : "Recent"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
