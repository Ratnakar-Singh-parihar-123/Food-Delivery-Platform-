import mongoose from "mongoose";
import Razorpay from "razorpay";
import EventBooking, { EventBookingDayLock } from "../models/EventBooking.js";
import Vendor from "../models/vendor.js";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { createAuditLog } from "../services/auditLogService.js";
import { verifyPaymentSignature } from "../services/paymentService.js";
import {
  calculateCommissionPaise,
  getFinancialSettingsAt,
} from "../services/financialConfigurationService.js";
import { ensureEventSettlement } from "../services/eventSettlementService.js";
import { getLocalDateParts, isValidDateKey } from "./restaurantBookingController.js";

const EVENT_TYPES = new Set([
  "birthday_party",
  "anniversary",
  "family_function",
  "corporate_event",
  "private_gathering",
  "other",
]);
const EVENT_ACTIVE_STATUSES = [
  "pending",
  "quoted",
  "awaiting_payment",
  "confirmed",
];
const SLOT_MINUTES = 15;
const DEFAULT_HOLD_HOURS = 24;
const MAX_HOLD_HOURS = 72;
const ELIGIBLE_BUSINESS_TYPES = new Set(["restaurant", "dhaba", "cafe"]);

const getFeature = (vendor, now = new Date()) => {
  const feature = vendor?.eventBooking;
  const startsAt = new Date(feature?.startsAt).getTime();
  const expiresAt = new Date(feature?.expiresAt).getTime();
  return feature?.enabled &&
    Number.isFinite(startsAt) &&
    Number.isFinite(expiresAt) &&
    startsAt <= now.getTime() &&
    expiresAt > now.getTime()
    ? feature
    : null;
};

const getApprovedVendor = async (vendorId) => {
  if (!mongoose.isValidObjectId(vendorId)) {
    throw new ApiError(400, "A valid restaurant is required");
  }
  const vendor = await Vendor.findById(vendorId);
  if (
    !vendor ||
    vendor.approvalStatus !== "approved" ||
    !vendor.isActive ||
    vendor.isBlocked ||
    !ELIGIBLE_BUSINESS_TYPES.has(vendor.businessType)
  ) {
    throw new ApiError(404, "Restaurant is not available for event bookings");
  }
  return vendor;
};

const requireEnabledFeature = (vendor) => {
  const feature = getFeature(vendor);
  if (!feature) throw new ApiError(404, "Event booking is not available");
  return feature;
};

const normalizeTextList = (value, { label, maxItems, maxLength }) => {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new ApiError(400, `${label} must contain at most ${maxItems} entries`);
  }
  const values = value.map((entry) => {
    if (typeof entry !== "string" || !entry.trim() || entry.trim().length > maxLength) {
      throw new ApiError(400, `${label} contains an invalid entry`);
    }
    return entry.trim();
  });
  if (new Set(values).size !== values.length) {
    throw new ApiError(400, `${label} entries must be unique`);
  }
  return values;
};

