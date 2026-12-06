import assert from "node:assert/strict";
import {
  getRoomQuote,
  validateRoomInput,
  validateStay,
} from "../controllers/roomReservationController.js";

const tomorrow = new Date();
tomorrow.setUTCDate(tomorrow.getUTCDate() + 2);
const dayAfter = new Date(tomorrow);
dayAfter.setUTCDate(dayAfter.getUTCDate() + 2);
const checkInDate = tomorrow.toISOString().slice(0, 10);
const checkOutDate = dayAfter.toISOString().slice(0, 10);

const stay = validateStay(checkInDate, checkOutDate);
assert.equal(stay.nights, 2);
assert.equal(stay.dateKeys.length, 2);
assert.throws(
  () => validateStay(checkOutDate, checkInDate),
  /Check-out must follow/,
);

const quote = getRoomQuote(
  [
    {
      _id: "room-one",
      roomNumber: "101",
      roomType: "Deluxe",
      capacity: 2,
      checkInTime: "14:00",
      checkOutTime: "11:00",
      pricePerNightPaise: 120000,
      seasonalPricing: [
        {
          startDate: checkInDate,
          endDate: checkInDate,
          pricePerNightPaise: 150000,
        },
      ],
    },
  ],
  stay.dateKeys,
);
assert.equal(quote.grossAmountPaise, 270000);
assert.deepEqual(quote.snapshots[0].nightlyRatesPaise, [150000, 120000]);

assert.throws(
  () =>
    validateRoomInput({
      roomNumber: "101",
      roomType: "Deluxe",
      capacity: 2,
      pricePerNightPaise: 100000,
      advanceBps: 10001,
    }),
  /valid room details/,
);
assert.throws(
  () =>
    validateRoomInput({
      roomNumber: "101",
      roomType: "Deluxe",
      capacity: 2,
      pricePerNightPaise: 100000,
      seasonalPricing: [
        {
          startDate: checkInDate,
          endDate: checkOutDate,
          pricePerNightPaise: 120000,
        },
        {
          startDate: checkInDate,
          endDate: checkOutDate,
          pricePerNightPaise: 140000,
        },
      ],
    }),
  /cannot overlap/,
);

console.log("room reservation date, price and inventory validation checks ok");
