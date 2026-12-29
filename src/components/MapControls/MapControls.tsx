import { useState } from 'react';
import {
  Layers,
  Loader2,
  LocateFixed,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { BaseMapStyle } from '../../types/tower';

interface MapControlsProps {
  baseMapStyle: BaseMapStyle;
  onChangeBaseMap: (style: BaseMapStyle) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onLocateMe: () => void;
  locating: boolean;
  onRefresh: () => void;
  loading: boolean;
  liftForMobileSheet?: boolean;
  shiftForDetailCard?: boolean;
}

const STYLES: { id: BaseMapStyle; label: string }[] = [
  { id: 'light', label: 'روشن (مینیمال)' },
  { id: 'osm', label: 'خیابان (OSM)' },
  { id: 'dark', label: 'تیره (شب)' },
  { id: 'satellite', label: 'ماهواره‌ای' },
];

export function MapControls({
  baseMapStyle,
  onChangeBaseMap,
  onZoomIn,
  onZoomOut,
  onLocateMe,
  locating,
  onRefresh,
  loading,
  liftForMobileSheet = false,
  shiftForDetailCard = false,
}: MapControlsProps) {
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <div
      className={`pointer-events-auto fixed end-3 z-20 flex flex-col items-end gap-2 transition-all duration-200 md:bottom-7 ${
        shiftForDetailCard ? 'md:end-[22.75rem]' : 'md:end-4'
      } ${liftForMobileSheet ? 'hidden md:flex' : 'bottom-6'}`}
    >
      {/* Layer switcher popover */}
      <div className="relative">
        {layersOpen && (
          <div className="glass-panel absolute bottom-0 end-12 w-36 overflow-hidden rounded-xl p-1 shadow-panel">
            {STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  onChangeBaseMap(st.id);
                  setLayersOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                  baseMapStyle === st.id
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setLayersOpen((prev) => !prev)}
          aria-label="تغییر لایه نقشه"
          title="تغییر لایه نقشه"
          className={`glass-panel flex h-10 w-10 items-center justify-center rounded-xl shadow-pill transition ${
            layersOpen
              ? 'text-teal-600 ring-2 ring-teal-500/40 dark:text-teal-400'
              : 'text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white'
          }`}
        >
          <Layers className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Refresh current area */}
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        aria-label="به‌روزرسانی دکل‌های این محدوده"
        title="به‌روزرسانی دکل‌های این محدوده"
        className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 shadow-pill transition hover:text-teal-700 disabled:opacity-70 dark:text-slate-200 dark:hover:text-teal-300"
      >
        <RefreshCw className={`h-[18px] w-[18px] ${loading ? 'animate-spin text-teal-600' : ''}`} />
      </button>

      {/* Locate me */}
      <button
        type="button"
        onClick={onLocateMe}
        disabled={locating}
        aria-label="موقعیت فعلی من"
        title="موقعیت فعلی من"
        className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-blue-600 shadow-pill transition hover:bg-blue-50 disabled:opacity-70 dark:text-blue-400 dark:hover:bg-slate-800"
      >
        {locating ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin" />
        ) : (
          <LocateFixed className="h-[18px] w-[18px]" />
        )}
      </button>

      {/* Zoom controls */}
      <div className="glass-panel flex flex-col overflow-hidden rounded-xl shadow-pill">
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="بزرگ‌نمایی"
          title="بزرگ‌نمایی"
          className="flex h-10 w-10 items-center justify-center border-b border-slate-200/80 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Plus className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="کوچک‌نمایی"
          title="کوچک‌نمایی"
          className="flex h-10 w-10 items-center justify-center text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Minus className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}
