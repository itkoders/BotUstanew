import {
  Calculator,
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatUZS } from '../lib/format';
import { playMagicSfx } from '../lib/magicAudio';
import { hapticImpact, hapticSuccess } from '../lib/telegram';

export type PlanCurrency = 'UZS' | 'USD';
export type PlanBillingPeriod = 'free' | 'monthly' | 'yearly' | 'once';

export interface PlanFeatureDef {
  key: string;
  label: string;
  description: string;
  category: 'ai' | 'bot' | 'monetization' | 'growth';
  emoji: string;
}

export interface PlatformPlan {
  id: string;
  name: string;
  emoji: string;
  badge: string;
  description: string;
  price: number;
  oldPrice: number;
  currency: PlanCurrency;
  billingPeriod: PlanBillingPeriod;
  annualDiscountPct: number;
  maxBots: number;
  maxSubscribers: number;
  aiDailyLimit?: number;
  features?: string[];
  perks: string[];
  highlight: boolean;
  active: boolean;
  ctaLabel: string;
  ctaUrl: string;
  sortOrder: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminPlanIdea {
  id: string;
  title: string;
  strategy: string;
  preset: {
    name: string;
    emoji: string;
    badge: string;
    description: string;
    price: number;
    oldPrice: number;
    currency: PlanCurrency;
    billingPeriod: PlanBillingPeriod;
    annualDiscountPct: number;
    maxBots: number;
    maxSubscribers: number;
    aiDailyLimit?: number;
    features?: string[];
    perks: string[];
    highlight: boolean;
    ctaLabel: string;
  };
}

interface AdminPlansSectionProps {
  plans: PlatformPlan[];
  ideas: AdminPlanIdea[];
  featureCatalog: PlanFeatureDef[];
  onPlansChange: (next: PlatformPlan[]) => void;
  onNotify: (msg: string) => void;
}

interface PlanFormState {
  id?: string;
  name: string;
  emoji: string;
  badge: string;
  description: string;
  price: string;
  oldPrice: string;
  currency: PlanCurrency;
  billingPeriod: PlanBillingPeriod;
  annualDiscountPct: string;
  maxBots: string;
  maxSubscribers: string;
  aiDailyLimit: string;
  features: string[];
  perksText: string;
  highlight: boolean;
  active: boolean;
  ctaLabel: string;
  ctaUrl: string;
  sortOrder: string;
}

const EMOJI_CHOICES = ['🌱', '⚡', '👑', '💎', '🚀', '🎬', '🧠', '🎁', '🏢', '🧪', '🌍', '🔥'];
const BADGE_CHOICES = ['', 'Bepul', 'Ommabop', 'Yangi', 'AI Hit', 'Eng foydali', 'VIP', 'Sinov', 'Cheklangan'];
const PERIOD_LABELS: Record<PlanBillingPeriod, string> = {
  free: 'Bepul',
  monthly: '/ oy',
  yearly: '/ yil',
  once: 'bir martalik',
};

function emptyForm(nextSort = 1): PlanFormState {
  return {
    name: '',
    emoji: '⚡',
    badge: 'Yangi',
    description: '',
    price: '99000',
    oldPrice: '',
    currency: 'UZS',
    billingPeriod: 'monthly',
    annualDiscountPct: '20',
    maxBots: '5',
    maxSubscribers: '10000',
    aiDailyLimit: '250',
    features: ['platform_ai', 'ai_autoreply', 'miniapp', 'force_sub', 'payments', 'broadcast'],
    perksText: 'Admin AI API: kuniga 250 ta javob\n5 tagacha faol bot\nMajburiy obuna va promokod',
    highlight: false,
    active: true,
    ctaLabel: 'Tarifni tanlash',
    ctaUrl: '',
    sortOrder: String(nextSort),
  };
}

function planToForm(p: PlatformPlan): PlanFormState {
  return {
    id: p.id,
    name: p.name,
    emoji: p.emoji || '💎',
    badge: p.badge || '',
    description: p.description || '',
    price: String(p.price ?? 0),
    oldPrice: p.oldPrice > 0 ? String(p.oldPrice) : '',
    currency: p.currency,
    billingPeriod: p.billingPeriod,
    annualDiscountPct: String(p.annualDiscountPct ?? 0),
    maxBots: String(p.maxBots ?? 1),
    maxSubscribers: String(p.maxSubscribers ?? 1000),
    aiDailyLimit: String(p.aiDailyLimit ?? 0),
    features: Array.isArray(p.features) ? p.features : [],
    perksText: (p.perks || []).join('\n'),
    highlight: Boolean(p.highlight),
    active: Boolean(p.active),
    ctaLabel: p.ctaLabel || 'Tanlash',
    ctaUrl: p.ctaUrl || '',
    sortOrder: String(p.sortOrder ?? 1),
  };
}

function formatPlanPrice(price: number, currency: PlanCurrency, billingPeriod: PlanBillingPeriod): string {
  if (billingPeriod === 'free' || price <= 0) return 'Bepul';
  return formatUZS(price, currency);
}

function computeDiscountPct(price: number, oldPrice: number): number {
  if (oldPrice <= price || oldPrice <= 0) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

function computeYearlyTotal(monthlyPrice: number, discountPct: number, currency: PlanCurrency): number {
  if (monthlyPrice <= 0) return 0;
  const raw = monthlyPrice * 12 * ((100 - discountPct) / 100);
  if (currency === 'USD') return Math.round(raw * 100) / 100;
  return Math.round(raw / 1000) * 1000;
}

export function AdminPlansSection({
  plans,
  ideas,
  featureCatalog,
  onPlansChange,
  onNotify,
}: AdminPlansSectionProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'hidden'>('all');
  const [query, setQuery] = useState('');
  const [previewBilling, setPreviewBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [showIdeas, setShowIdeas] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PlanFormState>(() => emptyForm(plans.length + 1));
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [simCustomers, setSimCustomers] = useState(25);
  const [simPlanId, setSimPlanId] = useState<string>('');

  const featureMap = useMemo(() => {
    const m = new Map<string, PlanFeatureDef>();
    featureCatalog.forEach((f) => m.set(f.key, f));
    return m;
  }, [featureCatalog]);

  const filteredPlans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return plans.filter((p) => {
      if (filter === 'active' && !p.active) return false;
      if (filter === 'hidden' && p.active) return false;
      if (!q) return true;
      return `${p.name} ${p.badge} ${p.description} ${p.perks.join(' ')}`.toLowerCase().includes(q);
    });
  }, [plans, filter, query]);

  const stats = useMemo(() => {
    const activeCount = plans.filter((p) => p.active).length;
    const withPlatformAi = plans.filter((p) => p.active && (p.features || []).includes('platform_ai')).length;
    const paidUzs = plans.filter((p) => p.active && p.currency === 'UZS' && p.billingPeriod === 'monthly' && p.price > 0);
    const avgUzs = paidUzs.length > 0 ? Math.round(paidUzs.reduce((s, p) => s + p.price, 0) / paidUzs.length) : 0;
    return {
      total: plans.length,
      activeCount,
      hiddenCount: plans.length - activeCount,
      withPlatformAi,
      avgUzs,
    };
  }, [plans]);

  const simPlan = useMemo(() => {
    const paid = plans.filter((p) => p.price > 0 && p.billingPeriod === 'monthly');
    return paid.find((p) => p.id === simPlanId) || paid.find((p) => p.highlight) || paid[0] || null;
  }, [plans, simPlanId]);

  const toggleFeature = (key: string) => {
    setForm((f) => {
      const exists = f.features.includes(key);
      const next = exists ? f.features.filter((k) => k !== key) : [...f.features, key];
      return {
        ...f,
        features: next,
        aiDailyLimit: key === 'platform_ai' && !exists && Number(f.aiDailyLimit || 0) <= 0 ? '200' : f.aiDailyLimit,
      };
    });
  };

  const openCreateForm = () => {
    hapticImpact('light');
    setForm(emptyForm(plans.reduce((m, p) => Math.max(m, p.sortOrder), 0) + 1));
    setFormOpen(true);
  };

  const openEditForm = (p: PlatformPlan) => {
    hapticImpact('light');
    setForm(planToForm(p));
    setFormOpen(true);
  };

  const applyIdeaToForm = (idea: AdminPlanIdea) => {
    hapticImpact('light');
    const nextSort = plans.reduce((m, p) => Math.max(m, p.sortOrder), 0) + 1;
    setForm({
      name: idea.preset.name,
      emoji: idea.preset.emoji,
      badge: idea.preset.badge,
      description: idea.preset.description,
      price: String(idea.preset.price),
      oldPrice: idea.preset.oldPrice > 0 ? String(idea.preset.oldPrice) : '',
      currency: idea.preset.currency,
      billingPeriod: idea.preset.billingPeriod,
      annualDiscountPct: String(idea.preset.annualDiscountPct),
      maxBots: String(idea.preset.maxBots),
      maxSubscribers: String(idea.preset.maxSubscribers),
      aiDailyLimit: String(idea.preset.aiDailyLimit ?? 0),
      features: idea.preset.features || [],
      perksText: idea.preset.perks.join('\n'),
      highlight: idea.preset.highlight,
      active: true,
      ctaLabel: idea.preset.ctaLabel,
      ctaUrl: '',
      sortOrder: String(nextSort),
    });
    setFormOpen(true);
  };

  const quickAddIdea = async (idea: AdminPlanIdea) => {
    setBusyId(idea.id);
    try {
      const res = await fetch('/api/admin/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ ...idea.preset, active: true }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        plans?: PlatformPlan[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.plans) {
        onNotify(json?.error || 'Tarif qo‘shib bo‘lmadi.');
        return;
      }
      onPlansChange(json.plans);
      playMagicSfx('reveal');
      hapticSuccess();
      onNotify(`«${idea.preset.name}» tarifi qo‘shildi!`);
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      onNotify('Tarif nomini kiriting (kamida 2 belgi).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        emoji: form.emoji.trim() || '💎',
        badge: form.badge.trim(),
        description: form.description.trim(),
        price: form.billingPeriod === 'free' ? 0 : Number(form.price || 0),
        oldPrice: form.billingPeriod === 'free' ? 0 : Number(form.oldPrice || 0),
        currency: form.currency,
        billingPeriod: form.billingPeriod,
        annualDiscountPct: Number(form.annualDiscountPct || 0),
        maxBots: Number(form.maxBots || 1),
        maxSubscribers: Number(form.maxSubscribers || 1000),
        aiDailyLimit: form.features.includes('platform_ai') ? Number(form.aiDailyLimit || 0) : 0,
        features: form.features,
        perks: form.perksText
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
        highlight: form.highlight,
        active: form.active,
        ctaLabel: form.ctaLabel.trim() || 'Tanlash',
        ctaUrl: form.ctaUrl.trim(),
        sortOrder: Number(form.sortOrder || 1),
      };

      const isEdit = Boolean(form.id);
      const url = isEdit
        ? `/api/admin/plans/${encodeURIComponent(form.id!)}`
        : '/api/admin/plans';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        plans?: PlatformPlan[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.plans) {
        onNotify(json?.error || 'Tarifni saqlashda xatolik.');
        return;
      }
      onPlansChange(json.plans);
      setFormOpen(false);
      playMagicSfx(isEdit ? 'spark' : 'reveal');
      hapticSuccess();
      onNotify(isEdit ? 'Tarif yangilandi!' : 'Yangi tarif yaratildi!');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setSaving(false);
    }
  };

  const patchPlan = async (id: string, patch: Partial<PlatformPlan>, msg: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/plans/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        plans?: PlatformPlan[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.plans) {
        onNotify(json?.error || 'Tarif yangilanmadi.');
        return;
      }
      onPlansChange(json.plans);
      playMagicSfx('spark');
      hapticSuccess();
      onNotify(msg);
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setBusyId(null);
    }
  };

