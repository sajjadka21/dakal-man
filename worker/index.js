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

const VALID_OPERATORS = new Set(['mci', 'irancell', 'rightel', 'shatel', 'tci', 'other']);
const VALID_TECHS = new Set(['2G', '3G', '4G', '5G']);
const VALID_CATEGORIES = new Set(['mobile_mast', 'mast', 'tower', 'antenna']);

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function cleanString(value, maxLen = 180) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function parseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

async function resolveReporterId(request, bodyReporter) {
  const headerId = (request.headers.get('X-Reporter-Id') || '').trim();
  const raw = (headerId || (typeof bodyReporter === 'string' ? bodyReporter.trim() : '')).slice(0, 100);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ua = (request.headers.get('User-Agent') || '').slice(0, 120);
  const seed = raw.length >= 12 ? `tok:${raw}` : `ipua:${ip}:${ua}`;
  return sha256Hex(seed);
}

function rowToDto(row, confirmedSet, threshold) {
  return {
    id: row.id,
    osmType: 'node',
    osmId: 0,
    lat: row.lat,
    lng: row.lng,
    name: row.name,
    operatorId: row.operator_id,
    operatorRaw: row.operator_raw || OPERATOR_LABELS[row.operator_id] || null,
    technologies: parseJson(row.technologies, ['unknown']),
    category: row.category,
    categoryLabelFa: CATEGORY_LABELS[row.category] || 'دکل مخابراتی',
    height: row.height || null,
    structure: row.structure || null,
    description: row.description || null,
    sourceUrl: '',
    tags: parseJson(row.raw_tags, {}),
    source: row.source || 'community',
    verificationStatus: row.status,
    confirmationsCount: row.confirmations_count,
    verificationThreshold: threshold,
    confirmedByMe: confirmedSet.has(row.id),
    cellId: row.cell_id || null,
    lac: row.lac || null,
    rangeMeters: row.range_meters || null,
    updatedAt: row.updated_at,
  };
}

function mergeTechnologies(existingRaw, incomingList) {
  const existing = parseJson(existingRaw, ['unknown']).filter((t) => t !== 'unknown');
  const incoming = incomingList.filter((t) => t !== 'unknown');
  const merged = new Set([...existing, ...incoming]);
  if (merged.size === 0) return ['unknown'];
  return ['5G', '4G', '3G', '2G'].filter((t) => merged.has(t));
}

