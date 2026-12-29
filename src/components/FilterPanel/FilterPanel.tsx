import {
  AlertCircle,
  Check,
  Database,
  Info,
  Loader2,
  MapPin,
  PlusCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FilterState,
  OperatorId,
  TechType,
  TowerRecord,
} from '../../types/tower';
import {
  OPERATORS,
  OPERATOR_ORDER,
  TECH_META,
  TECH_ORDER,
} from '../../constants/operators';
import { QUICK_CITIES, type QuickCity } from '../../constants/cities';
import type { TowerFetchStatus } from '../../hooks/useTowers';
import { MIN_FETCH_ZOOM } from '../../services/overpass';

interface FilterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  towers: TowerRecord[];
  filteredTowers: TowerRecord[];
  operatorCounts: Record<OperatorId, number>;
  techCounts: Record<TechType, number>;
  filters: FilterState;
  onToggleOperator: (op: OperatorId) => void;
  onToggleTech: (tech: TechType) => void;
  onToggleOnlyMobile: () => void;
  onToggleShowPending: () => void;
  onToggleCoverageRings: () => void;
  onResetFilters: () => void;
  status: TowerFetchStatus;
  currentZoom: number;
  onFetchCurrentArea: (force?: boolean) => void;
  onClearCache: () => void;
  onSelectCity: (city: QuickCity) => void;
  onSelectTower: (tower: TowerRecord) => void;
  selectedTowerId: string | null;
  onOpenSubmitModal: () => void;
  onOpenCoverageModal: () => void;
  lastSyncTimeText: string | null;
  pendingCount: number;
}

