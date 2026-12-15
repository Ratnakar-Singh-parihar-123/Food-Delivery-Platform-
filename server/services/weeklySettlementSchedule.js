const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const getZonedParts = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    weekday: WEEKDAYS.indexOf(values.weekday),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
};

const localDateToUtc = (dateParts, hour, minute, timeZone) => {
  const requested = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    hour,
    minute,
  );

  for (let shiftMinutes = 0; shiftMinutes <= 180; shiftMinutes += 1) {
    const target = requested + shiftMinutes * 60_000;
    let guess = target;
    for (let iteration = 0; iteration < 4; iteration += 1) {
      const actual = getZonedParts(new Date(guess), timeZone);
      const represented = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        actual.second,
      );
      guess += target - represented;
    }
    const result = getZonedParts(new Date(guess), timeZone);
    if (
      result.year === new Date(target).getUTCFullYear() &&
      result.month === new Date(target).getUTCMonth() + 1 &&
      result.day === new Date(target).getUTCDate() &&
      result.hour === new Date(target).getUTCHours() &&
      result.minute === new Date(target).getUTCMinutes()
    ) {
      return new Date(guess);
    }
  }
  throw new Error("Could not resolve the weekly settlement cutoff in this timezone");
};

const shiftLocalDate = (parts, days) => {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
};

export const getWeeklySettlementWindow = (now, settings) => {
  const timeZone = settings.settlementTimezone || "UTC";
  const targetWeekday = Number(settings.weeklySettlementDay);
  const cutoffHour = Number(settings.settlementCutoffHour);
  const cutoffMinute = Number(settings.settlementCutoffMinute || 0);
  if (
    !Number.isInteger(targetWeekday) ||
    targetWeekday < 0 ||
    targetWeekday > 6 ||
    !Number.isInteger(cutoffHour) ||
    cutoffHour < 0 ||
    cutoffHour > 23 ||
    !Number.isInteger(cutoffMinute) ||
    cutoffMinute < 0 ||
    cutoffMinute > 59
  ) {
    throw new Error("Weekly settlement schedule is invalid");
  }

  const localNow = getZonedParts(now, timeZone);
  let daysBack = (localNow.weekday - targetWeekday + 7) % 7;
  let endDate = shiftLocalDate(localNow, -daysBack);
  let periodEnd = localDateToUtc(endDate, cutoffHour, cutoffMinute, timeZone);
  if (periodEnd > now) {
    endDate = shiftLocalDate(endDate, -7);
    periodEnd = localDateToUtc(endDate, cutoffHour, cutoffMinute, timeZone);
  }
  const periodStart = localDateToUtc(
    shiftLocalDate(endDate, -7),
    cutoffHour,
    cutoffMinute,
    timeZone,
  );
  return {
    periodStart,
    periodEnd,
    periodKey: periodEnd.toISOString(),
    nextSettlementAt: localDateToUtc(
      shiftLocalDate(endDate, 7),
      cutoffHour,
      cutoffMinute,
      timeZone,
    ),
  };
};
