import mongoose from "mongoose";
import Razorpay from "razorpay";
import HotelRoom from "../models/HotelRoom.js";
import RoomReservation, {
  RoomReservationNight,
} from "../models/RoomReservation.js";
import RoomReservationSettlement from "../models/RoomReservationSettlement.js";
import Vendor from "../models/vendor.js";
import FinancialLedgerEntry from "../models/FinancialLedgerEntry.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { calculateCommissionPaise, getFinancialSettingsAt } from "../services/financialConfigurationService.js";
import { verifyPaymentSignature } from "../services/paymentService.js";
import { calculatePercentagePaise } from "../utils/money.js";
import {
  getLocalDateParts,
  isValidDateKey,
} from "./restaurantBookingController.js";

const HOLD_MINUTES = 30;
const CUSTOMER_CANCELLABLE_STATUSES = [
  "pending",
  "awaiting_payment",
  "confirmed",
];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Online room advances are not configured");
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const dateKeysBetween = (checkInDate, checkOutDate) => {
  const keys = [];
  const cursor = new Date(`${checkInDate}T00:00:00.000Z`);
  const end = new Date(`${checkOutDate}T00:00:00.000Z`);
  while (cursor < end) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
};

export const validateStay = (checkInDate, checkOutDate) => {
  if (!isValidDateKey(checkInDate) || !isValidDateKey(checkOutDate)) {
    throw new ApiError(400, "Check-in and check-out must be valid YYYY-MM-DD dates");
  }
  const checkIn = Date.parse(`${checkInDate}T00:00:00.000Z`);
  const checkOut = Date.parse(`${checkOutDate}T00:00:00.000Z`);
  const today = new Date();
  const localParts = getLocalDateParts(today);
  const todayKey = `${localParts.year}-${localParts.month}-${localParts.day}`;
  if (checkOut <= checkIn || checkIn < Date.parse(`${todayKey}T00:00:00.000Z`)) {
    throw new ApiError(400, "Check-out must follow a valid current or future check-in date");
  }
  const nights = (checkOut - checkIn) / 86_400_000;
  if (!Number.isInteger(nights) || nights > 90) {
    throw new ApiError(400, "Reservations are limited to 90 nights");
  }
  return { nights, dateKeys: dateKeysBetween(checkInDate, checkOutDate) };
};

const getApprovedHotel = async (vendorId, session) => {
  if (!mongoose.isValidObjectId(vendorId)) {
    throw new ApiError(400, "A valid hotel is required");
  }
  let query = Vendor.findOne({
    _id: vendorId,
    businessType: "hotel",
    approvalStatus: "approved",
    isActive: true,
    isBlocked: { $ne: true },
  });
  if (session) query = query.session(session);
  const vendor = await query;
  if (!vendor) throw new ApiError(404, "Hotel is not available for reservations");
  return vendor;
};

const getRateForDate = (room, dateKey) => {
  const seasonalRate = (room.seasonalPricing || []).find(
    (rate) => rate.startDate <= dateKey && rate.endDate >= dateKey,
  );
  return seasonalRate?.pricePerNightPaise ?? room.pricePerNightPaise;
};

export const getRoomQuote = (rooms, dateKeys) => {
  const snapshots = rooms.map((room) => {
    const nightlyRatesPaise = dateKeys.map((dateKey) => getRateForDate(room, dateKey));
    return {
      roomId: room._id,
      roomNumber: room.roomNumber,
      roomType: room.roomType,
      capacity: room.capacity,
      checkInTime: room.checkInTime,
      checkOutTime: room.checkOutTime,
      nightlyRatesPaise,
    };
  });
  const grossAmountPaise = snapshots.reduce(
    (sum, room) => sum + room.nightlyRatesPaise.reduce((total, rate) => total + rate, 0),
    0,
  );
  if (!Number.isSafeInteger(grossAmountPaise) || grossAmountPaise < 0) {
    throw new ApiError(400, "Room price exceeds supported INR precision");
  }
  return { snapshots, grossAmountPaise };
};

const releaseExpiredHolds = async (dateKeys, session) => {
  const expiredNightRows = await RoomReservationNight.find({
    dateKey: { $in: dateKeys },
    status: "reserved",
    expiresAt: { $lte: new Date() },
  })
    .select("reservationId")
    .session(session)
    .lean();
  const expiredReservationIds = [
    ...new Set(expiredNightRows.map((row) => String(row.reservationId))),
  ];
  if (!expiredReservationIds.length) return;
  await RoomReservationNight.updateMany(
    { reservationId: { $in: expiredReservationIds }, status: "reserved" },
    { $set: { status: "released" } },
    { session },
  );
  await RoomReservation.updateMany(
    {
      _id: { $in: expiredReservationIds },
      status: { $in: ["pending", "awaiting_payment"] },
      capacityHoldExpiresAt: { $lte: new Date() },
    },
    {
      $set: { status: "expired" },
      $push: {
        statusHistory: {
          status: "expired",
          actorType: "system",
          note: "Reservation hold expired",
          changedAt: new Date(),
        },
      },
    },
    { session },
  );
};

