import { readFileSync, writeFileSync } from 'node:fs';
import { matches, runRow, type PressRow } from '../src/data/press';

/** Runs every saved report through the engine and compares it with the answer written by hand. */
const FILE = 'evidence/press-run.json';
const run = JSON.parse(readFileSync(FILE, 'utf8')) as { rows: PressRow[] };
let wrong = 0;
for (const row of run.rows) {
  row.output = runRow(row);
  const o = row.output;
  const ok = matches(row);
  if (!ok) wrong++;
  console.log(
    row.id,
    ok ? 'as expected' : 'MISMATCH',
    o
      ? `waited ${o.waited}, announced ${o.announced ?? 'none'}: ${JSON.stringify({ now: o.now, ahead: o.ahead, past: o.past, check: o.check, differs: o.differs })}`
      : 'not enough facts',
  );
}
writeFileSync(FILE, `${JSON.stringify(run, null, 2)}\n`);
if (wrong > 0) {
  console.error(`${wrong} rows differ from the expected answer.`);
  process.exitCode = 1;
}
