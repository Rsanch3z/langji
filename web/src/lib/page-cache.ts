// Module-level cache for client-side page data.
// Lives as long as the JS module — survives client-side navigation, cleared on hard refresh.

const cache = new Map<string, { data: unknown; at: number }>();
const TTL = 40_000; // 40 seconds stale time

export async function cachedFetch<T>(url: string): Promise<T> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && now - hit.at < TTL) return hit.data as T;
  const r = await fetch(url);
  const data = await r.json();
  if (r.ok) cache.set(url, { data, at: now });
  return data as T;
}

export function invalidateCache(prefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}
