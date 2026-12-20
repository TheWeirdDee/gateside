import { describe, expect, test } from 'vitest';
import { evaluate, type Facts } from '../../src/rules/engine';
import { RESERVED } from '../../src/rules/wording';
import {
  airlineDoc,
  citedIn,
  complaintDoc,
  emptyDetails,
  followUpDoc,
  missingFacts,
  readyToFile,
  subjectIn,
  type Details,
} from '../../src/pack/pack';
import { at } from '../../src/lib/time';

/** What each document says, in full and in meaning, for the situations passengers bring. */
const on = (time: string, date = '2026-12-14') => at(date, time);
const now = at('2026-12-20', '09:30');
const me: Details = { ...emptyDetails, name: 'Test Person', contact: 'person@example.test' };
const base: Facts = {
  event: 'delay',
  airline: 'Ibom Air',
  from: 'Calabar',
  to: 'Ilorin',
  scheduled: on('06:06'),
  airportClosed: false,
  payment: 'not_sure',
};
const left = (time: string, over: Partial<Facts> = {}): Facts => ({
  ...base,
  status: 'left',
  leftAt: on(time),
  ...over,
});
const write = (f: Facts, d: Partial<Details> = {}, written = now) =>
  airlineDoc(f, evaluate(f, written), { ...me, ...d }, written);
const cites = (text: string) => citedIn(text).map((c) => c.cited);
/** Words that state a breach, which no document may do for the passenger. */
const ACCUSES = /\b(breach(ed)?|violat\w+|fail(ed|ure)|unlawful\w*|negligen\w+|in contravention)\b/i;

test('1. left 14 minutes late, and no word on whether a reason was given', () => {
  const d = write(left('06:20'));
  expect(d.kind).toBe('explanation');
  expect(d.text).toMatchSnapshot();
  expect(d.text).toContain(
    'I would be grateful if Ibom Air would:\n\n1. Provide a written explanation for the delay.\n2. Confirm whether, and when,',
  );
  expect(d.text).not.toMatch(/I was not|compensation|reimburse|refreshments|deadline|days/i);
  expect(cites(d.text)).toEqual(['19.6.1.1', '19.22.1.1', '19.24.1.3']);
});

describe('2. a reason was given', () => {
  test('in time: the letter asks only for it in writing', () => {
    const d = write(left('06:20'), { gotReason: 'yes', reasonAt: '06:15' });
    expect(d.title).toBe('Request for Written Confirmation of the Reason for Flight Delay');
    expect(d.text).toContain('a delay of 14 minutes. I was given a reason at 06:15 WAT.');
    expect(cites(d.text)).toEqual(['19.22.1.1', '19.24.1.3']);
    expect(d.text).not.toMatch(/after that time|whether, and when|not given/);
  });
  test('late: the time is stated beside the time allowed, and nothing more', () => {
    const d = write(left('08:00'), { gotReason: 'yes', reasonAt: '07:10' });
    expect(d.text).toContain(
      'For this flight, that was by 06:36 WAT. I was given a reason at 07:10 WAT, after that time.',
    );
  });
  test('with no time, the letter gives none and Gateside asks for it', () => {
    const f = left('06:20');
    expect(write(f, { gotReason: 'yes' }).text).toContain('I was given a reason.');
    expect(missingFacts(f, evaluate(f, now), { ...me, gotReason: 'yes' })).toContain(
      'the time you were given the reason',
    );
  });
  test('a reason after midnight belongs to the next day', () => {
    const f = { ...base, scheduled: on('23:50'), status: 'left' as const, leftAt: on('01:00', '2026-12-15') };
    expect(write(f, { gotReason: 'yes', reasonAt: '00:05' }).text).toContain(
      'I was given a reason at 00:05 WAT on Tuesday, 15 December 2026.',
    );
  });
});

describe('3. the passenger says no reason was given', () => {
  test('in a short delay it is stated, and still a question', () => {
    const d = write(left('06:20'), { gotReason: 'no' });
    expect(d.kind).toBe('explanation');
    expect(d.text).toContain('I was not given a reason.');
    expect(d.text).not.toContain('Confirm whether, and when');
  });
  test('in a longer one it is a formal complaint', () => {
    const d = write(left('07:30'), { gotReason: 'no' });
    expect(d.kind).toBe('complaint');
    expect(d.subject).toBe('Formal Complaint about Flight Delay: Calabar to Ilorin, 14 December 2026');
    expect(d.why).toBe('You said you did not get the reason for the delay.');
  });
});

