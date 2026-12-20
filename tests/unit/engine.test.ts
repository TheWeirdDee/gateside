import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  card,
  evaluate,
  notLateMessage,
  refuse,
  type Facts,
  type Result,
  type RuleId,
  type State,
} from '../../src/rules/engine';
import { clauses, findClause, sources } from '../../src/rules/clauses';
import { matches, runRow, waited, type PressRow } from '../../src/data/press';
import { fromQuery, toQuery } from '../../src/lib/link';
import { at } from '../../src/lib/time';
import { asReported, checkpoints, sampleClock, sampleFacts } from '../../src/data/sample';
import { naira, parseFare, shareOf, TEXT } from '../../src/rules/wording';

const D = '2026-12-21';
const NEXT = '2026-12-22';
const base: Facts = {
  event: 'delay',
  airline: 'Ibom Air',
  from: 'Lagos',
  to: 'Abuja',
  scheduled: at(D, '10:00'),
  status: 'waiting',
  airportClosed: false,
  payment: 'not_sure',
};
const flight = (over: Partial<Facts>): Facts => ({ ...base, ...over });
const ids = (r: Result, ...states: State[]) => r.cards.filter((c) => states.includes(c.state)).map((c) => c.id);
const when = (r: Result, id: RuleId) => card(r, id)?.when;
const lines = (r: Result, id: RuleId) => card(r, id)?.lines ?? [];
const delayNow = (time: string, over: Partial<Facts> = {}) => evaluate(flight(over), at(D, time));
const left = (from: string, to: string, over: Partial<Facts> = {}) =>
  evaluate(flight({ scheduled: at(D, from), status: 'left', leftAt: at(D, to), ...over }), at(D, '23:59'));
const money = (r: Result) => r.money.flatMap((m) => [m.text, ...m.notes]);

describe('a wait, minute by minute', () => {
  test.each<[string, RuleId[]]>([
    ['10:00', []],
    ['10:01', ['reason']],
    ['10:30', ['reason']],
    ['10:59', ['reason']],
    ['11:00', ['reason', 'notice']],
    ['11:59', ['reason', 'notice']],
    ['12:00', ['reason', 'notice', 'refreshments']],
    ['13:00', ['reason', 'notice', 'refreshments']],
    ['13:01', ['reason', 'notice', 'refreshments', 'refund_or_reroute']],
    ['16:00', ['reason', 'notice', 'refreshments', 'refund_or_reroute']],
  ])('at %s', (time, due) => {
    const r = delayNow(time);
    expect(ids(r, 'now')).toEqual(due);
    expect(ids(r, 'ahead', 'past', 'check')).toEqual([]);
  });
  test('a reason is not called overdue before its 30 minutes are up', () => {
    expect(when(delayNow('10:29'), 'reason')).toBe('Due by 10:30');
    expect(when(delayNow('10:30'), 'reason')).toBe('Due by 10:30');
    expect(when(delayNow('10:31'), 'reason')).toBe('Was due by 10:30');
  });
  test('clocks and what comes next', () => {
    expect(delayNow('10:00')).toMatchObject({
      clock: 'Not late yet',
      comingUp: 'Reason for the delay by 10:30. 19.6.1.1.',
    });
    expect(delayNow('13:00').comingUp).toBe('Refund or re-routing after 13:00. 19.6.1.1(b).');
    expect(delayNow('13:01').clock).toBe('3 h 1 min late');
    expect(notLateMessage(base, at(D, '08:40'))).toBe(
      'Your flight is not late yet. Scheduled departure is in 1 h 20 min.',
    );
  });
  test('the clock stops when the flight leaves', () => {
    const f = flight({ status: 'left', leftAt: at(D, '12:30') });
    for (const now of ['18:00', '23:30']) {
      const r = evaluate(f, at(D, now));
      expect(r.clock).toBe('2 h 30 min late');
      expect(ids(r, 'past')).toEqual(['reason', 'notice', 'refreshments']);
      expect(ids(r, 'now')).toEqual([]);
      expect(r.comingUp).toBeNull();
    }
  });
  test('a wait nobody updated does not run for days', () => {
    const r = evaluate(base, at('2026-12-25', '10:00'));
    expect(r).toMatchObject({ late: 0, clock: 'Outcome not known', outcomeUnknown: true });
    expect(r.cards).toEqual([]);
  });
});