export const validateEventBookingConfiguration = (body) => {
  const guestCapacity = Number(body.guestCapacity);
  const supportedEventTypes = normalizeTextList(body.supportedEventTypes, {
    label: "Supported event types",
    maxItems: EVENT_TYPES.size,
    maxLength: 40,
  });
  if (
    !Number.isInteger(guestCapacity) ||
    guestCapacity < 1 ||
    guestCapacity > 2000
  ) {
    throw new ApiError(400, "Guest capacity must be between 1 and 2000");
  }
  if (
    !supportedEventTypes.length ||
    supportedEventTypes.some((type) => !EVENT_TYPES.has(type))
  ) {
    throw new ApiError(400, "Select at least one valid event type");
  }

  const allowedDays = new Set([
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ]);
  const availableDays = normalizeTextList(body.availableDays, {
    label: "Available days",
    maxItems: 7,
    maxLength: 10,
  });
  if (!availableDays.length || availableDays.some((day) => !allowedDays.has(day))) {
    throw new ApiError(400, "Select at least one valid event day");
  }

  const availableStartTimes = normalizeTextList(body.availableStartTimes, {
    label: "Available start times",
    maxItems: 48,
    maxLength: 5,
  });
  if (
    !availableStartTimes.length ||
    availableStartTimes.some((time) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return true;
      const [hours, minutes] = time.split(":").map(Number);
      return (hours * 60 + minutes) % SLOT_MINUTES !== 0;
    })
  ) {
    throw new ApiError(400, "Set at least one start time in 15-minute increments");
  }

  const blockedDates = body.blockedDates;
  if (
    !Array.isArray(blockedDates) ||
    blockedDates.length > 180 ||
    blockedDates.some((date) => !isValidDateKey(date))
  ) {
    throw new ApiError(400, "Blocked dates must be valid YYYY-MM-DD dates");
  }

  const facilities = normalizeTextList(body.facilities || [], {
    label: "Facilities",
    maxItems: 30,
    maxLength: 80,
  });
  if (!Array.isArray(body.packages) || body.packages.length > 20) {
    throw new ApiError(400, "Configure up to 20 event packages");
  }
  const packages = body.packages.map((item) => {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    const basePricePaise = Number(item?.basePricePaise);
    const pricePerGuestPaise = Number(item?.pricePerGuestPaise || 0);
    const minimumGuests = Number(item?.minimumGuests || 1);
    const maximumGuests = Number(item?.maximumGuests);
    const durationMinutes = item?.durationMinutes;
    if (
      !name ||
      name.length > 80 ||
      !Number.isSafeInteger(basePricePaise) ||
      basePricePaise < 0 ||
      !Number.isSafeInteger(pricePerGuestPaise) ||
      pricePerGuestPaise < 0 ||
      !Number.isInteger(minimumGuests) ||
      minimumGuests < 1 ||
      !Number.isInteger(maximumGuests) ||
      maximumGuests < minimumGuests ||
      maximumGuests > guestCapacity ||
      !Array.isArray(durationMinutes) ||
      !durationMinutes.length ||
      durationMinutes.some(
        (duration) =>
          !Number.isInteger(Number(duration)) ||
          Number(duration) < SLOT_MINUTES ||
          Number(duration) > 1440 ||
          Number(duration) % SLOT_MINUTES !== 0,
      )
    ) {
      throw new ApiError(400, "Each package needs valid pricing, capacity and duration options");
    }
    return {
      ...(item._id && mongoose.isValidObjectId(item._id)
        ? { _id: item._id }
        : {}),
      name,
      description: String(item.description || "").trim().slice(0, 500),
      basePricePaise,
      pricePerGuestPaise,
      minimumGuests,
      maximumGuests,
      durationMinutes: [...new Set(durationMinutes.map(Number))],
      facilities: normalizeTextList(item.facilities || [], {
        label: `Facilities for ${name}`,
        maxItems: 30,
        maxLength: 80,
      }),
      isActive: item.isActive !== false,
    };
  });

  return {
    guestCapacity,
    supportedEventTypes,
    availableDays,
    availableStartTimes,
    blockedDates: [...new Set(blockedDates)],
    facilities,
    packages,
  };
};

const getDateWindow = (dateKey, maxDays = 365) => {
  if (!isValidDateKey(dateKey)) return null;
  const nowParts = getLocalDateParts(new Date());
  const todayKey = `${nowParts.year}-${nowParts.month}-${nowParts.day}`;
  const difference =
    (Date.parse(`${dateKey}T00:00:00.000Z`) -
      Date.parse(`${todayKey}T00:00:00.000Z`)) /
    86_400_000;
  if (!Number.isInteger(difference) || difference < 0 || difference > maxDays) {
    return null;
  }
  const weekday = new Date(`${dateKey}T00:00:00.000Z`)
    .toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })
    .toLowerCase();
  return { weekday, isToday: difference === 0, nowParts };
};

