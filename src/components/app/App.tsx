import { useEffect, useReducer, useRef, useState } from 'react';
import type { Facts } from '../../rules/engine';
import { TEXT } from '../../rules/wording';
import { flightId, parseFlightId } from '../../flight/id';
import { fromQuery, isSampleFlight, toQuery } from '../../lib/link';
import { copy, dropOldPerson, lastFlight, leaving, share } from '../../lib/browser';
import { dayTime, lagosNow, parse, stamp, type Minute } from '../../lib/time';
import { SAMPLE_ID, sampleClock, sampleFacts } from '../../data/sample';
import { emptyDetails } from '../../pack/pack';
import { AppHeader } from './AppHeader';
import { draftFrom, FlightForm, type Draft } from './FlightForm';
import { FlightScreen } from './FlightScreen';
import {
  hasPrivateWork,
  hasUnsavedWork,
  losesOnReload,
  newJourney,
  readTab,
  saveTab,
  type Journey,
  type Journeys,
} from './journey';
import { PackScreen } from './PackScreen';
import { ResultScreen, WrongDate } from './ResultScreen';
import { changesIn, flightBasis } from './review';
import { SampleScreen } from './SampleScreen';
import { Ask, Changed, Title } from './parts';

export type Screen = 'check' | 'pack' | 'flight' | 'sample';
/** Finer than the address: one address can hold two steps. */
type Step = 'form' | 'edit' | 'result' | 'details' | 'documents' | 'flight' | 'sample';

const TITLES: Record<Step, string> = {
  form: 'Check your flight',
  edit: 'Edit your flight',
  result: 'What may apply',
  details: 'Details for your letter',
  documents: 'Your claim',
  flight: 'Shared flight page',
  sample: 'A reported delay',
};
const PATH: Record<Step, Screen> = {
  form: 'check',
  edit: 'check',
  result: 'check',
  details: 'pack',
  documents: 'pack',
  flight: 'flight',
  sample: 'sample',
};
const BUILD_DAY = parse(import.meta.env.PUBLIC_BUILD_DATE ?? '', '00:00') ?? 0;

/** What each history entry remembers: whose flight it shows, and the step before it. */
interface Entry {
  j?: string;
  step?: Step;
  prev?: Step | undefined;
}
interface Place extends Entry {
  screen: Screen;
  search: string;
}
const here = (): Place => {
  const name = location.pathname.replace(/^\/|(\.html)?\/?$/g, '');
  const screen = (['check', 'pack', 'flight', 'sample'] as const).find((s) => s === name) ?? 'check';
  return { ...(history.state as Entry | null), screen, search: location.search };
};
const sameFlight = (a: Partial<Facts>, b: Partial<Facts>) =>
  a.airline === b.airline && a.from === b.from && a.to === b.to && a.scheduled === b.scheduled;

/**
 * One app behind four addresses. Each flight is a journey with its own id, and the id travels in the
 * browser's history entry. Nothing a screen shows is read from storage that other tabs share.
 */
