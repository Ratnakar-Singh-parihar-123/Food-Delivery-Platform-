import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import process from 'node:process';

import {
  toLocalDateTimeInput,
  toUtcIsoFromLocalDateTime,
} from './bannerSchedule.js';

const originalTimezone = process.env.TZ;

before(() => {
  process.env.TZ = 'Asia/Kolkata';
});

after(() => {
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

test('converts Admin local date-time input to an explicit UTC instant', () => {
  assert.equal(
    toUtcIsoFromLocalDateTime('2026-12-07T12:00'),
    '2026-12-07T06:30:00.000Z',
  );
});

test('round-trips an existing stored instant without changing its value', () => {
  const storedDate = '2026-12-07T06:30:00.000Z';
  const localInput = toLocalDateTimeInput(storedDate);

  assert.equal(localInput, '2026-12-07T12:00');
  assert.equal(toUtcIsoFromLocalDateTime(localInput), storedDate);
});

test('preserves empty schedule fields and rejects invalid input', () => {
  assert.equal(toUtcIsoFromLocalDateTime(''), '');
  assert.equal(toLocalDateTimeInput(null), '');
  assert.equal(toUtcIsoFromLocalDateTime('not-a-date'), null);
});
