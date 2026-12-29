import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Loader2,
  LocateFixed,
  MapPin,
  Moon,
  RadioTower,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type { GeocodingResult } from '../../types/tower';
import { searchIranLocation } from '../../services/geocoding';
import { IRAN_PROVINCES, type IranProvince } from '../../constants/provinces';
import type { ThemeMode } from '../../hooks/useTheme';

interface SearchBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectLocation: (result: GeocodingResult) => void;
  onSelectProvince: (province: IranProvince) => void;
  onLocateMe: () => void;
  locating: boolean;
  isPanelOpen: boolean;
  onTogglePanel: () => void;
  activeFilterCount: number;
}

export function SearchBar({
  theme,
  onToggleTheme,
  onSelectLocation,
  onSelectProvince,
  onLocateMe,
  locating,
  isPanelOpen,
  onTogglePanel,
  activeFilterCount,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [provincesOpen, setProvincesOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setError(null);
      return;
    }

    setProvincesOpen(false);

    const timer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setSearching(true);
      setError(null);

      try {
        const items = await searchIranLocation(trimmed, controller.signal);
        setResults(items);
        setOpen(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError('خطا در جستجوی مکان');
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 340);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setProvincesOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleChoose = (item: GeocodingResult) => {
    setQuery(item.shortName);
    setOpen(false);
    setProvincesOpen(false);
    onSelectLocation(item);
  };

  const handlePickProvince = (province: IranProvince) => {
    setQuery(`استان ${province.nameFa}`);
    setProvincesOpen(false);
    setOpen(false);
    onSelectProvince(province);
  };

  return (
    <header
      ref={containerRef}
      className="pointer-events-auto relative z-30 w-full max-w-2xl"
    >
      <div className="glass-panel flex items-center gap-1.5 rounded-2xl px-2 py-2 shadow-pill sm:gap-2 sm:px-2.5">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2 ps-0.5 sm:ps-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-slate-900 text-white shadow-sm">
            <RadioTower className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="hidden leading-tight sm:block">
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
              دکل من
            </h1>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              نقشه دکل‌های ایران
            </p>
          </div>
        </div>

        <div className="hidden h-7 w-px bg-slate-200 dark:bg-slate-700 sm:block" />

        {/* Search input */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search
            className="pointer-events-none absolute start-2.5 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            placeholder="جستجوی استان، شهر، محله یا خیابان..."
            aria-label="جستجوی استان، شهرستان، محله یا خیابان در ایران"
            className="w-full rounded-xl bg-slate-100/90 py-2 pe-8 ps-9 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 sm:text-sm dark:bg-slate-800/90 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
          />
          {searching ? (
            <Loader2 className="absolute end-2.5 h-4 w-4 animate-spin text-teal-600" />
          ) : (
            query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setOpen(false);
                }}
                aria-label="پاک کردن جستجو"
                className="absolute end-2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>

        {/* Province selector toggle */}
        <button
          type="button"
          onClick={() => {
            setProvincesOpen((prev) => !prev);
            setOpen(false);
          }}
          aria-expanded={provincesOpen}
          title="انتخاب سریع استان"
          className={`hidden h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition md:flex ${
            provincesOpen
              ? 'bg-slate-900 text-white dark:bg-teal-600'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          استان
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${provincesOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Direct GPS Locate button */}
        <button
          type="button"
          onClick={onLocateMe}
          disabled={locating}
          title="نمایش موقعیت فعلی من"
          aria-label="نمایش موقعیت فعلی من"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition hover:bg-blue-100 disabled:opacity-60 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/60"
        >
          {locating ? (
            <Loader2 className="h-[18px] w-[18px] animate-spin" />
          ) : (
            <LocateFixed className="h-[18px] w-[18px]" />
          )}
        </button>

        {/* Theme button */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تیره'}
          title={theme === 'dark' ? 'حالت روشن' : 'حالت تیره'}
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:flex dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        {/* Filter panel toggle */}
        <button
          type="button"
          onClick={onTogglePanel}
          aria-label={isPanelOpen ? 'بستن پنل فیلترها' : 'باز کردن پنل فیلترها'}
          aria-expanded={isPanelOpen}
          className={`relative flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition ${
            isPanelOpen
              ? 'bg-teal-600 text-white hover:bg-teal-700'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">فیلترها</span>
          {activeFilterCount > 0 && (
            <span className="tabular-nums flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-950">
              {activeFilterCount.toLocaleString('fa-IR')}
            </span>
          )}
        </button>
      </div>

      {/* Rich Search Dropdown (Province / County / City / Neighborhood / Street) */}
      {open && (results.length > 0 || error) && (
        <div
          role="listbox"
          aria-label="نتایج جستجوی مکان"
          className="glass-panel mt-2 max-h-[60dvh] overflow-y-auto rounded-2xl shadow-panel"
        >
          {error ? (
            <div className="px-4 py-3 text-xs text-rose-600 dark:text-rose-400">{error}</div>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
              {results.map((item, idx) => (
                <li key={`${item.lat}-${item.lng}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => handleChoose(item)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-start transition hover:bg-teal-50/70 dark:hover:bg-slate-800/80"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.shortName}
                        </p>
                        {item.categoryLabel && (
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                            {item.categoryLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.subtitle || item.displayName}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* All 31 Iran Provinces Quick Grid */}
      {provincesOpen && (
        <div className="glass-panel mt-2 max-h-[55dvh] overflow-y-auto rounded-2xl p-3 shadow-panel">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              انتخاب سریع استان (۳۱ استان ایران)
            </span>
            <button
              type="button"
              onClick={() => setProvincesOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {IRAN_PROVINCES.map((prov) => (
              <button
                key={prov.id}
                type="button"
                onClick={() => handlePickProvince(prov)}
                className="flex flex-col rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 text-start transition hover:border-teal-500 hover:bg-teal-50/70 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-teal-500 dark:hover:bg-teal-950/50"
              >
                <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {prov.nameFa}
                </span>
                <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                  مرکز: {prov.capital}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
