// Module-level cache for client-side page data.
// Lives as long as the JS module — survives client-side navigation, cleared on hard refresh.

const cache = new Map<string, { data: unknown; at: number }>();

// Per-prefix TTL (ms). Longer for data that rarely changes.
const TTL_BY_PREFIX: [string, number][] = [
  ["/api/leaderboard", 600_000],  // 10 min — ranking changes slowly
  ["/api/me",          300_000],  // 5 min  — profile / points
  ["/api/dex",         180_000],  // 3 min  — new animals appear occasionally
  ["/api/map",         120_000],  // 2 min  — sightings update more often
];
const DEFAULT_TTL = 120_000; // 2 min

function ttlFor(url: string): number {
  for (const [prefix, ttl] of TTL_BY_PREFIX) {
    if (url.startsWith(prefix)) return ttl;
  }
  return DEFAULT_TTL;
}

export async function cachedFetch<T>(url: string): Promise<T> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && now - hit.at < ttlFor(url)) return hit.data as T;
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

// Fire-and-forget: warm up all common endpoints after login so first navigation is instant.
export function warmCache(): void {
  const urls = [
    "/api/me",
    "/api/leaderboard?period=all",
    "/api/leaderboard?period=month",
    "/api/dex",
    "/api/map",
    "/api/trap/status",
    "/api/trap/clinics",
  ];
  for (const url of urls) {
    cachedFetch(url).catch(() => {});
  }
}

// Call after /api/me returns role=org or role=admin to warm org-specific endpoints.
export function warmOrgCache(): void {
  const urls = [
    "/api/org/stats",
    "/api/org/animals?page=1",
    "/api/org/review",
    "/api/org/trappers",
  ];
  for (const url of urls) {
    cachedFetch(url).catch(() => {});
  }
}
