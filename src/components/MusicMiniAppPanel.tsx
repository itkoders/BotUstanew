import {
  Check,
  Clock,
  Copy,
  Crown,
  Heart,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatUZS } from '../lib/format';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import type { CatalogItem } from '../types/bot';

export type MusicTrackItem = Pick<
  CatalogItem,
  'id' | 'name' | 'description' | 'category' | 'emoji' | 'price' | 'oldPrice' | 'videoUrl' | 'imageUrl'
>;

interface MusicMiniAppPanelProps {
  botName: string;
  items: MusicTrackItem[];
  currency: 'UZS' | 'USD';
  innerTab: 'home' | 'secondary' | 'account';
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onOrderVip: (item: MusicTrackItem) => void;
  onSwitchTab: (tab: 'home' | 'secondary' | 'account') => void;
}

type RepeatMode = 'off' | 'all' | 'one';

const DEMO_DURATION_SEC = 180;

const SAMPLE_LYRICS: Record<string, string> = {
  toshkent: 'Toshkent oqshomi, charog‘on ko‘chalar,\nYuragimda sokin navolar yangrar...',
  lofi: '[Instrumental — O‘qish va diqqat uchun toza Lo-Fi ritm]',
  jahon: 'Feel the rhythm rising through the night,\nNo noise, no ads — just pure sound and light...',
  bass: '[Avto Deep Bass — 320kbps studiya miks]',
  relax: '[Yomg‘ir tomchilari & sokin fortepiano — 5 daqiqa]',
  hogwarts: '[Sehrli musiqa qutisi — asl MP3 audio ijro etilmoqda]',
  potter: '[Sehrli musiqa qutisi — asl MP3 audio ijro etilmoqda]',
};

const GENRE_SCALES: Record<string, { freqs: number[]; stepMs: number; wave: OscillatorType; gain: number }> = {
  lofi: { freqs: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63], stepMs: 720, wave: 'sine', gain: 0.045 },
  relax: { freqs: [220.0, 261.63, 329.63, 440.0, 329.63, 261.63], stepMs: 880, wave: 'sine', gain: 0.04 },
  bass: { freqs: [110.0, 110.0, 130.81, 98.0, 146.83, 110.0], stepMs: 420, wave: 'triangle', gain: 0.06 },
  jahon: { freqs: [293.66, 369.99, 440.0, 587.33, 440.0, 369.99], stepMs: 480, wave: 'triangle', gain: 0.038 },
  uzbek: { freqs: [293.66, 329.63, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66], stepMs: 560, wave: 'triangle', gain: 0.04 },
  default: { freqs: [261.63, 293.66, 329.63, 392.0, 440.0, 392.0], stepMs: 620, wave: 'sine', gain: 0.04 },
};

function getScaleForTrack(track?: MusicTrackItem) {
  const hay = `${track?.category || ''} ${track?.name || ''}`.toLowerCase();
  if (hay.includes('lo-fi') || hay.includes('lofi') || hay.includes('study')) return GENRE_SCALES.lofi;
  if (hay.includes('relax') || hay.includes('sokin') || hay.includes('piano')) return GENRE_SCALES.relax;
  if (hay.includes('bass') || hay.includes('club') || hay.includes('avto')) return GENRE_SCALES.bass;
  if (hay.includes('jahon') || hay.includes('pop') || hay.includes('hit')) return GENRE_SCALES.jahon;
  if (hay.includes('o‘zbek') || hay.includes("o'zbek") || hay.includes('uzb') || hay.includes('milliy')) {
    return GENRE_SCALES.uzbek;
  }
  return GENRE_SCALES.default;
}

function getLyricsSnippet(name: string): string {
  const low = name.toLowerCase();
  for (const [k, v] of Object.entries(SAMPLE_LYRICS)) {
    if (low.includes(k)) return v;
  }
  return 'Qo‘shiq matni tayyor — to‘liq matn uchun bot chatida /lyrics buyrug‘ini yuboring.';
}

function getPlayableAudioUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/api/uploads/')
  ) {
    return trimmed;
  }
  return '';
}

