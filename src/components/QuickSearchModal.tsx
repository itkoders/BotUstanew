import { ArrowRight, Lightbulb, Plus, Search, Smartphone, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOT_IDEAS } from '../data/ideas';
import { BOT_TEMPLATES, getTemplateById } from '../data/templates';
import { HOGWARTS_HOUSES, type HogwartsHouseId } from '../lib/houseTheme';
import type { BotTemplate } from '../types/bot';

interface QuickSearchModalProps {
  onClose: () => void;
  onSelectTemplate: (tpl: BotTemplate, mode: 'chat' | 'miniapp') => void;
  onCreateTemplate: (tpl: BotTemplate | null) => void;
  onSelectHouse: (house: HogwartsHouseId) => void;
  onOpenSortingQuiz: () => void;
  onNavigate: (route: 'home' | 'templates' | 'services' | 'ideas' | 'bots' | 'account') => void;
}

export function QuickSearchModal({
  onClose,
  onSelectTemplate,
  onCreateTemplate,
  onSelectHouse,
  onOpenSortingQuiz,
  onNavigate,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchedTemplates = useMemo(() => {
    if (!q) return BOT_TEMPLATES.slice(0, 6);
    return BOT_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.shortTagline.toLowerCase().includes(q) ||
        t.defaultUsername.toLowerCase().includes(q),
    ).slice(0, 8);
  }, [q]);

  const matchedIdeas = useMemo(() => {
    if (!q) return BOT_IDEAS.slice(0, 4);
    return BOT_IDEAS.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.summary.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q),
    ).slice(0, 6);
  }, [q]);

  const matchedHouses = useMemo(() => {
    if (!q) return [];
    return HOGWARTS_HOUSES.filter(
      (h) => h.name.toLowerCase().includes(q) || h.uzTrait.toLowerCase().includes(q),
    );
  }, [q]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] sm:pt-[12vh] bg-[#06050B]/80 px-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-3xl bg-[#FAF6ED] dark:bg-[#110F19] border border-[#D4AF37]/35 shadow-2xl overflow-hidden animate-sheet-up max-h-[78vh] flex flex-col">
        {/* Search Bar */}
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-[var(--hp-border)]">
          <Search className="w-4 h-4 hp-accent-text shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Qidirish: kino, do‘kon, AI, kurs, g‘oya yoki fakultet..."
            className="flex-1 min-w-0 bg-transparent text-sm text-[#1C1610] dark:text-[#F4EFE4] placeholder:text-[#8E816D] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6A5D4B] hover:bg-black/[0.06] dark:text-[#ABA18D] dark:hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Quick Actions */}
          {!q && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateTemplate(null);
                }}
                className="p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center gap-2 text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
              >
                <Plus className="w-3.5 h-3.5 hp-accent-text" />
                Yangi bot
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSortingQuiz();
                }}
                className="p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center gap-2 text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
              >
                <Wand2 className="w-3.5 h-3.5 hp-accent-text" />
                Saralovchi test
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('services');
                }}
                className="p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center gap-2 text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
              >
                <Sparkles className="w-3.5 h-3.5 hp-accent-text" />
                AI avto-javob
              </button>
            </div>
          )}

          {matchedHouses.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#7D705C] px-1">
                Fakultetlar
              </div>
              {matchedHouses.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    onSelectHouse(h.id);
                    onClose();
                  }}
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full border border-white/40"
                      style={{ background: h.swatchGradient }}
                    />
                    <span className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
                      {h.name} — {h.uzTrait}
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 hp-accent-text" />
                </button>
              ))}
            </div>
          )}

          {matchedTemplates.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#7D705C] px-1">
                Shablonlar ({matchedTemplates.length})
              </div>
              <div className="space-y-1.5">
                {matchedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectTemplate(tpl, 'chat');
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm text-white shrink-0"
                        style={{ backgroundColor: tpl.accentColor }}
                      >
                        {tpl.avatarEmoji}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D] truncate">
                          {tpl.category} · {tpl.shortTagline}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectTemplate(tpl, 'miniapp');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hp-accent-soft hp-accent-text text-[10.5px] font-medium"
                      >
                        <Smartphone className="w-3 h-3" />
                        Mini
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onCreateTemplate(tpl);
                        }}
                        className="px-2.5 py-1 rounded-lg ft-btn-primary text-[10.5px] font-semibold"
                      >
                        Yaratish
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedIdeas.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#7D705C] px-1">
                Biznes g‘oyalar ({matchedIdeas.length})
              </div>
              <div className="space-y-1.5">
                {matchedIdeas.map((idea) => {
                  const linked = getTemplateById(idea.recommendedTemplateId);
                  return (
                    <button
                      key={idea.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        if (linked) onCreateTemplate(linked);
                        else onNavigate('ideas');
                      }}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Lightbulb className="w-4 h-4 hp-accent-text shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                            {idea.emoji} {idea.title}
                          </div>
                          <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D] truncate">
                            {idea.estimatedRevenue} · {idea.category}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#7D705C] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedTemplates.length === 0 && matchedIdeas.length === 0 && matchedHouses.length === 0 && (
            <div className="py-10 text-center text-xs text-[#7D705C] dark:text-[#ABA18D]">
              “{query}” bo‘yicha natija topilmadi. Boshqa so‘z bilan urinib ko‘ring.
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-[#F2EBDC] dark:bg-[#0B0912] border-t border-[var(--hp-border)] flex items-center justify-between text-[10.5px] text-[#7D705C] dark:text-[#968C79]">
          <span>{BOT_TEMPLATES.length} shablon · {BOT_IDEAS.length} biznes g‘oya</span>
          <span className="font-mono">Esc — yopish</span>
        </div>
      </div>
    </div>
  );
}
