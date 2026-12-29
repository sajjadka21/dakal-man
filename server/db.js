import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  MATCH_RADIUS_METERS,
  VERIFICATION_THRESHOLD,
  haversineMeters,
} from './validation.js';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : DEFAULT_DATA_DIR;
const DB_PATH = process.env.SQLITE_PATH
  ? path.resolve(process.env.SQLITE_PATH)
  : path.join(DATA_DIR, 'dakal-man.sqlite');

const OPERATOR_LABELS = {
  mci: 'همراه اول',
  irancell: 'ایرانسل',
  rightel: 'رایتل',
  shatel: 'شاتل موبایل',
  tci: 'مخابرات ایران',
  other: 'سایر اپراتورها',
  unknown: 'نامشخص در نقشه',
};

const CATEGORY_LABELS = {
  mobile_mast: 'دکل/سایت موبایل',
  mast: 'دکل مخابراتی',
  tower: 'برج مخابراتی',
  antenna: 'آنتن / BTS',
};

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS towers (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK(source IN ('community', 'osm', 'opencellid')),
    osm_type TEXT,
    osm_id INTEGER,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    operator_id TEXT NOT NULL,
    operator_raw TEXT,
    name TEXT NOT NULL,
    technologies TEXT NOT NULL DEFAULT '["unknown"]',
    category TEXT NOT NULL DEFAULT 'mobile_mast',
    height TEXT,
    structure TEXT,
    description TEXT,
    cell_id TEXT,
    lac TEXT,
    range_meters INTEGER,
    status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('pending', 'verified')),
    confirmations_count INTEGER NOT NULL DEFAULT 1,
    raw_tags TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_towers_lat_lng ON towers(lat, lng);
  CREATE INDEX IF NOT EXISTS idx_towers_status ON towers(status);
  CREATE INDEX IF NOT EXISTS idx_towers_source ON towers(source);
  CREATE INDEX IF NOT EXISTS idx_towers_operator ON towers(operator_id);

  CREATE TABLE IF NOT EXISTS tower_confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tower_id TEXT NOT NULL,
    reporter_id TEXT NOT NULL,
    note TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE(tower_id, reporter_id),
    FOREIGN KEY(tower_id) REFERENCES towers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sync_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    finished_at INTEGER,
    status TEXT NOT NULL,
    records_count INTEGER NOT NULL DEFAULT 0,
    message TEXT
  );
`);

function parseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function rowToTowerDto(row, confirmedSet = new Set()) {
  const technologies = parseJson(row.technologies, ['unknown']);
  const tags = parseJson(row.raw_tags, {});
  const isOsm = row.source === 'osm' && row.osm_type && row.osm_id;

  return {
    id: row.id,
    osmType: row.osm_type || 'node',
    osmId: row.osm_id || 0,
    lat: row.lat,
    lng: row.lng,
    name: row.name,
    operatorId: row.operator_id,
    operatorRaw: row.operator_raw || OPERATOR_LABELS[row.operator_id] || null,
    technologies,
    category: row.category,
    categoryLabelFa: CATEGORY_LABELS[row.category] || 'دکل مخابراتی',
    height: row.height || null,
    structure: row.structure || null,
    description: row.description || null,
    sourceUrl: isOsm ? `https://www.openstreetmap.org/${row.osm_type}/${row.osm_id}` : '',
    tags,
    source: row.source,
    verificationStatus: row.status,
    confirmationsCount: row.confirmations_count,
    verificationThreshold: VERIFICATION_THRESHOLD,
    confirmedByMe: confirmedSet.has(row.id),
    cellId: row.cell_id || null,
    lac: row.lac || null,
    rangeMeters: row.range_meters || null,
    updatedAt: row.updated_at,
  };
}

export function getReporterConfirmedSet(reporterId) {
  if (!reporterId) return new Set();
  const rows = db
    .prepare('SELECT tower_id FROM tower_confirmations WHERE reporter_id = ?')
    .all(reporterId);
  return new Set(rows.map((r) => r.tower_id));
}

export function listTowers({ south, west, north, east, includePending = true, source, reporterId, limit = 1500 }) {
  const conditions = [];
  const params = [];

  if (
    Number.isFinite(south) &&
    Number.isFinite(west) &&
    Number.isFinite(north) &&
    Number.isFinite(east)
  ) {
    conditions.push('lat >= ? AND lat <= ? AND lng >= ? AND lng <= ?');
    params.push(south, north, west, east);
  }

  if (!includePending) {
    conditions.push("status = 'verified'");
  }

  if (source && ['community', 'osm', 'opencellid'].includes(source)) {
    conditions.push('source = ?');
    params.push(source);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 1500, 1), 3000);
  params.push(safeLimit);

  const rows = db
    .prepare(`SELECT * FROM towers ${where} ORDER BY updated_at DESC LIMIT ?`)
    .all(...params);

  const confirmedSet = getReporterConfirmedSet(reporterId);
  return rows.map((row) => rowToTowerDto(row, confirmedSet));
}

