import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import airlines from '../../data/airlines.json';
import cities from '../../data/cities.json';
import { evaluate, OUTSIDE, refuse, type Facts, type Known, type Payment } from '../../rules/engine';
import { parseFare } from '../../rules/wording';
import { DAY, hhmm, isoDate, longDay, parse, type Minute } from '../../lib/time';
import { Icon } from '../art/Icon';
import { RouteMap } from '../art/RouteMap';
import { Ticket } from '../art/Ticket';
import { Check, Options, summary, Title, YES_NO_UNSURE } from './parts';

const OTHER = 'Other';
type Maybe = NonNullable<Facts['rerouted']>;

export interface Draft {
  event: Facts['event'];
  airline: string;
  airlineOther: string;
  from: string;
  fromOther: string;
  to: string;
  toOther: string;
  date: string;
  time: string;
  status: NonNullable<Facts['status']>;
  newDate: string;
  newTime: string;
  previousDate: string;
  previousTime: string;
  hadPrevious: boolean;
  seenDate: string;
  seenTime: string;
  wait: NonNullable<Facts['wait']> | '';
  arrivesLate: Known | '';
  travelled: Known | '';
  booking: Known | '';
  checkedIn: Known | '';
  ticket: NonNullable<Facts['ticket']> | '';
  leftDate: string;
  leftTime: string;
  toldDate: string;
  toldTime: string;
  toldUnsure: boolean;
  airportClosed: boolean;
  payment: Payment;
  fare: string;
  rerouted: Maybe | '';
  within: Maybe | '';
}

function listed(value: string | undefined, list: string[]): [string, string] {
  if (!value) return ['', ''];
  return list.includes(value) ? [value, ''] : [OTHER, value];
}
const day = (m: Minute | undefined) => (m === undefined ? '' : isoDate(m));
const clock = (m: Minute | undefined) => (m === undefined ? '' : hhmm(m));

export function draftFrom(f: Partial<Facts>, fare: number | undefined, now: Minute): Draft {
  const [airline, airlineOther] = listed(f.airline, airlines);
  const [from, fromOther] = listed(f.from, cities);
  const [to, toOther] = listed(f.to, [...cities, OUTSIDE]);
  const told = typeof f.toldAt === 'number' ? f.toldAt : undefined;
  return {
    event: f.event ?? 'delay',
    airline,
    airlineOther,
    from,
    fromOther,
    to,
    toOther,
    date: day(f.scheduled ?? now),
    time: clock(f.scheduled),
    status: f.status ?? 'waiting',
    newDate: day(f.newTime),
    newTime: clock(f.newTime),
    previousDate: day(f.previousTime),
    previousTime: clock(f.previousTime),
    hadPrevious: f.previousTime !== undefined,
    seenDate: day(f.seenAt),
    seenTime: clock(f.seenAt),
    wait: f.wait ?? '',
    arrivesLate: f.arrivesLate ?? '',
    travelled: f.travelled ?? '',
    booking: f.booking ?? '',
    checkedIn: f.checkedIn ?? '',
    ticket: f.ticket ?? '',
    leftDate: day(f.leftAt),
    leftTime: clock(f.leftAt),
    toldDate: day(told),
    toldTime: clock(told),
    toldUnsure: false,
    airportClosed: f.airportClosed ?? false,
    payment: f.payment ?? 'not_sure',
    fare: fare === undefined ? '' : String(fare / 100),
    rerouted: f.rerouted ?? '',
    within: f.arrivedWithinOneHour ?? '',
  };
}

type Errors = Partial<
  Record<'airline' | 'cities' | 'time' | 'newTime' | 'previous' | 'leftAt' | 'told' | 'seen' | 'fare', string>
>;
const ORDER_ERROR = 'The new time is before the scheduled time. Check both.';
const FUTURE = 'That time has not come yet. Check it.';

