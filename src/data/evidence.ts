import { existsSync, readFileSync } from 'node:fs';
import { clauses } from '../rules/clauses';
import { matches, type PressRow } from './press';

/** Build time only. Every number a page shows comes from a file in evidence/. */
const read = (name: string) => (existsSync(`evidence/${name}`) ? readFileSync(`evidence/${name}`, 'utf8') : null);
const json = <T>(name: string) => JSON.parse(read(name) ?? 'null') as T | null;

const run = json<{ sourcesOpened: string; readByOwner: boolean; rows: PressRow[] }>('press-run.json')!;
for (const row of run.rows)
  if (row.output === undefined || !matches(row))
    throw new Error(`Press row ${row.id} does not match. Run npm run press-run.`);
export const press = run;
const basis = (b: PressRow['basis']) => run.rows.filter((r) => r.basis === b).length;
export const pressCount = {
  all: run.rows.length,
  observed: basis('observed'),
  announced: basis('announced'),
  incomplete: basis('incomplete'),
};
/** What a row rests on, in words the tables share. */
export const basisText = {
  observed: 'A wait was reported',
  announced: 'Only a new time was reported',
  incomplete: 'Not enough facts',
} as const;
export const tests = json<{ command: string; passed: number; files: number }>('test-count.json');
export const august = json<{
  source: string;
  total: number;
  airlines: number;
  cancelled: number;
  delayed: number;
  bands: { label: string; flights: number; duty: string; clause: string }[];
}>('august-2026.json')!;
export const clauseCount = (read('clause-check.md')?.match(/\| matches \|/g) ?? []).length;
if (clauseCount !== clauses.length) throw new Error('evidence/clause-check.md does not cover every clause record.');

/** The data rows of the first Markdown table in an evidence file. */
function table(name: string): string[][] {
  const lines = (read(name) ?? '').split(/\r?\n/).filter((l) => l.startsWith('|'));
  return lines.slice(2).map((l) =>
    l
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim()),
  );
}
export const timings = table('judge-path.md').map(([path, device, host, seconds, target]) => ({
  path,
  device,
  host,
  seconds,
  target,
}));
export const testers = table('outside-users.md').map(([when, device, , path, seconds, , words]) => ({
  when,
  device,
  path,
  seconds: Number(seconds),
  words,
}));
export const repo: string | undefined = import.meta.env.PUBLIC_REPO_URL;
export const build: string | undefined = import.meta.env.PUBLIC_BUILD_ID;
export const n = (x: number) => x.toLocaleString('en-US');
