import mongoose from "mongoose";
import RestaurantBooking, {
  RestaurantBookingTableLock,
  RestaurantBookingSlot,
} from "../models/RestaurantBooking.js";
import Vendor from "../models/vendor.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  calculateCommissionPaise,
  getFinancialSettingsAt,
} from "../services/financialConfigurationService.js";

const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"];
const BOOKING_TIME_ZONE = "Asia/Kolkata";
const WEEK_DAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const ELIGIBLE_BUSINESS_TYPES = new Set(["restaurant", "dhaba", "cafe"]);

const touchTableBookingLock = async ({ vendorId, dateKey, tableId, session }) =>
  RestaurantBookingTableLock.updateOne(
    { vendor: vendorId, dateKey, tableId },
    {
      $setOnInsert: { vendor: vendorId, dateKey, tableId },
      $inc: { revision: 1 },
    },
    { upsert: true, session },
  );

const addMinutesToTime = (time, durationMinutes) => {
  const [hours, minutes] = time.split(":").map(Number);
  const endMinutes = hours * 60 + minutes + durationMinutes;
  if (endMinutes > 1439) {
    return null;
  }
  return `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(
    endMinutes % 60,
  ).padStart(2, "0")}`;
};

const getAvailableTables = async (vendorId, dateKey, slot, tables) => {
  const activeBookings = await RestaurantBooking.find({
    vendor: vendorId,
    dateKey,
    tableId: { $ne: null },
    status: { $in: ACTIVE_BOOKING_STATUSES },
  })
    .select("tableId")
    .lean();
  return tables
    .filter(
      (table) => {
        const tableEndTime = addMinutesToTime(
          slot.startTime,
          table.bookingDurationMinutes || 120,
        );
        return (
          table.isAvailable &&
          table.capacity > 0 &&
          tableEndTime &&
          !activeBookings.some(
          (booking) =>
            String(booking.tableId) === String(table._id) &&
            booking.startTime < tableEndTime &&
            booking.endTime > slot.startTime,
          )
        );
      },
    )
    .map((table) => ({
      id: String(table._id),
      identifier: table.identifier,
      capacity: table.capacity,
      type: table.type,
      section: table.section || "",
      minimumGuests: table.minimumGuests || 1,
      minimumSpendPaise: table.minimumSpendPaise || 0,
    }));
};

export const getLocalDateParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BOOKING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
};

export const isValidDateKey = (dateKey) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || "")) return false;
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === dateKey;
};

export const getDateWindowState = (dateKey, maxDaysInAdvance, now = new Date()) => {
  if (!isValidDateKey(dateKey)) return { valid: false, day: null, isToday: false };
  const localParts = getLocalDateParts(now);
  const todayKey = `${localParts.year}-${localParts.month}-${localParts.day}`;
  const dayDifference =
    (Date.parse(`${dateKey}T00:00:00.000Z`) -
      Date.parse(`${todayKey}T00:00:00.000Z`)) /
    86_400_000;
  if (
    !Number.isInteger(dayDifference) ||
    dayDifference < 0 ||
    dayDifference > maxDaysInAdvance
  ) {
    return { valid: false, day: null, isToday: false };
  }
  const day = WEEK_DAYS[new Date(`${dateKey}T00:00:00.000Z`).getUTCDay()];
  return { valid: true, day, isToday: dayDifference === 0, localParts };
};

export const isTableBookingEnabled = (vendor, now = new Date()) => {
  const feature = vendor?.tableBooking;
  if (
    !feature?.enabled ||
    !feature.startsAt ||
    !feature.expiresAt ||
    !Array.isArray(feature.days) ||
    feature.days.length === 0 ||
    !Array.isArray(feature.slots) ||
    feature.slots.length === 0
  ) {
    return false;
  }
  const startsAt = new Date(feature.startsAt).getTime();
  const expiresAt = new Date(feature.expiresAt).getTime();
  const nowTime = now.getTime();
  return (
    Number.isFinite(startsAt) &&
    Number.isFinite(expiresAt) &&
    startsAt <= nowTime &&
    expiresAt > nowTime
  );
};

