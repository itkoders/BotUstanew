import { Check, Crown, Lightbulb, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { getPremiumCatalogForTemplate, type PremiumPlanSpec } from '../data/premiumTariffs';
import { formatUZS } from '../lib/format';
import { hapticImpact, hapticSuccess } from '../lib/telegram';

interface PremiumTariffsCardProps {
  mode: string;
  botCategory?: string;
  botName?: string;
  currency?: 'UZS' | 'USD';
  onSelectPlan: (plan: PremiumPlanSpec, billing: 'monthly' | 'yearly', finalPrice: number) => void;
}

export function PremiumTariffsCard({
  mode,
  botCategory,
  botName,
  currency = 'UZS',
  onSelectPlan,
}: PremiumTariffsCardProps) {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [showIdeas, setShowIdeas] = useState(false);

  const pack = getPremiumCatalogForTemplate(mode, botCategory, botName);

  const calcPrice = (monthly: number) => {
    if (billing === 'monthly') return monthly;
    const discountedMonthly = Math.round((monthly * (100 - pack.annualDiscountPct)) / 100 / 1000) * 1000;
    return discountedMonthly * 12;
  };

  return (
    <div className="space-y-3 pt-2">
      {/* Header + Billing Toggle */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-950 dark:text-white inline-flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{pack.headline}</span>
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {pack.subtitle}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setBilling('monthly');
            }}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
              billing === 'monthly'
                ? 'bg-white dark:bg-[#0C1422] text-slate-950 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Oylik
          </button>
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setBilling('yearly');
            }}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
              billing === 'yearly'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Yillik −{pack.annualDiscountPct}%
          </button>
        </div>
      </div>

      {/* 3 Tier Cards: Start / Pro / VIP */}
      <div className="space-y-2">
        {pack.plans.map((plan) => {
          const finalPrice = calcPrice(plan.monthlyPrice);
          const perMonthEquivalent = billing === 'yearly' ? Math.round(finalPrice / 12) : plan.monthlyPrice;
          return (
            <div
              key={plan.id}
              className={`rounded-2xl p-3 border transition-colors ${
                plan.highlight
                  ? 'bg-amber-500/[0.08] border-amber-500/40'
                  : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-950 dark:text-white">
                      {plan.emoji} {plan.name}
                    </span>
                    {plan.badge && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[9.5px] font-bold">
                        <Sparkles className="w-2.5 h-2.5" />
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-sm font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                      {formatUZS(finalPrice, currency)}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      /{billing === 'yearly' ? 'yil' : 'oy'}
                    </span>
                  </div>
                  {billing === 'yearly' && (
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                      Oyiga ≈ {formatUZS(perMonthEquivalent, currency)} ({pack.annualDiscountPct}% tejaladi)
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    hapticSuccess();
                    onSelectPlan(plan, billing, finalPrice);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[10.5px] font-semibold shrink-0 transition-colors ${
                    plan.highlight
                      ? 'bg-amber-500 hover:bg-amber-400 text-white'
                      : 'ft-btn-primary'
                  }`}
                >
                  Tanlash
                </button>
              </div>

              <ul className="mt-2 space-y-1">
                {plan.perks.map((perk) => (
                  <li
                    key={perk}
                    className="flex items-start gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-300 leading-snug"
                  >
                    <Check className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Collapsible Monetization Ideas */}
      <div className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.06] dark:border-white/[0.08] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowIdeas((v) => !v)}
          className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            Daromadni oshirish g‘oyalari ({pack.ideas.length})
          </span>
          <span className="font-mono text-[10px] text-[#0284C7] dark:text-sky-400">
            {showIdeas ? 'Yopish' : 'Ko‘rish'}
          </span>
        </button>
        {showIdeas && (
          <div className="px-3 pb-3 space-y-2 border-t border-slate-900/[0.06] dark:border-white/[0.06] pt-2">
            {pack.ideas.map((idea) => (
              <div key={idea.title} className="text-[10.5px] leading-snug">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {idea.emoji} {idea.title}
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">{idea.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
