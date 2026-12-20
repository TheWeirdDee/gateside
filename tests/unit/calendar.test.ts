import { expect, test } from 'vitest';
import { calendarFile, calendarName, escapeText, fold, reminders } from '../../src/pack/calendar';
import { at, longDay } from '../../src/lib/time';
import { sampleFacts } from '../../src/data/sample';

const CREATED = Date.UTC(2026, 8, 21, 15, 50);
const unfold = (s: string) => s.replace(/\r\n[ \t]/g, '');

test.each([
  ['2026-09-21', 'non_cash', ['Mon 5 Oct 2026', 'Tue 6 Oct 2026']],
  ['2026-12-20', 'non_cash', ['Sun 3 Jan 2027', 'Mon 4 Jan 2027']],
  ['2027-02-18', 'non_cash', ['Thu 4 Mar 2027', 'Fri 5 Mar 2027']],
  ['2028-02-17', 'non_cash', ['Thu 2 Mar 2028', 'Fri 3 Mar 2028']],
  ['2026-12-21', 'cash', ['Tue 22 Dec 2026']],
] as const)('a letter dated %s, paid %s', (date, paid, days) => {
  const letter = at(date, '16:50');
  expect(reminders(sampleFacts, letter, paid).map((e) => longDay(e.day))).toEqual(days);
  const file = calendarFile(sampleFacts, letter, paid, CREATED);
  expect(file.match(/^BEGIN:VEVENT/gm)).toHaveLength(days.length);
});

test('every line is 75 bytes or shorter and ends CRLF', () => {
  const f = { ...sampleFacts, airline: 'Ọ̀yọ́ Air, Ìbàdàn; a long name that will need to be folded' };
  const file = calendarFile(f, at('2026-09-21', '16:50'), 'non_cash', CREATED);
  expect(file.endsWith('\r\n')).toBe(true);
  expect(file.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  for (const line of file.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(unfold(file)).toContain('Ìbàdàn\\; a long name');
});

test('commas, semicolons and line breaks are escaped', () => {
  expect(escapeText('One, two; three\nfour\\')).toBe('One\\, two\\; three\\nfour\\\\');
  expect(unfold(fold(`DESCRIPTION:${'a, b '.repeat(40)}`))).toBe(`DESCRIPTION:${'a, b '.repeat(40)}`);
});

test('the file carries its header, day bounds and an alarm nine hours in', () => {
  const file = calendarFile(sampleFacts, at('2026-09-21', '16:50'), 'non_cash', CREATED);
  expect(file.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  expect(file).toContain('DTSTART;VALUE=DATE:20261005\r\nDTEND;VALUE=DATE:20261006');
  expect(file).toContain('TRIGGER:PT9H');
  expect(calendarName(sampleFacts)).toBe('gateside-refund-air-peace-20260921.ics');
});

test('the file never carries the fare', () => {
  const f = { ...sampleFacts, fare: 85000 };
  expect(calendarFile(f, at('2026-09-21', '16:50'), 'non_cash', CREATED)).not.toMatch(/85,?000/);
});