const getApprovedRestaurant = async (vendorId, session) => {
  if (!mongoose.isValidObjectId(vendorId)) {
    throw new ApiError(400, "A valid restaurant is required");
  }
  let query = Vendor.findById(vendorId);
  if (session) query = query.session(session);
  const vendor = await query;
  if (
    !vendor ||
    vendor.approvalStatus !== "approved" ||
    !vendor.isActive ||
    vendor.isBlocked ||
    !ELIGIBLE_BUSINESS_TYPES.has(vendor.businessType)
  ) {
    throw new ApiError(404, "Restaurant is not available for table reservations");
  }
  return vendor;
};

const getSlotAvailability = async (vendorId, dateKey, slot, session) => {
  let query = RestaurantBookingSlot.findOne({
    vendor: vendorId,
    dateKey,
    slotId: slot._id,
  });
  if (session) query = query.session(session);
  const state = await query;
  return {
    slotId: String(slot._id),
    label: slot.label,
    startTime: slot.startTime,
    endTime: slot.endTime,
    tableTypes: slot.tableTypes || [],
    capacity: slot.capacity,
    available: Math.max(0, slot.capacity - (state?.reservedCount || 0)),
  };
};

const isSlotInFuture = (slot, dateState) => {
  if (!dateState.isToday) return true;
  const [hours, minutes] = slot.startTime.split(":").map(Number);
  return hours * 60 + minutes > Number(dateState.localParts.hour) * 60 +
    Number(dateState.localParts.minute);
};

const releaseReservation = async (booking, status, note = "") => {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await RestaurantBooking.findOneAndUpdate(
        {
          _id: booking._id,
          status: { $in: ACTIVE_BOOKING_STATUSES },
        },
        {
          $set: {
            status,
            decisionNote: note,
            decidedAt: new Date(),
          },
        },
        { returnDocument: "after", session },
      );
      if (updated && ["cancelled", "rejected"].includes(status)) {
        if (updated.tableId) {
          await touchTableBookingLock({
            vendorId: updated.vendor,
            dateKey: updated.dateKey,
            tableId: updated.tableId,
            session,
          });
        }
        const slotUpdate = await RestaurantBookingSlot.updateOne(
          {
            vendor: updated.vendor,
            dateKey: updated.dateKey,
            slotId: updated.slotId,
            reservedCount: { $gt: 0 },
          },
          { $inc: { reservedCount: -1 } },
          { session },
        );
        if (slotUpdate.modifiedCount !== 1) {
          throw new ApiError(409, "Reservation capacity could not be released");
        }
      }
    });
  } finally {
    await session.endSession();
  }
  return updated;
};

