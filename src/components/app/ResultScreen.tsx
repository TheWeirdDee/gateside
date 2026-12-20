import { evaluate, notLateMessage, type Card, type Facts, type State } from '../../rules/engine';
import { duration, hhmm, longDay, timeFrom, type Minute } from '../../lib/time';
import { asReported, sample } from '../../data/sample';
import { DutyCard, FlightLine, MoneyCard, Title } from './parts';
import { Checkpoints } from './SampleScreen';
import { Timeline } from './Timeline';

/** Shown in place of everything else when the phone's clock is behind the day this was built. */
export const WrongDate = ({ now }: { now: Minute }) => (
  <div className="stack">
    <Title>Check this phone's date</Title>
    <p>This phone's date is set to {longDay(now)}. Set the correct date to see what applies.</p>
  </div>
);

export const SampleLabel = ({ facts }: { facts: Facts }) => (
  <div className="lines">
    <p className="label">{asReported(facts) ? sample.label : 'Illustration, not what was reported'}</p>
    <p className="small grey">
      {asReported(facts)
        ? 'Shown as it stood at about 06:50. Not a live flight. Date inferred. '
        : 'Built on a reported flight, with details changed to show the rules. Nobody reported this. '}
      <a href={sample.sources[0]!.url}>{sample.sources[0]!.name}</a>
    </p>
  </div>
);

const GROUPS: [State[], string, string | null][] = [
  [['now'], 'Applies now', null],
  [['ahead'], 'If you are still waiting', 'Not due yet. These follow if the wait lasts until the new time.'],
  [['past'], 'Fell due', null],
  [['check'], 'Depends on one more fact', null],
  [['differs'], "NCAA's texts differ", null],
];

interface Props {
  facts: Facts;
  isSample: boolean;
  now: Minute;
  hasSharedPage: boolean;
  onPack: () => void;
  onFlight: () => void;
  onShare: () => void;
  onChange: () => void;
  /** Moves the sample's clock. */
  onStep: (at: Minute) => void;
}

export function ResultScreen({
  facts,
  isSample,
  now,
  hasSharedPage,
  onPack,
  onFlight,
  onShare,
  onChange,
  onStep,
}: Props) {
  const r = evaluate(facts, now);
  const s = facts.scheduled;
  const group = (states: State[]): Card[] => r.cards.filter((c) => states.includes(c.state));
  const nothingNow = group(['now', 'past']).length === 0;
  return (
    <div className="cols" data-shot="result">
      {isSample && <SampleLabel facts={facts} />}
      <div className="clock-block">
        <FlightLine f={facts} />
        <h1 className="clock" tabIndex={-1}>
          {r.clock}
        </h1>
        <p className="text">{r.notLateYet ? notLateMessage(facts, now) : r.status}</p>
        {r.announced !== null && (
          <dl className="facts two">
            <div>
              <dt>Announced change</dt>
              <dd>
                {hhmm(s)} to {timeFrom(facts.newTime!, s)}
              </dd>
            </div>
            <div>
              <dt>Wait so far</dt>
              <dd>
                {r.outcomeUnknown
                  ? 'Not known'
                  : r.late > 0
                    ? `${duration(r.late)}, at ${timeFrom(r.end, s)}`
                    : 'Not late yet'}
              </dd>
            </div>
          </dl>
        )}
      </div>
      {isSample && facts.event === 'delay' && facts.status === 'new_time' && (
        <Checkpoints at={facts.seenAt ?? now} onPick={onStep} />
      )}
      {r.marks.length > 0 && <Timeline scheduled={s} result={r} wide />}

      <div className="grid cols">
        <section className="stack c1-7" aria-live="polite" style={{ gap: 32 }}>
          {r.scope === 'out' && (
            <div className="card">
              <h2 className="section-title">Part 19 may not cover this ticket</h2>
              {r.scopeNotes.map((t) => (
                <p key={t}>{t}</p>
              ))}
              <p>Your contract with the airline may still give you rights. Ask NCAA if you are not sure.</p>
            </div>
          )}
          {r.scope !== 'out' && nothingNow && (
            <div className="lines">
              <h2 className="section-title">Applies now</h2>
              <p>Nothing yet.</p>
            </div>
          )}
          {GROUPS.map(([states, title, note]) => {
            const cards = group(states);
            return (
              cards.length > 0 && (
                <div className="stack" key={title}>
                  <h2 className="section-title">{title}</h2>
                  {note && <p className="small grey">{note}</p>}
                  <ul className="cards">
                    {cards.map((c) => (
                      <DutyCard key={c.id} card={c} />
                    ))}
                  </ul>
                </div>
              )
            );
          })}
          {r.comingUp && (
            <div className="lines">
              <h2 className="section-title">Coming up</h2>
              <p>{r.comingUp}</p>
            </div>
          )}
        </section>

        <div className="stack c8-12" style={{ gap: 24 }}>
          {r.scope !== 'out' && (
            <button className="btn" onClick={onPack}>
              Prepare my claim
            </button>
          )}
          {r.money.length > 0 && <MoneyCard lines={r.money} />}
          <section className="lines">
            <h2 className="section-title">Good to know</h2>
            {r.notGiven.map((t) => (
              <p key={t}>{t}</p>
            ))}
            {facts.event === 'cancellation' && (
              <p>Part 19 does not say who repays what you spent on food, transport or a hotel.</p>
            )}
            {r.scope === 'unknown' && <p className="small grey">{r.scopeNotes.join(' ')}</p>}
            {r.always.map((t) => (
              <p className="small grey" key={t}>
                {t}
              </p>
            ))}
            <p className="small grey">
              These come from the facts you gave. The airline or NCAA can take a different view.{' '}
              <a href="/rules">Read the rules</a>
            </p>
          </section>
          <div className="stack">
            {hasSharedPage && (
              <button className="btn second" onClick={onFlight}>
                Open this flight's shared page
              </button>
            )}
            <button className="link" onClick={onShare}>
              Share this result
            </button>
            <button className="link" onClick={onChange}>
              Change the details
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
