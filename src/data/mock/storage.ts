/** Persistencia del mock en localStorage (prefijo `filo.mock.`). Fuera del navegador no hace nada. */
const PREFIX = 'filo.mock.';

function ls(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = ls()?.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Guarda varias claves a la vez; si alguna falla (cuota llena) deja todo como estaba y devuelve false. */
export function writeMany(entries: [string, unknown][]): boolean {
  const store = ls();
  if (!store) return true;
  const previous = entries.map(([k]) => {
    try {
      return store.getItem(PREFIX + k);
    } catch {
      return null;
    }
  });
  try {
    entries.forEach(([k, v]) => store.setItem(PREFIX + k, JSON.stringify(v)));
    return true;
  } catch {
    entries.forEach(([k], i) => {
      try {
        if (previous[i] === null) store.removeItem(PREFIX + k);
        else store.setItem(PREFIX + k, previous[i] as string);
      } catch {
        /* nada más que hacer */
      }
    });
    return false;
  }
}

export const write = (key: string, value: unknown): boolean => writeMany([[key, value]]);