  const duplicatePlan = async (p: PlatformPlan) => {
    setBusyId(p.id);
    try {
      const res = await fetch('/api/admin/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({
          ...p,
          id: undefined,
          name: `${p.name} (nusxa)`.slice(0, 60),
          highlight: false,
          active: false,
          sortOrder: p.sortOrder + 1,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        plans?: PlatformPlan[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.plans) {
        onNotify(json?.error || 'Nusxa olib bo‘lmadi.');
        return;
      }
      onPlansChange(json.plans);
      hapticSuccess();
      onNotify('Tarif nusxasi (yashirin holatda) yaratildi.');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setBusyId(null);
    }
  };

  const deletePlan = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/plans/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        plans?: PlatformPlan[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.plans) {
        onNotify(json?.error || 'Tarifni o‘chirib bo‘lmadi.');
        return;
      }
      onPlansChange(json.plans);
      setConfirmDeleteId(null);
      hapticSuccess();
      onNotify('Tarif bazadan o‘chirildi.');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setBusyId(null);
    }
  };

  const livePreviewPrice = form.billingPeriod === 'free' ? 0 : Math.max(0, Number(form.price || 0));
  const livePreviewOld = form.billingPeriod === 'free' ? 0 : Math.max(0, Number(form.oldPrice || 0));
  const livePreviewPerks = form.perksText
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);

  return (
    <div className="space-y-4">
      <div className="ft-surface rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-2">
            <Crown className="w-4 h-4 hp-accent-text" />
            Platforma tariflari boshqaruvi
          </h2>
          <p className="text-xs text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
            Har bir tarifdagi funksiyalarni belgilang (jumladan Admin AI API ruxsati va kunlik kvotasi), eski tariflarni o‘chiring — hammasi real ishlaydi!
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-bold whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Yangi tarif yaratish
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Jami tariflar', value: `${stats.total} ta` },
          { label: 'Faol tariflar', value: `${stats.activeCount} ta` },
          { label: 'Admin AI yoqilgan', value: `${stats.withPlatformAi} ta` },
          { label: 'O‘rtacha oylik narx', value: stats.avgUzs > 0 ? formatUZS(stats.avgUzs) : '—' },
        ].map((k) => (
          <div key={k.label} className="ft-surface rounded-2xl p-3.5">
            <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D]">{k.label}</div>
            <div className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] mt-0.5 truncate tabular-nums">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Form */}
      {formOpen && (
        <section className="ft-surface rounded-3xl p-5 border hp-accent-border space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-2">
              <Sparkles className="w-4 h-4 hp-accent-text" />
              {form.id ? 'Tarifni tahrirlash' : 'Yangi tarif yaratish'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.07] text-[#5A4E3E] dark:text-[#C5BCA8]"
              aria-label="Yopish"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveForm} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              {/* Name & Emoji */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Tarif nomi *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Masalan: Pro, AI Yordamchi, VIP"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-sm text-[#1C1610] dark:text-[#F4EFE4] outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Emoji
                  </label>
                  <input
                    type="text"
                    value={form.emoji}
                    onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-sm text-center text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, emoji: em }))}
                    className={`w-8 h-8 rounded-lg text-sm border ${
                      form.emoji === em
                        ? 'hp-accent-soft hp-accent-border'
                        : 'border-[var(--hp-border)] bg-white dark:bg-[#0D0B14]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              {/* Price, Old Price, Currency, Period */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Davr
                  </label>
                  <select
                    value={form.billingPeriod}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        billingPeriod: e.target.value as PlanBillingPeriod,
                        price: e.target.value === 'free' ? '0' : f.price,
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  >
                    <option value="free">Bepul</option>
                    <option value="monthly">Oylik</option>
                    <option value="yearly">Yillik</option>
                    <option value="once">Bir martalik</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Valyuta
                  </label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value as PlanCurrency }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  >
                    <option value="UZS">UZS (so‘m)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Narxi
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={form.currency === 'USD' ? '0.01' : '1000'}
                    disabled={form.billingPeriod === 'free'}
                    value={form.billingPeriod === 'free' ? '0' : form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Eski narxi
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={form.currency === 'USD' ? '0.01' : '1000'}
                    disabled={form.billingPeriod === 'free'}
                    value={form.billingPeriod === 'free' ? '' : form.oldPrice}
                    onChange={(e) => setForm((f) => ({ ...f, oldPrice: e.target.value }))}
                    placeholder="149000"
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Limits + AI Daily Limit */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Max botlar
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    value={form.maxBots}
                    onChange={(e) => setForm((f) => ({ ...f, maxBots: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Max obunachi
                  </label>
                  <input
                    type="number"
                    min="10"
                    value={form.maxSubscribers}
                    onChange={(e) => setForm((f) => ({ ...f, maxSubscribers: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Yillik chegirma %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="80"
                    disabled={form.billingPeriod !== 'monthly'}
                    value={form.annualDiscountPct}
                    onChange={(e) => setForm((f) => ({ ...f, annualDiscountPct: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Tartib #
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="999"
                    value={form.sortOrder}
                    onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
              </div>

              {/* REAL TOGGLEABLE PLAN FEATURES */}
              <div className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] border border-[var(--hp-border)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                      Tarifga kiruvchi funksiyalarni belgilang ({form.features.length}/{featureCatalog.length})
                    </div>
                    <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D]">
                      Bu belgilar serverda real tekshiriladi — «Admin AI API» ni yoqsangiz, mijoz o‘z kalitisiz foydalanadi.
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, features: ['miniapp'], aiDailyLimit: '0' }))}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-[10px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8]"
                    >
                      Bepul asosiy
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          features: [
                            'live_clock',
                            'personal_autoreply',
                            'platform_ai',
                            'ai_autoreply',
                            'miniapp',
                            'force_sub',
                            'payments',
                            'promocodes',
                            'broadcast',
                            'analytics',
                          ],
                          aiDailyLimit: '250',
                        }))
                      }
                      className="px-2 py-1 rounded-lg hp-accent-soft hp-accent-border border text-[10px] font-semibold hp-accent-text"
                    >
                      Pro + Admin AI
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          features: featureCatalog.map((x) => x.key),
                          aiDailyLimit: '2000',
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-semibold"
                    >
                      Barchasi (VIP)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {featureCatalog.map((feat) => {
                    const checked = form.features.includes(feat.key);
                    const isPlatformAi = feat.key === 'platform_ai';
                    return (
                      <label
                        key={feat.key}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? isPlatformAi
                              ? 'bg-emerald-500/12 border-emerald-500/40'
                              : 'hp-accent-soft hp-accent-border'
                            : 'bg-white dark:bg-[#0D0B14] border-[var(--hp-border)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFeature(feat.key)}
                          className="mt-0.5 accent-amber-500"
                        />
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-semibold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1">
                            <span>{feat.emoji}</span>
                            <span className="truncate">{feat.label}</span>
                          </div>
                          <div className="text-[10px] text-[#7D705C] dark:text-[#ABA18D] leading-snug">
                            {feat.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {form.features.includes('platform_ai') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hp-border)]">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      🧠 Kunlik Admin AI API kvotasi (1 foydalanuvchi / kun):
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={form.aiDailyLimit}
                      onChange={(e) => setForm((f) => ({ ...f, aiDailyLimit: e.target.value }))}
                      className="w-28 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0D0B14] border border-emerald-500/40 text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Badge & CTA */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Nishon (Badge)
                  </label>
                  <input
                    type="text"
                    value={form.badge}
                    onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Tugma matni
                  </label>
                  <input
                    type="text"
                    value={form.ctaLabel}
                    onChange={(e) => setForm((f) => ({ ...f, ctaLabel: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                    Telegram / To‘lov havola
                  </label>
                  <input
                    type="text"
                    value={form.ctaUrl}
                    onChange={(e) => setForm((f) => ({ ...f, ctaUrl: e.target.value }))}
                    placeholder="@admin"
                    className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {BADGE_CHOICES.map((b) => (
                  <button
                    key={b || 'none'}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, badge: b }))}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold border ${
                      form.badge === b
                        ? 'hp-accent-soft hp-accent-border hp-accent-text'
                        : 'border-[var(--hp-border)] text-[#6A5D4B] dark:text-[#ABA18D]'
                    }`}
                  >
                    {b || 'Nishonsiz'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Qisqa tavsif..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                />
                <textarea
                  rows={3}
                  value={form.perksText}
                  onChange={(e) => setForm((f) => ({ ...f, perksText: e.target.value }))}
                  placeholder="Qo‘shimcha imtiyoz matnlari (har qatorga 1 tadan)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.highlight}
                    onChange={(e) => setForm((f) => ({ ...f, highlight: e.target.checked }))}
                    className="accent-amber-500"
                  />
                  Tavsiya etilgan
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                    className="accent-emerald-500"
                  />
                  Saytda ko‘rinsin (Faol)
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl ft-btn-primary text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Saqlanmoqda...' : form.id ? 'O‘zgarishlarni saqlash' : 'Tarifni yaratish'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4]"
                >
                  Bekor
                </button>
              </div>
            </div>

            {/* Live Preview */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#7D705C] dark:text-[#ABA18D]">
                Jonli ko‘rinish
              </div>
              <div
                className={`rounded-2xl p-4 border space-y-3 ${
                  form.highlight
                    ? 'hp-accent-soft hp-accent-border'
                    : 'bg-white dark:bg-[#0D0B14] border-[var(--hp-border)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-base font-bold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                    {form.emoji || '💎'} {form.name || 'Tarif nomi'}
                  </div>
                  {form.badge && (
                    <span className="px-2 py-0.5 rounded-md hp-accent-soft hp-accent-text border hp-accent-border text-[10px] font-bold shrink-0">
                      {form.badge}
                    </span>
                  )}
                </div>
                <div>
                  {livePreviewOld > livePreviewPrice && (
                    <div className="text-[11px] font-mono line-through text-[#8A7D6A]">
                      {formatUZS(livePreviewOld, form.currency)}
                    </div>
                  )}
                  <div className="font-display text-xl font-bold text-[#1C1610] dark:text-[#F4EFE4] tabular-nums">
                    {formatPlanPrice(livePreviewPrice, form.currency, form.billingPeriod)}{' '}
                    {form.billingPeriod !== 'free' && (
                      <span className="text-[11px] font-sans font-normal text-[#7D705C] dark:text-[#ABA18D]">
                        {PERIOD_LABELS[form.billingPeriod]}
                      </span>
                    )}
                  </div>
                </div>
                {form.features.includes('platform_ai') && (
                  <div className="rounded-lg bg-emerald-500/12 border border-emerald-500/30 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    🧠 Admin AI API: {form.aiDailyLimit || 200} javob/kun
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  {form.features.slice(0, 6).map((k) => {
                    const def = featureMap.get(k);
                    return (
                      <span
                        key={k}
                        className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.07] text-[9.5px] text-[#3A3024] dark:text-[#E5DEC9]"
                      >
                        {def?.emoji} {def?.label.split(' ')[0] || k}
                      </span>
                    );
                  })}
                </div>
                <ul className="space-y-1">
                  {livePreviewPerks.map((perk, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-[11px] text-[#1C1610] dark:text-[#F4EFE4]">
                      <Check className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
                <div className="w-full py-2 rounded-xl ft-btn-primary text-xs font-bold text-center">
                  {form.ctaLabel || 'Tanlash'}
                </div>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Barchasi (${stats.total})` },
              { id: 'active', label: `Faol (${stats.activeCount})` },
              { id: 'hidden', label: `Yashirin (${stats.hiddenCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                filter === f.id
                  ? 'hp-accent-soft hp-accent-border hp-accent-text'
                  : 'border-[var(--hp-border)] bg-white dark:bg-[#13101B] text-[#6A5D4B] dark:text-[#ABA18D]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-[#8A7D6A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tarif qidirish..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#13101B] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
            />
          </div>
          <div className="inline-flex rounded-xl p-0.5 bg-black/[0.06] dark:bg-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => setPreviewBilling('monthly')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold ${
                previewBilling === 'monthly'
                  ? 'bg-white dark:bg-[#13101B] text-[#1C1610] dark:text-[#F4EFE4]'
                  : 'text-[#7D705C] dark:text-[#ABA18D]'
              }`}
            >
              Oylik
            </button>
            <button
              type="button"
              onClick={() => setPreviewBilling('yearly')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold ${
                previewBilling === 'yearly'
                  ? 'bg-amber-500 text-white'
                  : 'text-[#7D705C] dark:text-[#ABA18D]'
              }`}
            >
              Yillik
            </button>
          </div>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filteredPlans.map((p) => {
          const isYearlyView = previewBilling === 'yearly' && p.billingPeriod === 'monthly' && p.annualDiscountPct > 0;
          const shownPrice = isYearlyView ? computeYearlyTotal(p.price, p.annualDiscountPct, p.currency) : p.price;
          const discountPct = computeDiscountPct(p.price, p.oldPrice);
          const busy = busyId === p.id;
          const confirmingDelete = confirmDeleteId === p.id;
          const pFeatures = p.features || [];

          return (
            <div
              key={p.id}
              className={`ft-surface rounded-2xl p-4 flex flex-col justify-between gap-3.5 border ${
                p.highlight ? 'hp-accent-border' : 'border-[var(--hp-border)]'
              } ${!p.active ? 'opacity-75' : ''}`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5 flex-wrap">
                      <span>{p.emoji}</span>
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {p.badge && (
                        <span className="px-2 py-0.5 rounded-md hp-accent-soft hp-accent-text text-[10px] font-bold">
                          {p.badge}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          p.active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {p.active ? 'Faol' : 'Yashirin'}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[#8A7D6A]">#{p.sortOrder}</span>
                </div>

                <div>
                  {!isYearlyView && discountPct > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] font-mono">
                      <span className="line-through text-[#8A7D6A]">{formatUZS(p.oldPrice, p.currency)}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">−{discountPct}%</span>
                    </div>
                  )}
                  <div className="font-display text-xl font-bold text-[#1C1610] dark:text-[#F4EFE4] tabular-nums">
                    {formatPlanPrice(shownPrice, p.currency, p.billingPeriod)}{' '}
                    {p.billingPeriod !== 'free' && (
                      <span className="text-[11px] font-sans font-normal text-[#7D705C] dark:text-[#ABA18D]">
                        {isYearlyView ? `/ yil (−${p.annualDiscountPct}%)` : PERIOD_LABELS[p.billingPeriod]}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-[11px] font-mono text-[#6A5D4B] dark:text-[#ABA18D] flex flex-wrap gap-x-3 gap-y-1">
                  <span>{p.maxBots} ta bot</span>
                  <span>{p.maxSubscribers.toLocaleString('ru-RU')} obunachi</span>
                </div>

                {pFeatures.includes('platform_ai') && (
                  <div className="rounded-lg bg-emerald-500/12 border border-emerald-500/30 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    🧠 Admin AI API: {p.aiDailyLimit || 200} ta/kun
                  </div>
                )}

                {pFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {pFeatures.slice(0, 7).map((k) => {
                      const def = featureMap.get(k);
                      return (
                        <span
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-black/[0.04] dark:bg-white/[0.06] text-[10px] text-[#3A3024] dark:text-[#E5DEC9]"
                          title={def?.label}
                        >
                          {def?.emoji} {def?.label.split(' ')[0] || k}
                        </span>
                      );
                    })}
                    {pFeatures.length > 7 && (
                      <span className="text-[10px] text-[#8A7D6A]">+{pFeatures.length - 7}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--hp-border)] flex flex-wrap items-center justify-between gap-1.5">
                {confirmingDelete ? (
                  <div className="w-full flex items-center justify-between gap-2 bg-rose-500/10 border border-rose-500/25 rounded-xl px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                      Butunlay o‘chirilsinmi?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deletePlan(p.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold"
                      >
                        Ha
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-black/[0.08] dark:bg-white/[0.1] text-[10.5px] font-semibold text-[#1C1610] dark:text-[#F4EFE4]"
                      >
                        Yo‘q
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(p)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[11px] font-semibold text-[#1C1610] dark:text-[#F4EFE4]"
                      >
                        <Pencil className="w-3 h-3" />
                        Tahrir
                      </button>
                      <button
                        type="button"
                        onClick={() => void duplicatePlan(p)}
                        disabled={busy}
                        title="Nusxa olish"
                        className="w-7 h-7 rounded-lg flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.07] text-[#5A4E3E] dark:text-[#C5BCA8]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void patchPlan(p.id, { active: !p.active }, p.active ? 'Tarif yashirildi.' : 'Tarif faollashtirildi!')
                        }
                        disabled={busy}
                        title={p.active ? 'Yashirish' : 'Ko‘rsatish'}
                        className="w-7 h-7 rounded-lg flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.07] text-[#5A4E3E] dark:text-[#C5BCA8]"
                      >
                        {p.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void patchPlan(
                            p.id,
                            { highlight: !p.highlight },
                            p.highlight ? 'Tavsiya olib tashlandi.' : 'Tavsiya etildi!',
                          )
                        }
                        disabled={busy}
                        title="Tavsiya etilgan"
                        className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                          p.highlight
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#5A4E3E] dark:text-[#C5BCA8]'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      disabled={busy}
                      title="O‘chirish"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-500/15"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Revenue Simulator */}
      {simPlan && (
        <section className="ft-surface rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1C1610] dark:text-[#F4EFE4]">
              <Calculator className="w-4 h-4 hp-accent-text" />
              Daromad kalkulyatori
            </div>
            <select
              value={simPlan.id}
              onChange={(e) => setSimPlanId(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
            >
              {plans
                .filter((p) => p.price > 0 && p.billingPeriod === 'monthly')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.name} — {formatUZS(p.price, p.currency)}/oy
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6A5D4B] dark:text-[#ABA18D]">
                <span>Faol to‘lovchi mijozlar soni</span>
                <span className="font-mono font-bold text-[#1C1610] dark:text-[#F4EFE4]">{simCustomers} ta</span>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                step={5}
                value={simCustomers}
                onChange={(e) => setSimCustomers(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            <div className="rounded-2xl hp-accent-soft border hp-accent-border p-3 text-center">
              <div className="text-[10.5px] text-[#6A5D4B] dark:text-[#ABA18D]">Taxminiy oylik tushum</div>
              <div className="font-display text-lg font-bold hp-accent-text tabular-nums">
                {formatUZS(simPlan.price * simCustomers, simPlan.currency)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Smart Plan Ideas */}
      <section className="ft-surface rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h3 className="font-display text-base font-bold text-[#1C1610] dark:text-[#F4EFE4]">
              Tarif yaratish uchun tayyor g‘oyalar ({ideas.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowIdeas((s) => !s)}
            className="text-xs font-semibold hp-accent-text"
          >
            {showIdeas ? 'Yig‘ish' : 'Ochish'}
          </button>
        </div>

        {showIdeas && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ideas.map((idea) => {
              const busy = busyId === idea.id;
              return (
                <div
                  key={idea.id}
                  className="rounded-2xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                        {idea.preset.emoji} {idea.title}
                      </div>
                      <span className="text-[10px] font-mono font-semibold hp-accent-text shrink-0">
                        {formatUZS(idea.preset.price, idea.preset.currency)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6A5D4B] dark:text-[#ABA18D] leading-relaxed">
                      {idea.strategy}
                    </p>
                    {(idea.preset.features || []).includes('platform_ai') && (
                      <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        🧠 Admin AI: {idea.preset.aiDailyLimit || 100} javob/kun
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void quickAddIdea(idea)}
                      className="flex-1 py-1.5 rounded-lg ft-btn-primary text-[11px] font-bold disabled:opacity-50"
                    >
                      {busy ? 'Qo‘shilmoqda...' : '1 bosishda qo‘shish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyIdeaToForm(idea)}
                      className="px-2.5 py-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] text-[11px] font-semibold text-[#1C1610] dark:text-[#F4EFE4]"
                    >
                      Moslash
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