describe('an announced time is not a wait', () => {
  const f = flight({ status: 'new_time', newTime: at(D, '16:00'), toldAt: at(D, '10:05') });
  test('duties up to the new time are ahead, not in force', () => {
    const r = evaluate(f, at(D, '10:05'));
    expect(r).toMatchObject({ late: 5, announced: 360, clock: '6 h later' });
    expect(ids(r, 'now')).toEqual(['reason']);
    expect(ids(r, 'ahead')).toEqual(['notice', 'refreshments', 'refund_or_reroute']);
    expect(r.marks.filter((m) => m.passed)).toEqual([]);
  });
  test('they move into force as the wait goes on', () =>
    expect(ids(evaluate(f, at(D, '12:00')), 'now')).toEqual(['reason', 'notice', 'refreshments']));
  test('once the new time passes, nothing claims the passenger waited for it', () => {
    const r = evaluate(f, at(D, '16:01'));
    expect(r).toMatchObject({ late: 5, outcomeUnknown: true });
    expect(r.status).toContain('That time has passed. Add when it left.');
    expect(ids(r, 'now')).toEqual([]);
  });
  test('a later sighting settles it', () =>
    expect(evaluate({ ...f, seenAt: at(D, '15:00') }, at(NEXT, '10:00')).late).toBe(300));
});

describe('the six-hour clause', () => {
  const to = (newTime: string, over: Partial<Facts> = {}) =>
    delayNow('10:05', { status: 'new_time', newTime: at(D, newTime), ...over });
  test.each([
    ['16:00', false],
    ['16:01', true],
  ])('moved to %s', (time, shown) => expect(ids(to(time), 'differs')).toEqual(shown ? ['long_delay'] : []));
  test('it is never an amount due', () => {
    const r = to('16:01', { fareKobo: 8_500_000 });
    expect(r.money.map((m) => m.kind)).toEqual(['refund']);
    expect(lines(r, 'long_delay')).toContain('For scale only: 25 per cent of ₦85,000 is ₦21,250.');
    expect(lines(r, 'long_delay')).toContain(TEXT.longDelayWhy);
  });
  test('two announcements give two readings', () =>
    expect(lines(to('17:00', { previousTime: at(D, '13:00') }), 'long_delay')).toContain(
      'The new time is 4 h after the time last announced and 7 h after the original one.',
    ));
  test('a long wait with no new time says what is missing', () => {
    expect(lines(delayNow('16:01'), 'long_delay')).toContain(TEXT.longDelayMissing);
    expect(ids(delayNow('16:00'), 'differs')).toEqual([]);
  });
  test('a shorter delay points to the difference and denies nothing', () =>
    expect(delayNow('12:00').notGiven).toEqual([TEXT.longDelayGeneral]));
  test('both clauses come from the April text', () => {
    for (const c of ['19.6.1.1(d)', '19.6.1.2']) expect(findClause(c)?.source).toBe('april');
    expect(sources.map((s) => s.id)).toEqual(['gazette', 'april', 'compliance']);
  });
});

describe('night', () => {
  test.each([
    ['20:30', '22:00', undefined],
    ['20:30', '22:01', 'From 22:01'],
    ['23:10', '23:40', 'From 23:11'],
    ['03:30', '04:00', 'From 03:31'],
    ['04:00', '04:45', undefined],
    ['03:50', '04:20', 'From 03:51'],
  ])('scheduled %s, left %s', (from, to, hotel) => expect(when(left(from, to), 'hotel')).toBe(hotel));
  test('across midnight', () => {
    const r = evaluate(flight({ scheduled: at(D, '18:00') }), at(NEXT, '01:00'));
    expect(r.clock).toBe('7 h late');
    expect(when(r, 'hotel')).toBe('From 22:01');
  });
  test('an announced night is ahead', () => {
    const r = delayNow('10:05', { status: 'new_time', newTime: at(NEXT, '09:00') });
    expect(card(r, 'hotel')?.state).toBe('ahead');
  });
  test('airport closed', () => {
    const r = evaluate(flight({ scheduled: at(D, '14:00'), airportClosed: true }), at(D, '15:00'));
    expect(when(r, 'hotel')).toBe(TEXT.airportClosed);
  });
});

