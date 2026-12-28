import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl ft-btn-primary font-semibold transition-all whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
        } ${className}`}
      >
        <Download className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        Ilovani o‘rnatish
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border border-sky-500/25 font-semibold transition-all whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
          } ${className}`}
        >
          <Share className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          Ekranga qo‘shish
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03060C]/80 p-0 sm:p-4">
            <div className="w-full sm:max-w-sm bg-white dark:bg-[#0B111C] border border-slate-900/10 dark:border-white/12 rounded-t-3xl sm:rounded-3xl p-6 space-y-4 animate-sheet-up">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  iPhone / iPad ga o‘rnatish
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Yopish"
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>Safari pastki panelidagi <strong>Share (Ulashish)</strong> tugmasini bosing.</li>
                <li>Ro‘yxatdan <strong>Add to Home Screen (Bosh ekranga qo‘shish)</strong> ni tanlang.</li>
                <li><strong>Add</strong> ni bosing — BotUsta alohida ilova sifatida ishlaydi.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl ft-btn-primary text-sm font-semibold"
              >
                Tushunarli
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
