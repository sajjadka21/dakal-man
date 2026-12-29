import zlib from 'node:zlib';
import { db, upsertSyncedTower } from './db.js';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const SYNC_CITIES = [
  { name: 'تهران', south: 35.56, west: 51.18, north: 35.82, east: 51.58 },
  { name: 'مشهد', south: 36.18, west: 59.45, north: 36.42, east: 59.75 },
  { name: 'اصفهان', south: 32.54, west: 51.52, north: 32.78, east: 51.82 },
  { name: 'شیراز', south: 29.50, west: 52.42, north: 29.72, east: 52.72 },
  { name: 'تبریز', south: 37.98, west: 46.15, north: 38.18, east: 46.42 },
  { name: 'کرج', south: 35.76, west: 50.82, north: 35.92, east: 51.08 },
  { name: 'اهواز', south: 31.22, west: 48.55, north: 31.42, east: 48.80 },
  { name: 'قم', south: 34.56, west: 50.78, north: 34.72, east: 50.98 },
];

const MCI_PATTERN = /(همراه\s*اول|ارتباطات\s*سیار|hamrah[-\s]*e?\s*aval|\bmci\b|\bhma\b|432[-_\s]?11)/i;
const IRANCELL_PATTERN = /(ایرانسل|ام\s*تی\s*ان|\birancell\b|\bmtn\b|432[-_\s]?35)/i;
const RIGHTEL_PATTERN = /(رایتل|\brightel\b|تامین\s*تلکام|432[-_\s]?20)/i;
const SHATEL_PATTERN = /(شاتل\s*موبایل|\bshatel\s*mobile\b|\bshatel\b|432[-_\s]?08)/i;
const TCI_PATTERN = /(مخابرات|شرکت\s*مخابرات|\btci\b|telecommunication\s+company\s+of\s+iran|مخابراتی)/i;
const OTHER_PATTERN = /(تالیا|\btaliya\b|مبین\s*نت|\bmobinnet\b|آسیاتک|\basiatech\b|های\s*وب|\bhiweb\b|زیتل|\bzitel\b|سامانتل|\bsamantel\b)/i;

