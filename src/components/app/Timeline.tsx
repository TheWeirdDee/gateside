import type { CSSProperties } from 'react';
import type { Result } from '../../rules/engine';
import { hhmm, sameDay, shortDay, type Minute } from '../../lib/time';
import { Tag } from './parts';

interface Props {
  scheduled: Minute;
  result: Pick<Result, 'marks' | 'end' | 'outcomeUnknown'>;
  /** Left to right on a laptop. Otherwise top to bottom at every size. */
  wide?: boolean;
}

/**
 * Marks sit at even steps so every label stays readable. The solid line is what was observed. The
 * dashed line runs on to the time the airline announced, which nobody has waited to yet.
 */
export function Timeline({ scheduled, result, wide = false }: Props) {
  const { marks, end } = result;
  const stops = [scheduled, ...marks.map((m) => m.at)];
  const n = stops.length;
  let i = 0;
  while (i + 1 < n && stops[i + 1]! <= end) i++;
  const from = stops[i]!;
  const to = stops[i + 1];
  const past = Math.max(0, end - from);
  const share = to === undefined ? Math.min(0.85, past / (past + 120)) : Math.min(1, past / Math.max(1, to - from));
  const reach = marks.findIndex((m) => m.id === 'announced') + 1;
  // Top to bottom, a label fills most of its step, so the line is held clear of it.
  const style = {
    '--n': n,
    '--h': (i + share) / n,
    '--v': (i + Math.min(0.78, Math.max(0.74, share))) / n,
    '--e': reach / n,
  } as CSSProperties;
  const started = end >= scheduled;
  const clock = (m: Minute) => (
    <time>
      {hhmm(m)}
      {!sameDay(m, scheduled) && <span className="day"> {shortDay(m)}</span>}
    </time>
  );

  return (
    <div className={wide ? 'tl wide' : 'tl'} style={style}>
      <div className="track" aria-hidden="true" />
      {reach > 0 && <div className="reach" aria-hidden="true" />}
      {started && <div className="done" aria-hidden="true" />}
      <ol>
        <li className={started ? 'passed' : undefined}>
          {clock(scheduled)}
          <div className="what">Scheduled departure</div>
        </li>
        {marks.map((m, k) => (
          <li
            key={m.id}
            style={{ '--i': k + 1 } as CSSProperties}
            className={[m.passed ? 'passed' : m.expected ? 'expected' : '', m.id].join(' ').trim()}
          >
            {clock(m.at)}
            <div className="what">
              <span>
                {m.label}
                <span className="hidden-text">
                  {m.passed ? ' Reached.' : m.expected ? ' Before the announced time.' : ' Not reached.'}
                </span>
              </span>
              {m.clause && <Tag clause={m.clause} />}
              {m.ahead && <span className="ahead">{m.ahead}</span>}
            </div>
          </li>
        ))}
      </ol>
      {started && !result.outcomeUnknown && (
        <div className="now">
          <span>{hhmm(end)}</span>
        </div>
      )}
    </div>
  );
}
