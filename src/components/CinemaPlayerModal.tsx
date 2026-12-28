import {
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Film,
  Heart,
  Monitor,
  Share2,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveProductImage } from '../data/productPhotos';
import { getYouTubeEmbedUrl, isDirectVideoFileUrl, isSafeVideoUrl } from '../lib/mediaUpload';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import { SafeImage } from './SafeImage';

export interface CinemaMovieItem {
  id: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  imageUrl?: string;
  price: number;
  mediaType?: 'product' | 'movie';
  movieCode?: string;
  videoUrl?: string;
  year?: number;
  duration?: string;
  quality?: string;
  rating?: number;
  isVip?: boolean;
}

interface CinemaPlayerModalProps {
  movie: CinemaMovieItem;
  allMovies: CinemaMovieItem[];
  templateId: string;
  botCategory: string;
  accentColor: string;
  isFavorite: boolean;
  userRating: number;
  onClose: () => void;
  onSelectMovie: (movie: CinemaMovieItem) => void;
  onToggleFavorite: (id: string) => void;
  onCopyCode: (code: string) => void;
  onShareMovie: (movie: CinemaMovieItem, code: string) => void;
  onProgressChange: (movieId: string, pct: number, episode?: number) => void;
  onRateMovie: (movieId: string, stars: number) => void;
  onUnlockVip?: () => void;
}

function extractCode(item: CinemaMovieItem, fallback = '101'): string {
  if (item.movieCode?.trim()) return item.movieCode.trim();
  const m = `${item.name} ${item.description}`.match(/\b([0-9]{2,5})\b/);
  return m ? m[1] : fallback;
}

