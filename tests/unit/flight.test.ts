import { expect, test } from 'vitest';
import { flightId, inWindow, parseFlightId } from '../../src/flight/id';
import { questionsAt, tally, type Answers } from '../../src/flight/answers';
import { at } from '../../src/lib/time';
import { sampleFacts, SAMPLE_ID } from '../../src/data/sample';

test('the id from facts, and back', () => {
  expect(SAMPLE_ID).toBe('air-peace_lagos_enugu_20260921_0645');
  expect(parseFlightId(SAMPLE_ID)).toEqual({
    airline: 'Air Peace',
    from: 'Lagos',
    to: 'Enugu',
    scheduled: sampleFacts.scheduled,
  });
  const ph = { airline: 'ValueJet', from: 'Port Harcourt', to: 'Abuja', scheduled: at('2026-12-20', '21:00') };
  expect(parseFlightId(flightId(ph))).toEqual(ph);
});

test('a name typed under Other never reaches an id', () => {
  expect(flightId({ ...sampleFacts, airline: 'NG Eagle' })).toBeNull();
  expect(flightId({ ...sampleFacts, to: 'Somewhere' })).toBeNull();
  expect(parseFlightId('ng-eagle_lagos_enugu_20260921_0645')).toBeNull();
});

test.each([
  '',
  'air-peace_lagos_enugu_20260921',
  'air-peace_lagos_lagos_20260921_0645',
  'air-peace_lagos_enugu_20260231_0645',
  'air-peace_lagos_enugu_20260921_2460',
  'Air Peace_lagos_enugu_20260921_0645',
  '<b>_lagos_enugu_20260921_0645',
])('a bad id: %s', (id) => expect(parseFlightId(id)).toBeNull());

test('the date window', () => {
  const now = at('2026-12-20', '12:00');
  const ok = (d: string, t = '00:00') => inWindow(at(d, t), now);
  expect([ok('2026-12-05', '23:59'), ok('2026-12-06'), ok('2026-12-22', '23:59'), ok('2026-12-23')]).toEqual([
    false,
    true,
    true,
    false,
  ]);
});

test.each([
  [29, 0],
  [30, 1],
  [59, 1],
  [60, 2],
  [119, 2],
  [120, 3],
  [180, 3],
  [181, 4],
])('at %i minutes, %i questions appear', (late, count) => {
  expect(questionsAt(late, false)).toHaveLength(count);
  expect(questionsAt(late, true).at(-1)?.key).toBe('hotel');
});

test('tallies from a list of answer sets', () => {
  const sets: Answers[] = [
    { reason30: 'yes', refreshments: 'no', status: 'new_time', statusTime: '16:50', toldVia: 'counter' },
    { reason30: 'no', refreshments: 'no', status: 'new_time', statusTime: '16:50' },
    { reason30: 'not_sure', status: 'waiting', toldVia: 'nobody' },
  ];
  const p = tally(SAMPLE_ID, sets, null);
  expect(p.count).toBe(3);
  expect(p.tallies.reason30).toEqual({ yes: 1, no: 1, not_sure: 1 });
  expect(p.tallies.refreshments).toEqual({ yes: 0, no: 2, not_sure: 0 });
  expect(p.times).toEqual([{ time: '16:50', kind: 'new_time', count: 2 }]);
  expect(p.toldVia).toMatchObject({ counter: 1, nobody: 1 });
});

test('a tie between new times goes to the later one', () => {
  const t = (statusTime: string): Answers => ({ status: 'new_time', statusTime });
  const p = tally(SAMPLE_ID, [t('15:00'), t('16:50'), t('15:00'), t('16:50'), t('18:00')], null);
  expect(p.times.map((x) => x.time)).toEqual(['16:50', '15:00', '18:00']);
});

test('tied times sort chronologically across midnight, after report count', () => {
  const t = (statusTime: string): Answers => ({ status: 'new_time', statusTime });
  const p = tally(SAMPLE_ID, [t('23:00'), t('+1 01:00'), t('+1 09:00'), t('22:00'), t('22:00')], null);
  expect(p.times.map((x) => x.time)).toEqual(['22:00', '+1 09:00', '+1 01:00', '23:00']);
});