const getMinuteOfDay = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const isEventWithinSameDay = (startTime, durationMinutes) =>
  getMinuteOfDay(startTime) + durationMinutes <= 24 * 60;

export const hasEventCapacity = ({
  candidateStart,
  durationMinutes,
  guestCount,
  capacity,
  activeBookings,
}) => {
  const candidateEnd = candidateStart + durationMinutes;
  for (let minute = candidateStart; minute < candidateEnd; minute += SLOT_MINUTES) {
    let occupied = 0;
    for (const active of activeBookings) {
      const activeStart = getMinuteOfDay(active.startTime);
      const activeEnd = activeStart + active.durationMinutes;
      if (activeStart <= minute && minute < activeEnd) {
        occupied += active.guestCount;
      }
    }
    if (occupied + guestCount > capacity) return false;
  }
  return true;
};

const reserveCapacity = async ({
  vendorId,
  dateKey,
  startTime,
  durationMinutes,
  guestCount,
  capacity,
  booking,
}) => {
  try {
    await EventBookingDayLock.updateOne(
      { vendor: vendorId, dateKey },
      { $setOnInsert: { vendor: vendorId, dateKey, revision: 0 } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const lock = await EventBookingDayLock.findOne({ vendor: vendorId, dateKey })
        .session(session);
      if (!lock) throw new ApiError(409, "Event availability is being updated");
      await EventBookingDayLock.updateOne(
        { _id: lock._id },
        { $inc: { revision: 1 } },
        { session },
      );

      const now = new Date();
      const activeBookings = await EventBooking.find({
        vendor: vendorId,
        dateKey,
        status: { $in: EVENT_ACTIVE_STATUSES },
        $or: [
          { capacityHoldExpiresAt: null },
          { capacityHoldExpiresAt: { $gt: now } },
        ],
      })
        .select("startTime durationMinutes guestCount")
        .session(session);
      const candidateStart = getMinuteOfDay(startTime);
      if (
        !hasEventCapacity({
          candidateStart,
          durationMinutes,
          guestCount,
          capacity,
          activeBookings,
        })
      ) {
        throw new ApiError(409, "Guest capacity is already reserved for part of this time");
      }

      [created] = await EventBooking.create([booking], { session });
    });
  } finally {
    await session.endSession();
  }
  return created;
};

const toPublicPackage = (item) => ({
  id: String(item._id),
  name: item.name,
  description: item.description,
  basePricePaise: item.basePricePaise,
  pricePerGuestPaise: item.pricePerGuestPaise,
  minimumGuests: item.minimumGuests,
  maximumGuests: item.maximumGuests,
  durationMinutes: item.durationMinutes,
  facilities: item.facilities,
});

export const getPublicEventBookingOptions = asyncHandler(async (req, res) => {
  const vendor = await getApprovedVendor(req.params.vendorId);
  const feature = requireEnabledFeature(vendor);
  res.json({
    success: true,
    data: {
      vendor: { id: vendor._id, name: vendor.businessName },
      guestCapacity: feature.guestCapacity,
      supportedEventTypes: feature.supportedEventTypes,
      availableDays: feature.availableDays,
      availableStartTimes: feature.availableStartTimes,
      blockedDates: feature.blockedDates,
      facilities: feature.facilities,
      packages: feature.packages.filter((item) => item.isActive).map(toPublicPackage),
    },
  });
});

export const updateVendorEventBookingConfiguration = asyncHandler(
  async (req, res) => {
    const vendor = req.vendor;
    const configuration = validateEventBookingConfiguration(req.body);
    Object.assign(vendor.eventBooking, configuration);
    await vendor.save();
    res.json({
      success: true,
      message: "Event booking packages and availability saved",
      data: { eventBooking: vendor.eventBooking },
    });
  },
);

