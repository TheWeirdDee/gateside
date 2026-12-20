import { DAY, dayTime, duration, hhmm, minuteOfDay, timeFrom, type Minute } from '../lib/time';
import { naira, shareOf, TEXT } from './wording';

/** Changes whenever a rule, a reading or a threshold changes. Shown on the evidence page. */
export const RULEPACK = '2026-12-20.2';

export type RuleId =
  | 'reason'
  | 'notice'
  | 'refreshments'
  | 'refund_or_reroute'
  | 'hotel'
  | 'schedule_change'
  | 'long_delay'
  | 'c_refund_or_reroute'
  | 'c_compensation'
  | 'c_explanation'
  | 'c_notice';

export type Payment = 'cash' | 'non_cash' | 'not_sure';
export type Known = 'yes' | 'no' | 'not_sure';

export interface Facts {
  event: 'delay' | 'cancellation';
  airline: string;
  from: string;
  to: string;
  /** The original time. A new time never replaces it. */
  scheduled: Minute;
  status?: 'waiting' | 'new_time' | 'left';
  /** Announced, not observed. */
  newTime?: Minute;
  /** The departure time announced before `newTime`, when there was one. */
  previousTime?: Minute;
  leftAt?: Minute;
  toldAt?: Minute | 'not_sure';
  /** True when the source gives the time only roughly. Shown as "about". */
  toldApprox?: boolean;
  /** The last minute the passenger is known to have been waiting. Absent means "now". */
  seenAt?: Minute;
  /** After a cancellation: is the passenger still waiting? */
  wait?: 'still' | 'ended' | 'none' | 'not_sure';
  airportClosed: boolean;
  payment: Payment;
  /** Whole kobo. Never in a link or request; tab storage requires the passenger's consent. */
  fareKobo?: number;
  rerouted?: 'yes' | 'no' | 'not_yet';
  arrivedWithinOneHour?: 'yes' | 'no' | 'not_yet';
  travelled?: Known;
  /** Does the new flight arrive more than two hours later than booked? */
  arrivesLate?: Known;
  booking?: Known;
  checkedIn?: Known;
  ticket?: 'public' | 'free' | 'not_sure';
}

/**
 * now: in force at the observed time. ahead: would apply if the wait lasts to the announced time.
 * past: fell due during a wait that is over. check: turns on a fact not given.
 * differs: NCAA's published texts do not agree.
 */
export type State = 'now' | 'ahead' | 'past' | 'check' | 'differs';

export interface Card {
  id: RuleId;
  state: State;
  text: string;
  clauses: string[];
  when: string;
  lines: string[];
}
export interface Mark {
  id: 'reason' | 'notice' | 'refreshments' | 'refund' | 'long' | 'night' | 'announced';
  at: Minute;
  label: string;
  clause: string;
  passed: boolean;
  /** Not reached yet, but before the time the airline announced. */
  expected: boolean;
  /** "in 34 min" while the mark is ahead. */
  ahead: string;
}
export interface MoneyLine {
  kind: 'refund' | 'compensation';
  text: string;
  amount?: string;
  notes: string[];
}
export interface Result {
  /** Minutes observed past the scheduled time. Never the announced change. */
  late: number;
  end: Minute;
  /** Minutes the airline moved the departure by, when it gave a new time. */
  announced: number | null;
  clock: string;
  status: string;
  notLateYet: boolean;
  /** True when nothing says whether the flight left or the passenger kept waiting. */
  outcomeUnknown: boolean;
  scope: 'in' | 'unknown' | 'out';
  scopeNotes: string[];
  cards: Card[];
  marks: Mark[];
  comingUp: string | null;
  money: MoneyLine[];
  notGiven: string[];
  always: string[];
}

export type Refusal = { refused: 'outside' | 'same_city'; message: string };

export const OUTSIDE = 'Outside Nigeria';
const NIGHT_START = 22 * 60;
const NIGHT_END = 4 * 60;
const SIX_HOURS = 360;

