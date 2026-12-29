import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Navigation,
  RadioTower,
  Ruler,
  Tag,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { TowerRecord } from '../../types/tower';
import { OPERATORS, TECH_META } from '../../constants/operators';
import { formatCoord } from '../../services/overpass';

interface TowerDetailCardProps {
  tower: TowerRecord;
  onClose: () => void;
  onConfirmTower?: (towerId: string) => Promise<void>;
  confirming?: boolean;
  confirmMessage?: string | null;
  distanceText?: string | null;
}

export function TowerDetailCard({
  tower,
  onClose,
  onConfirmTower,
  confirming = false,
  confirmMessage = null,
  distanceText = null,
}: TowerDetailCardProps) {
  const [copied, setCopied] = useState(false);
  const [showRawTags, setShowRawTags] = useState(false);

  const op = OPERATORS[tower.operatorId];
  const coordText = `${formatCoord(tower.lat)}, ${formatCoord(tower.lng)}`;
  const tagEntries = Object.entries(tower.tags);

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors on unsupported contexts
    }
  };

  const isCommunity = tower.source === 'community';
  const isPending = isCommunity && tower.verificationStatus === 'pending';
  const threshold = tower.verificationThreshold ?? 10;
  const confirmations = tower.confirmationsCount ?? 1;
  const progressPct = Math.min(100, Math.round((confirmations / threshold) * 100));

  const neshanUrl = `https://neshan.org/maps/@${tower.lat},${tower.lng},17z`;
  const baladUrl = `https://balad.ir/location?latitude=${tower.lat}&longitude=${tower.lng}&zoom=17`;
  const googleMapsUrl = `https://www.google.com/maps?q=${tower.lat},${tower.lng}`;

  return (
    <section
      aria-label={`جزئیات ${tower.name}`}
      className="
        glass-panel pointer-events-auto z-30 flex flex-col overflow-hidden rounded-2xl shadow-panel
        fixed inset-x-2 bottom-2 max-h-[60dvh]
        md:inset-x-auto md:bottom-4 md:end-4 md:w-[340px] md:max-h-[calc(100dvh-6rem)]
      "
    >
      {/* Top Operator Bar */}
      <div
        className="flex items-start justify-between gap-2 px-4 py-3"
        style={{ backgroundColor: op.color, color: op.textColor }}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <RadioTower className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0">
            <span className="inline-block text-[10px] font-bold opacity-90">
              {op.nameFa} {op.mnc ? `(${op.mnc})` : ''}
            </span>
            <h3 className="truncate text-sm font-extrabold leading-snug">
              {tower.name}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن جزئیات دکل"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/15 hover:bg-black/25"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Content */}
      <div className="thin-scroll space-y-3 overflow-y-auto p-4 text-xs">
        {/* Verification status banner for community / opencellid towers */}
        {isCommunity && (
          <div
            className={`space-y-2 rounded-xl border p-3 ${
              isPending
                ? 'border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100'
                : 'border-emerald-300 bg-emerald-50/90 text-emerald-950 dark:border-emerald-700/70 dark:bg-emerald-950/40 dark:text-emerald-100'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold">
                {isPending ? (
                  <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
                {isPending ? 'در انتظار تایید کاربران' : 'تاییدشده توسط کاربران'}
              </span>
              <span className="tabular-nums text-[11px] font-extrabold">
                {confirmations.toLocaleString('fa-IR')} / {threshold.toLocaleString('fa-IR')}
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
              <div
                className={`h-full rounded-full transition-all ${
                  isPending ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {isPending && onConfirmTower && (
              <button
                type="button"
                disabled={confirming || Boolean(tower.confirmedByMe)}
                onClick={() => void onConfirmTower(tower.id)}
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-bold transition ${
                  tower.confirmedByMe
                    ? 'cursor-default bg-emerald-600/20 text-emerald-800 dark:text-emerald-200'
                    : 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300'
                }`}
              >
                {confirming ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    در حال ثبت تایید...
                  </>
                ) : tower.confirmedByMe ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    تایید شما ثبت شده است
                  </>
                ) : (
                  <>
                    <ThumbsUp className="h-3.5 w-3.5" />
                    این دکل وجود دارد — تایید می‌کنم
                  </>
                )}
              </button>
            )}

            {confirmMessage && (
              <p className="text-[10px] font-semibold opacity-90">{confirmMessage}</p>
            )}
          </div>
        )}

        {/* Category + Technologies */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {tower.categoryLabelFa}
          </span>
          {tower.technologies.map((tech) => (
            <span
              key={tech}
              dir="ltr"
              className="rounded-lg px-2 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: TECH_META[tech].badgeBg,
                color: TECH_META[tech].badgeText,
              }}
            >
              {tech === 'unknown' ? 'نسل نامشخص' : TECH_META[tech].label}
            </span>
          ))}
        </div>

        {/* Metadata rows */}
        <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/70 dark:bg-slate-800/50">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">مختصات جغرافیایی</span>
            <button
              type="button"
              onClick={handleCopyCoords}
              className="tabular-nums flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 hover:bg-slate-200 dark:text-slate-100 dark:hover:bg-slate-700"
              dir="ltr"
              title="کپی مختصات"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
              {coordText}
            </button>
          </div>

          {distanceText && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">فاصله از موقعیت شما</span>
              <span className="tabular-nums rounded-md bg-blue-50 px-2 py-0.5 font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {distanceText}
              </span>
            </div>
          )}

          {tower.operatorRaw && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">اپراتور ثبت‌شده</span>
              <span className="max-w-[170px] truncate font-semibold text-slate-800 dark:text-slate-100">
                {tower.operatorRaw}
              </span>
            </div>
          )}

          {tower.height && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Ruler className="h-3.5 w-3.5" />
                ارتفاع
              </span>
              <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                {tower.height}
              </span>
            </div>
          )}

          {tower.structure && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">نوع سازه</span>
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {tower.structure}
              </span>
            </div>
          )}

          {tower.cellId && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Cell ID / eNB</span>
              <span dir="ltr" className="tabular-nums font-mono font-semibold text-slate-800 dark:text-slate-100">
                {tower.cellId}
              </span>
            </div>
          )}

          {tower.lac && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">LAC / TAC</span>
              <span dir="ltr" className="tabular-nums font-mono font-semibold text-slate-800 dark:text-slate-100">
                {tower.lac}
              </span>
            </div>
          )}

          {tower.rangeMeters && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">برد تخمینی</span>
              <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                {tower.rangeMeters.toLocaleString('fa-IR')} متر
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">شناسه</span>
            <span
              dir="ltr"
              className="tabular-nums font-mono text-[11px] text-slate-600 dark:text-slate-300"
            >
              {tower.id}
            </span>
          </div>
        </div>

        {tower.description && (
          <p className="rounded-xl bg-slate-100/80 px-3 py-2 text-[11px] leading-relaxed text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
            {tower.description}
          </p>
        )}

        {/* Navigation links */}
        <div>
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
            <Navigation className="h-3.5 w-3.5 text-teal-600" />
            مسیریابی و مشاهده در:
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            <a
              href={neshanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2 text-[11px] font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              نشان
            </a>
            <a
              href={baladUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2 text-[11px] font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              بلد
            </a>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2 text-[11px] font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              گوگل مپ
            </a>
          </div>
        </div>

        {/* Raw OSM Tags toggle */}
        <div className="border-t border-slate-200/80 pt-2.5 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowRawTags((prev) => !prev)}
              className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              <Tag className="h-3.5 w-3.5" />
              برچسب‌های فنی ({tagEntries.length.toLocaleString('fa-IR')})
              {showRawTags ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {tower.sourceUrl ? (
              <a
                href={tower.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
              >
                منبع OSM
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {tower.source === 'opencellid' ? 'منبع: OpenCelliD' : 'منبع: جمع‌سپاری دکل من'}
              </span>
            )}
          </div>

          {showRawTags && (
            <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/70">
              <table className="w-full text-[10px]" dir="ltr">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tagEntries.map(([k, v]) => (
                    <tr key={k}>
                      <td className="py-1 pe-2 font-mono font-semibold text-slate-500 dark:text-slate-400">
                        {k}
                      </td>
                      <td className="break-all py-1 font-mono text-slate-800 dark:text-slate-200">
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
