import { afterEach, expect, test, vi } from 'vitest';
import { tally } from '../../src/flight/answers';
import { readFlight, sendAnswers, WAIT_MS } from '../../src/flight/api';

const ID = 'air-peace_lagos_abuja_20261220_0900';
const good = tally(ID, [{ status: 'new_time', statusTime: '+1 02:10' }], '2026-12-20T11:00:00.000Z');
const answer = (body: string, status = 200) =>
  vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': 'application/json' } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('a whole page for this flight is used', async () => {
  answer(JSON.stringify(good));
  expect(await readFlight(ID)).toEqual({ ok: true, page: good });
});

test.each([
  ['only a count', { count: 3 }],
  ['another flight', { ...good, id: 'air-peace_lagos_enugu_20260921_0645' }],
  ['a missing tally', { ...good, tallies: { notice: good.tallies.notice } }],
  ['text for a number', { ...good, count: '1' }],
  ['a count below zero', { ...good, count: -1 }],
  ['a time that is not one', { ...good, times: [{ time: '25:99', kind: 'left', count: 1 }] }],
  ['a date that is not one', { ...good, lastAnswerAt: 'yesterday' }],
  ['nothing', null],
])('a reply with %s never reaches the screen', async (_, body) => {
  answer(JSON.stringify(body));
  expect(await readFlight(ID)).toEqual({ ok: false, why: 'other' });
});

test('a web page instead of data, as airport Wi-Fi sign-in sends', async () => {
  answer('<!doctype html><p>Sign in</p>');
  expect(await readFlight(ID)).toEqual({ ok: false, why: 'other' });
});

test('the reasons the API gives are kept, and others are not trusted', async () => {
  answer('{"reason":"busy"}', 429);
  expect(await readFlight(ID)).toEqual({ ok: false, why: 'busy' });
  answer('{"reason":"error"}', 500);
  expect(await readFlight(ID)).toEqual({ ok: false, why: 'other' });
});

test('no connection', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch');
  });
  expect(await readFlight(ID)).toEqual({ ok: false, why: 'offline' });
});

test('a request that gets no reply is given up', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    (_: string, init: RequestInit) =>
      new Promise((_done, fail) => init.signal!.addEventListener('abort', () => fail(init.signal!.reason))),
  );
  const pending = sendAnswers(ID, 'phone-key-0000000001', { notice: 'no' });
  await vi.advanceTimersByTimeAsync(WAIT_MS);
  expect(await pending).toEqual({ ok: false, why: 'slow' });
});

test('a reply that stops halfway is given up too', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"id":'));
        init.signal!.addEventListener('abort', () => c.error(init.signal!.reason));
      },
    });
    return new Response(body);
  });
  const pending = readFlight(ID);
  await vi.advanceTimersByTimeAsync(WAIT_MS);
  expect(await pending).toEqual({ ok: false, why: 'slow' });
});
