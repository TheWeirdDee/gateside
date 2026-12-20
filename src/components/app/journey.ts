import { emptyDetails, type Details } from '../../pack/pack';
import type { Minute } from '../../lib/time';
import { draftFrom, type Draft } from './FlightForm';
import type { Basis } from './review';

/** Text the passenger changed, beside the text it was changed from. */
export interface Edit {
  text: string;
  /** What Gateside had written at the time. When that moves on, the edit is out of date. */
  from: string;
  /** The facts behind that text, so a review can name what changed. */
  basis?: Basis;
}

/**
 * One flight, followed from the form to the claim. Each has its own id, and that id sits in the
 * browser's history entry, so a screen can only ever show the flight it was opened for.
 */
export interface Journey {
  id: string;
  isSample: boolean;
  /** Flight facts as a link query. Never a fare or a name. */
  query: string;
  draft: Draft | null;
  fare?: number | undefined;
  details: Details;
  /** The minute the letter was written. */
  written: Minute | null;
  edits: { letter?: Edit | undefined; followUp?: Edit | undefined; complaint?: Edit | undefined };
  attached: string[];
  /** The passenger asked for the private parts to survive a reload of this tab. */
  keep: boolean;
  /** Private parts that a reload dropped, so the screen can say so. */
  lost: { fare: boolean; claim: boolean };
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const newJourney = (over: Partial<Journey> = {}): Journey => ({
  id: newId(),
  isSample: false,
  query: '',
  draft: null,
  details: emptyDetails,
  written: null,
  edits: {},
  attached: [],
  keep: false,
  lost: { fare: false, claim: false },
  ...over,
});

const typed = (d: Details) => (Object.keys(emptyDetails) as (keyof Details)[]).some((k) => d[k] !== emptyDetails[k]);

/** Something here would be missed if the tab closed. */
export const hasPrivateWork = (j: Journey | undefined) =>
  !!j && !j.isSample && (typed(j.details) || j.written !== null || Object.values(j.edits).some(Boolean));

const blank = draftFrom({}, undefined, 0);
/** The form holds something the passenger put there. The date is filled in for them, so it does not count. */
const started = (d: Draft) => (Object.keys(blank) as (keyof Draft)[]).some((k) => k !== 'date' && d[k] !== blank[k]);

/** Starting again would throw something away, private or not. */
export const hasUnsavedWork = (j: Journey | undefined) =>
  !!j &&
  !j.isSample &&
  (hasPrivateWork(j) || !!j.query || j.fare !== undefined || j.attached.length > 0 || (!!j.draft && started(j.draft)));

/** A reload of this tab would lose something, because it was never stored. */
export const losesOnReload = (j: Journey) =>
  !j.isSample && !j.keep && (hasPrivateWork(j) || j.fare !== undefined || !!j.draft?.fare);

const KEY = 'gateside.tab';

/**
 * What a reload may bring back. sessionStorage belongs to one tab and goes when it closes, so one
 * tab can never reach another's claim. Private parts are left out unless the passenger asked.
 */
export function forTab(j: Journey): Partial<Journey> & { id: string } {
  const { id, isSample, query, keep } = j;
  const draft = j.draft && { ...j.draft, fare: keep ? j.draft.fare : '' };
  if (keep || isSample) return { ...j, draft };
  return {
    id,
    isSample,
    query,
    draft,
    lost: {
      fare: j.lost.fare || j.fare !== undefined || !!j.draft?.fare,
      claim: j.lost.claim || hasPrivateWork(j),
    },
  };
}

export type Journeys = Record<string, Journey>;

export function saveTab(all: Journeys): void {
  try {
    const list = Object.values(all)
      .filter((j) => j.query || j.draft)
      .slice(-8);
    if (list.length > 0) sessionStorage.setItem(KEY, JSON.stringify(list.map(forTab)));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage may be refused. The claim still works for as long as the page stays open.
  }
}

export function readTab(): Journeys {
  try {
    const list = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Partial<Journey>[];
    const out: Journeys = {};
    for (const j of list)
      if (typeof j.id === 'string')
        out[j.id] = newJourney({ ...j, details: { ...emptyDetails, ...j.details } } as Partial<Journey>);
    return out;
  } catch {
    return {};
  }
}
