import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Crosshair,
  Info,
  Loader2,
  LocateFixed,
  PlusCircle,
  X,
} from 'lucide-react';
import type { OperatorId, TechType, TowerCategory } from '../../types/tower';
import { OPERATORS, TECH_META } from '../../constants/operators';
import {
  submitCommunityTower,
  type SubmitTowerResponse,
} from '../../services/communityApi';
import { formatCoord } from '../../services/overpass';

interface SubmitTowerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pickedCoords: { lat: number; lng: number } | null;
  onRequestPickOnMap: () => void;
  onUseMyLocation: () => void;
  onSubmitted: (result: SubmitTowerResponse) => void;
  verificationThreshold: number;
}

const SELECTABLE_OPERATORS: OperatorId[] = [
  'mci',
  'irancell',
  'rightel',
  'shatel',
  'tci',
  'other',
];

const SELECTABLE_TECHS: TechType[] = ['5G', '4G', '3G', '2G'];

export function SubmitTowerModal({
  isOpen,
  onClose,
  pickedCoords,
  onRequestPickOnMap,
  onUseMyLocation,
  onSubmitted,
  verificationThreshold,
}: SubmitTowerModalProps) {
  const [operatorId, setOperatorId] = useState<OperatorId>('mci');
  const [technologies, setTechnologies] = useState<TechType[]>(['4G']);
  const [category, setCategory] = useState<TowerCategory>('mobile_mast');
  const [name, setName] = useState('');
  const [cellId, setCellId] = useState('');
  const [lac, setLac] = useState('');
  const [height, setHeight] = useState('');
  const [rangeMeters, setRangeMeters] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitTowerResponse | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setResult(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleTech = (tech: TechType) => {
    setTechnologies((prev) =>
      prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickedCoords) {
      setError('ابتدا موقعیت دکل را روی نقشه یا با GPS مشخص کنید.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await submitCommunityTower({
        lat: pickedCoords.lat,
        lng: pickedCoords.lng,
        operatorId,
        technologies: technologies.length > 0 ? technologies : ['unknown'],
        category,
        name: name.trim() || undefined,
        cellId: cellId.trim() || undefined,
        lac: lac.trim() || undefined,
        height: height.trim() || undefined,
        rangeMeters: rangeMeters.trim() ? Number(rangeMeters) : undefined,
        description: description.trim() || undefined,
      });

      setResult(response);
      onSubmitted(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت دکل ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ثبت دکل جدید"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
              <PlusCircle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                ثبت دکل جدید (جمع‌سپاری)
              </h2>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                تایید خودکار با {verificationThreshold.toLocaleString('fa-IR')} گزارش هم‌نظر
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {result ? (
          <div className="space-y-4 p-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {result.alreadyConfirmed
                  ? 'قبلاً این دکل را تایید کرده‌اید'
                  : result.promoted
                  ? 'تبریک! این دکل به حد نصاب رسید و تایید شد'
                  : result.matched
                  ? 'گزارش شما به دکل نزدیک اضافه شد'
                  : 'دکل جدید با موفقیت ثبت شد'}
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                وضعیت فعلی:{' '}
                <strong className="tabular-nums">
                  {(result.tower.confirmationsCount ?? 1).toLocaleString('fa-IR')} از{' '}
                  {result.threshold.toLocaleString('fa-IR')} تایید
                </strong>
                {result.matched && result.distanceMeters !== undefined && (
                  <span className="mt-1 block text-[11px] text-slate-500">
                    تطبیق‌داده‌شده با دکل موجود در فاصله {result.distanceMeters.toLocaleString('fa-IR')} متری
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white hover:bg-teal-700"
            >
              بازگشت به نقشه
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="thin-scroll space-y-3.5 overflow-y-auto p-4 text-xs">
            {/* Consensus info banner */}
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                اگر همین دکل (همان اپراتور در شعاع ۷۵ متری) قبلاً ثبت شده باشد، رای شما
                روی آن شمرده می‌شود. پس از{' '}
                <strong>{verificationThreshold.toLocaleString('fa-IR')} تایید یکتا</strong>،
                دکل به‌صورت رسمی تایید و روی نقشه نمایش داده می‌شود.
              </span>
            </div>

            {/* Coordinates picker */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  موقعیت دکل *
                </span>
                {pickedCoords ? (
                  <span dir="ltr" className="tabular-nums font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                    {formatCoord(pickedCoords.lat)}, {formatCoord(pickedCoords.lng)}
                  </span>
                ) : (
                  <span className="text-[11px] text-rose-600">انتخاب نشده</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRequestPickOnMap}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-teal-500 bg-white py-2 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/50"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  انتخاب از روی نقشه
                </button>
                <button
                  type="button"
                  onClick={onUseMyLocation}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <LocateFixed className="h-3.5 w-3.5 text-blue-600" />
                  موقعیت فعلی من
                </button>
              </div>
            </div>

            {/* Operator */}
            <div>
              <label className="mb-1.5 block font-bold text-slate-700 dark:text-slate-200">
                اپراتور *
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {SELECTABLE_OPERATORS.map((opId) => {
                  const op = OPERATORS[opId];
                  const active = operatorId === opId;
                  return (
                    <button
                      key={opId}
                      type="button"
                      onClick={() => setOperatorId(opId)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition ${
                        active
                          ? 'border-teal-600 bg-teal-50 text-slate-900 ring-1 ring-teal-500/30 dark:bg-teal-950/60 dark:text-white'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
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

            {/* Technologies */}
            <div>
              <label className="mb-1.5 block font-bold text-slate-700 dark:text-slate-200">
                نسل شبکه (چندانتخابی)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SELECTABLE_TECHS.map((tech) => {
                  const active = technologies.includes(tech);
                  return (
                    <button
                      key={tech}
                      type="button"
                      onClick={() => toggleTech(tech)}
                      dir="ltr"
                      className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition ${
                        active
                          ? 'border-transparent text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: TECH_META[tech].badgeBg,
                              color: TECH_META[tech].badgeText,
                            }
                          : undefined
                      }
                    >
                      {TECH_META[tech].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional details */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  نوع سازه
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TowerCategory)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="mobile_mast">دکل/سایت موبایل</option>
                  <option value="antenna">آنتن روی پشت‌بام / BTS</option>
                  <option value="mast">دکل مخابراتی</option>
                  <option value="tower">برج مخابراتی</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  نام/محله (اختیاری)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثلاً: میدان ونک"
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  Cell ID / eNB (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={cellId}
                  onChange={(e) => setCellId(e.target.value)}
                  placeholder="e.g. 124567"
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  LAC / TAC (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={lac}
                  onChange={(e) => setLac(e.target.value)}
                  placeholder="e.g. 3412"
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  ارتفاع تقریبی
                </label>
                <input
                  type="text"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  placeholder="مثلاً: ۲۵ متر"
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                  شعاع پوشش تخمینی (متر)
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={50}
                  max={25000}
                  value={rangeMeters}
                  onChange={(e) => setRangeMeters(e.target.value)}
                  placeholder="مثلاً: 500"
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-600 dark:text-slate-300">
                توضیحات تکمیلی (اختیاری)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثلاً: دکل روی پشت‌بام ساختمان اداری، سیگنال 5G قوی"
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  در حال ارسال...
                </>
              ) : (
                'ثبت / تایید دکل'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