describe('schedule change', () => {
  const moved = (time: string, over: Partial<Facts> = {}) =>
    card(delayNow('10:05', { status: 'new_time', newTime: at(D, time), ...over }), 'schedule_change');
  test('two hours exactly, then a minute more', () => {
    expect(moved('12:00')).toBeUndefined();
    expect(moved('12:01')?.state).toBe('check');
  });
  test('a later change turns on the arrival', () => {
    expect(moved('12:01')?.lines).toContain(TEXT.scheduleCheck);
    expect(moved('12:01', { arrivesLate: 'yes' })?.state).toBe('now');
    expect(moved('12:01', { arrivesLate: 'no' })).toBeUndefined();
  });
  test('moved earlier', () => {
    const r = delayNow('07:00', { status: 'new_time', newTime: at(D, '07:30') });
    expect(r.clock).toBe('2 h 30 min earlier');
    expect(ids(r, 'now')).toEqual(['schedule_change']);
  });
  test('when notice was due, and when it came', () => {
    const c = moved('18:00', { toldAt: at('2026-12-20', '22:01') });
    expect(c?.when).toBe('Notice was due by Sun 20 Dec 22:00');
    expect(c?.lines).toContain('You were told at Sun 20 Dec 22:01.');
  });
});

describe('money', () => {
  const F = 8_500_000;
  test('cash, transfer, and not known', () => {
    expect(money(delayNow('13:01', { payment: 'cash' }))).not.toContain(TEXT.paidOther);
    expect(money(delayNow('13:01', { payment: 'non_cash' }))).not.toContain(TEXT.paidCash);
    expect(money(delayNow('13:01'))).toEqual(expect.arrayContaining([TEXT.paidCash, TEXT.paidOther]));
  });
  test('a refund covers the part not used', () => {
    expect(money(delayNow('13:01', { fareKobo: F }))).toContain('Up to ₦85,000, for the part you have not used.');
    expect(delayNow('13:00', { fareKobo: F }).money).toEqual([]);
  });
  test('after the flight, it depends on whether you travelled', () => {
    const gone = (travelled?: Facts['travelled']) => left('10:00', '14:00', { fareKobo: F, travelled });
    expect(gone('yes').money).toEqual([]);
    expect(card(gone('yes'), 'refund_or_reroute')?.state).toBe('past');
    expect(card(gone('no'), 'refund_or_reroute')?.state).toBe('now');
    expect(card(gone(), 'refund_or_reroute')?.state).toBe('check');
    expect(money(gone())).toContain(TEXT.refundIfNotTravelled);
  });
  test.each([
    ['85,000', 8_500_000],
    ['₦85000', 8_500_000],
    ['N 79,999.75', 7_999_975],
    ['0.5', 50],
    ['0', null],
    ['-5', null],
    ['8,50', null],
    ['1.234', null],
    ['1e9', null],
    ['9999999999', null],
    ['abc', null],
  ])('a typed fare: %s', (typed, kobo) => expect(parseFare(typed)).toBe(kobo));
  test('kobo are not lost', () => {
    expect(naira(shareOf(7_999_900, 250))).toBe('₦19,999.75');
    expect(naira(shareOf(8_500_000, 125))).toBe('₦10,625');
  });
});

describe('cancellation', () => {
  const S = at(NEXT, '09:00');
  const cancel = (over: Partial<Facts>, now = at(D, '12:00')) =>
    evaluate(flight({ event: 'cancellation', status: undefined, scheduled: S, ...over }), now);
  const gate: Partial<Facts> = { toldAt: at(NEXT, '09:40'), fareKobo: 30_600_000, wait: 'still' };
  const eleven = at(NEXT, '11:00');

  test('24 hours before counts as in time; a minute later does not', () => {
    const on = cancel({ toldAt: at(D, '09:00') });
    expect(card(on, 'c_compensation')).toBeUndefined();
    expect(on.notGiven).toEqual([TEXT.toldInTime]);
    expect(money(cancel({ toldAt: at(D, '09:01'), fareKobo: 8_500_000 }))).toContain('At least ₦21,250.');
  });
  test('told not known, or only roughly near the line', () => {
    for (const r of [cancel({ toldAt: 'not_sure' }), cancel({ toldAt: at(D, '09:20'), toldApprox: true })]) {
      expect(card(r, 'c_compensation')?.state).toBe('check');
      expect(r.money.map((m) => m.kind)).toEqual(['refund']);
    }
  });
  test('told at the gate and still waiting', () => {
    const r = cancel(gate, eleven);
    expect(r.clock).toBe('Cancelled');
    expect(r.status).toBe('You were told 40 min after the scheduled departure.');
    expect(money(r)).toContain('At least ₦76,500.');
    expect(card(r, 'refreshments')).toMatchObject({ state: 'now', when: 'From 11:00' });
    expect(card(r, 'refreshments')?.clauses).toContain('19.7.1.1(a)');
  });
  test('care stops when the wait does, however late it is now', () => {
    const now = at('2026-12-30', '09:00');
    expect(card(cancel({ ...gate, wait: 'ended', seenAt: at(NEXT, '10:59') }, now), 'refreshments')).toBeUndefined();
    expect(card(cancel({ ...gate, wait: 'ended', seenAt: eleven }, now), 'refreshments')?.state).toBe('past');
    expect(card(cancel({ ...gate, wait: 'none' }, now), 'refreshments')).toBeUndefined();
    expect(card(cancel({ ...gate, wait: 'not_sure' }, now), 'refreshments')?.state).toBe('check');
    expect(cancel(gate, now).late).toBe(0);
  });
  test('taking another flight ends the refund and may halve compensation', () => {
    const r = cancel({ ...gate, rerouted: 'yes', arrivedWithinOneHour: 'yes' }, eleven);
    expect(r.money.map((m) => m.kind)).toEqual(['compensation']);
    expect(money(r)).toContain('The airline may halve this, to ₦38,250. 19.8.1.2(a).');
    expect(money(cancel({ ...gate, rerouted: 'yes', arrivedWithinOneHour: 'no' }, eleven)).join()).not.toContain(
      'halve',
    );
  });
  test('no fare, no invented amount', () => {
    const r = cancel({ toldAt: at(D, '09:01') });
    expect(money(r)).toContain('At least 25 per cent of your fare.');
    expect(r.money.every((m) => m.amount === undefined)).toBe(true);
  });
  test('the six-hour delay clause is not stacked on a cancellation', () =>
    expect(card(cancel(gate, at(NEXT, '20:00')), 'long_delay')).toBeUndefined());
});