export const createCustomerEventBooking = asyncHandler(async (req, res) => {
  const { vendorId, packageId, eventType, customEventType, dateKey, startTime } =
    req.body;
  const vendor = await getApprovedVendor(vendorId);
  const feature = requireEnabledFeature(vendor);
  if (!EVENT_TYPES.has(eventType) || !feature.supportedEventTypes.includes(eventType)) {
    throw new ApiError(400, "This event type is not available at the selected venue");
  }
  if (eventType === "other" && !String(customEventType || "").trim()) {
    throw new ApiError(400, "Describe the event type");
  }
  const dateWindow = getDateWindow(dateKey);
  if (!dateWindow) {
    throw new ApiError(400, "Choose an event date within the next 365 days");
  }
  if (!feature.availableDays.includes(dateWindow.weekday)) {
    throw new ApiError(400, "The venue is not available on the selected date");
  }
  if ((feature.blockedDates || []).includes(dateKey)) {
    throw new ApiError(409, "The selected date is unavailable");
  }
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime || "") ||
    getMinuteOfDay(startTime) % SLOT_MINUTES !== 0 ||
    !feature.availableStartTimes.includes(startTime)
  ) {
    throw new ApiError(400, "Choose an available event start time");
  }
  if (dateWindow.isToday) {
    const currentMinute =
      Number(dateWindow.nowParts.hour) * 60 +
      Number(dateWindow.nowParts.minute);
    if (getMinuteOfDay(startTime) <= currentMinute) {
      throw new ApiError(400, "Choose an event start time in the future");
    }
  }

  const packageItem = feature.packages.find(
    (item) => String(item._id) === String(packageId) && item.isActive,
  );
  if (!packageItem) throw new ApiError(404, "Event package is not available");
  const durationMinutes = Number(req.body.durationMinutes);
  const guestCount = Number(req.body.guestCount);
  if (!packageItem.durationMinutes.includes(durationMinutes)) {
    throw new ApiError(400, "Choose a duration supported by this package");
  }
  if (!isEventWithinSameDay(startTime, durationMinutes)) {
    throw new ApiError(400, "Event duration must end before midnight");
  }
  if (
    !Number.isInteger(guestCount) ||
    guestCount < packageItem.minimumGuests ||
    guestCount > packageItem.maximumGuests ||
    guestCount > feature.guestCapacity
  ) {
    throw new ApiError(400, "Guest count is outside this package's capacity");
  }
  const requestedFacilities = normalizeTextList(
    req.body.requestedFacilities || [],
    { label: "Requested facilities", maxItems: 30, maxLength: 80 },
  );
  const availableFacilities = new Set([
    ...(feature.facilities || []),
    ...(packageItem.facilities || []),
  ]);
  if (requestedFacilities.some((facility) => !availableFacilities.has(facility))) {
    throw new ApiError(400, "One or more requested facilities are unavailable");
  }
  const specialNotes = String(req.body.specialNotes || "").trim();
  if (specialNotes.length > 1500) {
    throw new ApiError(400, "Special notes must be 1500 characters or fewer");
  }

  const customer = req.customer;
  const customerName =
    `${customer.firstName || ""} ${customer.lastName || ""}`.trim() ||
    customer.name ||
    "";
  const created = await reserveCapacity({
    vendorId: vendor._id,
    dateKey,
    startTime,
    durationMinutes,
    guestCount,
    capacity: feature.guestCapacity,
    booking: {
      vendor: vendor._id,
      customer: customer._id,
      customerSnapshot: {
        name: customerName,
        phone: customer.phone || "",
        email: customer.email || "",
      },
      eventType,
      customEventType:
        eventType === "other" ? String(customEventType).trim().slice(0, 80) : "",
      dateKey,
      startTime,
      durationMinutes,
      guestCount,
      packageSnapshot: {
        packageId: packageItem._id,
        name: packageItem.name,
        description: packageItem.description,
      },
      requestedFacilities,
      specialNotes,
      status: "pending",
      capacityHoldExpiresAt: new Date(
        Date.now() + DEFAULT_HOLD_HOURS * 60 * 60 * 1000,
      ),
    },
  });

  res.status(201).json({
    success: true,
    message: "Event request sent to the venue",
    data: { booking: created },
  });
});