const recordRoomPaymentLedger = async (reservation, { session }) => {
  const amountPaise = reservation.payment.amountPaise;
  const commissionPaise = reservation.financialSnapshot.commissionPaise;
  const entries = [
    {
      idempotencyKey: `room-reservation-payment:${reservation._id}`,
      entryType: "room_reservation_payment",
      direction: "debit",
      amountPaise,
      vendorId: reservation.vendorId,
      roomReservationId: reservation._id,
      providerReference: reservation.payment.razorpayPaymentId,
      description: "Verified room reservation advance received",
    },
    {
      idempotencyKey: `room-reservation-commission:${reservation._id}`,
      entryType: "room_reservation_commission",
      direction: "credit",
      amountPaise: commissionPaise,
      vendorId: reservation.vendorId,
      roomReservationId: reservation._id,
      providerReference: reservation.payment.razorpayPaymentId,
      description: "Room reservation platform commission",
    },
    {
      idempotencyKey: `room-reservation-payable:${reservation._id}`,
      entryType: "room_reservation_vendor_payable",
      direction: "credit",
      amountPaise: reservation.financialSnapshot.vendorPayablePaise,
      vendorId: reservation.vendorId,
      roomReservationId: reservation._id,
      providerReference: reservation.payment.razorpayPaymentId,
      description: "Room reservation advance vendor payable",
    },
  ];
  await FinancialLedgerEntry.insertMany(entries, { session, ordered: true });
};

const createSettlementForCapturedAdvance = async (reservation, { session }) => {
  const grossAmountPaise = reservation.payment.amountPaise;
  const commissionPaise = reservation.financialSnapshot.commissionPaise;
  const remainingSettlementPaise = Math.max(
    grossAmountPaise - commissionPaise - reservation.payment.refundAmountPaise,
    0,
  );
  const query = RoomReservationSettlement.findOneAndUpdate(
    { roomReservationId: reservation._id },
    {
      $setOnInsert: {
        roomReservationId: reservation._id,
        vendorId: reservation.vendorId,
        razorpayPaymentId: reservation.payment.razorpayPaymentId,
        grossAmountPaise,
        commissionPaise,
        refundAmountPaise: reservation.payment.refundAmountPaise,
        remainingSettlementPaise,
        status: remainingSettlementPaise ? "pending" : "cancelled",
      },
    },
    { upsert: true, returnDocument: "after", session, setDefaultsOnInsert: true },
  );
  return query;
};

const initiateRoomRefund = async (reservation) => {
  if (
    reservation.payment.status === "refunded" ||
    reservation.payment.status === "refund_processing"
  ) {
    return reservation;
  }
  if (!reservation.payment.razorpayPaymentId || reservation.payment.amountPaise <= 0) {
    return reservation;
  }
  const updated = await RoomReservation.findOneAndUpdate(
    {
      _id: reservation._id,
      "payment.status": { $in: ["paid", "refund_failed"] },
      "payment.refundId": { $in: ["", null] },
    },
    {
      $set: {
        "payment.status": "refund_processing",
        "payment.refundStatus": "processing",
        "payment.refundAmountPaise": reservation.payment.amountPaise,
        "payment.refundId": "",
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    const latest = await RoomReservation.findById(reservation._id);
    if (latest?.payment?.status === "refund_processing") return latest;
    throw new ApiError(409, "Room reservation refund is already being processed");
  }
  try {
    const refund = await getRazorpayClient().payments.refund(
      updated.payment.razorpayPaymentId,
      {
        amount: updated.payment.amountPaise,
        notes: {
          roomReservationId: String(updated._id),
          reason: "reservation_cancelled",
        },
      },
    );
    updated.payment.refundId = refund.id;
    await updated.save();
    return updated;
  } catch (error) {
    await RoomReservation.updateOne(
      { _id: updated._id, "payment.status": "refund_processing" },
      {
        $set: {
          "payment.status": "refund_failed",
          "payment.refundStatus": "failed",
        },
      },
    );
    throw error;
  }
};

export const getPublicRoomAvailability = asyncHandler(async (req, res) => {
  const vendor = await getApprovedHotel(req.params.vendorId);
  const { checkInDate, checkOutDate } = req.query;
  const { nights, dateKeys } = validateStay(String(checkInDate || ""), String(checkOutDate || ""));
  const guests = Number(req.query.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 100) {
    throw new ApiError(400, "Guest count must be between 1 and 100");
  }
  const roomType = String(req.query.roomType || "").trim();
  const requestedRoomCount = Number(req.query.numberOfRooms || 1);
  if (!Number.isInteger(requestedRoomCount) || requestedRoomCount < 1 || requestedRoomCount > 10) {
    throw new ApiError(400, "Room count must be between 1 and 10");
  }
  const rooms = await HotelRoom.find({
    vendorId: vendor._id,
    isAvailable: true,
    capacity: { $gte: 1 },
    ...(roomType ? { roomType } : {}),
  }).lean();
  const reservedRoomIds = new Set(
    (
      await RoomReservationNight.find({
        dateKey: { $in: dateKeys },
        status: "reserved",
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      })
        .select("roomId")
        .lean()
    ).map((row) => String(row.roomId)),
  );
  const availableRooms = rooms.filter((room) => !reservedRoomIds.has(String(room._id)));
  const result = [];
  for (const type of [...new Set(availableRooms.map((room) => room.roomType))]) {
    const typeRooms = availableRooms
      .filter((room) => room.roomType === type)
      .sort((left, right) =>
        right.capacity - left.capacity ||
        left.pricePerNightPaise - right.pricePerNightPaise,
      );
    if (typeRooms.length < requestedRoomCount) continue;
    const selectedRooms = typeRooms.slice(0, requestedRoomCount);
    const totalCapacity = selectedRooms.reduce((sum, room) => sum + room.capacity, 0);
    if (totalCapacity < guests) continue;
    result.push({
      roomType: type,
      availableRoomCount: typeRooms.length,
      capacity: totalCapacity,
      minimumPricePerNightPaise: Math.min(
        ...typeRooms.map((room) =>
          Math.min(...dateKeys.map((dateKey) => getRateForDate(room, dateKey))),
        ).slice(0, requestedRoomCount),
      ),
      nights,
      allowPayAtVenue: selectedRooms.every((room) => room.allowPayAtVenue),
      advanceAvailable: selectedRooms.every((room) => room.advanceBps > 0),
      checkInTime: typeRooms[0].checkInTime,
      checkOutTime: typeRooms[0].checkOutTime,
    });
  }
  res.json({
    success: true,
    data: {
      vendor: { id: vendor._id, name: vendor.businessName },
      checkInDate,
      checkOutDate,
      guests,
      rooms: result,
    },
  });
});

export const getVendorHotelRooms = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") throw new ApiError(403, "Room management is available to hotels");
  const rooms = await HotelRoom.find({ vendorId: req.vendor._id }).sort({ roomType: 1, roomNumber: 1 }).lean();
  res.json({ success: true, data: { rooms } });
});

