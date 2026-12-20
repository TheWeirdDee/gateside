import { z } from 'zod';

export const YESNO = ['yes', 'no', 'not_sure'] as const;
// Zod would otherwise test for eval, which the page's security policy refuses.
z.config({ jitless: true });

export const STATUSES = ['waiting', 'new_time', 'left', 'cancelled'] as const;
export const TOLD_VIA = ['sms', 'email', 'announcement', 'counter', 'nobody'] as const;
export const YESNO_KEYS = ['reason30', 'notice', 'refreshments', 'offered', 'hotel'] as const;
export type YesNoKey = (typeof YESNO_KEYS)[number];

/** hh:mm on the day of the flight, or "+1 hh:mm" on the day after. */
const TIME = /^(\+1 )?([01]\d|2[0-3]):[0-5]\d$/;
const yesNo = z.enum(YESNO).optional();
export const Answers = z
  .strictObject({
    reason30: yesNo,
    notice: yesNo,
    refreshments: yesNo,
    offered: yesNo,
    hotel: yesNo,
    status: z.enum(STATUSES).optional(),
    statusTime: z.string().regex(TIME).optional(),
    toldVia: z.enum(TOLD_VIA).optional(),
  })
  .refine((a) => Object.values(a).some((value) => value !== undefined), 'Answer at least one question.')
  .refine((a) => (a.status === 'new_time' || a.status === 'left') === Boolean(a.statusTime));
export type Answers = z.infer<typeof Answers>;

export const PostBody = z.strictObject({
  id: z.string().max(160),
  key: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
  answers: Answers,
});

export const DeleteBody = PostBody.omit({ answers: true });

export type Tally = Record<(typeof YESNO)[number], number>;
export interface TimeCount {
  time: string;
  kind: 'new_time' | 'left';
  count: number;
}
export interface FlightPage {
  id: string;
  count: number;
  tallies: Record<YesNoKey, Tally>;
  status: Record<(typeof STATUSES)[number], number>;
  times: TimeCount[];
  toldVia: Record<(typeof TOLD_VIA)[number], number>;
  lastAnswerAt: string | null;
}

const counted = z.number().int().nonnegative();
const each = <K extends string>(keys: readonly K[]) => z.record(z.enum(keys), counted);
/** What the API sends back. Checked before any of it reaches a screen. */
export const PageBody = z.object({
  id: z.string(),
  count: counted,
  tallies: z.record(z.enum(YESNO_KEYS), each(YESNO)),
  status: each(STATUSES),
  times: z.array(z.object({ time: z.string().regex(TIME), kind: z.enum(['new_time', 'left']), count: counted })),
  toldVia: each(TOLD_VIA),
  lastAnswerAt: z.iso.datetime().nullable(),
});

const zeros = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

const timeMinutes = (time: string) => {
  const [hours, minutes] = time.replace('+1 ', '').split(':').map(Number);
  return (time.startsWith('+1 ') ? 1440 : 0) + hours! * 60 + minutes!;
};

export function tally(id: string, sets: Answers[], lastAnswerAt: string | null): FlightPage {
  const tallies = Object.fromEntries(YESNO_KEYS.map((k) => [k, zeros(YESNO)])) as Record<YesNoKey, Tally>;
  const status = zeros(STATUSES);
  const toldVia = zeros(TOLD_VIA);
  const times = new Map<string, TimeCount>();
  for (const a of sets) {
    for (const k of YESNO_KEYS) {
      const v = a[k];
      if (v) tallies[k][v]++;
    }
    if (a.status) status[a.status]++;
    if (a.toldVia) toldVia[a.toldVia]++;
    if (a.statusTime && (a.status === 'new_time' || a.status === 'left')) {
      const key = `${a.status} ${a.statusTime}`;
      const seen = times.get(key) ?? { time: a.statusTime, kind: a.status, count: 0 };
      seen.count++;
      times.set(key, seen);
    }
  }
  return {
    id,
    count: sets.length,
    tallies,
    status,
    // Most reported first. A tie goes to the later time.
    times: [...times.values()].sort((a, b) => b.count - a.count || timeMinutes(b.time) - timeMinutes(a.time)),
    toldVia,
    lastAnswerAt,
  };
}

export interface Question {
  key: YesNoKey;
  text: string;
  tally: string;
}
export const QUESTIONS: (Question & { after: number })[] = [
  {
    key: 'reason30',
    after: 30,
    text: 'Did the airline give a reason within 30 minutes of the scheduled time?',
    tally: 'Reason given within 30 minutes',
  },
  {
    key: 'notice',
    after: 60,
    text: 'Did you get a written notice of your rights?',
    tally: 'Written notice of rights',
  },
  {
    key: 'refreshments',
    after: 120,
    text: 'Did you get refreshments?',
    tally: 'Refreshments after two hours',
  },
  {
    key: 'offered',
    after: 181,
    text: 'Were you offered your money back or another flight?',
    tally: 'Money back or another flight offered',
  },
  {
    key: 'hotel',
    after: Infinity,
    text: 'Were you offered a hotel and transport?',
    tally: 'Hotel and transport offered',
  },
];

export const PAGE_LABEL = (n: number) => `Anonymous reports on this page: ${n}`;

/** Each question appears only once its mark has passed. */
export const questionsAt = (late: number, hotelInForce: boolean): Question[] =>
  QUESTIONS.filter((q) => late >= q.after || (q.key === 'hotel' && hotelInForce));

export const STATUS_LABEL = {
  waiting: 'Still waiting',
  new_time: 'New time given',
  left: 'It has left',
  cancelled: 'Cancelled',
} as const;
export const TOLD_LABEL = {
  sms: 'SMS',
  email: 'Email',
  announcement: 'Announcement',
  counter: 'At the counter',
  nobody: 'Nobody told me',
} as const;
