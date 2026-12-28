import {
  Crown,
  ExternalLink,
  Film,
  Lightbulb,
  Link2,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { resolveProductImage } from '../data/productPhotos';
import { deleteCatalogItem, saveCatalogItem } from '../lib/botService';
import { deleteLocalCatalogItem, saveLocalCatalogItem } from '../lib/localStore';
import {
  getYouTubeEmbedUrl,
  isDirectVideoFileUrl,
  isSafeVideoUrl,
  uploadMovieVideo,
  uploadProductImage,
} from '../lib/mediaUpload';
import type { BotRecord, CatalogItem } from '../types/bot';
import { SafeImage } from './SafeImage';

interface MovieManagerProps {
  uid: string;
  bot: BotRecord;
  items: CatalogItem[];
  storageMode?: 'cloud' | 'local';
  onMutated?: () => void;
  onNotify: (msg: string) => void;
}

const GENRES = ['Jangari', 'Komediya', 'Fantastika', 'Drama', 'Serial', 'Multfilm', 'Triller', 'Qo‘rqinchli'];
const QUALITIES = ['4K', '1080p', '720p', 'HD'];

function nextSuggestedCode(movies: CatalogItem[]): string {
  const nums = movies
    .map((m) => Number(String(m.movieCode || '').replace(/\D/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return '101';
  return String(Math.max(...nums) + 1);
}

const EMPTY_MOVIE = {
  id: '',
  movieCode: '101',
  name: '',
  description: '',
  category: 'Jangari',
  emoji: '🎬',
  imageUrl: '',
  videoUrl: '',
  year: new Date().getFullYear(),
  duration: '1s 55d',
  quality: '1080p',
  rating: 8.2,
  isVip: false,
  inStock: true,
};

export function MovieManager({
  uid,
  bot,
  items,
  storageMode = 'cloud',
  onMutated,
  onNotify,
}: MovieManagerProps) {
  const movies = useMemo(
    () => items.filter((i) => i.mediaType === 'movie' || Boolean(i.movieCode)),
    [items],
  );
  const [genreFilter, setGenreFilter] = useState('Barchasi');
  const [search, setSearch] = useState('');
  const [showTips, setShowTips] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_MOVIE);
  const [videoMode, setVideoMode] = useState<'upload' | 'link'>('link');
  const [saving, setSaving] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [playerMovie, setPlayerMovie] = useState<CatalogItem | null>(null);

  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movies.filter((m) => {
      if (genreFilter === 'VIP' && !m.isVip) return false;
      if (genreFilter !== 'Barchasi' && genreFilter !== 'VIP' && m.category !== genreFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        String(m.movieCode || '').toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [movies, genreFilter, search]);

  const vipCount = movies.filter((m) => m.isVip).length;

  const openNew = () => {
    setForm({ ...EMPTY_MOVIE, movieCode: nextSuggestedCode(movies) });
    setVideoMode('link');
    setVideoProgress(0);
    setModalOpen(true);
  };

  const openEdit = (m: CatalogItem) => {
    setForm({
      id: m.id,
      movieCode: m.movieCode || '',
      name: m.name,
      description: m.description,
      category: m.category || 'Jangari',
      emoji: m.emoji || '🎬',
      imageUrl: m.imageUrl || '',
      videoUrl: m.videoUrl || '',
      year: m.year || new Date().getFullYear(),
      duration: m.duration || '',
      quality: m.quality || '1080p',
      rating: m.rating || 8.0,
      isVip: Boolean(m.isVip),
      inStock: m.inStock,
    });
    setVideoMode(m.videoUrl?.startsWith('/api/uploads/') ? 'upload' : 'link');
    setVideoProgress(0);
    setModalOpen(true);
  };

  const handlePosterPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPoster(true);
    try {
      const url = await uploadProductImage(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      onNotify('Kino posteri yuklandi!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Posterni yuklab bo‘lmadi.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    setVideoProgress(0);
    try {
      const url = await uploadMovieVideo(file, (pct) => setVideoProgress(pct));
      setForm((prev) => ({ ...prev, videoUrl: url }));
      onNotify('Kino videosi muvaffaqiyatli yuklandi!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Videoni yuklab bo‘lmadi.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const cleanVideo = isSafeVideoUrl(form.videoUrl) ? form.videoUrl.trim() : '';
      const payload = {
        id: form.id || undefined,
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category || 'Jangari',
        emoji: form.emoji || '🎬',
        imageUrl: form.imageUrl.trim(),
        mediaType: 'movie' as const,
        movieCode: form.movieCode.trim().replace(/\s+/g, '').toUpperCase().slice(0, 24),
        videoUrl: cleanVideo,
        year: Number(form.year) || 2025,
        duration: form.duration.trim().slice(0, 40),
        quality: form.quality || '1080p',
        rating: Math.min(10, Math.max(0, Number(form.rating) || 0)),
        isVip: Boolean(form.isVip),
        price: 0,
        oldPrice: 0,
        inStock: Boolean(form.inStock),
      };
      if (storageMode === 'local') {
        saveLocalCatalogItem(bot.id, payload);
      } else {
        await saveCatalogItem(uid, bot.id, payload);
      }
      onMutated?.();
      setModalOpen(false);
      onNotify(
        form.id
          ? `"${payload.name}" yangilandi va Mini Ilovada sinxronlandi!`
          : `"${payload.name}" (#${payload.movieCode || '---'}) bazaga saqlandi va Mini Ilovaga qo‘shildi!`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Filmni saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: CatalogItem) => {
    setDeletingId(m.id);
    try {
      if (storageMode === 'local') {
        deleteLocalCatalogItem(bot.id, m.id);
      } else {
        await deleteCatalogItem(bot.id, m.id);
      }
      onMutated?.();
      setConfirmDeleteId(null);
      if (playerMovie?.id === m.id) setPlayerMovie(null);
      onNotify(`"${m.name}" o‘chirildi va Mini Ilovadan olib tashlandi.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Filmni o‘chirishda xatolik yuz berdi.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white flex items-center gap-2">
            <Film className="w-5 h-5 text-[#0284C7] dark:text-sky-400" />
            Kinolar va seriallar bazasi
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Poster, video yoki havola va kino kodini joylang — mijoz botga kodni yozishi bilan film ochiladi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTips((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-semibold"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Kino g‘oyalari
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Kino joylash
          </button>
        </div>
      </div>

      {/* Compact Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="ft-surface rounded-2xl p-3.5">
          <div className="text-[11px] font-mono text-slate-500">Jami filmlar</div>
          <div className="text-xl font-bold font-display text-slate-950 dark:text-white tabular-nums mt-0.5">
            {movies.length}
          </div>
        </div>
        <div className="ft-surface rounded-2xl p-3.5">
          <div className="text-[11px] font-mono text-slate-500">Bepul</div>
          <div className="text-xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {movies.length - vipCount}
          </div>
        </div>
        <div className="ft-surface rounded-2xl p-3.5">
          <div className="text-[11px] font-mono text-slate-500">VIP filmlar</div>
          <div className="text-xl font-bold font-display text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {vipCount}
          </div>
        </div>
      </div>

      {/* Live Active Movie Codes Strip */}
      {movies.length > 0 && (
        <div className="ft-surface rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Faol kino kodlar ro‘yxati ({movies.length})
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              Mini Ilova va bot bilan sinxron
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {movies.map((m) => (
              <button
                key={`code_${m.id}`}
                type="button"
                onClick={() => setPlayerMovie(m)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors"
              >
                <span className="font-mono font-bold">#{m.movieCode || '---'}</span>
                <span className="max-w-[140px] truncate">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {showTips && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {[
            { title: '1. 3 xonali kod + Reels', desc: 'Instagram Reels/Shorts ga "Kino kodi: 101" deb yozing — obunachilar botga o‘zi oqib keladi.' },
            { title: '2. Katta fayllar uchun t.me havola', desc: '1–4 GB filmlarni yopiq Telegram kanalingizga yuklab, post havolasini shu yerga qo‘ying.' },
            { title: '3. Premyeralarni VIP qiling', desc: 'Yangi filmlarga "VIP" belgisini yoqib, Katalog bo‘limida oylik obuna soting.' },
          ].map((tip) => (
            <div key={tip.title} className="p-3 rounded-2xl bg-amber-500/[0.08] border border-amber-500/20 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{tip.title}</div>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">{tip.desc}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search + Genre Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {['Barchasi', 'VIP', ...GENRES].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenreFilter(g)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                genreFilter === g
                  ? 'ft-btn-primary font-semibold'
                  : 'ft-surface text-slate-600 dark:text-slate-300'
              }`}
            >
              {g === 'VIP' ? '👑 VIP' : g}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kod (101) yoki nom..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
          />
        </div>
      </div>

      {/* Movie Grid */}
      {filtered.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Hali bu bo‘limda kino yo‘q. Birinchi filmingizni poster va video bilan joylang.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
          >
            + Kino joylash
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((m) => {
            const hasVideo = isSafeVideoUrl(m.videoUrl);
            return (
              <div
                key={m.id}
                className="ft-surface ft-surface-interactive rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#080E18]">
                  <SafeImage
                    src={resolveProductImage(m, bot.templateId, m.category)}
                    alt={m.name}
                    fallbackLabel="🎬"
                    accentColor={bot.accentColor}
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06090F]/85 via-transparent to-black/30" />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 text-[10.5px] font-mono font-bold">
                    <span className="px-2 py-0.5 rounded-lg bg-[#0284C7] text-white">
                      #{m.movieCode || '---'}
                    </span>
                    {m.quality && (
                      <span className="px-2 py-0.5 rounded-lg bg-black/75 text-white">
                        {m.quality}
                      </span>
                    )}
                  </div>
                  {m.isVip && (
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-bold">
                      <Crown className="w-3 h-3" />
                      VIP
                    </span>
                  )}
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-white/90">
                    <span>
                      {m.category} · {m.year || 2025}
                      {m.duration ? ` · ${m.duration}` : ''}
                    </span>
                    {m.rating ? (
                      <span className="inline-flex items-center gap-1 font-mono text-amber-300 font-bold">
                        <Star className="w-3 h-3 fill-amber-300" />
                        {Number(m.rating).toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-950 dark:text-white line-clamp-1">
                      {m.name}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {m.description || 'Tavsif kiritilmagan.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setPlayerMovie(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold ft-btn-primary"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Ko‘rish
                    </button>
                    {confirmDeleteId === m.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => void handleDelete(m)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold disabled:opacity-60"
                        >
                          {deletingId === m.id ? '...' : 'O‘chirish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 text-[11px] font-medium"
                        >
                          Bekor
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        {!hasVideo && (
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            title="Video qo‘shish"
                            className="px-2 py-1.5 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold"
                          >
                            + Video
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          aria-label="Tahrirlash"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(m.id)}
                          aria-label="O‘chirish"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Movie Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-xl ft-surface rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 animate-sheet-up max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-slate-950 dark:text-white">
                {form.id ? 'Filmni tahrirlash' : 'Yangi kino joylash'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Poster Uploader */}
            <input
              ref={posterInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePosterPick}
            />
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-sky-500/[0.07] border border-dashed border-[#0284C7]/45 dark:border-sky-400/40">
              <div className="w-24 aspect-[16/10] rounded-xl overflow-hidden bg-[#080E18] shrink-0">
                <SafeImage
                  src={form.imageUrl || '/src/assets/images/tpl_kino_1797931597335.jpg'}
                  alt="Poster"
                  fallbackLabel="🎬"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <button
                  type="button"
                  disabled={uploadingPoster}
                  onClick={() => posterInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
                >
                  {uploadingPoster ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Poster yuklanmoqda...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      Poster rasmini yuklash
                    </>
                  )}
                </button>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Galereya yoki kameradan kino muqovasi (JPG, PNG, WEBP).
                </p>
              </div>
            </div>

            {/* Code + Title */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4 space-y-1">
                <label className="text-xs text-slate-500">Kino kodi</label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={form.movieCode}
                  onChange={(e) => setForm({ ...form, movieCode: e.target.value })}
                  placeholder="101"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm font-mono font-bold outline-none focus:border-[#0284C7]"
                />
              </div>
              <div className="sm:col-span-8 space-y-1">
                <label className="text-xs text-slate-500">Kino / Serial nomi</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Masalan: Yulduzlar aro sayohat"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            {/* Genre / Year / Quality / Rating / Duration */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="col-span-2 sm:col-span-2 space-y-1">
                <label className="text-[11px] text-slate-500">Janr</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Yil</label>
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Sifat</label>
                <select
                  value={form.quality}
                  onChange={(e) => setForm({ ...form, quality: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none"
                >
                  {QUALITIES.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Reyting</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={10}
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-500">Davomiyligi (masalan: 2s 10d yoki 12 qism)</label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.duration}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none"
                />
              </div>
              <label className="flex items-center gap-2.5 text-xs font-semibold text-amber-600 dark:text-amber-400 sm:pt-5">
                <input
                  type="checkbox"
                  checked={form.isVip}
                  onChange={(e) => setForm({ ...form, isVip: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
                👑 Faqat VIP obunachilar uchun
              </label>
            </div>

            {/* Video Source: Upload MP4/WebM OR Link (Telegram t.me / YouTube / MP4) */}
            <div className="space-y-2.5 pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVideoMode('upload')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    videoMode === 'upload'
                      ? 'ft-btn-primary'
                      : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Video yuklash (MP4)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('link')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    videoMode === 'link'
                      ? 'ft-btn-primary'
                      : 'bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Havola (t.me / YouTube / MP4)
                </button>
              </div>

              {videoMode === 'upload' ? (
                <div className="space-y-2">
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={handleVideoPick}
                  />
                  <button
                    type="button"
                    disabled={uploadingVideo}
                    onClick={() => videoInputRef.current?.click()}
                    className="w-full py-3.5 px-4 rounded-2xl border border-dashed border-[#0284C7]/45 bg-sky-500/[0.06] text-xs font-semibold text-[#0284C7] dark:text-sky-300 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {uploadingVideo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Yuklanmoqda... {videoProgress}%
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        MP4 yoki WebM video tanlash (max 40 MB)
                      </>
                    )}
                  </button>
                  {uploadingVideo && (
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#0284C7] transition-all"
                        style={{ width: `${videoProgress}%` }}
                      />
                    </div>
                  )}
                  {form.videoUrl && (
                    <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                      ✅ Yuklangan video: {form.videoUrl}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <input
                    type="url"
                    maxLength={500}
                    value={form.videoUrl}
                    onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                    placeholder="https://t.me/kanalingiz/123 yoki YouTube / MP4 havola"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
                  />
                  <p className="text-[10.5px] text-slate-500">
                    Katta (1–4 GB) filmlarni yopiq Telegram kanalga yuklab, post havolasini joylashingiz mumkin.
                  </p>
                </div>
              )}
            </div>

            <textarea
              rows={2}
              maxLength={400}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Film syujeti / qisqa tavsif..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={saving || uploadingPoster || uploadingVideo}
                className="px-5 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Saqlanmoqda...' : 'Kinoni saqlash'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Built-in Video Preview Player Modal */}
      {playerMovie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-[#0B111C] border border-white/12 overflow-hidden space-y-0">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-sky-400">
                  #{playerMovie.movieCode} · {playerMovie.category} · {playerMovie.quality}
                </div>
                <h4 className="font-display text-sm font-bold text-white truncate">
                  {playerMovie.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPlayerMovie(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-black aspect-video w-full flex items-center justify-center">
              {isDirectVideoFileUrl(playerMovie.videoUrl) ? (
                <video
                  src={playerMovie.videoUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                />
              ) : getYouTubeEmbedUrl(playerMovie.videoUrl) ? (
                <iframe
                  src={getYouTubeEmbedUrl(playerMovie.videoUrl)!}
                  title={playerMovie.name}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : isSafeVideoUrl(playerMovie.videoUrl) ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-slate-300">
                    Ushbu film tashqi havola orqali ulangan (masalan, Telegram kanal):
                  </p>
                  <a
                    href={playerMovie.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
                  >
                    Filmni ochish
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <div className="relative w-full h-full flex items-center justify-center">
                  <SafeImage
                    src={resolveProductImage(playerMovie, bot.templateId, playerMovie.category)}
                    alt={playerMovie.name}
                    fallbackLabel="🎬"
                    accentColor={bot.accentColor}
                    className="w-full h-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-[#06090F]/70 flex flex-col items-center justify-center p-6 text-center gap-3">
                    <Film className="w-9 h-9 text-sky-400" />
                    <div className="space-y-1 max-w-sm">
                      <p className="text-sm font-semibold text-white">{playerMovie.name}</p>
                      <p className="text-xs text-slate-300">
                        Kino kodi: <span className="font-mono text-sky-300 font-bold">#{playerMovie.movieCode || '---'}</span>. Video fayl yoki havola hali biriktirilmagan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const target = playerMovie;
                        setPlayerMovie(null);
                        openEdit(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Video qo‘shish / Tahrirlash
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