export const validateRoomInput = (body, existing = {}) => {
  const roomNumber = String(body.roomNumber ?? existing.roomNumber ?? "").trim();
  const roomType = String(body.roomType ?? existing.roomType ?? "").trim();
  const capacity = Number(body.capacity ?? existing.capacity);
  const pricePerNightPaise = Number(body.pricePerNightPaise ?? existing.pricePerNightPaise);
  const advanceBps = Number(body.advanceBps ?? existing.advanceBps ?? 0);
  if (
    !roomNumber ||
    roomNumber.length > 30 ||
    !roomType ||
    roomType.length > 80 ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 20 ||
    !Number.isSafeInteger(pricePerNightPaise) ||
    pricePerNightPaise < 0 ||
    !Number.isInteger(advanceBps) ||
    advanceBps < 0 ||
    advanceBps > 10000
  ) {
    throw new ApiError(400, "Provide valid room details, capacity, paise price and advance percentage");
  }
  const seasonalPricing = body.seasonalPricing ?? existing.seasonalPricing ?? [];
  if (!Array.isArray(seasonalPricing) || seasonalPricing.length > 60) {
    throw new ApiError(400, "Seasonal pricing must contain at most 60 date ranges");
  }
  for (const rate of seasonalPricing) {
    if (
      !DATE_PATTERN.test(rate.startDate) ||
      !DATE_PATTERN.test(rate.endDate) ||
      !isValidDateKey(rate.startDate) ||
      !isValidDateKey(rate.endDate) ||
      rate.endDate < rate.startDate ||
      !Number.isSafeInteger(Number(rate.pricePerNightPaise)) ||
      Number(rate.pricePerNightPaise) < 0
    ) {
      throw new ApiError(400, "Each seasonal rate requires a valid date range and paise amount");
    }
  }
  const normalizedSeasonalRates = [...seasonalPricing].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  if (
    normalizedSeasonalRates.some(
      (rate, index) =>
        index > 0 &&
        rate.startDate <= normalizedSeasonalRates[index - 1].endDate,
    )
  ) {
    throw new ApiError(400, "Seasonal pricing date ranges cannot overlap");
  }
  const beds = body.beds ?? existing.beds ?? [];
  const amenities = body.amenities ?? existing.amenities ?? [];
  const checkInTime = body.checkInTime ?? existing.checkInTime ?? "14:00";
  const checkOutTime = body.checkOutTime ?? existing.checkOutTime ?? "11:00";
  const normalizeBoolean = (value, fallback) => {
    if (value === undefined) return fallback;
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    throw new ApiError(400, "Room availability settings must be boolean");
  };
  if (
    typeof checkInTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime) ||
    typeof checkOutTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkOutTime) ||
    !Array.isArray(beds) ||
    beds.length > 10 ||
    beds.some((bed) => !String(bed.type || "").trim() || !Number.isInteger(Number(bed.count)) || Number(bed.count) < 1 || Number(bed.count) > 10) ||
    !Array.isArray(amenities) ||
    amenities.length > 50 ||
    amenities.some((amenity) => typeof amenity !== "string" || amenity.trim().length > 80)
  ) {
    throw new ApiError(400, "Room beds or amenities are invalid");
  }
  return {
    roomNumber,
    roomType,
    capacity,
    pricePerNightPaise,
    advanceBps,
    seasonalPricing: normalizedSeasonalRates,
    beds,
    amenities: amenities.map((amenity) => amenity.trim()),
    checkInTime,
    checkOutTime,
    allowPayAtVenue: normalizeBoolean(
      body.allowPayAtVenue,
      existing.allowPayAtVenue ?? true,
    ),
    isAvailable: normalizeBoolean(body.isAvailable, existing.isAvailable ?? true),
  };
};

