import type { OperatorId, TechType, TowerCategory, TowerRecord } from '../types/tower';

export interface RawOverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const MCI_PATTERN =
  /(همراه\s*اول|ارتباطات\s*سیار|hamrah[-\s]*e?\s*aval|\bmci\b|\bhma\b|432[-_\s]?11)/i;
const IRANCELL_PATTERN =
  /(ایرانسل|ام\s*تی\s*ان|\birancell\b|\bmtn\b|432[-_\s]?35)/i;
const RIGHTEL_PATTERN = /(رایتل|\brightel\b|تامین\s*تلکام|432[-_\s]?20)/i;
const SHATEL_PATTERN = /(شاتل\s*موبایل|\bshatel\s*mobile\b|\bshatel\b|432[-_\s]?08)/i;
const TCI_PATTERN =
  /(مخابرات|شرکت\s*مخابرات|\btci\b|telecommunication\s+company\s+of\s+iran|مخابراتی)/i;
const OTHER_OPERATOR_PATTERN =
  /(تالیا|\btaliya\b|مبین\s*نت|\bmobinnet\b|آسیاتک|\basiatech\b|های\s*وب|\bhiweb\b|زیتل|\bzitel\b|سامانتل|\bsamantel\b|آپتل|\baptel\b|ایران\s*تاک|سپنتا|فناپ|ارتباطات\s*مبین)/i;

const STRUCTURE_MAP: Record<string, string> = {
  guyed_lattice: 'دکل مهاری مشبک',
  guyed_tube: 'دکل مهاری لوله‌ای',
  lattice: 'دکل مشبک خودایستا',
  tube: 'دکل مونوپول (تک‌پایه)',
  truss: 'سازه خرپایی',
  monopole: 'مونوپول (تک‌پایه)',
  rooftop: 'نصب‌شده روی پشت‌بام',
  pole: 'تیر/دکل سبک',
  camouflaged: 'دکل هم‌ساز (مخفی/درختی)',
  concealed: 'آنتن پنهان/نما',
};

const CATEGORY_LABELS: Record<TowerCategory, string> = {
  mobile_mast: 'دکل/سایت موبایل',
  mast: 'دکل مخابراتی',
  tower: 'برج مخابراتی',
  antenna: 'آنتن / BTS',
};

export function classifyOperator(tags: Record<string, string>): OperatorId {
  const candidates = [
    tags.operator,
    tags['operator:fa'],
    tags['operator:en'],
    tags.brand,
    tags.network,
    tags.owner,
    tags.name,
    tags['name:fa'],
    tags['name:en'],
    tags.description,
    tags.note,
  ]
    .filter(Boolean)
    .join(' ');

  if (!candidates.trim()) return 'unknown';

  // Specific mobile operators first so "دکل مخابراتی همراه اول" maps to MCI, not TCI
  if (MCI_PATTERN.test(candidates)) return 'mci';
  if (IRANCELL_PATTERN.test(candidates)) return 'irancell';
  if (RIGHTEL_PATTERN.test(candidates)) return 'rightel';
  if (SHATEL_PATTERN.test(candidates)) return 'shatel';
  if (OTHER_OPERATOR_PATTERN.test(candidates)) return 'other';
  if (TCI_PATTERN.test(candidates)) return 'tci';

  return 'unknown';
}

