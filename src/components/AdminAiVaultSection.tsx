import {
  Bot,
  CheckCircle2,
  Cpu,
  KeyRound,
  Lightbulb,
  Loader2,
  Power,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AI_PROVIDERS_UI,
  detectProviderFromKeyClient,
  getProviderLabel,
  type AiProviderId,
} from '../data/aiAutoReply';
import { playMagicSfx } from '../lib/magicAudio';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import type { PlatformPlan } from './AdminPlansSection';

export interface AdminAiPoolStatus {
  configured: boolean;
  enabled: boolean;
  provider: string;
  model: string;
  customBaseUrl: string;
  apiKeyMasked: string;
  defaultDailyQuota: number;
  totalCalls: number;
  lastError: string;
  updatedAtMs: number;
}

export interface UserPlanAssignment {
  userId: string;
  planId: string;
  note: string;
  assignedAtMs: number;
  expiresAtMs: number;
}

interface AdminAiVaultSectionProps {
  aiPool: AdminAiPoolStatus;
  plans: PlatformPlan[];
  assignments: UserPlanAssignment[];
  knownSubscribers: Array<{ telegramUserId: number; firstName: string; username: string }>;
  onAiPoolChange: (next: AdminAiPoolStatus) => void;
  onAssignmentsChange: (next: UserPlanAssignment[]) => void;
  onNotify: (msg: string) => void;
}

const AI_MONETIZATION_IDEAS = [
  {
    title: '«API kalit kerak emas» reklama ustunligi',
    body: 'Ko‘pchilik foydalanuvchilar Gemini/OpenAI kalitini olishga qiynaladi. Admin AI API ulangan tarifni 2–3x osonroq sotish mumkin!',
  },
  {
    title: 'Kunlik kvota bilan xarajatlarni himoyalang',
    body: 'Start — 0/kun, Pro — 250/kun, VIP — 2 000/kun qilib belgilang: byudjetingiz doim nazorat ostida turadi.',
  },
  {
    title: 'Tez va arzon model tanlang',
    body: 'Asosiy umumiy AI sifatida tez va tejamkor model (masalan Gemini Flash yoki Groq Llama / DeepSeek) qo‘ysangiz, minglab javob juda arzon tushadi.',
  },
  {
    title: '7 kunlik AI sinov taklifi',
    body: 'Yangi mijozga «Mijoz tariflari» bo‘limidan 7 kunlik Sinov tarifini bering — natijani ko‘rgach oylik obunaga o‘tadi.',
  },
];

function formatExpiry(ms: number): string {
  if (!ms || ms <= 0) return 'Umrbod';
  const diffDays = Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000));
  const dateStr = new Date(ms).toLocaleDateString('uz-UZ');
  if (diffDays <= 0) return `Tugagan (${dateStr})`;
  return `${dateStr} (${diffDays} kun qoldi)`;
}