export const createVendorHotelRoom = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") throw new ApiError(403, "Room management is available to hotels");
  const input = validateRoomInput(req.body);
  input.images = (req.files || []).map((file) => `/uploads/vendors/gallery/${file.filename}`);
  const room = await HotelRoom.create({ ...input, vendorId: req.vendor._id });
  res.status(201).json({ success: true, data: { room } });
});

export const updateVendorHotelRoom = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") throw new ApiError(403, "Room management is available to hotels");
  if (!mongoose.isValidObjectId(req.params.roomId)) throw new ApiError(400, "A valid room is required");
  const room = await HotelRoom.findOne({ _id: req.params.roomId, vendorId: req.vendor._id });
  if (!room) throw new ApiError(404, "Room not found");
  const input = validateRoomInput(req.body, room.toObject());
  if (typeof input.allowPayAtVenue !== "boolean" || typeof input.isAvailable !== "boolean") {
    throw new ApiError(400, "Availability and venue payment settings must be boolean");
  }
  if (req.files?.length) input.images = req.files.map((file) => `/uploads/vendors/gallery/${file.filename}`);
  await HotelRoom.updateOne({ _id: room._id, vendorId: req.vendor._id }, { $set: input }, { runValidators: true });
  const updated = await HotelRoom.findById(room._id).lean();
  res.json({ success: true, data: { room: updated } });
});

export const createRoomReservation = asyncHandler(async (req, res) => {
  const {
    vendorId,
    checkInDate,
    checkOutDate,
    guests,
    roomType,
    numberOfRooms = 1,
    paymentOption = "venue",
  } = req.body;
  if (!mongoose.isValidObjectId(vendorId)) throw new ApiError(400, "A valid hotel is required");
  const { nights, dateKeys } = validateStay(String(checkInDate || ""), String(checkOutDate || ""));
  const guestCount = Number(guests);
  const roomCount = Number(numberOfRooms);
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 100) {
    throw new ApiError(400, "Guest count must be between 1 and 100");
  }
  if (!Number.isInteger(roomCount) || roomCount < 1 || roomCount > 10) {
    throw new ApiError(400, "Select between 1 and 10 rooms");
  }
  if (typeof roomType !== "string" || !roomType.trim() || roomType.length > 80) {
    throw new ApiError(400, "Select a valid room type");
  }
  if (!["venue", "advance"].includes(paymentOption)) {
    throw new ApiError(400, "Payment option must be venue or advance");
  }
  const idempotencyKey = String(req.get("Idempotency-Key") || "").trim();
  if (idempotencyKey.length > 128) throw new ApiError(400, "Idempotency key is too long");
  if (idempotencyKey) {
    const previous = await RoomReservation.findOne({
      customerId: req.customer._id,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    }).lean();
    if (previous) return res.status(200).json({ success: true, data: { reservation: previous } });
  }

  const session = await mongoose.startSession();
  let reservation;
  try {
    await session.withTransaction(async () => {
      const vendor = await getApprovedHotel(vendorId, session);
      await releaseExpiredHolds(dateKeys, session);
      const rooms = await HotelRoom.find({
        vendorId: vendor._id,
        roomType: roomType.trim(),
        isAvailable: true,
      })
        .sort({ capacity: -1, pricePerNightPaise: 1 })
        .session(session);
      const reservedRows = await RoomReservationNight.find({
        roomId: { $in: rooms.map((room) => room._id) },
        dateKey: { $in: dateKeys },
        status: "reserved",
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      })
        .select("roomId")
        .session(session)
        .lean();
      const reservedRoomIds = new Set(reservedRows.map((row) => String(row.roomId)));
      const availableRooms = rooms.filter((room) => !reservedRoomIds.has(String(room._id)));
      const chosenRooms = [];
      let totalCapacity = 0;
      for (const room of availableRooms) {
        chosenRooms.push(room);
        totalCapacity += room.capacity;
        if (chosenRooms.length === roomCount) break;
      }
      if (chosenRooms.length !== roomCount || totalCapacity < guestCount) {
        throw new ApiError(409, "The selected room type is no longer available for these dates and guests");
      }
      const { snapshots, grossAmountPaise } = getRoomQuote(chosenRooms, dateKeys);
      let advanceAmountPaise = 0;
      let holdExpiresAt = null;
      let status = "pending";
      if (paymentOption === "venue") {
        if (chosenRooms.some((room) => !room.allowPayAtVenue)) {
          throw new ApiError(400, "This room requires an online advance");
        }
      } else {
        const advanceBps = Math.min(...chosenRooms.map((room) => room.advanceBps));
        if (advanceBps <= 0) throw new ApiError(400, "Online advances are not enabled for this room type");
        advanceAmountPaise = calculatePercentagePaise(grossAmountPaise, advanceBps);
        if (advanceAmountPaise <= 0) throw new ApiError(400, "The configured online advance is below one paise");
        status = "awaiting_payment";
        holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);
      }
      const history = {
        status,
        actorType: "customer",
        actorId: req.customer._id,
        note: "Reservation submitted",
        changedAt: new Date(),
      };
      reservation = new RoomReservation({
        vendorId: vendor._id,
        customerId: req.customer._id,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        checkInDate,
        checkOutDate,
        roomType: roomType.trim(),
        numberOfRooms: roomCount,
        guestCount,
        rooms: snapshots,
        nights,
        grossAmountPaise,
        advanceAmountPaise,
        status,
        paymentOption,
        payment: {
          status: paymentOption === "advance" ? "pending" : "not_required",
          amountPaise: advanceAmountPaise,
        },
        capacityHoldExpiresAt: holdExpiresAt,
        statusHistory: [history],
      });
      await reservation.save({ session });
      await RoomReservationNight.insertMany(
        chosenRooms.flatMap((room) =>
          dateKeys.map((dateKey) => ({
            roomId: room._id,
            reservationId: reservation._id,
            dateKey,
            status: "reserved",
            expiresAt: holdExpiresAt,
          })),
        ),
        { session, ordered: true },
      );
    });
  } catch (error) {
    if (error?.code === 11000) {
      if (idempotencyKey) {
        const previous = await RoomReservation.findOne({
          customerId: req.customer._id,
          idempotencyKey,
        }).lean();
        if (previous) return res.status(200).json({ success: true, data: { reservation: previous } });
      }
      throw new ApiError(409, "The selected rooms were just reserved; choose different dates or rooms");
    }
    throw error;
  } finally {
    await session.endSession();
  }
  res.status(201).json({ success: true, data: { reservation } });
});