export const getCustomerEventBookings = asyncHandler(async (req, res) => {
  const customerId = req.customer._id;
  const bookings = await EventBooking.find({ customer: customerId })
    .populate("vendor", "businessName profileImage")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  const now = Date.now();
  res.json({
    success: true,
    data: {
      bookings: bookings.map((booking) => ({
        ...booking,
        status:
          ["pending", "quoted"].includes(booking.status) &&
          booking.capacityHoldExpiresAt &&
          booking.capacityHoldExpiresAt.getTime() <= now
            ? "expired"
            : booking.status,
      })),
    },
  });
});

export const updateVendorEventBooking = asyncHandler(async (req, res) => {
  const booking = await EventBooking.findOne({
    _id: req.params.bookingId,
    vendor: req.vendor._id,
  });
  if (!booking) throw new ApiError(404, "Event booking not found");
  const now = new Date();
  if (
    booking.capacityHoldExpiresAt &&
    booking.capacityHoldExpiresAt <= now &&
    ["pending", "quoted"].includes(booking.status)
  ) {
    booking.status = "expired";
    await booking.save();
    throw new ApiError(409, "The capacity hold has expired; the customer must submit a new request");
  }

  if (req.body.action === "quote") {
    if (booking.status !== "pending") {
      throw new ApiError(409, "Only pending event requests can be quoted");
    }
    const totalPaise = Number(req.body.totalPaise);
    const advancePaise = Number(req.body.advancePaise);
    const validityHours = Number(req.body.validityHours || 48);
    if (
      !Number.isSafeInteger(totalPaise) ||
      totalPaise < 1 ||
      !Number.isSafeInteger(advancePaise) ||
      advancePaise < 1 ||
      advancePaise > totalPaise ||
      !Number.isInteger(validityHours) ||
      validityHours < 1 ||
      validityHours > MAX_HOLD_HOURS
    ) {
      throw new ApiError(400, "Enter a valid quote, advance and quote expiry");
    }
    const validUntil = new Date(Date.now() + validityHours * 60 * 60 * 1000);
    booking.quote = {
      totalPaise,
      advancePaise,
      note: String(req.body.note || "").trim().slice(0, 1000),
      sentAt: now,
      validUntil,
      approvedAt: null,
    };
    booking.capacityHoldExpiresAt = validUntil;
    booking.status = "quoted";
  } else if (req.body.action === "reject") {
    if (!["pending", "quoted"].includes(booking.status)) {
      throw new ApiError(409, "This event request can no longer be rejected");
    }
    booking.status = "rejected";
    booking.capacityHoldExpiresAt = null;
    booking.decisionNote = String(req.body.note || "").trim().slice(0, 1000);
    booking.decidedAt = now;
  } else if (req.body.action === "complete") {
    if (booking.status !== "confirmed") {
      throw new ApiError(409, "Only confirmed events can be marked completed");
    }
    booking.status = "completed";
    booking.decidedAt = now;
  } else {
    throw new ApiError(400, "Choose quote, reject or complete");
  }

  await booking.save();
  res.json({ success: true, data: { booking } });
});

export const approveCustomerEventQuote = asyncHandler(async (req, res) => {
  const booking = await EventBooking.findOne({
    _id: req.params.bookingId,
    customer: req.customer._id,
  });
  if (!booking) throw new ApiError(404, "Event booking not found");
  if (
    booking.status !== "quoted" ||
    !booking.quote?.validUntil ||
    booking.quote.validUntil <= new Date() ||
    booking.capacityHoldExpiresAt <= new Date()
  ) {
    throw new ApiError(409, "This quotation has expired or is no longer available");
  }
  booking.status = "awaiting_payment";
  booking.quote.approvedAt = new Date();
  booking.capacityHoldExpiresAt = new Date(
    Date.now() + DEFAULT_HOLD_HOURS * 60 * 60 * 1000,
  );
  booking.payment.status = "pending";
  booking.payment.amountPaise = booking.quote.advancePaise;
  await booking.save();
  res.json({ success: true, data: { booking } });
});

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new ApiError(503, "Razorpay is not configured for event advance payments");
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