export const validateVendorSchedule = (body) => {
  const allowedDays = new Set(WEEK_DAYS.slice(1).concat(WEEK_DAYS[0]));
  const days = body.days;
  const slots = body.slots;
  const maxGuests = Number(body.maxGuests);
  const maxDaysInAdvance = Number(body.maxDaysInAdvance);
  const blockedDates = body.blockedDates;
  const rawTables = body.tables;

  if (
    !Array.isArray(days) ||
    days.length === 0 ||
    days.some((day) => !allowedDays.has(day)) ||
    new Set(days).size !== days.length
  ) {
    throw new ApiError(400, "Select at least one valid booking day");
  }
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 20) {
    throw new ApiError(400, "Configure between 1 and 20 reservation time slots");
  }
  if (!Number.isInteger(maxGuests) || maxGuests < 1 || maxGuests > 100) {
    throw new ApiError(400, "Maximum party size must be between 1 and 100");
  }
  if (
    !Number.isInteger(maxDaysInAdvance) ||
    maxDaysInAdvance < 1 ||
    maxDaysInAdvance > 365
  ) {
    throw new ApiError(400, "Advance booking limit must be between 1 and 365 days");
  }
  if (!Array.isArray(blockedDates) || blockedDates.length > 180) {
    throw new ApiError(400, "Blocked dates must be a list of up to 180 dates");
  }

  const normalizedSlots = slots.map((slot) => {
    const label = String(slot?.label || "").trim();
    const startTime = String(slot?.startTime || "");
    const endTime = String(slot?.endTime || "");
    const capacity = Number(slot?.capacity);
    if (
      !label ||
      label.length > 60 ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) ||
      startTime >= endTime ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 500
    ) {
      throw new ApiError(400, "Each time slot needs valid times and capacity");
    }
    const tableTypes = Array.isArray(slot.tableTypes)
      ? [...new Set(slot.tableTypes.map((type) => String(type).trim()).filter(Boolean))]
      : [];
    if (tableTypes.some((type) => type.length > 40) || tableTypes.length > 10) {
      throw new ApiError(400, "Table types must contain at most 10 short labels");
    }
    return {
      ...(slot._id && mongoose.isValidObjectId(slot._id)
        ? { _id: slot._id }
        : {}),
      label,
      startTime,
      endTime,
      capacity,
      tableTypes,
    };
  });

  const keys = normalizedSlots.map((slot) => `${slot.startTime}-${slot.endTime}`);
  if (new Set(keys).size !== keys.length) {
    throw new ApiError(400, "Reservation time slots must be unique");
  }
  if (blockedDates.some((date) => !isValidDateKey(date))) {
    throw new ApiError(400, "Blocked dates must use valid YYYY-MM-DD dates");
  }
  let tables;
  if (rawTables !== undefined) {
    if (!Array.isArray(rawTables) || rawTables.length > 200) {
      throw new ApiError(400, "Configure no more than 200 restaurant tables");
    }
    const identifiers = new Set();
    tables = rawTables.map((table) => {
      const identifier = String(table?.identifier || "").trim();
      const type = String(table?.type || "").trim();
      const capacity = Number(table?.capacity);
      const bookingDurationMinutes = Number(table?.bookingDurationMinutes ?? 120);
      const minimumGuests = Number(table?.minimumGuests ?? 1);
      const minimumSpendPaise = Number(table?.minimumSpendPaise ?? 0);
      const section = String(table?.section || "").trim();
      if (
        !identifier ||
        identifier.length > 30 ||
        !type ||
        type.length > 40 ||
        !Number.isInteger(capacity) ||
        capacity < 1 ||
        capacity > 100 ||
        !Number.isInteger(bookingDurationMinutes) ||
        bookingDurationMinutes < 15 ||
        bookingDurationMinutes > 1440 ||
        !Number.isInteger(minimumGuests) ||
        minimumGuests < 1 ||
        minimumGuests > capacity ||
        !Number.isSafeInteger(minimumSpendPaise) ||
        minimumSpendPaise < 0 ||
        section.length > 60 ||
        (table?._id && !mongoose.isValidObjectId(table._id))
      ) {
        throw new ApiError(400, "Each table needs valid capacity, type and booking requirements");
      }
      const normalizedIdentifier = identifier.toLocaleLowerCase("en");
      if (identifiers.has(normalizedIdentifier)) {
        throw new ApiError(400, "Table identifiers must be unique");
      }
      identifiers.add(normalizedIdentifier);
      return {
        ...(table?._id ? { _id: table._id } : {}),
        identifier,
        type,
        capacity,
        bookingDurationMinutes,
        minimumGuests,
        minimumSpendPaise,
        section,
        isAvailable: table?.isAvailable !== false,
      };
    });
  }

  return {
    days,
    slots: normalizedSlots,
    maxGuests,
    maxDaysInAdvance,
    blockedDates: [...new Set(blockedDates)],
    ...(tables ? { tables } : {}),
  };
};

export const getPublicTableBookingOptions = asyncHandler(async (req, res) => {
  const vendor = await getApprovedRestaurant(req.params.vendorId);
  const feature = vendor.tableBooking;
  const dateKey = String(req.query.date || "");
  const dateState = getDateWindowState(dateKey, feature?.maxDaysInAdvance || 30);
  if (!dateState.valid) {
    throw new ApiError(400, "Choose a date within the restaurant's booking window");
  }

  const enabled =
    isTableBookingEnabled(vendor) &&
    feature.days.includes(dateState.day) &&
    !(feature.blockedDates || []).includes(dateKey);
  if (!enabled) {
    return res.json({
      success: true,
      data: {
        enabled: false,
        maxDaysInAdvance: feature.maxDaysInAdvance || 30,
        maxGuests: feature.maxGuests || 12,
        bookingFeePaise: 0,
        hasTableInventory: Boolean(feature.tables?.length),
        slots: [],
      },
    });
  }

  const slots = await Promise.all(
    feature.slots
      .filter((slot) => isSlotInFuture(slot, dateState))
      .map(async (slot) => ({
        ...(await getSlotAvailability(vendor._id, dateKey, slot)),
        tables: await getAvailableTables(
          vendor._id,
          dateKey,
          slot,
          feature.tables || [],
        ),
      })),
  );

  res.json({
    success: true,
    data: {
      enabled: true,
      vendor: { id: vendor._id, name: vendor.businessName },
      dateKey,
      day: dateState.day,
      maxGuests: feature.maxGuests,
      maxDaysInAdvance: feature.maxDaysInAdvance,
      bookingFeePaise: 0,
      hasTableInventory: Boolean(feature.tables?.length),
      slots,
    },
  });
});