export function AdminAiVaultSection({
  aiPool,
  plans,
  assignments,
  knownSubscribers,
  onAiPoolChange,
  onAssignmentsChange,
  onNotify,
}: AdminAiVaultSectionProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [provider, setProvider] = useState(aiPool.provider || 'auto');
  const [model, setModel] = useState(aiPool.model || '');
  const [customBaseUrl, setCustomBaseUrl] = useState(aiPool.customBaseUrl || '');
  const [defaultQuota, setDefaultQuota] = useState(String(aiPool.defaultDailyQuota || 200));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('Assalomu alaykum, BotUsta tariflari haqida qisqa javob bering.');
  const [testReply, setTestReply] = useState('');
  const [testMeta, setTestMeta] = useState('');

  // Assign plan to user form
  const [assignUserId, setAssignUserId] = useState('');
  const [assignPlanId, setAssignPlanId] = useState(plans.find((p) => p.price > 0)?.id || plans[0]?.id || '');
  const [assignDays, setAssignDays] = useState('30');
  const [assignNote, setAssignNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const detectedProvider = useMemo(
    () => detectProviderFromKeyClient(apiKeyInput, provider as Parameters<typeof detectProviderFromKeyClient>[1]),
    [apiKeyInput, provider],
  );

  const activeProviderSpec = useMemo(
    () =>
      AI_PROVIDERS_UI.find((p) => p.id === (detectedProvider === 'auto' ? provider : detectedProvider)) ||
      AI_PROVIDERS_UI[0],
    [detectedProvider, provider],
  );

  const uniqueSubscribers = useMemo(() => {
    const seen = new Set<number>();
    return knownSubscribers
      .filter((s) => {
        if (!s.telegramUserId || seen.has(s.telegramUserId)) return false;
        seen.add(s.telegramUserId);
        return true;
      })
      .slice(0, 8);
  }, [knownSubscribers]);

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim() && !aiPool.configured) {
      onNotify('Avval AI API kalitini kiriting.');
      return;
    }
    setSaving(true);
    setTestReply('');
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({
          apiKey: apiKeyInput.trim() || undefined,
          provider,
          model: model.trim(),
          customBaseUrl: customBaseUrl.trim(),
          defaultDailyQuota: Number(defaultQuota || 200),
          enabled: true,
          verify: Boolean(apiKeyInput.trim()),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        aiPool?: AdminAiPoolStatus;
        testReply?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.aiPool) {
        onNotify(json?.error || 'AI kalitini saqlab bo‘lmadi.');
        return;
      }
      onAiPoolChange(json.aiPool);
      setProvider(json.aiPool.provider);
      setModel(json.aiPool.model);
      setApiKeyInput('');
      if (json.testReply) {
        setTestReply(json.testReply);
        setTestMeta(`${getProviderLabel(json.aiPool.provider as AiProviderId)} · ${json.aiPool.model}`);
      }
      playMagicSfx('reveal');
      hapticSuccess();
      onNotify('Admin AI API shifrlanib saqlandi va tarifli foydalanuvchilarga ulandi!');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ enabled: !aiPool.enabled, verify: false }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        aiPool?: AdminAiPoolStatus;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.aiPool) {
        onNotify(json?.error || 'Holatni o‘zgartirib bo‘lmadi.');
        return;
      }
      onAiPoolChange(json.aiPool);
      hapticSuccess();
      onNotify(json.aiPool.enabled ? 'Admin AI API yoqildi!' : 'Admin AI API to‘xtatildi.');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestReply('');
    try {
      const res = await fetch('/api/admin/ai-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({
          apiKey: apiKeyInput.trim() || undefined,
          provider,
          model: model.trim(),
          customBaseUrl: customBaseUrl.trim(),
          message: testMessage.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        provider?: string;
        model?: string;
        latencyMs?: number;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        onNotify(json?.error || 'AI sinovida xatolik.');
        return;
      }
      setTestReply(json.reply || '');
      setTestMeta(`${getProviderLabel((json.provider || 'auto') as AiProviderId)} · ${json.model || ''} · ${json.latencyMs || 0} ms`);
      hapticSuccess();
    } catch {
      onNotify('Server xatosi.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; aiPool?: AdminAiPoolStatus } | null;
      if (json?.ok && json.aiPool) {
        onAiPoolChange(json.aiPool);
        setApiKeyInput('');
        setTestReply('');
        onNotify('Admin AI kaliti serverdan o‘chirildi.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAssignUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId.trim() || !assignPlanId) return;
    setAssigning(true);
    try {
      const res = await fetch('/api/admin/user-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({
          userId: assignUserId.trim(),
          planId: assignPlanId,
          days: Number(assignDays),
          note: assignNote.trim(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        assignments?: UserPlanAssignment[];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.assignments) {
        onNotify(json?.error || 'Tarif biriktirib bo‘lmadi.');
        return;
      }
      onAssignmentsChange(json.assignments);
      setAssignUserId('');
      setAssignNote('');
      playMagicSfx('quest');
      hapticSuccess();
      onNotify('Foydalanuvchiga tarif biriktirildi!');
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRevoke = async (userId: string) => {
    try {
      const res = await fetch(`/api/admin/user-plans/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        assignments?: UserPlanAssignment[];
      } | null;
      if (json?.ok && json.assignments) {
        onAssignmentsChange(json.assignments);
        onNotify('Foydalanuvchi tarifi bekor qilindi.');
      }
    } catch {
      onNotify('Server xatosi.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Admin AI Key Vault */}
      <section className="ft-surface rounded-3xl p-5 space-y-4 border hp-accent-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono hp-accent-text uppercase tracking-wider">
              <Cpu className="w-3.5 h-3.5" />
              Umumiy AI API Ombori · AES-256 Shifrlangan
            </div>
            <h2 className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4] mt-0.5">
              Admin AI Avto-javob API
            </h2>
            <p className="text-xs text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
              Bu yerga bir marta AI API kalitini qo‘ysangiz, tarifida <b>«Admin AI API dan foydalanish»</b> yoqilgan barcha foydalanuvchilar o‘z kalitisiz foydalana oladi!
            </p>
          </div>
          {aiPool.configured && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleEnabled()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shrink-0 ${
                aiPool.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-black/[0.08] dark:bg-white/[0.1] text-[#1C1610] dark:text-[#F4EFE4]'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {aiPool.enabled ? 'YOQIQ ✅' : 'O‘CHIQ — Yoqish'}
            </button>
          )}
        </div>

        {/* Current Status Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              label: 'Holati',
              value: aiPool.enabled ? 'Faol ✅' : aiPool.configured ? 'To‘xtatilgan' : 'Ulanmagan',
            },
            {
              label: 'Provayder / Kalit',
              value: aiPool.configured ? `${getProviderLabel(aiPool.provider as AiProviderId)} · ${aiPool.apiKeyMasked}` : '—',
            },
            {
              label: 'Jami javoblar',
              value: `${aiPool.totalCalls} ta`,
            },
            {
              label: 'Standart kunlik kvota',
              value: `${aiPool.defaultDailyQuota} ta/kun`,
            },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] p-3">
              <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D]">{k.label}</div>
              <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4] mt-0.5 truncate font-mono">
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {aiPool.lastError && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/25 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            Oxirgi xatolik: {aiPool.lastError}
          </div>
        )}

        <form onSubmit={handleSaveAi} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                AI API Kalit {aiPool.configured ? '(yangilash uchun kiriting)' : '*'}
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-[#8A7D6A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={aiPool.configured ? aiPool.apiKeyMasked : 'AIza... / sk-... / gsk-... / sk-or-...'}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                Provayder (avto aniqlaydi)
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
              >
                <option value="auto">Avto aniqlash ({detectedProvider === 'auto' ? 'barchasi' : getProviderLabel(detectedProvider)})</option>
                {AI_PROVIDERS_UI.filter((p) => p.id !== 'auto').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                Model (ixtiyoriy)
              </label>
              <input
                type="text"
                value={model}
                list="admin-ai-models"
                onChange={(e) => setModel(e.target.value)}
                placeholder={activeProviderSpec.models[0] || 'gemini-2.5-flash'}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
              />
              <datalist id="admin-ai-models">
                {activeProviderSpec.models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                Standart kunlik kvota (1 foydalanuvchiga)
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                value={defaultQuota}
                onChange={(e) => setDefaultQuota(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
              />
            </div>
            {provider === 'custom' && (
              <div>
                <label className="text-[11px] font-semibold text-[#5A4E3E] dark:text-[#C5BCA8] block mb-1">
                  Custom HTTPS Base URL
                </label>
                <input
                  type="url"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-bold disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              {apiKeyInput.trim() ? 'Tekshirish va ulash' : 'Sozlamalarni saqlash'}
            </button>
            {aiPool.configured && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-300 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Kalitni o‘chirish
              </button>
            )}
          </div>
        </form>

        {/* Live AI Test */}
        <div className="pt-3 border-t border-[var(--hp-border)] space-y-2">
          <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 hp-accent-text" />
            Admin AI ni jonli sinash
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
            />
            <button
              type="button"
              disabled={testing || (!aiPool.configured && !apiKeyInput.trim())}
              onClick={() => void handleTest()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl hp-accent-soft hp-accent-text border hp-accent-border text-xs font-bold disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Sinash
            </button>
          </div>
          {testReply && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 space-y-1">
              <div className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {testMeta}
              </div>
              <div className="text-xs text-[#1C1610] dark:text-[#F4EFE4] leading-relaxed">{testReply}</div>
            </div>
          )}
        </div>
      </section>

      {/* Assign Plans to Telegram Users */}
      <section className="ft-surface rounded-3xl p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-2">
            <UserPlus className="w-4 h-4 hp-accent-text" />
            Foydalanuvchiga tarif biriktirish ({assignments.length})
          </h3>
          <p className="text-xs text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
            To‘lov qilgan mijozning Telegram ID raqamiga istalgan tarifni yoqing — u darhol shu tarifdagi funksiyalar va Admin AI kvotasidan foydalanadi.
          </p>
        </div>

        <form onSubmit={handleAssignUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={assignUserId}
            onChange={(e) => setAssignUserId(e.target.value)}
            placeholder="Telegram ID (masalan: 123456789)"
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs font-mono text-[#1C1610] dark:text-[#F4EFE4] outline-none"
          />
          <select
            value={assignPlanId}
            onChange={(e) => setAssignPlanId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.emoji} {p.name}
              </option>
            ))}
          </select>
          <select
            value={assignDays}
            onChange={(e) => setAssignDays(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
          >
            <option value="7">7 kun (Sinov)</option>
            <option value="30">30 kun (1 oy)</option>
            <option value="90">90 kun (3 oy)</option>
            <option value="365">365 kun (1 yil)</option>
            <option value="0">Umrbod (Cheksiz)</option>
          </select>
          <input
            type="text"
            value={assignNote}
            onChange={(e) => setAssignNote(e.target.value)}
            placeholder="Izoh (masalan: Click orqali)"
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] text-xs text-[#1C1610] dark:text-[#F4EFE4] outline-none"
          />
          <button
            type="submit"
            disabled={assigning || !assignUserId.trim() || !assignPlanId}
            className="px-4 py-2 rounded-xl ft-btn-primary text-xs font-bold disabled:opacity-50"
          >
            {assigning ? 'Saqlanmoqda...' : 'Biriktirish'}
          </button>
        </form>

        {uniqueSubscribers.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D]">Tezkor tanlash (obunachilardan):</div>
            <div className="flex flex-wrap gap-1.5">
              {uniqueSubscribers.map((sub) => (
                <button
                  key={sub.telegramUserId}
                  type="button"
                  onClick={() => {
                    hapticImpact('light');
                    setAssignUserId(String(sub.telegramUserId));
                    setAssignNote(sub.username ? `@${sub.username}` : sub.firstName);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-[10.5px] font-mono text-[#1C1610] dark:text-[#F4EFE4] hover:hp-accent-soft"
                >
                  {sub.firstName} · {sub.telegramUserId}
                </button>
              ))}
            </div>
          </div>
        )}

        {assignments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--hp-border)] p-4 text-xs text-[#7D705C] dark:text-[#ABA18D]">
            Hozircha biriktirilgan pullik mijozlar yo‘q. Barcha foydalanuvchilar standart Bepul tarifda ishlayapti.
          </div>
        ) : (
          <div className="space-y-2">
            {assignments.map((a) => {
              const plan = plans.find((p) => p.id === a.planId);
              return (
                <div
                  key={a.userId}
                  className="rounded-2xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono">ID: {a.userId}</span>
                      <span className="px-2 py-0.5 rounded-md hp-accent-soft hp-accent-text text-[10px]">
                        {plan ? `${plan.emoji} ${plan.name}` : a.planId}
                      </span>
                      {a.note && <span className="text-[10.5px] font-normal text-[#7D705C]">({a.note})</span>}
                    </div>
                    <div className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D] mt-0.5">
                      Muddat: {formatExpiry(a.expiresAtMs)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevoke(a.userId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-300 text-[10.5px] font-semibold"
                  >
                    <Trash2 className="w-3 h-3" />
                    Bekor
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* AI Monetization Ideas */}
      <section className="ft-surface rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1C1610] dark:text-[#F4EFE4]">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          Admin AI API orqali ko‘proq daromad qilish g‘oyalari
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {AI_MONETIZATION_IDEAS.map((idea) => (
            <div
              key={idea.title}
              className="rounded-2xl bg-white dark:bg-[#0D0B14] border border-[var(--hp-border)] p-3.5 space-y-1"
            >
              <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 hp-accent-text shrink-0" />
                {idea.title}
              </div>
              <p className="text-[11px] text-[#6A5D4B] dark:text-[#ABA18D] leading-relaxed">{idea.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
