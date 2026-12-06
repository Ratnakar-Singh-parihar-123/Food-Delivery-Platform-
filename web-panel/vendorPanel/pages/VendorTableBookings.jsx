import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Clock3, LoaderCircle, Plus, Save, Users } from "lucide-react";
import toast from "react-hot-toast";
import {
  getVendorTableBookingScheduleApi,
  getVendorTableBookingsApi,
  saveVendorTableBookingScheduleApi,
  updateVendorTableBookingStatusApi,
} from "../../src/api/vendorApi";

const DAYS = [
  ["monday", "Mon"],
  ["tuesday", "Tue"],
  ["wednesday", "Wed"],
  ["thursday", "Thu"],
  ["friday", "Fri"],
  ["saturday", "Sat"],
  ["sunday", "Sun"],
];

const createEmptySlot = () => ({
  label: "",
  startTime: "18:00",
  endTime: "20:00",
  capacity: 10,
  tableTypes: [],
});

const createEmptyTable = () => ({
  identifier: "",
  type: "Standard",
  capacity: 2,
  bookingDurationMinutes: 120,
  minimumGuests: 1,
  minimumSpendRupees: "",
  section: "",
  isAvailable: true,
});

export default function VendorTableBookings() {
  const [schedule, setSchedule] = useState({
    enabled: false,
    days: [],
    slots: [],
    tables: [],
    blockedDates: [],
    maxGuests: 12,
    maxDaysInAdvance: 30,
    startsAt: null,
    expiresAt: null,
  });
  const [blockedDatesText, setBlockedDatesText] = useState("");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bookingAction, setBookingAction] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const response = await getVendorTableBookingScheduleApi();
      const config = response?.data || {};
      setError("");
      setSchedule({
        ...config,
        days: config.days || [],
        slots: config.slots || [],
        tables: config.tables || [],
        blockedDates: config.blockedDates || [],
      });
      setBlockedDatesText((config.blockedDates || []).join("\n"));
      if (config.enabled) {
        const bookingsResponse = await getVendorTableBookingsApi({ limit: 50 });
        setBookings(bookingsResponse?.data?.bookings || []);
      } else {
        setBookings([]);
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load table reservation settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const response = await getVendorTableBookingScheduleApi();
        if (!active) return;
        const config = response?.data || {};
        setError("");
        setSchedule({
          ...config,
          days: config.days || [],
          slots: config.slots || [],
          tables: config.tables || [],
          blockedDates: config.blockedDates || [],
        });
        setBlockedDatesText((config.blockedDates || []).join("\n"));
        if (config.enabled) {
          const bookingsResponse = await getVendorTableBookingsApi({ limit: 50 });
          if (active) setBookings(bookingsResponse?.data?.bookings || []);
        } else {
          setBookings([]);
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load table reservation settings.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, []);

  const updateSchedule = (key, value) =>
    setSchedule((current) => ({ ...current, [key]: value }));

  const updateSlot = (index, key, value) => {
    setSchedule((current) => ({
      ...current,
      slots: current.slots.map((slot, slotIndex) =>
        slotIndex === index ? { ...slot, [key]: value } : slot,
      ),
    }));
  };

  const updateTable = (index, key, value) => {
    updateSchedule(
      "tables",
      (schedule.tables || []).map((table, tableIndex) =>
        tableIndex === index ? { ...table, [key]: value } : table,
      ),
    );
  };

  const saveSchedule = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const blockedDates = blockedDatesText
        .split(/\r?\n/)
        .map((date) => date.trim())
        .filter(Boolean);
      await saveVendorTableBookingScheduleApi({
        days: schedule.days,
        slots: schedule.slots.map((slot) => ({
          ...(slot._id ? { _id: slot._id } : {}),
          label: slot.label,
          startTime: slot.startTime,
          endTime: slot.endTime,
          capacity: Number(slot.capacity),
          tableTypes: Array.isArray(slot.tableTypes)
            ? slot.tableTypes
            : String(slot.tableTypes || "")
                .split(",")
                .map((type) => type.trim())
                .filter(Boolean),
        })),
        maxGuests: Number(schedule.maxGuests),
        maxDaysInAdvance: Number(schedule.maxDaysInAdvance),
        blockedDates,
        tables: (schedule.tables || []).map((table) => ({
          ...(table._id ? { _id: table._id } : {}),
          identifier: table.identifier,
          type: table.type,
          capacity: Number(table.capacity),
          bookingDurationMinutes: Number(table.bookingDurationMinutes),
          minimumGuests: Number(table.minimumGuests),
          minimumSpendPaise: Math.round(Number(table.minimumSpendRupees || 0) * 100),
          section: table.section || "",
          isAvailable: table.isAvailable !== false,
        })),
      });
      toast.success("Reservation schedule saved.");
      await loadData();
    } catch (requestError) {
      toast.error(
        requestError.response?.data?.message ||
          "Could not save the reservation schedule.",
      );
    } finally {
      setSaving(false);
    }
  };

  const changeBookingStatus = async (booking, status) => {
    setBookingAction(booking._id);
    try {
      await updateVendorTableBookingStatusApi(booking._id, status);
      toast.success(`Reservation ${status}.`);
      await loadData();
    } catch (requestError) {
      toast.error(
        requestError.response?.data?.message ||
          "Could not update this reservation.",
      );
    } finally {
      setBookingAction("");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-72 items-center justify-center gap-3 text-sm text-slate-500">
        <LoaderCircle className="h-5 w-5 animate-spin text-orange-500" />
        Loading reservation settings…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-600">
          Restaurant reservations
        </p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Table booking setup
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Configure your weekly availability. Reservations remain hidden from
          customers until an Admin activates this feature.
        </p>
        {schedule.enabled ? (
          <div className="mt-4 inline-flex rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
            Table reservations are active through{" "}
            {schedule.expiresAt
              ? new Date(schedule.expiresAt).toLocaleDateString()
              : "the configured expiry date"}
          </div>
        ) : (
          <div className="mt-4 inline-flex rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700">
            Setup only · awaiting Admin activation
          </div>
        )}
      </header>

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <span>{error}</span>
          <button type="button" onClick={loadData} className="font-bold underline">
            Retry
          </button>
        </div>
      ) : null}

      <form
        onSubmit={saveSchedule}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-orange-600" />
          <h2 className="text-lg font-extrabold text-slate-900">
            Availability and capacity
          </h2>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Capacity is the maximum number of separate reservations per time slot.
        </p>

        <div className="mt-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            Open reservation days
          </p>
          <div className="flex flex-wrap gap-2">
            {DAYS.map(([day, label]) => {
              const selected = schedule.days.includes(day);
              return (
                <button
                  type="button"
                  key={day}
                  aria-pressed={selected}
                  onClick={() =>
                    updateSchedule(
                      "days",
                      selected
                        ? schedule.days.filter((value) => value !== day)
                        : [...schedule.days, day],
                    )
                  }
                  className={`min-w-14 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? "bg-orange-500 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-600">
            Maximum guests per reservation
            <input
              type="number"
              min="1"
              max="100"
              required
              value={schedule.maxGuests}
              onChange={(event) =>
                updateSchedule("maxGuests", event.target.value)
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-orange-400"
            />
          </label>
          <label className="text-xs font-bold text-slate-600">
            Booking window (days ahead)
            <input
              type="number"
              min="1"
              max="365"
              required
              value={schedule.maxDaysInAdvance}
              onChange={(event) =>
                updateSchedule("maxDaysInAdvance", event.target.value)
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-orange-400"
            />
          </label>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-slate-900">Time slots</h3>
            <p className="text-xs text-slate-500">
              Set the reservation window and available table types.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              updateSchedule("slots", [...schedule.slots, createEmptySlot()])
            }
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-orange-200 px-3 text-xs font-bold text-orange-700 hover:bg-orange-50"
          >
            <Plus className="h-4 w-4" />
            Add slot
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {schedule.slots.map((slot, index) => (
            <div
              key={slot._id || `new-slot-${index}`}
              className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <label className="text-[11px] font-bold text-slate-500">
                Label
                <input
                  required
                  maxLength="60"
                  value={slot.label}
                  onChange={(event) =>
                    updateSlot(index, "label", event.target.value)
                  }
                  placeholder="Dinner"
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                Start
                <input
                  required
                  type="time"
                  value={slot.startTime}
                  onChange={(event) =>
                    updateSlot(index, "startTime", event.target.value)
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                End
                <input
                  required
                  type="time"
                  value={slot.endTime}
                  onChange={(event) =>
                    updateSlot(index, "endTime", event.target.value)
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                Reservations
                <input
                  required
                  type="number"
                  min="1"
                  max="500"
                  value={slot.capacity}
                  onChange={(event) =>
                    updateSlot(index, "capacity", event.target.value)
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                Table types
                <input
                  value={
                    Array.isArray(slot.tableTypes)
                      ? slot.tableTypes.join(", ")
                      : slot.tableTypes
                  }
                  onChange={(event) =>
                    updateSlot(index, "tableTypes", event.target.value)
                  }
                  placeholder="Indoor, Patio"
                  className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="sm:col-span-2 lg:col-span-5 lg:flex lg:justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateSchedule(
                      "slots",
                      schedule.slots.filter((_, slotIndex) => slotIndex !== index),
                    )
                  }
                  className="text-xs font-bold text-rose-600 hover:text-rose-700"
                >
                  Remove slot
                </button>
              </div>
            </div>
          ))}
          {schedule.slots.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
              Add at least one time slot before requesting activation.
            </p>
          ) : null}
        </div>

        <div className="mt-7 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-900">Table inventory</h3>
              <p className="text-xs text-slate-500">Specific tables are locked against overlapping reservations.</p>
            </div>
            <button
              type="button"
              onClick={() => updateSchedule("tables", [...(schedule.tables || []), createEmptyTable()])}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-orange-200 px-3 text-xs font-bold text-orange-700 hover:bg-orange-50"
            >
              <Plus className="h-4 w-4" /> Add table
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {(schedule.tables || []).map((table, index) => (
              <div key={table._id || `new-table-${index}`} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-[11px] font-bold text-slate-500">
                  Table identifier
                  <input required maxLength={30} value={table.identifier} onChange={(event) => updateTable(index, "identifier", event.target.value)} placeholder="T1" className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Type
                  <input required maxLength={40} value={table.type} onChange={(event) => updateTable(index, "type", event.target.value)} placeholder="Patio" className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Seats
                  <input required type="number" min="1" max="100" value={table.capacity} onChange={(event) => updateTable(index, "capacity", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Booking duration (minutes)
                  <input required type="number" min="15" max="1440" value={table.bookingDurationMinutes || 120} onChange={(event) => updateTable(index, "bookingDurationMinutes", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Minimum guests
                  <input required type="number" min="1" max={Number(table.capacity) || 100} value={table.minimumGuests || 1} onChange={(event) => updateTable(index, "minimumGuests", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Minimum spend (₹)
                  <input type="number" min="0" step="0.01" value={table.minimumSpendRupees ?? ((table.minimumSpendPaise || 0) / 100)} onChange={(event) => updateTable(index, "minimumSpendRupees", event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <label className="text-[11px] font-bold text-slate-500">
                  Section
                  <input maxLength={60} value={table.section || ""} onChange={(event) => updateTable(index, "section", event.target.value)} placeholder="Indoor" className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900" />
                </label>
                <div className="flex items-end justify-between gap-3">
                  <label className="flex items-center gap-2 pb-2 text-xs font-bold text-slate-600">
                    <input type="checkbox" checked={table.isAvailable !== false} onChange={(event) => updateTable(index, "isAvailable", event.target.checked)} />
                    Available
                  </label>
                  <button type="button" onClick={() => updateSchedule("tables", schedule.tables.filter((_, tableIndex) => tableIndex !== index))} className="pb-2 text-xs font-bold text-rose-600">Remove</button>
                </div>
              </div>
            ))}
            {!schedule.tables?.length && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No individual tables configured. Existing slot-capacity reservations remain available.</p>}
          </div>
        </div>

        <label className="mt-5 block text-xs font-bold text-slate-600">
          Blocked dates{" "}
          <span className="font-medium text-slate-400">
            (one YYYY-MM-DD date per line)
          </span>
          <textarea
            rows={3}
            value={blockedDatesText}
            onChange={(event) => setBlockedDatesText(event.target.value)}
            placeholder="2026-12-25"
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-orange-400"
          />
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Reservation fee: <strong>Free</strong> in this release.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-60"
          >
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save schedule
          </button>
        </div>
      </form>

      {schedule.enabled ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-orange-600" />
            <h2 className="text-lg font-extrabold text-slate-900">
              Reservation requests
            </h2>
          </div>
          {bookings.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
              No reservations have been received.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {bookings.map((booking) => (
                <article
                  key={booking._id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">
                      {booking.customerSnapshot?.name || "Customer"} ·{" "}
                      {booking.guests} guests
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {booking.dateKey}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        {booking.slotLabel} · {booking.startTime}–{booking.endTime}
                      </span>
                      {booking.tableType ? <span>{booking.tableType}</span> : null}
                    </p>
                    {booking.specialRequests ? (
                      <p className="mt-2 text-xs text-slate-600">
                        Request: {booking.specialRequests}
                      </p>
                    ) : null}
                  </div>
                  {booking.status === "pending" ? (
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        disabled={bookingAction === booking._id}
                        onClick={() => changeBookingStatus(booking, "rejected")}
                        className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={bookingAction === booking._id}
                        onClick={() => changeBookingStatus(booking, "confirmed")}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : booking.status === "confirmed" ? (
                    <button
                      type="button"
                      disabled={bookingAction === booking._id}
                      onClick={() => changeBookingStatus(booking, "completed")}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"
                    >
                      Mark completed
                    </button>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold capitalize text-slate-600">
                      {booking.status}
                    </span>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