function mergeTechnologies(existingRaw, incomingList) {
  const existing = parseJson(existingRaw, ['unknown']).filter((t) => t !== 'unknown');
  const incoming = incomingList.filter((t) => t !== 'unknown');
  const merged = new Set([...existing, ...incoming]);
  if (merged.size === 0) return ['unknown'];
  return ['5G', '4G', '3G', '2G'].filter((t) => merged.has(t));
}

export function submitCommunityTower(data, reporterId) {
  const now = Date.now();
  // ~0.001 deg is ~110m latitude, enough pre-filter for MATCH_RADIUS_METERS
  const latPad = Math.max(MATCH_RADIUS_METERS / 111000, 0.001) * 1.4;
  const lngPad = Math.max(MATCH_RADIUS_METERS / 85000, 0.0013) * 1.4;

  const candidates = db
    .prepare(
      `SELECT * FROM towers
       WHERE source = 'community'
         AND operator_id = ?
         AND lat BETWEEN ? AND ?
         AND lng BETWEEN ? AND ?`
    )
    .all(
      data.operatorId,
      data.lat - latPad,
      data.lat + latPad,
      data.lng - lngPad,
      data.lng + lngPad
    );

  let matched = null;
  let nearestDist = Infinity;
  for (const row of candidates) {
    const dist = haversineMeters(data.lat, data.lng, row.lat, row.lng);
    if (dist <= MATCH_RADIUS_METERS && dist < nearestDist) {
      nearestDist = dist;
      matched = row;
    }
  }

  db.exec('BEGIN');
  try {
    if (matched) {
      const existingVote = db
        .prepare('SELECT id FROM tower_confirmations WHERE tower_id = ? AND reporter_id = ?')
        .get(matched.id, reporterId);

      if (existingVote) {
        db.exec('COMMIT');
        const confirmedSet = new Set([matched.id]);
        return {
          matched: true,
          alreadyConfirmed: true,
          promoted: false,
          distanceMeters: Math.round(nearestDist),
          tower: rowToTowerDto(matched, confirmedSet),
          threshold: VERIFICATION_THRESHOLD,
        };
      }

      db.prepare(
        'INSERT INTO tower_confirmations (tower_id, reporter_id, note, created_at) VALUES (?, ?, ?, ?)'
      ).run(matched.id, reporterId, data.description || null, now);

      const countRow = db
        .prepare('SELECT COUNT(*) AS cnt FROM tower_confirmations WHERE tower_id = ?')
        .get(matched.id);
      const count = Number(countRow.cnt);
      const nextStatus = count >= VERIFICATION_THRESHOLD ? 'verified' : matched.status;
      const promoted = matched.status === 'pending' && nextStatus === 'verified';
      const mergedTechs = mergeTechnologies(matched.technologies, data.technologies);

      db.prepare(
        `UPDATE towers
         SET confirmations_count = ?,
             status = ?,
             technologies = ?,
             height = COALESCE(height, ?),
             structure = COALESCE(structure, ?),
             cell_id = COALESCE(cell_id, ?),
             lac = COALESCE(lac, ?),
             range_meters = COALESCE(range_meters, ?),
             updated_at = ?
         WHERE id = ?`
      ).run(
        count,
        nextStatus,
        JSON.stringify(mergedTechs),
        data.height,
        data.structure,
        data.cellId,
        data.lac,
        data.rangeMeters,
        now,
        matched.id
      );

      const updated = db.prepare('SELECT * FROM towers WHERE id = ?').get(matched.id);
      db.exec('COMMIT');

      return {
        matched: true,
        alreadyConfirmed: false,
        promoted,
        distanceMeters: Math.round(nearestDist),
        tower: rowToTowerDto(updated, new Set([matched.id])),
        threshold: VERIFICATION_THRESHOLD,
      };
    }

    // Create a new pending community submission
    const id = `community/${crypto.randomUUID()}`;
    const defaultName =
      data.name || `دکل گزارشی ${OPERATOR_LABELS[data.operatorId] || ''}`.trim();
    const initialStatus = VERIFICATION_THRESHOLD <= 1 ? 'verified' : 'pending';
    const rawTags = {
      source: 'دکل من (ثبت کاربری)',
      operator: OPERATOR_LABELS[data.operatorId] || data.operatorId,
      ...(data.cellId ? { cell_id: data.cellId } : {}),
      ...(data.lac ? { lac_tac: data.lac } : {}),
      ...(data.rangeMeters ? { approx_range_m: String(data.rangeMeters) } : {}),
    };

    db.prepare(
      `INSERT INTO towers (
        id, source, lat, lng, operator_id, operator_raw, name, technologies,
        category, height, structure, description, cell_id, lac, range_meters,
        status, confirmations_count, raw_tags, created_at, updated_at
      ) VALUES (?, 'community', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      id,
      data.lat,
      data.lng,
      data.operatorId,
      OPERATOR_LABELS[data.operatorId] || data.operatorId,
      defaultName,
      JSON.stringify(data.technologies),
      data.category,
      data.height,
      data.structure,
      data.description,
      data.cellId,
      data.lac,
      data.rangeMeters,
      initialStatus,
      JSON.stringify(rawTags),
      now,
      now
    );

    db.prepare(
      'INSERT INTO tower_confirmations (tower_id, reporter_id, note, created_at) VALUES (?, ?, ?, ?)'
    ).run(id, reporterId, data.description || null, now);

    const created = db.prepare('SELECT * FROM towers WHERE id = ?').get(id);
    db.exec('COMMIT');

    return {
      matched: false,
      alreadyConfirmed: false,
      promoted: initialStatus === 'verified',
      tower: rowToTowerDto(created, new Set([id])),
      threshold: VERIFICATION_THRESHOLD,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function confirmCommunityTower(towerId, reporterId) {
  const tower = db.prepare('SELECT * FROM towers WHERE id = ?').get(towerId);
  if (!tower) {
    return { notFound: true };
  }
  if (tower.source !== 'community') {
    return { invalidSource: true };
  }

  const now = Date.now();
  db.exec('BEGIN');
  try {
    const existing = db
      .prepare('SELECT id FROM tower_confirmations WHERE tower_id = ? AND reporter_id = ?')
      .get(towerId, reporterId);

    if (existing) {
      db.exec('COMMIT');
      return {
        alreadyConfirmed: true,
        promoted: false,
        tower: rowToTowerDto(tower, new Set([towerId])),
        threshold: VERIFICATION_THRESHOLD,
      };
    }

    db.prepare(
      'INSERT INTO tower_confirmations (tower_id, reporter_id, created_at) VALUES (?, ?, ?)'
    ).run(towerId, reporterId, now);

    const countRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM tower_confirmations WHERE tower_id = ?')
      .get(towerId);
    const count = Number(countRow.cnt);
    const nextStatus = count >= VERIFICATION_THRESHOLD ? 'verified' : tower.status;
    const promoted = tower.status === 'pending' && nextStatus === 'verified';

    db.prepare(
      'UPDATE towers SET confirmations_count = ?, status = ?, updated_at = ? WHERE id = ?'
    ).run(count, nextStatus, now, towerId);

    const updated = db.prepare('SELECT * FROM towers WHERE id = ?').get(towerId);
    db.exec('COMMIT');

    return {
      alreadyConfirmed: false,
      promoted,
      tower: rowToTowerDto(updated, new Set([towerId])),
      threshold: VERIFICATION_THRESHOLD,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertSyncedTower(record) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO towers (
      id, source, osm_type, osm_id, lat, lng, operator_id, operator_raw, name,
      technologies, category, height, structure, description, cell_id, lac,
      range_meters, status, confirmations_count, raw_tags, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', 10, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      lat = excluded.lat,
      lng = excluded.lng,
      operator_id = excluded.operator_id,
      operator_raw = excluded.operator_raw,
      name = excluded.name,
      technologies = excluded.technologies,
      category = excluded.category,
      height = excluded.height,
      structure = excluded.structure,
      description = excluded.description,
      cell_id = excluded.cell_id,
      lac = excluded.lac,
      range_meters = excluded.range_meters,
      raw_tags = excluded.raw_tags,
      updated_at = excluded.updated_at`
  ).run(
    record.id,
    record.source,
    record.osmType || null,
    record.osmId || null,
    record.lat,
    record.lng,
    record.operatorId,
    record.operatorRaw || null,
    record.name,
    JSON.stringify(record.technologies || ['unknown']),
    record.category || 'mobile_mast',
    record.height || null,
    record.structure || null,
    record.description || null,
    record.cellId || null,
    record.lac || null,
    record.rangeMeters || null,
    JSON.stringify(record.rawTags || {}),
    now,
    now
  );
}

export function getStatsAndSyncStatus() {
  const totals = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN source = 'community' AND status = 'pending' THEN 1 ELSE 0 END) AS pendingCommunity,
         SUM(CASE WHEN source = 'community' AND status = 'verified' THEN 1 ELSE 0 END) AS verifiedCommunity,
         SUM(CASE WHEN source = 'osm' THEN 1 ELSE 0 END) AS osmCount,
         SUM(CASE WHEN source = 'opencellid' THEN 1 ELSE 0 END) AS opencellidCount
       FROM towers`
    )
    .get();

  const lastRuns = db
    .prepare('SELECT * FROM sync_runs ORDER BY started_at DESC LIMIT 6')
    .all();

  return {
    verificationThreshold: VERIFICATION_THRESHOLD,
    matchRadiusMeters: MATCH_RADIUS_METERS,
    counts: {
      total: Number(totals.total || 0),
      pendingCommunity: Number(totals.pendingCommunity || 0),
      verifiedCommunity: Number(totals.verifiedCommunity || 0),
      osmCount: Number(totals.osmCount || 0),
      opencellidCount: Number(totals.opencellidCount || 0),
    },
    lastRuns,
    dbPath: path.basename(DB_PATH),
  };
}