export const createRoomPaymentOrder = asyncHandler(async (req, res) => {
  const reservation = await RoomReservation.findOne({
    _id: req.params.reservationId,
    customerId: req.customer._id,
  });
  if (!reservation) throw new ApiError(404, "Room reservation not found");
  if (
    reservation.status !== "awaiting_payment" ||
    reservation.payment.status !== "pending" ||
    reservation.capacityHoldExpiresAt <= new Date()
  ) {
    throw new ApiError(409, "This reservation is not awaiting an online advance");
  }
  const razorpay = getRazorpayClient();
  if (reservation.payment.razorpayOrderId) {
    const existing = await razorpay.orders.fetch(reservation.payment.razorpayOrderId);
    if (Number(existing.amount) !== reservation.payment.amountPaise || existing.currency !== "INR") {
      throw new ApiError(409, "Existing payment order does not match the reservation quote");
    }
    return res.json({ success: true, data: { razorpayOrderId: existing.id, amount: existing.amount, currency: existing.currency } });
  }
  const order = await razorpay.orders.create({
    amount: reservation.payment.amountPaise,
    currency: "INR",
    receipt: `room_${reservation._id}`,
    notes: {
      roomReservationId: String(reservation._id),
      customerId: String(req.customer._id),
      vendorId: String(reservation.vendorId),
    },
  });
  const updated = await RoomReservation.updateOne(
    {
      _id: reservation._id,
      customerId: req.customer._id,
      status: "awaiting_payment",
      "payment.status": "pending",
      "payment.razorpayOrderId": { $in: ["", null] },
    },
    { $set: { "payment.razorpayOrderId": order.id, "payment.status": "order_created" } },
  );
  if (updated.modifiedCount !== 1) {
    throw new ApiError(409, "Payment order could not be linked; contact support before retrying");
  }
  res.json({ success: true, data: { razorpayOrderId: order.id, amount: order.amount, currency: order.currency } });
});

