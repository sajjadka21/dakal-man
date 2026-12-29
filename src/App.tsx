import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type L from 'leaflet';
import { AlertTriangle, Crosshair, Loader2, LocateFixed, MapPin, RadioTower, X } from 'lucide-react';
import { TowerMap } from './components/TowerMap/TowerMap';
import { SearchBar } from './components/SearchBar/SearchBar';
import { FilterPanel } from './components/FilterPanel/FilterPanel';
import { TowerDetailCard } from './components/TowerDetailCard/TowerDetailCard';
import { MapControls } from './components/MapControls/MapControls';
import { SubmitTowerModal } from './components/SubmitTowerModal/SubmitTowerModal';
import { CoverageModal } from './components/CoverageModal/CoverageModal';
import { PwaInstallBanner } from './components/PwaInstallBanner/PwaInstallBanner';
import { useTheme } from './hooks/useTheme';
import { useTowers } from './hooks/useTowers';
import {
  confirmCommunityTower,
  fetchBackendTowers,
  type SubmitTowerResponse,
} from './services/communityApi';
import { distanceMeters, formatDistanceFa, reverseGeocodeIran } from './services/geocoding';
import type { IranProvince } from './constants/provinces';
import type {
  BaseMapStyle,
  BoundingBox,
  FilterState,
  GeocodingResult,
  OperatorId,
  TechType,
  TowerRecord,
} from './types/tower';
import { DEFAULT_CITY, type QuickCity } from './constants/cities';
import { OPERATOR_ORDER, OPERATORS, TECH_ORDER } from './constants/operators';
import { MIN_FETCH_ZOOM } from './services/overpass';

const INITIAL_FILTERS: FilterState = {
  operators: [],
  technologies: [],
  onlyMobileTagged: false,
  showPending: true,
  showCoverageRings: false,
  searchQuery: '',
};