export function CinemaPlayerModal({
  movie,
  allMovies,
  templateId,
  botCategory,
  accentColor,
  isFavorite,
  userRating,
  onClose,
  onSelectMovie,
  onToggleFavorite,
  onCopyCode,
  onShareMovie,
  onProgressChange,
  onRateMovie,
  onUnlockVip,
}: CinemaPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const code = extractCode(movie);
  const poster = resolveProductImage(movie, templateId, botCategory);
  const safeVideo = isSafeVideoUrl(movie.videoUrl) ? (movie.videoUrl || '').trim() : '';
  const ytEmbed = safeVideo ? getYouTubeEmbedUrl(safeVideo) : null;
  const isDirect = safeVideo ? isDirectVideoFileUrl(safeVideo) : false;

  const [theaterMode, setTheaterMode] = useState(false);
  const [liked, setLiked] = useState(false);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const relatedMovies = useMemo(
    () => allMovies.filter((m) => m.id !== movie.id).slice(0, 6),
    [allMovies, movie.id],
  );

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col overflow-hidden ${
        theaterMode ? 'bg-[#020408]' : 'bg-[#060A12]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`${movie.name} kino pleyeri`}
    >
      {/* Solid Top Cinema Bar */}
      <div className="shrink-0 px-3 py-2.5 bg-[#090F1A] border-b border-white/[0.1] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          Orqaga
        </button>

        <div className="min-w-0 text-center flex-1">
          <div className="text-[10px] font-mono text-sky-400 truncate">
            #{code} · {movie.quality || 'HD'} {movie.isVip ? '· VIP' : '· Bepul'}
          </div>
          <div className="text-xs font-bold text-white truncate">{movie.name}</div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setTheaterMode((t) => !t);
            }}
            aria-label="Kinoteatr rejimi"
            title="Kinoteatr rejimi"
            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              theaterMode ? 'bg-sky-500 text-[#04101A]' : 'bg-white/[0.08] text-slate-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(movie.id)}
            aria-label="Sevimlilarga saqlash"
            className="w-8 h-8 rounded-xl bg-white/[0.08] flex items-center justify-center"
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-8 h-8 rounded-xl bg-white/[0.08] text-slate-200 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Viewing Window */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="relative bg-black aspect-video w-full overflow-hidden">
          {ytEmbed ? (
            <iframe
              src={ytEmbed}
              title={movie.name}
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : isDirect && safeVideo ? (
            <video
              ref={videoRef}
              src={safeVideo}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration > 0) {
                  onProgressChange(movie.id, Math.round((v.currentTime / v.duration) * 100), 1);
                }
              }}
              className="w-full h-full object-contain bg-black"
            />
          ) : safeVideo && /^[A-Za-z0-9_-]{20,1000}$/.test(safeVideo) ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <SafeImage src={poster} alt={movie.name} fallbackLabel={movie.emoji || '🎬'} accentColor={accentColor} className="w-full h-full object-cover opacity-30" />
              <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-5 text-center gap-2">
                <Film className="w-8 h-8 text-sky-300" />
                <div className="text-sm font-bold text-white">Telegram video fayli biriktirilgan</div>
                <p className="text-xs text-slate-200">File ID faqat ulangan jonli Telegram bot orqali ochiladi. Shablon ko‘rinishida bot tokeni bo‘lmagani uchun bu yerda ijro etilmaydi.</p>
              </div>
            </div>
          ) : safeVideo ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <SafeImage src={poster} alt={movie.name} fallbackLabel={movie.emoji || '🎬'} accentColor={accentColor} className="w-full h-full object-cover opacity-40" />
              <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center p-4 text-center gap-2.5">
                <div className="text-xs font-semibold text-white">Video tashqi manbada joylangan (Telegram / CDN)</div>
                <a href={safeVideo} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38BDF8] text-[#04101A] text-xs font-bold">
                  <ExternalLink className="w-3.5 h-3.5" /> Videoni ochish
                </a>
              </div>
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <SafeImage src={poster} alt={movie.name} fallbackLabel={movie.emoji || '🎬'} accentColor={accentColor} className="w-full h-full object-cover opacity-30" />
              <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-5 text-center gap-2">
                <Film className="w-8 h-8 text-sky-300" />
                <div className="text-sm font-bold text-white">Video hali biriktirilmagan</div>
                <p className="text-xs text-slate-200">Bu film hozircha katalog namunasi. Bot egasi haqiqiy video fayli yoki tomosha havolasini qo‘shgandan keyin ijro etish mumkin bo‘ladi.</p>
              </div>
            </div>
          )}
        </div>

        {/* Movie Details, Actions, Episodes, Rating & Related */}
        <div className="p-3.5 space-y-4 text-slate-100">
          {/* VIP Banner if movie is VIP */}
          {movie.isVip && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/35 p-3 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-300 inline-flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  VIP 4K kontent
                </div>
                <div className="text-[10.5px] text-amber-100/80 mt-0.5">
                  Reklamasiz 4K va barcha yangi qismlarni 3 kun oldin ko‘ring.
                </div>
              </div>
              {onUnlockVip && (
                <button
                  type="button"
                  onClick={onUnlockVip}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-bold whitespace-nowrap shrink-0"
                >
                  VIP ochish
                </button>
              )}
            </div>
          )}

          {/* Title & Meta */}
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-white leading-snug">{movie.name}</h3>
              {typeof movie.rating === 'number' && movie.rating > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 text-xs font-mono font-bold shrink-0">
                  <Star className="w-3 h-3 fill-amber-300" />
                  {movie.rating.toFixed(1)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
              <span>{movie.category}</span>
              {movie.year && <span>· {movie.year}</span>}
              {movie.duration && (
                <span className="inline-flex items-center gap-1">
                  · <Clock className="w-3 h-3" /> {movie.duration}
                </span>
              )}
              <span className="font-mono text-sky-400">· Kod: #{code}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed pt-0.5">
              {movie.description || 'Tavsif kiritilmagan.'}
            </p>
          </div>

          {/* Quick Actions Row */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onCopyCode(code)}
              className="py-2 px-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              Kod: #{code}
            </button>
            <button
              type="button"
              onClick={() => onShareMovie(movie, code)}
              className="py-2 px-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-slate-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              Ulashish
            </button>
            <button
              type="button"
              onClick={() => {
                hapticSuccess();
                setLiked((l) => !l);
              }}
              className={`py-2 px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                liked
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/[0.07] border-white/[0.1] text-slate-100'
              }`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-emerald-300' : ''}`} />
              {liked ? 'Yoqdi' : 'Yoqdi?'}
            </button>
          </div>

          {/* Quick User Star Rating */}
          <div className="rounded-2xl bg-[#0B1220] border border-white/[0.08] p-3 flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-slate-200">
              {userRating > 0 ? `Bahoyingiz: ${userRating}/5` : 'Filmga baho bering'}
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} yulduz`}
                  onClick={() => {
                    hapticSuccess();
                    onRateMovie(movie.id, n);
                  }}
                  className="p-1"
                >
                  <Star
                    className={`w-4 h-4 ${
                      n <= userRating ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Note for owner about real uploads */}
          {!safeVideo && (
            <div className="rounded-2xl bg-sky-500/[0.08] border border-sky-400/20 p-3 text-[11px] text-sky-200 leading-relaxed">
              Bot egasi <strong>Kinolar</strong> bo‘limidan bu filmga haqiqiy <strong>MP4 video</strong> yoki <strong>YouTube / Telegram</strong> havola yuklasa, shu oynada jonli ijro etiladi.
            </div>
          )}

          {/* Related Movies */}
          {relatedMovies.length > 0 && (
            <div className="space-y-2 pb-2">
              <div className="text-xs font-bold text-white">O‘xshash filmlar</div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {relatedMovies.map((rel) => {
                  const relPoster = resolveProductImage(rel, templateId, botCategory);
                  const relCode = extractCode(rel);
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => {
                        hapticImpact('light');
                        onSelectMovie(rel);
                      }}
                      className="shrink-0 w-32 text-left rounded-xl bg-[#0B1220] border border-white/[0.08] overflow-hidden active:scale-[0.98]"
                    >
                      <div className="relative aspect-[4/3] bg-black overflow-hidden">
                        <SafeImage
                          src={relPoster}
                          alt={rel.name}
                          fallbackLabel={rel.emoji || '🎬'}
                          accentColor={accentColor}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-sky-300">
                          #{relCode}
                        </span>
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-semibold text-white line-clamp-1">{rel.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {rel.isVip ? 'VIP' : 'Bepul'}{rel.quality ? ` · ${rel.quality}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