export const createEventPaymentOrder = asyncHandler(async (req, res) => {
  const booking = await EventBooking.findOne({
    _id: req.params.bookingId,
    customer: req.customer._id,
  });
  if (!booking) throw new ApiError(404, "Event booking not found");
  if (
    booking.status !== "awaiting_payment" ||
    booking.payment.status !== "pending" ||
    booking.capacityHoldExpiresAt <= new Date()
  ) {
    throw new ApiError(409, "This booking is not awaiting an advance payment");
  }

  const razorpay = getRazorpayClient();
  if (booking.payment.razorpayOrderId) {
    const existing = await razorpay.orders.fetch(booking.payment.razorpayOrderId);
    if (
      Number(existing.amount) !== booking.payment.amountPaise ||
      existing.currency !== "INR"
    ) {
      throw new ApiError(409, "Existing payment order does not match the approved quote");
    }
    return res.json({
      success: true,
      data: {
        razorpayOrderId: existing.id,
        amount: existing.amount,
        currency: existing.currency,
      },
    });
  }

  const order = await razorpay.orders.create({
    amount: booking.payment.amountPaise,
    currency: "INR",
    receipt: `event_${booking._id}`,
    notes: {
      eventBookingId: String(booking._id),
      customerId: String(req.customer._id),
      vendorId: String(booking.vendor),
    },
  });
  const saved = await EventBooking.updateOne(
    {
      _id: booking._id,
      customer: req.customer._id,
      status: "awaiting_payment",
      "payment.status": "pending",
      "payment.razorpayOrderId": { $in: ["", null] },
    },
    {
      $set: {
        "payment.razorpayOrderId": order.id,
        "payment.status": "order_created",
      },
    },
  );
  if (saved.modifiedCount !== 1) {
    throw new ApiError(409, "Payment order could not be linked; contact support before retrying");
  }
  res.json({
    success: true,
    data: {
      razorpayOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
    },
  });
});

