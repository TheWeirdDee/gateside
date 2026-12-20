import { expect, describe, test } from 'vitest';
import { card, evaluate, type Facts } from '../../src/rules/engine';
import { CLAUSE_PATTERN, findClause } from '../../src/rules/clauses';
import { readings, silences } from '../../src/rules/readings';
import { RESERVED, TEXT } from '../../src/rules/wording';
import {
  airlineLetter,
  checklist,
  emptyDetails,
  ncaaComplaint,
  readyToFile,
  SAMPLE_LINE,
  sampleDetails,
  type Details,
} from '../../src/pack/pack';
import { at } from '../../src/lib/time';
import { checkpoints, sampleClock, sampleFacts } from '../../src/data/sample';

const sampleD: Details = { ...emptyDetails, ...sampleDetails };
const letter = (f: Facts, d: Details, now: number) => airlineLetter(f, evaluate(f, now), d, now);
const complaint = (f: Facts, d: Details, now: number, attached: string[] = []) =>
  ncaaComplaint(f, evaluate(f, now), d, now, attached);

const cancelled: Facts = {
  event: 'cancellation',
  airline: 'Arik Air',
  from: 'Lagos',
  to: 'Abuja',
  scheduled: at('2026-12-22', '09:00'),
  toldAt: at('2026-12-22', '09:40'),
  wait: 'still',
  airportClosed: false,
  payment: 'non_cash',
  fareKobo: 30_600_000,
};
const cancelNow = at('2026-12-22', '11:00');
const short: Facts = {
  event: 'delay',
  airline: 'Ibom Air',
  from: 'Uyo',
  to: 'Lagos',
  scheduled: at('2026-12-21', '10:00'),
  status: 'left',
  leftAt: at('2026-12-21', '10:40'),
  airportClosed: false,
  payment: 'not_sure',
};
const shortNow = at('2026-12-21', '12:00');
const full = { ...sampleFacts, seenAt: checkpoints[2]!.at };

/** Every branch of every sentence, so the checks below see all of them. */
function everyText(): string[] {
  const out: string[] = [];
  const answers = ['yes', 'no', 'not_sure'] as const;
  const wants = ['money', 'next', 'later'] as const;
  const flights: [Facts, number][] = [
    [sampleFacts, sampleClock],
    [{ ...full, fareKobo: 8_500_000, payment: 'cash', arrivesLate: 'yes' }, full.seenAt],
    [{ ...short, status: 'waiting', airportClosed: true }, at('2026-12-21', '23:30')],
    [cancelled, cancelNow],
    [{ ...cancelled, toldAt: 'not_sure', fareKobo: undefined }, at('2026-12-22', '23:30')],
    [{ ...short, booking: 'yes', checkedIn: 'yes' }, shortNow],
  ];
  for (const [f, now] of flights)
    answers.forEach((a, i) => {
      const d: Details = {
        ...sampleD,
        want: wants[i]!,
        gotReason: a,
        gotNotice: a,
        gotRefreshments: a,
        gotCalls: a,
        gotHotel: a,
        gotTransport: a,
        sent: (['unresolved', 'waiting', ''] as const)[i]!,
        sentOn: '2026-09-21',
      };
      out.push(letter(f, d, now), complaint(f, d, now, ['my ticket']));
    });
  return out;
}

describe('letters in full', () => {
  test('the sample as reported', () => expect(letter(sampleFacts, sampleD, sampleClock)).toMatchSnapshot());
  test('the sample stepped to the new time', () => expect(letter(full, sampleD, full.seenAt)).toMatchSnapshot());
  test('a cancellation told at the gate, money back', () =>
    expect(letter(cancelled, sampleD, cancelNow)).toMatchSnapshot());
  test('a 40-minute delay, nothing answered', () =>
    expect(letter(short, { ...emptyDetails, name: 'A' }, shortNow)).toMatchSnapshot());
  test('the NCAA complaint, ready to file', () =>
    expect(
      complaint(full, { ...sampleD, sent: 'unresolved', sentOn: '2026-09-21' }, full.seenAt, ['my ticket']),
    ).toMatchSnapshot());
});