export const updateVendorTableBookingSchedule = asyncHandler(async (req, res) => {
  const schedule = validateVendorSchedule(req.body);
  const vendor = req.vendor;
  if (!ELIGIBLE_BUSINESS_TYPES.has(vendor.businessType)) {
    throw new ApiError(403, "Table reservations are available only for restaurants, cafes and dhabas");
  }
  vendor.tableBooking = {
    ...(vendor.tableBooking?.toObject?.() || vendor.tableBooking || {}),
    ...schedule,
    tables: schedule.tables || vendor.tableBooking?.tables || [],
    bookingFeePaise: 0,
  };
  await vendor.save();
  res.json({
    success: true,
    data: {
      days: vendor.tableBooking.days,
      slots: vendor.tableBooking.slots,
      tables: vendor.tableBooking.tables || [],
      maxGuests: vendor.tableBooking.maxGuests,
      maxDaysInAdvance: vendor.tableBooking.maxDaysInAdvance,
      blockedDates: vendor.tableBooking.blockedDates,
    },
  });
});

export const getVendorTableBookingSchedule = asyncHandler(async (req, res) => {
  if (!ELIGIBLE_BUSINESS_TYPES.has(req.vendor.businessType)) {
    throw new ApiError(403, "Table reservations are available only for restaurants, cafes and dhabas");
  }
  const feature = req.vendor.tableBooking || {};
  res.json({
    success: true,
    data: {
      enabled: isTableBookingEnabled(req.vendor),
      startsAt: feature.startsAt || null,
      expiresAt: feature.expiresAt || null,
      bookingFeePaise: 0,
      days: feature.days || [],
      slots: feature.slots || [],
      tables: feature.tables || [],
      maxGuests: feature.maxGuests || 12,
      maxDaysInAdvance: feature.maxDaysInAdvance || 30,
      blockedDates: feature.blockedDates || [],
    },
  });
});

