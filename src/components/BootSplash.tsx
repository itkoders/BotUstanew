import { useEffect, useRef, useState } from 'react';
import crestEmblem from '../assets/images/hogwarts_crest_emblem_1798430850182.jpg';

interface BootSplashProps {
  ready: boolean;
  onFinished: () => void;
  minDurationMs?: number;
}

const BOOT_TIPS = [
  '42 ta tayyor Telegram bot shabloni yuklanmoqda',
  '81 ta tayyor biznes g‘oya biriktirilmoqda',
  'Mini Ilova studiyasi va katalog tayyorlanmoqda',
  'Jonli ulanish va avto-javob tizimi sozlanmoqda',
];

export function OrbitalSpinner({
  size = 44,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full animate-orbit-spin"
        fill="none"
      >
        <defs>
          <linearGradient id="hp-spinner-arc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5D77A" />
            <stop offset="60%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9D7622" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="50"
          stroke="rgba(212,175,55,0.22)"
          strokeWidth="3"
        />
        <path
          d="M60 10 A50 50 0 0 1 110 60"
          stroke="url(#hp-spinner-arc)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="60" cy="10" r="4.5" fill="#FBE6A2" />
      </svg>
    </div>
  );
}

export function BootSplash({
  ready,
  onFinished,
  minDurationMs = 1250,
}: BootSplashProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [forceReady, setForceReady] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const onFinishedRef = useRef(onFinished);
  const finishedCalledRef = useRef(false);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const finishOnce = () => {
    if (finishedCalledRef.current) return;
    finishedCalledRef.current = true;
    onFinishedRef.current();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setMinElapsed(true), minDurationMs);
    const maxTimer = window.setTimeout(() => setForceReady(true), 3500);
    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % BOOT_TIPS.length);
    }, 850);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(maxTimer);
      window.clearInterval(tipTimer);
    };
  }, [minDurationMs]);

  useEffect(() => {
    if (!exiting && minElapsed && (ready || forceReady)) {
      setExiting(true);
    }
  }, [ready, forceReady, minElapsed, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const doneTimer = window.setTimeout(finishOnce, 320);
    return () => window.clearTimeout(doneTimer);
  }, [exiting]);

  const handleSkip = () => {
    if (finishedCalledRef.current) return;
    setExiting(true);
    window.setTimeout(finishOnce, 180);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 68% 52% at 50% 42%, #231C12 0%, #0E0B14 55%, #07060B 100%)',
      }}
    >
      {/* Antique brass compass emblem */}
      <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
        <svg
          viewBox="0 0 240 240"
          className="absolute inset-0 w-full h-full animate-orbit-spin"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hp-orbit-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FBE6A2" />
              <stop offset="50%" stopColor="#D4AF37" />
              <stop offset="100%" stopColor="#8E1E2B" />
            </linearGradient>
            <radialGradient id="hp-orb-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF5D1" stopOpacity="1" />
              <stop offset="45%" stopColor="#D4AF37" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle
            cx="120"
            cy="120"
            r="104"
            stroke="rgba(212,175,55,0.22)"
            strokeWidth="1.5"
          />
          <circle
            cx="120"
            cy="120"
            r="104"
            stroke="url(#hp-orbit-grad)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="210 444"
            transform="rotate(-90 120 120)"
          />
          <circle
            cx="120"
            cy="120"
            r="104"
            stroke="rgba(226,186,80,0.34)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="52 602"
            transform="rotate(95 120 120)"
          />
          <circle cx="120" cy="16" r="14" fill="url(#hp-orb-glow)" />
          <circle cx="120" cy="16" r="4.5" fill="#FFF8DD" />
        </svg>

        <svg
          viewBox="0 0 240 240"
          className="absolute inset-0 w-full h-full animate-orbit-reverse"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="120"
            cy="120"
            r="90"
            stroke="rgba(212,175,55,0.28)"
            strokeWidth="1.2"
            strokeDasharray="2.5 6"
          />
          <circle
            cx="120"
            cy="120"
            r="81"
            stroke="rgba(212,175,55,0.16)"
            strokeWidth="1"
          />
        </svg>

        {/* Center Owl Crest Emblem */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border border-[#D4AF37]/45 shadow-[0_0_32px_rgba(212,175,55,0.28)] bg-[#09080E] flex items-center justify-center">
            {!imgFailed ? (
              <img
                src={crestEmblem}
                alt="BotUsta gerbi"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover scale-105"
              />
            ) : (
              <span className="font-display text-4xl font-bold text-[#E2BA50]">B</span>
            )}
          </div>
        </div>
      </div>

      {/* Brand Wordmark */}
      <div className="mt-4 flex flex-col items-center gap-2.5 text-center">
        <div className="leading-tight space-y-1">
          <div className="font-display text-3xl sm:text-4xl font-bold tracking-[0.06em] text-[#F4EFE4]">
            BotUsta
          </div>
          <div className="text-[11px] font-mono tracking-[0.28em] text-[#D4AF37] uppercase">
            Bot Konstruktor
          </div>
        </div>

        <p className="text-xs text-[#C7BFA8] max-w-xs min-h-[18px] mt-1">
          {BOOT_TIPS[tipIndex]}
        </p>

        {/* Gilded bottom progress bar */}
        <div className="w-44 h-1 rounded-full bg-[#D4AF37]/15 overflow-hidden mt-1 border border-[#D4AF37]/20">
          <div
            className="h-full rounded-full animate-splash-bar"
            style={{
              background: 'linear-gradient(90deg, #8E1E2B 0%, #D4AF37 55%, #FBE6A2 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
