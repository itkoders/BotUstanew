import { Loader2, Music2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import snitchImg from '../assets/images/hogwarts_golden_snitch_1798432454298.jpg';
import { FEATURED_MAGIC_TRACK, magicMusic, type MusicSnapshot } from '../lib/magicMusic';

/**
 * Pure ambient Harry Potter music box soundtrack badge — continuously loops
 * the uploaded theme with zero mute/pause/off/close controls.
 */
export function MagicMusicPlayer() {
  const [snap, setSnap] = useState<MusicSnapshot>(() => magicMusic.getSnapshot());

  useEffect(() => {
    void magicMusic.start();
    return magicMusic.subscribe(setSnap);
  }, []);

  return (
    <div
      className="fixed bottom-[72px] lg:bottom-5 right-3 sm:right-5 z-40 pointer-events-none select-none"
      aria-label="Sehrli Harry Potter musiqasi"
    >
      <div className="ft-surface rounded-full p-1 pr-3 border hp-accent-border shadow-xl flex items-center gap-2">
        <div className="relative w-8 h-8 rounded-full overflow-hidden border border-[#D4AF37]/65 shrink-0 flex items-center justify-center bg-[#09080E]">
          <img
            src={snitchImg}
            alt={FEATURED_MAGIC_TRACK.title}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover opacity-85 ${
              snap.playing ? 'animate-[spin_14s_linear_infinite]' : ''
            }`}
          />
          {snap.loading && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[#F6DF93]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          {snap.playing ? (
            <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
              <span className="w-[2px] h-full bg-[#D4AF37] animate-pulse rounded-full" />
              <span className="w-[2px] h-1.5 bg-[#D4AF37] animate-pulse rounded-full [animation-delay:150ms]" />
              <span className="w-[2px] h-2.5 bg-[#D4AF37] animate-pulse rounded-full [animation-delay:300ms]" />
            </span>
          ) : (
            <Music2 className="w-3.5 h-3.5 hp-accent-text shrink-0" />
          )}
          <div className="leading-tight min-w-0">
            <div className="text-[10.5px] font-bold text-[#1C1610] dark:text-[#F4EFE4] whitespace-nowrap truncate max-w-[140px]">
              {FEATURED_MAGIC_TRACK.title}
            </div>
            <div className="text-[9px] text-[#7D705C] dark:text-[#ABA18D] whitespace-nowrap">
              {snap.playing
                ? 'Musiqa qutisi · Jonli'
                : snap.loading
                  ? 'Yuklanmoqda...'
                  : 'Ekranga bosing'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
