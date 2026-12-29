import type { GeocodingResult } from '../types/tower';

interface NominatimItem {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  type: string;
  boundingbox?: [string, string, string, string];
}

export async function searchIranLocation(
  query: string,
  signal?: AbortSignal
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    q: trimmed,
    format: 'json',
    countrycodes: 'ir',
    limit: '6',
    'accept-language': 'fa',
    addressdetails: '0',
  });

  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error('جستجوی مکان ناموفق بود');
  }

  const items = (await response.json()) as NominatimItem[];
  return items.map((item) => {
    const parts = item.display_name.split('،').map((p) => p.trim());
    const shortName = item.name || parts[0] || item.display_name;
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
      lat: Number(item.lat),
      lng: Number(item.lon),
      bbox,
      type: item.type,
    };
  });
}
