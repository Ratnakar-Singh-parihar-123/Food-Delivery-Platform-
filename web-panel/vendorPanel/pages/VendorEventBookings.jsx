import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  LoaderCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getVendorEventBookingConfigurationApi,
  getVendorEventBookingsApi,
  updateVendorEventBookingApi,
  updateVendorEventBookingConfigurationApi,
} from "../../src/api/vendorApi";
import { VendorPageHeader, vendorPrimaryButton } from "../components/VendorUI";

const DAYS = [
  ["monday", "Mon"],
  ["tuesday", "Tue"],
  ["wednesday", "Wed"],
  ["thursday", "Thu"],
  ["friday", "Fri"],
  ["saturday", "Sat"],
  ["sunday", "Sun"],
];
const EVENT_TYPES = [
  ["birthday_party", "Birthday parties"],
  ["anniversary", "Anniversaries"],
  ["family_function", "Family functions"],
  ["corporate_event", "Corporate events"],
  ["private_gathering", "Private gatherings"],
  ["other", "Other"],
];

const emptyConfig = {
  guestCapacity: 50,
  supportedEventTypes: ["birthday_party", "anniversary", "family_function"],
  availableDays: ["friday", "saturday", "sunday"],
  availableStartTimes: [],
  blockedDates: [],
  facilities: [],
  packages: [],
  cancellationPolicy: {
    customerRefundPercent: 100,
    minimumNoticeHours: 24,
    vendorCancellationRefundPercent: 100,
  },
};