export function FilterPanel({
  isOpen,
  onClose,
  towers,
  filteredTowers,
  operatorCounts,
  techCounts,
  filters,
  onToggleOperator,
  onToggleTech,
  onToggleOnlyMobile,
  onToggleShowPending,
  onToggleCoverageRings,
  onResetFilters,
  status,
  currentZoom,
  onFetchCurrentArea,
  onClearCache,
  onSelectCity,
  onSelectTower,
  selectedTowerId,
  onOpenSubmitModal,
  onOpenCoverageModal,
  lastSyncTimeText,
  pendingCount,
}: FilterPanelProps) {
  if (!isOpen) return null;

  const hasActiveFilters =
    filters.operators.length > 0 ||
    filters.technologies.length > 0 ||
    filters.onlyMobileTagged;

  const needsZoomIn = currentZoom < MIN_FETCH_ZOOM;

  return (
    <aside
      aria-label="فیلترها و اطلاعات دکل‌ها"
      className="
        glass-panel pointer-events-auto z-20 flex flex-col overflow-hidden shadow-panel
        fixed inset-x-2 bottom-2 max-h-[68dvh] rounded-2xl
        md:absolute md:inset-x-auto md:bottom-4 md:start-4 md:top-[4.75rem] md:max-h-none md:w-[340px]
      "
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-700/80">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            مدیریت دکل‌ها و فیلترها
          </h2>
          <p className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
            نمایش {filteredTowers.length.toLocaleString('fa-IR')} از{' '}
            {towers.length.toLocaleString('fa-IR')} دکل بارگذاری‌شده
          </p>
        </div>
        <div className="flex items-center gap-1">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              title="حذف همه فیلترها"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ریست
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="thin-scroll flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
        {/* Primary Community & Coverage Actions */}
        <section className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenSubmitModal}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2.5 text-[11px] font-bold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            <PlusCircle className="h-4 w-4" />
            ثبت دکل جدید
          </button>
          <button
            type="button"
            onClick={onOpenCoverageModal}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2.5 text-[11px] font-bold text-sky-900 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
          >
            <Radio className="h-4 w-4" />
            نقشه پوشش
          </button>
        </section>

        {/* Fetch Current Area Action */}
        <section className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-700/70 dark:bg-slate-800/60">
          <button
            type="button"
            onClick={() => onFetchCurrentArea(false)}
            disabled={status.loading || needsZoomIn}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
              needsZoomIn
                ? 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
                : 'bg-teal-600 text-white hover:bg-teal-700 active:scale-[0.99] disabled:opacity-75'
            }`}
          >
            {status.loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                در حال دریافت از OpenStreetMap...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                دریافت دکل‌های این محدوده
              </>
            )}
          </button>

          {needsZoomIn && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
              <Info className="h-3.5 w-3.5 shrink-0" />
              برای سرعت بهتر، کمی زوم کنید (زوم فعلی: {currentZoom.toLocaleString('fa-IR')})
            </p>
          )}

          {status.areaTooLarge && !needsZoomIn && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
              <Info className="h-3.5 w-3.5 shrink-0" />
              محدوده دید خیلی بزرگه؛ کمی نزدیک‌تر شید تا همه دکل‌ها دقیق لود بشن.
            </p>
          )}

          {status.error && (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{status.error}</span>
            </div>
          )}

          {!status.loading && status.lastEndpoint && (
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1 truncate">
                <Database className="h-3 w-3 shrink-0" />
                {status.fromCache ? 'از حافظه کش' : status.lastEndpoint}
              </span>
              {towers.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCache}
                  className="flex shrink-0 items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  پاک کردن کش
                </button>
              )}
            </div>
          )}

          {lastSyncTimeText && (
            <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
              آخرین کرون روزانه: {lastSyncTimeText}
            </p>
          )}
        </section>

        {/* Quick Cities */}
        <section>
          <h3 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            پرش سریع به شهرها
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CITIES.map((city) => (
              <button
                key={city.id}
                type="button"
                onClick={() => onSelectCity(city)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:text-teal-300"
              >
                {city.nameFa}
              </button>
            ))}
          </div>
        </section>

        {/* Operators Filter */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              اپراتورها
            </h3>
            <span className="text-[10px] text-slate-400">چندانتخابی</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {OPERATOR_ORDER.map((opId) => {
              const op = OPERATORS[opId];
              const count = operatorCounts[opId] ?? 0;
              const active = filters.operators.includes(opId);

              return (
                <button
                  key={opId}
                  type="button"
                  onClick={() => onToggleOperator(opId)}
                  aria-pressed={active}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-start text-[11px] font-medium transition ${
                    active
                      ? 'border-teal-600 bg-teal-50/90 text-slate-900 ring-1 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/50 dark:text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: op.color }}
                    />
                    <span className="truncate">{op.shortName}</span>
                  </span>
                  <span className="tabular-nums ms-1 shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {count.toLocaleString('fa-IR')}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Technology Filter */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              نسل شبکه (تکنولوژی)
            </h3>
            <span className="text-[10px] text-slate-400">چندانتخابی</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TECH_ORDER.map((tech) => {
              const meta = TECH_META[tech];
              const count = techCounts[tech] ?? 0;
              const active = filters.technologies.includes(tech);

              return (
                <button
                  key={tech}
                  type="button"
                  onClick={() => onToggleTech(tech)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
                  }`}
                >
                  {active && <Check className="h-3 w-3 text-sky-600 dark:text-sky-400" />}
                  <span dir="ltr">{meta.label}</span>
                  <span className="tabular-nums text-[10px] opacity-65">
                    ({count.toLocaleString('fa-IR')})
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Only Mobile / Pending / Coverage Toggles */}
        <section className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/80">
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                فقط دکل‌ها و سایت‌های موبایل
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                مخفی کردن دکل‌های مخابراتی بدون برچسب موبایل
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.onlyMobileTagged}
              onClick={onToggleOnlyMobile}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                filters.onlyMobileTagged
                  ? 'bg-teal-600'
                  : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                  filters.onlyMobileTagged ? '-translate-x-5' : '-translate-x-1'
                }`}
              />
            </button>
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/80">
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                نمایش دکل‌های در انتظار تایید
                {pendingCount > 0 && (
                  <span className="tabular-nums ms-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {pendingCount.toLocaleString('fa-IR')}
                  </span>
                )}
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                گزارش‌های کاربران با کمتر از ۱۰ تایید
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.showPending}
              onClick={onToggleShowPending}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                filters.showPending
                  ? 'bg-amber-500'
                  : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                  filters.showPending ? '-translate-x-5' : '-translate-x-1'
                }`}
              />
            </button>
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/80">
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                لایه شعاع پوشش تخمینی
              </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                دایره نمایشی یا برد واقعی OpenCelliD
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.showCoverageRings}
              onClick={onToggleCoverageRings}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                filters.showCoverageRings
                  ? 'bg-sky-600'
                  : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                  filters.showCoverageRings ? '-translate-x-5' : '-translate-x-1'
                }`}
              />
            </button>
          </label>
        </section>

        {/* Preview list */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              فهرست دکل‌های فیلترشده
            </h3>
            {filteredTowers.length > 35 && (
              <span className="text-[10px] text-slate-400">۳۵ مورد اول</span>
            )}
          </div>

          {filteredTowers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-3 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {towers.length === 0
                ? 'هنوز دکلی دریافت نشده؛ روی «دریافت دکل‌های این محدوده» بزنید.'
                : 'با فیلترهای فعلی دکلی پیدا نشد.'}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {filteredTowers.slice(0, 35).map((tower) => {
                const op = OPERATORS[tower.operatorId];
                const isSelected = tower.id === selectedTowerId;

                return (
                  <li key={tower.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTower(tower)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-start transition ${
                        isSelected
                          ? 'border-teal-600 bg-teal-50/90 dark:border-teal-500 dark:bg-teal-950/50'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-800/60 dark:hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                        style={{ backgroundColor: op.color, color: op.textColor }}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {tower.name}
                        </p>
                        <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {op.nameFa} • {tower.categoryLabelFa}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {tower.technologies.slice(0, 2).map((t) => (
                          <span
                            key={t}
                            dir="ltr"
                            className="rounded px-1 py-0.5 text-[9px] font-bold"
                            style={{
                              backgroundColor: TECH_META[t].badgeBg,
                              color: TECH_META[t].badgeText,
                            }}
                          >
                            {t === 'unknown' ? '؟' : t}
                          </span>
                        ))}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Honest OSM data note */}
        <p className="rounded-xl bg-slate-100/90 p-2.5 text-[10px] leading-relaxed text-slate-600 dark:bg-slate-800/80 dark:text-slate-400">
          دیتای دکل‌ها مستقیماً از پروژه آزاد <strong>OpenStreetMap</strong> دریافت
          می‌شود. بعضی دکل‌ها ممکن است نام اپراتور یا نسل شبکه (4G/5G) را در نقشه
          ثبت نکرده باشند.
        </p>
      </div>
    </aside>
  );
}