export const verifyEventPayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  if (
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)
  ) {
    throw new ApiError(400, "Invalid event payment signature");
  }
  const booking = await EventBooking.findOne({
    _id: req.params.bookingId,
    customer: req.customer._id,
    "payment.razorpayOrderId": razorpayOrderId,
  });
  if (!booking) throw new ApiError(404, "Event booking payment not found");
  if (
    booking.payment.status === "paid" &&
    booking.payment.razorpayPaymentId === razorpayPaymentId
  ) {
    await ensureEventSettlement(booking);
    return res.json({ success: true, message: "Advance payment already verified" });
  }
  if (
    booking.status !== "awaiting_payment" ||
    booking.payment.status !== "order_created" ||
    booking.capacityHoldExpiresAt <= new Date()
  ) {
    throw new ApiError(409, "Event booking is no longer awaiting payment");
  }

  const razorpay = getRazorpayClient();
  const payment = await razorpay.payments.fetch(razorpayPaymentId);
  if (
    payment.order_id !== razorpayOrderId ||
    Number(payment.amount) !== booking.payment.amountPaise ||
    payment.currency !== "INR" ||
    payment.status !== "captured"
  ) {
    throw new ApiError(400, "The provider payment does not match the approved advance");
  }
  if (booking.capacityHoldExpiresAt <= new Date()) {
    try {
      await razorpay.payments.refund(razorpayPaymentId, {
        amount: booking.payment.amountPaise,
        notes: { eventBookingId: String(booking._id), reason: "capacity_hold_expired" },
      });
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const refundedBooking = await EventBooking.findOneAndUpdate(
            { _id: booking._id, "payment.razorpayOrderId": razorpayOrderId },
            {
              $set: {
                status: "expired",
                "payment.status": "refunded",
                "payment.razorpayPaymentId": razorpayPaymentId,
                "payment.signatureVerified": true,
                "payment.paidAt": new Date(),
                "financialSnapshot.grossAmountPaise": booking.payment.amountPaise,
                "financialSnapshot.commissionPaise": 0,
                "financialSnapshot.vendorPayablePaise": 0,
                "financialSnapshot.refundAmountPaise": booking.payment.amountPaise,
                "financialSnapshot.paymentStatus": "refunded",
                "financialSnapshot.refundStatus": "refunded",
                "financialSnapshot.settlementStatus": "cancelled",
                "financialSnapshot.capturedAt": new Date(),
              },
            },
            { returnDocument: "after", session },
          );
          if (!refundedBooking) {
            throw new ApiError(409, "Expired event payment was already processed");
          }
          await ensureEventSettlement(refundedBooking, { session });
        });
      } finally {
        await session.endSession();
      }
    } catch (refundError) {
      console.error("[event-booking:late-payment-refund] Failed", {
        bookingId: String(booking._id),
        paymentId: razorpayPaymentId,
        errorCode: refundError.code,
      });
      throw new ApiError(
        502,
        "Payment completed after the reservation hold expired; refund processing needs support",
      );
    }
    throw new ApiError(
      409,
      "The reservation hold expired; the advance payment has been refunded",
    );
  }

  const [financialConfig, vendor] = await Promise.all([
    getFinancialSettingsAt(new Date()),
    Vendor.findById(booking.vendor).select("commissionOverrides").lean(),
  ]);
  const override = vendor?.commissionOverrides?.eventBookings;
  const rule =
    override && typeof override.enabled === "boolean"
      ? override
      : financialConfig.settings.eventBookingCommission;
  const commissionPaise = calculateCommissionPaise(
    booking.payment.amountPaise,
    rule,
  );
  const capturedAt = new Date();
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      updated = await EventBooking.findOneAndUpdate(
        {
          _id: booking._id,
          customer: req.customer._id,
          status: "awaiting_payment",
          "payment.status": "order_created",
          "payment.razorpayOrderId": razorpayOrderId,
        },
        {
          $set: {
            status: "confirmed",
            "payment.status": "paid",
            "payment.razorpayPaymentId": razorpayPaymentId,
            "payment.signatureVerified": true,
            "payment.paidAt": capturedAt,
            "financialSnapshot.grossAmountPaise": booking.payment.amountPaise,
            "financialSnapshot.commissionType": rule.type,
            "financialSnapshot.commissionRateBps":
              rule.type === "percentage" ? rule.rateBps : 0,
            "financialSnapshot.commissionFixedPaise":
              rule.type === "fixed" ? rule.fixedPaise : 0,
            "financialSnapshot.commissionPaise": commissionPaise,
            "financialSnapshot.vendorPayablePaise": Math.max(
              booking.payment.amountPaise - commissionPaise,
              0,
            ),
            "financialSnapshot.paymentStatus": "paid",
            "financialSnapshot.settlementStatus": "pending",
            "financialSnapshot.configurationVersion": financialConfig.version,
            "financialSnapshot.capturedAt": capturedAt,
          },
        },
        { returnDocument: "after", runValidators: true, session },
      );
      if (!updated) {
        throw new ApiError(409, "Event payment was already processed");
      }
      await ensureEventSettlement(updated, { session });
    });
  } finally {
    await session.endSession();
  }
  res.json({
    success: true,
    message: "Event advance payment verified",
    data: { booking: updated },
  });
});

