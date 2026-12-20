import { stamp, unstamp } from './time';
import { OUTSIDE, type Facts, type Payment } from '../rules/engine';
import { sampleFacts } from '../data/sample';

/**
 * A result link carries flight facts. Never the fare, never a name. A shared link also drops how the
 * ticket was paid for and what kind it is, which are the passenger's own business.
 */
export function toQuery(f: Facts, isSample = false, shared = false): string {
  const q = new URLSearchParams({
    e: f.event,
    a: f.airline,
    f: f.from,
    t: f.to,
    s: stamp(f.scheduled),
  });
  if (f.event === 'delay' && f.status) q.set('st', f.status);
  if (f.status === 'new_time' && f.newTime !== undefined) q.set('n', stamp(f.newTime));
  if (f.status === 'new_time' && f.previousTime !== undefined) q.set('pn', stamp(f.previousTime));
  if (f.status === 'left' && f.leftAt !== undefined) q.set('l', stamp(f.leftAt));
  if (f.seenAt !== undefined) q.set('o', stamp(f.seenAt));
  if (f.event === 'cancellation' && f.wait) q.set('wt', f.wait);
  if (typeof f.toldAt === 'number') q.set('told', stamp(f.toldAt));
  if (f.airportClosed) q.set('c', '1');
  if (f.rerouted) q.set('r', f.rerouted);
  if (f.arrivedWithinOneHour) q.set('w', f.arrivedWithinOneHour);
  if (f.arrivesLate) q.set('al', f.arrivesLate);
  if (!shared) {
    if (f.payment !== 'not_sure') q.set('p', f.payment);
    if (f.travelled) q.set('tv', f.travelled);
    if (f.booking) q.set('b', f.booking);
    if (f.checkedIn) q.set('i', f.checkedIn);
    if (f.ticket) q.set('k', f.ticket);
  }
  if (isSample) q.set('sample', '1');
  return q.toString();
}

const pick = <T extends string>(v: string | null, options: readonly T[]): T | undefined => options.find((o) => o === v);

/** Still the reported flight? Then its clock stays where the report left it. */
export const isSampleFlight = (f: Partial<Facts>) =>
  f.airline === sampleFacts.airline &&
  f.from === sampleFacts.from &&
  f.to === sampleFacts.to &&
  f.scheduled === sampleFacts.scheduled;

export interface ReadLink {
  /** Null when the link lacks something the result needs. */
  facts: Facts | null;
  partial: Partial<Facts>;
  isSample: boolean;
}

export function fromQuery(search: string): ReadLink {
  const q = new URLSearchParams(search);
  const text = (k: string) => (q.get(k) ?? '').trim().slice(0, 60) || undefined;
  const maybe = ['yes', 'no', 'not_yet'] as const;
  const known = ['yes', 'no', 'not_sure'] as const;
  const partial: Partial<Facts> = {
    event: pick(q.get('e'), ['delay', 'cancellation'] as const),
    airline: text('a'),
    from: text('f'),
    to: text('t'),
    scheduled: unstamp(q.get('s')) ?? undefined,
    status: pick(q.get('st'), ['waiting', 'new_time', 'left'] as const),
    newTime: unstamp(q.get('n')) ?? undefined,
    previousTime: unstamp(q.get('pn')) ?? undefined,
    leftAt: unstamp(q.get('l')) ?? undefined,
    seenAt: unstamp(q.get('o')) ?? undefined,
    wait: pick(q.get('wt'), ['still', 'ended', 'none', 'not_sure'] as const),
    toldAt: unstamp(q.get('told')) ?? 'not_sure',
    airportClosed: q.get('c') === '1',
    payment: pick<Payment>(q.get('p'), ['cash', 'non_cash']) ?? 'not_sure',
    rerouted: pick(q.get('r'), maybe),
    arrivedWithinOneHour: pick(q.get('w'), maybe),
    arrivesLate: pick(q.get('al'), known),
    travelled: pick(q.get('tv'), known),
    booking: pick(q.get('b'), known),
    checkedIn: pick(q.get('i'), known),
    ticket: pick(q.get('k'), ['public', 'free', 'not_sure'] as const),
  };
  const isSample = q.get('sample') === '1' && isSampleFlight(partial);
  if (isSample && partial.toldAt === sampleFacts.toldAt) partial.toldApprox = true;

  const { event, airline, from, to, scheduled, status, newTime, leftAt } = partial;
  const ordered = scheduled === undefined || leftAt === undefined || leftAt >= scheduled;
  const place = airline && from && to && from !== to && to !== OUTSIDE && scheduled !== undefined;
  const timing =
    event === 'cancellation' ||
    (event === 'delay' &&
      (status === 'waiting' ||
        (status === 'new_time' && newTime !== undefined) ||
        (status === 'left' && leftAt !== undefined && ordered)));
  return { facts: place && timing ? (partial as Facts) : null, partial, isSample };
}