function classifyOp(tags) {
  const text = [tags.operator, tags['operator:fa'], tags['operator:en'], tags.brand, tags.name, tags['name:fa'], tags['name:en'], tags.description]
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

function mncToOperator(mnc) {
  switch (String(mnc)) {
    case '11': return 'mci';
    case '35': return 'irancell';
    case '20': return 'rightel';
    case '08': return 'shatel';
    case '19': return 'other';
    default: return 'other';
  }
}

function radioToTech(radio) {
  const r = String(radio || '').toUpperCase();
  if (r.includes('NR') || r.includes('5G')) return ['5G'];
  if (r.includes('LTE')) return ['4G'];
  if (r.includes('UMTS') || r.includes('CDMA')) return ['3G'];
  if (r.includes('GSM')) return ['2G'];
  return ['unknown'];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchCityOverpass(city) {
  const b = `${city.south},${city.west},${city.north},${city.east}`;
  const query = `[out:json][timeout:25];
(
  node["man_made"="mast"]["tower:type"="communication"](${b});
  node["man_made"="tower"]["tower:type"="communication"](${b});
  node["man_made"="antenna"](${b});
  node["communication:mobile_phone"="yes"](${b});
  node["telecom"="base_station"](${b});
  way["man_made"="mast"]["tower:type"="communication"](${b});
  way["communication:mobile_phone"="yes"](${b});
);
out center tags 800;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      return Array.isArray(json.elements) ? json.elements : [];
    } catch {
      // try next mirror
    }
  }
  return [];
}

function startRun(source) {
  const info = db
    .prepare('INSERT INTO sync_runs (source, started_at, status) VALUES (?, ?, ?)')
    .run(source, Date.now(), 'running');
  return Number(info.lastInsertRowid);
}

function finishRun(id, status, count, message) {
  db.prepare(
    'UPDATE sync_runs SET finished_at = ?, status = ?, records_count = ?, message = ? WHERE id = ?'
  ).run(Date.now(), status, count, message, id);
}

export async function runOsmSync() {
  const runId = startRun('osm');
  let upserted = 0;

  try {
    for (const city of SYNC_CITIES) {
      const elements = await fetchCityOverpass(city);
      db.exec('BEGIN');
      try {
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
              : tags.man_made === 'tower'
              ? 'tower'
              : 'mast';

          upsertSyncedTower({
            id: `osm/${el.type}/${el.id}`,
            source: 'osm',
            osmType: el.type,
            osmId: el.id,
            lat,
            lng,
            operatorId,
            operatorRaw: tags.operator || tags['operator:fa'] || tags.brand || null,
            name: tags['name:fa'] || tags.name || tags['name:en'] || `دکل ${city.name}`,
            technologies: classifyTechs(tags),
            category,
            height: tags.height || tags['tower:height'] || null,
            structure: tags['tower:construction'] || null,
            description: tags.description || tags.note || null,
            rawTags: tags,
          });
          upserted++;
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      await sleep(1500);
    }

    finishRun(runId, 'success', upserted, `همگام‌سازی ${SYNC_CITIES.length} شهر اصلی از OpenStreetMap انجام شد.`);
    return { source: 'osm', count: upserted };
  } catch (err) {
    finishRun(runId, 'error', upserted, err instanceof Error ? err.message : 'OSM sync failed');
    throw err;
  }
}

export async function runOpenCellIdSync() {
  const token = process.env.OPENCELLID_TOKEN;
  if (!token) {
    return { source: 'opencellid', skipped: true, reason: 'OPENCELLID_TOKEN تنظیم نشده است.' };
  }

  const runId = startRun('opencellid');
  let upserted = 0;

  try {
    const fileParam = process.env.OPENCELLID_FILE || '432.csv.gz';
    const url = `https://download.unwiredlabs.com/ocid/downloads?token=${encodeURIComponent(token)}&file=${encodeURIComponent(fileParam)}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`OpenCelliD HTTP ${res.status}`);
    }

    const gzBuf = Buffer.from(await res.arrayBuffer());
    const csvText = zlib.gunzipSync(gzBuf).toString('utf8');
    const lines = csvText.split(/\r?\n/);

    // Limit per run on small containers so SQLite stays snappy
    const maxImport = Number.parseInt(process.env.OPENCELLID_MAX_IMPORT || '15000', 10) || 15000;

    db.exec('BEGIN');
    try {
      for (const line of lines) {
        if (!line || line.startsWith('radio,')) continue;
        const parts = line.split(',');
        if (parts.length < 10) continue;
        const [radio, mcc, net, area, cell, , lonStr, latStr, rangeStr] = parts;
        if (mcc !== '432') continue;
        const lat = Number(latStr);
        const lng = Number(lonStr);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const operatorId = mncToOperator(net);
        const rangeMeters = Number(rangeStr);

        upsertSyncedTower({
          id: `ocid/${net}-${area}-${cell}`,
          source: 'opencellid',
          lat,
          lng,
          operatorId,
          operatorRaw: `MCC 432 / MNC ${net}`,
          name: `سلول ${radio} (${cell})`,
          technologies: radioToTech(radio),
          category: 'mobile_mast',
          cellId: cell,
          lac: area,
          rangeMeters: Number.isFinite(rangeMeters) && rangeMeters > 0 ? Math.min(Math.round(rangeMeters), 25000) : null,
          rawTags: {
            source: 'OpenCelliD (CC BY-SA 4.0)',
            radio,
            mcc,
            mnc: net,
            lac_tac: area,
            cell_id: cell,
            range_m: rangeStr,
          },
        });
        upserted++;
        if (upserted >= maxImport) break;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    finishRun(runId, 'success', upserted, `واردسازی ${upserted} رکورد ایران (MCC 432) از OpenCelliD انجام شد.`);
    return { source: 'opencellid', count: upserted };
  } catch (err) {
    finishRun(runId, 'error', upserted, err instanceof Error ? err.message : 'OpenCelliD sync failed');
    throw err;
  }
}

let isSyncing = false;

export async function runAllSyncs() {
  if (isSyncing) {
    return { busy: true };
  }
  isSyncing = true;
  try {
    const results = [];
    results.push(await runOsmSync().catch((e) => ({ source: 'osm', error: e.message })));
    results.push(await runOpenCellIdSync().catch((e) => ({ source: 'opencellid', error: e.message })));
    return { busy: false, results };
  } finally {
    isSyncing = false;
  }
}

export function startDailyCron() {
  const intervalHours = Math.max(1, Number.parseInt(process.env.SYNC_INTERVAL_HOURS || '24', 10) || 24);
  const enabled = process.env.DISABLE_CRON !== 'true';
  if (!enabled) {
    console.log('[cron] Daily sync disabled via DISABLE_CRON=true');
    return;
  }

  const ms = intervalHours * 60 * 60 * 1000;
  console.log(`[cron] Scheduled automatic tower sync every ${intervalHours}h`);

  setInterval(() => {
    console.log('[cron] Starting scheduled tower sync...');
    runAllSyncs()
      .then((res) => console.log('[cron] Finished:', JSON.stringify(res)))
      .catch((err) => console.error('[cron] Error:', err));
  }, ms).unref();
}
