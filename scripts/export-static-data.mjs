/**
 * Exports Iran telecom towers from OpenStreetMap (Overpass API) + optional OpenCelliD (MCC 432)
 * directly into public/data/towers.json & public/data/meta.json for fast Cloudflare static hosting.
 *
 * Run manually or via Windows Task Scheduler (scripts/daily-sync-github.ps1):
 *   node scripts/export-static-data.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Load local .env (gitignored) without external dependencies
function loadLocalEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const rawContent = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
  const lines = rawContent.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}
loadLocalEnv();

const OUTPUT_DIR = path.resolve(process.cwd(), 'public', 'data');
const TOWERS_PATH = path.join(OUTPUT_DIR, 'towers.json');
const META_PATH = path.join(OUTPUT_DIR, 'meta.json');

const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const deadEndpoints = new Set();

// Uses slug for clean readable logs in Windows PowerShell 5.1
const SYNC_CITIES = [
  { slug: 'tehran', name: 'تهران', south: 35.58, west: 51.20, north: 35.80, east: 51.55 },
  { slug: 'mashhad', name: 'مشهد', south: 36.20, west: 59.47, north: 36.40, east: 59.72 },
  { slug: 'isfahan', name: 'اصفهان', south: 32.56, west: 51.54, north: 32.76, east: 51.80 },
  { slug: 'shiraz', name: 'شیراز', south: 29.52, west: 52.44, north: 29.70, east: 52.70 },
  { slug: 'tabriz', name: 'تبریز', south: 37.99, west: 46.17, north: 38.17, east: 46.40 },
  { slug: 'karaj', name: 'کرج', south: 35.77, west: 50.83, north: 35.91, east: 51.06 },
  { slug: 'ahvaz', name: 'اهواز', south: 31.24, west: 48.57, north: 31.40, east: 48.78 },
  { slug: 'qom', name: 'قم', south: 34.57, west: 50.79, north: 34.71, east: 50.97 },
  { slug: 'rasht', name: 'رشت', south: 37.21, west: 49.49, north: 37.35, east: 49.67 },
  { slug: 'yazd', name: 'یزد', south: 31.82, west: 54.26, north: 31.96, east: 54.46 },
];

const MCI_PATTERN = /(همراه\s*اول|ارتباطات\s*سیار|hamrah[-\s]*e?\s*aval|\bmci\b|\bhma\b|432[-_\s]?11)/i;
const IRANCELL_PATTERN = /(ایرانسل|ام\s*تی\s*ان|\birancell\b|\bmtn\b|432[-_\s]?35)/i;
const RIGHTEL_PATTERN = /(رایتل|\brightel\b|تامین\s*تلکام|432[-_\s]?20)/i;
const SHATEL_PATTERN = /(شاتل\s*موبایل|\bshatel\s*mobile\b|\bshatel\b|432[-_\s]?08)/i;
const TCI_PATTERN = /(مخابرات|شرکت\s*مخابرات|\btci\b|telecommunication\s+company\s+of\s+iran|مخابراتی)/i;
const OTHER_PATTERN = /(تالیا|\btaliya\b|مبین\s*نت|\bmobinnet\b|آسیاتک|\basiatech\b|های\s*وب|\bhiweb\b|زیتل|\bzitel\b|سامانتل|\bsamantel\b)/i;

const CATEGORY_LABELS = {
  mobile_mast: 'دکل/سایت موبایل',
  mast: 'دکل مخابراتی',
  tower: 'برج مخابراتی',
  antenna: 'آنتن / BTS',
};

function classifyOp(tags) {
  const text = [
    tags.operator,
    tags['operator:fa'],
    tags['operator:en'],
    tags.brand,
    tags.name,
    tags['name:fa'],
    tags['name:en'],
    tags.description,
  ]
    .filter(Boolean)
    .join(' ');
  if (!text.trim()) return 'unknown';
  if (MCI_PATTERN.test(text)) return 'mci';
  if (IRANCELL_PATTERN.test(text)) return 'irancell';
  if (RIGHTEL_PATTERN.test(text)) return 'rightel';
  if (SHATEL_PATTERN.test(text)) return 'shatel';
  if (OTHER_PATTERN.test(text)) return 'other';
  if (TCI_PATTERN.test(text)) return 'tci';
  return 'unknown';
}

function classifyTechs(tags) {
  const found = new Set();
  const isYes = (v) => Boolean(v && ['yes', 'true', '1', 'main', 'active'].includes(v.trim().toLowerCase()));
  if (isYes(tags['communication:5g']) || isYes(tags['communication:nr']) || isYes(tags['mobile_phone:5g'])) found.add('5G');
  if (isYes(tags['communication:lte']) || isYes(tags['communication:4g']) || isYes(tags['mobile_phone:lte'])) found.add('4G');
  if (isYes(tags['communication:umts']) || isYes(tags['communication:3g']) || isYes(tags['mobile_phone:umts'])) found.add('3G');
  if (isYes(tags['communication:gsm']) || isYes(tags['communication:2g']) || isYes(tags['mobile_phone:gsm'])) found.add('2G');
  const text = [tags.name, tags.description, tags.note, tags.frequency].filter(Boolean).join(' ');
  if (/\b5g\b|\bnr\b/i.test(text)) found.add('5G');
  if (/\b(4g|lte|td-?lte)\b/i.test(text)) found.add('4G');
  if (/\b(3g|umts|hspa)\b/i.test(text)) found.add('3G');
  if (/\b(2g|gsm|edge)\b/i.test(text)) found.add('2G');
  return found.size === 0 ? ['unknown'] : ['5G', '4G', '3G', '2G'].filter((t) => found.has(t));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchCity(city) {
  const b = `${city.south},${city.west},${city.north},${city.east}`;
  const query = `[out:json][timeout:35];
(
  nwr["man_made"="communications_tower"](${b});
  nwr["man_made"="mast"]["tower:type"="communication"](${b});
  nwr["man_made"="tower"]["tower:type"="communication"](${b});
  nwr["man_made"="antenna"](${b});
  nwr["communication:mobile_phone"="yes"](${b});
  nwr["telecom"~"^(antenna|mast|tower|base_station)$"](${b});
  nwr["name"~"دکل|آنتن|BTS|همراه اول|ایرانسل|رایتل",i](${b});
);
out center tags 1200;`;

  for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
    const endpoint = OVERPASS_ENDPOINTS[i];
    if (deadEndpoints.has(endpoint)) continue;
    const host = new URL(endpoint).host;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        console.log(`  [${host}] HTTP ${res.status}, cooling down & trying next mirror...`);
        await sleep(5000);
        continue;
      }
      if (!res.ok) {
        console.log(`  [${host}] HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();
      const elements = Array.isArray(json.elements) ? json.elements : [];
      return { elements, host };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`  [${host}] unreachable (${msg}) — skipping for rest of run`);
      deadEndpoints.add(endpoint);
      await sleep(1500);
    }
  }
  return { elements: [], host: 'none' };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const dedup = new Map();
  const cityCounts = {};

  // Preserve previously synced towers if a single city times out today
  try {
    if (fs.existsSync(TOWERS_PATH)) {
      const prev = JSON.parse(fs.readFileSync(TOWERS_PATH, 'utf8'));
      if (Array.isArray(prev)) {
        for (const t of prev) {
          if (t?.id) dedup.set(t.id, t);
        }
      }
    }
  } catch {
    // ignore corrupt previous cache
  }

  for (const city of SYNC_CITIES) {
    console.log(`Fetching ${city.slug}...`);
    const { elements, host } = await fetchCity(city);
    let added = 0;

    for (const el of elements) {
      const lat = el.type === 'node' ? el.lat : el.center?.lat;
      const lng = el.type === 'node' ? el.lon : el.center?.lon;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;

      const tags = el.tags || {};
      const operatorId = classifyOp(tags);
      const category =
        tags['communication:mobile_phone'] === 'yes' || ['mci', 'irancell', 'rightel', 'shatel'].includes(operatorId)
          ? 'mobile_mast'
          : tags.man_made === 'antenna'
          ? 'antenna'
          : tags.man_made === 'tower' || tags.man_made === 'communications_tower'
          ? 'tower'
          : 'mast';

      const id = `${el.type}/${el.id}`;
      dedup.set(id, {
        id,
        osmType: el.type,
        osmId: el.id,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        name: tags['name:fa'] || tags.name || tags['name:en'] || `دکل ${city.name}`,
        operatorId,
        operatorRaw: tags.operator || tags['operator:fa'] || tags.brand || null,
        technologies: classifyTechs(tags),
        category,
        categoryLabelFa: CATEGORY_LABELS[category],
        height: tags.height || tags['tower:height'] || null,
        structure: tags['tower:construction'] || null,
        description: tags.description || tags.note || null,
        sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        tags,
        source: 'osm',
        verificationStatus: 'verified',
      });
      added++;
    }

    cityCounts[city.name] = added;
    console.log(`  -> ${added} records (via ${host})`);
    // Polite delay between cities to avoid Overpass 429 rate-limits
    await sleep(5000);
  }

  let opencellidCount = 0;
  const token = (process.env.OPENCELLID_TOKEN || '').trim();
  if (token && token !== 'YOUR_OPENCELLID_TOKEN') {
    try {
      console.log('Fetching OpenCelliD MCC 432 (Iran)...');
      const fileParam = process.env.OPENCELLID_FILE || '432.csv.gz';
      const ocidUrls = [
        `https://opencellid.org/ocid/downloads?token=${encodeURIComponent(token)}&type=mcc&file=${encodeURIComponent(fileParam)}`,
        `https://download.unwiredlabs.com/ocid/downloads?token=${encodeURIComponent(token)}&mcc=432`,
        `https://download.unwiredlabs.com/ocid/downloads?token=${encodeURIComponent(token)}&file=${encodeURIComponent(fileParam)}`,
      ];

      let res = null;
      for (const candidateUrl of ocidUrls) {
        const host = new URL(candidateUrl).host;
        const attempt = await fetch(candidateUrl);
        if (attempt.ok) {
          res = attempt;
          console.log(`  OpenCelliD connected via ${host}`);
          break;
        }
        console.warn(`  OpenCelliD [${host}] returned HTTP ${attempt.status}, trying next...`);
      }

      if (!res) {
        console.warn('All OpenCelliD country URLs failed, keeping OSM towers.');
      } else {
        const rawBuf = Buffer.from(await res.arrayBuffer());
        const isGzip = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
        const csv = isGzip ? zlib.gunzipSync(rawBuf).toString('utf8') : rawBuf.toString('utf8');

        if (!csv.includes(',') || csv.trim().startsWith('<') || csv.trim().startsWith('{')) {
          console.warn('OpenCelliD did not return valid CSV/gzip. Response:', csv.slice(0, 220).trim());
        } else {
          const lines = csv.split(/\r?\n/);
          const maxImport = Number.parseInt(process.env.OPENCELLID_MAX_IMPORT || '10000', 10) || 10000;
          const mncMap = { '11': 'mci', '35': 'irancell', '20': 'rightel', '08': 'shatel' };

          for (const line of lines) {
            if (!line || line.startsWith('radio,')) continue;
            const [radio, mcc, net, area, cell, , lonStr, latStr, rangeStr] = line.split(',');
            if (mcc !== '432') continue;
            const lat = Number(latStr);
            const lng = Number(lonStr);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
            const r = String(radio || '').toUpperCase();
            const tech = r.includes('NR') || r.includes('5G') ? '5G' : r.includes('LTE') ? '4G' : r.includes('UMTS') ? '3G' : r.includes('GSM') ? '2G' : 'unknown';
            const rangeMeters = Number(rangeStr);

            dedup.set(`ocid/${net}-${area}-${cell}`, {
              id: `ocid/${net}-${area}-${cell}`,
              osmType: 'node',
              osmId: 0,
              lat: Number(lat.toFixed(6)),
              lng: Number(lng.toFixed(6)),
              name: `سلول ${radio} (${cell})`,
              operatorId: mncMap[net] || 'other',
              operatorRaw: `MCC 432 / MNC ${net}`,
              technologies: [tech],
              category: 'mobile_mast',
              categoryLabelFa: CATEGORY_LABELS.mobile_mast,
              height: null,
              structure: null,
              description: null,
              sourceUrl: '',
              tags: { source: 'OpenCelliD (CC BY-SA 4.0)', radio, mcc, mnc: net, lac_tac: area, cell_id: cell },
              source: 'opencellid',
              verificationStatus: 'verified',
              cellId: cell,
              lac: area,
              rangeMeters: Number.isFinite(rangeMeters) && rangeMeters > 0 ? Math.min(Math.round(rangeMeters), 25000) : null,
            });
            opencellidCount++;
            if (opencellidCount >= maxImport) break;
          }
          console.log(`Imported ${opencellidCount} OpenCelliD records`);
        }
      }
    } catch (err) {
      console.warn('OpenCelliD sync failed (keeping OSM towers):', err instanceof Error ? err.message : String(err));
    }
  } else if (token === 'YOUR_OPENCELLID_TOKEN') {
    console.warn('Skipping OpenCelliD: please replace YOUR_OPENCELLID_TOKEN in .env with your real token.');
  }

  const towers = Array.from(dedup.values());
  const meta = {
    syncedAt: new Date().toISOString(),
    total: towers.length,
    opencellidCount,
    cityCounts,
  };

  fs.writeFileSync(TOWERS_PATH, JSON.stringify(towers));
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2));
  console.log(`Done! Saved ${towers.length} total towers to public/data/towers.json`);
}

main().catch((err) => {
  console.error('Export failed:', err);
  process.exit(1);
});
