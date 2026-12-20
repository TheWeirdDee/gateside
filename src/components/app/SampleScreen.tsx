import { useEffect, useState } from 'react';
import { evaluate } from '../../rules/engine';
import { checkpoints, sample, SAMPLE_ID, sampleFacts } from '../../data/sample';
import { toQuery } from '../../lib/link';
import { duration, type Minute } from '../../lib/time';
import { Icon } from '../art/Icon';
import { RouteMap } from '../art/RouteMap';
import { Title } from './parts';
import { Timeline } from './Timeline';

/** Steps the sample's clock. Only the first step is what was reported. */
export function Checkpoints({ at, onPick }: { at: Minute; onPick: (at: Minute) => void }) {
  return (
    <div className="stack">
      <div className="steps" role="group" aria-label="Move the sample clock">
        {checkpoints.map((c) => (
          <button key={c.at} type="button" aria-pressed={c.at === at} onClick={() => onPick(c.at)}>
            <span className="small">{c.label}</span>
            <span className="mono">{c.time}</span>
          </button>
        ))}
      </div>
      <p className="small grey" role="status">
        {at === sampleFacts.seenAt
          ? 'The reports place a passenger at the airport at about 06:50. They do not say when the flight left.'
          : 'Illustration only. No report says anyone waited until this time.'}
      </p>
    </div>
  );
}

export function SampleScreen({ onResult, onFlight }: { onResult: (at: Minute) => void; onFlight: () => void }) {
  const [at, setAt] = useState(sampleFacts.seenAt!);
  const facts = { ...sampleFacts, seenAt: at };
  const r = evaluate(facts, at);
  // Sources are in view where there is room for them, and one tap away on a phone.
  const [sources, setSources] = useState(false);
  useEffect(() => setSources(matchMedia('(min-width: 1024px)').matches), []);
  return (
    <div className="split-app sample">
      <div className="panel stack" style={{ gap: 20 }}>
        <p className="sample-strip">
          <strong>{sample.label}</strong>
        </p>
        <Title focus={false}>
          {sample.airline}, {sample.from} to {sample.to}
        </Title>
        <p>
          Due to leave at <span className="mono">06:45</span>. Passengers were told at about 06:50 that it would leave
          at <span className="mono">16:50</span>. Walk through it as if it were yours.
        </p>
        <div className="stack">
          {/* Links, so a tap that lands before the scripts do still goes somewhere. */}
          <a
            className="btn"
            href={`/check?${toQuery(facts, true)}`}
            onClick={(e) => {
              e.preventDefault();
              onResult(at);
            }}
          >
            See what applies <Icon name="next" />
          </a>
          <a
            className="btn second"
            href={`/flight?f=${SAMPLE_ID}`}
            onClick={(e) => {
              e.preventDefault();
              onFlight();
            }}
          >
            Open its shared page
          </a>
        </div>
        <dl className="facts">
          <div>
            <dt>Announced change</dt>
            <dd>{duration(r.announced!)}</dd>
          </div>
          <div>
            <dt>Actual departure</dt>
            <dd>Not reported</dd>
          </div>
        </dl>
        <details className="more" open={sources} onToggle={(e) => setSources(e.currentTarget.open)}>
          <summary>Where this comes from</summary>
          <ul className="lines small grey">
            <li>
              Passengers were told at about 06:50, worked out from the reports. The 5-minute wait is an estimate based
              on that.
            </li>
            <li>Flight {sample.flight}, on Monday 21 September 2026.</li>
            <li>{sample.ncaa}</li>
            <li>{sample.offer}</li>
            <li>
              Sources:{' '}
              {sample.sources.map((x, i) => (
                <span key={x.url}>
                  {i > 0 && ', '}
                  <a href={x.url} target="_blank" rel="noreferrer">
                    {x.name}
                  </a>
                </span>
              ))}
              .
            </li>
          </ul>
        </details>
      </div>
      <div className="rail">
        <div className="rail-map">
          <RouteMap from={sample.from} to={sample.to} />
        </div>
        <section className="panel stack">
          <h2 className="section-title">See it at a later time</h2>
          <Checkpoints at={at} onPick={setAt} />
          <Timeline scheduled={sampleFacts.scheduled} result={r} />
        </section>
      </div>
    </div>
  );
}
