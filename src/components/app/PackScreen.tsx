import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { card, evaluate, isDue, refundCard, type Facts } from '../../rules/engine';
import {
  airlineDoc,
  checklist,
  list,
  citedIn,
  complaintDoc,
  emptyDetails,
  followUpDoc,
  missingFacts,
  readyToFile,
  SAMPLE_LINE,
  sampleDetails,
  sentDay,
  subjectIn,
  type Details,
} from '../../pack/pack';
import { calendarFile, calendarName, dueDay } from '../../pack/calendar';
import { copy, download, leaving, share } from '../../lib/browser';
import { DAY, isoDate, longDay, type Minute } from '../../lib/time';
import { sourceOf } from '../../rules/clauses';
import { Icon } from '../art/Icon';
import type { Edit, Journey } from './journey';
import { basisOf, changesIn, leftIn } from './review';
import { Ask, Changed, Check, FlightLine, Options, Tag, Title, YES_NO_UNSURE } from './parts';

const PORTAL = 'https://cpd.ncaa.gov.ng/complaints/new';

interface Props {
  facts: Facts;
  journey: Journey;
  showDocuments: boolean;
  now: Minute;
  /** The real clock, which the sample does not follow. */
  live: Minute;
  update: (change: Partial<Journey>) => void;
  onWrite: () => void;
  onDetails: () => void;
  onResult: () => void;
  onEditFlight: () => void;
  onFlight: (() => void) | null;
  say: (text: string) => void;
}

export const PackScreen = (props: Props) =>
  props.showDocuments && props.journey.written !== null ? (
    <Documents {...props} written={props.journey.written} />
  ) : (
    <DetailsForm {...props} />
  );

const WANTS = [
  ['money', 'My money back'],
  ['next', 'The next available flight'],
  ['later', 'A flight on a later date I choose'],
] as const;

/** Off unless chosen: what a reload of this tab may bring back. */
const Keep = ({ journey, update }: Pick<Props, 'journey' | 'update'>) => (
  <Check checked={journey.keep} onChange={(keep) => update({ keep })}>
    Keep this claim if the page reloads
    <small>In this tab only, until you close it. Leave it off on a shared device.</small>
  </Check>
);

