import type { BoundingBox, OverpassFetchResult, TowerRecord } from '../types/tower';
import { normalizeOverpassElement, type RawOverpassElement } from '../utils/classifyTower';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const CACHE_PREFIX = 'dakal-man:osm-cache:v1:';
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const MAX_CACHE_ENTRIES = 18;
const REQUEST_TIMEOUT_MS = 22000;

interface CacheEntry {
  fetchedAt: number;
  endpoint: string;
  towers: TowerRecord[];
}

export const MIN_FETCH_ZOOM = 11;
export const MAX_FETCH_SPAN_DEG = 0.65;

function roundCoord(val: number): string {
  // Round outward slightly for better cache hit rate across slight pans
  return (Math.round(val * 100) / 100).toFixed(2);
}

function makeCacheKey(bbox: BoundingBox): string {
  return `${CACHE_PREFIX}${roundCoord(bbox.south)},${roundCoord(bbox.west)},${roundCoord(bbox.north)},${roundCoord(bbox.east)}`;
}

function readCache(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!Array.isArray(parsed.towers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key: string, entry: CacheEntry): void {
  try {
    // Evict oldest entries if cache grows large
    const keys: { key: string; fetchedAt: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        try {
          const item = JSON.parse(localStorage.getItem(k) || '{}') as Partial<CacheEntry>;
          keys.push({ key: k, fetchedAt: item.fetchedAt ?? 0 });
        } catch {
          keys.push({ key: k, fetchedAt: 0 });
        }
      }
    }
    if (keys.length >= MAX_CACHE_ENTRIES) {
      keys.sort((a, b) => a.fetchedAt - b.fetchedAt);
      const removeCount = keys.length - MAX_CACHE_ENTRIES + 1;
      for (let i = 0; i < removeCount; i++) {
        localStorage.removeItem(keys[i].key);
      }
    }
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearTowerCache(): number {
  let removed = 0;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
      removed++;
    }
  } catch {
    // ignore
  }
  return removed;
}

export function clampBbox(bbox: BoundingBox): BoundingBox {
  const latSpan = bbox.north - bbox.south;
  const lngSpan = bbox.east - bbox.west;

  if (latSpan <= MAX_FETCH_SPAN_DEG && lngSpan <= MAX_FETCH_SPAN_DEG) {
    return bbox;
  }

  const centerLat = (bbox.north + bbox.south) / 2;
  const centerLng = (bbox.east + bbox.west) / 2;
  const halfLat = Math.min(latSpan / 2, MAX_FETCH_SPAN_DEG / 2);
  const halfLng = Math.min(lngSpan / 2, MAX_FETCH_SPAN_DEG / 2);

  return {
    south: centerLat - halfLat,
    west: centerLng - halfLng,
    north: centerLat + halfLat,
    east: centerLng + halfLng,
  };
}

export function isBboxTooLarge(bbox: BoundingBox): boolean {
  return bbox.north - bbox.south > MAX_FETCH_SPAN_DEG * 1.15 || bbox.east - bbox.west > MAX_FETCH_SPAN_DEG * 1.15;
}

export function buildOverpassQuery(bbox: BoundingBox): string {
  const b = `${bbox.south.toFixed(5)},${bbox.west.toFixed(5)},${bbox.north.toFixed(5)},${bbox.east.toFixed(5)}`;
  return `[out:json][timeout:20];
(
  node["man_made"="mast"]["tower:type"="communication"](${b});
  node["man_made"="tower"]["tower:type"="communication"](${b});
  node["man_made"="antenna"](${b});
  node["communication:mobile_phone"="yes"](${b});
  node["telecom"="antenna"](${b});
  node["telecom"="mast"](${b});
  node["telecom"="base_station"](${b});
  way["man_made"="mast"]["tower:type"="communication"](${b});
  way["man_made"="tower"]["tower:type"="communication"](${b});
  way["communication:mobile_phone"="yes"](${b});
  way["telecom"="base_station"](${b});
);
out center tags 1500;`;
}

export function formatCoord(val: number, digits = 5): string {
  return val.toFixed(digits);
}

export async function fetchTowersInBounds(
  rawBbox: BoundingBox,
  options: { signal?: AbortSignal; forceRefresh?: boolean } = {}
): Promise<OverpassFetchResult> {
  const bbox = clampBbox(rawBbox);
  const cacheKey = makeCacheKey(bbox);

  if (!options.forceRefresh) {
    const cached = readCache(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return {
        towers: cached.towers,
        endpoint: cached.endpoint,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
  }

  const query = buildOverpassQuery(bbox);
  const body = `data=${encodeURIComponent(query)}`;
  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    if (options.signal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }

    const timeoutController = new AbortController();
    const timer = window.setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS);

    const onExternalAbort = () => timeoutController.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json',
        },
        body,
        signal: timeoutController.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} از ${new URL(endpoint).host}`);
      }

      const data = (await response.json()) as { elements?: RawOverpassElement[] };
      const elements = Array.isArray(data.elements) ? data.elements : [];

      const dedup = new Map<string, TowerRecord>();
      for (const el of elements) {
        const normalized = normalizeOverpassElement(el);
        if (normalized) {
          dedup.set(normalized.id, normalized);
        }
      }

      const towers = Array.from(dedup.values());
      const fetchedAt = Date.now();
      const entry: CacheEntry = { fetchedAt, endpoint, towers };
      writeCache(cacheKey, entry);

      return {
        towers,
        endpoint,
        fromCache: false,
        fetchedAt,
      };
    } catch (err) {
      if (options.signal?.aborted) {
        throw new DOMException('Request aborted', 'AbortError');
      }
      lastError = err instanceof Error ? err : new Error('خطای ناشناخته در ارتباط با سرور');
    } finally {
      window.clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  // Fallback to stale cache if offline or all Overpass mirrors are busy
  const stale = readCache(cacheKey);
  if (stale) {
    return {
      towers: stale.towers,
      endpoint: stale.endpoint,
      fromCache: true,
      fetchedAt: stale.fetchedAt,
    };
  }

  throw lastError ?? new Error('امکان دریافت اطلاعات از سرورهای OpenStreetMap وجود ندارد.');
}

export function formatEndpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}
