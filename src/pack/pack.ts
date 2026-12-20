import { card, refundCard, type Card, type Facts, type Known, type Result, type RuleId } from '../rules/engine';
import { naira, shareOf, TEXT } from '../rules/wording';
import { dayTime, duration, hhmm, longDay, parse, shortDay, timeFrom, type Minute } from '../lib/time';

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
  gotNotice: Answer;
  gotRefreshments: Answer;
  gotCalls: Answer;
  gotHotel: Answer;
  gotTransport: Answer;
  airlineEmail: string;
  sent: Sent;
  /** The day the passenger says they sent the letter, yyyy-mm-dd. */
  sentOn: string;
}

export const emptyDetails: Details = {
  name: '',
  reference: '',
  flightNumber: '',
  contact: '',
  want: '',
  gotReason: 'not_sure',
  gotNotice: 'not_sure',
  gotRefreshments: 'not_sure',
  gotCalls: 'not_sure',
  gotHotel: 'not_sure',
  gotTransport: 'not_sure',
  airlineEmail: '',
  sent: '',
  sentOn: '',
};

export const sampleDetails = {
  name: 'Sample Passenger',
  reference: 'SAMPLE',
  contact: 'sample contact, not real',
  want: 'money',
} as const;

export const SUBJECT = 'CLAIM UNDER PART 19, NIGERIA CIVIL AVIATION AUTHORITY REGULATIONS 2023';
export const SAMPLE_LINE = 'SAMPLE FOR LEARNING. NOT A REAL CLAIM. DO NOT SEND.';

/** The day the letter went, once the passenger has given one that is not in the future. */
export function sentDay(d: Details, now: Minute): Minute | null {
  const day = d.sent === '' || d.sent === 'not_sent' ? null : parse(d.sentOn, '00:00');
  return day !== null && day <= now ? day : null;
}
/** NCAA takes a complaint once the airline has been told and the matter is not resolved (19.24.1.3). */
export const readyToFile = (d: Details, now: Minute) => d.sent === 'unresolved' && sentDay(d, now) !== null;

type Voice = 'airline' | 'authority';
type Part = string | false | undefined;

const join = (...parts: Part[]) => parts.filter(Boolean).join(' ');
const block = (...lines: Part[]) => lines.filter(Boolean).join('\n');
const pages = (...parts: Part[]) => parts.filter(Boolean).join('\n\n');
const numbered = (items: string[]) => items.map((t, i) => `${i + 1}. ${t}`).join('\n');
const about = (f: Facts) => (f.toldApprox ? 'about ' : '');

function status(f: Facts, r: Result, voice: Voice): string {
  const who = voice === 'airline' ? 'You' : 'The airline';
  const waited =
    r.late > 0 &&
    !r.outcomeUnknown &&
    `At ${hhmm(r.end)} on ${longDay(r.end)} I was still waiting, ${duration(r.late)} after that time.`;
  if (f.event === 'cancellation') {
    return join(
      `${who} cancelled it.`,
      typeof f.toldAt === 'number' && `I was told at ${about(f)}${hhmm(f.toldAt)} on ${longDay(f.toldAt)}.`,
      waited && waited.replace('that time', 'the scheduled departure'),
    );
  }
  const due = `It was due to leave at ${hhmm(f.scheduled)}.`;
  if (r.announced !== null) {
    const way = r.announced < 0 ? 'earlier' : 'later';
    return join(
      due,
      typeof f.toldAt === 'number' &&
        `At ${about(f)}${hhmm(f.toldAt)} on ${longDay(f.toldAt)} I was told of a new time.`,
      `${who} moved it to ${timeFrom(f.newTime!, f.scheduled)}, ${duration(r.announced)} ${way}.`,
      waited && waited.replace('that time', 'the scheduled time'),
    );
  }
  if (f.status === 'left' && f.leftAt !== undefined) {
    const left = `${due} It left at ${timeFrom(f.leftAt, f.scheduled)}`;
    return r.late > 0 ? `${left}, ${duration(r.late)} late.` : `${left}.`;
  }
  return join(due, waited && waited.replace('that time', 'the scheduled time'));
}

const ORDER: RuleId[] = [
  'reason',
  'notice',
  'c_notice',
  'refreshments',
  'refund_or_reroute',
  'hotel',
  'schedule_change',
  'c_refund_or_reroute',
  'c_compensation',
  'c_explanation',
];

