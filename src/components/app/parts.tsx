import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Card, Facts, MoneyLine } from '../../rules/engine';
import { findClause, sourceOf } from '../../rules/clauses';
import { hhmm, longDay } from '../../lib/time';

export const Tag = ({ clause }: { clause: string }) => <span className="tag">{clause}</span>;

/** A page heading that takes focus when its screen opens, so a screen reader hears the change. */
export function Title({ children, focus = true }: { children: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <h1 className="title" tabIndex={-1} ref={ref}>
      {children}
    </h1>
  );
}

export const FlightLine = ({ f }: { f: Pick<Facts, 'airline' | 'from' | 'to' | 'scheduled'> }) => (
  <p>
    {f.airline} · {f.from} to {f.to} · {longDay(f.scheduled)} · scheduled{' '}
    <span className="mono">{hhmm(f.scheduled)}</span>
  </p>
);

interface OptionsProps<T extends string> {
  legend: ReactNode;
  value: T | '';
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  big?: boolean;
  row?: boolean;
}
export function Options<T extends string>({ legend, value, options, onChange, big, row }: OptionsProps<T>) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div
        className={['options', big && 'big', row && 'row'].filter(Boolean).join(' ')}
        style={{ '--count': options.length } as CSSProperties}
      >
        {options.map(([v, text]) => (
          <label className="option" key={v}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const YES_NO_UNSURE = [
  ['yes', 'Yes'],
  ['no', 'No'],
  ['not_sure', 'Not sure'],
] as const;

export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function DutyCard({ card }: { card: Card }) {
  const records = [...new Set(card.clauses.map(findClause))].filter((c) => c !== undefined);
  return (
    <li className={`card due ${card.state}`}>
      <p className="text">{card.text}</p>
      {card.when && <p className="mono when">{card.when}</p>}
      {card.lines.map((l) => (
        <p key={l} className="small">
          {l}
        </p>
      ))}
      <div className="tags">
        {card.clauses.map((c) => (
          <Tag key={c} clause={c} />
        ))}
      </div>
      <details>
        <summary>Read the clause</summary>
        {records.map((c) => (
          <div className="quote" key={c.clause}>
            <span className="mono small">
              {c.clause}, {sourceOf(c.source).name}, page {c.page}
            </span>
            <blockquote>{c.text}</blockquote>
          </div>
        ))}
      </details>
    </li>
  );
}

export function MoneyCard({ lines }: { lines: MoneyLine[] }) {
  return (
    <section className="card" aria-label="The money" data-shot="money">
      {lines.length > 1 && <p className="small">Two separate rights. They are not added together.</p>}
      {lines.map((m, i) => (
        <div className={i > 0 ? 'lines rule' : 'lines'} key={m.kind}>
          <h2 className="label">{m.kind === 'refund' ? 'Refund' : 'Compensation'}</h2>
          {m.amount && <p className="amount">{m.amount}</p>}
          <p className="text">{m.text}</p>
          {m.notes.map((n) => (
            <p key={n} className="small">
              {n}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}
