import { compact, compactToIso, DAY, hhmm, parse, type Minute } from '../lib/time';
import airlines from '../data/airlines.json';
import cities from '../data/cities.json';

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');

export interface FlightKey {
  airline: string;
  from: string;
  to: string;
  scheduled: Minute;
}

/**
 * The same facts always make the same id, so two passengers land on one page.
 * A name typed under "Other" gets no id: nothing a passenger types can reach a link or the server.
 */
export function flightId(f: FlightKey): string | null {
  if (!airlines.includes(f.airline) || !cities.includes(f.from) || !cities.includes(f.to)) return null;
  const parts = [slug(f.airline), slug(f.from), slug(f.to)];
  return [...parts, compact(f.scheduled), hhmm(f.scheduled).replace(':', '')].join('_');
}

const known = (s: string, list: string[]) => list.find((k) => slug(k) === s);

export function parseFlightId(id: string | null | undefined): FlightKey | null {
  const p = (id ?? '').split('_');
  if (p.length !== 5) return null;
  const [airline, from, to, date, time] = p as [string, string, string, string, string];
  const names = [known(airline, airlines), known(from, cities), known(to, cities)] as const;
  if (!names[0] || !names[1] || !names[2] || from === to) return null;
  if (!/^\d{8}$/.test(date) || !/^\d{4}$/.test(time)) return null;
  const scheduled = parse(compactToIso(date), `${time.slice(0, 2)}:${time.slice(2)}`);
  if (scheduled === null) return null;
  return {
    airline: names[0],
    from: names[1],
    to: names[2],
    scheduled,
  };
}

/** From 14 days before today to 2 days after, by Lagos date. */
export function inWindow(scheduled: Minute, now: Minute): boolean {
  const days = Math.floor(scheduled / DAY) - Math.floor(now / DAY);
  return days >= -14 && days <= 2;
}