export default function App({ start }: { start: Screen }) {
  const [place, setPlace] = useState<Place>({ screen: start, search: '' });
  const [now, setNow] = useState<Minute | null>(null);
  const [toast, setToast] = useState('');
  const [resume, setResume] = useState<string | null>(null);
  const store = useRef<Journeys>({});
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [asking, setAsking] = useState(false);
  /** A flight form sent in for a claim that was about another flight. The passenger says which it is. */
  const [swap, setSwap] = useState<{ base: Journey; facts: Facts; draft: Draft } | null>(null);

  const put = (j: Journey) => {
    store.current = { ...store.current, [j.id]: j };
    saveTab(store.current);
    redraw();
  };

  /** A check always belongs to a journey. One opened from a bare address, or from nowhere, gets its own. */
  const adopt = (id: string | undefined, search: string): string => {
    if (id && store.current[id]) return id;
    const read = fromQuery(search);
    const j = newJourney({
      isSample: read.isSample,
      query: read.facts ? toQuery(read.facts, read.isSample) : '',
      draft: search ? draftFrom(read.partial, undefined, lagosNow()) : null,
    });
    store.current = { ...store.current, [j.id]: j };
    if (j.query) saveTab(store.current);
    return j.id;
  };

  useEffect(() => {
    const tick = () => setNow(lagosNow());
    const sync = () => {
      const p = here();
      const j = p.screen === 'check' ? adopt(p.j, p.search) : p.j;
      if (j !== p.j) history.replaceState({ j, step: p.step, prev: p.prev }, '');
      setPlace({ ...p, j });
      setAsking(false);
      setSwap(null);
    };
    dropOldPerson();
    store.current = readTab();
    setResume(lastFlight.read());
    tick();
    sync();
    const timer = setInterval(tick, 1000);
    const warn = (e: BeforeUnloadEvent) => {
      if (!leaving.quietly && Object.values(store.current).some(losesOnReload)) e.preventDefault();
    };
    addEventListener('popstate', sync);
    addEventListener('beforeunload', warn);
    return () => {
      clearInterval(timer);
      removeEventListener('popstate', sync);
      removeEventListener('beforeunload', warn);
    };
  }, []);

  const j = place.j ? store.current[place.j] : undefined;
  const read = fromQuery(place.screen === 'pack' ? (j?.query ?? '') : place.search);
  const step: Step =
    place.screen === 'sample' || place.screen === 'flight'
      ? place.screen
      : place.screen === 'pack'
        ? place.step === 'documents' && j?.written != null
          ? 'documents'
          : 'details'
        : read.facts
          ? 'result'
          : place.step === 'edit'
            ? 'edit'
            : 'form';

  useEffect(() => {
    if (now !== null) document.documentElement.classList.remove('opening');
  }, [now]);
  useEffect(() => {
    document.title = `${TITLES[step]} | Gateside`;
  }, [step]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const go = (to: Step, id?: string, search = '') => {
    const j = PATH[to] === 'check' ? adopt(id, search) : id;
    const entry: Entry = { ...(j ? { j } : {}), step: to, prev: step };
    history.pushState(entry, '', `/${PATH[to]}${search}`);
    setPlace({ ...entry, screen: PATH[to], search });
    scrollTo(0, 0);
  };
  const startNew = () => {
    setAsking(false);
    if (j && !j.isSample) {
      // Discarding this flight also stops offering to resume it. Another tab's last check is left alone.
      if (j.query && lastFlight.read() === j.query) lastFlight.write(null);
      const { [j.id]: _gone, ...rest } = store.current;
      store.current = rest;
    }
    const fresh = newJourney();
    put(fresh);
    setResume(null);
    go('form', fresh.id);
  };

  const fareOf = (f: Facts) => (j && (!j.query || sameFlight(fromQuery(j.query).partial, f)) ? j.fare : undefined);
  const facts = read.facts && { ...read.facts, fareKobo: fareOf(read.facts) };
  /** Going back in history can show an earlier version of the flight. Moving on from it makes it the current one. */
  const current = (f: Facts): Journey => {
    const query = toQuery(f, read.isSample);
    if (j && j.query === query) return j;
    const next = {
      ...(j ?? newJourney({ isSample: read.isSample })),
      query,
      draft: draftFrom(f, f.fareKobo, now ?? 0),
      written: null,
    };
    put(next);
    return next;
  };
  const submit = (f: Facts, draft: Draft, base: Journey, still: boolean) => {
    const q = toQuery(f, still);
    // New facts need a new letter. Words the passenger edited stay, marked as out of date.
    const written = base.query === q ? base.written : null;
    put({ ...base, query: q, draft, written, fare: f.fareKobo, lost: { ...base.lost, fare: false } });
    if (!still) {
      lastFlight.write(q);
      setResume(q);
    }
    go('result', base.id, `?${q}`);
  };
  /** The same booking, put right. What belonged to the airline that was named by mistake goes. */
  const correct = () => {
    const { base, facts: f, draft } = swap!;
    setSwap(null);
    const moved = fromQuery(base.query).partial.airline !== f.airline;
    const details = moved
      ? { ...base.details, airlineEmail: '', flightNumber: '', sent: '' as const, sentOn: '', reply: '' as const }
      : base.details;
    submit(f, draft, { ...base, details }, false);
    if (moved) setToast('The airline email, flight number and sent date were cleared. Add them for this airline.');
  };
  /** Another booking. It takes the flight from the form and nothing from the claim, which stays open. */
  const another = () => {
    const { base, facts: f, draft } = swap!;
    setSwap(null);
    const before = draftFrom(fromQuery(base.query).partial, base.fare, now ?? 0);
    const blank = draftFrom({}, undefined, now ?? 0);
    const own = { ...draft };
    const kept = { ...f };
    if (f.fareKobo === base.fare) {
      own.fare = '';
      kept.fareKobo = undefined;
    }
    if (draft.payment === before.payment) own.payment = kept.payment = blank.payment;
    for (const k of ['booking', 'checkedIn', 'ticket'] as const)
      if (draft[k] === before[k]) {
        own[k] = '';
        kept[k] = undefined;
      }
    put({ ...base, draft: before });
    const fresh = newJourney({ draft: own });
    put(fresh);
    // This step of the history now belongs to the new flight, so Back never shows the old one's form.
    history.replaceState({ j: fresh.id, step: 'form' }, '', '/check');
    submit(kept, own, fresh, false);
    setToast('Your other claim is still open. Find it in the menu.');
  };
  const openFlight = (f: Facts) => {
    const id = flightId(f);
    if (id) go('flight', place.j, `?f=${id}`);
  };
  const openSample = () => go('sample');
  const edit = (f: Facts) => {
    const c = current(f);
    if (!c.draft) put({ ...c, draft: draftFrom(f, f.fareKobo, now ?? 0) });
    go('edit', c.id);
  };

  const backTo = (): { label: string; href: string; go: (() => void) | null } => {
    const home = { label: 'Home', href: '/', go: null };
    // Where the step before this one is already the previous history entry, go back to exactly that.
    const to = (label: string, target: Step[], otherwise: () => void) => ({
      label,
      href: '/',
      go: () => (place.prev && target.includes(place.prev) ? history.back() : otherwise()),
    });
    const result = () => go('result', j!.id, `?${j!.query}`);
    if (step === 'edit' && j?.query) return to('Result', ['result'], result);
    if (step === 'result' && read.isSample) return to('Report', ['sample'], openSample);
    if (step === 'result')
      return to('Flight', ['form', 'edit'], () => {
        const c = current(facts!);
        go('form', c.id);
      });
    if (step === 'details' && j?.query) return to('Result', ['result'], result);
    if (step === 'documents') return to('Details', ['details'], () => go('details', j!.id));
    if (step === 'flight' && place.prev === 'sample') return to('Report', ['sample'], openSample);
    if (step === 'flight' && place.prev === 'documents') return to('Claim', ['documents'], openSample);
    if (step === 'flight' && place.prev === 'result') return to('Result', ['result'], openSample);
    return home;
  };
  const onStep = (n: number) => {
    if (!j) return;
    if (n === 1) return facts ? edit(facts) : go('edit', j.id);
    go('result', j.id, `?${j.query}`);
  };

  const body = () => {
    if (step === 'sample')
      return (
        <SampleScreen
          onResult={(seenAt) => {
            const q = toQuery({ ...sampleFacts, seenAt }, true);
            const s = newJourney({ isSample: true, query: q, details: emptyDetails });
            put(s);
            go('result', s.id, `?${q}`);
          }}
          onFlight={() => go('flight', undefined, `?f=${SAMPLE_ID}`)}
        />
      );

    const clock = now ?? 0;
    if (step === 'flight') {
      const id = new URLSearchParams(place.search).get('f');
      if (now === null) return <Waiting />;
      if (id !== SAMPLE_ID && now < BUILD_DAY) return <WrongDate now={now} />;
      const mine = j?.query ? fromQuery(j.query).facts : null;
      return (
        <FlightScreen
          id={id}
          now={now}
          onCheck={() => go('form')}
          onSample={openSample}
          onMine={() => {
            if (mine && flightId(mine) === id) return go('result', j!.id, `?${j!.query}`);
            if (id === SAMPLE_ID) return openSample();
            // Only the flight itself is carried over. What other people reported never enters a claim.
            const k = parseFlightId(id)!;
            const q = `?${new URLSearchParams({ a: k.airline, f: k.from, t: k.to, s: stamp(k.scheduled) })}`;
            const fresh = newJourney({ draft: draftFrom(fromQuery(q).partial, undefined, now) });
            put(fresh);
            go('form', fresh.id, q);
          }}
          say={setToast}
        />
      );
    }

    const time = read.isSample ? (read.facts?.seenAt ?? sampleClock) : clock;
    const wrong = now !== null && !read.isSample && now < BUILD_DAY;

    if (place.screen === 'pack') {
      if (now === null) return <Waiting />;
      if (!facts || !j) return <NoClaim resume={resume} onResume={openLast} onNew={startNew} onSample={openSample} />;
      if (wrong) return <WrongDate now={now} />;
      return (
        <PackScreen
          key={j.id + step}
          facts={facts}
          journey={j}
          showDocuments={step === 'documents'}
          now={time}
          live={now}
          update={(change) => put({ ...store.current[j.id]!, ...change })}
          onWrite={() => {
            put({ ...store.current[j.id]!, written: time, lost: { fare: false, claim: false } });
            go('documents', j.id);
          }}
          onDetails={() => (place.prev === 'details' ? history.back() : go('details', j.id))}
          onResult={() => go('result', j.id, `?${j.query}`)}
          onEditFlight={() => edit(facts)}
          onFlight={flightId(facts) ? () => openFlight(facts) : null}
          say={setToast}
        />
      );
    }

    if (step === 'result' && facts) {
      if (wrong) return <WrongDate now={now!} />;
      return (
        <ResultScreen
          facts={facts}
          isSample={read.isSample}
          now={time}
          fareLost={!!j?.lost.fare && facts.fareKobo === undefined}
          hasClaim={j?.written != null}
          hasSharedPage={flightId(facts) !== null}
          onPack={() => {
            const c = current(facts);
            go(c.written === null ? 'details' : 'documents', c.id);
          }}
          onFlight={() => openFlight(facts)}
          onStep={(seenAt) => {
            const q = toQuery({ ...facts, seenAt }, true);
            if (j) put({ ...j, query: q, draft: null });
            history.replaceState(history.state, '', `/check?${q}`);
            setPlace({ ...place, search: `?${q}` });
          }}
          onShare={async () => {
            const url = `${location.origin}/check?${toQuery(facts, read.isSample, true)}`;
            if (!(await share({ title: 'Gateside', url }))) setToast((await copy(url)) ? 'Link copied.' : url);
          }}
          onChange={() => edit(facts)}
        />
      );
    }

    const pristine = !j?.draft && !j?.query;
    const draft = j?.draft ?? draftFrom({}, undefined, now === null ? BUILD_DAY : clock);
    return (
      <FlightForm
        key={`${now === null}${j?.id}`}
        d={draft}
        setDraft={(d) => j && put({ ...store.current[j.id]!, draft: d })}
        editing={step === 'edit'}
        fareLost={!!j?.lost.fare && draft.fare === ''}
        message={
          place.search && !read.facts
            ? read.partial.scheduled !== undefined && !read.partial.event
              ? TEXT.addWhat
              : TEXT.missing
            : null
        }
        resume={pristine && resume ? describe(resume) : null}
        onResume={openLast}
        onForget={() => {
          lastFlight.write(null);
          setResume(null);
        }}
        now={now === null ? BUILD_DAY : clock}
        ready={now !== null}
        onSubmit={(f) => {
          const still = !!j?.isSample && isSampleFlight(f);
          // A sample edited into another flight is a real one, and gets a claim of its own.
          const base = j && j.isSample === still ? j : newJourney({ isSample: still, draft });
          if (hasPrivateWork(base) && base.query && !sameFlight(fromQuery(base.query).partial, f))
            return setSwap({ base, facts: f, draft });
          submit(f, draft, base, still);
        }}
        onSample={openSample}
      />
    );
  };

  function openLast() {
    if (!resume) return;
    // Prefer the claim this tab already holds. Otherwise only the flight facts are known.
    const open = Object.values(store.current).find((x) => x.query === resume && !x.isSample);
    const r = fromQuery(resume);
    const next = open ?? newJourney({ query: resume, draft: draftFrom(r.partial, undefined, lagosNow()) });
    if (!open) put(next);
    go('result', next.id, `?${resume}`);
  }

  const stay = () => {
    setAsking(false);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.menu summary')?.focus());
  };
  const before = swap && fromQuery(swap.base.query).facts;

  return (
    <>
      <AppHeader
        back={backTo()}
        open={Object.values(store.current)
          .filter((x) => x.id !== j?.id && x.query && hasPrivateWork(x))
          .slice(-3)
          .map((x) => ({
            name: describe(x.query) ?? '',
            go: () => (x.written === null ? go('result', x.id, `?${x.query}`) : go('documents', x.id)),
          }))}
        step={
          step === 'sample'
            ? 'Reported delay'
            : step === 'flight'
              ? 'Shared flight page'
              : step === 'form' || step === 'edit'
                ? 1
                : step === 'result'
                  ? 2
                  : j?.query
                    ? 3
                    : 'Claim'
        }
        onStep={onStep}
        onNew={() => (hasUnsavedWork(j) ? setAsking(true) : startNew())}
      />
      <main className={`app screen-${step}`} key={step}>
        {body()}
      </main>
      <Ask open={asking} title="Start a new check?" onClose={stay}>
        <p>
          {hasPrivateWork(j)
            ? 'This clears the flight, your details and the letter you have here. They are not saved anywhere else.'
            : 'This clears the flight and any fare you entered here.'}
        </p>
        <div className="pair">
          <button className="btn second" type="button" onClick={stay}>
            Stay here
          </button>
          <button className="btn" type="button" onClick={startNew}>
            Discard and start new
          </button>
        </div>
      </Ask>
      <Ask open={swap !== null} title="Is this the same booking?" onClose={() => setSwap(null)}>
        {swap && before && (
          <>
            <p>Your claim is for a different flight. You changed:</p>
            <Changed changes={changesIn(flightBasis(before), flightBasis(swap.facts))} />
            <button className="btn second choice" type="button" onClick={correct}>
              <strong>Same booking, I am correcting it</strong>
              <small>Your details stay. Anything you edited is marked for review.</small>
            </button>
            <button className="btn second choice" type="button" onClick={another}>
              <strong>A different booking</strong>
              <small>Starts a new claim with none of your old details. The {before.airline} claim stays open.</small>
            </button>
            <button className="link center" type="button" onClick={() => setSwap(null)}>
              Go back to the form
            </button>
          </>
        )}
      </Ask>
      <div className="toast no-print" role="status">
        {toast && <p key={toast}>{toast}</p>}
      </div>
    </>
  );
}

function describe(query: string): string | null {
  const f = fromQuery(query).facts;
  return f && `${f.airline}, ${f.from} to ${f.to}, ${dayTime(f.scheduled)}`;
}

const Waiting = () => (
  <div className="waiting js-only" aria-label="Loading">
    <div className="bone tall" />
    <div className="bone" />
    <div className="bone" />
  </div>
);

/** The claim address opened with no claim in this tab. It never guesses which flight was meant. */
function NoClaim({
  resume,
  onResume,
  onNew,
  onSample,
}: {
  resume: string | null;
  onResume: () => void;
  onNew: () => void;
  onSample: () => void;
}) {
  const last = resume && describe(resume);
  return (
    <div className="recover panel">
      <Title>No claim is open in this tab</Title>
      <p className="grey">
        A claim starts from your flight. Letters are never stored without your say, so a new tab cannot show one you
        wrote before.
      </p>
      {last && (
        <button className="btn" onClick={onResume}>
          Resume {last}
        </button>
      )}
      <button className={last ? 'btn second' : 'btn'} onClick={onNew}>
        Check your flight
      </button>
      <button className="link" onClick={onSample}>
        Or open a reported delay
      </button>
    </div>
  );
}