export function refuse(from: string, to: string): Refusal | null {
  if (to === OUTSIDE) return { refused: 'outside', message: TEXT.outside };
  if (from && from === to) return { refused: 'same_city', message: TEXT.sameCity };
  return null;
}

/** The first minute after `scheduled` that is later than 22:00 and no later than 04:00. */
export function firstNightMinute(scheduled: Minute): Minute {
  const first = scheduled + 1;
  const t = minuteOfDay(first);
  if (t > NIGHT_START || t <= NIGHT_END) return first;
  return first - t + NIGHT_START + 1;
}

/** How long the passenger is known to have waited. An announced time is never proof of waiting. */
function observe(f: Facts, now: Minute): { end: Minute; unknown: boolean; over: boolean } {
  const s = f.scheduled;
  if (f.event === 'cancellation') {
    if (f.wait === 'still' && now - s <= DAY) return { end: now, unknown: false, over: false };
    if (f.wait === 'ended' && f.seenAt !== undefined)
      return { end: Math.min(f.seenAt, now), unknown: false, over: true };
    if (f.wait === 'none') return { end: s, unknown: false, over: true };
    return { end: s, unknown: true, over: true };
  }
  if (f.status === 'left' && f.leftAt !== undefined) return { end: f.leftAt, unknown: false, over: true };
  if (f.seenAt !== undefined) return { end: Math.min(f.seenAt, now), unknown: false, over: false };
  const lapsed = f.status === 'new_time' && f.newTime !== undefined && f.newTime > s && now > f.newTime;
  if (lapsed || now - s > DAY) {
    const told = typeof f.toldAt === 'number' ? f.toldAt : s;
    return { end: Math.max(s, Math.min(told, now)), unknown: true, over: true };
  }
  return { end: now, unknown: false, over: false };
}

function scopeOf(f: Facts): Pick<Result, 'scope' | 'scopeNotes'> {
  const out: string[] = [];
  const checks = f.event === 'delay';
  if (f.booking === 'no') out.push(TEXT.scopeBooking);
  if (checks && f.checkedIn === 'no') out.push(TEXT.scopeCheckIn);
  if (f.ticket === 'free') out.push(TEXT.scopeTicket);
  if (out.length) return { scope: 'out', scopeNotes: out };
  const sure = f.booking === 'yes' && f.ticket === 'public' && (!checks || f.checkedIn === 'yes');
  return sure ? { scope: 'in', scopeNotes: [] } : { scope: 'unknown', scopeNotes: [TEXT.scopeUnknown] };
}