export const getVendorEventBookings = asyncHandler(async (req, res) => {
  const bookings = await EventBooking.find({ vendor: req.vendor._id })
    .populate("customer", "firstName lastName email phone")
    .sort({ dateKey: 1, startTime: 1, createdAt: -1 })
    .limit(200)
    .lean();
  const now = Date.now();
  res.json({
    success: true,
    data: {
      bookings: bookings.map((booking) => ({
        ...booking,
        status:
          ["pending", "quoted"].includes(booking.status) &&
          booking.capacityHoldExpiresAt &&
          booking.capacityHoldExpiresAt.getTime() <= now
            ? "expired"
            : booking.status,
      })),
    },
  });
});

export const getAdminEventBookings = asyncHandler(async (req, res) => {
  const status = req.query.status;
  const filter = {};
  if (status) {
    if (!["pending", "quoted", "awaiting_payment", "confirmed", "rejected", "cancelled", "completed", "expired"].includes(status)) {
      throw new ApiError(400, "Invalid event booking status");
    }
    filter.status = status;
  }
  const bookings = await EventBooking.find(filter)
    .populate("vendor", "businessName businessType")
    .populate("customer", "firstName lastName email phone")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  res.json({ success: true, data: { bookings } });
});

export const updateAdminEventBooking = asyncHandler(async (req, res) => {
  const booking = await EventBooking.findById(req.params.bookingId);
  if (!booking) throw new ApiError(404, "Event booking not found");
  const { action, note = "" } = req.body;
  if (
    ["reject", "cancel"].includes(action) &&
    ["pending", "quoted"].includes(booking.status)
  ) {
    booking.status = action === "reject" ? "rejected" : "cancelled";
    booking.capacityHoldExpiresAt = null;
  } else if (action === "complete" && booking.status === "confirmed") {
    booking.status = "completed";
  } else {
    throw new ApiError(
      409,
      "Admin can reject or cancel unconfirmed requests, or complete confirmed events",
    );
  }
  booking.decisionNote = String(note).trim().slice(0, 1000);
  booking.decidedAt = new Date();
  await booking.save();
  res.json({ success: true, data: { booking } });
});

export const updateAdminEventBookingFeature = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, "Vendor not found");
  const { enabled, startsAt, expiresAt } = req.body;
  if (typeof enabled !== "boolean") {
    throw new ApiError(400, "enabled must be a boolean");
  }
  const start = startsAt ? new Date(startsAt) : null;
  const expiry = expiresAt ? new Date(expiresAt) : null;
  if (
    !start ||
    !expiry ||
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(expiry.getTime()) ||
    expiry <= start
  ) {
    throw new ApiError(400, "Valid event feature start and expiry dates are required");
  }
  if (
    enabled &&
    (vendor.approvalStatus !== "approved" ||
      !vendor.isActive ||
      vendor.isBlocked ||
      !ELIGIBLE_BUSINESS_TYPES.has(vendor.businessType) ||
      !vendor.eventBooking.packages?.some((item) => item.isActive) ||
      !vendor.eventBooking.availableDays?.length ||
      !vendor.eventBooking.availableStartTimes?.length)
  ) {
    throw new ApiError(409, "Vendor must configure event packages and availability first");
  }
  const before = {
    enabled: Boolean(vendor.eventBooking.enabled),
    startsAt: vendor.eventBooking.startsAt,
    expiresAt: vendor.eventBooking.expiresAt,
  };
  vendor.eventBooking.enabled = enabled;
  vendor.eventBooking.startsAt = start;
  vendor.eventBooking.expiresAt = expiry;
  await vendor.save();
  await createAuditLog({
    actor: {
      id: req.admin._id,
      type: "admin",
      name: `${req.admin.firstName || ""} ${req.admin.lastName || ""}`.trim(),
      email: req.admin.email,
    },
    action: enabled ? "activate" : "deactivate",
    module: "event_booking",
    target: { id: vendor._id, type: "vendor", name: vendor.businessName },
    description: `${enabled ? "Enabled" : "Disabled"} Event Booking`,
    before,
    after: { enabled, startsAt: start, expiresAt: expiry },
    req,
  });
  res.json({ success: true, data: { eventBooking: vendor.eventBooking } });
});
