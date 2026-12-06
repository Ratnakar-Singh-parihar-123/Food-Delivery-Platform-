import { useCallback, useEffect, useState } from "react";
import { BedDouble, CalendarDays, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { useVendor } from "../../src/context/VendorContext";
import {
  createVendorHotelRoomApi,
  getVendorHotelRoomsApi,
  getVendorRoomReservationSettlementsApi,
  getVendorRoomReservationsApi,
  updateVendorHotelRoomApi,
  updateVendorRoomReservationStatusApi,
} from "../../src/api/vendorApi";

const initialRoom = {
  roomNumber: "",
  roomType: "",
  capacity: 2,
  priceRupees: "",
  advancePercent: 0,
  checkInTime: "14:00",
  checkOutTime: "11:00",
  allowPayAtVenue: true,
};

const formatMoney = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format((Number(paise) || 0) / 100);

export default function VendorRooms() {
  const { vendor } = useVendor();
  const [rooms, setRooms] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [form, setForm] = useState(initialRoom);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [roomResponse, reservationResponse, settlementResponse] = await Promise.all([
        getVendorHotelRoomsApi(),
        getVendorRoomReservationsApi({ limit: 50 }),
        getVendorRoomReservationSettlementsApi(),
      ]);
      setRooms(roomResponse?.data?.rooms || []);
      setReservations(reservationResponse?.data?.reservations || []);
      setSettlements(settlementResponse?.data?.settlements || []);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load room inventory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const createRoom = async (event) => {
    event.preventDefault();
    const rupees = Number(form.priceRupees);
    if (!Number.isFinite(rupees) || rupees < 0 || !Number.isSafeInteger(Math.round(rupees * 100))) {
      toast.error("Enter a valid nightly price.");
      return;
    }
    setSaving(true);
    try {
      const payload = new FormData();
      payload.append("roomNumber", form.roomNumber.trim());
      payload.append("roomType", form.roomType.trim());
      payload.append("capacity", String(Number(form.capacity)));
      payload.append("pricePerNightPaise", String(Math.round(rupees * 100)));
      payload.append("advanceBps", String(Number(form.advancePercent) * 100));
      payload.append("checkInTime", form.checkInTime);
      payload.append("checkOutTime", form.checkOutTime);
      payload.append("allowPayAtVenue", String(form.allowPayAtVenue));
      images.forEach((image) => payload.append("images", image));
      await createVendorHotelRoomApi(payload);
      setForm(initialRoom);
      setImages([]);
      toast.success("Room added to inventory.");
      await loadData();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || "Could not add this room.");
    } finally {
      setSaving(false);
    }
  };

  const toggleRoomAvailability = async (room) => {
    setBusyId(String(room._id));
    try {
      const payload = new FormData();
      payload.append("isAvailable", String(!room.isAvailable));
      await updateVendorHotelRoomApi(room._id, payload);
      toast.success(room.isAvailable ? "Room paused." : "Room is available again.");
      await loadData();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || "Could not update room availability.");
    } finally {
      setBusyId("");
    }
  };

  const decideReservation = async (reservationId, status) => {
    setBusyId(reservationId);
    try {
      await updateVendorRoomReservationStatusApi(reservationId, status);
      toast.success(`Reservation ${status}.`);
      await loadData();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || "Could not update reservation.");
    } finally {
      setBusyId("");
    }
  };

  if (vendor?.businessType !== "hotel") {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        Room management is available to approved hotel accounts.
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-orange-600">Hospitality</p>
          <h1 className="text-2xl font-bold text-slate-900">Room inventory</h1>
          <p className="mt-1 text-sm text-slate-500">Manage availability, pricing, and guest reservations.</p>
        </div>
        <button type="button" onClick={loadData} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      <section className="grid gap-6 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <form onSubmit={createRoom} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900"><Plus className="h-5 w-5 text-orange-600" /> Add a room</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Room number
              <input required maxLength={30} value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-slate-700">Room type
              <input required maxLength={80} value={form.roomType} onChange={(e) => setForm({ ...form, roomType: e.target.value })} placeholder="Standard, Deluxe..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-slate-700">Guest capacity
              <input required type="number" min="1" max="20" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-slate-700">Price per night (₹)
              <input required type="number" min="0" step="0.01" value={form.priceRupees} onChange={(e) => setForm({ ...form, priceRupees: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-slate-700">Online advance (%)
              <input required type="number" min="0" max="100" step="1" value={form.advancePercent} onChange={(e) => setForm({ ...form, advancePercent: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-slate-700">Room images
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setImages([...e.target.files].slice(0, 12))} className="mt-1 block w-full text-sm" />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.allowPayAtVenue} onChange={(e) => setForm({ ...form, allowPayAtVenue: e.target.checked })} />
            Allow payment at the hotel
          </label>
          <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add room
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900"><BedDouble className="h-5 w-5 text-orange-600" /> Inventory ({rooms.length})</h2>
          {loading ? <div className="flex items-center gap-2 py-8 text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading rooms…</div> : rooms.length === 0 ? <p className="py-8 text-sm text-slate-500">No rooms configured yet.</p> : (
            <div className="space-y-3">
              {rooms.map((room) => (
                <article key={room._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4">
                  <div>
                    <p className="font-semibold text-slate-900">{room.roomType} · {room.roomNumber}</p>
                    <p className="text-sm text-slate-500">{room.capacity} guests · {formatMoney(room.pricePerNightPaise)}/night · {room.advanceBps / 100}% advance</p>
                  </div>
                  <button type="button" disabled={busyId === String(room._id)} onClick={() => toggleRoomAvailability(room)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${room.isAvailable ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                    {busyId === String(room._id) ? "Saving…" : room.isAvailable ? "Available" : "Paused"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">Online advance settlements</h2>
          {settlements.length === 0 ? <p className="text-sm text-slate-500">No online room advances are ready for settlement.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-3 pr-4">Stay</th><th className="py-3 pr-4">Gross advance</th><th className="py-3 pr-4">Commission</th><th className="py-3 pr-4">Remaining payable</th><th className="py-3">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {settlements.map((settlement) => (
                    <tr key={settlement._id}>
                      <td className="py-3 pr-4">{settlement.roomReservationId?.checkInDate || "Stay"} · {settlement.roomReservationId?.roomType || "Room"}</td>
                      <td className="py-3 pr-4">{formatMoney(settlement.grossAmountPaise)}</td>
                      <td className="py-3 pr-4">{formatMoney(settlement.commissionPaise)}</td>
                      <td className="py-3 pr-4">{formatMoney(settlement.remainingSettlementPaise)}</td>
                      <td className="py-3 capitalize">{settlement.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900"><CalendarDays className="h-5 w-5 text-orange-600" /> Reservations</h2>
        {loading ? <p className="text-sm text-slate-500">Loading reservations…</p> : reservations.length === 0 ? <p className="text-sm text-slate-500">No reservations have arrived yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="py-3 pr-4">Stay</th><th className="py-3 pr-4">Room type</th><th className="py-3 pr-4">Guests</th><th className="py-3 pr-4">Amount</th><th className="py-3 pr-4">Status</th><th className="py-3">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((reservation) => (
                  <tr key={reservation._id}>
                    <td className="py-3 pr-4">{reservation.checkInDate} → {reservation.checkOutDate}</td>
                    <td className="py-3 pr-4">{reservation.roomType} × {reservation.numberOfRooms}</td>
                    <td className="py-3 pr-4">{reservation.guestCount}</td>
                    <td className="py-3 pr-4">{formatMoney(reservation.grossAmountPaise)}</td>
                    <td className="py-3 pr-4 capitalize">{reservation.status.replaceAll("_", " ")}</td>
                    <td className="py-3">
                      {reservation.status === "pending" ? (
                        <div className="flex gap-2">
                          <button disabled={busyId === reservation._id} onClick={() => decideReservation(reservation._id, "confirmed")} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">Confirm</button>
                          <button disabled={busyId === reservation._id} onClick={() => decideReservation(reservation._id, "rejected")} className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700">Reject</button>
                        </div>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
