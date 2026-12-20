import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Card, Facts, MoneyLine, Result, RuleId, State } from '../../rules/engine';
import { Icon, type IconName } from '../art/Icon';
import { findClause, sourceOf } from '../../rules/clauses';
import { hhmm, longDay } from '../../lib/time';
import type { Change } from './review';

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
  <p className="flight-line">
    <strong>
      {f.from} to {f.to}
    </strong>
    <span>{f.airline}</span>
    <span>
      {longDay(f.scheduled)}, <span className="mono">{hhmm(f.scheduled)}</span>
    </span>
  </p>
);

interface OptionsProps<T extends string> {
  legend: ReactNode;
  value: T | '';
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  big?: boolean;
  /** One joined bar with a marker that slides. Otherwise separate choices that wrap. */
  row?: boolean;
  /** The question sits beside its answers where there is room. */
  inline?: boolean;
}
export function Options<T extends string>({ legend, value, options, onChange, big, row, inline }: OptionsProps<T>) {
  const name = useId();
  const picked = options.findIndex(([v]) => v === value);
  return (
    <fieldset className={inline ? 'field inline' : 'field'}>
      <legend>{legend}</legend>
      <div
        className={['options', `n${options.length}`, big && 'big', row && 'row', picked >= 0 && 'set']
          .filter(Boolean)
          .join(' ')}
        style={{ '--count': options.length, '--at': Math.max(0, picked) } as CSSProperties}
      >
        {options.map(([v, text]) => (
          <label className="option" key={v}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            <span>{text}</span>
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

/** Each fact that moved, as it was and as it is. */
export const Changed = ({ changes }: { changes: Change[] }) => (
  <dl className="changed">
    {changes.map((c) => (
      <div key={c.label}>
        <dt>{c.label}</dt>
        <dd>
          <del>{c.was || 'Not given'}</del> <span className="hidden-text">is now</span>
          <Icon name="next" size={14} /> <ins>{c.now || 'Not given'}</ins>
        </dd>
      </div>
    ))}
  </dl>
);

/** A question that has to be answered before anything is thrown away. Escape always means "no". */
export function Ask({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ask no-print"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id={id} className="section-title">
        {title}
      </h2>
      {open && children}
    </dialog>
  );
}

const RULE_ICON: Record<RuleId, IconName> = {
  reason: 'reason',
  notice: 'notice',
  refreshments: 'refreshments',
  refund_or_reroute: 'refund',
  hotel: 'hotel',
  schedule_change: 'calendar',
  long_delay: 'scale',
  c_refund_or_reroute: 'refund',
  c_compensation: 'scale',
  c_explanation: 'route',
  c_notice: 'notice',
};

const count = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;
/** The answer in one line, for the top of the result and the bar under the form. */
export function summary(r: Pick<Result, 'cards' | 'scope'>): string {
  const n = (s: State) => r.cards.filter((c) => c.state === s).length;
  if (r.scope === 'out') return 'Part 19 may not cover this ticket';
  if (n('now') > 0)
    return `${count(n('now'))} may apply now${n('ahead') > 0 ? `, ${n('ahead')} more if you keep waiting` : ''}`;
  if (n('past') > 0) return `${count(n('past'))} fell due`;
  if (n('ahead') > 0) return `${count(n('ahead'))} may follow if you keep waiting`;
  if (n('check') > 0) return `${count(n('check'))} ${n('check') === 1 ? 'depends' : 'depend'} on one more fact`;
  return 'Nothing applies yet';
}

export function DutyCard({ card }: { card: Card }) {
  const records = [...new Set(card.clauses.map(findClause))].filter((c) => c !== undefined);
  return (
    <li className={`card due ${card.state}`}>
      <span className="tile">
        <Icon name={RULE_ICON[card.id]} />
      </span>
      <div className="due-body">
        <p className="text">{card.text}</p>
        {card.when && <p className="mono when">{card.when}</p>}
        {card.lines.map((l) => (
          <p key={l} className="small grey">
            {l}
          </p>
        ))}
        <details className="clause">
          <summary>
            <span>Read the clause</span>
            <span className="tags">
              {card.clauses.map((c) => (
                <Tag key={c} clause={c} />
              ))}
            </span>
          </summary>
          {records.map((c) => (
            <div className="quote" key={c.clause}>
              <span className="mono small grey">
                {c.clause}, {sourceOf(c.source).name}, page {c.page}
              </span>
              <blockquote>{c.text}</blockquote>
            </div>
          ))}
        </details>
      </div>
    </li>
  );
}

export function MoneyCard({ lines }: { lines: MoneyLine[] }) {
  return (
    <section className="card money" aria-label="The money">
      {lines.length > 1 && <p className="small">Two separate rights. They are not added together.</p>}
      {lines.map((m, i) => (
        <div className={i > 0 ? 'lines rule' : 'lines'} key={m.kind}>
          <h2 className="small grey">{m.kind === 'refund' ? 'Refund' : 'Compensation'}</h2>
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
