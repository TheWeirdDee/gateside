import { PageBody, type Answers, type FlightPage } from './answers';

const BASE: string = import.meta.env.PUBLIC_API_BASE ?? '';

export type ApiFailure = 'busy' | 'full' | 'date' | 'off' | 'offline' | 'slow' | 'other';
export type ApiResult = { ok: true; page: FlightPage } | { ok: false; why: ApiFailure };

const KNOWN: ApiFailure[] = ['busy', 'full', 'date', 'off'];
/** Shorter than the 15 seconds between reads, so reads never pile up. */
export const WAIT_MS = 10_000;

/** The wait covers the reply's body too. A reply is used only if it is a whole page for this flight. */
async function call(id: string, path: string, init?: RequestInit): Promise<ApiResult> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const res = await fetch(`${BASE}${path}`, {
      cache: 'no-store',
      credentials: 'omit',
      ...init,
      signal: stop.signal,
    });
    const body: unknown = await res.json();
    if (!res.ok) {
      const reason = (body as { reason?: unknown } | null)?.reason;
      return { ok: false, why: KNOWN.find((k) => k === reason) ?? 'other' };
    }
    const page = PageBody.safeParse(body);
    return page.success && page.data.id === id ? { ok: true, page: page.data } : { ok: false, why: 'other' };
  } catch (e) {
    if (stop.signal.aborted) return { ok: false, why: 'slow' };
    return { ok: false, why: e instanceof SyntaxError ? 'other' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export const readFlight = (id: string) => call(id, `/api/flight?f=${encodeURIComponent(id)}`);

export const sendAnswers = (id: string, key: string, answers: Answers) =>
  call(id, '/api/flight/answers', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, key, answers }),
  });

export const deleteAnswers = (id: string, key: string) =>
  call(id, '/api/flight/answers', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, key }),
  });
