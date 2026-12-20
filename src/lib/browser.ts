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
const KEY = 'gateside.key';

/** Only offers to resume a check. No screen takes its flight from here without being asked. */
export const lastFlight = {
  read: () => read(FLIGHT),
  write: (query: string | null) => write(FLIGHT, query),
};

/** Earlier builds could keep a name on this device. This one never does, so anything left is removed. */
export const dropOldPerson = () => write('gateside.person', null);

/** Set for a moment when a mail app is opened, which some browsers treat as leaving the page. */
export const leaving = {
  quietly: false,
  toMail() {
    leaving.quietly = true;
    setTimeout(() => (leaving.quietly = false), 1500);
  },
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