const splitList = value =>
  String(value || "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);

const packageToForm = item => ({
  ...item,
  basePrice: ((item.basePricePaise || 0) / 100).toString(),
  pricePerGuest: ((item.pricePerGuestPaise || 0) / 100).toString(),
  durationText: (item.durationMinutes || []).join(", "),
  facilityText: (item.facilities || []).join(", "),
  minimumGuests: item.minimumGuests || 1,
  maximumGuests: item.maximumGuests || 50,
});

const newPackage = () => ({
  name: "",
  description: "",
  basePrice: "",
  pricePerGuest: "0",
  minimumGuests: 1,
  maximumGuests: 50,
  durationText: "120",
  facilityText: "",
  isActive: true,
});

const formatDate = value =>
  value ? new Date(value).toLocaleDateString() : "—";

export default function VendorEventBookings() {
  const [config, setConfig] = useState(emptyConfig);
  const [startTimes, setStartTimes] = useState("");
  const [blockedDates, setBlockedDates] = useState("");
  const [facilityText, setFacilityText] = useState("");
  const [bookings, setBookings] = useState([]);
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [configResponse, bookingResponse] = await Promise.all([
        getVendorEventBookingConfigurationApi(),
        getVendorEventBookingsApi(),
      ]);
      const loaded = configResponse?.data?.eventBooking || emptyConfig;
      setConfig({
        ...emptyConfig,
        ...loaded,
        supportedEventTypes:
          loaded.supportedEventTypes || emptyConfig.supportedEventTypes,
        packages: (loaded.packages || []).map(packageToForm),
        cancellationPolicy:
          loaded.cancellationPolicy || emptyConfig.cancellationPolicy,
      });
      setStartTimes((loaded.availableStartTimes || []).join(", "));
      setBlockedDates((loaded.blockedDates || []).join(", "));
      setFacilityText((loaded.facilities || []).join(", "));
      setBookings(bookingResponse?.data?.bookings || []);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to load event bookings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const activeStatus = useMemo(() => {
    if (!config.enabled) return "Waiting for Admin activation";
    return `Admin enabled · Expires ${formatDate(config.expiresAt)}`;
  }, [config.enabled, config.expiresAt]);

  const updateArray = (field, value) => {
    setConfig(current => {
      const exists = current[field].includes(value);
      return {
        ...current,
        [field]: exists
          ? current[field].filter(item => item !== value)
          : [...current[field], value],
      };
    });
  };

  const updatePackage = (index, field, value) => {
    setConfig(current => ({
      ...current,
      packages: current.packages.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const saveConfiguration = async event => {
    event.preventDefault();
    try {
      setSavingConfig(true);
      const payload = {
        guestCapacity: Number(config.guestCapacity),
        supportedEventTypes: config.supportedEventTypes,
        availableDays: config.availableDays,
        availableStartTimes: splitList(startTimes),
        blockedDates: splitList(blockedDates),
        facilities: splitList(facilityText),
        cancellationPolicy: {
          customerRefundPercent: Number(config.cancellationPolicy?.customerRefundPercent ?? 100),
          minimumNoticeHours: Number(config.cancellationPolicy?.minimumNoticeHours ?? 24),
          vendorCancellationRefundPercent: Number(config.cancellationPolicy?.vendorCancellationRefundPercent ?? 100),
        },
        packages: config.packages.map(item => ({
          ...(item._id ? { _id: item._id } : {}),
          name: item.name,
          description: item.description,
          basePricePaise: Math.round(Number(item.basePrice) * 100),
          pricePerGuestPaise: Math.round(Number(item.pricePerGuest) * 100),
          minimumGuests: Number(item.minimumGuests),
          maximumGuests: Number(item.maximumGuests),
          durationMinutes: splitList(item.durationText).map(Number),
          facilities: splitList(item.facilityText),
          isActive: item.isActive !== false,
        })),
      };
      const response = await updateVendorEventBookingConfigurationApi(payload);
      const saved = response?.data?.eventBooking;
      if (!saved) throw new Error("The server returned no event package settings");
      setConfig(current => ({
        ...current,
        ...saved,
        packages: (saved.packages || []).map(packageToForm),
      }));
      toast.success("Event packages and availability saved");
    } catch (error) {
      toast.error(
        error?.response?.data?.message || error.message || "Unable to save event settings",
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleBookingAction = async (booking, action) => {
    const body = { action };
    if (action === "quote") {
      const draft = quoteDrafts[booking._id] || {};
      body.totalPaise = Math.round(Number(draft.total) * 100);
      body.advancePaise = Math.round(Number(draft.advance) * 100);
      body.validityHours = Number(draft.validityHours || 48);
      body.note = draft.note || "";
    }
    try {
      setActiveBookingId(booking._id);
      await updateVendorEventBookingApi(booking._id, body);
      toast.success(
        action === "quote"
          ? "Quotation sent to customer"
          : action === "complete"
            ? "Event marked completed"
            : "Event request rejected",
      );
      await loadData();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Unable to update the event request");
    } finally {
      setActiveBookingId("");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-orange-500" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <VendorPageHeader
        eyebrow="Celebrations at your venue"
        icon={Sparkles}
        title="Event booking"
        subtitle="Create packages, control availability and send custom quotations for private events."
        actions={
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-black ${
              activeStatus === "Live for customers"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {activeStatus}
          </span>
        }
      />

      <form onSubmit={saveConfiguration} className="space-y-5">
        <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-orange-500" />
            <h2 className="text-base font-black text-slate-900">Availability & facilities</h2>
          </div>
          <p className="text-xs text-slate-500">
            Event booking stays hidden from customers until an Admin enables it for your venue.
          </p>

          <div>
            <label className="text-xs font-bold text-slate-600">Maximum overlapping guest capacity</label>
            <input
              type="number"
              min="1"
              max="2000"
              value={config.guestCapacity}
              onChange={event => setConfig(current => ({ ...current, guestCapacity: event.target.value }))}
              className="mt-1 block w-full max-w-xs rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              required
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-slate-600">Supported event types</p>
            <div className="flex flex-wrap gap-2">
              {EVENT_TYPES.map(([value, label]) => {
                const selected = config.supportedEventTypes.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updateArray("supportedEventTypes", value)}
                    className={`rounded-full px-3 py-2 text-xs font-bold ${
                      selected
                        ? "bg-orange-100 text-orange-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {selected ? <Check className="mr-1 inline h-3.5 w-3.5" /> : null}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-slate-600">Available days</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(([value, label]) => {
                const selected = config.availableDays.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updateArray("availableDays", value)}
                    className={`min-w-12 rounded-xl px-3 py-2 text-xs font-bold ${
                      selected
                        ? "bg-orange-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["Start times", startTimes, setStartTimes, "17:00, 19:00"],
              ["Blocked dates (YYYY-MM-DD)", blockedDates, setBlockedDates, "2026-12-25"],
              ["Available facilities", facilityText, setFacilityText, "Decoration, Projector, Parking"],
            ].map(([label, value, setter, placeholder]) => (
              <label key={label} className="text-xs font-bold text-slate-600">
                {label}
                <input
                  value={value}
                  onChange={event => setter(event.target.value)}
                  placeholder={placeholder}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-orange-400"
                />
              </label>
            ))}
          </div>

          <div className="grid gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-600">
              Customer refund (%)
              <input
                type="number"
                min="0"
                max="100"
                value={config.cancellationPolicy?.customerRefundPercent ?? 100}
                onChange={event => setConfig(current => ({
                  ...current,
                  cancellationPolicy: {
                    ...current.cancellationPolicy,
                    customerRefundPercent: event.target.value,
                  },
                }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </label>
            <label className="text-xs font-bold text-slate-600">
              Minimum notice (hours)
              <input
                type="number"
                min="0"
                max="8760"
                value={config.cancellationPolicy?.minimumNoticeHours ?? 24}
                onChange={event => setConfig(current => ({
                  ...current,
                  cancellationPolicy: {
                    ...current.cancellationPolicy,
                    minimumNoticeHours: event.target.value,
                  },
                }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </label>
            <label className="text-xs font-bold text-slate-600">
              Vendor cancellation refund (%)
              <input
                type="number"
                min="0"
                max="100"
                value={config.cancellationPolicy?.vendorCancellationRefundPercent ?? 100}
                onChange={event => setConfig(current => ({
                  ...current,
                  cancellationPolicy: {
                    ...current.cancellationPolicy,
                    vendorCancellationRefundPercent: event.target.value,
                  },
                }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-orange-400"
              />
            </label>
          </div>

        </section>

        <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">Event packages</h2>
              <p className="mt-1 text-xs text-slate-500">
                Customers see these package starting prices; you still send a custom quotation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfig(current => ({ ...current, packages: [...current.packages, newPackage()] }))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700"
            >
              <Plus className="h-4 w-4" /> Add package
            </button>
          </div>

          {config.packages.length ? (
            <div className="space-y-3">
              {config.packages.map((item, index) => (
                <article key={item._id || `new-${index}`} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-black text-slate-700">Package {index + 1}</p>
                    <button
                      type="button"
                      aria-label="Remove event package"
                      onClick={() => setConfig(current => ({ ...current, packages: current.packages.filter((_, packageIndex) => packageIndex !== index) }))}
                      className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      ["Package name", "name", "Family celebration"],
                      ["Starting price (₹)", "basePrice", "10000"],
                      ["Price per guest (₹)", "pricePerGuest", "500"],
                      ["Minimum guests", "minimumGuests", "10"],
                      ["Maximum guests", "maximumGuests", String(config.guestCapacity)],
                      ["Durations in minutes", "durationText", "120, 180, 240"],
                      ["Package facilities", "facilityText", "Buffet, Stage"],
                    ].map(([label, field, placeholder]) => (
                      <label key={field} className="text-[11px] font-bold text-slate-500">
                        {label}
                        <input
                          type={["minimumGuests", "maximumGuests"].includes(field) ? "number" : "text"}
                          min={["minimumGuests", "maximumGuests"].includes(field) ? 1 : undefined}
                          value={item[field] ?? ""}
                          onChange={event => updatePackage(index, field, event.target.value)}
                          placeholder={placeholder}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-orange-400"
                        />
                      </label>
                    ))}
                    <label className="text-[11px] font-bold text-slate-500 sm:col-span-2 lg:col-span-3">
                      Package description
                      <textarea
                        value={item.description || ""}
                        onChange={event => updatePackage(index, "description", event.target.value)}
                        maxLength={500}
                        rows={2}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal outline-none focus:border-orange-400"
                      />
                    </label>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-orange-200 bg-orange-50/40 px-5 py-8 text-center text-xs text-slate-500">
              Add at least one package before requesting Admin activation.
            </div>
          )}
        </section>

        <div className="flex justify-end">
          <button type="submit" disabled={savingConfig} className={vendorPrimaryButton}>
            {savingConfig ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save event setup
          </button>
        </div>
      </form>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-orange-500" />
          <h2 className="text-lg font-black text-slate-900">Event requests</h2>
        </div>
        {bookings.length ? (
          <div className="space-y-3">
            {bookings.map(booking => {
              const customer = booking.customerSnapshot || {};
              const draft = quoteDrafts[booking._id] || {};
              const isBusy = activeBookingId === booking._id;
              return (
                <article key={booking._id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-black text-slate-900">
                        {booking.eventType === "other"
                          ? booking.customEventType
                          : EVENT_TYPES.find(([value]) => value === booking.eventType)?.[1]}
                        {" · "}{booking.packageSnapshot?.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(booking.dateKey)} at {booking.startTime} · {booking.guestCount} guests · {booking.durationMinutes} min
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {customer.name || booking.customer?.firstName || "Customer"}
                        {customer.phone ? ` · ${customer.phone}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-orange-50 px-3 py-1 text-[10px] font-black uppercase text-orange-700">
                      {booking.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  {booking.specialNotes ? (
                    <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                      {booking.specialNotes}
                    </p>
                  ) : null}
                  {booking.requestedFacilities?.length ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Requested: {booking.requestedFacilities.join(", ")}
                    </p>
                  ) : null}

                  {booking.status === "pending" ? (
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        ["Total quote (₹)", "total", "15000"],
                        ["Advance (₹)", "advance", "3000"],
                        ["Valid for hours", "validityHours", "48"],
                      ].map(([label, field, placeholder]) => (
                        <label key={field} className="text-[10px] font-bold text-slate-500">
                          {label}
                          <input
                            type="number"
                            min="1"
                            value={draft[field] ?? ""}
                            onChange={event => setQuoteDrafts(current => ({ ...current, [booking._id]: { ...current[booking._id], [field]: event.target.value } }))}
                            placeholder={placeholder}
                            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal"
                          />
                        </label>
                      ))}
                      <label className="text-[10px] font-bold text-slate-500 sm:col-span-2 lg:col-span-4">
                        Quote details
                        <textarea
                          value={draft.note || ""}
                          onChange={event => setQuoteDrafts(current => ({ ...current, [booking._id]: { ...current[booking._id], note: event.target.value } }))}
                          rows={2}
                          maxLength={1000}
                          placeholder="Explain what is included in your quotation"
                          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-normal"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingAction(booking, "quote")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {isBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          Send quotation
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleBookingAction(booking, "reject")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 disabled:opacity-50"
                        >
                          <X className="h-4 w-4" /> Decline
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {booking.status === "confirmed" ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-bold text-emerald-700">
                        Advance paid · ₹{((booking.payment?.amountPaise || 0) / 100).toLocaleString("en-IN")}
                      </p>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleBookingAction(booking, "complete")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {isBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        Mark completed
                      </button>
                    </div>
                  ) : null}
                  {booking.payment?.status === "paid" ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                      <Clock3 className="h-3.5 w-3.5" /> Payment verified by FoodMitra
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No event requests yet. Customer requests will appear here after Admin activation.
          </div>
        )}
      </section>
    </div>
  );
}
