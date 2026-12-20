import raw from './sample.json';
import { at, hhmm, type Minute } from '../lib/time';
import type { Facts } from '../rules/engine';
import { flightId } from '../flight/id';

const when = (s: string): Minute => at(s.slice(0, 10), s.slice(11));

export const sample = raw;
/** The last minute the reports put a passenger at the airport. What happened after it is not reported. */
export const sampleClock = when(raw.observed);
export const sampleFacts: Facts = {
  event: 'delay',
  airline: raw.airline,
  from: raw.from,
  to: raw.to,
  scheduled: when(raw.scheduled),
  status: 'new_time',
  newTime: when(raw.newTime),
  toldAt: when(raw.toldAt),
  toldApprox: raw.inferred.includes('toldAt'),
  seenAt: sampleClock,
  airportClosed: false,
  payment: 'not_sure',
};
export const SAMPLE_ID = flightId(sampleFacts)!;

/** The reported minute, then two "what if" minutes a visitor can step to. */
export const checkpoints = [
  { at: sampleClock, label: 'As reported', time: hhmm(sampleClock) },
  { at: sampleFacts.scheduled + 181, label: 'If still waiting', time: hhmm(sampleFacts.scheduled + 181) },
  { at: sampleFacts.newTime!, label: 'If still waiting', time: hhmm(sampleFacts.newTime!) },
];
/** True only while nothing has been changed from what the reports say. */
export const asReported = (f: Facts) =>
  f.event === 'delay' &&
  f.status === 'new_time' &&
  f.newTime === sampleFacts.newTime &&
  f.toldAt === sampleFacts.toldAt &&
  f.seenAt === sampleClock;
