import type { Facts } from '../rules/engine';
import { compact, DAY, hhmm, longDay, type Minute } from '../lib/time';
import { slug } from '../flight/id';

const encoder = new TextEncoder();

export const escapeText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Folds a content line so no line is longer than 75 bytes (RFC 5545, 3.1). */
export function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) {
      out.push(current);
      current = ' ';
      size = 1;
    }
    current += ch;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n');
}

const startOfDay = (m: Minute) => Math.floor(m / DAY) * DAY;
export const dueDay = (askedOn: Minute) => startOfDay(askedOn) + 14 * DAY;

const COMPLAIN =
  'File at cpd.ncaa.gov.ng or write to cpd@ncaa.gov.ng. Attach your ticket and your letter to the airline (19.24.1.4).';

export interface Reminder {
  day: Minute;
  summary: string;
  description: string;
}

export function reminders(f: Facts, askedOn: Minute, paid: 'cash' | 'non_cash'): Reminder[] {
  if (paid === 'cash') {
    return [
      {
        day: startOfDay(askedOn) + DAY,
        summary: `Check your cash refund: ${f.airline} (19.9.1.1(a))`,
        description: COMPLAIN,
      },
    ];
  }
  const due = dueDay(askedOn);
  return [
    {
      day: due,
      summary: `Day 14, check your refund: ${f.airline} (19.9.1.1(a))`,
      description: `Refund for ${f.from} to ${f.to}, scheduled ${longDay(f.scheduled)} at ${hhmm(f.scheduled)}. You asked for it on ${longDay(askedOn)}. Clause 19.9.1.1(a): within 14 days when you did not pay in cash. Part 19 does not say which day the count starts. This counts 14 calendar days from the day you asked.`,
    },
    {
      day: due + DAY,
      summary: 'Refund not settled? You can complain to NCAA (19.24.1.3)',
      description: COMPLAIN,
    },
  ];
}

export function calendarFile(f: Facts, askedOn: Minute, paid: 'cash' | 'non_cash', createdMs: number): string {
  const created = `${new Date(createdMs).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const events = reminders(f, askedOn, paid).flatMap((e, i) => [
    'BEGIN:VEVENT',
    `UID:${compact(e.day)}-${i + 1}-${paid}-${createdMs}@gateside`,
    `DTSTAMP:${created}`,
    `DTSTART;VALUE=DATE:${compact(e.day)}`,
    `DTEND;VALUE=DATE:${compact(e.day + DAY)}`,
    `SUMMARY:${escapeText(e.summary)}`,
    `DESCRIPTION:${escapeText(e.description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(e.summary)}`,
    'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
  ]);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gateside//Refund date//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export const calendarName = (f: Facts) => `gateside-refund-${slug(f.airline) || 'airline'}-${compact(f.scheduled)}.ics`;
