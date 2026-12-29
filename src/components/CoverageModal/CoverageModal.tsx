import { ExternalLink, Radio, ShieldAlert, X } from 'lucide-react';
import { OPERATORS } from '../../constants/operators';

interface CoverageModalProps {
  isOpen: boolean;
  onClose: () => void;
  showCoverageRings: boolean;
  onToggleCoverageRings: () => void;
}

const OFFICIAL_COVERAGE_LINKS = [
  {
    id: 'mci' as const,
    title: 'نقشه پوشش رسمی همراه اول',
    subtitle: 'مشاهده پهنه پوشش 2G، 3G، 4G و 5G همراه اول',
    url: 'https://mci.ir/internet-coverage-map',
  },
  {
    id: 'irancell' as const,
    title: 'نقشه پوشش رسمی ایرانسل',
    subtitle: 'مناطق تحت پوشش موبایل و TD-LTE ایرانسل',
    url: 'https://irancell.ir/p/2014/coverage-maps',
  },
  {
    id: 'rightel' as const,
    title: 'نقشه پوشش رسمی رایتل',
    subtitle: 'پوشش‌دهی نسل‌های شبکه رایتل در سراسر کشور',
    url: 'https://www.rightel.ir/omap',
  },
];

const EXTERNAL_CROWDSOURCE_LINKS = [
  {
    title: 'nPerf (تست واقعی سرعت و پوشش ایران)',
    url: 'https://www.nperf.com/en/map/ir/-/-/',
  },
  {
    title: 'CellMapper (دکل‌های گزارش‌شده توسط کاربران)',
    url: 'https://www.cellmapper.net/map?MCC=432',
  },
];

export function CoverageModal({
  isOpen,
  onClose,
  showCoverageRings,
  onToggleCoverageRings,
}: CoverageModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="نقشه پوشش اپراتورها"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                نقشه پوشش اپراتورها
              </h2>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                مقایسه پهنه پوشش رسمی و لایه شعاع تخمینی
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

        <div className="thin-scroll space-y-4 overflow-y-auto p-4 text-xs">
          {/* In-map estimated range rings toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-800/70 dark:bg-sky-950/40">
            <div className="pe-2">
              <span className="block font-bold text-sky-950 dark:text-sky-100">
                نمایش شعاع پوشش تخمینی روی نقشه
              </span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-sky-800 dark:text-sky-300">
                اگر دکل دارای `range` واقعی (از OpenCelliD یا ثبت کاربر) باشد، همان شعاع و در غیر این‌صورت یک دایره نمایشی ۴۵۰ متری رسم می‌شود.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showCoverageRings}
              onClick={onToggleCoverageRings}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                showCoverageRings ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                  showCoverageRings ? '-translate-x-5' : '-translate-x-1'
                }`}
              />
            </button>
          </label>

          {/* Official Operator Coverage Maps */}
          <section className="space-y-2">
            <h3 className="font-bold text-slate-700 dark:text-slate-300">
              نقشه‌های پوشش رسمی اپراتورهای ایران
            </h3>
            {OFFICIAL_COVERAGE_LINKS.map((item) => {
              const op = OPERATORS[item.id];
              return (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-teal-500 hover:shadow-sm dark:border-slate-700 dark:bg-slate-800/80"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-black/10"
                      style={{ backgroundColor: op.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                </a>
              );
            })}
          </section>

          {/* External crowdsourced maps */}
          <section className="space-y-1.5">
            <h3 className="font-bold text-slate-700 dark:text-slate-300">
              مقایسه با نقشه‌های بین‌المللی تست کاربران
            </h3>
            <div className="grid gap-1.5">
              {EXTERNAL_CROWDSOURCE_LINKS.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200"
                >
                  <span>{item.title}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                </a>
              ))}
            </div>
          </section>

          <p className="flex items-start gap-2 rounded-xl bg-slate-100 p-2.5 text-[10px] leading-relaxed text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              دایره‌های روی نقشه تنها تخمین هندسی پوشش هستند و موانع ساختمانی، زاویه آنتن‌ها (Sector) و قدرت ارسال واقعی را مدل‌سازی نمی‌کنند.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
