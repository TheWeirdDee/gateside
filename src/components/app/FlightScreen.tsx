import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluate, type Facts } from '../../rules/engine';
import { findClause } from '../../rules/clauses';
import {
  PAGE_LABEL,
  QUESTIONS,
  questionsAt,
  STATUS_LABEL,
  STATUSES,
  TOLD_LABEL,
  TOLD_VIA,
  YESNO_KEYS,
  type Answers,
  type FlightPage,
} from '../../flight/answers';
import { deleteAnswers, readFlight, sendAnswers, type ApiFailure } from '../../flight/api';
import { parseFlightId, type FlightKey } from '../../flight/id';
import { SAMPLE_ID } from '../../data/sample';
import { copy, phoneKey } from '../../lib/browser';
import { DAY, duration, hhmm, lagosNow, longDay, type Minute } from '../../lib/time';
import { Icon } from '../art/Icon';
import { Ticket } from '../art/Ticket';
import { Check, Options, Title, YES_NO_UNSURE } from './parts';
import { Timeline } from './Timeline';

const FAILED: Record<ApiFailure, string> = {
  busy: "That's a lot of changes in one minute. Try again shortly.",
  full: 'This page is full.',
  date: 'This page takes reports from two days before the flight to 14 days after it.',
  off: 'New reports are switched off for now. The clock and the clauses still work.',
  offline: 'Reports need a connection. The clock and the clauses still work.',
  slow: 'Reports are taking too long to load. The clock and the clauses still work.',
  other: 'Reports did not load. The clock and the clauses still work.',
};
/** After a write with no clear answer, nobody knows whether it was saved. Say so. */
const unsure = (why: ApiFailure, text: string) =>
  why === 'slow' || why === 'other' || why === 'offline' ? text : FAILED[why];
const reports = (n: number) => `${n} ${n === 1 ? 'report' : 'reports'}`;
const spoken = (t: string) => (t.startsWith('+1 ') ? `${t.slice(3)} the next day` : t);

interface Props {
  id: string | null;
  now: Minute;
  onCheck: () => void;
  onSample: () => void;
  /** Starts the passenger's own check. Other people's reports never go into it. */
  onMine: () => void;
  say: (text: string) => void;
}

export function FlightScreen(props: Props) {
  const flight = parseFlightId(props.id);
  if (!flight)
    return (
      <div className="recover panel">
        <Title>This flight link is not complete.</Title>
        <p className="grey">
          A shared link names an airline, two cities, a date and a time. Part of it is missing here, often because it
          was cut when it was sent. Ask for it again, or start from your own flight.
        </p>
        <button className="btn" onClick={props.onCheck}>
          Check your flight
        </button>
        <button className="link" onClick={props.onSample}>
          Or open a reported delay
        </button>
      </div>
    );
  return <Shared key={props.id} {...props} id={props.id!} flight={flight} />;
}

