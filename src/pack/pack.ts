import { card, isDue, refundCard, type Facts, type Known, type Result } from '../rules/engine';
import { CLAUSE_PATTERN, findClause, type Clause } from '../rules/clauses';
import { naira, shareOf, TEXT } from '../rules/wording';
import { DAY, hhmm, isoDate, letterDate, letterDay, parse, sameDay, spell, type Minute } from '../lib/time';

export type Answer = Known;
export type Want = 'money' | 'next' | 'later';
/** What has happened since the letter. Nothing is assumed until the passenger says so. */
export type Sent = '' | 'not_sent' | 'waiting' | 'unresolved' | 'resolved';

export interface Details {
  name: string;
  reference: string;
  flightNumber: string;
  contact: string;
  want: Want | '';
  gotReason: Answer;
  /** When the reason was given, hh:mm, if the passenger remembers. */
  reasonAt: string;
  gotNotice: Answer;
  gotRefreshments: Answer;
  gotCalls: Answer;
  gotHotel: Answer;
  gotTransport: Answer;
  airlineEmail: string;
  sent: Sent;
  /** The day the passenger says they sent the letter, yyyy-mm-dd. */
  sentOn: string;
  /** What came back, once the passenger says the matter is not resolved. */
  reply: '' | 'none' | 'answered';
}

export const emptyDetails: Details = {
  name: '',
  reference: '',
  flightNumber: '',
  contact: '',
  want: '',
  gotReason: 'not_sure',
  reasonAt: '',
  gotNotice: 'not_sure',
  gotRefreshments: 'not_sure',
  gotCalls: 'not_sure',
  gotHotel: 'not_sure',
  gotTransport: 'not_sure',
  airlineEmail: '',
  sent: '',
  sentOn: '',
  reply: '',
};

export const sampleDetails = {
  name: 'Sample Passenger',
  reference: 'SAMPLE',
  contact: 'sample contact, not real',
  want: 'money',
} as const;

export const SAMPLE_LINE = 'SAMPLE FOR LEARNING. NOT A REAL CLAIM. DO NOT SEND.';
export const DRAFT_LINE = 'DRAFT. NOT READY TO FILE.';

/** The day the letter went, once the passenger has given one that is not in the future. */
export function sentDay(d: Details, now: Minute): Minute | null {
  const day = d.sent === '' || d.sent === 'not_sent' ? null : parse(d.sentOn, '00:00');
  return day !== null && day <= now ? day : null;
}
/** NCAA takes a complaint once the airline has been told and the matter is not resolved (19.24.1.3). */
export const readyToFile = (d: Details, now: Minute) => d.sent === 'unresolved' && sentDay(d, now) !== null;
/** A second letter makes sense once the first has gone and nothing is settled. */
export const canFollowUp = (d: Details, now: Minute) =>
  (d.sent === 'waiting' || d.sent === 'unresolved') && sentDay(d, now) !== null;

export type Kind =
  'explanation' | 'assistance' | 'refund' | 'reroute' | 'compensation' | 'complaint' | 'follow_up' | 'ncaa';

export interface Doc {
  kind: Kind;
  /** The name of the document, as its subject line begins. */
  title: string;
  /** Why it is this kind of document, for the passenger. Never part of the document. */
  why: string;
  subject: string;
  text: string;
}