describe('who Part 19 covers', () => {
  test.each<[Partial<Facts>, string]>([
    [{ booking: 'no' }, TEXT.scopeBooking],
    [{ checkedIn: 'no' }, TEXT.scopeCheckIn],
    [{ ticket: 'free' }, TEXT.scopeTicket],
  ])('%o', (over, note) => {
    const r = delayNow('14:00', { ...over, fareKobo: 100 });
    expect(r).toMatchObject({ scope: 'out', scopeNotes: [note], cards: [], money: [] });
  });
  test('not asked is not the same as no', () => expect(delayNow('14:00').scope).toBe('unknown'));
  test('all three confirmed', () =>
    expect(delayNow('14:00', { booking: 'yes', checkedIn: 'yes', ticket: 'public' }).scope).toBe('in'));
  test('check-in is not asked of a cancelled flight', () =>
    expect(delayNow('14:00', { event: 'cancellation', checkedIn: 'no' }).scope).toBe('unknown'));
  test('outside Nigeria, and the same city', () => {
    expect(refuse('Lagos', 'Outside Nigeria')?.refused).toBe('outside');
    expect(refuse('Lagos', 'Lagos')?.message).toBe('From and To are the same city.');
  });
});

describe('the sample', () => {
  test('as reported: five minutes observed, ten hours announced', () => {
    const r = evaluate(sampleFacts, sampleClock);
    expect(r).toMatchObject({ late: 5, announced: 605, clock: '10 h 5 min later' });
    expect(ids(r, 'now')).toEqual(['reason']);
    expect(ids(r, 'differs')).toEqual(['long_delay']);
    expect(asReported(sampleFacts)).toBe(true);
  });
  test('the stepped clock is marked as not reported', () => {
    const at3 = { ...sampleFacts, seenAt: checkpoints[1]!.at };
    expect(checkpoints.map((c) => c.time)).toEqual(['06:50', '09:46', '16:50']);
    expect(card(evaluate(at3, at3.seenAt), 'refund_or_reroute')?.state).toBe('now');
    expect(asReported(at3)).toBe(false);
  });
});

describe('links', () => {
  const f = flight({
    status: 'new_time',
    newTime: at(D, '18:00'),
    previousTime: at(D, '12:00'),
    seenAt: at(D, '15:00'),
    arrivesLate: 'yes',
    booking: 'yes',
    checkedIn: 'yes',
    ticket: 'public',
    payment: 'non_cash',
    airportClosed: true,
  });
  test('a link gives the same result back, and never carries the fare', () => {
    const q = toQuery({ ...f, fareKobo: 7_391_100 });
    expect(q).not.toContain('73911');
    expect(evaluate(fromQuery(q).facts!, at(D, '15:00'))).toEqual(
      evaluate({ ...f, toldAt: 'not_sure' }, at(D, '15:00')),
    );
  });
  test('a shared link drops what is personal', () => {
    const read = fromQuery(toQuery(f, false, true)).facts!;
    expect([read.payment, read.booking, read.checkedIn, read.ticket]).toEqual([
      'not_sure',
      undefined,
      undefined,
      undefined,
    ]);
  });
  test('a link with a gap, or with times in the wrong order, opens the form', () => {
    const q = new URLSearchParams(toQuery(base));
    q.delete('s');
    expect(fromQuery(q.toString())).toMatchObject({ facts: null, partial: { airline: 'Ibom Air' } });
    expect(fromQuery(toQuery(flight({ status: 'left', leftAt: at(D, '09:00') }))).facts).toBeNull();
    expect(fromQuery('e=<script>&s=99999999').facts).toBeNull();
  });
  test('only the sample flight is treated as the sample', () => {
    expect(fromQuery(toQuery(sampleFacts, true)).isSample).toBe(true);
    expect(fromQuery(toQuery(base, true)).isSample).toBe(false);
  });
});