describe('4. over two hours, and no refreshments', () => {
  test('afterwards it is raised as something missed', () => {
    const d = write(left('08:40'), { gotRefreshments: 'no', gotCalls: 'yes' });
    expect(d.kind).toBe('complaint');
    expect(d.text).toContain(
      'For this flight, that was from 08:06 WAT. I was offered telephone calls or messages. I was not offered refreshments.',
    );
    expect(d.text).toContain('Explain in writing why refreshments were not offered.');
    expect(d.text).not.toContain('while I wait');
  });
  test('while waiting it is asked for', () => {
    const written = on('08:40');
    const d = write({ ...base, status: 'waiting' }, { gotRefreshments: 'no' }, written);
    expect(d.kind).toBe('assistance');
    expect(d.text).toContain(
      'As at 08:40 WAT, I am still waiting, 2 hours 34 minutes after the scheduled departure time.',
    );
    expect(d.text).toContain('Provide refreshments and two telephone calls, SMS or emails while I wait.');
  });
  test('not sure is not a no', () => {
    const d = write(left('08:40'));
    expect(d.kind).toBe('explanation');
    expect(d.text).not.toMatch(/refreshments|19\.6\.1\.1\(a\)/);
  });
});

test('5. over three hours, refund asked for', () => {
  const f = left('10:00', {
    travelled: 'no',
    fareKobo: 8_500_000,
    payment: 'non_cash',
    booking: 'yes',
    checkedIn: 'yes',
  });
  const d = write(f, { want: 'money', reference: 'ABC123', flightNumber: 'XX 101' });
  expect(d.kind).toBe('refund');
  expect(d.text).toMatchSnapshot();
  expect(d.text).toContain(
    'for which I paid ₦85,000, under Clause 19.9.1.1(a). I did not pay in cash, for which that Clause requires reimbursement within 14 days.',
  );
  expect(d.text).not.toMatch(/Re-route me|[Cc]ompensation of/);
});

test('6. a long delay, where the texts differ on compensation', () => {
  const d = write(left('14:00', { fareKobo: 8_500_000, travelled: 'yes' }));
  expect(d.kind).toBe('explanation');
  expect(d.text).toContain('I raise this as a question, and do not assert that compensation is payable.');
  expect(d.text).toContain('State whether it accepts that Clause 19.6.1.1(d) applies to this delay');
  expect(d.text).not.toMatch(/Pay compensation|21,250|Reimburse/);
  const c = complaintDoc(left('14:00'), evaluate(left('14:00'), now), me, now).text;
  expect(c).toContain('State whether Clause 19.6.1.1(d) applies to this delay.');
  expect(c).not.toContain('whether it accepts');
});

describe('7. a cancellation', () => {
  const f: Facts = {
    ...base,
    event: 'cancellation',
    toldAt: on('04:00'),
    wait: 'none',
    fareKobo: 8_500_000,
    payment: 'cash',
  };
  test('told late: refund and compensation, as two requests', () => {
    const d = write(f, { want: 'money' });
    expect(d.subject).toContain('Request for Refund and Compensation after Flight Cancellation');
    expect(d.text).toMatchSnapshot();
    expect(d.text).toContain('unless the airline proves extraordinary circumstances under Clause 19.7.1.3');
    expect(d.text).toContain('Pay compensation of at least ₦21,250');
    expect(d.text).not.toContain('106,250');
  });
  test('told when is not known: the question is asked, no amount is named', () => {
    const d = write({ ...f, toldAt: 'not_sure' });
    expect(d.kind).toBe('explanation');
    expect(d.text).toContain('Confirm when, and how, passengers were informed of the cancellation');
    expect(d.text).not.toMatch(/₦|Pay /);
  });
  test('told a day ahead: compensation is not mentioned', () =>
    expect(write({ ...f, toldAt: on('06:00', '2026-12-13') }).text).not.toMatch(/compensation/i));
});