type Part = string | false | undefined;
const join = (...parts: Part[]) => parts.filter(Boolean).join(' ');
const block = (...lines: Part[]) => lines.filter(Boolean).join('\n');
const pages = (...parts: Part[]) => parts.filter(Boolean).join('\n\n');
const some = (...parts: Part[]) => parts.filter((p): p is string => !!p);
const numbered = (items: string[]) => items.map((t, i) => `${i + 1}. ${t}`).join('\n');
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
export const list = (items: string[], word: 'and' | 'or') =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`;

const LAW = 'Part 19 (Consumer Protection) of the Nigeria Civil Aviation Authority Regulations 2023';
const AUTHORITY = 'Nigeria Civil Aviation Authority';

/** 16:50 WAT, with its day when that is not the day of the flight. */
const clock = (m: Minute, f: Facts) => `${hhmm(m)} WAT${sameDay(m, f.scheduled) ? '' : ` on ${letterDate(m)}`}`;
const about = (f: Facts) => (f.toldApprox ? 'about ' : '');
const flightOn = (f: Facts) => `${f.airline} flight from ${f.from} to ${f.to} on ${letterDate(f.scheduled)}`;

/** The passenger is at the airport, still waiting, at the minute the letter is written. */
const stillWaiting = (f: Facts, r: Result, written: Minute) =>
  !r.outcomeUnknown && r.end === written && (f.event === 'cancellation' ? f.wait === 'still' : f.status !== 'left');

/** What happened, in order. Only what was entered, and an announced time is never written as a wait. */
function account(f: Facts, r: Result, waiting: boolean): string {
  const s = f.scheduled;
  const told = typeof f.toldAt === 'number' ? f.toldAt : null;
  const wait =
    r.late > 0 &&
    !r.outcomeUnknown &&
    f.status !== 'left' &&
    (waiting
      ? `As at ${clock(r.end, f)}, I am still waiting, ${spell(r.late)} after the scheduled departure time.`
      : `At ${clock(r.end, f)}, I was still waiting, ${spell(r.late)} after the scheduled departure time.`);
  if (f.event === 'cancellation')
    return join(
      told === null
        ? `The flight was scheduled to depart at ${clock(s, f)} and was cancelled.`
        : `The flight was scheduled to depart at ${clock(s, f)}. At ${about(f)}${clock(told, f)}, I was informed that it had been cancelled.`,
      wait,
      f.rerouted === 'yes' && `I have since taken another flight provided by ${f.airline}.`,
    );
  const due = `The flight was scheduled to depart at ${clock(s, f)}`;
  if (r.announced !== null)
    return join(
      `${due}.`,
      told === null ? `${f.airline} later announced` : `At ${about(f)}${clock(told, f)}, I was informed of`,
      `a new departure time of ${clock(f.newTime!, f)}, ${spell(r.announced)} ${r.announced < 0 ? 'earlier' : 'later'} than scheduled.`,
      f.previousTime !== undefined && `An earlier announcement had given ${clock(f.previousTime, f)}.`,
      wait,
    );
  if (f.status === 'left' && f.leftAt !== undefined)
    return join(
      r.late > 0
        ? `${due} but departed at ${clock(f.leftAt, f)}, a delay of ${spell(r.late)}.`
        : `${due} and departed at ${clock(f.leftAt, f)}.`,
      r.late > 180 && f.travelled === 'no' && 'I did not travel on it.',
    );
  return join(`${due}.`, wait);
}

function booked(f: Facts): string {
  const checked = f.event === 'delay' && f.checkedIn === 'yes';
  if (f.booking === 'yes')
    return `I held a confirmed booking on this flight${checked ? ' and checked in on time' : ''}.`;
  return checked ? 'I checked in on time.' : '';
}

/** The minute a reason was given. A time long before the flight can only be the day after. */
function reasonMinute(f: Facts, d: Details): Minute | null {
  const m = d.gotReason === 'yes' ? parse(isoDate(f.scheduled), d.reasonAt) : null;
  return m !== null && m < f.scheduled - DAY / 2 ? m + DAY : m;
}

interface Case {
  /** Belongs with what happened: something the airline did do. */
  also: string;
  /** Each provision that bears on these facts, with what the passenger says about it. */
  rules: string[];
  /** Each thing asked of the airline, as an instruction that follows "would" or "to". */
  asks: string[];
  kind: Kind;
  title: string;
  purpose: string;
  why: string;
}

/**
 * Turns the engine's result into a case to put to the airline. A provision goes in only when it bears on
 * something asked for, or something the passenger says was missed. "Not sure" is never written as "no".
 */
function caseFor(f: Facts, r: Result, d: Details, waiting: boolean): Case {
  const s = f.scheduled;
  const cancelled = f.event === 'cancellation';
  const earlier = (r.announced ?? 0) < 0;
  const event = cancelled ? 'cancellation' : earlier ? 'change of schedule' : 'delay';
  const Event = cancelled ? 'Flight Cancellation' : earlier ? 'Flight Schedule Change' : 'Flight Delay';
  let also = '';
  const rules: string[] = [];
  const asks: string[] = [];
  const missed: string[] = [];
  /** Money or another flight is why the passenger is writing, so it comes before everything else. */
  const main: { rules: string[]; asks: string[] } = { rules: [], asks: [] };

  // The reason, 19.6.1.1. The 30 minutes are the time allowed for giving it, not a minimum delay.
  if (card(r, 'reason')) {
    const at = reasonMinute(f, d);
    const tooLate = at !== null && at > s + 30;
    const given = `I was given a reason${at === null ? '' : ` at ${clock(at, f)}${tooLate ? ', after that time' : ''}`}.`;
    if (d.gotReason === 'yes' && !tooLate) also = given;
    else
      rules.push(
        join(
          `Clause 19.6.1.1 provides that, where an airline reasonably expects a domestic flight to be delayed, it shall give passengers the reason within 30 minutes after the scheduled departure time. For this flight, that ${r.late < 30 && f.status !== 'left' ? 'is' : 'was'} by ${clock(s + 30, f)}.`,
          d.gotReason === 'yes' ? given : d.gotReason === 'no' && 'I was not given a reason.',
        ),
      );
    if (d.gotReason === 'no') missed.push('the reason for the delay');
    asks.push(
      d.gotReason === 'yes'
        ? 'Confirm in writing the reason for the delay.'
        : 'Provide a written explanation for the delay.',
    );
    if (d.gotReason === 'not_sure' && r.late > 0 && !(waiting && r.late < 30))
      asks.push('Confirm whether, and when, the reason for the delay was communicated to passengers.');
  } else if (earlier) asks.push('Provide a written explanation for the change of schedule.');

  // Care. Asked for while the passenger waits. Afterwards it is raised only if they say it was missed.
  const care = (
    clause: string,
    provides: string,
    items: { got: Answer; need: string; name: string }[],
    verb: (names: string[]) => string,
  ) => {
    const no = items.filter((i) => i.got === 'no').map((i) => i.name);
    const need = waiting ? items.filter((i) => i.got !== 'yes').map((i) => i.need) : no;
    if (need.length === 0) return;
    const yes = items.filter((i) => i.got === 'yes').map((i) => i.name);
    rules.push(
      join(
        `Clause ${clause}${cancelled ? ', which Clause 19.7.1.1(a) applies to a cancelled flight,' : ''} ${provides}`,
        yes.length > 0 && `I was offered ${list(yes, 'and')}.`,
        no.length > 0 && `I was not offered ${list(no, 'or')}.`,
      ),
    );
    asks.push(
      waiting
        ? `Provide ${list(need, 'and')} while I wait.`
        : `Explain in writing why ${list(no, 'and')} ${verb(no)} not offered.`,
    );
    missed.push(...no);
  };
  if (isDue(r, 'refreshments'))
    care(
      '19.6.1.1(a)',
      `provides for refreshments and two telephone calls, SMS or emails, free of charge, after a delay of two hours (Clauses 19.10.1.1(a) and 19.10.1.2). For this flight, that was from ${clock(s + 120, f)}.`,
      [
        { got: d.gotRefreshments, need: 'refreshments', name: 'refreshments' },
        { got: d.gotCalls, need: 'two telephone calls, SMS or emails', name: 'telephone calls or messages' },
      ],
      () => 'were',
    );
  if (isDue(r, 'hotel'))
    care(
      '19.6.1.1(c)',
      `provides for hotel accommodation and transport where ${card(r, 'hotel')!.when === TEXT.airportClosed ? 'the airport is closed' : 'a delay runs beyond 10pm'} (Clauses 19.10.1.1(c) and 19.10.1.1(d)).`,
      [
        { got: d.gotHotel, need: 'hotel accommodation', name: 'a hotel' },
        { got: d.gotTransport, need: 'transport between the airport and the hotel', name: 'transport to one' },
      ],
      (names) => (names.length > 1 ? 'were' : 'was'),
    );
  if ((isDue(r, 'notice') || isDue(r, 'c_notice')) && d.gotNotice === 'no') {
    rules.push(
      `Clause 19.17.1.2 requires a written notice of the procedures for compensation and assistance ${cancelled ? 'when a flight is cancelled' : 'after a delay of at least one hour'}. I did not receive one.`,
    );
    asks.push('Send me the written notice required by Clause 19.17.1.2.');
    missed.push('the written notice');
  }

  // The passenger's choice: money back or another flight. Never both.
  const refund = refundCard(r);
  const choice = refund && refund.state !== 'check' && d.want ? d.want : '';
  const later = refund?.state === 'ahead';
  const option = 'the choice of reimbursement or re-routing set out in Clause 19.9.1.1';
  const unless = later && `, if the flight ${waiting ? 'has' : 'had'} not departed by ${clock(s + 180, f)}`;
  if (choice) {
    main.rules.push(
      cancelled
        ? `Clause 19.7.1.1(b) gives passengers on a cancelled flight ${option}.`
        : later
          ? `Clause 19.6.1.1(b) gives passengers ${option} once a delay goes beyond three hours. For this flight, that is after ${clock(s + 180, f)}.`
          : `As the delay went beyond three hours, Clause 19.6.1.1(b) gives me ${option}.`,
    );
    if (choice === 'money')
      main.asks.push(
        join(
          `${
            f.fareKobo !== undefined
              ? `Reimburse the unused part of my ticket, for which I paid ${naira(f.fareKobo)}, under Clause 19.9.1.1(a)`
              : 'Reimburse the full cost of the unused part of my ticket under Clause 19.9.1.1(a)'
          }${unless || ''}.`,
          f.payment === 'cash' && 'I paid in cash, for which that Clause requires reimbursement immediately.',
          f.payment === 'non_cash' &&
            'I did not pay in cash, for which that Clause requires reimbursement within 14 days.',
        ),
      );
    else
      main.asks.push(
        `Re-route me to ${f.to} ${
          choice === 'next'
            ? 'at the earliest opportunity under Clause 19.9.1.1(b)'
            : 'on a later date of my choice, subject to available seats, under Clause 19.9.1.1(c)'
        }${unless || ''}.`,
      );
  } else if (refund?.state === 'now') {
    rules.push(`Clause ${cancelled ? '19.7.1.1(b)' : '19.6.1.1(b)'} gives passengers ${option}.`);
    asks.push('Confirm how I may take up that choice.');
  }

  if (card(r, 'schedule_change')?.state === 'now') {
    rules.push(
      `Clause 19.6.4.1(a) requires notice of a significant change not later than 12 hours before the scheduled departure. For this flight, that was ${clock(s - 720, f)}.`,
    );
    asks.push('Confirm when passengers were notified of the change.');
  }

  const pays = card(r, 'c_compensation')?.state;
  if (pays === 'now') {
    const half = f.rerouted === 'yes' && f.arrivedWithinOneHour === 'yes';
    main.rules.push(
      join(
        'I was informed of the cancellation less than 24 hours before the scheduled departure. In that case, Clause 19.7.1.1(c) provides for compensation of at least 25 per cent of the fare under Clause 19.8.1.1(a), unless the airline proves extraordinary circumstances under Clause 19.7.1.3.',
        half &&
          'Clause 19.8.1.2(a) allows the airline to reduce it by half where the alternative flight arrives within one hour of the original time.',
      ),
    );
    const or = 'or state in writing the extraordinary circumstances relied on and the measures taken to avoid them.';
    main.asks.push(
      f.fareKobo !== undefined && !half
        ? `Pay compensation of at least ${naira(shareOf(f.fareKobo, 250))}, which is 25 per cent of my fare of ${naira(f.fareKobo)}, ${or}`
        : `Pay the compensation provided for in Clause 19.8.1.1(a), ${or}`,
    );
  } else if (pays === 'check') {
    rules.push(
      'Clause 19.7.1.1(c) provides for compensation unless passengers are informed of a cancellation at least 24 hours before the scheduled departure. Under Clause 19.7.1.4, it is for the airline to prove whether and when they were informed.',
    );
    asks.push('Confirm when, and how, passengers were informed of the cancellation, and whether compensation applies.');
  }
  if (cancelled && pays !== 'now') asks.push('Provide a written explanation for the cancellation.');
  if (cancelled && waiting && !d.want) {
    rules.push('Clause 19.7.1.2 requires an explanation of possible alternative transport.');
    asks.push('Explain the alternative transport available to me.');
  }

  // 19.6.1.1(d) is in one NCAA text and not the other, so a letter asks about it and does not claim it.
  const disputed = !!card(r, 'long_delay');
  if (disputed) {
    rules.push(
      "The published texts of Part 19 differ on compensation for a delay of more than six hours. NCAA's text of April 2023 (Amendment 4) includes Clause 19.6.1.1(d), which provides for it. The Official Gazette copy of 19 September 2023 does not print that clause. I raise this as a question, and do not assert that compensation is payable.",
    );
    asks.push(DISPUTED);
  }
  if (asks.length + main.asks.length === 0)
    asks.push('Confirm in writing the status of this flight and the reason for any change to it.');

  const base = { also, rules: [...main.rules, ...rules], asks: [...main.asks, ...asks] };
  const reroute = choice === 'next' || choice === 'later';
  if (pays === 'now') {
    const also = choice === 'money' ? 'a refund and ' : reroute ? 're-routing and ' : '';
    return {
      ...base,
      kind: 'compensation',
      title: `Request for ${choice === 'money' ? 'Refund and ' : reroute ? 'Re-routing and ' : ''}Compensation after ${Event}`,
      purpose: `to request ${also}compensation`,
      why: also
        ? `You asked for ${also.replace(' and ', '')}, and you were told less than 24 hours ahead. These are two separate requests.`
        : 'You were told less than 24 hours before departure.',
    };
  }
  if (choice) {
    const name = reroute ? 'Re-routing' : 'Refund';
    const said = reroute ? 're-routing' : 'a refund';
    return {
      ...base,
      kind: reroute ? 'reroute' : 'refund',
      title: later
        ? `Conditional Request for ${name} after Announced Flight Delay`
        : `Request for ${name} after ${Event}`,
      purpose: `to request ${said}${later ? ' if the delay goes beyond three hours' : ''}`,
      why: later
        ? 'The choice opens after three hours, so the request depends on the flight not leaving before then.'
        : 'It asks for the option you chose.',
    };
  }
  if (waiting && asks.some((a) => a.endsWith('while I wait.')))
    return {
      ...base,
      kind: 'assistance',
      title: `Request for Assistance ${cancelled ? 'after' : 'during'} ${Event}`,
      purpose: 'to request assistance while I wait',
      why: 'You are still waiting, and the rules provide for assistance now.',
    };
  // A missed reason in a short delay is a question to ask, not yet a complaint to make.
  if (missed.length > 0 && (cancelled || r.late > 30))
    return {
      ...base,
      kind: 'complaint',
      title: `Formal Complaint about ${Event}`,
      purpose: `to make a formal complaint about the ${event}`,
      why: `You said you did not get ${list(missed, 'or')}.`,
    };
  if (disputed)
    return {
      ...base,
      kind: 'explanation',
      title: `Request for Explanation of ${Event} and Position on Compensation`,
      purpose: `to request a written explanation for the ${event}`,
      why: "NCAA's texts differ on compensation here, so the letter asks and does not claim it.",
    };
  if (card(r, 'reason') && d.gotReason === 'yes')
    return {
      ...base,
      kind: 'explanation',
      title: 'Request for Written Confirmation of the Reason for Flight Delay',
      purpose: 'to request written confirmation of the reason for the delay',
      why: 'You were told why, and nothing here shows a missed duty. The letter only asks for the reason in writing.',
    };
  return {
    ...base,
    kind: 'explanation',
    title: `Request for Explanation of ${Event}`,
    purpose: `to request a written explanation for the ${event}`,
    why:
      missed.length > 0
        ? 'The flight left within the 30 minutes allowed for giving a reason, so this asks and does not accuse.'
        : 'Nothing you entered shows a missed duty, so this asks and does not accuse.',
  };
}
const DISPUTED =
  'State whether it accepts that Clause 19.6.1.1(d) applies to this delay and, if it relies on extraordinary circumstances under Clause 19.6.1.2, what they were.';

function provisions(rules: string[]): string {
  if (rules.length === 0) return '';
  if (rules.length > 1) return `I refer to the following points under ${LAW}.\n\n${numbered(rules)}`;
  return `I refer to ${LAW}. ${rules[0]}`;
}
const identity = (d: Details) =>
  block(
    d.reference.trim() && `Booking reference: ${d.reference.trim()}`,
    d.flightNumber.trim() && `Flight number: ${d.flightNumber.trim()}`,
  );
const recipient = (f: Facts, d: Details) =>
  block('The Designated Complaints Officer', f.airline, d.airlineEmail.trim());
const closing = (d: Details) =>
  pages('Thank you for your attention to this matter.', 'Yours faithfully,', block(d.name.trim(), d.contact.trim()));
const answerTo = (d: Details) =>
  d.contact.trim() ? `Please send your written response to ${d.contact.trim()}.` : 'Please respond in writing.';

/** The first letter to the airline. */
export function airlineDoc(f: Facts, r: Result, d: Details, now: Minute, isSample = false): Doc {
  const waiting = stillWaiting(f, r, now);
  const c = caseFor(f, r, d, waiting);
  const subject = `${c.title}: ${f.from} to ${f.to}, ${letterDay(f.scheduled)}`;
  return {
    kind: c.kind,
    title: c.title,
    why: r.scope === 'out' ? 'Part 19 may not cover this ticket, so the letter only asks for an answer.' : c.why,
    subject,
    text: pages(
      isSample && SAMPLE_LINE,
      letterDate(now),
      recipient(f, d),
      block(`Subject: ${subject}`, identity(d)),
      'Dear Complaints Officer,',
      `I am writing about my ${flightOn(f)}, ${c.purpose}.`,
      join(booked(f), account(f, r, waiting), c.also),
      provisions(c.rules),
      c.asks.length === 1
        ? `I would be grateful if ${f.airline} would ${lower(c.asks[0]!)}`
        : `I would be grateful if ${f.airline} would:\n\n${numbered(c.asks)}`,
      answerTo(d),
      `Should this matter remain unresolved, I may refer it to the ${AUTHORITY} under Clauses 19.22.1.1 and 19.24.1.3.`,
      closing(d),
    ),
  };
}
export const airlineLetter = (f: Facts, r: Result, d: Details, now: Minute, isSample = false) =>
  airlineDoc(f, r, d, now, isSample).text;

function reply(f: Facts, d: Details): string {
  if (d.sent === 'waiting' || d.reply === 'none') return 'I have not received a reply.';
  if (d.reply === 'answered') return `${f.airline} has replied, but the matter remains unresolved.`;
  return 'The matter remains unresolved.';
}

/**
 * A second letter, once the first has gone. `written` is when the first was written and `now` is today.
 * When the passenger changed the first letter, its requests are pointed to, not repeated from the draft.
 */
export function followUpDoc(
  f: Facts,
  r: Result,
  d: Details,
  written: Minute,
  now: Minute,
  edited = false,
  isSample = false,
): Doc | null {
  if (!canFollowUp(d, now)) return null;
  const sent = sentDay(d, now)!;
  const asks = caseFor(f, r, d, stillWaiting(f, r, written)).asks.filter((a) => !a.endsWith('while I wait.'));
  const title = `Follow-up to My Letter of ${letterDay(sent)}`;
  const subject = `${title}: ${f.from} to ${f.to}, ${letterDay(f.scheduled)}`;
  const overdue =
    d.want === 'money' && refundCard(r)?.state === 'now' && f.payment === 'non_cash' && now - sent > 15 * DAY;
  return {
    kind: 'follow_up',
    title,
    why: 'Your first letter has gone and the matter is still open. It sets no deadline for a reply, because the clauses quoted here give none.',
    subject,
    text: pages(
      isSample && SAMPLE_LINE,
      letterDate(now),
      recipient(f, d),
      block(`Subject: ${subject}`, identity(d)),
      'Dear Complaints Officer,',
      `I refer to my letter of ${letterDate(sent)} about my ${flightOn(f)}. ${reply(f, d)}`,
      edited || asks.length === 0
        ? 'My requests are set out in that letter, and I attach a copy.'
        : `In that letter, I asked ${f.airline} to:\n\n${numbered(asks)}`,
      overdue &&
        'More than 14 days have passed since I asked for the refund. For a ticket not paid for in cash, Clause 19.9.1.1(a) requires reimbursement within 14 days.',
      'I would be grateful for a written response to each point, with the date by which any outstanding step will be completed.',
      answerTo(d),
      `If the matter remains unresolved, I may lodge a complaint with the ${AUTHORITY} under Clauses 19.22.1.1 and 19.24.1.3.`,
      closing(d),
    ),
  };
}

/** The complaint to NCAA. A draft until the airline has been told and the passenger says it is not resolved. */
export function complaintDoc(
  f: Facts,
  r: Result,
  d: Details,
  now: Minute,
  attached: string[] = [],
  isSample = false,
): Doc {
  const c = caseFor(f, r, d, false);
  const sent = sentDay(d, now);
  const ready = readyToFile(d, now);
  const title = `Passenger Complaint against ${f.airline}`;
  const subject = `${title}: ${f.from} to ${f.to}, ${letterDay(f.scheduled)}`;
  const asks = [
    'Investigate this complaint under Clause 19.25.1.1.',
    // The disputed clause is put to the Authority itself, not passed on as a question for the airline.
    ...c.asks.filter((a) => a !== DISPUTED).map((a) => `Require ${f.airline} to ${lower(a)}`),
    ...some(!!card(r, 'long_delay') && 'State whether Clause 19.6.1.1(d) applies to this delay.'),
    'Issue any directive it considers appropriate under Clause 19.27.1.1(k).',
  ];
  return {
    kind: 'ncaa',
    title,
    why: ready
      ? 'The airline has had your letter and the matter is not resolved.'
      : 'It stays a draft until the airline has had your letter and the matter is not resolved.',
    subject,
    text: pages(
      isSample && SAMPLE_LINE,
      !ready && !isSample && DRAFT_LINE,
      letterDate(now),
      block('Consumer Protection Directorate', AUTHORITY),
      `Subject: ${subject}`,
      'Dear Sir or Madam,',
      `I wish to lodge a complaint under Clauses 19.22.1.1 and 19.24.1.3 of ${LAW} about my ${flightOn(f)}.`,
      block(
        d.name.trim() && `Passenger: ${d.name.trim()}`,
        `Airline: ${f.airline}`,
        `Route: ${f.from} to ${f.to}`,
        `Scheduled departure: ${letterDate(f.scheduled)}, ${hhmm(f.scheduled)} WAT`,
        identity(d),
      ),
      join(booked(f), account(f, r, false), c.also),
      sent === null
        ? '[Write to the airline first. The date of your letter goes here.]'
        : join(`I wrote to ${f.airline} on ${letterDate(sent)}.`, d.sent !== 'resolved' && reply(f, d)),
      c.rules.length > 0 && `I refer to the following points under Part 19.\n\n${numbered(c.rules)}`,
      `I respectfully ask the Authority to:\n\n${numbered(asks)}`,
      attached.length > 0 && `As Clause 19.24.1.4 requires, I enclose ${list(attached, 'and')}.`,
      closing(d),
    ),
  };
}
export const ncaaComplaint = (
  f: Facts,
  r: Result,
  d: Details,
  now: Minute,
  attached: string[] = [],
  isSample = false,
) => complaintDoc(f, r, d, now, attached, isSample).text;

/** The subject a text carries after the passenger's edits, so an email goes out under the same one. */
export const subjectIn = (text: string) => /^Subject: *(\S.*)$/m.exec(text)?.[1]?.trim();

/** Every clause a text cites, with its record. One with no record was typed by hand and is not vouched for. */
export const citedIn = (text: string): { cited: string; record: Clause | undefined }[] =>
  [...new Set(text.match(CLAUSE_PATTERN))].map((cited) => ({ cited, record: findClause(cited) }));

/** Facts that would make the letter easier to act on. None is needed to write it. */
export function missingFacts(f: Facts, r: Result, d: Details): string[] {
  const paid = (refundCard(r) && d.want === 'money') || card(r, 'c_compensation')?.state === 'now';
  return some(
    !d.flightNumber.trim() && 'your flight number',
    !d.reference.trim() && 'your booking reference',
    !!card(r, 'reason') && d.gotReason === 'yes' && !d.reasonAt && 'the time you were given the reason',
    paid && f.fareKobo === undefined && 'the fare',
  );
}

export const checklist = [
  { short: 'my ticket', text: 'A copy of your ticket.', clause: '19.24.1.4(a)(1)' },
  { short: 'my letter to the airline', text: 'A copy of your letter to the airline.', clause: '19.24.1.4(a)(2)' },
  { short: "the airline's reply", text: 'Any reply from the airline.', clause: '19.24.1.4(a)(3)' },
  {
    short: 'other documents',
    text: "Anything else that helps: your boarding pass, the airline's SMS or email about the new time, receipts.",
    clause: '19.24.1.4(a)(4)',
  },
];
