import type { Facts, Result } from '../../rules/engine';
import { naira } from '../../rules/wording';
import type { Details } from '../../pack/pack';
import { dayTime, duration, hhmm, letterDay } from '../../lib/time';

/** What a document was written from, in words a passenger can compare. */
export type Basis = Record<string, string>;
export interface Change {
  label: string;
  was: string;
  now: string;
}

const WANT = { '': '', money: 'My money back', next: 'The next flight', later: 'A later flight' };
const SENT = { '': '', not_sent: 'Not sent', waiting: 'Sent', unresolved: 'Not resolved', resolved: 'Resolved' };
const ANSWER = { yes: 'yes', no: 'no', not_sure: 'not sure' };

/** The facts that say which flight this is. A new time for the same departure is not one of them. */
export const flightBasis = (f: Pick<Facts, 'airline' | 'from' | 'to' | 'scheduled'>): Basis => ({
  Airline: f.airline,
  From: f.from,
  To: f.to,
  Date: letterDay(f.scheduled),
  'Scheduled time': hhmm(f.scheduled),
});

const REPLY = { '': '', none: 'None', answered: 'Replied, not settled' };

export function basisOf(f: Facts, r: Result, d: Details, attached: string[], title = ''): Basis {
  const status =
    f.event === 'cancellation'
      ? 'Cancelled'
      : f.status === 'new_time' && f.newTime !== undefined
        ? `Moved to ${dayTime(f.newTime)}`
        : f.status === 'left' && f.leftAt !== undefined
          ? `Left at ${dayTime(f.leftAt)}`
          : 'Delayed';
  return {
    Document: title,
    ...flightBasis(f),
    'What happened': status,
    'When you were told': typeof f.toldAt === 'number' ? dayTime(f.toldAt) : '',
    'Time late': r.late > 0 ? duration(r.late) : '',
    Fare: f.fareKobo === undefined ? '' : naira(f.fareKobo),
    Name: d.name.trim(),
    Contact: d.contact.trim(),
    'Booking reference': d.reference.trim(),
    'Flight number': d.flightNumber.trim(),
    'What you want': WANT[d.want],
    'Reason given': ANSWER[d.gotReason],
    'Reason given at': d.gotReason === 'yes' ? d.reasonAt : '',
    'Notice given': ANSWER[d.gotNotice],
    'Refreshments given': ANSWER[d.gotRefreshments],
    'Calls offered': ANSWER[d.gotCalls],
    'Hotel offered': ANSWER[d.gotHotel],
    'Transport offered': ANSWER[d.gotTransport],
    'Your letter': [SENT[d.sent], d.sentOn].filter(Boolean).join(', '),
    'Their reply': REPLY[d.reply],
    Attachments: attached.join(', '),
  };
}

export const changesIn = (then: Basis, now: Basis): Change[] =>
  Object.keys(now)
    .filter((k) => (then[k] ?? '') !== now[k])
    .map((label) => ({ label, was: then[label] ?? '', now: now[label]! }));

/** Facts that appear in a document word for word, so an old one can be found in edited text. */
const LITERAL = [
  ...['Airline', 'From', 'To', 'Date', 'Scheduled time', 'Fare'],
  ...['Name', 'Contact', 'Booking reference', 'Flight number'],
];
/** Old facts the passenger's own words still state after the facts changed. */
export function leftIn(text: string, changes: Change[], now: Basis): string[] {
  const has = (x: string, y: string) => x.toLowerCase().includes(y.toLowerCase());
  const kept = LITERAL.map((k) => now[k] ?? '').filter(Boolean);
  return changes
    .filter((c) => LITERAL.includes(c.label) && c.was && has(text, c.was) && !kept.some((k) => has(k, c.was)))
    .map((c) => c.was);
}
