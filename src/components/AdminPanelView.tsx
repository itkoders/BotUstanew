import {
  Bot,
  CheckCircle2,
  Cpu,
  CreditCard,
  Crown,
  Database,
  Lightbulb,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatUZS } from '../lib/format';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import {
  AdminAiVaultSection,
  type AdminAiPoolStatus,
  type UserPlanAssignment,
} from './AdminAiVaultSection';
import {
  AdminPlansSection,
  type AdminPlanIdea,
  type PlanFeatureDef,
  type PlatformPlan,
} from './AdminPlansSection';

interface AdminOverviewData {
  ok: boolean;
  dbHealth: {
    ok: boolean;
    mode: 'postgres' | 'memory';
    configured: boolean;
    message: string;
    counts: { bots: number; orders: number; subscribers: number };
  };
  officialBot: {
    configured: boolean;
    running: boolean;
    mode: string;
    username: string;
  };
  adminIdsCount: number;
  forceSub: {
    enabled: boolean;
    channels: string[];
    updatedAtMs: number;
  };
  stats: {
    activeLiveBots: number;
    storedBots: number;
    totalOrders: number;
    pendingOrders: number;
    totalSubscribers: number;
    officialSubscribers: number;
    revenueTotal: number;
    activePlans?: number;
  };
  bots: Array<{
    botId: string;
    name: string;
    username: string;
    templateId: string;
    forceSubEnabled: boolean;
    forceSubChannels: string[];
    updatedAtMs: number;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    botName: string;
    customerName: string;
    customerPhone: string;
    itemsSummary: string;
    total: number;
    currency: string;
    status: 'new' | 'confirmed' | 'shipping' | 'done' | 'cancelled';
    createdAtMs: number;
  }>;
  subscribers: Array<{
    botId: string;
    telegramUserId: number;
    firstName: string;
    username: string;
    messageCount: number;
    lastSeenAtMs: number;
  }>;
  plans?: PlatformPlan[];
  planIdeas?: AdminPlanIdea[];
  featureCatalog?: PlanFeatureDef[];
  aiPool?: AdminAiPoolStatus;
  userAssignments?: UserPlanAssignment[];
  ideas: Array<{ id: string; title: string; body: string }>;
}

const STATUS_LABELS: Record<string, string> = {
  new: 'Yangi',
  confirmed: 'Tasdiqlangan',
  shipping: 'Yetkazishda',
  done: 'Yakunlangan',
  cancelled: 'Bekor',
};

