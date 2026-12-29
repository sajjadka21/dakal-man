export const VERIFICATION_THRESHOLD = Math.max(
  1,
  Number.parseInt(process.env.VERIFICATION_THRESHOLD || '10', 10) || 10
);

export const MATCH_RADIUS_METERS = Math.max(
  10,
  Number.parseInt(process.env.MATCH_RADIUS_METERS || '75', 10) || 75
);

export const VALID_OPERATORS = new Set([
  'mci',
  'irancell',
  'rightel',
  'shatel',
  'tci',
  'other',
  'unknown',
]);

export const VALID_TECHS = new Set(['2G', '3G', '4G', '5G', 'unknown']);

export const VALID_CATEGORIES = new Set(['mobile_mast', 'mast', 'tower', 'antenna']);

export const IRAN_GEO = {
  minLat: 24.0,
  maxLat: 40.5,
  minLng: 43.5,
  maxLng: 64.0,
};

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function cleanString(value, maxLen = 180) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

export function validateTowerPayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'داده‌ی ارسالی معتبر نیست.' };
  }

  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: 'مختصات جغرافیایی نامعتبر است.' };
  }

  if (
    lat < IRAN_GEO.minLat ||
    lat > IRAN_GEO.maxLat ||
    lng < IRAN_GEO.minLng ||
    lng > IRAN_GEO.maxLng
  ) {
    return { error: 'مختصات انتخاب‌شده باید در محدوده‌ی جغرافیایی ایران باشد.' };
  }

  const operatorId = typeof body.operatorId === 'string' ? body.operatorId.trim() : '';
  if (!VALID_OPERATORS.has(operatorId) || operatorId === 'unknown') {
    return { error: 'لطفاً اپراتور دکل را مشخص کنید.' };
  }

  const rawTechs = Array.isArray(body.technologies) ? body.technologies : [];
  const technologies = Array.from(
    new Set(rawTechs.filter((t) => typeof t === 'string' && VALID_TECHS.has(t) && t !== 'unknown'))
  );
  if (technologies.length === 0) {
    technologies.push('unknown');
  }

  const category =
    typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? body.category
      : 'mobile_mast';

  const rawRange = body.rangeMeters !== undefined && body.rangeMeters !== '' ? Number(body.rangeMeters) : null;
  const rangeMeters =
    rawRange !== null && Number.isFinite(rawRange) && rawRange >= 50 && rawRange <= 25000
      ? Math.round(rawRange)
      : null;

  return {
    data: {
      lat,
      lng,
      operatorId,
      technologies,
      category,
      name: cleanString(body.name, 120),
      height: cleanString(body.height, 40),
      structure: cleanString(body.structure, 80),
      description: cleanString(body.description, 400),
      cellId: cleanString(body.cellId, 40),
      lac: cleanString(body.lac, 40),
      rangeMeters,
    },
  };
}
