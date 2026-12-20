import { useState } from 'react';
import { evaluate } from '../../rules/engine';
import { checkpoints, sample, SAMPLE_ID, sampleFacts } from '../../data/sample';
import { toQuery } from '../../lib/link';
import { duration, type Minute } from '../../lib/time';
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
  return (
    <div className="grid cols" data-shot="sample">
      <div className="stack c1-6" style={{ gap: 20 }}>
        <p className="label">{sample.label}</p>
        <Title focus={false}>
          {sample.airline}, {sample.from} to {sample.to}
        </Title>
        <dl className="facts">
          <div>
            <dt>Scheduled</dt>
            <dd>06:45</dd>
          </div>
          <div>
            <dt>New time given</dt>
            <dd>16:50</dd>
          </div>
          <div>
            <dt>Announced change</dt>
            <dd>{duration(r.announced!)}</dd>
          </div>
          <div>
            <dt>Actual departure</dt>
            <dd>Not reported</dd>
          </div>
        </dl>
        <ul className="lines small grey">
          <li>Passengers were told at about 06:50, worked out from the reports.</li>
          <li>
            Monday 21 September 2026 is inferred: the report says "Monday" and came out on Tuesday 22 September. No
            flight number is given.
          </li>
          <li>{sample.ncaa}</li>
          <li>
            Sources:{' '}
            {sample.sources.map((x, i) => (
              <span key={x.url}>
                {i > 0 && ' and '}
                <a href={x.url}>{x.name}</a>
              </span>
            ))}
            .
          </li>
        </ul>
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
            See what applies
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
      </div>
      <div className="c8-12 stack" style={{ gap: 24 }}>
        <Checkpoints at={at} onPick={setAt} />
        <Timeline scheduled={sampleFacts.scheduled} result={r} />
      </div>
    </div>
  );
}
