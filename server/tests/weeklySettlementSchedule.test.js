import assert from "node:assert/strict";
import { getWeeklySettlementWindow } from "../services/weeklySettlementSchedule.js";

const settings = {
  weeklySettlementDay: 1,
  settlementCutoffHour: 18,
  settlementCutoffMinute: 30,
  settlementTimezone: "Asia/Kolkata",
};

const beforeCutoff = getWeeklySettlementWindow(
  new Date("2026-03-16T12:59:59.000Z"),
  settings,
);
assert.equal(beforeCutoff.periodEnd.toISOString(), "2026-03-09T13:00:00.000Z");
assert.equal(beforeCutoff.nextSettlementAt.toISOString(), "2026-03-16T13:00:00.000Z");

const atCutoff = getWeeklySettlementWindow(
  new Date("2026-03-16T13:00:00.000Z"),
  settings,
);
assert.equal(atCutoff.periodEnd.toISOString(), "2026-03-16T13:00:00.000Z");

const daylightSavingGap = getWeeklySettlementWindow(
  new Date("2026-03-08T08:00:00.000Z"),
  {
    weeklySettlementDay: 0,
    settlementCutoffHour: 2,
    settlementCutoffMinute: 30,
    settlementTimezone: "America/New_York",
  },
);
assert.equal(daylightSavingGap.periodEnd.toISOString(), "2026-03-08T07:00:00.000Z");

assert.throws(
  () =>
    getWeeklySettlementWindow(new Date(), {
      ...settings,
      weeklySettlementDay: 7,
    }),
  /schedule is invalid/,
);
console.log("Weekly settlement schedule tests passed");
