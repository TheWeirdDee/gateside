import { clauses, sourceOf, sources } from '../rules/clauses';
import { readings, silences } from '../rules/readings';
import { TEXT } from '../rules/wording';

export const plain = {
  summary: `${clauses.length} clauses are quoted from two NCAA texts of Part 19. ${TEXT.longDelayGeneral} ${sources.map((s) => `${s.name}: ${s.sixHours}`).join(' ')}`,
  rules: [
    ...clauses.map((c) => `${c.clause} (${sourceOf(c.source).name}, page ${c.page})\n${c.text}`),
    "## Gateside's readings",
    ...readings.map((r) => `${r.clause}, "${r.words}": ${r.reading}`),
    '## Part 19 does not say',
    ...silences.map(([what, does]) => `${what} ${does}`),
  ].join('\n\n'),
};