describe('8 and 9. after the letter', () => {
  const f = left('08:40');
  const r = evaluate(f, now);
  const sent = (over: Partial<Details>): Details => ({ ...me, gotRefreshments: 'no', sentOn: '2026-12-15', ...over });
  test('resolved: no follow-up, and nothing to file', () => {
    const d = sent({ sent: 'resolved' });
    expect(followUpDoc(f, r, d, now, now)).toBeNull();
    expect(readyToFile(d, now)).toBe(false);
    const t = complaintDoc(f, r, d, now).text;
    expect(t).toMatch(/^DRAFT/);
    expect(t).not.toMatch(/unresolved|not received a reply/);
  });
  test('not resolved: a complaint with the history in it', () => {
    const d = sent({ sent: 'unresolved', reply: 'none' });
    const c = complaintDoc(f, r, d, now, ['my ticket', 'my letter to the airline']);
    expect(c.text).toMatchSnapshot();
    expect(c.text).toContain('I wrote to Ibom Air on Tuesday, 15 December 2026. I have not received a reply.');
    expect(c.text).not.toMatch(/\[|DRAFT/);
  });
  test('a reply is described only as the passenger described it', () => {
    const t = (reply: Details['reply']) => complaintDoc(f, r, sent({ sent: 'unresolved', reply }), now).text;
    expect(t('answered')).toContain('Ibom Air has replied, but the matter remains unresolved.');
    expect(t('')).toContain('The matter remains unresolved.');
    expect(t('')).not.toMatch(/repl(y|ied)\b/);
  });
  test('a follow-up repeats the requests and sets no deadline', () => {
    const d = followUpDoc(f, r, sent({ sent: 'waiting' }), now, now)!;
    expect(d.text).toMatchSnapshot();
    expect(d.text).not.toMatch(/within \d|\d days/);
    // The first letter was changed by hand, so its requests are not repeated from the draft.
    expect(followUpDoc(f, r, sent({ sent: 'waiting' }), now, now, true)!.text).toContain(
      'My requests are set out in that letter, and I attach a copy.',
    );
  });
  test('a refund 14 days on is the one case where the rule gives a time', () => {
    const g = left('10:00', { travelled: 'no', payment: 'non_cash' });
    const later = at('2027-01-02', '10:00');
    const t = (today: number, f: Facts) =>
      followUpDoc(f, evaluate(f, now), sent({ sent: 'waiting', want: 'money' }), now, today)!.text;
    expect(t(later, g)).toContain('More than 14 days have passed since I asked for the refund.');
    expect(t(at('2026-12-29', '10:00'), g)).not.toContain('More than 14 days');
    expect(t(later, { ...g, payment: 'not_sure' })).not.toContain('More than 14 days');
  });
});

describe('10. in step with the facts', () => {
  test('another flight changes the subject and the body together', () => {
    for (const f of [left('06:20'), left('06:20', { airline: 'Air Peace', to: 'Enugu' })]) {
      const d = write(f);
      expect(subjectIn(d.text)).toBe(d.subject);
      expect(d.text).toContain(`${f.airline} flight from Calabar to ${f.to}`);
    }
    expect(write(left('06:20', { airline: 'Air Peace', to: 'Enugu' })).text).not.toMatch(/Ibom|Ilorin/);
  });
  test('a subject the passenger rewrites is the one the email takes', () =>
    expect(subjectIn('Dear all\nSubject: My own subject\n\nText')).toBe('My own subject'));
  test('a clause typed by hand that has no record is found', () =>
    expect(citedIn('Clause 19.6.1.1 and 19.99.9.9').map((c) => !!c.record)).toEqual([true, false]));
});

test('in every combination: no accusation, no gap, no repeated request', () => {
  const answers = ['yes', 'no', 'not_sure'] as const;
  const flights: [Facts, number][] = [
    ...['06:06', '06:20', '07:30', '08:40', '10:00', '14:00', '22:30'].flatMap((t): [Facts, number][] => [
      [left(t), now],
      [left(t, { travelled: 'no', fareKobo: 8_500_000, payment: 'cash' }), now],
      [{ ...base, status: 'waiting' }, on(t)],
      [{ ...base, status: 'new_time', newTime: on(t), toldAt: on('05:50') }, on('06:20')],
      [{ ...base, event: 'cancellation', wait: 'still', toldAt: on('05:00') }, on(t)],
    ]),
    [{ ...base, status: 'new_time', newTime: on('03:00'), toldAt: 'not_sure' }, on('02:00')],
    [{ ...base, event: 'cancellation', toldAt: 'not_sure', rerouted: 'yes', arrivedWithinOneHour: 'yes' }, now],
    [{ ...base, event: 'cancellation', toldAt: on('05:00'), rerouted: 'yes', arrivedWithinOneHour: 'yes' }, now],
    [left('10:00', { ticket: 'free' }), now],
  ];
  const kinds = new Set<string>();
  for (const [f, written] of flights)
    for (const a of answers)
      for (const want of ['', 'money', 'next', 'later'] as const) {
        const d: Details = {
          ...me,
          want,
          ...{ gotReason: a, gotNotice: a, gotRefreshments: a, gotCalls: a, gotHotel: a, gotTransport: a },
          ...{ sent: 'unresolved', sentOn: '2026-12-14' },
        };
        const r = evaluate(f, written);
        const docs = [airlineDoc(f, r, d, written), followUpDoc(f, r, d, written, now)!, complaintDoc(f, r, d, now)];
        for (const doc of docs) {
          kinds.add(doc.kind);
          const { text } = doc;
          expect(text).not.toMatch(ACCUSES);
          expect(text).not.toMatch(RESERVED);
          expect(text, text).not.toMatch(/undefined|null|NaN|\.\.|,,| ,| \.|\n\n\n|  /);
          expect(text).not.toMatch(/What I ask|It was due to leave|puts these duties/);
          expect(subjectIn(text)).toBe(doc.subject);
          expect(text).toMatch(/\nYours faithfully,\n\nTest Person\nperson@example\.test$/);
          const items = [...text.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]!);
          expect(new Set(items).size, text).toBe(items.length);
          for (const c of citedIn(text)) expect(c.record, c.cited).toBeDefined();
          if (a !== 'no') expect(text).not.toMatch(/I was not (given|offered)|did not receive/);
        }
      }
  expect([...kinds].sort()).toEqual(
    ['assistance', 'compensation', 'complaint', 'explanation', 'follow_up', 'ncaa', 'refund', 'reroute'].sort(),
  );
});