function distanceSq(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = aLat - bLat;
  const dLng = aLng - bLng;
  return dLat * dLat + dLng * dLng;
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const { towers: osmTowers, status, fetchArea, clearAll, dismissError } = useTowers();

  const [backendTowers, setBackendTowers] = useState<TowerRecord[]>([]);
  const [staticTowers, setStaticTowers] = useState<TowerRecord[]>([]);
  const [verificationThreshold, setVerificationThreshold] = useState(10);
  const [lastSyncTimeText, setLastSyncTimeText] = useState<string | null>(null);

  const [baseMapStyle, setBaseMapStyle] = useState<BaseMapStyle>(() =>
    theme === 'dark' ? 'dark' : 'light'
  );
  const [userPickedMapStyle, setUserPickedMapStyle] = useState(false);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [selectedTower, setSelectedTower] = useState<TowerRecord | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isCoverageOpen, setIsCoverageOpen] = useState(false);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);

  const [targetView, setTargetView] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [userAddress, setUserAddress] = useState<string | null>(null);
  const [showLocationPrompt, setShowLocationPrompt] = useState(() => {
    try {
      return localStorage.getItem('dakal-man:loc-prompt-seen') !== '1';
    } catch {
      return true;
    }
  });
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState(DEFAULT_CITY.zoom);

  const mapRef = useRef<L.Map | null>(null);
  const lastBoundsRef = useRef<BoundingBox | null>(null);
  const mapCenterRef = useRef<{ lat: number; lng: number }>({
    lat: DEFAULT_CITY.lat,
    lng: DEFAULT_CITY.lng,
  });
  const initialFetchDoneRef = useRef(false);

  const loadBackendTowers = useCallback(async (bounds?: BoundingBox) => {
    const payload = await fetchBackendTowers(bounds, true);
    if (!payload) return;
    setBackendTowers(payload.towers);
    if (payload.verificationThreshold) {
      setVerificationThreshold(payload.verificationThreshold);
    }
    const lastSuccess = payload.lastRuns?.find((r) => r.status === 'success' && r.finished_at);
    if (lastSuccess?.finished_at) {
      setLastSyncTimeText(
        new Date(lastSuccess.finished_at).toLocaleString('fa-IR', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }
  }, []);

  // Load daily static snapshot (synced from laptop -> GitHub -> Cloudflare CDN)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [towersRes, metaRes] = await Promise.all([
          fetch('/data/towers.json'),
          fetch('/data/meta.json'),
        ]);
        if (!active) return;
        if (towersRes.ok) {
          const data = (await towersRes.json()) as TowerRecord[];
          if (Array.isArray(data) && data.length > 0) {
            setStaticTowers(data);
          }
        }
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as { syncedAt?: string | null };
          if (meta.syncedAt) {
            setLastSyncTimeText(
              new Date(meta.syncedAt).toLocaleString('fa-IR', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            );
          }
        }
      } catch {
        // Ignore if static snapshot is absent
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Merge static daily snapshot + live OSM + Cloudflare D1 community towers (deduped by id)
  const mergedTowers = useMemo(() => {
    const byId = new Map<string, TowerRecord>();
    for (const t of staticTowers) {
      byId.set(t.id, t);
    }
    for (const t of osmTowers) {
      byId.set(t.id, t);
    }
    for (const t of backendTowers) {
      byId.set(t.id, t);
    }
    return Array.from(byId.values());
  }, [staticTowers, osmTowers, backendTowers]);

  // Sync light/dark map tiles automatically unless user manually chose OSM/Satellite
  useEffect(() => {
    if (!userPickedMapStyle) {
      setBaseMapStyle(theme === 'dark' ? 'dark' : 'light');
    }
  }, [theme, userPickedMapStyle]);

  const handleMapReady = useCallback((map: L.Map) => {
    mapRef.current = map;
  }, []);

  const handleViewportChange = useCallback(
    (info: { bounds: BoundingBox; zoom: number; center: { lat: number; lng: number } }) => {
      lastBoundsRef.current = info.bounds;
      mapCenterRef.current = info.center;
      setCurrentZoom(info.zoom);

      if (!initialFetchDoneRef.current && info.zoom >= MIN_FETCH_ZOOM) {
        initialFetchDoneRef.current = true;
        void fetchArea(info.bounds, { allowClamp: true });
        void loadBackendTowers(info.bounds);
      }
    },
    [fetchArea, loadBackendTowers]
  );

  const handleFetchCurrentArea = useCallback(
    (force = false) => {
      if (!lastBoundsRef.current) return;
      void fetchArea(lastBoundsRef.current, { forceRefresh: force });
      void loadBackendTowers(lastBoundsRef.current);
    },
    [fetchArea, loadBackendTowers]
  );

  const handleToggleOperator = useCallback((op: OperatorId) => {
    setFilters((prev) => {
      const exists = prev.operators.includes(op);
      return {
        ...prev,
        operators: exists
          ? prev.operators.filter((item) => item !== op)
          : [...prev.operators, op],
      };
    });
  }, []);

  const handleToggleTech = useCallback((tech: TechType) => {
    setFilters((prev) => {
      const exists = prev.technologies.includes(tech);
      return {
        ...prev,
        technologies: exists
          ? prev.technologies.filter((item) => item !== tech)
          : [...prev.technologies, tech],
      };
    });
  }, []);

  const handleToggleOnlyMobile = useCallback(() => {
    setFilters((prev) => ({ ...prev, onlyMobileTagged: !prev.onlyMobileTagged }));
  }, []);

  const handleToggleShowPending = useCallback(() => {
    setFilters((prev) => ({ ...prev, showPending: !prev.showPending }));
  }, []);

  const handleToggleCoverageRings = useCallback(() => {
    setFilters((prev) => ({ ...prev, showCoverageRings: !prev.showCoverageRings }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const handleSelectCity = useCallback(
    (city: QuickCity) => {
      setSelectedTower(null);
      setConfirmMessage(null);
      setTargetView({ lat: city.lat, lng: city.lng, zoom: city.zoom, nonce: Date.now() });

      const bbox: BoundingBox = {
        south: city.lat - 0.08,
        north: city.lat + 0.08,
        west: city.lng - 0.11,
        east: city.lng + 0.11,
      };
      void fetchArea(bbox, { allowClamp: true });
      void loadBackendTowers(bbox);

      if (window.innerWidth < 768) {
        setIsPanelOpen(false);
      }
    },
    [fetchArea, loadBackendTowers]
  );

  const handleSelectProvince = useCallback(
    (province: IranProvince) => {
      setSelectedTower(null);
      setConfirmMessage(null);
      setTargetView({
        lat: province.lat,
        lng: province.lng,
        zoom: province.zoom,
        nonce: Date.now(),
      });
      const bbox: BoundingBox = {
        south: province.lat - 0.14,
        north: province.lat + 0.14,
        west: province.lng - 0.18,
        east: province.lng + 0.18,
      };
      void fetchArea(bbox, { allowClamp: true });
      void loadBackendTowers(bbox);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsPanelOpen(false);
      }
    },
    [fetchArea, loadBackendTowers]
  );

  const handleSelectLocation = useCallback(
    (result: GeocodingResult) => {
      setSelectedTower(null);
      setConfirmMessage(null);
      const zoom = result.recommendedZoom ?? 14;
      setTargetView({ lat: result.lat, lng: result.lng, zoom, nonce: Date.now() });
      const padLat = zoom <= 10 ? 0.14 : zoom <= 13 ? 0.08 : 0.04;
      const padLng = zoom <= 10 ? 0.18 : zoom <= 13 ? 0.1 : 0.05;
      const bbox: BoundingBox = {
        south: result.lat - padLat,
        north: result.lat + padLat,
        west: result.lng - padLng,
        east: result.lng + padLng,
      };
      void fetchArea(bbox, { allowClamp: true });
      void loadBackendTowers(bbox);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsPanelOpen(false);
      }
    },
    [fetchArea, loadBackendTowers]
  );

  const handleSelectTower = useCallback((tower: TowerRecord | null) => {
    setSelectedTower(tower);
    setConfirmMessage(null);
    if (tower && typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsPanelOpen(false);
    }
  }, []);

  const handleChangeBaseMap = useCallback((style: BaseMapStyle) => {
    setBaseMapStyle(style);
    setUserPickedMapStyle(style === 'osm' || style === 'satellite');
  }, []);

  const handleLocateMe = useCallback(
    (alsoSetPickCoords = false) => {
      if (!navigator.geolocation) {
        setGeoNotice('مرورگر شما از موقعیت‌یاب (GPS) پشتیبانی نمی‌کند.');
        return;
      }

      setLocating(true);
      setGeoNotice(null);
      setShowLocationPrompt(false);
      try {
        localStorage.setItem('dakal-man:loc-prompt-seen', '1');
      } catch {
        // ignore
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          setUserLocation({ lat: latitude, lng: longitude, accuracy });
          if (alsoSetPickCoords) {
            setPickedCoords({ lat: latitude, lng: longitude });
          } else {
            setTargetView({ lat: latitude, lng: longitude, zoom: 16, nonce: Date.now() });
            const bbox: BoundingBox = {
              south: latitude - 0.05,
              north: latitude + 0.05,
              west: longitude - 0.07,
              east: longitude + 0.07,
            };
            void fetchArea(bbox, { allowClamp: true });
            void loadBackendTowers(bbox);
            void reverseGeocodeIran(latitude, longitude).then((addr) => {
              if (addr) setUserAddress(addr);
            });
          }
          setLocating(false);
        },
        () => {
          setLocating(false);
          setGeoNotice('دسترسی به موقعیت مکانی رد شد یا در دسترس نیست.');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    },
    [fetchArea, loadBackendTowers]
  );

  const handleClearCache = useCallback(() => {
    setSelectedTower(null);
    clearAll();
  }, [clearAll]);

  const handleSubmittedTower = useCallback((res: SubmitTowerResponse) => {
    setBackendTowers((prev) => {
      const rest = prev.filter((t) => t.id !== res.tower.id);
      return [res.tower, ...rest];
    });
    setSelectedTower(res.tower);
    setPickedCoords(null);
    setIsPickingLocation(false);
    setTargetView({ lat: res.tower.lat, lng: res.tower.lng, zoom: 16, nonce: Date.now() });
  }, []);

  const handleConfirmTower = useCallback(async (towerId: string) => {
    setConfirming(true);
    setConfirmMessage(null);
    try {
      const res = await confirmCommunityTower(towerId);
      setBackendTowers((prev) => {
        const rest = prev.filter((t) => t.id !== res.tower.id);
        return [res.tower, ...rest];
      });
      setSelectedTower(res.tower);
      setConfirmMessage(
        res.alreadyConfirmed
          ? 'قبلاً این دکل را تایید کرده بودید.'
          : res.promoted
          ? 'تبریک! دکل به ۱۰ تایید رسید و نهایی شد.'
          : `تایید شما ثبت شد (${(res.tower.confirmationsCount ?? 1).toLocaleString('fa-IR')} از ${res.threshold.toLocaleString('fa-IR')}).`
      );
    } catch (err) {
      setConfirmMessage(err instanceof Error ? err.message : 'ثبت تایید ناموفق بود.');
    } finally {
      setConfirming(false);
    }
  }, []);

  const pendingCount = useMemo(
    () =>
      mergedTowers.filter((t) => t.source === 'community' && t.verificationStatus === 'pending')
        .length,
    [mergedTowers]
  );

  const operatorCounts = useMemo(() => {
    const counts = Object.fromEntries(OPERATOR_ORDER.map((k) => [k, 0])) as Record<
      OperatorId,
      number
    >;
    for (const tower of mergedTowers) {
      counts[tower.operatorId] = (counts[tower.operatorId] ?? 0) + 1;
    }
    return counts;
  }, [mergedTowers]);

  const techCounts = useMemo(() => {
    const counts = Object.fromEntries(TECH_ORDER.map((k) => [k, 0])) as Record<TechType, number>;
    for (const tower of mergedTowers) {
      for (const tech of tower.technologies) {
        counts[tech] = (counts[tech] ?? 0) + 1;
      }
    }
    return counts;
  }, [mergedTowers]);

  const filteredTowers = useMemo(() => {
    const center = mapCenterRef.current;
    return mergedTowers
      .filter((tower) => {
        if (
          !filters.showPending &&
          tower.source === 'community' &&
          tower.verificationStatus === 'pending'
        ) {
          return false;
        }
        if (filters.onlyMobileTagged && tower.category !== 'mobile_mast') return false;
        if (filters.operators.length > 0 && !filters.operators.includes(tower.operatorId)) {
          return false;
        }
        if (
          filters.technologies.length > 0 &&
          !tower.technologies.some((t) => filters.technologies.includes(t))
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          distanceSq(a.lat, a.lng, center.lat, center.lng) -
          distanceSq(b.lat, b.lng, center.lat, center.lng)
      );
  }, [mergedTowers, filters]);

  const activeFilterCount =
    filters.operators.length +
    filters.technologies.length +
    (filters.onlyMobileTagged ? 1 : 0) +
    (!filters.showPending ? 1 : 0);

  const mobileSheetOpen = isPanelOpen || Boolean(selectedTower);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-100 dark:bg-slate-950">
      <TowerMap
        towers={filteredTowers}
        selectedTower={selectedTower}
        onSelectTower={handleSelectTower}
        baseMapStyle={baseMapStyle}
        targetView={targetView}
        userLocation={userLocation}
        showCoverageRings={filters.showCoverageRings}
        isPickingLocation={isPickingLocation}
        pickedCoords={pickedCoords}
        onPickLocation={(coords) => {
          setPickedCoords(coords);
          setIsPickingLocation(false);
          setIsSubmitOpen(true);
        }}
        onViewportChange={handleViewportChange}
        onMapReady={handleMapReady}
      />

      {/* Picking mode banner */}
      {isPickingLocation && (
        <div className="pointer-events-auto fixed inset-x-3 top-20 z-40 mx-auto max-w-sm">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-panel">
            <span className="flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-teal-400" />
              روی نقشه به محل دقیق دکل بزنید
            </span>
            <button
              type="button"
              onClick={() => {
                setIsPickingLocation(false);
                setIsSubmitOpen(true);
              }}
              className="rounded-lg bg-white/15 px-2 py-1 text-[11px] hover:bg-white/25"
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* Top Overlay */}
      <div className="safe-top pointer-events-none fixed inset-x-3 top-0 z-30 flex flex-col gap-2 sm:inset-x-4 md:flex-row md:items-start md:justify-between">
        <SearchBar
          theme={theme}
          onToggleTheme={toggleTheme}
          onSelectLocation={handleSelectLocation}
          onSelectProvince={handleSelectProvince}
          onLocateMe={() => handleLocateMe(false)}
          locating={locating}
          isPanelOpen={isPanelOpen}
          onTogglePanel={() => {
            setIsPanelOpen((prev) => {
              const next = !prev;
              if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
                setSelectedTower(null);
              }
              return next;
            });
          }}
          activeFilterCount={activeFilterCount}
        />

        <div className="hidden items-center gap-2 md:flex">
          <div className="glass-panel pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2 text-xs shadow-pill">
            <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
              {status.loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              ) : (
                <RadioTower className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              )}
              <span className="tabular-nums">
                {filteredTowers.length.toLocaleString('fa-IR')} دکل
              </span>
            </span>

            <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <div className="flex items-center gap-2">
              {(['mci', 'irancell', 'rightel', 'shatel'] as OperatorId[]).map((opId) => {
                const op = OPERATORS[opId];
                const active = filters.operators.includes(opId);
                return (
                  <button
                    key={opId}
                    type="button"
                    onClick={() => handleToggleOperator(opId)}
                    title={`فیلتر ${op.nameFa}`}
                    className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: op.color }}
                    />
                    {op.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Active GPS address pill */}
      {userAddress && !isPickingLocation && (
        <div className="pointer-events-auto fixed inset-x-3 top-[4.65rem] z-20 mx-auto max-w-md md:inset-x-auto md:start-[23rem] md:top-[4.75rem]">
          <div className="glass-panel flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] shadow-pill">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="truncate font-medium text-slate-800 dark:text-slate-100">
              موقعیت شما: {userAddress}
            </span>
            <button
              type="button"
              onClick={() => setUserAddress(null)}
              aria-label="بستن آدرس"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Non-intrusive first-visit GPS prompt */}
      {showLocationPrompt && !userLocation && !isPickingLocation && (
        <div className="pointer-events-auto fixed inset-x-3 top-[4.9rem] z-30 mx-auto max-w-sm md:inset-x-auto md:end-4 md:top-[4.85rem]">
          <div className="glass-panel space-y-2.5 rounded-2xl p-3.5 shadow-panel">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <LocateFixed className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    مشاهده دکل‌های اطراف شما
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    اجازه دهید نقشه دقیقاً روی موقعیت فعلی‌تان زوم شود.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowLocationPrompt(false);
                  try {
                    localStorage.setItem('dakal-man:loc-prompt-seen', '1');
                  } catch {
                    // ignore
                  }
                }}
                aria-label="بستن"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleLocateMe(false)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-[11px] font-bold text-white hover:bg-blue-700"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                دریافت موقعیت من
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLocationPrompt(false);
                  try {
                    localStorage.setItem('dakal-man:loc-prompt-seen', '1');
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                بعداً
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transient alerts */}
      {(geoNotice || (status.error && !isPanelOpen)) && (
        <div className="pointer-events-auto fixed inset-x-3 top-20 z-40 mx-auto max-w-sm">
          <div className="glass-panel flex items-center justify-between gap-2 rounded-xl border-amber-400/70 bg-amber-50/95 px-3 py-2 text-xs text-amber-900 shadow-panel dark:border-amber-600/60 dark:bg-amber-950/90 dark:text-amber-100">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {geoNotice || status.error}
            </span>
            <button
              type="button"
              onClick={() => {
                setGeoNotice(null);
                dismissError();
              }}
              aria-label="بستن پیام"
              className="rounded p-0.5 hover:bg-black/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Side / Bottom Filter Panel */}
      <FilterPanel
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        towers={mergedTowers}
        filteredTowers={filteredTowers}
        operatorCounts={operatorCounts}
        techCounts={techCounts}
        filters={filters}
        onToggleOperator={handleToggleOperator}
        onToggleTech={handleToggleTech}
        onToggleOnlyMobile={handleToggleOnlyMobile}
        onToggleShowPending={handleToggleShowPending}
        onToggleCoverageRings={handleToggleCoverageRings}
        onResetFilters={handleResetFilters}
        status={status}
        currentZoom={currentZoom}
        onFetchCurrentArea={handleFetchCurrentArea}
        onClearCache={handleClearCache}
        onSelectCity={handleSelectCity}
        onSelectTower={handleSelectTower}
        selectedTowerId={selectedTower?.id ?? null}
        onOpenSubmitModal={() => {
          setIsSubmitOpen(true);
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setIsPanelOpen(false);
          }
        }}
        onOpenCoverageModal={() => setIsCoverageOpen(true)}
        lastSyncTimeText={lastSyncTimeText}
        pendingCount={pendingCount}
      />

      {/* Selected Tower Detail Card */}
      {selectedTower && (
        <TowerDetailCard
          tower={selectedTower}
          onClose={() => setSelectedTower(null)}
          onConfirmTower={handleConfirmTower}
          confirming={confirming}
          confirmMessage={confirmMessage}
          distanceText={
            userLocation
              ? formatDistanceFa(
                  distanceMeters(
                    userLocation.lat,
                    userLocation.lng,
                    selectedTower.lat,
                    selectedTower.lng
                  )
                )
              : null
          }
        />
      )}

      {/* PWA Install Prompt Banner */}
      {!mobileSheetOpen && <PwaInstallBanner />}

      {/* Floating Map Controls */}
      <MapControls
        baseMapStyle={baseMapStyle}
        onChangeBaseMap={handleChangeBaseMap}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onLocateMe={() => handleLocateMe(false)}
        locating={locating}
        onRefresh={() => handleFetchCurrentArea(true)}
        loading={status.loading}
        liftForMobileSheet={mobileSheetOpen}
        shiftForDetailCard={Boolean(selectedTower)}
      />

      {/* Modals */}
      <SubmitTowerModal
        isOpen={isSubmitOpen}
        onClose={() => setIsSubmitOpen(false)}
        pickedCoords={pickedCoords}
        onRequestPickOnMap={() => {
          setIsSubmitOpen(false);
          setIsPickingLocation(true);
          setSelectedTower(null);
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setIsPanelOpen(false);
          }
        }}
        onUseMyLocation={() => handleLocateMe(true)}
        onSubmitted={handleSubmittedTower}
        verificationThreshold={verificationThreshold}
      />

      <CoverageModal
        isOpen={isCoverageOpen}
        onClose={() => setIsCoverageOpen(false)}
        showCoverageRings={filters.showCoverageRings}
        onToggleCoverageRings={handleToggleCoverageRings}
      />
    </div>
  );
}

export default App;
