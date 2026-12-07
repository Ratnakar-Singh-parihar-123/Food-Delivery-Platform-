import assert from 'node:assert/strict';
import {
  buildActiveBannerQuery,
  parseBannerDateTime,
} from '../utils/bannerSchedule.js';

const matchesQuery = (record, query) =>
  Object.entries(query).every(([key, expected]) => {
    if (key === '$and') {
      return expected.every(condition => matchesQuery(record, condition));
    }
    if (key === '$or') {
      return expected.some(condition => matchesQuery(record, condition));
    }

    const actual = record[key];
    if (expected === null) return actual === null || actual === undefined;
    if (expected && typeof expected === 'object' && '$lte' in expected) {
      return actual != null && new Date(actual) <= expected.$lte;
    }
    if (expected && typeof expected === 'object' && '$gte' in expected) {
      return actual != null && new Date(actual) >= expected.$gte;
    }
    return actual === expected;
  });

const now = new Date('2026-12-07T12:00:00.000Z');
const eligibleQuery = buildActiveBannerQuery('customer', now);
const campaign = overrides => ({
  target: 'customer',
  isActive: true,
  startAt: null,
  endAt: null,
  ...overrides,
});

assert.equal(matchesQuery(campaign({}), eligibleQuery), true, 'immediate campaign is eligible');
assert.equal(
  matchesQuery(
    campaign({
      startAt: new Date('2026-12-07T12:00:00.000Z'),
      endAt: new Date('2026-12-07T12:00:00.000Z'),
    }),
    eligibleQuery,
  ),
  true,
  'campaign is eligible at inclusive schedule boundaries',
);
assert.equal(
  matchesQuery(
    campaign({ startAt: new Date('2026-12-07T12:00:01.000Z') }),
    eligibleQuery,
  ),
  false,
  'future campaign is not eligible',
);
assert.equal(
  matchesQuery(
    campaign({ endAt: new Date('2026-12-07T11:59:59.999Z') }),
    eligibleQuery,
  ),
  false,
  'expired campaign is not eligible',
);
assert.equal(
  matchesQuery(campaign({ isActive: false }), eligibleQuery),
  false,
  'inactive campaign is not eligible',
);
assert.equal(
  matchesQuery(campaign({ target: 'rider' }), eligibleQuery),
  false,
  'campaign for another app is not eligible',
);

assert.equal(
  parseBannerDateTime('2026-12-07T12:00')?.toISOString(),
  '2026-12-07T12:00:00.000Z',
  'legacy timezone-less datetime values have deterministic UTC meaning',
);
assert.equal(
  parseBannerDateTime('2026-12-07T12:00:00+05:30')?.toISOString(),
  '2026-12-07T06:30:00.000Z',
  'offset-aware values retain their instant',
);
assert.equal(parseBannerDateTime(''), null);
assert.equal(parseBannerDateTime('not-a-date'), undefined);
assert.equal(parseBannerDateTime('2026-02-31T12:00'), undefined);

console.log('Banner scheduling tests passed.');