export function AdminPanelView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'overview' | 'plans' | 'ai' | 'forcesub' | 'bots' | 'orders' | 'broadcast'>('overview');

  const [newChannel, setNewChannel] = useState('');
  const [savingFsub, setSavingFsub] = useState(false);

  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/overview', { credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as (AdminOverviewData & { error?: string }) | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error || 'Admin panel ma’lumotlarini yuklab bo‘lmadi.');
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const saveForceSub = async (enabled: boolean, channels: string[], msg: string) => {
    setSavingFsub(true);
    try {
      const res = await fetch('/api/admin/force-sub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ enabled, channels }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        forceSub?: AdminOverviewData['forceSub'];
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.forceSub) {
        onNotify(json?.error || 'Majburiy obunani saqlashda xatolik.');
        return;
      }
      setData((prev) => (prev ? { ...prev, forceSub: json.forceSub! } : prev));
      hapticSuccess();
      onNotify(msg);
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setSavingFsub(false);
    }
  };

  const handleAddOfficialChannel = async () => {
    if (!data || !newChannel.trim()) return;
    const updated = [...data.forceSub.channels, newChannel.trim()];
    setNewChannel('');
    await saveForceSub(true, updated, 'Rasmiy bot majburiy kanali qo‘shildi!');
  };

  const handleRemoveOfficialChannel = async (ch: string) => {
    if (!data) return;
    const remaining = data.forceSub.channels.filter((c) => c !== ch);
    await saveForceSub(
      remaining.length > 0 ? data.forceSub.enabled : false,
      remaining,
      'Kanal olib tashlandi.',
    );
  };

  const updateOrder = async (
    orderId: string,
    status: 'confirmed' | 'shipping' | 'done' | 'cancelled',
  ) => {
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ status }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        onNotify(json?.error || 'Holat yangilanmadi.');
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
            }
          : prev,
      );
      hapticSuccess();
      onNotify(`Buyurtma holati: ${STATUS_LABELS[status]}`);
    } catch {
      onNotify('Server xatosi.');
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (broadcastMsg.trim().length < 2) return;
    setBroadcasting(true);
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ message: broadcastMsg.trim() }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        result?: { total: number; sent: number; failed: number };
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.result) {
        onNotify(json?.error || 'Xabar yuborib bo‘lmadi.');
        return;
      }
      setBroadcastMsg('');
      hapticSuccess();
      onNotify(`Yuborildi: ${json.result.sent}/${json.result.total} (Xato: ${json.result.failed})`);
    } catch {
      onNotify('Server bilan aloqa xatosi.');
    } finally {
      setBroadcasting(false);
    }
  };

  if (loading) {
    return (
      <div className="ft-surface rounded-3xl p-10 text-center space-y-2">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0284C7] mx-auto" />
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Admin panel yuklanmoqda...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ft-surface rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-500 font-bold">
          <ShieldCheck className="w-5 h-5" />
          Ruxsat cheklangan
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{error || 'Faqat BotUsta egasiga ochiq.'}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-4 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-semibold"
        >
          Qayta urinish
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-500">
            <Crown className="w-3.5 h-3.5" />
            Faqat Egasi · Server Himoyalangan
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white mt-0.5">
            BotUsta Admin Panel
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Rasmiy bot majburiy obunasi, barcha botlar, buyurtmalar va obunachilarga xabar yuborish markazi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0D131D] border border-slate-900/[0.1] dark:border-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-100 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Yangilash
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#13101B] border border-[var(--hp-border)]">
        {(
          [
            { id: 'overview', label: 'Umumiy', icon: Database },
            { id: 'plans', label: `Tariflar (${(data.plans || []).length})`, icon: CreditCard },
            { id: 'ai', label: data.aiPool?.enabled ? 'AI API ✅' : 'AI API', icon: Cpu },
            { id: 'forcesub', label: 'Obuna', icon: Users },
            { id: 'bots', label: `Botlar (${data.bots.length})`, icon: Bot },
            { id: 'orders', label: `Buyurtma (${data.orders.length})`, icon: ShoppingBag },
            { id: 'broadcast', label: 'Rassilka', icon: Send },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                hapticImpact('light');
                setTab(t.id);
              }}
              className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                active
                  ? 'ft-btn-primary'
                  : 'text-[#5A4E3E] dark:text-[#C5BCA8] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Saqlangan botlar', value: `${data.stats.storedBots} ta` },
              { label: 'Faol jonli botlar', value: `${data.stats.activeLiveBots} ta` },
              { label: 'Obunachilar', value: `${data.stats.totalSubscribers} ta` },
              { label: 'Buyurtmalar tushumi', value: formatUZS(data.stats.revenueTotal) },
            ].map((k) => (
              <div key={k.label} className="ft-surface rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className="font-display text-xl font-bold text-slate-950 dark:text-white mt-1 tabular-nums">
                  {k.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="ft-surface rounded-3xl p-5 space-y-2.5 text-xs">
              <div className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Tizim holati
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-900/[0.06] dark:border-white/[0.06]">
                <span className="text-slate-500">Ma’lumotlar bazasi</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {data.dbHealth.mode === 'postgres' ? 'Render PostgreSQL ✅' : 'Xotira rejimi'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-900/[0.06] dark:border-white/[0.06]">
                <span className="text-slate-500">Rasmiy Bot</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {data.officialBot.running ? `@${data.officialBot.username} (${data.officialBot.mode})` : 'Ulanmagan'}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Rasmiy Majburiy obuna</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {data.forceSub.enabled ? `YOQIQ (${data.forceSub.channels.length} kanal)` : 'O‘chiq'}
                </span>
              </div>
            </section>

            <section className="ft-surface rounded-3xl p-5 space-y-2.5">
              <div className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                Egasi uchun o‘sish g‘oyalari
              </div>
              <div className="space-y-2">
                {data.ideas.slice(0, 4).map((idea) => (
                  <div key={idea.id} className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">{idea.title}</div>
                    <div className="text-slate-500 dark:text-slate-400">{idea.body}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TARIFLAR */}
      {tab === 'plans' && (
        <AdminPlansSection
          plans={data.plans || []}
          ideas={data.planIdeas || []}
          featureCatalog={data.featureCatalog || []}
          onPlansChange={(nextPlans) =>
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    plans: nextPlans,
                    stats: {
                      ...prev.stats,
                      activePlans: nextPlans.filter((p) => p.active).length,
                    },
                  }
                : prev,
            )
          }
          onNotify={onNotify}
        />
      )}

      {/* ADMIN AI API VAULT & USER PLANS */}
      {tab === 'ai' && (
        <AdminAiVaultSection
          aiPool={
            data.aiPool || {
              configured: false,
              enabled: false,
              provider: 'auto',
              model: '',
              customBaseUrl: '',
              apiKeyMasked: '',
              defaultDailyQuota: 200,
              totalCalls: 0,
              lastError: '',
              updatedAtMs: 0,
            }
          }
          plans={data.plans || []}
          assignments={data.userAssignments || []}
          knownSubscribers={data.subscribers}
          onAiPoolChange={(nextPool) =>
            setData((prev) => (prev ? { ...prev, aiPool: nextPool } : prev))
          }
          onAssignmentsChange={(nextAssignments) =>
            setData((prev) => (prev ? { ...prev, userAssignments: nextAssignments } : prev))
          }
          onNotify={onNotify}
        />
      )}

      {/* OFFICIAL FORCE-SUB */}
      {tab === 'forcesub' && (
        <section className="ft-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                BotUsta rasmiy boti — Majburiy obuna
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bu yerga qo‘shilgan kanallar bot chatida `/start` bosgan barcha yangi foydalanuvchilardan talab qilinadi (Egasi tekshiruvdan ozod).
              </p>
            </div>
            <button
              type="button"
              disabled={savingFsub}
              onClick={() => {
                if (!data.forceSub.enabled && data.forceSub.channels.length === 0) {
                  onNotify('Avval kamida 1 ta kanal qo‘shing.');
                  return;
                }
                void saveForceSub(
                  !data.forceSub.enabled,
                  data.forceSub.channels,
                  !data.forceSub.enabled ? 'Rasmiy majburiy obuna yoqildi!' : 'Rasmiy majburiy obuna o‘chirildi.',
                );
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold ${
                data.forceSub.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 dark:bg-white/[0.08] text-slate-800 dark:text-slate-100'
              }`}
            >
              {data.forceSub.enabled ? 'YOQIQ ✅' : 'O‘CHIQ — Yoqish'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value)}
              placeholder="@kanalingiz yoki -1001234567890"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.1] dark:border-white/[0.12] text-sm font-mono text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
            />
            <button
              type="button"
              disabled={savingFsub || !newChannel.trim()}
              onClick={() => void handleAddOfficialChannel()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Qo‘shish
            </button>
          </div>

          <div className="space-y-1.5">
            {data.forceSub.channels.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#080E18] border border-dashed border-slate-300 dark:border-white/15 px-3.5 py-3 text-xs text-slate-500">
                Hali kanal qo‘shilmagan. Telegram chatda ham <code>/addch @kanal</code> yuborib qo‘shishingiz mumkin!
              </div>
            ) : (
              data.forceSub.channels.map((ch) => (
                <div
                  key={ch}
                  className="rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between"
                >
                  <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white">{ch}</span>
                  <button
                    type="button"
                    disabled={savingFsub}
                    onClick={() => void handleRemoveOfficialChannel(ch)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                    aria-label="O‘chirish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* ALL BOTS */}
      {tab === 'bots' && (
        <section className="ft-surface rounded-3xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
            Barcha saqlangan botlar ({data.bots.length})
          </h2>
          {data.bots.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">Hozircha server bazasida botlar yo‘q.</div>
          ) : (
            <div className="space-y-2">
              {data.bots.map((b) => (
                <div
                  key={b.botId}
                  className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-950 dark:text-white truncate">
                      {b.name} <span className="font-mono font-normal text-slate-500">@{b.username}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Shablon: <code>{b.templateId || 'maxsus'}</code>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold ${
                      b.forceSubEnabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {b.forceSubEnabled ? `Obuna: ${b.forceSubChannels.length} kanal` : 'Obuna o‘chiq'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ALL ORDERS */}
      {tab === 'orders' && (
        <section className="ft-surface rounded-3xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
            Barcha buyurtmalar ({data.orders.length})
          </h2>
          {data.orders.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">Hozircha buyurtmalar kelmagan.</div>
          ) : (
            <div className="space-y-2.5">
              {data.orders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-950 dark:text-white">
                      {o.orderNumber} · {o.botName}
                    </div>
                    <span className="text-xs font-mono font-bold text-[#0284C7] dark:text-sky-400">
                      {formatUZS(o.total, o.currency === 'USD' ? 'USD' : 'UZS')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {o.customerName} {o.customerPhone ? `· ${o.customerPhone}` : ''} — {o.itemsSummary}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['confirmed', 'shipping', 'done', 'cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void updateOrder(o.id, st)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors ${
                          o.status === st
                            ? 'bg-[#0284C7] text-white border-transparent'
                            : 'bg-white dark:bg-[#0D1524] border-slate-900/[0.1] dark:border-white/[0.1] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* BROADCAST */}
      {tab === 'broadcast' && (
        <section className="ft-surface rounded-3xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Obunachilarga xabar yuborish (Rassilka)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rasmiy BotUsta botining {data.stats.officialSubscribers} nafar obunachisiga xabar yuboriladi.
            </p>
          </div>
          <form onSubmit={sendBroadcast} className="space-y-3">
            <textarea
              rows={5}
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder="Masalan: Assalomu alaykum! BotUsta ga Reklamasiz Musiqa Bot va yangilangan Mafia o‘yinlari qo‘shildi!"
              className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.1] dark:border-white/[0.12] text-sm text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
            />
            <button
              type="submit"
              disabled={broadcasting || broadcastMsg.trim().length < 2}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {broadcasting ? 'Yuborilmoqda...' : 'Hammaga yuborish'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