function Shared({ id, flight, now: live, onMine, say }: Props & { id: string; flight: FlightKey }) {
  const isSample = id === SAMPLE_ID;
  const [page, setPage] = useState<FlightPage | null>(null);
  const [problem, setProblem] = useState<ApiFailure | null>(null);
  const [mine, setMine] = useState<Answers>({});
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  // Counts writes, so a read that started before one cannot put the old numbers back.
  const writes = useRef(0);

  const load = useCallback(async () => {
    const before = writes.current;
    const r = await readFlight(id);
    if (before !== writes.current) return;
    setProblem(r.ok ? null : r.why);
    if (r.ok) setPage(r.page);
  }, [id]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(), 15_000);
    return () => clearInterval(timer);
  }, [load]);

  const s = flight.scheduled;
  const since = live - s;
  const over = since > DAY;
  // The page shows the marks, not a verdict. Whether anyone is still waiting is for the reports.
  const facts: Facts = {
    event: 'delay',
    ...flight,
    status: 'waiting',
    seenAt: s,
    airportClosed: false,
    payment: 'not_sure',
  };
  const r = evaluate(facts, live);
  const questions = questionsAt(over || isSample ? DAY : Math.max(0, since), over);
  const needsTime = mine.status === 'new_time' || mine.status === 'left';
  const answered = Object.values(mine).some(Boolean);

  async function send() {
    const t = mine.statusTime;
    if (needsTime && !t) {
      setNote('Set the time.');
      return;
    }
    // A departure before the scheduled hour can only be the next day.
    const next = t && mine.status === 'left' && !t.startsWith('+1 ') && t < hhmm(s) ? `+1 ${t}` : t;
    setSending(true);
    setNote(null);
    const res = await sendAnswers(id, phoneKey(), { ...mine, statusTime: needsTime ? next : undefined });
    writes.current++;
    setSending(false);
    setNote(
      res.ok
        ? 'Added. You can change or remove it from this device.'
        : unsure(
            res.why,
            'No clear answer came back, so your report may not be saved. Check your connection and send it again. It will not count twice.',
          ),
    );
    if (res.ok) {
      setPage(res.page);
      setProblem(null);
      setAdded(true);
    }
  }

  async function remove() {
    setSending(true);
    setNote(null);
    const res = await deleteAnswers(id, phoneKey());
    writes.current++;
    setSending(false);
    setNote(
      res.ok
        ? 'Your report is removed.'
        : unsure(
            res.why,
            'No clear answer came back, so your report may still be there. Check your connection and try again.',
          ),
    );
    if (res.ok) {
      setMine({});
      setAdded(false);
      setPage(res.page);
    }
  }

  const link = `${location.origin}/flight?f=${id}`;
  const invite = `${flight.airline}, ${flight.from} to ${flight.to}, scheduled ${hhmm(s)} on ${longDay(s)}. See the Part 19 marks for this flight and add what you saw: ${link}`;

  const top = page && STATUSES.reduce((a, b) => (page.status[b] > page.status[a] ? b : a));
  const ago = page?.lastAnswerAt ? Math.max(0, lagosNow() - lagosNow(Date.parse(page.lastAnswerAt))) : null;

  return (
    <div className="gate">
      <section className="panel gate-head">
        <Ticket airline={flight.airline} from={flight.from} to={flight.to} scheduled={s} />
        <div className="stack">
          <p className="pulse">
            <i className={problem ? 'dot' : 'dot on'} />{' '}
            {isSample ? 'Sample page. Reports here come from people trying Gateside.' : 'Open to anyone on this flight'}
          </p>
          <Title focus={false}>{page ? PAGE_LABEL(page.count) : 'Anonymous reports'}</Title>
          <p>
            {since < 0
              ? `Scheduled departure is in ${duration(since)}.`
              : over || isSample
                ? 'The airline has not confirmed anything here.'
                : `${duration(since)} since the scheduled departure.`}
          </p>
          <p className="small grey">
            Anonymous and unverified. This is not official flight status. Matched by airline, route, date and scheduled
            time.
          </p>
          <div className="buttons">
            <a
              className="btn second"
              href={`https://wa.me/?text=${encodeURIComponent(invite)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="share" /> Share on WhatsApp
            </a>
            <button className="btn second" onClick={async () => say((await copy(invite)) ? 'Copied.' : link)}>
              <Icon name="copy" /> Copy link
            </button>
          </div>
        </div>
      </section>

      <div className="gate-main">
        <section className="panel" aria-live="polite">
          <h2 className="section-title">What people reported</h2>
          {problem && (
            <div className="notice">
              <p>{FAILED[problem]}</p>
              <button className="chip-btn" onClick={() => void load()}>
                Try again
              </button>
            </div>
          )}
          {!page && !problem && (
            <div className="stack" aria-label="Loading reports">
              <div className="bone" />
              <div className="bone" />
              <div className="bone" />
            </div>
          )}
          {page?.count === 0 && (
            <div className="empty">
              <span className="tile">
                <Icon name="users" />
              </span>
              <p>No one has added a report yet. Yours can be the first, and others at the gate will see it here.</p>
            </div>
          )}
          {page && page.count > 0 && (
            <>
              {YESNO_KEYS.map((k) => {
                const t = page.tallies[k];
                const all = t.yes + t.no + t.not_sure;
                if (all === 0) return null;
                return (
                  <div className="tally" key={k}>
                    <p>
                      {QUESTIONS.find((q) => q.key === k)!.tally}:{' '}
                      <span className="mono">
                        {t.yes} yes, {t.no} no{t.not_sure > 0 && `, ${t.not_sure} not sure`}.
                      </span>
                    </p>
                    <span className="meter" aria-hidden="true">
                      <i style={{ width: `${(t.yes / all) * 100}%` }} />
                      <b style={{ width: `${(t.no / all) * 100}%` }} />
                    </span>
                  </div>
                );
              })}
              {page.times.map((t) => (
                <p className="tally" key={t.kind + t.time}>
                  {t.kind === 'left' ? 'Left at' : 'New time given'}:{' '}
                  <span className="mono">
                    {spoken(t.time)} ({reports(t.count)})
                  </span>
                </p>
              ))}
              {top && page.status[top] > 0 && (
                <p className="tally">
                  {STATUSES.filter((x) => page.status[x] === page.status[top]).length > 1
                    ? 'Reports disagree. One view:'
                    : 'Most say:'}{' '}
                  {STATUS_LABEL[top]} <span className="mono">({reports(page.status[top])})</span>
                </p>
              )}
              {TOLD_VIA.some((v) => page.toldVia[v] > 0) && (
                <p className="tally">
                  How they were told:{' '}
                  {TOLD_VIA.filter((v) => page.toldVia[v] > 0)
                    .map((v) => `${TOLD_LABEL[v]} ${page.toldVia[v]}`)
                    .join(', ')}
                  .
                </p>
              )}
              {ago !== null && (
                <p className="small grey">Last answer {ago === 0 ? 'just now' : `${duration(ago)} ago`}.</p>
              )}
            </>
          )}
          <p className="small grey">One device, one report. None of it changes your own claim.</p>
        </section>

        <section className="panel">
          <h2 className="section-title">The Part 19 marks for this flight</h2>
          <Timeline
            scheduled={s}
            result={{ ...r, outcomeUnknown: true, marks: r.marks.map((m) => ({ ...m, ahead: '' })) }}
          />
          <button className="btn" onClick={onMine}>
            Check what applies to me <Icon name="next" />
          </button>
        </section>

        <details className="more boxed">
          <summary>Complaining together</summary>
          {['19.24.1.6', '19.24.1.5'].map((c) => (
            <div className="quote" key={c}>
              <span className="mono small grey">{c}</span>
              <blockquote>{findClause(c)!.text}</blockquote>
            </div>
          ))}
        </details>
      </div>

      <section className="panel form gate-form" aria-label="Add what you saw">
        <div className="lines">
          <h2 className="section-title">Add what you saw</h2>
          <p className="small grey">No name, no account. Answer any one of these.</p>
        </div>
        {questions.map((q) => (
          <Options
            key={q.key}
            row
            legend={q.text}
            value={mine[q.key] ?? ''}
            options={YES_NO_UNSURE}
            onChange={(v) => setMine({ ...mine, [q.key]: v })}
          />
        ))}
        <Options
          legend="What is the flight doing now?"
          value={mine.status ?? ''}
          options={STATUSES.map((s) => [s, STATUS_LABEL[s]] as const)}
          onChange={(status) => setMine({ ...mine, status })}
        />
        {needsTime && (
          <div className="field open">
            <label htmlFor="status-time">{mine.status === 'left' ? 'It left at' : 'New departure time'}</label>
            <input
              id="status-time"
              type="time"
              value={(mine.statusTime ?? '').replace('+1 ', '')}
              onChange={(e) =>
                setMine({
                  ...mine,
                  statusTime: e.target.value
                    ? (mine.statusTime?.startsWith('+1 ') ? '+1 ' : '') + e.target.value
                    : undefined,
                })
              }
            />
            {mine.statusTime && (
              <Check
                checked={mine.statusTime.startsWith('+1 ')}
                onChange={(next) =>
                  setMine({ ...mine, statusTime: (next ? '+1 ' : '') + mine.statusTime!.replace('+1 ', '') })
                }
              >
                That is the next day
              </Check>
            )}
          </div>
        )}
        <Options
          legend="How were you told?"
          value={mine.toldVia ?? ''}
          options={TOLD_VIA.map((v) => [v, TOLD_LABEL[v]] as const)}
          onChange={(toldVia) => setMine({ ...mine, toldVia })}
        />
        <div className="stack">
          <button className="btn" disabled={!answered || sending} onClick={send}>
            {sending ? 'Sending' : added ? 'Update my report' : 'Add my report'}
          </button>
          <p role="status" className={added ? 'saved' : undefined}>
            {added && <Icon name="check" size={18} />} {note}
          </p>
          <button className="link center" type="button" disabled={sending} onClick={remove}>
            Remove my report
          </button>
        </div>
      </section>
    </div>
  );
}
