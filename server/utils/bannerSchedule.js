const LOCAL_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/;
const UTC_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const parseBannerDateTime = value => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;

  const input = value.trim();
  if (!input) return null;

  const isLocalDateTime = LOCAL_DATE_TIME_PATTERN.test(input);
  if (
    !isLocalDateTime &&
    !UTC_DATE_TIME_PATTERN.test(input) &&
    !DATE_ONLY_PATTERN.test(input)
  ) {
    return undefined;
  }

  const date = new Date(isLocalDateTime ? `${input}Z` : input);
  if (Number.isNaN(date.getTime())) return undefined;

  const [year, month, day] = input.slice(0, 10).split('-').map(Number);
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth[month - 1]
  ) {
    return undefined;
  }

  const timeMatch = input.match(/T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (timeMatch) {
    const [, hours, minutes, seconds = '0'] = timeMatch;
    if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) {
      return undefined;
    }
  }

  const offsetMatch = input.match(/[+-](\d{2}):(\d{2})$/);
  if (
    offsetMatch &&
    (Number(offsetMatch[1]) > 23 || Number(offsetMatch[2]) > 59)
  ) {
    return undefined;
  }

  return date;
};

export const buildActiveBannerQuery = (target, now) => ({
  target,
  isActive: true,
  $and: [
    {
      $or: [{ startAt: null }, { startAt: { $lte: now } }],
    },
    {
      $or: [{ endAt: null }, { endAt: { $gte: now } }],
    },
  ],
});