function validatePayload(body) {
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: 'مختصات جغرافیایی نامعتبر است.' };
  }
  if (lat < 24 || lat > 40.5 || lng < 43.5 || lng > 64) {
    return { error: 'مختصات باید در محدوده‌ی ایران باشد.' };
  }
  const operatorId = typeof body?.operatorId === 'string' ? body.operatorId.trim() : '';
  if (!VALID_OPERATORS.has(operatorId)) {
    return { error: 'لطفاً اپراتور دکل را انتخاب کنید.' };
  }
  const rawTechs = Array.isArray(body?.technologies) ? body.technologies : [];
  const technologies = Array.from(new Set(rawTechs.filter((t) => VALID_TECHS.has(t))));
  if (technologies.length === 0) technologies.push('unknown');

  const category = VALID_CATEGORIES.has(body?.category) ? body.category : 'mobile_mast';
  const rawRange = body?.rangeMeters !== undefined && body?.rangeMeters !== '' ? Number(body.rangeMeters) : null;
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
      name: cleanString(body?.name, 120),
      height: cleanString(body?.height, 40),
      structure: cleanString(body?.structure, 80),
      description: cleanString(body?.description, 400),
      cellId: cleanString(body?.cellId, 40),
      lac: cleanString(body?.lac, 40),
      rangeMeters,
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const threshold = Math.max(1, Number.parseInt(env.VERIFICATION_THRESHOLD || '10', 10) || 10);
    const matchRadius = Math.max(10, Number.parseInt(env.MATCH_RADIUS_METERS || '75', 10) || 75);

    try {
      if (pathname === '/api/health' && method === 'GET') {
        return json({ ok: true, runtime: 'cloudflare-workers', time: new Date().toISOString() });
      }

      if (pathname === '/api/towers' && method === 'GET') {
        const reporterId = await resolveReporterId(request);
        const includePending = url.searchParams.get('includePending') !== '0';
        const parseNum = (k) => {
          const v = url.searchParams.get(k);
          return v === null || v === '' ? NaN : Number(v);
        };
        const south = parseNum('south');
        const west = parseNum('west');
        const north = parseNum('north');
        const east = parseNum('east');

        const conditions = [];
        const params = [];
        if (Number.isFinite(south) && Number.isFinite(west) && Number.isFinite(north) && Number.isFinite(east)) {
          conditions.push('lat >= ? AND lat <= ? AND lng >= ? AND lng <= ?');
          params.push(south, north, west, east);
        }
        if (!includePending) {
          conditions.push("status = 'verified'");
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rowsRes = await env.DB.prepare(
          `SELECT * FROM towers ${where} ORDER BY updated_at DESC LIMIT 1000`
        )
          .bind(...params)
          .all();

        const confRes = await env.DB.prepare(
          'SELECT tower_id FROM tower_confirmations WHERE reporter_id = ?'
        )
          .bind(reporterId)
          .all();

        const confirmedSet = new Set((confRes.results || []).map((r) => r.tower_id));
        const towers = (rowsRes.results || []).map((row) => rowToDto(row, confirmedSet, threshold));

        return json({
          towers,
          verificationThreshold: threshold,
          counts: {
            total: towers.length,
            pendingCommunity: towers.filter((t) => t.verificationStatus === 'pending').length,
            verifiedCommunity: towers.filter((t) => t.verificationStatus === 'verified').length,
            osmCount: 0,
            opencellidCount: 0,
          },
          lastRuns: [],
        });
      }

      if (pathname === '/api/towers/submit' && method === 'POST') {
        const body = await request.json().catch(() => null);
        const validated = validatePayload(body);
        if (validated.error) return json({ error: validated.error }, 400);

        const data = validated.data;
        const reporterId = await resolveReporterId(request, body?.reporterId);
        const now = Date.now();
        const latPad = Math.max(matchRadius / 111000, 0.001) * 1.4;
        const lngPad = Math.max(matchRadius / 85000, 0.0013) * 1.4;

        const candidatesRes = await env.DB.prepare(
          `SELECT * FROM towers
           WHERE operator_id = ?
             AND lat BETWEEN ? AND ?
             AND lng BETWEEN ? AND ?`
        )
          .bind(data.operatorId, data.lat - latPad, data.lat + latPad, data.lng - lngPad, data.lng + lngPad)
          .all();

        let matched = null;
        let nearestDist = Infinity;
        for (const row of candidatesRes.results || []) {
          const dist = haversineMeters(data.lat, data.lng, row.lat, row.lng);
          if (dist <= matchRadius && dist < nearestDist) {
            nearestDist = dist;
            matched = row;
          }
        }

        if (matched) {
          const existingVote = await env.DB.prepare(
            'SELECT id FROM tower_confirmations WHERE tower_id = ? AND reporter_id = ?'
          )
            .bind(matched.id, reporterId)
            .first();

          if (existingVote) {
            return json({
              matched: true,
              alreadyConfirmed: true,
              promoted: false,
              distanceMeters: Math.round(nearestDist),
              tower: rowToDto(matched, new Set([matched.id]), threshold),
              threshold,
            });
          }

          await env.DB.prepare(
            'INSERT INTO tower_confirmations (tower_id, reporter_id, note, created_at) VALUES (?, ?, ?, ?)'
          )
            .bind(matched.id, reporterId, data.description, now)
            .run();

          const countRow = await env.DB.prepare(
            'SELECT COUNT(*) AS cnt FROM tower_confirmations WHERE tower_id = ?'
          )
            .bind(matched.id)
            .first();

          const count = Number(countRow?.cnt || 1);
          const nextStatus = count >= threshold ? 'verified' : matched.status;
          const promoted = matched.status === 'pending' && nextStatus === 'verified';
          const mergedTechs = mergeTechnologies(matched.technologies, data.technologies);

          await env.DB.prepare(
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
          )
            .bind(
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
            )
            .run();

          const updated = await env.DB.prepare('SELECT * FROM towers WHERE id = ?')
            .bind(matched.id)
            .first();

          return json({
            matched: true,
            alreadyConfirmed: false,
            promoted,
            distanceMeters: Math.round(nearestDist),
            tower: rowToDto(updated, new Set([matched.id]), threshold),
            threshold,
          });
        }

        const id = `community/${crypto.randomUUID()}`;
        const defaultName = data.name || `دکل گزارشی ${OPERATOR_LABELS[data.operatorId] || ''}`.trim();
        const initialStatus = threshold <= 1 ? 'verified' : 'pending';
        const rawTags = {
          source: 'دکل من (ثبت کاربری)',
          operator: OPERATOR_LABELS[data.operatorId] || data.operatorId,
          ...(data.cellId ? { cell_id: data.cellId } : {}),
          ...(data.lac ? { lac_tac: data.lac } : {}),
          ...(data.rangeMeters ? { approx_range_m: String(data.rangeMeters) } : {}),
        };

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO towers (
              id, source, lat, lng, operator_id, operator_raw, name, technologies,
              category, height, structure, description, cell_id, lac, range_meters,
              status, confirmations_count, raw_tags, created_at, updated_at
            ) VALUES (?, 'community', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
          ).bind(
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
          ),
          env.DB.prepare(
            'INSERT INTO tower_confirmations (tower_id, reporter_id, note, created_at) VALUES (?, ?, ?, ?)'
          ).bind(id, reporterId, data.description, now),
        ]);

        const created = await env.DB.prepare('SELECT * FROM towers WHERE id = ?').bind(id).first();

        return json(
          {
            matched: false,
            alreadyConfirmed: false,
            promoted: initialStatus === 'verified',
            tower: rowToDto(created, new Set([id]), threshold),
            threshold,
          },
          201
        );
      }

      const confirmMatch = pathname.match(/^\/api\/towers\/(.+)\/confirm$/);
      if (confirmMatch && method === 'POST') {
        const towerId = decodeURIComponent(confirmMatch[1]);
        const body = await request.json().catch(() => ({}));
        const reporterId = await resolveReporterId(request, body?.reporterId);

        const tower = await env.DB.prepare('SELECT * FROM towers WHERE id = ?').bind(towerId).first();
        if (!tower) return json({ error: 'دکل موردنظر پیدا نشد.' }, 404);

        const existingVote = await env.DB.prepare(
          'SELECT id FROM tower_confirmations WHERE tower_id = ? AND reporter_id = ?'
        )
          .bind(towerId, reporterId)
          .first();

        if (existingVote) {
          return json({
            alreadyConfirmed: true,
            promoted: false,
            tower: rowToDto(tower, new Set([towerId]), threshold),
            threshold,
          });
        }

        const now = Date.now();
        await env.DB.prepare(
          'INSERT INTO tower_confirmations (tower_id, reporter_id, created_at) VALUES (?, ?, ?)'
        )
          .bind(towerId, reporterId, now)
          .run();

        const countRow = await env.DB.prepare(
          'SELECT COUNT(*) AS cnt FROM tower_confirmations WHERE tower_id = ?'
        )
          .bind(towerId)
          .first();

        const count = Number(countRow?.cnt || 1);
        const nextStatus = count >= threshold ? 'verified' : tower.status;
        const promoted = tower.status === 'pending' && nextStatus === 'verified';

        await env.DB.prepare(
          'UPDATE towers SET confirmations_count = ?, status = ?, updated_at = ? WHERE id = ?'
        )
          .bind(count, nextStatus, now, towerId)
          .run();

        const updated = await env.DB.prepare('SELECT * FROM towers WHERE id = ?')
          .bind(towerId)
          .first();

        return json({
          alreadyConfirmed: false,
          promoted,
          tower: rowToDto(updated, new Set([towerId]), threshold),
          threshold,
        });
      }

      return json({ error: 'مسیر API پیدا نشد.' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', path: pathname, message: err?.message }));
      return json({ error: 'خطای داخلی سرور رخ داد.' }, 500);
    }
  },
};
