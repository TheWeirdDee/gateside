import { useState } from 'react';
import { evaluate, type Facts } from '../../rules/engine';
import { at, hhmm } from '../../lib/time';
import { Timeline } from '../app/Timeline';

const DAY = '2026-12-21';
const STARTS = [
  ['10:00', 'Morning flight'],
  ['19:00', 'Evening flight'],
] as const;

/** The real engine on a made-up flight, so a visitor can watch each item begin. */
export default function Scrubber() {
  const [start, setStart] = useState<string>('10:00');
  const [late, setLate] = useState(125);
  const scheduled = at(DAY, start);
  const facts: Facts = {
    event: 'delay',
    airline: '',
    from: 'Lagos',
    to: 'Abuja',
    scheduled,
    status: 'waiting',
    airportClosed: false,
    payment: 'not_sure',
  };
  const r = evaluate(facts, scheduled + late);
  const now = r.cards.filter((c) => c.state === 'now');
  return (
    <div className="scrub panel">
      <div className="scrub-top">
        <div className="steps" role="group" aria-label="Example flight">
          {STARTS.map(([t, name]) => (
            <button key={t} type="button" aria-pressed={t === start} onClick={() => setStart(t)}>
              <span className="small">{name}</span>
              <span className="mono">{t}</span>
            </button>
          ))}
        </div>
        <p className="mini-clock" aria-live="polite">
          {r.clock}
        </p>
      </div>
      <label className="range">
        <span>
          Still waiting at <span className="mono">{hhmm(scheduled + late)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={480}
          step={5}
          value={late}
          aria-valuetext={`${hhmm(scheduled + late)}, ${r.clock}`}
          onChange={(e) => setLate(Number(e.target.value))}
          style={{ backgroundSize: `${(late / 480) * 100}% 6px` }}
        />
      </label>
      <div className="scrub-body">
        <Timeline scheduled={scheduled} result={r} />
        <div className="stack">
          <h3 className="section-title">
            {now.length === 0
              ? 'Nothing applies yet'
              : `${now.length} ${now.length === 1 ? 'item applies' : 'items apply'} now`}
          </h3>
          <ul className="scrub-list">
            {now.map((c) => (
              <li key={c.id}>{c.text}</li>
            ))}
            {r.cards.some((c) => c.state === 'differs') && (
              <li className="differs">
                Over six hours, NCAA's published texts differ on compensation.{' '}
                <a href="/rules#six-hours">Compare them</a>
              </li>
            )}
          </ul>
          {r.comingUp && <p className="small grey">Next: {r.comingUp}</p>}
        </div>
      </div>
      <p className="small grey">An example flight, not a real one. The same rules run when you check your own.</p>
    </div>
  );
}
