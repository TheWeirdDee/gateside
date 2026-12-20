import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { evaluate, isDue, refundCard, type Facts } from '../../rules/engine';
import {
  airlineLetter,
  checklist,
  emptyDetails,
  ncaaComplaint,
  readyToFile,
  sampleDetails,
  sentDay,
  SUBJECT,
  type Details,
} from '../../pack/pack';
import { calendarFile, calendarName, dueDay } from '../../pack/calendar';
import { copy, download, person, share } from '../../lib/browser';
import { isoDate, longDay, type Minute } from '../../lib/time';
import { Check, FlightLine, Options, Tag, Title, YES_NO_UNSURE } from './parts';

const PORTAL = 'https://cpd.ncaa.gov.ng/complaints/new';

interface Props {
  facts: Facts;
  isSample: boolean;
  now: Minute;
  /** The real clock, which the sample does not follow. */
  live: Minute;
  details: Details;
  setDetails: (d: Details) => void;
  /** The minute the letter was written. Null while the details are still being filled in. */
  written: Minute | null;
  onWrite: (at: Minute | null) => void;
  onFlight: (() => void) | null;
  say: (text: string) => void;
}

export function PackScreen(props: Props) {
  return props.written === null ? <DetailsForm {...props} /> : <Documents {...props} written={props.written} />;
}

function DetailsForm({ facts, isSample, now, details: d, setDetails, onWrite, say }: Props) {
  const [errors, setErrors] = useState<{ name?: string; contact?: string }>({});
  const [remember, setRemember] = useState(() => !isSample && person.read() !== null);
  const form = useRef<HTMLFormElement>(null);
  const r = evaluate(facts, now);
  const set = (change: Partial<Details>) => setDetails({ ...d, ...change });

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = {
      ...(d.name.trim() ? {} : { name: 'Type your name.' }),
      ...(d.contact.trim() ? {} : { contact: 'Add a phone number or an email.' }),
    };
    setErrors(found);
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!isSample) person.write(remember ? { name: d.name.trim(), contact: d.contact.trim() } : null);
    onWrite(now);
  }

  const field = (
    key: 'name' | 'reference' | 'flightNumber' | 'contact' | 'airlineEmail',
    label: string,
    help?: string,
  ) => {
    const error = key === 'name' || key === 'contact' ? errors[key] : undefined;
    return (
      <div className="field">
        <label htmlFor={key}>{label}</label>
        <input
          id={key}
          value={d[key]}
          maxLength={120}
          autoComplete={key === 'name' ? 'name' : 'off'}
          onChange={(e) => set({ [key]: e.target.value })}
          {...(error ? { 'aria-invalid': true, 'aria-describedby': `error-${key}` } : {})}
        />
        {help && <p className="small grey">{help}</p>}
        {error && (
          <p className="error" role="alert" id={`error-${key}`}>
            {error}
          </p>
        )}
      </div>
    );
  };
  const asked = (
    key: 'gotReason' | 'gotRefreshments' | 'gotCalls' | 'gotNotice' | 'gotHotel' | 'gotTransport',
    legend: string,
  ) => <Options row legend={legend} value={d[key]} options={YES_NO_UNSURE} onChange={(v) => set({ [key]: v })} />;

  return (
    <div className="grid cols">
      <form className="form c1-6" onSubmit={submit} noValidate ref={form}>
        <div className="lines">
          <Title>Your details for the letter</Title>
          <p>These stay on this device. Nothing goes out until you copy, share, print or email it yourself.</p>
          <FlightLine f={facts} />
        </div>
        {isSample && (
          <button className="btn second" type="button" onClick={() => set(sampleDetails)}>
            Use sample details
          </button>
        )}
        {field('name', 'Full name')}
        {field('reference', 'Booking reference or ticket number (optional)')}
        {field('flightNumber', 'Flight number (optional)')}
        {field('contact', "Phone or email for the airline's reply")}
        {refundCard(r) && (
          <Options
            legend="What do you want? Pick one"
            value={d.want}
            options={[
              ['money', 'My money back'],
              ['next', 'The next available flight'],
              ['later', 'A flight on a later date I choose'],
            ]}
            onChange={(want) => set({ want })}
          />
        )}
        {r.late > 30 && isDue(r, 'reason') && asked('gotReason', 'Did they give a reason within 30 minutes?')}
        {(isDue(r, 'notice') || isDue(r, 'c_notice')) &&
          asked('gotNotice', 'Did you get a written notice of your rights?')}
        {isDue(r, 'refreshments') && asked('gotRefreshments', 'Did you get refreshments?')}
        {isDue(r, 'refreshments') && asked('gotCalls', 'Were you offered calls or messages?')}
        {isDue(r, 'hotel') && asked('gotHotel', 'Did they offer a hotel?')}
        {isDue(r, 'hotel') && asked('gotTransport', 'Did they offer transport to it?')}
        {field(
          'airlineEmail',
          "Airline's customer-care email (optional)",
          "It is on your ticket or the airline's website.",
        )}
        {!isSample && (
          <Check checked={remember} onChange={setRemember}>
            Remember my name and contact on this device. Leave this off on a shared phone.
          </Check>
        )}
        <button className="btn" type="submit">
          Write my letter
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            person.write(null);
            setRemember(false);
            setDetails(emptyDetails);
            say('Your details are cleared from this device.');
          }}
        >
          Clear my details
        </button>
      </form>
      <aside className="c7-12 laptop-only" aria-label="Preview of the letter">
        <div className="paper">{airlineLetter(facts, r, d, now, isSample)}</div>
      </aside>
    </div>
  );
}

