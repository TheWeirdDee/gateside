import type { Answers, FlightPage } from './answers';

const BASE: string = import.meta.env.PUBLIC_API_BASE ?? '';

export type ApiFailure = 'busy' | 'full' | 'date' | 'off' | 'offline' | 'other';
export type ApiResult = { ok: true; page: FlightPage } | { ok: false; why: ApiFailure };

const KNOWN: ApiFailure[] = ['busy', 'full', 'date', 'off'];

async function call(path: string, init?: RequestInit): Promise<ApiResult> {
  try {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-store', credentials: 'omit', ...init });
    const body = (await res.json().catch(() => null)) as (FlightPage & { reason?: string }) | null;
    if (res.ok && typeof body?.count === 'number') return { ok: true, page: body };
    return { ok: false, why: KNOWN.find((k) => k === body?.reason) ?? 'other' };
  } catch {
    return { ok: false, why: 'offline' };
  }
}

export const readFlight = (id: string) => call(`/api/flight?f=${encodeURIComponent(id)}`);

export const sendAnswers = (id: string, key: string, answers: Answers) =>
  call('/api/flight/answers', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, key, answers }),
  });

export const deleteAnswers = (id: string, key: string) =>
  call('/api/flight/answers', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, key }),
  });
