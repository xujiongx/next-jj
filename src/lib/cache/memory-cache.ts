/** In-memory TTL cache for server routes (jjcode portfolio_service CACHE_TTL_SEC). */

interface Entry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, Entry<unknown>>();

export function memoryGet<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function memorySet<T>(key: string, value: T, ttlMs: number): void {
  if (store.size >= 1000) {
    for (const [k, entry] of store) if (entry.expiresAt <= Date.now()) store.delete(k);
    if (store.size >= 1000) store.delete(store.keys().next().value!);
  }
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function memoryDelete(key: string): void {
  store.delete(key);
}

export function memoryDeletePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function memoryKeys(prefix?: string): string[] {
  if (!prefix) return [...store.keys()];
  return [...store.keys()].filter((k) => k.startsWith(prefix));
}

export const CACHE_TTL_MS = 60 * 60 * 1000; // 1h — same as jjcode
export const NAV_BUCKET_MS = CACHE_TTL_MS;