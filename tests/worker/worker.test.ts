import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, expect, test, vi } from 'vitest';
import { handle, sweep, type Env } from '../../worker/src/index';
import type { FlightPage } from '../../src/flight/answers';

const HOST = 'https://gateside.test';
const NOW = Date.UTC(2026, 11, 20, 11, 0);
const ID = 'air-peace_lagos_abuja_20261220_0900';
const SAMPLE = 'air-peace_lagos_enugu_20260921_0645';
const key = (n: number) => `phone-key-${String(n).padStart(10, '0')}`;

/** D1's calls on a real in-memory SQLite, so the Worker's own SQL and migration are what run. */
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('worker/migrations/0001_answers.sql', 'utf8'));
  const prepare = (sql: string, values: SQLInputValue[] = []) => {
    const named = Object.fromEntries(values.map((v, i) => [`?${i + 1}`, v]));
    return {
      bind: (...v: unknown[]) => prepare(sql, v as SQLInputValue[]),
      all: async <T>() => ({ results: db.prepare(sql).all(named) as T[] }),
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(named).changes) } }),
    };
  };
  return { db, DB: { prepare: (sql: string) => prepare(sql) } };
}
const limiter = (max: number) => {
  const seen = new Map<string, number>();
  return {
    limit: async ({ key: k }: { key: string }) => {
      seen.set(k, (seen.get(k) ?? 0) + 1);
      return { success: seen.get(k)! <= max };
    },
  };
};

let env: Env;
let raw: DatabaseSync;
beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const { db, DB } = database();
  raw = db;
  env = {
    DB,
    ASSETS: { fetch: async () => new Response('page') },
    WRITE_LIMITER: limiter(6),
    READ_LIMITER: limiter(60),
    ALLOWED_ORIGINS: `${HOST},https://mirror.test`,
    ANSWERS_ENABLED: 'true',
    SAMPLE_ID: SAMPLE,
  };
});

