import { z } from 'zod';
import data from './part19.json';
import sourceData from './sources.json';

const Source = z.object({
  id: z.enum(['gazette', 'april', 'compliance']),
  name: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  pages: z.string().min(1),
  retrieved: z.iso.date(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  sixHours: z.string().min(1),
});
/** The three NCAA documents that print Part 19. They do not all say the same thing. */
export const sources = z.array(Source).length(3).parse(sourceData);
export type SourceId = z.infer<typeof Source>['id'];
export const sourceOf = (id: SourceId) => sources.find((s) => s.id === id)!;

const Clause = z.object({
  clause: z.string().min(1),
  page: z.string().regex(/^(B 39\d\d|19-\d+)$/),
  group: z.string().min(1),
  text: z.string().min(1),
  rules: z.array(z.string()),
  source: z.enum(['gazette', 'april']),
});
export type Clause = z.infer<typeof Clause>;

export const clauses: Clause[] = z.array(Clause).parse(data);
if (new Set(clauses.map((c) => c.clause)).size !== clauses.length) throw new Error('A clause is recorded twice.');

/**
 * Finds the record that holds a cited clause. A citation may be narrower than the record
 * (19.10.1.1(a) sits inside 19.10.1.1) or name its parent (19.25.1.1 for 19.25.1.1(b)).
 */
export function findClause(cited: string): Clause | undefined {
  let key = cited;
  for (;;) {
    const hit = clauses.find((c) => c.clause === key);
    if (hit) return hit;
    const cut = key.replace(/\([^()]*\)$/, '');
    if (cut === key) break;
    key = cut;
  }
  return clauses.find((c) => c.clause.startsWith(`${cited}(`));
}

export const CLAUSE_PATTERN = /\b19\.\d+\.\d+\.\d+(?:\([a-z0-9]+\))*/g;