function formatTime(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MusicMiniAppPanel({
  botName,
  items,
  currency,
  innerTab,
  favorites,
  onToggleFavorite,
  onOrderVip,
  onSwitchTab,
}: MusicMiniAppPanelProps) {
  const tracks = useMemo(() => items.filter((i) => i.price === 0), [items]);
  const vipItems = useMemo(() => items.filter((i) => i.price > 0), [items]);
  const genres = useMemo(
    () => ['Barchasi', ...Array.from(new Set(tracks.map((t) => t.category).filter(Boolean)))],
    [tracks],
  );

  const [genre, setGenre] = useState('Barchasi');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(DEMO_DURATION_SEC);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [quality, setQuality] = useState<'128' | '320'>('320');
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);
  const [showLyrics, setShowLyrics] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [audioFailedUrl, setAudioFailedUrl] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthTimerRef = useRef<number | null>(null);
  const synthStepRef = useRef(0);

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      const matchGenre = genre === 'Barchasi' || t.category === genre;
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchGenre && matchSearch;
    });
  }, [tracks, genre, searchQuery]);

  const activeTrack = tracks[activeIdx] || tracks[0];
  const rawAudioUrl = getPlayableAudioUrl(activeTrack?.videoUrl);
  const useRealAudio = Boolean(rawAudioUrl && audioFailedUrl !== rawAudioUrl);

  const stopSynth = useCallback(() => {
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (synthCtxRef.current && synthCtxRef.current.state === 'running') {
      synthCtxRef.current.suspend().catch(() => undefined);
    }
  }, []);

  const pickNextIndex = useCallback(
    (direction: 1 | -1) => {
      if (tracks.length === 0) return 0;
      if (shuffle && tracks.length > 1) {
        let candidate = activeIdx;
        let guard = 0;
        while (candidate === activeIdx && guard < 10) {
          candidate = Math.floor(Math.random() * tracks.length);
          guard += 1;
        }
        return candidate;
      }
      return (activeIdx + direction + tracks.length) % tracks.length;
    },
    [activeIdx, shuffle, tracks.length],
  );

  const handleTrackEnded = useCallback(() => {
    if (repeatMode === 'one') {
      setCurrentTime(0);
      if (useRealAudio && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => undefined);
      }
      return;
    }
    if (repeatMode === 'off' && activeIdx === tracks.length - 1 && !shuffle) {
      setIsPlaying(false);
      setCurrentTime(0);
      return;
    }
    setActiveIdx(pickNextIndex(1));
    setCurrentTime(0);
    setIsPlaying(true);
  }, [activeIdx, pickNextIndex, repeatMode, shuffle, tracks.length, useRealAudio]);

  // Keep real <audio> volume in sync
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Real <audio> play/pause controller
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!useRealAudio) {
      el.pause();
      return;
    }
    if (isPlaying) {
      el.play().catch(() => {
        setAudioFailedUrl(rawAudioUrl);
      });
    } else {
      el.pause();
    }
  }, [isPlaying, rawAudioUrl, useRealAudio, activeTrack?.id]);

  // Reset track duration/time when active track changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(DEMO_DURATION_SEC);
    synthStepRef.current = 0;
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  }, [activeTrack?.id]);

  // Soft Web Audio preview + progress tick for demo tracks without an MP3 URL
  useEffect(() => {
    if (!isPlaying || useRealAudio || !activeTrack) {
      stopSynth();
      return;
    }

    const scale = getScaleForTrack(activeTrack);
    const volFactor = isMuted ? 0 : volume;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!synthCtxRef.current) {
          synthCtxRef.current = new AudioCtx();
        }
        const ctx = synthCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => undefined);
        }

        const triggerNote = () => {
          if (!ctx || ctx.state !== 'running' || volFactor <= 0.01) return;
          const freq = scale.freqs[synthStepRef.current % scale.freqs.length];
          synthStepRef.current += 1;
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = scale.wave;
          osc.frequency.setValueAtTime(freq, now);

          const peak = Math.max(0.002, scale.gain * volFactor);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(peak, now + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + scale.stepMs / 1000 + 0.25);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + scale.stepMs / 1000 + 0.3);
        };

        triggerNote();
        synthTimerRef.current = window.setInterval(triggerNote, scale.stepMs);
      }
    } catch {
      // Silently continue progress bar if Web Audio is blocked
    }

    return () => {
      stopSynth();
    };
  }, [activeTrack, isMuted, isPlaying, stopSynth, useRealAudio, volume]);

  // Smooth progress timer for synthesized demo tracks
  useEffect(() => {
    if (!isPlaying || useRealAudio) return;
    const interval = window.setInterval(() => {
      setCurrentTime((prev) => {
        if (prev + 1 >= duration) {
          window.setTimeout(handleTrackEnded, 0);
          return duration;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [duration, handleTrackEnded, isPlaying, useRealAudio]);

  // Real countdown sleep timer — actually stops playback at 00:00
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    const id = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setIsPlaying(false);
          setSleepMinutes(null);
          stopSynth();
          if (audioRef.current) audioRef.current.pause();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepSecondsLeft, stopSynth]);

  // Cleanup audio on unmount
  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      stopSynth();
      if (audioEl) audioEl.pause();
      if (synthCtxRef.current) {
        synthCtxRef.current.close().catch(() => undefined);
        synthCtxRef.current = null;
      }
    };
  }, [stopSynth]);

  const handlePlayTrack = (item: MusicTrackItem) => {
    const idx = tracks.findIndex((t) => t.id === item.id);
    if (idx >= 0) {
      if (idx === activeIdx) {
        setIsPlaying((p) => !p);
      } else {
        setActiveIdx(idx);
        setCurrentTime(0);
        setIsPlaying(true);
      }
      hapticImpact('light');
    }
  };

  const handleSeek = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (useRealAudio && audioRef.current) {
      audioRef.current.currentTime = nextSec;
    }
  };

  const handleCopyTrack = async (track: MusicTrackItem) => {
    const shareText = `🎵 ${track.name} (${track.category})\n${track.description}${rawAudioUrl && track.id === activeTrack?.id ? `\n${rawAudioUrl}` : ''}\n— ${botName}`;
    try {
      await navigator.clipboard?.writeText(shareText);
    } catch {
      // Clipboard may be unavailable in restricted frames
    }
    setCopiedId(track.id);
    hapticSuccess();
    window.setTimeout(() => setCopiedId((curr) => (curr === track.id ? null : curr)), 1800);
  };

  const handleSelectSleepTimer = (minutes: number | null) => {
    setSleepMinutes(minutes);
    setSleepSecondsLeft(minutes === null ? null : minutes * 60);
    hapticSuccess();
  };

  const cycleRepeat = () => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
    hapticImpact('light');
  };

  return (
    <div className="space-y-3">
      {/* Hidden persistent HTML5 Audio element shared across tabs inside Music Mini App */}
      <audio
        ref={audioRef}
        src={useRealAudio ? rawAudioUrl : undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          if (useRealAudio) setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={handleTrackEnded}
        onError={() => {
          if (rawAudioUrl) setAudioFailedUrl(rawAudioUrl);
        }}
      />

      {innerTab === 'account' ? (
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#0A1324] border border-sky-400/25 p-4 text-white space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-200 text-[10px] font-mono">
              <Crown className="w-3 h-3" />
              0% REKLAMA · HD AUDIO
            </div>
            <h4 className="font-display text-sm font-bold">{botName} — Sozlamalar & VIP</h4>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Ovoz sifati, ovoz balandligi va uyqu taymerini sozlang. Taymer 00:00 ga yetganda pleyer avtomatik to‘xtaydi.
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-sky-500" />
                Audio sifati
              </span>
              <div className="flex gap-1.5">
                {(['128', '320'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setQuality(q);
                      hapticImpact('light');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                      quality === q
                        ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] border-transparent'
                        : 'bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08]'
                    }`}
                  >
                    {q} kbps
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-500" />
                  Uyqu taymeri
                </span>
                {sleepSecondsLeft !== null && (
                  <span className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-sky-400">
                    {formatTime(sleepSecondsLeft)} qoldi
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[null, 5, 15, 30].map((m) => (
                  <button
                    key={String(m)}
                    type="button"
                    onClick={() => handleSelectSleepTimer(m)}
                    className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                      sleepMinutes === m
                        ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] border-transparent'
                        : 'bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08]'
                    }`}
                  >
                    {m === null ? 'O‘chiq' : `${m} daq`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {vipItems.map((vip) => (
            <div
              key={vip.id}
              className="rounded-2xl bg-white dark:bg-[#0D1524] border border-sky-500/30 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-950 dark:text-white truncate">
                  {vip.emoji} {vip.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {vip.description}
                </div>
                <div className="text-xs font-mono font-bold text-[#0284C7] dark:text-sky-400 mt-1">
                  {formatUZS(vip.price, currency)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOrderVip(vip)}
                className="shrink-0 px-3 py-2 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-[11px] font-bold"
              >
                Faollashtirish
              </button>
            </div>
          ))}
        </div>
      ) : innerTab === 'secondary' ? (
        <div className="space-y-3">
          {(() => {
            const favList = tracks.filter((t) => favorites.includes(t.id));
            return (
              <>
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-950 dark:text-white">
                    Sevimlilarim ({favList.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => onSwitchTab('home')}
                    className="text-[11px] font-semibold text-[#0284C7] dark:text-sky-400"
                  >
                    Top Chart →
                  </button>
                </div>

                {favList.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] p-6 text-center space-y-2">
                    <Heart className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Sevimlilar ro‘yxati bo‘sh
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Treklardagi yurakcha tugmasini bosing — reklamasiz pleylistingiz shu yerda saqlanadi.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {favList.map((track) => {
                      const playingThis = isPlaying && activeTrack?.id === track.id;
                      return (
                        <div
                          key={track.id}
                          className="rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] p-2.5 flex items-center gap-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => handlePlayTrack(track)}
                            className="w-9 h-9 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] flex items-center justify-center shrink-0"
                            aria-label="Ijro etish"
                          >
                            {playingThis ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                              {track.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {track.category} · {quality}kbps
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(track.id)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500"
                            aria-label="O‘chirish"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      ) : (
        <>
          {/* Zero-Ads Clean Audio Badge */}
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5 shrink-0" />
              0% Reklama · {useRealAudio ? 'MP3 · Jonli' : 'Demo audio'} · {quality}kbps
            </div>
            {sleepSecondsLeft !== null ? (
              <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                ⏰ {formatTime(sleepSecondsLeft)}
              </span>
            ) : null}
          </div>

          {/* Active Player Card */}
          {activeTrack && (
            <div className="rounded-2xl bg-[#0B1220] border border-white/10 p-3.5 text-white space-y-3">
              <div className="flex items-center gap-3">
                {activeTrack.imageUrl ? (
                  <img
                    src={activeTrack.imageUrl}
                    alt={activeTrack.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border border-sky-400/30 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-xl shrink-0">
                    {activeTrack.emoji || '🎵'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <div className="text-xs font-bold truncate">{activeTrack.name}</div>
                  </div>
                  <div className="text-[10.5px] text-sky-300 truncate">
                    {activeTrack.category} · {useRealAudio ? 'Haqiqiy MP3' : 'Demo preview'} · {quality}kbps
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyTrack(activeTrack)}
                  className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-slate-300 hover:bg-white/15"
                  aria-label="Ulashish / nusxa olish"
                  title="Trek ma’lumotini nusxalash"
                >
                  {copiedId === activeTrack.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeTrack.id)}
                  className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0"
                  aria-label="Sevimliga qo‘shish"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favorites.includes(activeTrack.id) ? 'fill-rose-500 text-rose-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              </div>

              {/* Real interactive seek bar */}
              <div className="space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(duration))}
                  value={Math.min(Math.floor(currentTime), Math.floor(duration))}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Trek vaqti"
                  className="w-full h-1.5 accent-sky-400 cursor-pointer bg-white/15 rounded-lg"
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              {/* Playback controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShuffle((s) => !s);
                      hapticImpact('light');
                    }}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                      shuffle ? 'bg-sky-400 text-[#04101A]' : 'bg-white/10 text-slate-300'
                    }`}
                    aria-label="Aralashtirish"
                    title="Aralashtirish (Shuffle)"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={cycleRepeat}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                      repeatMode !== 'off' ? 'bg-sky-400 text-[#04101A]' : 'bg-white/10 text-slate-300'
                    }`}
                    aria-label="Takrorlash rejimi"
                    title={repeatMode === 'one' ? '1 trekni takrorlash' : repeatMode === 'all' ? 'Barchasini takrorlash' : 'Takrorlash o‘chiq'}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-3.5 h-3.5" />
                    ) : (
                      <Repeat className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLyrics((s) => !s)}
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold transition-colors ${
                      showLyrics ? 'bg-sky-400 text-[#04101A]' : 'bg-white/10 text-sky-200 hover:bg-white/15'
                    }`}
                  >
                    Matn
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIdx(pickNextIndex(-1));
                      setCurrentTime(0);
                      hapticImpact('light');
                    }}
                    className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center"
                    aria-label="Oldingi trek"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying((p) => !p);
                      hapticImpact('light');
                    }}
                    className="w-9 h-9 rounded-xl bg-sky-400 text-[#04101A] flex items-center justify-center"
                    aria-label={isPlaying ? 'Pauza' : 'Ijro'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIdx(pickNextIndex(1));
                      setCurrentTime(0);
                      hapticImpact('light');
                    }}
                    className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center"
                    aria-label="Keyingi trek"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Volume row */}
              <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="text-slate-300 hover:text-white"
                  aria-label="Ovozni o‘chirish/yoqish"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (v > 0 && isMuted) setIsMuted(false);
                  }}
                  aria-label="Ovoz balandligi"
                  className="flex-1 h-1 accent-sky-400 cursor-pointer"
                />
                <span className="text-[10px] font-mono text-slate-400 w-8 text-right">
                  {Math.round((isMuted ? 0 : volume) * 100)}%
                </span>
              </div>

              {showLyrics && (
                <div className="rounded-xl bg-white/[0.06] p-2.5 text-[11px] text-slate-200 whitespace-pre-line leading-relaxed">
                  {getLyricsSnippet(activeTrack.name)}
                </div>
              )}
            </div>
          )}

          {/* Live Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Qo‘shiq, janr yoki ijrochi qidirish..."
              className="w-full pl-8 pr-8 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Qidiruvni tozalash"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Genre Chips */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  genre === g
                    ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] border-transparent'
                    : 'bg-white dark:bg-[#0D1524] text-slate-600 dark:text-slate-300 border-slate-900/[0.08] dark:border-white/[0.08]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Track List */}
          <div className="space-y-1.5">
            {visibleTracks.length === 0 ? (
              <div className="rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] p-4 text-center text-[11px] text-slate-500">
                “{searchQuery}” bo‘yicha trek topilmadi.
              </div>
            ) : (
              visibleTracks.map((track, idx) => {
                const isCurrent = activeTrack?.id === track.id;
                const isFav = favorites.includes(track.id);
                const hasRealFile = Boolean(getPlayableAudioUrl(track.videoUrl));
                return (
                  <div
                    key={track.id}
                    className={`rounded-xl p-2.5 flex items-center gap-2.5 border transition-colors ${
                      isCurrent
                        ? 'bg-sky-50 dark:bg-sky-500/12 border-[#0284C7]/40'
                        : 'bg-white dark:bg-[#0D1524] border-slate-900/[0.08] dark:border-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayTrack(track)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A]'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                      }`}
                      aria-label="Ijro etish"
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Music className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlayTrack(track)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                          {idx + 1}. {track.name}
                        </span>
                        {hasRealFile && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-mono font-bold shrink-0">
                            MP3
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">{track.description}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      aria-label="Sevimliga"
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`}
                      />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-900/[0.06] dark:border-white/[0.06] px-3 py-2 flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            Haqiqiy MP3 havola qo‘shsangiz yoki yuklab olingan Python botga MP3 yuborsangiz, trek jonli ijro etiladi.
          </div>
        </>
      )}
    </div>
  );
}
