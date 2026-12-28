import { Check, Cpu, Crown, ExternalLink, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatUZS } from '../lib/format';
import type { PlanFeatureDef, PlatformPlan } from './AdminPlansSection';

interface AccountEntitlements {
  planId: string;
  planName: string;
  planEmoji: string;
  planBadge: string;
  isDefaultFree: boolean;
  isExpired: boolean;
  expiresAtMs: number;
  maxBots: number;
  maxSubscribers: number;
  features: string[];
  aiDailyLimit: number;
  aiUsedToday: number;
  aiRemainingToday: number;
  platformAiReady: boolean;
  platformAiProvider: string;
  platformAiModel: string;
}

const PERIOD_LABELS: Record<PlatformPlan['billingPeriod'], string> = {
  free: 'Bepul',
  monthly: '/ oy',
  yearly: '/ yil',
  once: 'bir martalik',
};

function isSafeHref(raw: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'tg:';
  } catch {
    return false;
  }
}

function formatExpiryDate(ms: number): string {
  if (!ms || ms <= 0) return 'Cheksiz (umrbod)';
  try {
    return new Date(ms).toLocaleDateString('uz-UZ', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Faol';
  }
}

export function PlatformPlansCard({ onNotify }: { onNotify: (msg: string) => void }) {
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [featureCatalog, setFeatureCatalog] = useState<PlanFeatureDef[]>([]);
  const [entitlements, setEntitlements] = useState<AccountEntitlements | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/plans', { credentials: 'same-origin', cache: 'no-store' })
        .then((res) => res.json())
        .catch(() => null),
      fetch('/api/account/entitlements', { credentials: 'same-origin', cache: 'no-store' })
        .then((res) => res.json())
        .catch(() => null),
    ])
      .then(
        ([plansJson, entJson]: [
          { ok?: boolean; plans?: PlatformPlan[]; featureCatalog?: PlanFeatureDef[] } | null,
          { ok?: boolean; isOwner?: boolean; entitlements?: AccountEntitlements } | null,
        ]) => {
          if (!active) return;
          if (plansJson?.ok && Array.isArray(plansJson.plans)) {
            setPlans(plansJson.plans);
          }
          if (plansJson?.ok && Array.isArray(plansJson.featureCatalog)) {
            setFeatureCatalog(plansJson.featureCatalog);
          }
          if (entJson?.ok && entJson.entitlements) {
            setEntitlements(entJson.entitlements);
            setIsOwner(Boolean(entJson.isOwner));
          }
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featureMap = useMemo(() => {
    const map = new Map<string, PlanFeatureDef>();
    for (const f of featureCatalog) {
      map.set(f.key, f);
    }
    return map;
  }, [featureCatalog]);

  if (loading || plans.length === 0) return null;

  const hasYearlyDiscount = plans.some((p) => p.billingPeriod === 'monthly' && p.annualDiscountPct > 0);
  const currentHasPlatformAi = Boolean(entitlements?.features?.includes('platform_ai'));

  return (
    <section className="ft-surface rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-2">
            <Crown className="w-4 h-4 hp-accent-text" />
            Platforma tariflari
          </h2>
          <p className="text-xs text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
            Tarif funksiyalari va Admin AI API kvotasi serverda jonli nazorat qilinadi.
          </p>
        </div>

        {hasYearlyDiscount && (
          <div className="inline-flex rounded-xl p-0.5 bg-black/[0.06] dark:bg-white/[0.08]">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                billing === 'monthly'
                  ? 'bg-white dark:bg-[#13101B] text-[#1C1610] dark:text-[#F4EFE4]'
                  : 'text-[#7D705C] dark:text-[#ABA18D]'
              }`}
            >
              Oylik
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                billing === 'yearly'
                  ? 'bg-amber-500 text-white'
                  : 'text-[#7D705C] dark:text-[#ABA18D]'
              }`}
            >
              Yillik chegirma
            </button>
          </div>
        )}
      </div>

      {/* Active Plan Status Banner */}
      {entitlements && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-300 font-semibold">
                  Sizning joriy tarifingiz
                </span>
                <span className="font-display text-sm font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                  {entitlements.planEmoji} {entitlements.planName}
                </span>
                {isOwner && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    Egasi (VIP)
                  </span>
                )}
                {entitlements.isExpired && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                    Muddati tugagan
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6A5D4B] dark:text-[#ABA18D]">
                <span>
                  Muddat: {entitlements.isDefaultFree ? 'Bepul asosiy' : formatExpiryDate(entitlements.expiresAtMs)}
                </span>
                <span>•</span>
                <span>{entitlements.features.length} ta funksiya ochiq</span>
                {currentHasPlatformAi && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <Cpu className="w-3 h-3" />
                      Admin AI:{' '}
                      {isOwner
                        ? 'Cheksiz'
                        : `${entitlements.aiRemainingToday}/${entitlements.aiDailyLimit} qoldi`}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {plans.map((p) => {
          const isYearly = billing === 'yearly' && p.billingPeriod === 'monthly' && p.annualDiscountPct > 0;
          const displayPrice = isYearly
            ? p.currency === 'USD'
              ? Math.round(p.price * 12 * ((100 - p.annualDiscountPct) / 100) * 100) / 100
              : Math.round((p.price * 12 * ((100 - p.annualDiscountPct) / 100)) / 1000) * 1000
            : p.price;
          const safeUrl = isSafeHref(p.ctaUrl) ? p.ctaUrl : '';
          const isCurrent = entitlements?.planId === p.id;
          const planFeatures = Array.isArray(p.features) ? p.features : [];
          const hasPlatformAi = planFeatures.includes('platform_ai');
          const visibleFeatures = planFeatures
            .map((key) => featureMap.get(key))
            .filter((f): f is PlanFeatureDef => Boolean(f))
            .slice(0, 6);
          const extraFeatureCount = Math.max(0, planFeatures.length - visibleFeatures.length);

          return (
            <div
              key={p.id}
              className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                isCurrent
                  ? 'bg-emerald-500/[0.06] border-emerald-500/45'
                  : p.highlight
                    ? 'hp-accent-soft hp-accent-border'
                    : 'bg-white dark:bg-[#0D0B14] border-[var(--hp-border)]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-sm font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                    {p.emoji} {p.name}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        Joriy tarif
                      </span>
                    )}
                    {!isCurrent && p.badge && (
                      <span className="px-2 py-0.5 rounded-md hp-accent-soft hp-accent-text text-[10px] font-bold">
                        {p.badge}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  {!isYearly && p.oldPrice > p.price && (
                    <div className="text-[11px] font-mono line-through text-[#8A7D6A]">
                      {formatUZS(p.oldPrice, p.currency)}
                    </div>
                  )}
                  <div className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] tabular-nums">
                    {p.billingPeriod === 'free' || displayPrice <= 0
                      ? 'Bepul'
                      : formatUZS(displayPrice, p.currency)}{' '}
                    {p.billingPeriod !== 'free' && (
                      <span className="text-[10.5px] font-sans font-normal text-[#7D705C] dark:text-[#ABA18D]">
                        {isYearly ? `/ yil (−${p.annualDiscountPct}%)` : PERIOD_LABELS[p.billingPeriod]}
                      </span>
                    )}
                  </div>
                </div>

                {hasPlatformAi && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold">
                    <Cpu className="w-3 h-3 shrink-0" />
                    Admin AI: {p.aiDailyLimit && p.aiDailyLimit > 0 ? `${p.aiDailyLimit} javob/kun` : 'Kvota bo‘yicha'}
                  </div>
                )}

                {p.description && (
                  <p className="text-[11px] text-[#6A5D4B] dark:text-[#ABA18D] leading-snug">
                    {p.description}
                  </p>
                )}

                {visibleFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {visibleFeatures.map((f) => (
                      <span
                        key={f.key}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/[0.045] dark:bg-white/[0.07] text-[10px] text-[#1C1610] dark:text-[#F4EFE4]"
                        title={f.description}
                      >
                        <span>{f.emoji}</span>
                        <span>{f.label}</span>
                      </span>
                    ))}
                    {extraFeatureCount > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-black/[0.045] dark:bg-white/[0.07] text-[10px] text-[#7D705C] dark:text-[#ABA18D] font-mono">
                        +{extraFeatureCount}
                      </span>
                    )}
                  </div>
                )}

                {p.perks.length > 0 && (
                  <ul className="space-y-1 pt-0.5">
                    {p.perks.slice(0, 5).map((perk, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-[#1C1610] dark:text-[#F4EFE4]">
                        <Check className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {isCurrent ? (
                <div className="w-full py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold text-center">
                  ✓ Faol tarifingiz
                </div>
              ) : safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 rounded-xl ft-btn-primary text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {p.ctaLabel || 'Ulash'}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onNotify(`«${p.name}» tarifi tanlandi — ulash uchun BotUsta adminiga murojaat qiling.`)}
                  className="w-full py-2 rounded-xl ft-btn-primary text-xs font-bold"
                >
                  {p.ctaLabel || 'Tanlash'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