/** One sentence per rule. The complaint says the same things with "the airline" for "you". */
function sentence(c: Card, f: Facts, d: Details, voice: Voice): string[] {
  const s = f.scheduled;
  const letter = voice === 'airline';
  const ahead = c.state === 'ahead';
  const got = (a: Answer, yes: string, no: string) => !ahead && (a === 'yes' ? yes : a === 'no' ? no : undefined);
  const care = f.event === 'cancellation' ? 'Clause 19.7.1.1(a) and' : 'Clause';
  const from = timeFrom(s + 120, s);
  switch (c.id) {
    case 'reason':
      return [
        join(
          `Clause 19.6.1.1: the reason for the delay within 30 minutes after the scheduled departure time, that is by ${timeFrom(s + 30, s)}.`,
          got(d.gotReason, 'I was given a reason in that time.', 'I was given no reason in that time.'),
        ),
      ];
    case 'notice':
    case 'c_notice':
      return [
        join(
          'Clause 19.17.1.2: a written notice setting out the procedures for compensation and assistance.',
          got(d.gotNotice, 'I received one.', 'I received none.'),
        ),
      ];
    case 'refreshments':
      return [
        join(
          `${care} 19.6.1.1(a): after two hours, refreshments and two telephone calls, SMS or emails, as set out in 19.10.1.1(a) and 19.10.1.2. This applies from ${from}.`,
          got(d.gotRefreshments, 'I received refreshments.', 'I received no refreshments.'),
          got(d.gotCalls, 'I was offered calls or messages.', 'I was offered no calls or messages.'),
        ),
      ];
    case 'refund_or_reroute':
      return [
        `Clause 19.6.1.1(b): beyond three hours, reimbursement or re-routing as set out in 19.9.1.1. This applies after ${timeFrom(s + 180, s)}.`,
      ];
    case 'hotel':
      return [
        join(
          `${care} 19.6.1.1(c): hotel accommodation and transport, because ${c.when === TEXT.airportClosed ? 'the airport was closed' : 'the delay runs beyond 10pm'}.`,
          got(d.gotHotel, 'I was offered a hotel.', 'I was offered no hotel.'),
          got(d.gotTransport, 'I was offered transport.', 'I was offered no transport.'),
        ),
      ];
    case 'schedule_change':
      return [
        join(
          `Clause 19.6.4.1(a): notice of a significant change not later than 12 hours before the scheduled time of departure, that is by ${dayTime(s - 720)}.`,
          typeof f.toldAt === 'number' && `I was told at ${about(f)}${hhmm(f.toldAt)} on ${shortDay(f.toldAt)}.`,
        ),
      ];
    case 'c_refund_or_reroute':
      return ['Clause 19.7.1.1(b): reimbursement or re-routing as set out in 19.9.1.1.'];
    case 'c_compensation': {
      const extraordinary = letter
        ? 'Clause 19.7.1.3: if you rely on extraordinary circumstances, state them and the measures you took.'
        : 'Clause 19.7.1.3: if the airline relies on extraordinary circumstances, it is for the airline to prove them.';
      if (c.state === 'check')
        return [
          `Clause 19.7.1.1(c): compensation under 19.8.1.1(a) unless I was told at least twenty-four hours before departure. Clause 19.7.1.4 puts on ${letter ? 'you' : 'the airline'} the burden of proving whether and when I was told.`,
          extraordinary,
        ];
      return [
        join(
          'Clause 19.7.1.1(c): compensation under 19.8.1.1(a) of at least 25 per cent of the fare, because I was not told at least twenty-four hours before the scheduled time of departure. Clause 19.8.1.3 requires payment in cash, by bank transfer, bank order or cheque unless I sign for a voucher.',
          f.fareKobo !== undefined && `25 per cent of ${naira(f.fareKobo)} is ${naira(shareOf(f.fareKobo, 250))}.`,
        ),
        extraordinary,
      ];
    }
    case 'c_explanation':
      return ['Clause 19.7.1.2: an explanation of possible alternative transport.'];
    case 'long_delay':
      return [];
  }
}

function duties(f: Facts, r: Result, d: Details, voice: Voice, states: Card['state'][]): string[] {
  return ORDER.flatMap((id) => {
    const c = card(r, id);
    if (!c) return [];
    // An unsettled duty goes in only where its sentence says what it turns on.
    if (c.state === 'check' && id !== 'c_compensation') return [];
    const state = c.state === 'check' ? 'now' : c.state;
    return states.includes(state) ? sentence(c, f, d, voice) : [];
  });
}

/** 19.6.1.1(d) is in one NCAA text and not the other, so the letter asks and does not assert. */
const longDelay = (r: Result, voice: Voice) =>
  card(r, 'long_delay') &&
  (voice === 'airline'
    ? "NCAA's Part 19 text of April 2023 (Amendment 4) has clause 19.6.1.1(d): compensation under 19.8.1.1(a) when the expected departure is more than six hours after the time previously announced. The Gazette copy of 19 September 2023 does not print it. Tell me whether you accept that it applies here. If you rely on extraordinary circumstances (19.6.1.2), state them and the measures you took."
    : "NCAA's Part 19 text of April 2023 (Amendment 4) has clause 19.6.1.1(d): compensation under 19.8.1.1(a) when the expected departure is more than six hours after the time previously announced. The Gazette copy of 19 September 2023 does not print it. I ask the Authority to say whether it applies here.");

