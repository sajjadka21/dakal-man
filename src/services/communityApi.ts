import type { BoundingBox, OperatorId, TechType, TowerCategory, TowerRecord } from '../types/tower';

const REPORTER_KEY = 'dakal-man:reporter-id';

function getOrCreateReporterId(): string {
  try {
    const existing = localStorage.getItem(REPORTER_KEY);
    if (existing && existing.length >= 16) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `rep-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(REPORTER_KEY, generated);
    return generated;
  } catch {
    return `rep-anon-${Date.now()}`;
  }
}

export interface SubmitTowerInput {
  lat: number;
  lng: number;
  operatorId: OperatorId;
  technologies: TechType[];
  category: TowerCategory;
  name?: string;
  height?: string;
  structure?: string;
  description?: string;
  cellId?: string;
  lac?: string;
  rangeMeters?: number;
}

export interface SubmitTowerResponse {
  matched: boolean;
  alreadyConfirmed: boolean;
  promoted: boolean;
  distanceMeters?: number;
  tower: TowerRecord;
  threshold: number;
}

export interface ConfirmTowerResponse {
  alreadyConfirmed: boolean;
  promoted: boolean;
  tower: TowerRecord;
  threshold: number;
}

export interface SyncStatusResponse {
  verificationThreshold: number;
  matchRadiusMeters: number;
  counts: {
    total: number;
    pendingCommunity: number;
    verifiedCommunity: number;
    osmCount: number;
    opencellidCount: number;
  };
  lastRuns: {
    id: number;
    source: string;
    started_at: number;
    finished_at: number | null;
    status: string;
    records_count: number;
    message: string | null;
  }[];
}

export interface CommunityTowersPayload {
  towers: TowerRecord[];
  verificationThreshold: number;
  counts: SyncStatusResponse['counts'];
  lastRuns: SyncStatusResponse['lastRuns'];
}

export async function fetchBackendTowers(
  bounds?: BoundingBox,
  includePending = true,
  signal?: AbortSignal
): Promise<CommunityTowersPayload | null> {
  const params = new URLSearchParams({
    includePending: includePending ? '1' : '0',
    limit: '1500',
  });
  if (bounds) {
    params.set('south', String(bounds.south));
    params.set('west', String(bounds.west));
    params.set('north', String(bounds.north));
    params.set('east', String(bounds.east));
  }

  try {
    const res = await fetch(`/api/towers?${params.toString()}`, {
      headers: {
        'X-Reporter-Id': getOrCreateReporterId(),
      },
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as CommunityTowersPayload;
    if (!Array.isArray(data.towers)) return null;
    return data;
  } catch {
    // Backend may not be running in pure static dev mode
    return null;
  }
}

export async function submitCommunityTower(
  input: SubmitTowerInput
): Promise<SubmitTowerResponse> {
  const reporterId = getOrCreateReporterId();
  const res = await fetch('/api/towers/submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Reporter-Id': reporterId,
    },
    body: JSON.stringify({ ...input, reporterId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'خطا در ثبت دکل روی سرور.');
  }
  return data as SubmitTowerResponse;
}

export async function confirmCommunityTower(
  towerId: string
): Promise<ConfirmTowerResponse> {
  const reporterId = getOrCreateReporterId();
  const res = await fetch(`/api/towers/${encodeURIComponent(towerId)}/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Reporter-Id': reporterId,
    },
    body: JSON.stringify({ reporterId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'خطا در ثبت تایید دکل.');
  }
  return data as ConfirmTowerResponse;
}
