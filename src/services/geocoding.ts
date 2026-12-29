import type { GeocodingResult } from '../types/tower';
import { IRAN_PROVINCES } from '../constants/provinces';

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  footway?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  district?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  province?: string;
}

interface NominatimItem {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  type: string;
  class?: string;
  addresstype?: string;
  boundingbox?: [string, string, string, string];
  address?: NominatimAddress;
}

function getPlaceCategory(item: NominatimItem): { label: string; zoom: number } {
  const t = (item.addresstype || item.type || '').toLowerCase();
  const c = (item.class || '').toLowerCase();

  if (t === 'state' || t === 'province') return { label: 'استان', zoom: 9 };
  if (t === 'county') return { label: 'شهرستان', zoom: 11 };
  if (t === 'city') return { label: 'شهر', zoom: 12 };
  if (t === 'town' || t === 'village') return { label: 'شهر / روستا', zoom: 13 };
  if (['suburb', 'neighbourhood', 'quarter', 'city_district', 'district', 'residential'].includes(t)) {
    return { label: 'محله / منطقه', zoom: 15 };
  }
  if (c === 'highway' || ['road', 'street', 'pedestrian', 'primary', 'secondary', 'tertiary'].includes(t)) {
    return { label: 'خیابان', zoom: 16 };
  }
  if (t === 'square' || t === 'roundabout') return { label: 'میدان', zoom: 16 };
  return { label: 'مکان', zoom: 14 };
}

function buildSubtitle(address?: NominatimAddress, fallback = ''): string {
  if (!address) return fallback;
  const parts = [
    address.neighbourhood || address.quarter,
    address.suburb || address.city_district,
    address.city || address.town || address.village || address.county,
    address.state || address.province,
  ].filter((v): v is string => Boolean(v));
  const unique = Array.from(new Set(parts));
  return unique.length > 0 ? unique.join(' • ') : fallback;
}

export async function searchIranLocation(
  query: string,
  signal?: AbortSignal
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Instant local province matches
  const localMatches: GeocodingResult[] = IRAN_PROVINCES.filter(
    (p) => p.nameFa.includes(trimmed) || p.capital.includes(trimmed)
  )
    .slice(0, 3)
    .map((p) => ({
      displayName: `استان ${p.nameFa} (مرکز: ${p.capital})`,
      shortName: `استان ${p.nameFa}`,
      subtitle: `مرکز استان: ${p.capital}`,
      categoryLabel: 'استان',
      recommendedZoom: p.zoom,
      lat: p.lat,
      lng: p.lng,
      type: 'province',
    }));

  const params = new URLSearchParams({
    q: trimmed,
    format: 'jsonv2',
    countrycodes: 'ir',
    limit: '7',
    'accept-language': 'fa',
    addressdetails: '1',
  });

  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    if (localMatches.length > 0) return localMatches;
    throw new Error('جستجوی مکان ناموفق بود');
  }

  const items = (await response.json()) as NominatimItem[];
  const remoteResults: GeocodingResult[] = items.map((item) => {
    const parts = item.display_name.split('،').map((p) => p.trim());
    const shortName = item.name || parts[0] || item.display_name;
    const { label, zoom } = getPlaceCategory(item);
    const subtitle = buildSubtitle(item.address, parts.slice(1, 4).join(' • '));
    const bbox = item.boundingbox
      ? {
          south: Number(item.boundingbox[0]),
          north: Number(item.boundingbox[1]),
          west: Number(item.boundingbox[2]),
          east: Number(item.boundingbox[3]),
        }
      : undefined;

    return {
      displayName: item.display_name,
      shortName,
      subtitle,
      categoryLabel: label,
      recommendedZoom: zoom,
      lat: Number(item.lat),
      lng: Number(item.lon),
      bbox,
      type: item.addresstype || item.type,
    };
  });

  // Deduplicate keeping local provinces first if relevant
  const seen = new Set<string>();
  const combined: GeocodingResult[] = [];
  for (const r of [...localMatches, ...remoteResults]) {
    const key = `${r.shortName}:${r.lat.toFixed(2)}:${r.lng.toFixed(2)}`;
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(r);
    }
  }

  return combined.slice(0, 8);
}

export async function reverseGeocodeIran(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      lat: lat.toFixed(6),
      lon: lng.toFixed(6),
      format: 'jsonv2',
      'accept-language': 'fa',
      addressdetails: '1',
      zoom: '17',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { address?: NominatimAddress; display_name?: string };
    const addr = data.address;
    if (!addr) return data.display_name ?? null;
    const parts = [
      addr.road || addr.pedestrian,
      addr.neighbourhood || addr.quarter || addr.suburb,
      addr.city || addr.town || addr.village || addr.county,
      addr.state || addr.province,
    ].filter((v): v is string => Boolean(v));
    return parts.length > 0 ? Array.from(new Set(parts)).join('، ') : data.display_name ?? null;
  } catch {
    return null;
  }
}

export function formatDistanceFa(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters).toLocaleString('fa-IR')} متر`;
  }
  const km = (meters / 1000).toFixed(1);
  return `${km} کیلومتر`;
}

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