const get = (id: string) => handle(new Request(`${HOST}/api/flight?f=${id}`), env, NOW);
const post = (
  body: unknown,
  { origin = HOST as string | null, ip = '1.1.1.1', method = 'POST', type = 'application/json' } = {},
) =>
  handle(
    new Request(`${HOST}/api/flight/answers`, {
      method,
      headers: { 'cf-connecting-ip': ip, 'content-type': type, ...(origin ? { origin } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
    NOW,
  );
const set = (n: number, answers: object = { refreshments: 'no' }, id = ID) => ({ id, key: key(n), answers });
const reason = async (r: Response) => [r.status, ((await r.json()) as { reason: string }).reason];

test('a flight nobody has answered returns count 0', async () => {
  const r = await get(ID);
  expect(r.status).toBe(200);
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(await r.json()).toMatchObject({ id: ID, count: 0, times: [], lastAnswerAt: null });
});

test('add, then read', async () => {
  const r = await post(set(1, { refreshments: 'no', status: 'new_time', statusTime: '16:50', toldVia: 'sms' }));
  expect(r.status).toBe(200);
  expect(r.headers.get('access-control-allow-origin')).toBe(HOST);
  const page = (await (await get(ID)).json()) as FlightPage;
  expect(page).toMatchObject({
    count: 1,
    tallies: { refreshments: { yes: 0, no: 1, not_sure: 0 } },
    status: { new_time: 1 },
    times: [{ time: '16:50', kind: 'new_time', count: 1 }],
    toldVia: { sms: 1 },
    lastAnswerAt: '2026-12-20T11:00:00.000Z',
  });
});

test('the same phone replaces its answers, another phone adds', async () => {
  await post(set(1, { refreshments: 'no' }));
  await post(set(1, { refreshments: 'yes' }));
  const page = (await (await post(set(2, { refreshments: 'no' }))).json()) as FlightPage;
  expect(page.count).toBe(2);
  expect(page.tallies.refreshments).toEqual({ yes: 1, no: 1, not_sure: 0 });
});

test('only a hash is stored, and it never comes back', async () => {
  const body = await (await post(set(1))).text();
  const row = raw.prepare('SELECT * FROM answers').get() as Record<string, string>;
  expect(row.key_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(row)).not.toContain(key(1));
  expect(body).not.toContain(row.key_hash);
});

test('a bad id', async () => {
  expect(await reason(await get('air-peace_lagos'))).toEqual([400, 'id']);
  expect(await reason(await post(set(1, { refreshments: 'no' }, 'air-peace_lagos')))).toEqual([400, 'id']);
});

test.each([
  ['no answers', set(1, {})],
  ['free text', set(1, { comment: 'hello' })],
  ['a name', { ...set(1), name: 'Someone' }],
  ['an option not listed', set(1, { refreshments: 'maybe' })],
  ['a new time with no time', set(1, { status: 'new_time' })],
  ['not JSON', '{'],
  ['a long body', `"${'x'.repeat(3000)}"`],
])('a malformed body: %s', async (_, body) => expect(await reason(await post(body))).toEqual([400, 'shape']));

test('a date out of range, and the sample always in range', async () => {
  const old = 'air-peace_lagos_abuja_20261201_0900';
  expect(await reason(await post(set(1, { refreshments: 'no' }, old)))).toEqual([422, 'date']);
  expect((await post(set(1, { refreshments: 'no' }, SAMPLE))).status).toBe(200);
});

test('the seventh answer in a minute from one address', async () => {
  for (let i = 1; i <= 6; i++) expect((await post(set(i))).status).toBe(200);
  expect(await reason(await post(set(7)))).toEqual([429, 'busy']);
  expect((await post(set(7), { ip: '2.2.2.2' })).status).toBe(200);
});

test('the sixty-first read in a minute', async () => {
  for (let i = 0; i < 60; i++) await get(ID);
  expect(await reason(await get(ID))).toEqual([429, 'busy']);
});

test('set number 501, while a phone already on the page can still change', async () => {
  for (let i = 1; i <= 500; i++) await post(set(i), { ip: `ip-${i}` });
  expect(await reason(await post(set(501), { ip: 'new' }))).toEqual([409, 'full']);
  const page = (await (await post(set(1, { refreshments: 'yes' }), { ip: 'again' })).json()) as FlightPage;
  expect(page.count).toBe(500);
  expect(page.tallies.refreshments.yes).toBe(1);
}, 30_000);

test('wrong origin, and none', async () => {
  expect(await reason(await post(set(1), { origin: 'https://other.test' }))).toEqual([403, 'origin']);
  expect(await reason(await post(set(1), { origin: null }))).toEqual([403, 'origin']);
});

test('answers switched off, while a report can still be removed', async () => {
  await post(set(1));
  env.ANSWERS_ENABLED = 'false';
  expect(await reason(await post(set(2)))).toEqual([503, 'off']);
  expect((await remove(1)).status).toBe(200);
  const health = await handle(new Request(`${HOST}/api/health`), env, NOW);
  expect(await health.json()).toMatchObject({ ok: true, answersEnabled: false });
});

const remove = (n: number, id = ID) => post({ id, key: key(n) }, { method: 'DELETE', ip: `gone-${n}` });

test('a phone removes its own report and nobody else’s', async () => {
  await post(set(1));
  await post(set(2));
  const page = (await (await remove(1)).json()) as FlightPage;
  expect(page.count).toBe(1);
  expect(((await (await remove(3)).json()) as FlightPage).count).toBe(1);
  expect(await reason(await remove(2, 'nonsense'))).toEqual([400, 'id']);
  expect(await reason(await post(set(2), { method: 'DELETE' }))).toEqual([400, 'shape']);
});

test('a body over the limit is refused in bytes, and reading stops there', async () => {
  // 1,100 characters of two bytes each: under the limit in characters, over it in bytes.
  expect(await reason(await post(JSON.stringify({ ...set(1), pad: 'é'.repeat(1100) })))).toEqual([400, 'shape']);
  let sent = 0;
  let stopped = false;
  const endless = new ReadableStream<Uint8Array>({
    pull(c) {
      sent++;
      c.enqueue(new Uint8Array(1024).fill(32));
    },
    cancel() {
      stopped = true;
    },
  });
  const request = new Request(`${HOST}/api/flight/answers`, {
    method: 'POST',
    headers: { 'cf-connecting-ip': 'endless', 'content-type': 'application/json', origin: HOST },
    body: endless,
    duplex: 'half',
  } as RequestInit);
  expect(await reason(await handle(request, env, NOW))).toEqual([400, 'shape']);
  expect(stopped).toBe(true);
  expect(sent).toBeLessThan(6);
});

test('a body that is not JSON by its own heading', async () =>
  expect(await reason(await post(set(1), { type: 'text/plain' }))).toEqual([415, 'type']));

test('an airline that is not on the list cannot name a page', async () =>
  expect(await reason(await post(set(1, { refreshments: 'no' }, 'someone_lagos_abuja_20261220_0900')))).toEqual([
    400,
    'id',
  ]));

test('reports go after 30 days', async () => {
  await post(set(1));
  const day = 86_400_000;
  expect(await sweep(env, NOW + 30 * day)).toBe(0);
  expect(await sweep(env, NOW + 30 * day + 1)).toBe(1);
  expect(await (await get(ID)).json()).toMatchObject({ count: 0 });
});

test('methods, preflight and pages', async () => {
  const call = (path: string, method: string) =>
    handle(new Request(HOST + path, { method, headers: { origin: HOST } }), env, NOW);
  expect((await call('/api/flight/answers', 'GET')).status).toBe(405);
  expect((await call('/api/flight', 'POST')).status).toBe(405);
  const pre = await call('/api/flight/answers', 'OPTIONS');
  expect(pre.status).toBe(204);
  expect(pre.headers.get('access-control-allow-origin')).toBe(HOST);
  expect(pre.headers.get('access-control-allow-methods')).toBe('POST, DELETE');
  expect(await (await call('/check', 'GET')).text()).toBe('page');
});

test('the log line holds no flight id and no address', async () => {
  await post(set(1), { ip: '9.9.9.9' });
  const lines = vi.mocked(console.log).mock.calls.flat().join(' ');
  expect(lines).toContain('/api/flight/answers');
  expect(lines).not.toContain('9.9.9.9');
  expect(lines).not.toContain('lagos');
});