export function classifyTechnologies(tags: Record<string, string>): TechType[] {
  const found = new Set<TechType>();

  const isYes = (val?: string) =>
    Boolean(val && ['yes', 'true', '1', 'main', 'active'].includes(val.trim().toLowerCase()));

  if (
    isYes(tags['communication:5g']) ||
    isYes(tags['communication:nr']) ||
    isYes(tags['mobile_phone:5g']) ||
    isYes(tags['telecom:5g'])
  ) {
    found.add('5G');
  }

  if (
    isYes(tags['communication:lte']) ||
    isYes(tags['communication:4g']) ||
    isYes(tags['communication:td-lte']) ||
    isYes(tags['mobile_phone:lte']) ||
    isYes(tags['mobile_phone:4g'])
  ) {
    found.add('4G');
  }

  if (
    isYes(tags['communication:umts']) ||
    isYes(tags['communication:3g']) ||
    isYes(tags['communication:hspa']) ||
    isYes(tags['mobile_phone:umts']) ||
    isYes(tags['mobile_phone:3g'])
  ) {
    found.add('3G');
  }

  if (
    isYes(tags['communication:gsm']) ||
    isYes(tags['communication:2g']) ||
    isYes(tags['mobile_phone:gsm']) ||
    isYes(tags['mobile_phone:2g'])
  ) {
    found.add('2G');
  }

  // Fallback inspection in text tags
  const text = [
    tags.name,
    tags['name:fa'],
    tags['name:en'],
    tags.description,
    tags.note,
    tags['tower:description'],
    tags.frequency,
    tags.bands,
    tags['mobile_phone:standard'],
    tags['communication:standard'],
  ]
    .filter(Boolean)
    .join(' ');

  if (text) {
    if (/\b5g\b|\bnr\b|۵\s*جی/i.test(text)) found.add('5G');
    if (/\b(4g|4\.5g|lte|td-?lte|fdd-?lte)\b|۴\s*جی/i.test(text)) found.add('4G');
    if (/\b(3g|umts|hspa\+?|wcdma)\b|۳\s*جی/i.test(text)) found.add('3G');
    if (/\b(2g|gsm|gprs|edge)\b|۲\s*جی/i.test(text)) found.add('2G');
  }

  if (found.size === 0) return ['unknown'];

  const order: TechType[] = ['5G', '4G', '3G', '2G'];
  return order.filter((t) => found.has(t));
}

export function classifyCategory(tags: Record<string, string>, operatorId: OperatorId): TowerCategory {
  if (
    tags['communication:mobile_phone'] === 'yes' ||
    tags['telecom'] === 'base_station' ||
    ['mci', 'irancell', 'rightel', 'shatel'].includes(operatorId)
  ) {
    return 'mobile_mast';
  }
  if (tags.man_made === 'antenna' || tags.telecom === 'antenna') {
    return 'antenna';
  }
  if (tags.man_made === 'tower') {
    return 'tower';
  }
  return 'mast';
}

export function formatStructure(tags: Record<string, string>): string | null {
  const raw = tags['tower:construction'] || tags['mast:type'] || tags['antenna:type'] || '';
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return STRUCTURE_MAP[key] ?? raw;
}

export function formatHeight(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s*m$/i, '');
  const num = Number(cleaned);
  if (Number.isFinite(num) && num > 0) {
    return `${num} متر`;
  }
  return raw;
}

export function normalizeOverpassElement(el: RawOverpassElement): TowerRecord | null {
  const lat = el.type === 'node' ? el.lat : el.center?.lat;
  const lng = el.type === 'node' ? el.lon : el.center?.lon;

  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }

  const tags = el.tags ?? {};
  const operatorId = classifyOperator(tags);
  const technologies = classifyTechnologies(tags);
  const category = classifyCategory(tags, operatorId);
  const operatorRaw = tags.operator || tags['operator:fa'] || tags['operator:en'] || tags.brand || null;

  const preferredName =
    tags['name:fa'] ||
    tags.name ||
    tags['name:en'] ||
    (operatorRaw ? `دکل ${operatorRaw}` : CATEGORY_LABELS[category]);

  return {
    id: `${el.type}/${el.id}`,
    osmType: el.type,
    osmId: el.id,
    lat,
    lng,
    name: preferredName,
    operatorId,
    operatorRaw,
    technologies,
    category,
    categoryLabelFa: CATEGORY_LABELS[category],
    height: formatHeight(tags.height || tags['tower:height']),
    structure: formatStructure(tags),
    description: tags.description || tags.note || null,
    sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    tags,
  };
}