function DetailsForm({ facts, journey, now, update, onWrite, onEditFlight, say }: Props) {
  const { isSample, details: d } = journey;
  const [errors, setErrors] = useState<{ name?: string; contact?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const r = evaluate(facts, now);
  const set = (change: Partial<Details>) => update({ details: { ...d, ...change } });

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
    onWrite();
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
  ) => (
    <Options inline row legend={legend} value={d[key]} options={YES_NO_UNSURE} onChange={(v) => set({ [key]: v })} />
  );
  // However short the delay: the 30 minutes are the time allowed for giving a reason.
  const asksReason = card(r, 'reason') !== undefined;
  const asksNotice = isDue(r, 'notice') || isDue(r, 'c_notice');
  const asksFood = isDue(r, 'refreshments');
  const asksHotel = isDue(r, 'hotel');
  const preview = airlineDoc(facts, r, d, now, isSample);

  return (
    <div className="split-app pack-details">
      <form className="panel form-panel form" onSubmit={submit} noValidate ref={form}>
        <div className="lines">
          <Title>Details for your letter</Title>
          <p className="grey">These stay on this device. Nothing goes out until you send it yourself.</p>
        </div>
        <div className="flight-chip">
          <FlightLine f={facts} />
          <button className="chip-btn" type="button" onClick={onEditFlight}>
            <Icon name="edit" size={16} /> Edit
          </button>
        </div>
        {journey.lost.claim && (
          <p className="notice" role="status">
            This page reloaded, so the details and letter you had here were cleared. That protects you on a shared
            device. Tick the box below to keep them next time.
          </p>
        )}
        {isSample && (
          <button className="btn second" type="button" onClick={() => set(sampleDetails)}>
            Use sample details
          </button>
        )}
        {field('name', 'Full name')}
        {field('contact', "Phone or email for the airline's reply")}
        {refundCard(r) && (
          <Options
            legend="What do you want? Pick one"
            value={d.want}
            options={WANTS}
            onChange={(want) => set({ want })}
          />
        )}
        {(asksReason || asksNotice || asksFood || asksHotel) && (
          <div className="given">
            <h2 className="given-title">What you were given</h2>
            {asksReason && asked('gotReason', 'Did they tell you the reason for the delay?')}
            {asksReason && d.gotReason === 'yes' && (
              <div className="field open reason-at">
                <label htmlFor="reason-at">
                  When did they tell you? <span className="grey">(optional)</span>
                </label>
                <input
                  id="reason-at"
                  type="time"
                  value={d.reasonAt}
                  onChange={(e) => set({ reasonAt: e.target.value })}
                />
              </div>
            )}
            {asksNotice && asked('gotNotice', 'Did you get a written notice of your rights?')}
            {asksFood && asked('gotRefreshments', 'Did you get refreshments?')}
            {asksFood && asked('gotCalls', 'Were you offered calls or messages?')}
            {asksHotel && asked('gotHotel', 'Did they offer a hotel?')}
            {asksHotel && asked('gotTransport', 'Did they offer transport to it?')}
          </div>
        )}
        <details className="more boxed" open={!!(d.reference || d.flightNumber || d.airlineEmail) || undefined}>
          <summary>
            <span>
              Booking reference and more <span className="grey">(optional)</span>
              <span className="small grey">Helps the airline find your booking</span>
            </span>
          </summary>
          <div className="form">
            <div className="pair wide">
              {field('reference', 'Booking reference or ticket number')}
              {field('flightNumber', 'Flight number')}
            </div>
            {field('airlineEmail', "Airline's customer-care email", "It is on your ticket or the airline's website.")}
          </div>
        </details>
        {!isSample && <Keep journey={journey} update={update} />}
        <div className="dock">
          <button className="btn" type="submit">
            {journey.written === null ? 'Write my letter' : 'Update my letter'} <Icon name="next" />
          </button>
        </div>
        <button
          className="link center"
          type="button"
          onClick={() => {
            update({ details: emptyDetails, edits: {}, attached: [], written: null });
            say('Your details and letter are cleared.');
          }}
        >
          Clear my details
        </button>
      </form>
      <aside className="rail letter-rail laptop-only" aria-label="Preview of the letter">
        <p className="rail-head">
          <span>Your letter so far</span>
          <span className="small grey">Fills in as you type</span>
        </p>
        <p className="kind">
          <strong>{preview.title}</strong>
          <span className="small grey">{preview.why}</span>
        </p>
        <div className="paper preview">{preview.text}</div>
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
  isSample,
}: {
  label: string;
  text: string;
  onChange: (t: string) => void;
  testId: string;
  isSample: boolean;
}) {
  return (
    <div className="sheet">
      {isSample && <p className="sheet-mark">Sample. Not a real claim. Do not send.</p>}
      <textarea
        className="paper"
        aria-label={label}
        data-testid={testId}
        spellCheck={false}
        rows={text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 52)), 2)}
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function Documents({
  facts,
  journey,
  live,
  update,
  written,
  onDetails,
  onResult,
  onEditFlight,
  onFlight,
  say,
}: Props & { written: Minute }) {
  const { isSample, details: d, edits, attached } = journey;
  const [tab, setTab] = useState<Tab>('letter');
  const [second, setSecond] = useState(false);
  const [copied, setCopied] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const note = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone('share' in navigator && window.matchMedia('(pointer: coarse)').matches), []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const r = evaluate(facts, written);
  const today = isSample ? written : live;
  const ready = readyToFile(d, today);
  const answer = (change: Partial<Details>) => update({ details: { ...d, ...change } });

  const followUp = followUpDoc(facts, r, d, written, today, !!edits.letter, isSample);
  const doc = tab === 'complaint' ? 'complaint' : second && followUp ? 'followUp' : 'letter';
  const now =
    doc === 'complaint'
      ? complaintDoc(facts, r, d, today, attached, isSample)
      : doc === 'followUp'
        ? followUp!
        : airlineDoc(facts, r, d, written, isSample);
  const made = now.text;
  const settled = d.sent === 'resolved';
  const edit: Edit | undefined = edits[doc];
  const text = edit?.text ?? made;
  const subject = subjectIn(text) ?? now.subject;
  /** What leaves the screen. A sample is always marked, even when the marker was edited out of the text. */
  const out = isSample && !text.startsWith(SAMPLE_LINE) ? `${SAMPLE_LINE}\n\n${text}` : text;
  const stale = edit !== undefined && edit.from !== made;
  const basis = basisOf(facts, r, d, attached, now.title);
  const changes = stale ? changesIn(edit.basis ?? basis, basis) : [];
  const old = stale ? leftIn(text, changes, basis) : [];
  const write = (t: string) => {
    const next = t === made ? undefined : { text: t, from: edit?.from ?? made, basis: edit ? edit.basis : basis };
    update({ edits: { ...edits, [doc]: next } });
  };

  /** Text written for older facts does not leave the screen until the passenger has looked at it. */
  const review = () => {
    note.current?.scrollIntoView({ block: 'center' });
    note.current?.focus({ preventScroll: true });
    say('Review the changes first.');
  };
  const copyText = async () => {
    const ok = await copy(out);
    setCopied(ok);
    say(ok ? 'Copied.' : 'This browser blocked copying. Select the text and copy it.');
  };
  const mail = `mailto:${encodeURIComponent(d.airlineEmail.trim())}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(out.replace(/\n/g, '\r\n'))}`;
  const save = (paid: 'cash' | 'non_cash') =>
    download(
      calendarName(facts),
      calendarFile(facts, sentDay(d, today)!, paid, Date.now()),
      'text/calendar;charset=utf-8',
    );

  // A saved PDF takes the page's title as its name, so it carries the subject of the document.
  useEffect(() => {
    let title = '';
    const before = () => {
      title = document.title;
      document.title = subject;
    };
    const after = () => (document.title = title || document.title);
    addEventListener('beforeprint', before);
    addEventListener('afterprint', after);
    return () => {
      removeEventListener('beforeprint', before);
      removeEventListener('afterprint', after);
    };
  }, [subject]);

  function arrows(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length]![0];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  const toolbar = (
    <div className="toolbar">
      <p className="doc-state" role="status">
        {stale ? (
          <>
            <i className="dot" /> Needs your review
          </>
        ) : edit ? (
          <>
            <i className="dot on" /> Edited by you
          </>
        ) : (
          <>
            <i className="dot" /> As Gateside wrote it
          </>
        )}
      </p>
      <button className="tool main" onClick={stale ? review : copyText}>
        <Icon name={copied ? 'check' : 'copy'} size={18} /> {copied ? 'Copied' : 'Copy'}
      </button>
      {doc !== 'complaint' &&
        !isSample &&
        (phone ? (
          <button
            className="tool"
            onClick={async () => {
              if (stale) return review();
              if (!(await share({ title: subject, text: out }))) await copyText();
            }}
          >
            <Icon name="share" size={18} /> Share
          </button>
        ) : (
          <a
            className="tool"
            href={stale ? '#panel' : mail}
            onClick={(e) => {
              if (!stale) return leaving.toMail();
              e.preventDefault();
              review();
            }}
          >
            <Icon name="mail" size={18} /> Email it
          </a>
        ))}
      <button className="tool" onClick={stale ? review : () => window.print()} aria-label="Print or save as PDF">
        <Icon name="print" size={18} /> Print
      </button>
    </div>
  );
  const kind = (
    <div className="kind">
      <strong>{now.title}</strong>
      <span className="small grey">{now.why}</span>
    </div>
  );
  const staleNote = stale && (
    <div className="notice stale" role="group" aria-label="Review the changes" tabIndex={-1} ref={note}>
      <p>
        <strong>Review this before it goes anywhere.</strong> Your facts changed after you edited it. Your words are
        still here, unchanged.
      </p>
      {changes.length > 0 ? <Changed changes={changes} /> : <p className="small grey">The standard wording changed.</p>}
      {old.length > 0 && (
        <p role="alert">
          Your text still says: <strong>{old.join(', ')}</strong>.
        </p>
      )}
      <div className="stale-actions">
        <button className="chip-btn" onClick={() => setReplacing(true)}>
          Replace with a new draft
        </button>
        <button
          className="chip-btn"
          onClick={() => {
            update({ edits: { ...edits, [doc]: { text, from: made, basis } } });
            say('Marked as reviewed.');
          }}
        >
          {old.length > 0 ? 'Use my words anyway' : 'I checked it, use my words'}
        </button>
      </div>
      <Ask open={replacing} title="Replace your words?" onClose={() => setReplacing(false)}>
        <p>Your edited text is erased and a new draft is written from the current facts.</p>
        <div className="pair">
          <button className="btn second" type="button" onClick={() => setReplacing(false)}>
            Keep my words
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setReplacing(false);
              update({ edits: { ...edits, [doc]: undefined } });
            }}
          >
            Replace
          </button>
        </div>
      </Ask>
    </div>
  );

  return (
    <>
      <div className="pack no-print">
        <div className="pack-head">
          <div className="lines">
            <Title>Your claim</Title>
            <div className="flight-chip">
              <FlightLine f={facts} />
              <button className="chip-btn" type="button" onClick={onEditFlight}>
                <Icon name="edit" size={16} /> Edit
              </button>
            </div>
            {isSample && <p className="small grey">Sample details, not a real person.</p>}
          </div>
          <div
            className="tabs"
            role="tablist"
            aria-label="Your claim"
            onKeyDown={arrows}
            style={{ '--at': TABS.findIndex(([t]) => t === tab) } as CSSProperties}
          >
            {TABS.map(([id, name]) => (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                aria-selected={tab === id}
                aria-controls="panel"
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="doc" id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab}>
          {tab === 'letter' && (
            <>
              {followUp && (
                <Options
                  row
                  legend={<span className="hidden-text">Which letter</span>}
                  value={second ? 'second' : 'first'}
                  options={[
                    ['first', 'First letter'],
                    ['second', 'Follow-up'],
                  ]}
                  onChange={(v) => setSecond(v === 'second')}
                />
              )}
              {kind}
              {toolbar}
              {staleNote}
              <Paper
                key={doc}
                label={doc === 'followUp' ? 'Follow-up letter' : 'Airline letter'}
                testId="letter"
                text={text}
                onChange={write}
                isSample={isSample}
              />
              <Sources text={text} missing={doc === 'letter' ? missingFacts(facts, r, d) : []} onAdd={onDetails} />
              <SentFields d={d} today={today} onChange={answer} />
              {followUp && !second && (
                <button className="btn second" onClick={() => setSecond(true)}>
                  Write a follow-up <Icon name="next" />
                </button>
              )}
            </>
          )}
          {tab === 'complaint' && (
            <>
              <section className={ready ? 'panel status ok' : 'panel status'}>
                <span className="tile">
                  <Icon name={ready ? 'check' : 'clock'} />
                </span>
                <div className="lines">
                  <h2 className="section-title">
                    {ready
                      ? 'Ready to file'
                      : settled
                        ? 'Resolved, so there is nothing to file'
                        : 'Prepare now. Write to the airline first.'}
                  </h2>
                  <p className="grey">
                    {settled && 'If that changes, choose "Sent, and not resolved" below. '}
                    NCAA takes a complaint after you have told the airline and the matter is not resolved. It asks for a
                    copy of your letter. <Tag clause="19.24.1.3" /> <Tag clause="19.24.1.4" />
                  </p>
                  {ready && !isSample && stale && (
                    <p>
                      <button className="btn second" onClick={review}>
                        Review your complaint first
                      </button>
                    </p>
                  )}
                  {ready && !isSample && !stale && (
                    <p>
                      <a className="btn second" href={PORTAL} target="_blank" rel="noreferrer">
                        Open NCAA's portal
                      </a>
                    </p>
                  )}
                  <p className="small grey">
                    {ready && !isSample
                      ? 'You file it yourself, there or by email to cpd@ncaa.gov.ng. The form also asks for your email, address, terminal, flight number and booking reference.'
                      : isSample
                        ? "With a real flight, the link to NCAA's portal appears here once it is ready."
                        : "The link to NCAA's portal appears here once it is ready. Gateside does not file it. You do."}
                  </p>
                </div>
              </section>
              <SentFields d={d} today={today} onChange={answer} />
              {!settled && (
                <>
                  <fieldset className="field">
                    <legend>What will you attach? Tick what you have</legend>
                    <ul className="attach">
                      {checklist.map((c) => (
                        <li key={c.clause}>
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={attached.includes(c.short)}
                              onChange={(e) =>
                                update({
                                  attached: checklist
                                    .map((x) => x.short)
                                    .filter((x) => (x === c.short ? e.target.checked : attached.includes(x))),
                                })
                              }
                            />
                            <span>
                              {c.text} <Tag clause={c.clause} />
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                  {toolbar}
                  {staleNote}
                  <Paper label="NCAA complaint" testId="complaint" text={text} onChange={write} isSample={isSample} />
                  <Sources text={text} missing={missingFacts(facts, r, d)} onAdd={onDetails} />
                </>
              )}
            </>
          )}
          {tab === 'refund' && (
            <RefundDate facts={facts} d={d} r={r} today={today} isSample={isSample} onChange={answer} save={save} />
          )}
        </div>

        <aside className="rail pack-rail">
          <section className="panel">
            <h2 className="section-title">What happens next</h2>
            <ol className="progress">
              <li className={sentDay(d, today) !== null ? 'done' : 'on'}>
                <strong>Send the letter to the airline</strong>
                <span>
                  {sentDay(d, today) !== null ? `Sent ${longDay(sentDay(d, today)!)}` : 'Copy, share or email it'}
                </span>
              </li>
              <li className={d.sent === 'resolved' || ready ? 'done' : d.sent === 'waiting' ? 'on' : undefined}>
                <strong>Wait for their answer</strong>
                <span>{d.sent === 'resolved' ? 'Resolved' : 'Keep a copy of what they say'}</span>
              </li>
              <li className={ready ? 'on' : undefined}>
                <strong>If it is not resolved, file with NCAA</strong>
                <span>{ready ? 'Your complaint is ready' : 'The complaint stays a draft until then'}</span>
              </li>
            </ol>
          </section>
          <div className="panel list">
            <button className="row-btn" onClick={onDetails}>
              <Icon name="edit" />
              <span>Change my details</span>
              <Icon name="next" size={16} />
            </button>
            <button className="row-btn" onClick={onResult}>
              <Icon name="back" />
              <span>Back to what applies</span>
              <Icon name="next" size={16} />
            </button>
            {onFlight && (
              <button className="row-btn" onClick={onFlight}>
                <Icon name="users" />
                <span>Open this flight's shared page</span>
                <Icon name="next" size={16} />
              </button>
            )}
          </div>
          {!isSample && (
            <div className="keep">
              <Keep journey={journey} update={update} />
            </div>
          )}
        </aside>
      </div>
      <div className="print-letter">
        {settled && tab === 'complaint'
          ? 'This matter is marked as resolved, so there is no complaint to print.'
          : stale
            ? 'This document is out of date. Review the changes in Gateside, then print it again.'
            : out}
      </div>
    </>
  );
}

/** What the text rests on: each clause it cites, in the words Gateside checked, and what would help it. */
function Sources({ text, missing, onAdd }: { text: string; missing: string[]; onAdd: () => void }) {
  const cited = citedIn(text);
  const unknown = cited.filter((c) => !c.record).map((c) => c.cited);
  const records = [...new Set(cited.map((c) => c.record).filter((c) => c !== undefined))];
  return (
    <div className="sources">
      {unknown.length > 0 && (
        <p className="notice" role="alert">
          Gateside has no record of <strong>{unknown.join(', ')}</strong>. Check the number, or take it out.
        </p>
      )}
      {missing.length > 0 && (
        <p className="small grey">
          It is easier to act on with {list(missing, 'and')}.{' '}
          <button className="link" type="button" onClick={onAdd}>
            Add to my details
          </button>
        </p>
      )}
      <details className="more boxed">
        <summary>
          <span>
            {records.length === 1 ? 'The clause' : `The ${records.length} clauses`} behind this document
            <span className="small grey">Everything else in it came from your answers</span>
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
  );
}

/** Nothing is taken as sent until the passenger says so and gives the day. */
function SentFields({ d, today, onChange }: { d: Details; today: Minute; onChange: (c: Partial<Details>) => void }) {
  const asksDay = d.sent !== '' && d.sent !== 'not_sent';
  return (
    <>
      <Options
        legend="Have you sent your letter to the airline?"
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
          {sentDay(d, today) !== null && <p className="small grey">{longDay(sentDay(d, today)!)}.</p>}
          {d.sentOn !== '' && sentDay(d, today) === null && (
            <p className="error" role="alert">
              That day has not come yet. Check it.
            </p>
          )}
        </div>
      )}
      {d.sent === 'unresolved' && (
        <Options
          legend="Has the airline replied?"
          row
          value={d.reply}
          options={[
            ['none', 'No reply'],
            ['answered', 'Yes, but not settled'],
          ]}
          onChange={(reply) => onChange({ reply })}
        />
      )}
    </>
  );
}

/** Whole weeks from the day asked to day 14, so the wait can be seen. */
function Weeks({ asked }: { asked: Minute }) {
  const due = dueDay(asked);
  const monday = asked - ((Math.floor(asked / DAY) + 3) % 7) * DAY;
  const days = Array.from({ length: Math.ceil((due + DAY - monday) / DAY / 7) * 7 }, (_, i) => monday + i * DAY);
  return (
    <div className="weeks" aria-hidden="true">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => (
        <span className="weekday" key={i}>
          {x}
        </span>
      ))}
      {days.map((m, i) => (
        <span
          key={m}
          style={{ '--i': i } as CSSProperties}
          className={m === asked ? 'asked' : m === due ? 'due' : m > asked && m < due ? 'between' : undefined}
        >
          {new Date(m * 60000).getUTCDate()}
        </span>
      ))}
    </div>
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
  if (!refundCard(r)) return <p className="notice">No refund applies on these facts, so there is no refund date.</p>;
  if (d.want !== 'money')
    return (
      <>
        <p className="notice">
          {d.want === ''
            ? 'Your letter does not say what you want yet. A refund date needs "My money back".'
            : 'Your letter asks for another flight, so there is no refund date.'}
        </p>
        <Options
          legend="What do you want? Pick one"
          value={d.want}
          options={WANTS}
          onChange={(want) => onChange({ want })}
        />
      </>
    );
  const asked = sentDay(d, today);
  return (
    <>
      <p>The count starts when you ask for the refund, so tell Gateside when the letter went.</p>
      <SentFields d={d} today={today} onChange={onChange} />
      {isSample && asked === null && (
        <button className="btn second" onClick={() => onChange({ sent: 'waiting', sentOn: isoDate(today) })}>
          Use a sample date
        </button>
      )}
      {asked !== null && facts.payment !== 'cash' && (
        <section className="panel refund">
          <Weeks asked={asked} />
          <div className="stack">
            {facts.payment === 'not_sure' && <h2 className="small grey">If you paid by transfer or card</h2>}
            <p className="text">
              You asked on {longDay(asked)}. Day 14 is {longDay(dueDay(asked))}.
            </p>
            <p className="small grey">
              A planning date. Part 19 does not say which day the 14 days start, or whether they are working days. This
              counts calendar days from the day you asked. <Tag clause="19.9.1.1(a)" />
            </p>
            <button className="btn" onClick={() => save('non_cash')}>
              <Icon name="calendar" /> Download calendar reminder
            </button>
          </div>
        </section>
      )}
      {asked !== null && facts.payment !== 'non_cash' && (
        <section className="panel stack">
          {facts.payment === 'not_sure' && <h2 className="small grey">If you paid in cash</h2>}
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
    </>
  );
}