interface Props {
  /** Every answer, held by the journey, so going back or editing brings all of it back. */
  d: Draft;
  setDraft: (d: Draft) => void;
  editing: boolean;
  fareLost: boolean;
  message: string | null;
  /** The last flight checked on this device, offered but never opened without a tap. */
  resume: string | null;
  onResume: () => void;
  onForget: () => void;
  now: Minute;
  /** False until the script has loaded. Until then the fields are shown but locked, so nothing typed is lost. */
  ready: boolean;
  onSubmit: (facts: Facts) => void;
  onSample: () => void;
}

export function FlightForm(props: Props) {
  const { d, setDraft, editing, fareLost, message, resume, onResume, onForget, now, ready, onSubmit, onSample } = props;
  const [errors, setErrors] = useState<Errors>({});
  const [early, setEarly] = useState(false);
  const [more, setMore] = useState(
    () => fareLost || !!(d.fare || d.booking || d.checkedIn || d.ticket) || d.payment !== 'not_sure',
  );
  const form = useRef<HTMLFormElement>(null);
  const set = (change: Partial<Draft>) => setDraft({ ...d, ...change });

  const airline = d.airline === OTHER ? d.airlineOther.trim() : d.airline;
  const from = d.from === OTHER ? d.fromOther.trim() : d.from;
  const to = d.to === OTHER ? d.toOther.trim() : d.to;
  const refusal = refuse(from, to);
  const scheduled = parse(d.date, d.time) ?? undefined;
  const newTime = parse(d.newDate || d.date, d.newTime) ?? undefined;
  const leftAt = parse(d.leftDate || d.date, d.leftTime) ?? undefined;
  const asksTold = d.event === 'cancellation' || d.status === 'new_time';
  const toldAt = d.toldUnsure ? null : parse(d.toldDate || d.date, d.toldTime);
  const previousTime = parse(d.previousDate || d.date, d.previousTime) ?? undefined;
  const seenAt = parse(d.seenDate || d.date, d.seenTime) ?? undefined;
  const fareKobo = d.fare.trim() === '' ? undefined : (parseFare(d.fare) ?? undefined);
  const moved = d.event === 'delay' && d.status === 'new_time';
  // A wait is live only while it can be. After that the passenger says when it was last true.
  const asksSeen =
    d.event === 'delay' &&
    d.status !== 'left' &&
    scheduled !== undefined &&
    (now - scheduled > DAY || (moved && newTime !== undefined && newTime > scheduled && now > newTime));
  const asksArrival = moved && scheduled !== undefined && newTime !== undefined && newTime - scheduled > 120;
  const asksTravelled =
    d.event === 'delay' &&
    d.status === 'left' &&
    scheduled !== undefined &&
    leftAt !== undefined &&
    leftAt - scheduled > 180;

  const facts = (): Facts => ({
    event: d.event,
    airline,
    from,
    to,
    scheduled: scheduled!,
    airportClosed: d.airportClosed,
    payment: d.payment,
    fareKobo,
    booking: d.booking || undefined,
    ticket: d.ticket || undefined,
    ...(asksTold ? { toldAt: toldAt ?? 'not_sure' } : {}),
    ...(d.event === 'delay'
      ? {
          status: d.status,
          newTime: moved ? newTime : undefined,
          previousTime: moved && d.hadPrevious ? previousTime : undefined,
          leftAt: d.status === 'left' ? leftAt : undefined,
          seenAt: asksSeen ? seenAt : undefined,
          arrivesLate: (asksArrival && d.arrivesLate) || undefined,
          travelled: (asksTravelled && d.travelled) || undefined,
          checkedIn: d.checkedIn || undefined,
        }
      : {
          wait: d.wait || 'not_sure',
          seenAt: d.wait === 'ended' ? seenAt : undefined,
          rerouted: d.rerouted || undefined,
          arrivedWithinOneHour: (d.rerouted === 'yes' && d.within) || undefined,
        }),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!airline) found.airline = 'Pick an airline.';
    if (!from || !to) found.cities = 'Pick both cities.';
    if (scheduled === undefined) found.time = 'Set the scheduled time.';
    if (d.event === 'delay' && d.status === 'new_time') {
      if (newTime === undefined) found.newTime = 'Set the new time.';
      else if (scheduled !== undefined && newTime < scheduled && !early) found.newTime = ORDER_ERROR;
    }
    if (d.event === 'delay' && d.status === 'left') {
      if (leftAt === undefined) found.leftAt = 'Set the time it left.';
      else if (scheduled !== undefined && leftAt < scheduled)
        found.leftAt = 'The time it left is before the scheduled time. Check both.';
      else if (leftAt > now) found.leftAt = FUTURE;
    }
    if (moved && d.hadPrevious && previousTime === undefined)
      found.previous = 'Set the time they gave before this one.';
    if (asksTold && typeof toldAt === 'number' && toldAt > now) found.told = FUTURE;
    const ended = d.event === 'cancellation' && d.wait === 'ended';
    if (asksSeen || ended) {
      if (seenAt === undefined) {
        if (ended || !moved) found.seen = 'Set the last time you were still waiting.';
      } else if (seenAt > now) found.seen = FUTURE;
      else if (scheduled !== undefined && seenAt < scheduled && !(moved && newTime! < scheduled))
        found.seen = 'That is before the scheduled time. Check both.';
    }
    if (d.fare.trim() !== '' && fareKobo === undefined)
      found.fare = 'Type the fare in naira, such as 85,000 or 85000.50.';
    setErrors(found);
    if (found.fare) setMore(true);
    if (Object.keys(found).length > 0 || refusal) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    onSubmit(facts());
  }

  const err = (key: keyof Errors, extra?: ReactNode) =>
    errors[key] && (
      <div role="alert" id={`error-${key}`}>
        <p className="error">{errors[key]}</p>
        {extra}
      </div>
    );
  const bad = (key: keyof Errors) => (errors[key] ? { 'aria-invalid': true, 'aria-describedby': `error-${key}` } : {});

  const city = (key: 'from' | 'to', label: string) => {
    const other = key === 'from' ? 'fromOther' : 'toOther';
    return (
      <div className="field">
        <label htmlFor={key}>{label}</label>
        <select
          id={key}
          value={d[key]}
          onChange={(e) => set({ [key]: e.target.value })}
          {...(errors.cities && !(key === 'from' ? from : to) ? bad('cities') : {})}
        >
          <option value="">Pick a city</option>
          {cities.map((c) => (
            <option key={c}>{c}</option>
          ))}
          <option>{OTHER}</option>
          {key === 'to' && <option>{OUTSIDE}</option>}
        </select>
        {d[key] === OTHER && (
          <input
            aria-label={`${label}: city name`}
            placeholder="City name"
            maxLength={40}
            value={d[other]}
            onChange={(e) => set({ [other]: e.target.value })}
          />
        )}
      </div>
    );
  };

  const dateTime = (
    label: string,
    keys:
      | ['newDate', 'newTime']
      | ['previousDate', 'previousTime']
      | ['leftDate', 'leftTime']
      | ['toldDate', 'toldTime']
      | ['seenDate', 'seenTime'],
    error?: keyof Errors,
  ) => (
    <div className="date-time">
      <input
        type="date"
        aria-label={`${label}: date`}
        value={d[keys[0]] || d.date}
        onChange={(e) => set({ [keys[0]]: e.target.value })}
      />
      <input
        type="time"
        aria-label={`${label}: time`}
        value={d[keys[1]]}
        onChange={(e) => set({ [keys[1]]: e.target.value })}
        {...(error ? bad(error) : {})}
      />
      {d[keys[0]] && d[keys[0]] !== d.date && <p className="small grey">{spoken(d[keys[0]])}</p>}
    </div>
  );

  const preview =
    scheduled === undefined || refusal
      ? null
      : evaluate(
          {
            ...facts(),
            status: d.status === 'left' && leftAt === undefined ? 'waiting' : d.status,
          },
          now,
        );
  const problems = Object.values(errors).filter(Boolean).length;
  const shown = preview?.cards.slice(0, 4) ?? [];

  return (
    <div className="split-app">
      <form className="panel form-panel" onSubmit={submit} noValidate ref={form}>
        <fieldset className="form" disabled={!ready}>
          <div className="lines">
            <Title focus={editing}>{editing ? 'Edit your flight' : 'Check your flight'}</Title>
            <p className="grey">
              {editing
                ? 'Change what is wrong. For another booking, Gateside starts a new claim.'
                : 'The airline, the route and the time are enough to start.'}
            </p>
          </div>
          {resume && (
            <div className="resume">
              <Icon name="clock" />
              <p>
                <span className="small grey">Your last check</span>
                {resume}
              </p>
              <button type="button" className="chip-btn" onClick={onResume}>
                Resume
              </button>
              <button type="button" className="chip-btn plain" onClick={onForget}>
                Forget it
              </button>
            </div>
          )}
          {message && (
            <p className="notice" role="alert">
              {message}
            </p>
          )}
          <Options
            legend={<span className="hidden-text">What happened</span>}
            big
            row
            value={d.event}
            options={[
              ['delay', 'Delayed'],
              ['cancellation', 'Cancelled'],
            ]}
            onChange={(event) => set({ event })}
          />

          <div className="field">
            <label htmlFor="airline">Airline</label>
            <select
              id="airline"
              value={d.airline}
              onChange={(e) => set({ airline: e.target.value })}
              {...bad('airline')}
            >
              <option value="">Pick an airline</option>
              {airlines.map((a) => (
                <option key={a}>{a}</option>
              ))}
              <option>{OTHER}</option>
            </select>
            {d.airline === OTHER && (
              <input
                aria-label="Airline name"
                placeholder="Airline name"
                maxLength={40}
                value={d.airlineOther}
                onChange={(e) => set({ airlineOther: e.target.value })}
              />
            )}
            {err('airline')}
          </div>

          <div className="field">
            <div className="pair cities">
              {city('from', 'From')}
              <button
                type="button"
                className="swap"
                aria-label="Swap the two cities"
                disabled={d.to === OUTSIDE}
                onClick={() => set({ from: d.to, fromOther: d.toOther, to: d.from, toOther: d.fromOther })}
              >
                <Icon name="swap" />
              </button>
              {city('to', 'To')}
            </div>
            {err('cities')}
            {refusal && (
              <div role="alert">
                <p className="error">{refusal.message}</p>
                {refusal.refused === 'outside' && (
                  <a className="link" href="/rules#gap" target="_blank">
                    See why (opens a new tab)
                  </a>
                )}
              </div>
            )}
          </div>

          <fieldset className="field">
            <legend>Scheduled departure</legend>
            <div className="date-time">
              <input
                type="date"
                aria-label="Scheduled departure: date"
                value={d.date}
                onChange={(e) => set({ date: e.target.value })}
              />
              <input
                type="time"
                aria-label="Scheduled departure: time"
                value={d.time}
                onChange={(e) => set({ time: e.target.value })}
                {...bad('time')}
              />
            </div>
            <p className="small grey">{spoken(d.date)} The time first printed on your ticket, in Lagos time.</p>
            {err('time')}
          </fieldset>

          {d.event === 'delay' && (
            <Options
              legend="Has it left?"
              row
              value={d.status}
              options={[
                ['waiting', 'Still waiting'],
                ['new_time', 'They gave a new time'],
                ['left', 'It has left'],
              ]}
              onChange={(status) => set({ status })}
            />
          )}
          {d.event === 'delay' && d.status === 'new_time' && (
            <fieldset className="field open">
              <legend>New departure time</legend>
              {dateTime('New departure', ['newDate', 'newTime'], 'newTime')}
              {err(
                'newTime',
                errors.newTime === ORDER_ERROR && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setEarly(true);
                      setErrors({ ...errors, newTime: undefined });
                    }}
                  >
                    Yes, they moved it earlier
                  </button>
                ),
              )}
              <Check checked={d.hadPrevious} onChange={(hadPrevious) => set({ hadPrevious })}>
                They had already given another new time before this one
              </Check>
              {d.hadPrevious && dateTime('Time given before', ['previousDate', 'previousTime'], 'previous')}
              {err('previous')}
            </fieldset>
          )}
          {asksArrival && (
            <Options
              legend="Will you arrive more than two hours later than booked?"
              row
              value={d.arrivesLate}
              options={YES_NO_UNSURE}
              onChange={(arrivesLate) => set({ arrivesLate })}
            />
          )}
          {d.event === 'delay' && d.status === 'left' && (
            <fieldset className="field open">
              <legend>It left at</legend>
              {dateTime('It left', ['leftDate', 'leftTime'], 'leftAt')}
              {err('leftAt')}
            </fieldset>
          )}
          {asksTravelled && (
            <Options
              legend="Did you travel on it?"
              row
              value={d.travelled}
              options={YES_NO_UNSURE}
              onChange={(travelled) => set({ travelled })}
            />
          )}
          {asksTold && (
            <fieldset className="field open">
              <legend>
                {d.event === 'delay' ? 'When did they tell you?' : 'When did they tell you it was cancelled?'}
              </legend>
              {!d.toldUnsure && dateTime('They told you', ['toldDate', 'toldTime'], 'told')}
              {err('told')}
              <Check checked={d.toldUnsure} onChange={(toldUnsure) => set({ toldUnsure })}>
                I'm not sure
              </Check>
            </fieldset>
          )}
          {asksSeen && (
            <fieldset className="field open">
              <legend>When were you last still waiting?{moved && ' (optional)'}</legend>
              {dateTime('Last still waiting', ['seenDate', 'seenTime'], 'seen')}
              {err('seen')}
            </fieldset>
          )}
          {d.event === 'cancellation' && (
            <Options
              legend="Are you still waiting for a flight?"
              value={d.wait}
              options={[
                ['still', 'Yes, still waiting'],
                ['ended', 'No, I stopped waiting'],
                ['none', 'I never waited at the airport'],
                ['not_sure', 'Not sure'],
              ]}
              onChange={(wait) => set({ wait })}
            />
          )}
          {d.event === 'cancellation' && d.wait === 'ended' && (
            <fieldset className="field open">
              <legend>When did you stop waiting?</legend>
              {dateTime('Stopped waiting', ['seenDate', 'seenTime'], 'seen')}
              {err('seen')}
            </fieldset>
          )}
          {d.event === 'cancellation' && (
            <Options
              legend="Did you take another flight from them?"
              row
              value={d.rerouted}
              options={[
                ['yes', 'Yes'],
                ['no', 'No'],
                ['not_yet', 'Not yet'],
              ]}
              onChange={(rerouted) => set({ rerouted })}
            />
          )}
          {d.event === 'cancellation' && d.rerouted === 'yes' && (
            <Options
              legend="Did it arrive within one hour of your original arrival time?"
              row
              value={d.within}
              options={[
                ['yes', 'Yes'],
                ['no', 'No'],
                ['not_yet', 'Not yet'],
              ]}
              onChange={(within) => set({ within })}
            />
          )}

          <details className="more boxed" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
            <summary>
              <span>
                Add your fare and ticket <span className="grey">(optional)</span>
                <span className="small grey">For amounts in naira and a fuller answer</span>
              </span>
            </summary>
            <div className="form">
              <div className="field">
                <label htmlFor="fare">Fare paid</label>
                <div className="money-input">
                  <span aria-hidden="true">₦</span>
                  <input
                    id="fare"
                    className="mono"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="85,000"
                    value={d.fare}
                    onChange={(e) => set({ fare: e.target.value })}
                    {...bad('fare')}
                  />
                </div>
                {fareLost && (
                  <p className="small">The fare was cleared when the page reloaded. Type it again to see amounts.</p>
                )}
                <p className="small grey">With taxes and fees, without optional extras. It never leaves this device.</p>
                {err('fare')}
              </div>
              <Options
                legend="How did you pay?"
                row
                value={d.payment}
                options={[
                  ['cash', 'Cash'],
                  ['non_cash', 'Transfer or card'],
                  ['not_sure', 'Not sure'],
                ]}
                onChange={(payment) => set({ payment })}
              />
              <Options
                legend="Was your booking confirmed?"
                row
                value={d.booking}
                options={YES_NO_UNSURE}
                onChange={(booking) => set({ booking })}
              />
              {d.event === 'delay' && (
                <Options
                  legend="Did you check in on time, online or at the counter?"
                  row
                  value={d.checkedIn}
                  options={YES_NO_UNSURE}
                  onChange={(checkedIn) => set({ checkedIn })}
                />
              )}
              <Options
                legend="What kind of ticket is it?"
                value={d.ticket}
                options={[
                  ['public', 'Bought, or paid for with miles'],
                  ['free', 'Free, or a staff fare'],
                  ['not_sure', 'Not sure'],
                ]}
                onChange={(ticket) => set({ ticket })}
              />
            </div>
          </details>
          <Check checked={d.airportClosed} onChange={(airportClosed) => set({ airportClosed })}>
            The airport has closed for the night
          </Check>

          <div className="dock">
            <p className="dock-note" role="status">
              {problems > 0 ? (
                <strong>{problems === 1 ? 'One answer needs a look' : `${problems} answers need a look`}</strong>
              ) : preview ? (
                <>
                  <span className="mono">{preview.clock}</span>
                  <span>{summary(preview)}</span>
                </>
              ) : (
                <span className="grey">Based on the facts you enter</span>
              )}
            </p>
            <button className="btn" type="submit" disabled={refusal?.refused === 'outside'}>
              Show what applies
            </button>
          </div>
          {!editing && (
            <button className="link center" type="button" onClick={onSample}>
              No flight today? Open a reported delay
            </button>
          )}
        </fieldset>
      </form>

      <aside className="rail" aria-label="Your flight so far">
        <div className="rail-map">
          <RouteMap from={from} to={to} />
        </div>
        <Ticket airline={airline} from={from} to={to} scheduled={scheduled} newTime={moved ? newTime : undefined}>
          {preview ? (
            <>
              <p className="stub-head">
                <span className="mono">{preview.clock}</span>
                <span>{summary(preview)}</span>
              </p>
              <ul className="stub-list">
                {shown.map((c) => (
                  <li key={c.id} className={c.state}>
                    <span>{c.text}</span>
                    {c.when && <span className="mono small grey">{c.when}</span>}
                  </li>
                ))}
                {preview.cards.length > shown.length && (
                  <li className="grey small">And {preview.cards.length - shown.length} more</li>
                )}
              </ul>
            </>
          ) : (
            <ol className="stub-steps">
              <li>Enter the flight. Set the time and this pass fills in.</li>
              <li>See each item, when it starts and its clause.</li>
              <li>Get a letter you can edit and send.</li>
            </ol>
          )}
        </Ticket>
        <p className="small grey">
          Gateside does not look up flight status. It works only from what you enter, on this device.
        </p>
      </aside>
    </div>
  );
}

/** The date in words, because browsers write 12/10 in different orders. */
const spoken = (date: string) => {
  const m = parse(date, '00:00');
  return m === null ? '' : `${longDay(m)}.`;
};