const TABS = [
  ['letter', 'Airline letter'],
  ['complaint', 'NCAA complaint'],
  ['refund', 'Refund date'],
] as const;
type Tab = (typeof TABS)[number][0];

const SENT = [
  ['not_sent', 'Not sent yet'],
  ['waiting', 'Sent, waiting for an answer'],
  ['unresolved', 'Sent, and not resolved'],
  ['resolved', 'Resolved'],
] as const;

/** A document the passenger can edit before it goes anywhere. It grows with its text. */
function Paper({
  label,
  text,
  onChange,
  testId,
}: {
  label: string;
  text: string;
  onChange: (t: string) => void;
  testId: string;
}) {
  return (
    <textarea
      className="paper"
      aria-label={label}
      data-testid={testId}
      spellCheck={false}
      rows={text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 52)), 2)}
      value={text}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Documents({
  facts,
  isSample,
  live,
  details: d,
  setDetails,
  written,
  onWrite,
  onFlight,
  say,
}: Props & { written: Minute }) {
  const [tab, setTab] = useState<Tab>('letter');
  const [attached, setAttached] = useState<string[]>([]);
  const [edited, setEdited] = useState<{ letter?: string; complaint?: string }>({});
  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone('share' in navigator && window.matchMedia('(pointer: coarse)').matches), []);
  const r = evaluate(facts, written);
  const today = isSample ? written : live;
  const letter = edited.letter ?? airlineLetter(facts, r, d, written, isSample);
  const complaint = edited.complaint ?? ncaaComplaint(facts, r, d, today, attached, isSample);
  const ready = readyToFile(d, today);
  // An answer below the complaint rewrites it, so an earlier edit does not hide the change.
  const answer = (change: Partial<Details>) => {
    setDetails({ ...d, ...change });
    setEdited((e) => ({ letter: e.letter }));
  };

  const copyText = async (text: string) =>
    say((await copy(text)) ? 'Copied.' : 'This browser blocked copying. Select the text and copy it.');
  const shareLetter = async () => {
    if (!(await share({ title: SUBJECT, text: letter }))) await copyText(letter);
  };
  const mail = `mailto:${encodeURIComponent(d.airlineEmail.trim())}?subject=${encodeURIComponent(
    `${SUBJECT}: ${facts.airline}, ${facts.from} to ${facts.to}, ${longDay(facts.scheduled)}`,
  )}&body=${encodeURIComponent(letter.replace(/\n/g, '\r\n'))}`;
  const save = (paid: 'cash' | 'non_cash') =>
    download(
      calendarName(facts),
      calendarFile(facts, sentDay(d, today)!, paid, Date.now()),
      'text/calendar;charset=utf-8',
    );

  function arrows(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length]![0];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <>
      <div className="cols no-print" data-shot="pack">
        <div className="lines">
          <Title>Your claim pack</Title>
          <FlightLine f={facts} />
          {isSample && <p className="label">Sample details, not a real person.</p>}
        </div>
        <div className="pack cols">
          <div className="tabs" role="tablist" aria-label="Claim pack" onKeyDown={arrows}>
            {TABS.map(([id, text]) => (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                aria-selected={tab === id}
                aria-controls="panel"
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
              >
                {text}
              </button>
            ))}
          </div>

          <div className="doc stack" id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'letter' && (
              <>
                <p className="small grey">
                  {isSample
                    ? 'A sample to learn from. It is marked so nobody can mistake it for a real claim.'
                    : 'Read it and change anything that is not right. Every fact in it came from you.'}
                </p>
                <Paper
                  label="Airline letter"
                  testId="letter"
                  text={letter}
                  onChange={(t) => setEdited({ ...edited, letter: t })}
                />
              </>
            )}
            {tab === 'complaint' && (
              <>
                <div className="card">
                  <h2 className="section-title">
                    {ready ? 'Ready to file' : 'Prepare now. Write to the airline first.'}
                  </h2>
                  <p>
                    NCAA takes a complaint after you have told the airline and the matter is not resolved. It asks for a
                    copy of your letter. <Tag clause="19.24.1.3" /> <Tag clause="19.24.1.4" />
                  </p>
                </div>
                <SentFields d={d} today={today} onChange={answer} />
                <fieldset className="field">
                  <legend>What will you attach? Tick what you have</legend>
                  <ul>
                    {checklist.map((c) => (
                      <li key={c.clause}>
                        <label className="check" style={{ padding: '8px 0', alignItems: 'start' }}>
                          <input
                            type="checkbox"
                            checked={attached.includes(c.short)}
                            onChange={(e) => {
                              setAttached(
                                checklist
                                  .map((x) => x.short)
                                  .filter((x) => (x === c.short ? e.target.checked : attached.includes(x))),
                              );
                              setEdited({ letter: edited.letter });
                            }}
                          />
                          <span>
                            {c.text} <Tag clause={c.clause} />
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
                <Paper
                  label="NCAA complaint"
                  testId="complaint"
                  text={complaint}
                  onChange={(t) => setEdited({ ...edited, complaint: t })}
                />
                <p className="small grey">
                  The portal's form also asks for your email, your address, the terminal, the flight number and your
                  6-character booking reference. Gateside does not file it. You do.
                </p>
              </>
            )}
            {tab === 'refund' && (
              <RefundDate facts={facts} d={d} r={r} today={today} isSample={isSample} onChange={answer} save={save} />
            )}
          </div>

          <div className="actions stack">
            {tab === 'letter' && (
              <>
                <button className="btn" onClick={() => copyText(letter)}>
                  Copy
                </button>
                {isSample ? null : phone ? (
                  <button className="btn second" onClick={shareLetter}>
                    Share
                  </button>
                ) : (
                  <a className="btn second" href={mail}>
                    Email it
                  </a>
                )}
                <button className="btn second" onClick={() => window.print()}>
                  Print or save as PDF
                </button>
              </>
            )}
            {tab === 'complaint' && (
              <>
                <button className="btn" onClick={() => copyText(complaint)}>
                  Copy
                </button>
                {isSample ? (
                  <p className="small grey">With a real flight, the link to NCAA's portal is here.</p>
                ) : (
                  <>
                    <a className="btn second" href={PORTAL} target="_blank" rel="noreferrer">
                      Open NCAA's portal
                    </a>
                    <p className="small">
                      Or write to <span style={{ overflowWrap: 'anywhere' }}>cpd@ncaa.gov.ng</span>
                    </p>
                  </>
                )}
              </>
            )}
            {onFlight && (
              <button className="link" onClick={onFlight}>
                Open this flight's shared page
              </button>
            )}
            <button className="link" onClick={() => onWrite(null)}>
              Change my details
            </button>
          </div>
        </div>
      </div>
      <div className="print-letter">{letter}</div>
    </>
  );
}

/** Nothing is taken as sent until the passenger says so and gives the day. */
function SentFields({ d, today, onChange }: { d: Details; today: Minute; onChange: (c: Partial<Details>) => void }) {
  const asksDay = d.sent !== '' && d.sent !== 'not_sent';
  return (
    <>
      <Options
        legend="Your letter to the airline"
        value={d.sent}
        options={SENT}
        onChange={(sent) => onChange({ sent })}
      />
      {asksDay && (
        <div className="field">
          <label htmlFor="sent-on">The day you sent it</label>
          <input
            id="sent-on"
            type="date"
            max={isoDate(today)}
            value={d.sentOn}
            onChange={(e) => onChange({ sentOn: e.target.value })}
          />
          {d.sentOn !== '' && sentDay(d, today) === null && (
            <p className="error" role="alert">
              That day has not come yet. Check it.
            </p>
          )}
        </div>
      )}
    </>
  );
}

function RefundDate({
  facts,
  d,
  r,
  today,
  isSample,
  onChange,
  save,
}: {
  facts: Facts;
  d: Details;
  r: ReturnType<typeof evaluate>;
  today: Minute;
  isSample: boolean;
  onChange: (c: Partial<Details>) => void;
  save: (paid: 'cash' | 'non_cash') => void;
}) {
  const refund = refundCard(r);
  if (!refund) return <p>No refund applies on these facts, so there is no refund date.</p>;
  if (d.want === '') return <p>Your letter does not say what you want. Pick "My money back" to plan a refund date.</p>;
  if (d.want !== 'money') return <p>Your letter asks for another flight, so there is no refund date.</p>;
  const asked = sentDay(d, today);
  return (
    <div className="stack" style={{ gap: 24 }}>
      <p>The count starts when you ask for the refund, so tell Gateside when the letter went.</p>
      <SentFields d={d} today={today} onChange={onChange} />
      {isSample && asked === null && (
        <button className="btn second" onClick={() => onChange({ sent: 'waiting', sentOn: isoDate(today) })}>
          Use a sample date
        </button>
      )}
      {asked !== null && facts.payment !== 'cash' && (
        <section className="card">
          {facts.payment === 'not_sure' && <h2 className="label">If you paid by transfer or card</h2>}
          <p className="text">
            You asked on {longDay(asked)}. Day 14 is {longDay(dueDay(asked))}.
          </p>
          <p>
            A planning date. Part 19 does not say which day the 14 days start, or whether they are working days. This
            counts calendar days from the day you asked.
          </p>
          <div>
            <Tag clause="19.9.1.1(a)" />
          </div>
          <button className="btn" onClick={() => save('non_cash')}>
            Download calendar reminder
          </button>
        </section>
      )}
      {asked !== null && facts.payment !== 'non_cash' && (
        <section className="card">
          {facts.payment === 'not_sure' && <h2 className="label">If you paid in cash</h2>}
          <p className="text">A cash refund on a domestic flight is due immediately. 19.9.1.1(a).</p>
          <button className={facts.payment === 'cash' ? 'btn' : 'btn second'} onClick={() => save('cash')}>
            Download a reminder for the next day
          </button>
        </section>
      )}
      {asked !== null && (
        <p className="small grey">
          The file holds the airline, the route and the dates. Your calendar app may sync it to its own servers.
        </p>
      )}
    </div>
  );
}
