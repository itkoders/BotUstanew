import { Lightbulb, Play, Search, Smartphone } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  BOT_TEMPLATES,
  FORCE_SUB_TEMPLATE_IDS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_FEATURE_TAGS,
} from '../data/templates';
import type { BotTemplate, TemplateFeatureTag } from '../types/bot';
import { SafeImage } from './SafeImage';

interface TemplateGalleryProps {
  onPreview: (template: BotTemplate) => void;
  onOpenMiniApp?: (template: BotTemplate) => void;
  onUse: (template: BotTemplate) => void;
  onCreateBlank: () => void;
}

function cleanSnippet(raw: string): string {
  return raw
    .replace(/━+/g, ' ')
    .replace(/\*|`|_/g, '')
    .replace(/\{ism\}/gi, 'Azizbek')
    .replace(/\{balans\}/gi, '25 000 so‘m')
    .replace(/\{sana\}/gi, 'bugun')
    .replace(/\s+/g, ' ')
    .trim();
}

export function TemplateGallery({
  onPreview,
  onOpenMiniApp,
  onUse,
  onCreateBlank,
}: TemplateGalleryProps) {
  const [category, setCategory] = useState<(typeof TEMPLATE_CATEGORIES)[number]>('Barchasi');
  const [feature, setFeature] = useState<'Barchasi' | TemplateFeatureTag>('Barchasi');
  const [onlyNew, setOnlyNew] = useState(false);
  const [search, setSearch] = useState('');

  const newCount = useMemo(() => BOT_TEMPLATES.filter((t) => t.isNew).length, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BOT_TEMPLATES.filter((t) => {
      if (onlyNew && !t.isNew) return false;
      if (category !== 'Barchasi' && t.category !== category) return false;
      if (feature !== 'Barchasi' && !(t.featureTags ?? []).includes(feature)) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortTagline.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.bestFor ?? '').toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.proIdeas ?? []).some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [category, feature, onlyNew, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
            Professional shablonlar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            {BOT_TEMPLATES.length} ta tayyor, AI siz aniq ishlaydigan Telegram bot shabloni — har biri o‘z Mini Ilovasi, emojili tugmalari, katalogi, to‘lovlari va biznes g‘oyalari bilan.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateBlank}
          className="px-4 py-2.5 rounded-xl ft-surface ft-surface-interactive text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap self-start sm:self-auto"
        >
          Noldan yaratish
        </button>
      </div>

      {/* Search & Category Tabs */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {TEMPLATE_CATEGORIES.map((cat) => {
              const count =
                cat === 'Barchasi'
                  ? BOT_TEMPLATES.length
                  : BOT_TEMPLATES.filter((t) => t.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                    category === cat
                      ? 'ft-btn-primary font-semibold'
                      : 'ft-surface text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:border-sky-500/35'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Biznes yoki imkoniyat qidirish..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0A0F18] border border-slate-900/10 dark:border-white/12 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-[#0284C7] dark:focus:border-sky-400 transition-colors"
            />
          </div>
        </div>

        {/* Interactive Feature Filter Row */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-slate-900/[0.08] dark:border-white/[0.08] pb-px">
          <button
            type="button"
            onClick={() => setOnlyNew((v) => !v)}
            className={`px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              onlyNew
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-emerald-600/80 dark:text-emerald-400/80 hover:text-emerald-600 dark:hover:text-emerald-300'
            }`}
          >
            Yangi ({newCount})
          </button>
          {TEMPLATE_FEATURE_TAGS.map((tag) => {
            const active = feature === tag && !onlyNew;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setOnlyNew(false);
                  setFeature(tag);
                }}
                className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tag === 'Barchasi' ? 'Barcha imkoniyatlar' : tag}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">Tanlangan filtrlar bo‘yicha shablon topilmadi.</p>
          <button
            type="button"
            onClick={() => {
              setOnlyNew(false);
              setCategory('Barchasi');
              setFeature('Barchasi');
              setSearch('');
            }}
            className="text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline"
          >
            Filtrlarni tozalash
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((tpl) => {
            const startNode = tpl.nodes.find((n) => n.id === tpl.startNodeId) || tpl.nodes[0];
            const previewRow = startNode?.rows[0]?.buttons.slice(0, 2) ?? [];
            const previewRow2 = startNode?.rows[1]?.buttons.slice(0, 2) ?? [];
            const greeting = cleanSnippet(startNode?.text || tpl.shortTagline);
            const firstIdea = tpl.proIdeas?.[0];

            return (
              <div
                key={tpl.id}
                className="flex flex-col ft-surface ft-surface-interactive rounded-2xl overflow-hidden"
              >
                {tpl.coverImage ? (
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-200 dark:bg-[#080E18]">
                    <SafeImage
                      src={tpl.coverImage}
                      alt={tpl.name}
                      fallbackLabel={tpl.avatarEmoji}
                      accentColor={tpl.accentColor}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#06090F]/80 via-[#06090F]/18 to-transparent"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => (onOpenMiniApp ? onOpenMiniApp(tpl) : onPreview(tpl))}
                      className="absolute top-2.5 right-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-white bg-[#0284C7]/95 hover:bg-[#0EA5E9] border border-white/25 rounded-xl px-2.5 py-1.5 shadow-lg transition-all active:scale-95"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      Mini Ilova
                    </button>
                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2 text-white pointer-events-none">
                      <span className="text-xs font-medium opacity-95">
                        {tpl.category} · ~{tpl.launchMinutes ?? 4} daq
                      </span>
                      {tpl.isNew ? (
                        <span className="text-[11px] font-semibold text-emerald-300">Yangi</span>
                      ) : tpl.featured ? (
                        <span className="text-[11px] font-semibold text-sky-300">Ommabop</span>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  /* Bespoke Mini Telegram Chat Preview Header */
                  <div className="relative aspect-[16/9] w-full tg-chat-bg p-3.5 flex flex-col justify-between overflow-hidden border-b border-slate-900/[0.06] dark:border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center text-xs text-white shrink-0"
                          style={{ backgroundColor: tpl.accentColor }}
                        >
                          {tpl.avatarEmoji}
                        </div>
                        <span className="text-[11px] font-semibold font-mono text-slate-900 dark:text-slate-100 truncate">
                          @{tpl.defaultUsername}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {tpl.isNew && (
                          <span className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Yangi
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => (onOpenMiniApp ? onOpenMiniApp(tpl) : onPreview(tpl))}
                          className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-white bg-[#0284C7]/92 hover:bg-[#0EA5E9] rounded-lg px-2 py-1 shadow-sm transition-colors"
                        >
                          <Smartphone className="w-3 h-3" />
                          Mini Ilova
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 mt-2">
                      <div className="max-w-[92%] rounded-xl rounded-bl-sm bg-white/95 dark:bg-[#101929]/95 dark:border dark:border-white/[0.08] px-2.5 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
                        <p className="text-[11px] leading-snug text-slate-800 dark:text-slate-100 line-clamp-2">
                          {greeting}
                        </p>
                      </div>
                      {previewRow.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 max-w-[92%]">
                          {previewRow.map((b) => (
                            <div
                              key={b.id}
                              className="px-2 py-1 rounded-lg bg-slate-900/75 dark:bg-[#0D1626] dark:border dark:border-sky-400/25 text-white dark:text-sky-100 text-[10.5px] font-medium truncate text-center"
                            >
                              {b.emoji} {b.label}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0"
                        style={{ backgroundColor: tpl.accentColor }}
                      >
                        {tpl.avatarEmoji}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-950 dark:text-white truncate">
                          {tpl.name}
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {tpl.category} · Mini Ilova · {tpl.nodes.length} ekran · ~{tpl.launchMinutes ?? 4} daq
                          {FORCE_SUB_TEMPLATE_IDS.has(tpl.id) ? ' · Obuna tayyor' : ''}
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed line-clamp-2">
                      {tpl.shortTagline}
                    </p>

                    {tpl.coverImage && previewRow2.length > 0 && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5" aria-hidden="true">
                        {previewRow.slice(0, 2).map((b) => (
                          <div
                            key={b.id}
                            className="px-2 py-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.05] dark:border dark:border-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-medium truncate text-center"
                          >
                            {b.emoji} {b.label}
                          </div>
                        ))}
                      </div>
                    )}

                    {firstIdea && (
                      <div className="flex items-start gap-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {firstIdea}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => onPreview(tpl)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
                      Chat
                    </button>
                    {onOpenMiniApp && (
                      <button
                        type="button"
                        onClick={() => onOpenMiniApp(tpl)}
                        title="Shablon Mini Ilovasini ochish"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 dark:bg-sky-400/14 dark:hover:bg-sky-400/22 text-[#0284C7] dark:text-sky-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        <Smartphone className="w-3.5 h-3.5 shrink-0" />
                        Mini Ilova
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUse(tpl)}
                      className="flex-1 px-2.5 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
                    >
                      Yaratish
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
