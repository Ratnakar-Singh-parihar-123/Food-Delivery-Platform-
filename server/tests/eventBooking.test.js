import assert from "node:assert/strict";
import {
  hasEventCapacity,
  isEventWithinSameDay,
  validateEventBookingConfiguration,
} from "../controllers/eventBookingController.js";

const validConfiguration = {
  guestCapacity: 120,
  supportedEventTypes: ["birthday_party", "family_function"],
  availableDays: ["friday", "saturday"],
  availableStartTimes: ["18:00", "18:30"],
  blockedDates: ["2026-12-25"],
  facilities: ["decorations"],
  packages: [
    {
      name: "Celebration",
      description: "Private event package",
      basePricePaise: 100000,
      pricePerGuestPaise: 25000,
      minimumGuests: 10,
      maximumGuests: 100,
      durationMinutes: [60, 120],
      facilities: ["decorations"],
      isActive: true,
    },
  ],
};

const normalized = validateEventBookingConfiguration(validConfiguration);
assert.equal(normalized.packages[0].basePricePaise, 100000);
assert.deepEqual(normalized.packages[0].durationMinutes, [60, 120]);
assert.throws(
  () =>
    validateEventBookingConfiguration({
      ...validConfiguration,
      availableStartTimes: ["18:10"],
    }),
  /15-minute increments/,
);
assert.throws(
  () =>
    validateEventBookingConfiguration({
      ...validConfiguration,
      packages: [
        {
          ...validConfiguration.packages[0],
          maximumGuests: 121,
        },
      ],
    }),
  /valid pricing, capacity and duration/,
);

const activeBookings = [
  { startTime: "18:00", durationMinutes: 60, guestCount: 70 },
  { startTime: "18:30", durationMinutes: 30, guestCount: 20 },
];
assert.equal(
  hasEventCapacity({
    candidateStart: 18 * 60 + 30,
    durationMinutes: 30,
    guestCount: 11,
    capacity: 100,
    activeBookings,
  }),
  false,
  "overlapping bookings must share the same capacity pool",
);
assert.equal(
  hasEventCapacity({
    candidateStart: 19 * 60,
    durationMinutes: 30,
    guestCount: 100,
    capacity: 100,
    activeBookings,
  }),
  true,
  "bookings that start at the prior booking's end do not overlap",
);
assert.equal(
  hasEventCapacity({
    candidateStart: 17 * 60,
    durationMinutes: 30,
    guestCount: 100,
    capacity: 100,
    activeBookings,
  }),
  true,
  "non-overlapping bookings retain full venue capacity",
);
assert.equal(isEventWithinSameDay("23:30", 30), true);
assert.equal(isEventWithinSameDay("23:30", 60), false);

console.log("event booking configuration and overlap capacity checks ok");
