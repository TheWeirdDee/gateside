/** Browser storage, sharing and files. Every call is wrapped so a refusal never breaks a screen. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse storage. The screen carries on without it.
  }
}

const FLIGHT = 'gateside.flight';
const PERSON = 'gateside.person';
const KEY = 'gateside.key';

export const lastFlight = {
  read: () => read(FLIGHT),
  write: (query: string) => write(FLIGHT, query),
};

export interface Person {
  name: string;
  contact: string;
}
export const person = {
  read(): Person | null {
    try {
      const v = JSON.parse(read(PERSON) ?? 'null') as Partial<Person> | null;
      if (typeof v?.name !== 'string' || typeof v.contact !== 'string') return null;
      return { name: v.name, contact: v.contact };
    } catch {
      return null;
    }
  },
  write: (v: Person | null) => write(PERSON, v && JSON.stringify(v)),
};

let memoryKey = '';
/** A random key made on this phone. The server keeps only a hash of it joined to the flight. */
export function phoneKey(): string {
  const saved = read(KEY) ?? memoryKey;
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  memoryKey = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  write(KEY, memoryKey);
  return memoryKey;
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    document.body.append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

/** The phone's share sheet. False means it is missing or refused, and the caller copies instead. */
export async function share(data: ShareData): Promise<boolean> {
  if (!navigator.share) return false;
  try {
    await navigator.share(data);
    return true;
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError';
  }
}

export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