describe('a draft says only what the passenger confirmed', () => {
  test('booking and check-in appear only after a yes', () => {
    for (const v of ['no', 'not_sure', undefined] as const)
      expect(letter({ ...short, booking: v, checkedIn: v }, sampleD, shortNow)).not.toMatch(
        /confirmed booking|checked in/,
      );
    expect(letter({ ...short, booking: 'yes', checkedIn: 'yes' }, sampleD, shortNow)).toContain(
      'I held a confirmed booking on this flight and checked in on time.',
    );
  });
  test('an announced time is never written as a wait', () => {
    const t = letter(sampleFacts, sampleD, sampleClock);
    expect(t).toContain('As at 06:50 WAT, I am still waiting, 5 minutes after the scheduled departure time.');
    expect(t).toContain(
      'I was informed of a new departure time of 16:50 WAT, 10 hours 5 minutes later than scheduled.',
    );
    expect(t).toContain('under Clause 19.9.1.1(a), if the flight has not departed by 09:45 WAT.');
  });
  test('no choice made, nothing asked for', () =>
    expect(letter(full, { ...sampleD, want: '' }, full.seenAt)).not.toMatch(/Reimburse|Re-route me/));
  test('a refund and another flight are never asked for together', () => {
    for (const t of everyText()) expect(/\. Reimburse/.test(t) && /Re-route me/.test(t)).toBe(false);
  });
  test('no refund is asked for after travelling', () => {
    const f: Facts = { ...short, leftAt: at('2026-12-21', '15:00'), travelled: 'yes' };
    expect(letter(f, sampleD, at('2026-12-21', '20:00'))).not.toContain('Reimburse');
  });
  test('the six-hour clause is asked about, never claimed', () => {
    const t = letter({ ...full, fareKobo: 8_500_000 }, sampleD, full.seenAt);
    expect(t).toContain('State whether it accepts that Clause 19.6.1.1(d) applies to this delay');
    expect(t).not.toContain('Pay compensation');
  });
});

describe('the complaint waits for the airline', () => {
  const d = (over: Partial<Details>) => ({ ...sampleD, ...over });
  test.each<[string, Partial<Details>, boolean]>([
    ['nothing said', {}, false],
    ['not sent', { sent: 'not_sent', sentOn: '2026-12-21' }, false],
    ['sent, no day', { sent: 'unresolved' }, false],
    ['sent, waiting', { sent: 'waiting', sentOn: '2026-12-21' }, false],
    ['a day to come', { sent: 'unresolved', sentOn: '2026-12-23' }, false],
    ['resolved', { sent: 'resolved', sentOn: '2026-12-21' }, false],
    ['not resolved', { sent: 'unresolved', sentOn: '2026-12-21' }, true],
  ])('%s', (_, over, ready) => {
    expect(readyToFile(d(over), cancelNow)).toBe(ready);
    expect(complaint(cancelled, d(over), cancelNow).startsWith('DRAFT. NOT READY TO FILE.')).toBe(!ready);
  });
  test('an unsent letter is not described as sent', () => {
    expect(complaint(cancelled, d({}), cancelNow)).not.toContain('I wrote to Arik Air on');
    expect(complaint(cancelled, d({}), cancelNow)).not.toContain('I enclose');
  });
  test('only ticked documents are listed', () =>
    expect(complaint(cancelled, d({}), cancelNow, ['my ticket'])).toContain(
      'As Clause 19.24.1.4 requires, I enclose my ticket.',
    ));
});

test('the sample is marked on every document', () => {
  const r = evaluate(sampleFacts, sampleClock);
  expect(airlineLetter(sampleFacts, r, sampleD, sampleClock, true).startsWith(SAMPLE_LINE)).toBe(true);
  expect(ncaaComplaint(sampleFacts, r, sampleD, sampleClock, [], true).startsWith(SAMPLE_LINE)).toBe(true);
});

test('every clause number in any sentence has a record', () => {
  const all = [
    ...everyText(),
    ...Object.values(TEXT),
    ...checklist.map((c) => c.clause),
    ...readings.map((r) => r.clause),
  ].join('\n');
  const cited = new Set(all.match(CLAUSE_PATTERN));
  expect(cited.size).toBeGreaterThan(20);
  for (const c of cited) expect(findClause(c), c).toBeDefined();
});

test('no sentence uses a reserved word', () => {
  for (const t of [...everyText(), ...Object.values(TEXT), ...silences.flat(), ...readings.map((r) => r.reading)])
    expect(t).not.toMatch(RESERVED);
});

test('each reading quotes words that are in the clause file', () => {
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
  const definition = squash(findClause('Definition: Significant Change to Flight Schedule')!.text);
  for (const r of readings) {
    const found = squash(findClause(r.clause)!.text).includes(squash(r.words)) || definition.includes(squash(r.words));
    expect(found, r.id).toBe(true);
  }
});

test('the hotel sentence separates the room from the ride', () => {
  const f: Facts = { ...cancelled, scheduled: at('2026-12-21', '20:00'), toldAt: at('2026-12-21', '21:00') };
  const now = at('2026-12-21', '23:00');
  expect(card(evaluate(f, now), 'hotel')?.state).toBe('now');
  expect(letter(f, { ...sampleD, gotHotel: 'yes', gotTransport: 'no' }, now)).toContain(
    'I was offered a hotel. I was not offered transport to one.',
  );
});
