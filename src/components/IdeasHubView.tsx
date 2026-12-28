import {
  Bookmark,
  BookmarkCheck,
  Lightbulb,
  Plus,
  Search,
  Shuffle,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BOT_IDEAS, IDEA_CATEGORIES, type BotIdea, type IdeaCategory } from '../data/ideas';
import { getTemplateById } from '../data/templates';
import { hapticImpact } from '../lib/telegram';
import type { BotTemplate } from '../types/bot';

interface IdeasHubViewProps {
  uid?: string;
  onUseTemplate: (template: BotTemplate) => void;
  onPreviewMiniApp: (template: BotTemplate) => void;
  onNotify?: (msg: string) => void;
}

const SAVED_KEY = 'botusta_saved_ideas_v1';

function getSavedKey(uid?: string): string {
  const safe = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'guest';
  return safe === 'guest' ? SAVED_KEY : `${SAVED_KEY}_${safe}`;
}

function loadSaved(uid?: string): string[] {
  try {
    const raw = localStorage.getItem(getSavedKey(uid));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function IdeasHubView({
  uid,
  onUseTemplate,
  onPreviewMiniApp,
  onNotify,
}: IdeasHubViewProps) {
  const [category, setCategory] = useState<IdeaCategory>('Barchasi');
  const [search, setSearch] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [difficulty, setDifficulty] = useState<'Barchasi' | BotIdea['difficulty']>('Barchasi');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSaved(uid));
  const [spotlightId, setSpotlightId] = useState<string | null>(null);

  useEffect(() => {
    setSavedIds(loadSaved(uid));
  }, [uid]);

  useEffect(() => {
    try {
      localStorage.setItem(getSavedKey(uid), JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIds, uid]);

  const toggleSave = (id: string) => {
    hapticImpact('light');
    // Side effects stay outside the state updater: updaters can run twice (StrictMode) and must be pure.
    const exists = savedIds.includes(id);
    setSavedIds(exists ? savedIds.filter((x) => x !== id) : [...savedIds, id]);
    onNotify?.(exists ? 'G‘oya saqlanganlardan olib tashlandi.' : 'G‘oya saqlandi!');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BOT_IDEAS.filter((idea) => {
      if (onlySaved && !savedIds.includes(idea.id)) return false;
      if (category !== 'Barchasi' && idea.category !== category) return false;
      if (difficulty !== 'Barchasi' && idea.difficulty !== difficulty) return false;
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.summary.toLowerCase().includes(q) ||
        idea.monetization.toLowerCase().includes(q) ||
        idea.miniAppIdea.toLowerCase().includes(q) ||
        idea.category.toLowerCase().includes(q)
      );
    });
  }, [category, search, onlySaved, difficulty, savedIds]);

  return (
    <div className="space-y-4">
      {/* Compact App Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
            <Lightbulb className="w-3.5 h-3.5" />
            {BOT_IDEAS.length} TA BIZNES G‘OYA
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white mt-0.5">
            Bot va Mini Ilova g‘oyalari
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Istalgan g‘oyani saqlang yoki bir bosishda tayyor shablondan ishga tushiring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              const pool = BOT_IDEAS;
              const picked = pool[Math.floor(Math.random() * pool.length)];
              if (!picked) return;
              setCategory('Barchasi');
              setDifficulty('Barchasi');
              setOnlySaved(false);
              setSearch(picked.title);
              setSpotlightId(picked.id);
              onNotify?.(`Tasodifiy g‘oya: «${picked.title}»`);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ft-surface ft-surface-interactive text-[#0284C7] dark:text-sky-300"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Tasodifiy g‘oya
          </button>

          <button
            type="button"
            onClick={() => setOnlySaved((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all tabular-nums ${
              onlySaved
                ? 'ft-btn-primary'
                : 'ft-surface ft-surface-interactive text-slate-700 dark:text-slate-200'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            Saqlangan ({savedIds.length})
          </button>
        </div>
      </div>

      {/* Search + Difficulty Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="G‘oya, daromad yoki Mini Ilova qidiring..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0A0F18] border border-slate-900/10 dark:border-white/12 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-[#0B1220] shrink-0 overflow-x-auto no-scrollbar">
          {(['Barchasi', 'Oson', 'O‘rta', 'Pro'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                difficulty === d
                  ? 'bg-white dark:bg-[#162238] text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {IDEA_CATEGORIES.map((cat) => {
          const count =
            cat === 'Barchasi'
              ? BOT_IDEAS.length
              : BOT_IDEAS.filter((i) => i.category === cat).length;
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                active
                  ? 'ft-btn-primary font-semibold'
                  : 'ft-surface text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Ideas Grid */}
      {filtered.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-2.5">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {onlySaved
              ? 'Hozircha saqlangan g‘oya yo‘q. Kartadagi xatcho‘p tugmasini bosing.'
              : 'Tanlangan filtrlar bo‘yicha g‘oya topilmadi.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('Barchasi');
              setSearch('');
              setOnlySaved(false);
              setDifficulty('Barchasi');
            }}
            className="text-xs font-semibold text-[#0284C7] dark:text-sky-400 hover:underline"
          >
            Filtrlarni tozalash
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
          {filtered.map((idea) => {
            const saved = savedIds.includes(idea.id);
            const tpl = getTemplateById(idea.recommendedTemplateId);
            return (
              <div
                key={idea.id}
                className={`ft-surface ft-surface-interactive rounded-2xl p-4 flex flex-col justify-between gap-3.5 ${
                  spotlightId === idea.id ? 'ring-2 ring-[#0284C7] dark:ring-sky-400' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0"
                        style={{ backgroundColor: idea.accentColor }}
                      >
                        {idea.emoji}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          #{String(idea.number).padStart(2, '0')} · {idea.category} · {idea.difficulty}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug line-clamp-2">
                          {idea.title}
                        </h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSave(idea.id)}
                      aria-label={saved ? 'Saqlanganlardan olish' : 'Saqlash'}
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        saved
                          ? 'bg-sky-500/15 text-[#0284C7] dark:text-sky-300'
                          : 'text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {idea.summary}
                  </p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07] text-[11.5px]">
                    <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <Wallet className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{idea.monetization}</span>
                    </div>
                    <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                      <Smartphone className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
                      <span>{idea.miniAppIdea}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">Potensial daromad</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {idea.estimatedRevenue}
                    </span>
                  </div>

                  {tpl && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPreviewMiniApp(tpl)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 text-xs font-medium whitespace-nowrap transition-colors"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Mini
                      </button>
                      <button
                        type="button"
                        onClick={() => onUseTemplate(tpl)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap active:scale-[0.98]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Shablondan boshlash
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