export const getVendorTableBookingData = asyncHandler(async (req, res) => {
  const vendor = req.vendor;
  if (!isTableBookingEnabled(vendor)) {
    throw new ApiError(403, "Table reservation management is not enabled for this vendor");
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const status = String(req.query.status || "");
  const query = { vendor: vendor._id };
  if (
    status &&
    !["pending", "confirmed", "rejected", "cancelled", "completed"].includes(status)
  ) {
    throw new ApiError(400, "Unsupported reservation status filter");
  }
  if (status) {
    query.status = status;
  }
  const [bookings, total] = await Promise.all([
    RestaurantBooking.find(query)
      .sort({ dateKey: -1, startTime: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RestaurantBooking.countDocuments(query),
  ]);
  res.json({
    success: true,
    data: {
      feature: {
        enabled: isTableBookingEnabled(vendor),
        startsAt: vendor.tableBooking?.startsAt || null,
        expiresAt: vendor.tableBooking?.expiresAt || null,
        days: vendor.tableBooking?.days || [],
        slots: vendor.tableBooking?.slots || [],
        tables: vendor.tableBooking?.tables || [],
        maxGuests: vendor.tableBooking?.maxGuests || 12,
        maxDaysInAdvance: vendor.tableBooking?.maxDaysInAdvance || 30,
        bookingFeePaise: 0,
        blockedDates: vendor.tableBooking?.blockedDates || [],
      },
      bookings,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});

export const createRestaurantBooking = asyncHandler(async (req, res) => {
  const { vendorId, dateKey, slotId, guests, tableId = "", tableType = "", specialRequests = "" } =
    req.body;
  if (
    !mongoose.isValidObjectId(vendorId) ||
    !mongoose.isValidObjectId(slotId) ||
    (tableId && !mongoose.isValidObjectId(tableId))
  ) {
    throw new ApiError(400, "Choose a valid restaurant and time slot");
  }
  if (!isValidDateKey(dateKey)) {
    throw new ApiError(400, "Choose a valid reservation date");
  }
  const guestCount = Number(guests);
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 100) {
    throw new ApiError(400, "Guest count must be between 1 and 100");
  }
  if (typeof specialRequests !== "string" || specialRequests.length > 500) {
    throw new ApiError(400, "Special requests must be 500 characters or fewer");
  }
  if (typeof tableType !== "string" || tableType.length > 40) {
    throw new ApiError(400, "Table type must be a short text value");
  }

  const session = await mongoose.startSession();
  let booking;
  try {
    await session.withTransaction(async () => {
      const vendor = await getApprovedRestaurant(vendorId, session);
      if (!isTableBookingEnabled(vendor)) {
        throw new ApiError(403, "Table booking is not currently enabled for this restaurant");
      }
      const feature = vendor.tableBooking;
      const dateState = getDateWindowState(dateKey, feature.maxDaysInAdvance);
      if (
        !dateState.valid ||
        !feature.days.includes(dateState.day) ||
        (feature.blockedDates || []).includes(dateKey)
      ) {
        throw new ApiError(400, "This date is not available for reservations");
      }
      const slot = feature.slots.id(slotId);
      if (!slot || !isSlotInFuture(slot, dateState)) {
        throw new ApiError(400, "This reservation time is not available");
      }
      if (guestCount > feature.maxGuests) {
        throw new ApiError(400, `This restaurant accepts up to ${feature.maxGuests} guests per reservation`);
      }
      if (
        tableType &&
        (!Array.isArray(slot.tableTypes) || !slot.tableTypes.includes(tableType))
      ) {
        throw new ApiError(400, "Selected table type is not available for this time");
      }
      const table = tableId ? feature.tables?.id(tableId) : null;
      if (feature.tables?.length && !tableId) {
        throw new ApiError(400, "Select an available table for this reservation");
      }
      if (tableId && !table) {
        throw new ApiError(400, "Selected table is not configured for this restaurant");
      }
      if (
        table &&
        (!table.isAvailable ||
          guestCount > table.capacity ||
          guestCount < (table.minimumGuests || 1) ||
          (tableType && table.type !== tableType))
      ) {
        throw new ApiError(400, "Selected table does not meet this reservation's requirements");
      }
      const bookingEndTime = table
        ? addMinutesToTime(
            slot.startTime,
            table.bookingDurationMinutes || 120,
          )
        : slot.endTime;
      if (!bookingEndTime) {
        throw new ApiError(400, "The selected table duration extends past the reservation day");
      }

      const existing = await RestaurantBooking.exists({
        vendor: vendor._id,
        customer: req.customer._id,
        dateKey,
        slotId,
        status: { $in: ACTIVE_BOOKING_STATUSES },
      }).session(session);
      if (existing) {
        throw new ApiError(409, "You already have an active reservation for this time");
      }

      const slotFilter = {
        vendor: vendor._id,
        dateKey,
        slotId: slot._id,
      };
      if (table) {
        await touchTableBookingLock({
          vendorId: vendor._id,
          dateKey,
          tableId: table._id,
          session,
        });
        const overlappingTableBooking = await RestaurantBooking.exists({
          vendor: vendor._id,
          dateKey,
          tableId: table._id,
          status: { $in: ACTIVE_BOOKING_STATUSES },
          startTime: { $lt: bookingEndTime },
          endTime: { $gt: slot.startTime },
        }).session(session);
        if (overlappingTableBooking) {
          throw new ApiError(409, "This table has just been reserved for an overlapping time");
        }
      }
      await RestaurantBookingSlot.updateOne(
        slotFilter,
        {
          $setOnInsert: {
            vendor: vendor._id,
            dateKey,
            slotId: slot._id,
            capacity: slot.capacity,
            reservedCount: 0,
          },
        },
        { upsert: true, session },
      );
      const reservation = await RestaurantBookingSlot.findOneAndUpdate(
        { ...slotFilter, reservedCount: { $lt: slot.capacity } },
        {
          $set: { capacity: slot.capacity },
          $inc: { reservedCount: 1 },
        },
        { returnDocument: "after", session },
      );
      if (!reservation) {
        throw new ApiError(409, "This time slot has just become fully booked");
      }

      if (Number(feature.bookingFeePaise || 0) !== 0) {
        throw new ApiError(503, "Paid table reservations are not available yet");
      }
      const financialConfig = await getFinancialSettingsAt();
      const override = vendor.commissionOverrides?.tableReservations;
      const commissionRule =
        override && typeof override.enabled === "boolean"
          ? override
          : financialConfig.settings.tableReservationCommission;
      const commissionPaise = calculateCommissionPaise(
        Number(feature.bookingFeePaise || 0),
        commissionRule,
      );
      booking = new RestaurantBooking({
        vendor: vendor._id,
        customer: req.customer._id,
        customerSnapshot: {
          name: [req.customer.firstName, req.customer.lastName].filter(Boolean).join(" "),
          phone: req.customer.phone,
          email: req.customer.email,
        },
        dateKey,
        day: dateState.day,
        slotId: slot._id,
        slotLabel: slot.label,
        startTime: slot.startTime,
        endTime: bookingEndTime,
        ...(table
          ? {
              tableId: table._id,
              tableSnapshot: {
                identifier: table.identifier,
                type: table.type,
                section: table.section || "",
                capacity: table.capacity,
                minimumSpendPaise: table.minimumSpendPaise || 0,
              },
            }
          : {}),
        guests: guestCount,
        tableType,
        specialRequests: specialRequests.trim(),
        status: "pending",
        payment: {
          status: "not_required",
          bookingFeePaise: 0,
        },
        financialSnapshot: {
          configurationVersion: financialConfig.version,
          capturedAt: new Date(),
          commissionEnabled: commissionRule.enabled,
          commissionType: commissionRule.type,
          commissionBps:
            commissionRule.type === "percentage"
              ? commissionRule.rateBps
              : 0,
          commissionFixedPaise:
            commissionRule.type === "fixed"
              ? commissionRule.fixedPaise
              : 0,
          grossAmountPaise: 0,
          commissionPaise,
        },
      });
      await booking.save({ session });
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "You already have an active reservation for this time");
    }
    throw error;
  } finally {
    await session.endSession();
  }

  res.status(201).json({ success: true, data: { booking, payment: null } });
});

export const getCustomerRestaurantBookings = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const [bookings, total] = await Promise.all([
    RestaurantBooking.find({ customer: req.customer._id })
      .populate("vendor", "businessName profileImage coverImage address")
      .sort({ dateKey: -1, startTime: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RestaurantBooking.countDocuments({ customer: req.customer._id }),
  ]);
  res.json({
    success: true,
    data: { bookings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});

export const cancelCustomerRestaurantBooking = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.bookingId)) {
    throw new ApiError(400, "A valid reservation is required");
  }
  const booking = await RestaurantBooking.findOne({
    _id: req.params.bookingId,
    customer: req.customer._id,
  });
  if (!booking) throw new ApiError(404, "Reservation not found");
  if (!["pending", "confirmed"].includes(booking.status)) {
    throw new ApiError(409, "This reservation can no longer be cancelled");
  }
  const updated = await releaseReservation(booking, "cancelled", "Cancelled by customer");
  if (!updated) throw new ApiError(409, "This reservation has already changed");
  res.json({ success: true, data: { booking: updated } });
});

export const updateVendorRestaurantBookingStatus = asyncHandler(async (req, res) => {
  if (!isTableBookingEnabled(req.vendor)) {
    throw new ApiError(403, "Table reservation management is not enabled for this vendor");
  }
  const { status, note = "" } = req.body;
  if (!mongoose.isValidObjectId(req.params.bookingId)) {
    throw new ApiError(400, "A valid reservation is required");
  }
  if (!["confirmed", "rejected", "completed"].includes(status)) {
    throw new ApiError(400, "Unsupported reservation status");
  }
  if (typeof note !== "string" || note.length > 500) {
    throw new ApiError(400, "Decision note must be 500 characters or fewer");
  }
  const booking = await RestaurantBooking.findOne({
    _id: req.params.bookingId,
    vendor: req.vendor._id,
  });
  if (!booking) throw new ApiError(404, "Reservation not found");
  if (
    (["confirmed", "rejected"].includes(status) && booking.status !== "pending") ||
    (status === "completed" && booking.status !== "confirmed")
  ) {
    throw new ApiError(409, "This reservation cannot be moved to that status");
  }
  const updated = status === "rejected"
    ? await releaseReservation(booking, status, note.trim())
    : await RestaurantBooking.findOneAndUpdate(
        {
          _id: booking._id,
          vendor: req.vendor._id,
          status: status === "completed" ? "confirmed" : "pending",
        },
        { $set: { status, decisionNote: note.trim(), decidedAt: new Date() } },
        { returnDocument: "after" },
      );
  if (!updated) throw new ApiError(409, "This reservation has already changed");
  res.json({ success: true, data: { booking: updated } });
});

export const updateAdminTableBookingFeature = asyncHandler(async (req, res) => {
  const vendor = await getApprovedRestaurant(req.params.vendorId);
  const { enabled, startsAt, expiresAt, bookingFeePaise } = req.body;
  const before = {
    enabled: vendor.tableBooking?.enabled || false,
    startsAt: vendor.tableBooking?.startsAt || null,
    expiresAt: vendor.tableBooking?.expiresAt || null,
  };
  if (typeof enabled !== "boolean") {
    throw new ApiError(400, "Feature enabled must be a boolean");
  }
  const fee = Number(bookingFeePaise);
  if (!Number.isSafeInteger(fee) || fee !== 0) {
    throw new ApiError(400, "Reservations are free in the current booking release");
  }
  const requestedStart = startsAt ? new Date(startsAt) : null;
  const requestedExpiry = expiresAt ? new Date(expiresAt) : null;
  if (
    (requestedStart && !Number.isFinite(requestedStart.getTime())) ||
    (requestedExpiry && !Number.isFinite(requestedExpiry.getTime()))
  ) {
    throw new ApiError(400, "Activation dates must be valid");
  }
  const datesValid =
    requestedStart &&
    requestedExpiry &&
    Number.isFinite(requestedStart.getTime()) &&
    Number.isFinite(requestedExpiry.getTime()) &&
    requestedExpiry > requestedStart;
  if (enabled && !datesValid) {
    throw new ApiError(400, "Set a valid activation date and a later expiry date");
  }
  const start = requestedStart || vendor.tableBooking?.startsAt || null;
  const expiry = requestedExpiry || vendor.tableBooking?.expiresAt || null;
  if (enabled && (!vendor.tableBooking?.days?.length || !vendor.tableBooking?.slots?.length)) {
    throw new ApiError(400, "The vendor must configure booking days and time slots before activation");
  }

  vendor.tableBooking.enabled = enabled;
  vendor.tableBooking.startsAt = start;
  vendor.tableBooking.expiresAt = expiry;
  vendor.tableBooking.bookingFeePaise = 0;
  await vendor.save();
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: enabled ? "activate" : "deactivate",
    module: "table_booking",
    target: {
      id: vendor._id,
      type: "vendor",
      name: vendor.businessName,
    },
    description: `${enabled ? "Activated" : "Deactivated"} free table reservations`,
    before,
    after: {
      enabled,
      startsAt: start,
      expiresAt: expiry,
      bookingFeePaise: 0,
    },
    req,
  });
  res.json({
    success: true,
    data: {
      vendorId: vendor._id,
      businessName: vendor.businessName,
      tableBooking: {
        enabled: vendor.tableBooking.enabled,
        startsAt: vendor.tableBooking.startsAt,
        expiresAt: vendor.tableBooking.expiresAt,
        bookingFeePaise: vendor.tableBooking.bookingFeePaise,
        days: vendor.tableBooking.days,
        slots: vendor.tableBooking.slots,
      },
    },
  });
});

export const getAdminRestaurantBookings = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = {};
  if (req.query.vendorId) {
    if (!mongoose.isValidObjectId(req.query.vendorId)) {
      throw new ApiError(400, "A valid restaurant is required");
    }
    filter.vendor = req.query.vendorId;
  }
  if (req.query.status) {
    if (!["pending", "confirmed", "rejected", "cancelled", "completed"].includes(req.query.status)) {
      throw new ApiError(400, "Unsupported reservation status filter");
    }
    filter.status = req.query.status;
  }
  const [bookings, total] = await Promise.all([
    RestaurantBooking.find(filter)
      .populate("vendor", "businessName")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RestaurantBooking.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: { bookings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});
