import { evaluate, RULEPACK, type Facts, type RuleId, type State } from '../rules/engine';
import { at, DAY, duration, type Minute } from '../lib/time';

export interface PressInput {
  event: Facts['event'];
  scheduled: string;
  status?: Facts['status'];
  newTime?: string;
  previousTime?: string;
  leftAt?: string;
  toldAt?: string;
  toldApprox?: boolean;
  seenAt?: string;
  wait?: Facts['wait'];
  travelled?: Facts['travelled'];
  /** The minute the row is evaluated at. Never today's clock. */
  asOf: string;
}
export interface Outcome {
  now: RuleId[];
  ahead: RuleId[];
  past: RuleId[];
  check: RuleId[];
  /** True when the six-hour clause that only some NCAA texts print comes into it. */
  differs: boolean;
}
export interface PressRow {
  id: number;
  date: string | null;
  dateNote: string;
  flight: string | null;
  airline: string | null;
  from: string | null;
  to: string | null;
  /** False when the report does not establish that the flight was domestic. */
  domestic: boolean;
  /** observed: someone is reported waiting at a known time. announced: only a new time is known. */
  basis: 'observed' | 'announced' | 'incomplete';
  reported: string;
  /** Why the wait is approximate, when the report gives no exact minute. */
  estimate?: string;
  /** What was reported afterwards. It never goes into the engine. */
  followUp?: string;
  sources: { name: string; url: string }[];
  input: PressInput | null;
  notStated: string[];
  /** Worked out by hand from the clauses before the engine ran. */
  expected: Outcome | null;
  output?: (Outcome & { waited: string; announced: string | null; rulepack: string }) | null;
}

/**
 * Runs one report through the engine. The rules are domestic, so a flight not shown to be domestic is never run. No rule turns on the date, so an unstated one changes nothing.
 */
export function runRow(row: PressRow): NonNullable<PressRow['output']> | null {
  const i = row.input;
  if (!i || !row.domestic || !row.from || !row.to) return null;
  const day = row.date ?? '2026-09-01';
  const when = (s: string): Minute => {
    const next = s.startsWith('+1 ');
    return at(day, next ? s.slice(3) : s) + (next ? DAY : 0);
  };
  const maybe = (s: string | undefined) => (s === undefined ? undefined : when(s));
  const r = evaluate(
    {
      event: i.event,
      airline: row.airline ?? '',
      from: row.from ?? '',
      to: row.to ?? '',
      scheduled: when(i.scheduled),
      status: i.status,
      newTime: maybe(i.newTime),
      previousTime: maybe(i.previousTime),
      leftAt: maybe(i.leftAt),
      toldAt: maybe(i.toldAt) ?? 'not_sure',
      toldApprox: i.toldApprox,
      seenAt: maybe(i.seenAt),
      wait: i.wait,
      travelled: i.travelled,
      airportClosed: false,
      payment: 'not_sure',
    },
    when(i.asOf),
  );
  const ids = (state: State) => r.cards.filter((c) => c.state === state).map((c) => c.id);
  return {
    waited: r.outcomeUnknown ? 'Not known' : duration(r.late),
    announced: r.announced === null ? null : duration(r.announced),
    now: ids('now'),
    ahead: ids('ahead'),
    past: ids('past'),
    check: ids('check'),
    differs: ids('differs').length > 0,
    rulepack: RULEPACK,
  };
}

/** An approximate wait is never shown as an exact one. */
export const waited = (row: PressRow) =>
  row.output ? `${row.estimate ? 'About ' : ''}${row.output.waited}` : 'Not run';

const key = (o: Outcome) =>
  JSON.stringify([o.now, o.ahead, o.past, o.check].map((l) => [...l].sort()).concat([[String(o.differs)] as never]));
export const matches = (row: PressRow) =>
  row.expected === null ? row.output === null : !!row.output && key(row.expected) === key(row.output);