/** What Part 19 says about this flight at this minute. No clock and no network inside. */
export function evaluate(f: Facts, now: Minute): Result {
  const s = f.scheduled;
  const cancelled = f.event === 'cancellation';
  const { end, unknown, over } = observe(f, now);
  const late = Math.max(0, end - s);
  const moved = !cancelled && f.status === 'new_time' && f.newTime !== undefined ? f.newTime - s : null;
  /** The furthest minute the announced time reaches past the schedule. */
  const reach = Math.max(late, moved ?? 0);
  const scope = scopeOf(f);
  const cards: Card[] = [];
  const add = (
    id: RuleId,
    state: State,
    text: string,
    clauses: string[],
    when: string,
    lines: (string | false)[] = [],
  ) => cards.push({ id, state, text, clauses, when, lines: lines.filter((l) => l !== false) });
  const viaCancel = cancelled ? ['19.7.1.1(a)'] : [];
  const seen: State = over ? 'past' : 'now';

  const paid = [
    ...(f.payment !== 'non_cash' ? [TEXT.paidCash] : []),
    ...(f.payment !== 'cash' ? [TEXT.paidOther] : []),
  ];
  /** Adds a duty that a wait brings, as observed if the wait got there and as projected if only the new time does. */
  const afterWait = (
    from: number,
    id: RuleId,
    text: string,
    clauses: string[],
    when: string,
    lines: (string | false)[] = [],
  ) => {
    if (late >= from) add(id, seen, text, clauses, when, lines);
    else if (reach >= from) add(id, 'ahead', text, clauses, when, lines);
  };

  let told: 'late' | 'in_time' | 'unknown' = 'unknown';
  if (cancelled) {
    if (typeof f.toldAt === 'number') {
      const before = s - f.toldAt;
      // A rough time near the line does not settle which side of it the passenger was told on.
      if (!(f.toldApprox && Math.abs(before - DAY) <= 60)) told = before < DAY ? 'late' : 'in_time';
    }
    const rerouted = f.rerouted === 'yes';
    add(
      'c_refund_or_reroute',
      rerouted ? 'past' : 'now',
      TEXT.cRefund,
      ['19.7.1.1(b)', '19.9.1.1'],
      '',
      rerouted ? [TEXT.refundRerouted] : paid,
    );
    if (told !== 'in_time') {
      const late24 = told === 'late';
      add(
        'c_compensation',
        late24 ? 'now' : 'check',
        late24 ? TEXT.cCompensation : TEXT.cCompensationUnknown,
        ['19.7.1.1(c)', '19.8.1.1(a)', ...(late24 ? [] : ['19.7.1.4'])],
        '',
        [!late24 && TEXT.toldUnknown, TEXT.extraordinary, late24 && TEXT.howPaid],
      );
    }
    add('c_explanation', 'now', TEXT.cExplanation, ['19.7.1.2'], '');
    add('c_notice', 'now', TEXT.notice, ['19.17.1.2'], '');
  } else {
    const due = timeFrom(s + 30, s);
    afterWait(1, 'reason', TEXT.reason, ['19.6.1.1'], late > 30 ? `Was due by ${due}` : `Due by ${due}`);
    afterWait(60, 'notice', TEXT.notice, ['19.17.1.2'], `From ${timeFrom(s + 60, s)}`);
  }
  const care = ['19.6.1.1(a)', ...viaCancel, '19.10.1.1(a)', '19.10.1.2'];
  afterWait(120, 'refreshments', TEXT.refreshments, care, `From ${timeFrom(s + 120, s)}`);
  if (cancelled && unknown && now >= s + 120)
    add('refreshments', 'check', TEXT.refreshments, care, `From ${timeFrom(s + 120, s)}`, [TEXT.ifWaiting]);

  if (!cancelled) {
    const clauses = ['19.6.1.1(b)', '19.9.1.1'];
    const when = `After ${timeFrom(s + 180, s)}`;
    if (f.status === 'left' && late > 180) {
      if (f.travelled === 'yes') add('refund_or_reroute', 'past', TEXT.refund, clauses, when, [TEXT.refundTravelled]);
      else if (f.travelled === 'no') add('refund_or_reroute', 'now', TEXT.refund, clauses, when, paid);
      else add('refund_or_reroute', 'check', TEXT.refund, clauses, when, [TEXT.refundIfNotTravelled, ...paid]);
    } else afterWait(181, 'refund_or_reroute', TEXT.refund, clauses, when, paid);
  }

  const night = firstNightMinute(s);
  const hotelClauses = ['19.6.1.1(c)', ...viaCancel, '19.10.1.1(c)', '19.10.1.1(d)'];
  const nightReached = night <= s + late;
  const closedNow = f.airportClosed && (late >= 1 || (!cancelled && !over && now > s));
  if (closedNow && !nightReached) add('hotel', seen, TEXT.hotel, hotelClauses, TEXT.airportClosed);
  else afterWait(night - s, 'hotel', TEXT.hotel, hotelClauses, `From ${timeFrom(night, s)}`);
  if (cancelled && unknown && now >= night)
    add('hotel', 'check', TEXT.hotel, hotelClauses, `From ${timeFrom(night, s)}`, [TEXT.ifWaiting]);

  if (moved !== null && Math.abs(moved) > 120 && !(moved > 0 && f.arrivesLate === 'no')) {
    const sure = moved < 0 || f.arrivesLate === 'yes';
    add(
      'schedule_change',
      sure ? 'now' : 'check',
      TEXT.scheduleChange,
      ['19.6.4.1'],
      `Notice was due by ${dayTime(s - 720)}`,
      [
        typeof f.toldAt === 'number' && `You were told at ${f.toldApprox ? 'about ' : ''}${dayTime(f.toldAt)}.`,
        !sure && TEXT.scheduleCheck,
      ],
    );
  }

  // 19.6.1.1(d), printed in NCAA's April 2023 text and absent from the Gazette copy.
  const fromLast = moved !== null && f.previousTime !== undefined ? f.newTime! - f.previousTime : moved;
  if (!cancelled && reach > SIX_HOURS) {
    const both = fromLast !== null && moved !== null && fromLast !== moved;
    add(
      'long_delay',
      'differs',
      TEXT.longDelay,
      ['19.6.1.1(d)', '19.6.1.2', '19.8.1.1(a)'],
      `After ${timeFrom(s + SIX_HOURS, s)}`,
      [
        TEXT.longDelayWhy,
        both &&
          `The new time is ${duration(fromLast)} after the time last announced and ${duration(moved)} after the original one.`,
        moved === null && TEXT.longDelayMissing,
        TEXT.longDelayProof,
        f.fareKobo !== undefined &&
          `For scale only: 25 per cent of ${naira(f.fareKobo)} is ${naira(shareOf(f.fareKobo, 250))}.`,
      ],
    );
  }

  const marks: Mark[] = [];
  const mark = (id: Mark['id'], offset: number, label: string, clause: string, from = offset) => {
    const passed = late >= from;
    marks.push({
      id,
      at: s + offset,
      label,
      clause,
      passed,
      expected: !passed && reach >= from,
      ahead: passed || over ? '' : `in ${duration(s + offset - end)}`,
    });
  };
  if (!cancelled) {
    mark('reason', 30, 'Reason for the delay', '19.6.1.1');
    mark('notice', 60, 'Written notice of your rights', '19.17.1.2');
  }
  if (!cancelled || f.wait === 'still' || f.wait === 'ended')
    mark('refreshments', 120, 'Refreshments, 2 calls, SMS or emails', '19.6.1.1(a)');
  if (!cancelled) mark('refund', 180, 'Refund or re-routing', '19.6.1.1(b)', 181);
  if (!cancelled && reach > SIX_HOURS)
    mark('long', SIX_HOURS, 'Compensation: texts differ', '19.6.1.1(d)', SIX_HOURS + 1);
  const hotel = cards.find((c) => c.id === 'hotel' && c.state !== 'check');
  if (hotel) {
    const at = hotel.when === TEXT.airportClosed ? Math.max(s + 1, end) : night;
    mark('night', at - s, 'Hotel and transport', '19.6.1.1(c)');
  }
  if (moved !== null && moved > 0) mark('announced', moved, 'New departure time given', '');
  marks.sort((a, b) => a.at - b.at);

  const next = marks.find((m) => !m.passed && m.id !== 'announced' && m.id !== 'long');
  let comingUp: string | null = null;
  if (next && !over && !unknown) {
    const word = next.id === 'reason' ? 'by' : next.id === 'refund' ? 'after' : 'at';
    comingUp = `${next.label} ${word} ${timeFrom(next.at, s)}. ${next.clause}.`;
  }

  const money: MoneyLine[] = [];
  const refund = cards.find((c) => c.id === 'refund_or_reroute' || c.id === 'c_refund_or_reroute');
  if (refund && refund.state !== 'past') {
    money.push({
      kind: 'refund',
      text:
        f.fareKobo === undefined ? TEXT.refundUnused : `Up to ${naira(f.fareKobo)}, for the part you have not used.`,
      amount: f.fareKobo === undefined ? undefined : naira(f.fareKobo),
      notes: [...(refund.state === 'ahead' ? [`${refund.when}, if you are still waiting.`] : []), ...refund.lines],
    });
  }
  if (told === 'late') {
    const notes: string[] = ['25 per cent of the fare. 19.8.1.1(a).', TEXT.extraordinary, TEXT.howPaid];
    if (f.rerouted === 'yes' && f.arrivedWithinOneHour === 'yes') {
      notes.push(
        f.fareKobo === undefined
          ? 'The airline may halve this. 19.8.1.2(a).'
          : `The airline may halve this, to ${naira(shareOf(f.fareKobo, 125))}. 19.8.1.2(a).`,
      );
    }
    money.push({
      kind: 'compensation',
      text:
        f.fareKobo === undefined
          ? 'At least 25 per cent of your fare.'
          : `At least ${naira(shareOf(f.fareKobo, 250))}.`,
      amount: f.fareKobo === undefined ? undefined : naira(shareOf(f.fareKobo, 250)),
      notes,
    });
  }

  const notGiven: string[] = [];
  if (!cancelled && reach <= SIX_HOURS) notGiven.push(TEXT.longDelayGeneral);
  if (cancelled && told === 'in_time') notGiven.push(TEXT.toldInTime);

  const notLateYet = !cancelled && late === 0 && moved === null && !over;
  let clock = `${duration(late)} late`;
  if (cancelled) clock = 'Cancelled';
  else if (moved !== null) clock = moved < 0 ? `${duration(moved)} earlier` : `${duration(moved)} later`;
  else if (unknown) clock = 'Outcome not known';
  else if (notLateYet) clock = 'Not late yet';
  else if (late === 0) clock = 'Left on time';

  let status = 'Still waiting.';
  if (cancelled) {
    if (typeof f.toldAt !== 'number') status = 'When you were told is not known.';
    else {
      const gap = s - f.toldAt;
      const about = f.toldApprox ? 'about ' : '';
      status =
        gap > 0
          ? `You were told ${about}${duration(gap)} before the scheduled departure.`
          : `You were told ${about}${duration(gap)} after the scheduled departure.`;
      if (gap === 0) status = 'You were told at the scheduled departure time.';
    }
  } else if (moved !== null) {
    status = `The airline moved it from ${hhmm(s)} to ${timeFrom(f.newTime!, s)}.`;
    if (unknown) status += ' That time has passed. Add when it left.';
  } else if (f.status === 'left' && f.leftAt !== undefined) status = `Left at ${timeFrom(f.leftAt, s)}.`;
  else if (unknown) status = 'This was over a day ago. Add when it left.';

  const base = { late, end, announced: moved, clock, status, notLateYet, outcomeUnknown: unknown, ...scope };
  if (scope.scope === 'out')
    return { ...base, cards: [], marks, comingUp: null, money: [], notGiven: [], always: [TEXT.otherRights] };
  return { ...base, cards, marks, comingUp, money, notGiven, always: [TEXT.noWaiver, TEXT.otherRights] };
}

export function notLateMessage(f: Facts, now: Minute): string {
  const left = f.scheduled - now;
  return left > 0
    ? `Your flight is not late yet. Scheduled departure is in ${duration(left)}.`
    : `Your flight is not late yet. Scheduled departure is ${hhmm(f.scheduled)}.`;
}

export const card = (r: Result, id: RuleId) => r.cards.find((c) => c.id === id);
/** Fell due on what was observed. Announced and unsettled duties do not count. */
export const isDue = (r: Result, id: RuleId) => ['now', 'past'].includes(card(r, id)?.state ?? '');
export const refundCard = (r: Result) => {
  const c = card(r, 'refund_or_reroute') ?? card(r, 'c_refund_or_reroute');
  return c && c.state !== 'past' ? c : undefined;
};