export const captureRoomReservationPaymentFromProvider = async (providerPayment) => {
  if (
    !providerPayment?.id ||
    !providerPayment?.order_id ||
    providerPayment.status !== "captured"
  ) {
    return null;
  }
  const reservation = await RoomReservation.findOne({
    "payment.razorpayOrderId": providerPayment.order_id,
  });
  if (!reservation) return null;
  if (
    reservation.payment.status === "paid" &&
    reservation.payment.razorpayPaymentId === providerPayment.id
  ) {
    return { reservation, late: reservation.status === "expired" };
  }
  if (
    Number(providerPayment.amount) !== reservation.payment.amountPaise ||
    providerPayment.currency !== "INR"
  ) {
    throw new ApiError(409, "Provider payment does not match the requested room advance");
  }
  if (!["order_created", "pending", "failed"].includes(reservation.payment.status)) {
    return null;
  }
  const late =
    reservation.status === "expired" ||
    !reservation.capacityHoldExpiresAt ||
    reservation.capacityHoldExpiresAt <= new Date();
  let updated;
  if (late) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        updated = await RoomReservation.findOneAndUpdate(
          {
            _id: reservation._id,
            status: { $in: ["awaiting_payment", "expired"] },
            "payment.razorpayOrderId": providerPayment.order_id,
            "payment.status": { $in: ["order_created", "pending", "failed"] },
          },
          {
            $set: {
              status: "expired",
              capacityHoldExpiresAt: null,
              "payment.status": "paid",
              "payment.razorpayPaymentId": providerPayment.id,
              "payment.signatureVerified": true,
              "payment.paidAt": new Date(),
              "financialSnapshot.commissionPaise": 0,
              "financialSnapshot.vendorPayablePaise": 0,
            },
            $push: {
              statusHistory: {
                status: "expired",
                actorType: "system",
                note: "Provider-confirmed payment arrived after the reservation hold expired",
                changedAt: new Date(),
              },
            },
          },
          { returnDocument: "after", session },
        );
        if (!updated) throw new ApiError(409, "Expired reservation payment has already been processed");
        await RoomReservationNight.updateMany(
          { reservationId: updated._id, status: "reserved" },
          { $set: { status: "released", expiresAt: null } },
          { session },
        );
        await recordRoomPaymentLedger(updated, { session });
      });
    } finally {
      await session.endSession();
    }
    try {
      updated = await initiateRoomRefund(updated);
    } catch (refundError) {
      console.error("[room-reservation:late-payment-refund] Failed", {
        reservationId: String(reservation._id),
        paymentId: providerPayment.id,
        errorCode: refundError.code,
      });
      throw new ApiError(502, "Reservation expired after payment capture; refund requires retry or support");
    }
    return { reservation: updated, late: true };
  }

  const vendor = await Vendor.findById(reservation.vendorId).lean();
  const financialConfig = await getFinancialSettingsAt();
  const baseRule =
    vendor?.commissionOverrides?.roomReservations &&
    typeof vendor.commissionOverrides.roomReservations.enabled === "boolean"
      ? vendor.commissionOverrides.roomReservations
      : financialConfig.settings.roomReservationCommission;
  const commissionPaise = calculateCommissionPaise(reservation.payment.amountPaise, baseRule);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      updated = await RoomReservation.findOneAndUpdate(
        {
          _id: reservation._id,
          status: "awaiting_payment",
          "payment.status": { $in: ["order_created", "pending", "failed"] },
          capacityHoldExpiresAt: { $gt: new Date() },
        },
        {
          $set: {
            status: "pending",
            "payment.status": "paid",
            "payment.razorpayPaymentId": providerPayment.id,
            "payment.signatureVerified": true,
            "payment.paidAt": new Date(),
            capacityHoldExpiresAt: null,
            "financialSnapshot.commissionType": baseRule.type,
            "financialSnapshot.commissionRateBps": baseRule.type === "percentage" ? baseRule.rateBps : 0,
            "financialSnapshot.commissionFixedPaise": baseRule.fixedPaise || 0,
            "financialSnapshot.commissionPaise": commissionPaise,
            "financialSnapshot.vendorPayablePaise": reservation.payment.amountPaise - commissionPaise,
            "financialSnapshot.configurationVersion": financialConfig.version,
            "financialSnapshot.capturedAt": new Date(),
          },
          $push: {
            statusHistory: {
              status: "pending",
              actorType: "system",
              note: "Provider-confirmed advance; awaiting hotel confirmation",
              changedAt: new Date(),
            },
          },
        },
        { returnDocument: "after", session },
      );
      if (!updated) {
        const current = await RoomReservation.findById(reservation._id).session(session);
        if (
          current?.payment?.status === "paid" &&
          current.payment.razorpayPaymentId === providerPayment.id
        ) {
          updated = current;
          return;
        }
        throw new ApiError(409, "Reservation changed while verifying payment");
      }
      await RoomReservationNight.updateMany(
        { reservationId: updated._id, status: "reserved" },
        { $set: { expiresAt: null } },
        { session },
      );
      await recordRoomPaymentLedger(updated, { session });
      await createSettlementForCapturedAdvance(updated, { session });
    });
  } finally {
    await session.endSession();
  }
  return { reservation: updated, late: false };
};

export const verifyRoomPayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  if (!razorpayOrderId || !razorpayPaymentId || !verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
    throw new ApiError(400, "Invalid room advance payment signature");
  }
  const reservation = await RoomReservation.findOne({
    _id: req.params.reservationId,
    customerId: req.customer._id,
    "payment.razorpayOrderId": razorpayOrderId,
  });
  if (!reservation) throw new ApiError(404, "Room reservation payment not found");
  if (
    reservation.payment.status === "paid" &&
    reservation.payment.razorpayPaymentId === razorpayPaymentId
  ) {
    return res.json({ success: true, message: "Room advance was already verified" });
  }
  if (
    !["awaiting_payment", "expired"].includes(reservation.status) ||
    !["order_created", "failed"].includes(reservation.payment.status)
  ) {
    throw new ApiError(409, "Room reservation is no longer awaiting payment");
  }
  const payment = await getRazorpayClient().payments.fetch(razorpayPaymentId);
  if (payment.order_id !== razorpayOrderId) {
    throw new ApiError(400, "Provider payment does not match the requested room advance");
  }
  const result = await captureRoomReservationPaymentFromProvider(payment);
  if (!result) throw new ApiError(409, "Room reservation payment could not be applied");
  res.json({
    success: true,
    message: result.late
      ? "The hold expired; captured payment is being refunded"
      : "Room advance verified; reservation awaits hotel confirmation",
    data: { reservation: result.reservation },
  });
});