const press = (JSON.parse(readFileSync('evidence/press-run.json', 'utf8')) as { rows: PressRow[] }).rows;
test.each(press)('press report $id gives the answer worked out by hand', (row) =>
  expect(matches({ ...row, output: runRow(row) })).toBe(true),
);

test('a flight not shown to be domestic is never run under the domestic rules', () => {
  const known = press.find((r) => r.id === 7)!;
  expect(runRow(known)).not.toBeNull();
  expect(runRow({ ...known, domestic: false })).toBeNull();
  expect(runRow({ ...known, to: null })).toBeNull();
  for (const r of press.filter((x) => !x.domestic))
    expect([r.id, r.basis, r.input, r.output]).toEqual([r.id, 'incomplete', null, null]);
  expect(press.filter((r) => r.output).length).toBe(6);
});

test('a wait worked out from approximate times is never shown as exact', () => {
  for (const r of press.filter((x) => x.basis === 'observed'))
    expect([r.id, waited(r)]).toEqual([r.id, expect.stringMatching(/^About /)]);
});

test('over thousands of flights, nothing unknown turns into a fact', () => {
  const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!;
  const known = ['yes', 'no', 'not_sure', undefined] as const;
  let n = 7;
  const next = () => (n = (n * 48271) % 2147483647);
  for (let i = 0; i < 4000; i++) {
    const s = at(D, '00:00') + (next() % 2880);
    const status = pick(['waiting', 'new_time', 'left'] as const, next());
    const f: Facts = {
      ...base,
      event: pick(['delay', 'cancellation'] as const, next()),
      scheduled: s,
      status,
      newTime: s - 300 + (next() % 1500),
      leftAt: s + (next() % 1500),
      toldAt: next() % 3 ? s - 1600 + (next() % 2000) : 'not_sure',
      wait: pick(['still', 'ended', 'none', 'not_sure', undefined] as const, next()),
      seenAt: next() % 2 ? s + (next() % 1200) : undefined,
      travelled: pick(known, next()),
      arrivesLate: pick(known, next()),
      booking: pick(known, next()),
      ticket: pick(['public', 'free', undefined] as const, next()),
      rerouted: pick(['yes', 'no', undefined] as const, next()),
      airportClosed: next() % 5 === 0,
      fareKobo: next() % 2 ? 1 + (next() % 50_000_000) : undefined,
    };
    const now = s - 200 + (next() % 4000);
    const r = evaluate(f, now);
    expect(evaluate(f, now)).toEqual(r);
    expect(r.late).toBeLessThanOrEqual(Math.max(0, status === 'left' && f.event === 'delay' ? f.leftAt! - s : now - s));
    expect(card(r, 'long_delay')?.state ?? 'differs').toBe('differs');
    if (r.money.some((m) => m.kind === 'compensation')) expect(f.event).toBe('cancellation');
    if (f.fareKobo === undefined) expect(r.money.every((m) => m.amount === undefined)).toBe(true);
    if (r.outcomeUnknown)
      expect(ids(r, 'now').filter((id) => ['refreshments', 'hotel', 'refund_or_reroute'].includes(id))).toEqual([]);
    for (const c of [...r.cards.flatMap((x) => x.clauses), ...r.marks.map((m) => m.clause)])
      if (c) expect(findClause(c), c).toBeDefined();
  }
}, 30_000);

test('every clause that names a rule names a real one', () => {
  const rules = new Set<string>([
    'reason',
    'notice',
    'refreshments',
    'refund_or_reroute',
    'hotel',
    'schedule_change',
    'long_delay',
    'c_refund_or_reroute',
    'c_compensation',
    'c_explanation',
    'c_notice',
  ]);
  for (const c of clauses) for (const id of c.rules) expect(rules.has(id), `${c.clause} names ${id}`).toBe(true);
});
