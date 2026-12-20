import { evaluate, notLateMessage, type Card, type Facts, type State } from '../../rules/engine';
import { duration, hhmm, longDay, timeFrom, type Minute } from '../../lib/time';
import { asReported, sample } from '../../data/sample';
import { Icon } from '../art/Icon';
import { DutyCard, FlightLine, MoneyCard, summary, Title } from './parts';
import { Checkpoints } from './SampleScreen';
import { Timeline } from './Timeline';

/** Shown in place of everything else when the phone's clock is behind the day this was built. */
export const WrongDate = ({ now }: { now: Minute }) => (
  <div className="recover panel">
    <Title>Check this phone's date</Title>
    <p>This phone's date is set to {longDay(now)}. Set the correct date to see what applies.</p>
  </div>
);

export const SampleLabel = ({ facts }: { facts: Facts }) => (
  <p className="sample-strip">
    <strong>{asReported(facts) ? sample.label : 'Illustration, not what was reported'}</strong>
    <span>
      {asReported(facts)
        ? 'As it stood at about 06:50. Not a live flight. Date inferred.'
        : 'Built on a reported flight, with details changed to show the rules. Nobody reported this.'}{' '}
      <a href={sample.sources[0]!.url} target="_blank" rel="noreferrer">
        {sample.sources[0]!.name}
      </a>
    </span>
  </p>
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
  fareLost: boolean;
  /** A letter is already written for this flight. */
  hasClaim: boolean;
  hasSharedPage: boolean;
  onPack: () => void;
  onFlight: () => void;
  onShare: () => void;
  onChange: () => void;
  /** Moves the sample's clock. */
  onStep: (at: Minute) => void;
}

export function ResultScreen(props: Props) {
  const { facts, isSample, now, fareLost, hasClaim, hasSharedPage, onPack, onFlight, onShare, onChange, onStep } =
    props;
  const r = evaluate(facts, now);
  const s = facts.scheduled;
  const covered = r.scope !== 'out';
  const group = (states: State[]): Card[] => r.cards.filter((c) => states.includes(c.state));
  const nothingNow = group(['now', 'past']).length === 0;
  const claim = hasClaim ? 'Open my claim' : 'Prepare my claim';
  return (
    <div className="result">
      <section className="panel verdict">
        {isSample && <SampleLabel facts={facts} />}
        <div className="verdict-top">
          <FlightLine f={facts} />
          <button className="chip-btn" onClick={onChange}>
            <Icon name="edit" size={16} /> Edit
          </button>
        </div>
        <h1 className="clock" tabIndex={-1}>
          {r.clock}
        </h1>
        <p className="text">{r.notLateYet ? notLateMessage(facts, now) : r.status}</p>
        {r.announced !== null && (
          <dl className="facts">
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
        <p className="verdict-line">{summary(r)}</p>
      </section>

      <div className="result-main">
        {r.marks.length > 0 && (
          <section className="panel laptop-only" aria-label="Timeline">
            <Timeline scheduled={s} result={r} wide />
          </section>
        )}
        <section className="stack groups" aria-live="polite">
          {!covered && (
            <div className="panel lines">
              <h2 className="section-title">Part 19 may not cover this ticket</h2>
              {r.scopeNotes.map((t) => (
                <p key={t}>{t}</p>
              ))}
              <p>Your contract with the airline may still give you rights. Ask NCAA if you are not sure.</p>
            </div>
          )}
          {covered && nothingNow && (
            <div className="panel lines">
              <h2 className="section-title">Applies now</h2>
              <p>Nothing yet.</p>
            </div>
          )}
          {GROUPS.map(([states, title, note]) => {
            const cards = group(states);
            return (
              cards.length > 0 && (
                <div className="group" key={title}>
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
            <p className="next-up">
              <Icon name="clock" />
              <span>
                <strong>Coming up</strong> {r.comingUp}
              </span>
            </p>
          )}
        </section>
        {r.marks.length > 0 && (
          <details className="more boxed phone-only">
            <summary>See the timeline</summary>
            <Timeline scheduled={s} result={r} />
          </details>
        )}
        {isSample && facts.event === 'delay' && facts.status === 'new_time' && (
          <section className="panel stack">
            <h2 className="section-title">Move the clock</h2>
            <Checkpoints at={facts.seenAt ?? now} onPick={onStep} />
          </section>
        )}
      </div>

      <div className="result-side">
        {covered && (
          <section className="panel cta-card laptop-only">
            <h2 className="section-title">Ask for it in writing</h2>
            <p className="grey">A letter to the airline, an NCAA complaint and a refund date, from the facts here.</p>
            <button className="btn" onClick={onPack}>
              {claim} <Icon name="next" />
            </button>
          </section>
        )}
        {fareLost && (
          <p className="notice">
            The fare was cleared when the page reloaded.{' '}
            <button className="text-btn" onClick={onChange}>
              Add it again
            </button>
          </p>
        )}
        {r.money.length > 0 && <MoneyCard lines={r.money} />}
        <div className="panel list">
          {hasSharedPage && (
            <button className="row-btn" onClick={onFlight}>
              <Icon name="users" />
              <span>
                Open this flight's shared page
                <small>Anonymous reports from others at the gate</small>
              </span>
              <Icon name="next" size={16} />
            </button>
          )}
          <button className="row-btn" onClick={onShare}>
            <Icon name="share" />
            <span>
              Share this result
              <small>The link holds no name and no fare</small>
            </span>
            <Icon name="next" size={16} />
          </button>
          <button className="row-btn" onClick={onChange}>
            <Icon name="edit" />
            <span>Change the details</span>
            <Icon name="next" size={16} />
          </button>
        </div>
        <section className="good lines">
          <h2 className="section-title">Good to know</h2>
          {r.notGiven.map((t) => (
            <p key={t}>{t}</p>
          ))}
          {facts.event === 'cancellation' && (
            <p>Part 19 does not say who repays what you spent on food, transport or a hotel.</p>
          )}
          {r.scope === 'unknown' && <p>{r.scopeNotes.join(' ')}</p>}
          {r.always.map((t) => (
            <p key={t}>{t}</p>
          ))}
          <p>
            These come from the facts you gave. The airline or NCAA can take a different view.{' '}
            <a href="/rules" target="_blank">
              Read the rules
            </a>
          </p>
        </section>
      </div>

      {covered && (
        <div className="dock phone-only">
          <button className="btn" onClick={onPack}>
            {claim} <Icon name="next" />
          </button>
        </div>
      )}
    </div>
  );
}
