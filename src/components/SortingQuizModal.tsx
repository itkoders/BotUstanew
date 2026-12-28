import { ArrowRight, RotateCcw, Smartphone, Sparkles, Wand2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import crestEmblemImg from '../assets/images/hogwarts_sorting_hat_1798432455242.jpg';
import { BOT_IDEAS } from '../data/ideas';
import { BOT_TEMPLATES } from '../data/templates';
import { HOGWARTS_HOUSES, type HogwartsHouseId } from '../lib/houseTheme';
import { playMagicSfx } from '../lib/magicAudio';
import { triggerSpellBurst } from './MagicAmbience';
import type { BotTemplate } from '../types/bot';

interface SortingQuizModalProps {
  onClose: () => void;
  onApplyHouse: (house: HogwartsHouseId) => void;
  onPreviewTemplate: (template: BotTemplate, mode: 'chat' | 'miniapp') => void;
  onUseTemplate: (template: BotTemplate) => void;
  onCompleted: (house: HogwartsHouseId) => void;
}

type GoalKey = 'income' | 'clients' | 'community' | 'personal';
type DomainKey = 'commerce' | 'media' | 'education' | 'services' | 'smm';
type StyleKey = 'fast' | 'vip' | 'miniapp';

const QUESTIONS = [
  {
    id: 'goal',
    title: 'Asosiy maqsadingiz nima?',
    options: [
      { id: 'income' as GoalKey, label: 'Tez daromad olish', sub: 'Obuna, savdo yoki buyurtma orqali' },
      { id: 'clients' as GoalKey, label: 'Mijozlarga xizmat ko‘rsatish', sub: 'Savatcha, bron va avtomatik javob' },
      { id: 'community' as GoalKey, label: 'Kanal va auditoriya o‘stirish', sub: 'Majburiy obuna, konkurs va referal' },
      { id: 'personal' as GoalKey, label: 'Shaxsiy qulaylik & AI', sub: 'Uzluksiz AI avto-javob va boshqaruv' },
    ],
  },
  {
    id: 'domain',
    title: 'Qaysi yo‘nalish sizga yaqin?',
    options: [
      { id: 'commerce' as DomainKey, label: 'Do‘kon & Yetkazib berish', sub: 'Kiyim, gul, kofe, mahsulotlar' },
      { id: 'media' as DomainKey, label: 'Kino, Anime & Musiqa', sub: 'Kodli qidiruv va VIP tomosha' },
      { id: 'education' as DomainKey, label: 'Kurslar & Testlar', sub: 'Onlayn ta’lim va sertifikat' },
      { id: 'services' as DomainKey, label: 'Xizmatlar & Navbat', sub: 'Salon, klinika, avto, mehmonxona' },
      { id: 'smm' as DomainKey, label: 'SMM, Konkurs & O‘yin', sub: 'Nakrutka, bonus, Open Budget' },
    ],
  },
  {
    id: 'style',
    title: 'Qanday boshlashni xohlaysiz?',
    options: [
      { id: 'fast' as StyleKey, label: '1 daqiqada tayyor shablon', sub: 'Minimal sozlash bilan ishga tushirish' },
      { id: 'vip' as StyleKey, label: 'VIP obunali daromad tizimi', sub: 'Yopiq kanal va oylik tariflar' },
      { id: 'miniapp' as StyleKey, label: 'To‘liq Mini Ilova do‘kon', sub: 'Zamonaviy katalog va savatcha bilan' },
    ],
  },
];

function computeRecommendation(goal: GoalKey, domain: DomainKey, style: StyleKey) {
  const houseMap: Record<GoalKey, HogwartsHouseId> = {
    income: 'slytherin',
    clients: 'gryffindor',
    community: 'hufflepuff',
    personal: 'ravenclaw',
  };
  const houseId = houseMap[goal];
  const house = HOGWARTS_HOUSES.find((h) => h.id === houseId) || HOGWARTS_HOUSES[0];

  const preferredIds: Record<DomainKey, string[]> = {
    commerce: ['kiyim-dokoni', 'gul-dokoni', 'kofexona', 'fastfood-yetkazish', 'menu-bot'],
    media: ['kino-bot', 'anime-bot', 'drama-bot', 'musiqa-bot'],
    education: ['onlayn-kurs', 'oquv-markazi', 'viktorina-test', 'milliy-sertifikat-bot'],
    services: ['gozallik-saloni', 'stomatologiya', 'avto-servis', 'sartarosh-navbat-bot', 'mehmonxona-dacha'],
    smm: ['nakrutka-smm', 'konkurs-referal', 'open-budget-bot', 'tekin-uc-bot', 'star-konkurs-bot'],
  };

  const candidates = preferredIds[domain]
    .map((id) => BOT_TEMPLATES.find((t) => t.id === id))
    .filter((t): t is BotTemplate => Boolean(t));

  let picks = [...candidates];
  if (style === 'vip') {
    const vip = BOT_TEMPLATES.find((t) => t.id === 'obuna-vip');
    if (vip && !picks.some((p) => p.id === vip.id)) picks.unshift(vip);
  }
  if (picks.length < 3) {
    for (const tpl of BOT_TEMPLATES) {
      if (!picks.some((p) => p.id === tpl.id)) picks.push(tpl);
      if (picks.length >= 3) break;
    }
  }
  const topTemplates = picks.slice(0, 3);
  const matchingIdea =
    BOT_IDEAS.find((idea) => topTemplates.some((t) => t.id === idea.recommendedTemplateId)) ||
    BOT_IDEAS[0];

  return { house, topTemplates, matchingIdea };
}

export function SortingQuizModal({
  onClose,
  onApplyHouse,
  onPreviewTemplate,
  onUseTemplate,
  onCompleted,
}: SortingQuizModalProps) {
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<GoalKey | null>(null);
  const [domain, setDomain] = useState<DomainKey | null>(null);
  const [style, setStyle] = useState<StyleKey | null>(null);
  const [sorting, setSorting] = useState(false);

  const result = useMemo(() => {
    if (!goal || !domain || !style) return null;
    return computeRecommendation(goal, domain, style);
  }, [goal, domain, style]);

  const handleChoose = (optId: string) => {
    playMagicSfx('spark');
    if (step === 0) {
      setGoal(optId as GoalKey);
      setStep(1);
    } else if (step === 1) {
      setDomain(optId as DomainKey);
      setStep(2);
    } else {
      const nextStyle = optId as StyleKey;
      setStyle(nextStyle);
      setSorting(true);
      window.setTimeout(() => {
        setSorting(false);
        setStep(3);
        playMagicSfx('reveal');
        triggerSpellBurst(window.innerWidth * 0.5, window.innerHeight * 0.4, 34);
        if (goal) {
          const rec = computeRecommendation(goal, domain || 'commerce', nextStyle);
          onCompleted(rec.house.id);
        }
      }, 650);
    }
  };

  const reset = () => {
    setStep(0);
    setGoal(null);
    setDomain(null);
    setStyle(null);
    setSorting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#06050B]/82 p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF6ED] dark:bg-[#110F19] border border-[#D4AF37]/35 shadow-2xl animate-sheet-up">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--hp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#09080E] shrink-0">
              <img
                src={crestEmblemImg}
                alt="Saralovchi test"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-105"
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                Saralovchi Shlyapa — Bot tanlovchi
              </h2>
              <p className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">
                3 ta qisqa savol → eng mos fakultet va 3 ta tayyor shablon
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6A5D4B] hover:bg-black/[0.06] dark:text-[#ABA18D] dark:hover:bg-white/[0.08] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {sorting ? (
            <div className="py-12 flex flex-col items-center text-center gap-3">
              <div className="w-16 h-16 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
              <div className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                Eng mos yo‘nalish tanlanmoqda...
              </div>
              <p className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                42 ta shablon va 81 ta biznes g‘oya solishtirilmoqda
              </p>
            </div>
          ) : step < 3 ? (
            <div className="space-y-4">
              {/* Step Indicator */}
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      i <= step ? 'bg-[#D4AF37]' : 'bg-black/[0.08] dark:bg-white/[0.08]'
                    }`}
                  />
                ))}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-mono hp-accent-text uppercase tracking-[0.12em]">
                  Savol {step + 1} / 3
                </div>
                <h3 className="font-display text-xl font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                  {QUESTIONS[step].title}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {QUESTIONS[step].options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChoose(opt.id)}
                    className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
                        {opt.label}
                      </div>
                      <div className="text-xs text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
                        {opt.sub}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 hp-accent-text shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>

              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="text-xs text-[#7D705C] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]"
                >
                  ← Oldingi savolga qaytish
                </button>
              )}
            </div>
          ) : result ? (
            <div className="space-y-4">
              {/* Revealed House Card with Official Generated Crest */}
              <div
                className="rounded-2xl p-4 sm:p-5 text-white relative overflow-hidden border border-white/25 shadow-xl"
                style={{ background: result.house.swatchGradient }}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                  <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-white/55 shadow-2xl bg-[#09080E] shrink-0 hp-reveal">
                    <img
                      src={result.house.crestImg}
                      alt={`${result.house.name} gerbi`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-white/85">
                      Sizga mos fakultet · {result.house.animal}
                    </div>
                    <div className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                      {result.house.name}
                    </div>
                    <div className="text-xs font-medium text-white/90">
                      {result.house.uzTrait}
                    </div>
                    <p className="text-[11.5px] text-white/85 leading-snug max-w-sm mx-auto sm:mx-0">
                      «{result.house.motto}»
                    </p>
                    <div className="pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyHouse(result.house.id);
                          playMagicSfx('house');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/35 hover:bg-black/50 border border-white/30 text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        {result.house.name} mavzusini qo‘llash
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* All 4 House Crests Strip */}
              <div className="grid grid-cols-4 gap-2">
                {HOGWARTS_HOUSES.map((h) => {
                  const active = h.id === result.house.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        onApplyHouse(h.id);
                        playMagicSfx('house');
                      }}
                      className={`p-1.5 rounded-xl border text-center transition-all ${
                        active
                          ? 'hp-accent-soft hp-accent-border scale-[1.03]'
                          : 'bg-white dark:bg-[#181523] border-[var(--hp-border)] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="w-full aspect-square rounded-lg overflow-hidden bg-[#09080E] mb-1">
                        <img
                          src={h.crestImg}
                          alt={h.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="text-[9.5px] font-bold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                        {h.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Recommended Templates */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 hp-accent-text" />
                  Tavsiya etilgan 3 ta shablon
                </div>
                <div className="space-y-2">
                  {result.topTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-3 rounded-2xl bg-white dark:bg-[#181523] border border-[var(--hp-border)] flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-base text-white shrink-0"
                          style={{ backgroundColor: tpl.accentColor }}
                        >
                          {tpl.avatarEmoji}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                            {tpl.name}
                          </div>
                          <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">
                            {tpl.shortTagline}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onPreviewTemplate(tpl, 'miniapp');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl hp-accent-soft hp-accent-text text-[11px] font-medium"
                        >
                          <Smartphone className="w-3 h-3" />
                          Mini
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onUseTemplate(tpl);
                          }}
                          className="px-3 py-1.5 rounded-xl ft-btn-primary text-[11px] font-semibold"
                        >
                          Yaratish
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bonus Idea */}
              <div className="p-3.5 rounded-2xl hp-accent-soft border hp-accent-border space-y-1">
                <div className="text-[11px] font-mono hp-accent-text">
                  BONUS G‘OYA · {result.matchingIdea.estimatedRevenue}
                </div>
                <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
                  {result.matchingIdea.emoji} {result.matchingIdea.title}
                </div>
                <p className="text-[11px] text-[#5A4E3E] dark:text-[#C5BCA8] leading-relaxed">
                  {result.matchingIdea.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/[0.06] dark:bg-white/[0.07] text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Qayta sinash
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                >
                  Tayyor
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
