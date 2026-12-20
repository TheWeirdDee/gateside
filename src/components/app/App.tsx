import { useCallback, useEffect, useState } from 'react';
import type { Facts } from '../../rules/engine';
import { TEXT } from '../../rules/wording';
import { emptyDetails, type Details } from '../../pack/pack';
import { flightId, parseFlightId } from '../../flight/id';
import { fromQuery, isSampleFlight, toQuery } from '../../lib/link';
import { copy, lastFlight, person, share } from '../../lib/browser';
import { lagosNow, parse, stamp, type Minute } from '../../lib/time';
import { SAMPLE_ID, sampleClock, sampleFacts } from '../../data/sample';
import { FlightForm } from './FlightForm';
import { FlightScreen } from './FlightScreen';
import { PackScreen } from './PackScreen';
import { ResultScreen, WrongDate } from './ResultScreen';
import { SampleScreen } from './SampleScreen';
import { Title } from './parts';

export type Screen = 'check' | 'pack' | 'flight' | 'sample';

const TITLES: Record<Screen, string> = {
  check: 'Check my flight',
  pack: 'Claim pack',
  flight: 'Shared flight page',
  sample: 'A reported delay',
};
const BUILD_DAY = parse(import.meta.env.PUBLIC_BUILD_DATE ?? '', '00:00') ?? 0;

interface Place {
  screen: Screen;
  search: string;
}
const here = (): Place => {
  const name = location.pathname.replace(/^\/|(\.html)?\/?$/g, '');
  const screen = (['check', 'pack', 'flight', 'sample'] as const).find((s) => s === name) ?? 'check';
  return { screen, search: location.search };
};

/**
 * One app behind four addresses. Moving between them keeps the page open, so the fare and the
 * details a passenger types stay in memory and never need storing.
 */
export default function App({ start }: { start: Screen }) {
  const [place, setPlace] = useState<Place>({ screen: start, search: '' });
  const [now, setNow] = useState<Minute | null>(null);
  const [fare, setFare] = useState<number | undefined>();
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState<Details>(emptyDetails);
  const [written, setWritten] = useState<Minute | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const tick = () => setNow(lagosNow());
    const sync = () => {
      setPlace(here());
      setEditing(false);
    };
    tick();
    sync();
    const saved = person.read();
    if (saved) setDetails((d) => ({ ...d, ...saved }));
    const timer = setInterval(tick, 1000);
    addEventListener('popstate', sync);
    return () => {
      clearInterval(timer);
      removeEventListener('popstate', sync);
    };
  }, []);

  useEffect(() => {
    if (now !== null) document.documentElement.classList.remove('opening');
  }, [now]);
  useEffect(() => {
    document.title = `${TITLES[place.screen]} | Gateside`;
  }, [place.screen]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const go = useCallback((screen: Screen, search = '') => {
    history.pushState(null, '', `/${screen}${search}`);
    setPlace({ screen, search });
    setEditing(false);
    scrollTo(0, 0);
  }, []);

  const openResult = (f: Facts, isSample: boolean) => {
    lastFlight.write(toQuery(f, isSample));
    setWritten(null);
    go('check', `?${toQuery(f, isSample)}`);
  };
  const openPack = (f: Facts, isSample: boolean) => {
    lastFlight.write(toQuery(f, isSample));
    setWritten(null);
    // Details typed for a real flight never reach the sample, nor the other way round.
    if (isSample !== (details.reference === 'SAMPLE')) {
      const saved = isSample ? null : person.read();
      setDetails({ ...emptyDetails, ...saved });
    }
    go('pack');
  };
  const openFlight = (f: Facts) => {
    const id = flightId(f);
    if (id) go('flight', `?f=${id}`);
  };
  const openSample = () => go('sample');

  const body = () => {
    if (place.screen === 'sample')
      return (
        <SampleScreen
          onResult={(seenAt) => {
            setFare(undefined);
            openResult({ ...sampleFacts, seenAt }, true);
          }}
          onFlight={() => go('flight', `?f=${SAMPLE_ID}`)}
        />
      );

    const clock = now ?? 0;
    if (place.screen === 'flight') {
      const id = new URLSearchParams(place.search).get('f');
      if (now === null) return null;
      if (id !== SAMPLE_ID && now < BUILD_DAY) return <WrongDate now={now} />;
      return (
        <FlightScreen
          id={id}
          now={now}
          onCheck={() => go('check')}
          onMine={() => {
            setFare(undefined);
            if (id === SAMPLE_ID) return go('sample');
            // Only the flight itself is carried over. What other people reported never enters a claim.
            const k = parseFlightId(id)!;
            const q = new URLSearchParams({ a: k.airline, f: k.from, t: k.to, s: stamp(k.scheduled) });
            go('check', `?${q}`);
          }}
          say={setToast}
        />
      );
    }

    const search = place.screen === 'pack' ? (now === null ? '' : (lastFlight.read() ?? '')) : place.search;
    const read = fromQuery(search);
    const facts = read.facts && { ...read.facts, fareKobo: fare };
    const time = read.isSample ? (read.facts?.seenAt ?? sampleClock) : clock;
    const wrong = now !== null && !read.isSample && now < BUILD_DAY;

    if (place.screen === 'pack') {
      if (now === null) return null;
      if (!facts)
        return (
          <div className="stack">
            <Title>Start with your flight.</Title>
            <button className="btn" style={{ maxWidth: 320 }} onClick={() => go('check')}>
              Check my flight
            </button>
          </div>
        );
      if (wrong) return <WrongDate now={now} />;
      return (
        <PackScreen
          facts={facts}
          isSample={read.isSample}
          now={time}
          details={details}
          setDetails={setDetails}
          written={written}
          live={now}
          onWrite={(at) => {
            setWritten(at);
            scrollTo(0, 0);
          }}
          onFlight={flightId(facts) ? () => openFlight(facts) : null}
          say={setToast}
        />
      );
    }

    if (facts && !editing) {
      if (wrong) return <WrongDate now={now} />;
      return (
        <ResultScreen
          facts={facts}
          isSample={read.isSample}
          now={time}
          hasSharedPage={flightId(facts) !== null}
          onPack={() => openPack(facts, read.isSample)}
          onFlight={() => openFlight(facts)}
          onStep={(seenAt) => {
            const q = toQuery({ ...facts, seenAt }, true);
            lastFlight.write(q);
            history.replaceState(null, '', `/check?${q}`);
            setPlace({ screen: 'check', search: `?${q}` });
          }}
          onShare={async () => {
            const url = `${location.origin}/check?${toQuery(facts, read.isSample, true)}`;
            if (!(await share({ title: 'Gateside', url }))) setToast((await copy(url)) ? 'Link copied.' : url);
          }}
          onChange={() => {
            setEditing(true);
            scrollTo(0, 0);
          }}
        />
      );
    }
    return (
      <FlightForm
        // A new form when the clock is first known, and for each flight opened for editing.
        key={`${now === null}${place.search}`}
        initial={place.search ? read.partial : {}}
        fare={fare}
        message={
          place.search && !read.facts
            ? read.partial.scheduled !== undefined && !read.partial.event
              ? TEXT.addWhat
              : TEXT.missing
            : null
        }
        now={now === null ? BUILD_DAY : clock}
        ready={now !== null}
        onSubmit={(f) => {
          setFare(f.fareKobo);
          openResult(f, read.isSample && isSampleFlight(f));
          setEditing(false);
        }}
        onSample={openSample}
      />
    );
  };

  return (
    <>
      {body()}
      <div className="toast no-print" role="status">
        {toast && <p>{toast}</p>}
      </div>
    </>
  );
}