export const cancelCustomerRoomReservation = asyncHandler(async (req, res) => {
  const reservation = await RoomReservation.findOne({
    _id: req.params.reservationId,
    customerId: req.customer._id,
  });
  if (!reservation) throw new ApiError(404, "Room reservation not found");
  if (!CUSTOMER_CANCELLABLE_STATUSES.includes(reservation.status)) {
    throw new ApiError(409, "This reservation can no longer be cancelled");
  }
  const checkInTime = reservation.rooms?.[0]?.checkInTime || "14:00";
  const checkInInstant = Date.parse(
    `${reservation.checkInDate}T${checkInTime}:00+05:30`,
  );
  const cancellationCutoff = checkInInstant - 48 * 60 * 60 * 1000;
  const isRefundEligible = Date.now() <= cancellationCutoff;
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await RoomReservation.findOneAndUpdate(
        {
          _id: reservation._id,
          customerId: req.customer._id,
          status: { $in: CUSTOMER_CANCELLABLE_STATUSES },
        },
        {
          $set: {
            status: "cancelled",
            cancellationReason: String(req.body.reason || "").slice(0, 500),
            "payment.refundStatus":
              reservation.payment.status === "paid"
                ? isRefundEligible
                  ? "processing"
                  : "not_eligible"
                : "none",
          },
          $push: {
            statusHistory: {
              status: "cancelled",
              actorType: "customer",
              actorId: req.customer._id,
              note: String(req.body.reason || "Cancelled by customer").slice(0, 500),
              changedAt: new Date(),
            },
          },
        },
        { returnDocument: "after", session },
      );
      if (!updated) throw new ApiError(409, "This reservation has already changed");
      await RoomReservationNight.updateMany(
        { reservationId: reservation._id, status: "reserved" },
        { $set: { status: "released", expiresAt: null } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  if (reservation.payment.status === "paid" && isRefundEligible) {
    updated = await initiateRoomRefund(updated);
  }
  res.json({
    success: true,
    data: {
      reservation: updated,
      refundEligible: isRefundEligible,
      message: isRefundEligible
        ? "Cancellation accepted; any advance refund is pending provider confirmation"
        : "Cancellation accepted outside the 48-hour refund window; the advance is non-refundable",
    },
  });
});

export const getCustomerRoomReservations = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const query = { customerId: req.customer._id };
  const [reservations, total] = await Promise.all([
    RoomReservation.find(query)
      .populate("vendorId", "businessName profileImage coverImage address")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RoomReservation.countDocuments(query),
  ]);
  res.json({ success: true, data: { reservations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
});

export const getVendorRoomReservations = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") throw new ApiError(403, "Room reservations are available to hotels");
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const status = String(req.query.status || "");
  const query = { vendorId: req.vendor._id };
  if (status) {
    if (!["pending", "awaiting_payment", "confirmed", "rejected", "cancelled", "checked_in", "completed", "no_show", "expired"].includes(status)) {
      throw new ApiError(400, "Unsupported reservation status filter");
    }
    query.status = status;
  }
  const [reservations, total] = await Promise.all([
    RoomReservation.find(query).sort({ checkInDate: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    RoomReservation.countDocuments(query),
  ]);
  res.json({ success: true, data: { reservations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
});

export const updateVendorRoomReservationStatus = asyncHandler(async (req, res) => {
  if (req.vendor.businessType !== "hotel") throw new ApiError(403, "Room reservations are available to hotels");
  if (!mongoose.isValidObjectId(req.params.reservationId)) throw new ApiError(400, "A valid reservation is required");
  const { status, note = "" } = req.body;
  const allowedTransitions = {
    confirmed: ["pending"],
    rejected: ["pending"],
    checked_in: ["confirmed"],
    completed: ["checked_in"],
    no_show: ["confirmed"],
  };
  if (!allowedTransitions[status] || typeof note !== "string" || note.length > 500) {
    throw new ApiError(400, "Unsupported reservation status or decision note");
  }
  const session = await mongoose.startSession();
  let reservation;
  try {
    await session.withTransaction(async () => {
      reservation = await RoomReservation.findOneAndUpdate(
        {
          _id: req.params.reservationId,
          vendorId: req.vendor._id,
          status: { $in: allowedTransitions[status] },
        },
        {
          $set: { status, decisionNote: note.trim(), decidedAt: new Date() },
          $push: {
            statusHistory: {
              status,
              actorType: "vendor",
              actorId: req.vendor._id,
              note: note.trim(),
              changedAt: new Date(),
            },
          },
        },
        { returnDocument: "after", session },
      );
      if (reservation && status === "rejected") {
        await RoomReservationNight.updateMany(
          { reservationId: reservation._id, status: "reserved" },
          { $set: { status: "released", expiresAt: null } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  if (!reservation) throw new ApiError(409, "Reservation not found or cannot move to this status");
  if (status === "rejected") {
    if (reservation.payment.status === "paid") await initiateRoomRefund(reservation);
  }
  res.json({ success: true, data: { reservation } });
});

export const getAdminRoomReservations = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const query = {};
  if (req.query.vendorId) {
    if (!mongoose.isValidObjectId(req.query.vendorId)) throw new ApiError(400, "Vendor filter is invalid");
    query.vendorId = req.query.vendorId;
  }
  if (req.query.status) {
    if (!["pending", "awaiting_payment", "confirmed", "rejected", "cancelled", "checked_in", "completed", "no_show", "expired"].includes(req.query.status)) {
      throw new ApiError(400, "Unsupported reservation status filter");
    }
    query.status = String(req.query.status);
  }
  if (req.query.checkInFrom || req.query.checkInTo) {
    query.checkInDate = {};
    if (req.query.checkInFrom) {
      if (!isValidDateKey(String(req.query.checkInFrom))) throw new ApiError(400, "Check-in date filter is invalid");
      query.checkInDate.$gte = String(req.query.checkInFrom);
    }
    if (req.query.checkInTo) {
      if (!isValidDateKey(String(req.query.checkInTo))) throw new ApiError(400, "Check-in date filter is invalid");
      query.checkInDate.$lte = String(req.query.checkInTo);
    }
    if (query.checkInDate.$gte && query.checkInDate.$lte && query.checkInDate.$gte > query.checkInDate.$lte) {
      throw new ApiError(400, "Check-in start date must not follow end date");
    }
  }
  const [reservations, total] = await Promise.all([
    RoomReservation.find(query).populate("vendorId", "businessName").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    RoomReservation.countDocuments(query),
  ]);
  res.json({ success: true, data: { reservations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
});

export const confirmRoomReservationRefundFromProvider = async (providerRefund) => {
  if (!providerRefund?.id || !providerRefund?.payment_id) return null;
  const reservation = await RoomReservation.findOne({
    "payment.razorpayPaymentId": providerRefund.payment_id,
    "payment.refundId": providerRefund.id,
  });
  if (!reservation) return null;
  if (reservation.payment.status === "refunded") return reservation;
  if (reservation.payment.status !== "refund_processing") return null;
  if (
    !Number.isSafeInteger(Number(providerRefund.amount)) ||
    Number(providerRefund.amount) !== reservation.payment.amountPaise
  ) {
    throw new ApiError(409, "Provider refund amount does not match the room reservation advance");
  }
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await RoomReservation.findOneAndUpdate(
        {
          _id: reservation._id,
          "payment.refundId": providerRefund.id,
          "payment.status": "refund_processing",
        },
        {
          $set: {
            "payment.status": "refunded",
            "payment.refundStatus": "completed",
            "payment.refundAt": new Date(),
            "payment.refundAmountPaise": Number(providerRefund.amount),
            "financialSnapshot.refundAmountPaise": Number(providerRefund.amount),
          },
        },
        { returnDocument: "after", session },
      );
      if (!updated) return;
      await FinancialLedgerEntry.updateOne(
        { idempotencyKey: `room-reservation-refund:${updated._id}` },
        {
          $setOnInsert: {
            idempotencyKey: `room-reservation-refund:${updated._id}`,
            entryType: "room_reservation_refund",
            direction: "debit",
            amountPaise: Number(providerRefund.amount),
            vendorId: updated.vendorId,
            roomReservationId: updated._id,
            providerReference: providerRefund.id,
            description: "Provider-confirmed room advance refund",
          },
        },
        { upsert: true, session },
      );
      await FinancialLedgerEntry.updateOne(
        { idempotencyKey: `room-reservation-commission-reversal:${updated._id}` },
        {
          $setOnInsert: {
            idempotencyKey: `room-reservation-commission-reversal:${updated._id}`,
            entryType: "room_reservation_commission_reversal",
            direction: "debit",
            amountPaise: updated.financialSnapshot.commissionPaise,
            vendorId: updated.vendorId,
            roomReservationId: updated._id,
            providerReference: providerRefund.id,
            description: "Reversal of commission for a refunded room advance",
          },
        },
        { upsert: true, session },
      );
      await RoomReservationSettlement.updateOne(
        { roomReservationId: updated._id },
        {
          $set: {
            refundAmountPaise: Number(providerRefund.amount),
            commissionPaise: 0,
            remainingSettlementPaise: 0,
            status: "cancelled",
          },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  return updated;
};

export const failRoomReservationRefundFromProvider = async (providerRefund) => {
  if (!providerRefund?.id || !providerRefund?.payment_id) return null;
  return RoomReservation.findOneAndUpdate(
    {
      "payment.razorpayPaymentId": providerRefund.payment_id,
      "payment.refundId": providerRefund.id,
      "payment.status": "refund_processing",
    },
    {
      $set: {
        "payment.status": "refund_failed",
        "payment.refundStatus": "failed",
      },
    },
    { returnDocument: "after" },
  );
};

export const failRoomReservationPaymentFromProvider = async (providerPayment) => {
  if (!providerPayment?.id || !providerPayment?.order_id) return null;
  return RoomReservation.findOneAndUpdate(
    {
      "payment.razorpayOrderId": providerPayment.order_id,
      "payment.status": "order_created",
      status: "awaiting_payment",
    },
    {
      $set: {
        "payment.status": "pending",
        "payment.razorpayOrderId": "",
      },
    },
    { returnDocument: "after" },
  );
};