function asks(f: Facts, r: Result, d: Details): string[] {
  const out: string[] = [];
  const refund = refundCard(r);
  if (refund && refund.state !== 'check' && d.want) {
    const unless =
      refund.state === 'ahead' ? `If the flight has not left by ${timeFrom(f.scheduled + 180, f.scheduled)}: ` : '';
    const say = (t: string) => out.push(unless ? unless + t.charAt(0).toLowerCase() + t.slice(1) : t);
    if (d.want === 'money') {
      say(
        join(
          f.fareKobo !== undefined
            ? `Reimburse the unused part of my ticket, for which I paid ${naira(f.fareKobo)}, under 19.9.1.1(a).`
            : 'Reimburse the full cost of the unused part of my ticket under 19.9.1.1(a).',
          f.payment === 'cash' && 'I paid in cash, so reimbursement is due immediately.',
          f.payment === 'non_cash' && 'I did not pay in cash, so reimbursement is due within 14 days.',
        ),
      );
    } else if (d.want === 'next') say(`Re-route me to ${f.to} at the earliest opportunity under 19.9.1.1(b).`);
    else say(`Re-route me to ${f.to} on a later date of my choice under 19.9.1.1(c).`);
  }
  if (card(r, 'c_compensation')?.state === 'now') {
    out.push(
      f.fareKobo !== undefined
        ? `Pay compensation of at least ${naira(shareOf(f.fareKobo, 250))} under 19.8.1.1(a).`
        : 'Pay compensation of at least 25 per cent of my fare under 19.8.1.1(a).',
    );
  }
  return out;
}

const booked = (f: Facts) =>
  join(
    f.booking === 'yes' && 'I had a confirmed booking on this flight.',
    f.event === 'delay' && f.checkedIn === 'yes' && 'I checked in on time.',
  );
const flightLine = (f: Facts, d: Details) =>
  `${f.from} to ${f.to}${d.flightNumber.trim() && `, flight ${d.flightNumber.trim()}`}, scheduled ${longDay(f.scheduled)} at ${hhmm(f.scheduled)}`;

export function airlineLetter(f: Facts, r: Result, d: Details, now: Minute, isSample = false): string {
  const due = duties(f, r, d, 'airline', ['now', 'past']);
  const ahead = duties(f, r, d, 'airline', ['ahead']);
  const ask = [...asks(f, r, d), `Reply in writing${d.contact.trim() && ` to ${d.contact.trim()}`}.`];
  return pages(
    isSample && SAMPLE_LINE,
    longDay(now),
    block(`To: The designated complaints officer, ${f.airline}`, d.airlineEmail.trim()),
    block(
      SUBJECT,
      `${f.airline}, ${flightLine(f, d)}`,
      d.reference.trim() && `Booking reference: ${d.reference.trim()}`,
    ),
    booked(f),
    status(f, r, 'airline'),
    due.length > 0 && 'Part 19 puts these duties on you.',
    numbered(due),
    ahead.length > 0 && 'If I am still waiting at these times, Part 19 also requires:',
    numbered(ahead),
    longDelay(r, 'airline'),
    'What I ask.',
    numbered(ask),
    'Clause 19.19.1.1 says these obligations cannot be limited or waived by the contract of carriage.',
    'If this is not settled, I will complain to the Nigeria Civil Aviation Authority under clauses 19.22.1.1 and 19.24.1.3 and attach this letter.',
    block(d.name.trim(), d.contact.trim()),
  );
}

export function ncaaComplaint(
  f: Facts,
  r: Result,
  d: Details,
  now: Minute,
  attached: string[] = [],
  isSample = false,
): string {
  const due = duties(f, r, d, 'authority', ['now', 'past']);
  const ahead = duties(f, r, d, 'authority', ['ahead']);
  const directed = asks(f, r, d).map((a) => `Direct the airline to act on this request: ${a}`);
  const sent = sentDay(d, now);
  const ready = readyToFile(d, now);
  return pages(
    isSample && SAMPLE_LINE,
    !ready && !isSample && 'DRAFT. NOT READY TO FILE.',
    block(
      'COMPLAINT UNDER PART 19, NIGERIA CIVIL AVIATION AUTHORITY REGULATIONS 2023',
      'Clauses 19.22.1.1 and 19.24.1.3',
    ),
    block(
      `Airline: ${f.airline}`,
      `Flight: ${flightLine(f, d)}`,
      d.reference.trim() && `Booking reference or ticket number: ${d.reference.trim()}`,
    ),
    booked(f),
    status(f, r, 'authority'),
    sent === null
      ? '[Add the date you wrote to the airline, and what it did.]'
      : join(
          `I wrote to the airline on ${longDay(sent)}.`,
          d.sent === 'unresolved' ? 'The matter is not resolved.' : '[Add what the airline did.]',
        ),
    due.length > 0 && 'The duties in Part 19 that applied:',
    numbered(due),
    ahead.length > 0 && 'The duties that apply at these times if the wait went on:',
    numbered(ahead),
    longDelay(r, 'authority'),
    'What I ask the Authority to do:',
    numbered([
      'Investigate this complaint under clause 19.25.1.1.',
      ...directed,
      'Make any directive for compensation or restitution it sees fit under clause 19.27.1.1(k).',
    ]),
    attached.length > 0
      ? `Attached under clause 19.24.1.4: ${attached.join('; ')}.`
      : '[List what you attach. Clause 19.24.1.4 asks for the ticket and your letter to the airline.]',
    block(d.name.trim(), d.contact.trim()),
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
