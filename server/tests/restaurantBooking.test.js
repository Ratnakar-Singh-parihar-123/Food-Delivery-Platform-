import assert from "node:assert/strict";
import {
  getDateWindowState,
  isTableBookingEnabled,
  isValidDateKey,
  validateVendorSchedule,
} from "../controllers/restaurantBookingController.js";
import { adminHasPermission } from "../middleware/adminAuth.js";
import RestaurantBooking from "../models/RestaurantBooking.js";
import Vendor from "../models/vendor.js";

const testFeatureIsDisabledUnlessAdminActivationIsCurrent = () => {
  const now = new Date("2026-12-01T04:00:00.000Z");
  const schedule = {
    enabled: true,
    startsAt: new Date("2026-12-01T00:00:00.000Z"),
    expiresAt: new Date("2026-12-02T00:00:00.000Z"),
    days: ["monday"],
    slots: [{ label: "Dinner" }],
  };
  assert.equal(isTableBookingEnabled({ tableBooking: schedule }, now), true);
  assert.equal(
    isTableBookingEnabled(
      { tableBooking: { ...schedule, startsAt: new Date("2026-12-02T00:00:00.000Z") } },
      now,
    ),
    false,
  );
  assert.equal(
    isTableBookingEnabled(
      { tableBooking: { ...schedule, expiresAt: new Date("2026-12-01T04:00:00.000Z") } },
      now,
    ),
    false,
  );
  assert.equal(isTableBookingEnabled({ tableBooking: { ...schedule, enabled: false } }, now), false);
};

const testDateValidationUsesIndiaLocalCalendarDays = () => {
  assert.equal(isValidDateKey("2026-02-28"), true);
  assert.equal(isValidDateKey("2026-02-30"), false);
  assert.equal(isValidDateKey("2026-2-03"), false);

  const now = new Date("2026-12-01T20:00:00.000Z");
  const dateState = getDateWindowState("2026-12-02", 30, now);
  assert.equal(dateState.valid, true);
  assert.equal(dateState.day, "wednesday");
  assert.equal(dateState.isToday, true);
  assert.equal(dateState.localParts.hour, "01");
  assert.equal(dateState.localParts.minute, "30");
  assert.equal(getDateWindowState("2026-12-01", 30, now).valid, false);
};

const testVendorScheduleValidation = () => {
  const schedule = validateVendorSchedule({
    days: ["friday", "saturday"],
    maxGuests: 8,
    maxDaysInAdvance: 21,
    blockedDates: ["2026-12-25"],
    slots: [
      {
        label: "Dinner",
        startTime: "18:00",
        endTime: "20:00",
        capacity: 12,
        tableTypes: ["Indoor", "Patio", "Indoor"],
      },
    ],
  });
  assert.deepEqual(schedule.days, ["friday", "saturday"]);
  assert.deepEqual(schedule.slots[0].tableTypes, ["Indoor", "Patio"]);
  assert.deepEqual(schedule.blockedDates, ["2026-12-25"]);

  assert.throws(
    () =>
      validateVendorSchedule({
        days: ["monday"],
        maxGuests: 5,
        maxDaysInAdvance: 30,
        blockedDates: [],
        slots: [
          {
            label: "Dinner",
            startTime: "20:00",
            endTime: "18:00",
            capacity: 10,
          },
        ],
      }),
    /valid times and capacity/,
  );
  assert.throws(
    () =>
      validateVendorSchedule({
        days: ["monday"],
        maxGuests: 5,
        maxDaysInAdvance: 30,
        blockedDates: ["2026-02-30"],
        slots: [
          {
            label: "Dinner",
            startTime: "18:00",
            endTime: "20:00",
            capacity: 10,
          },
        ],
      }),
    /valid YYYY-MM-DD dates/,
  );
};

const testConfiguredTablesValidateCapacityAndUniqueness = () => {
  const schedule = validateVendorSchedule({
    days: ["friday"],
    maxGuests: 12,
    maxDaysInAdvance: 30,
    blockedDates: [],
    slots: [{ label: "Dinner", startTime: "18:00", endTime: "20:00", capacity: 10 }],
    tables: [
      {
        identifier: "T1",
        type: "Patio",
        capacity: 4,
        bookingDurationMinutes: 90,
        minimumGuests: 2,
        minimumSpendPaise: 10000,
      },
    ],
  });
  assert.equal(schedule.tables[0].capacity, 4);
  assert.equal(schedule.tables[0].minimumSpendPaise, 10000);
  assert.throws(
    () =>
      validateVendorSchedule({
        days: ["friday"],
        maxGuests: 12,
        maxDaysInAdvance: 30,
        blockedDates: [],
        slots: [{ label: "Dinner", startTime: "18:00", endTime: "20:00", capacity: 10 }],
        tables: [
          { identifier: "T1", type: "Patio", capacity: 4 },
          { identifier: "t1", type: "Indoor", capacity: 2 },
        ],
      }),
    /identifiers must be unique/,
  );
};

const testFeaturePermissionsAndReservationIndexes = () => {
  assert.equal(adminHasPermission({ role: "super_admin" }, "features:manage"), true);
  assert.equal(adminHasPermission({ role: "operations_admin" }, "features:manage"), false);
  assert.equal(
    adminHasPermission(
      { role: "operations_admin", permissions: ["features:manage"] },
      "features:manage",
    ),
    true,
  );
  assert.equal(new Vendor().tableBooking.enabled, false);

  const activeDuplicateIndex = RestaurantBooking.schema.indexes().find(
    ([fields, options]) =>
      options.unique &&
      fields.vendor === 1 &&
      fields.customer === 1 &&
      options.partialFilterExpression?.status?.$in?.includes("confirmed"),
  );
  assert.ok(activeDuplicateIndex, "active reservations must be unique per customer and slot");
};

testFeatureIsDisabledUnlessAdminActivationIsCurrent();
testDateValidationUsesIndiaLocalCalendarDays();
testVendorScheduleValidation();
testConfiguredTablesValidateCapacityAndUniqueness();
testFeaturePermissionsAndReservationIndexes();
console.log("Restaurant booking validation tests passed");
