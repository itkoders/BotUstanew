import {
  ArrowLeft,
  BarChart3,
  Blocks,
  Copy,
  CreditCard,
  ExternalLink,
  Film,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Package,
  Play,
  Settings,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getTemplateById, isMediaBotIdentity } from '../data/templates';
import {
  createOrder,
  deleteBotCascade,
  fetchBotBroadcasts,
  fetchBotItems,
  fetchBotOrders,
  subscribeStateChanges,
  updateBotFields,
} from '../lib/botService';
import {
  createLocalOrder,
  deleteLocalBotCascade,
  listLocalBroadcasts,
  listLocalItems,
  listLocalOrders,
  updateLocalBotFields,
} from '../lib/localStore';
import {
  BOT_STATUS_META,
  formatCompact,
  formatOrderDate,
  formatUZS,
  ORDER_STATUS_META,
} from '../lib/format';
import {
  fetchLiveBotStatus,
  syncLiveBot,
  type LiveTelegramOrder,
} from '../lib/telegramLive';
import type {
  BotOrder,
  BotRecord,
  BroadcastRecord,
  CatalogItem,
  PaymentMethod,
} from '../types/bot';
import { AnalyticsPanel } from './AnalyticsPanel';
import { BotMiniAppView } from './BotMiniAppView';
import { BotSettingsPanel } from './BotSettingsPanel';
import { CatalogManager } from './CatalogManager';
import { FlowBuilder } from './FlowBuilder';
import { MarketingManager } from './MarketingManager';
import { MovieManager } from './MovieManager';
import { OrdersManager } from './OrdersManager';
import { PaymentsManager } from './PaymentsManager';
import { TelegramSimulator, type SimOrderPayload } from './TelegramSimulator';

type WorkspaceTab =
  | 'overview'
  | 'miniapp'
  | 'builder'
  | 'movies'
  | 'catalog'
  | 'orders'
  | 'payments'
  | 'marketing'
  | 'analytics'
  | 'settings';

interface BotWorkspaceProps {
  uid: string;
  userDisplayName: string;
  bot: BotRecord;
  initialTab?: WorkspaceTab;
  storageMode?: 'cloud' | 'local';
  onLocalMutated?: () => void;
  onBack: () => void;
  onDeleted: () => void;
  onNotify: (msg: string) => void;
}

export function BotWorkspace({
  uid,
  userDisplayName,
  bot,
  initialTab = 'builder',
  storageMode = 'cloud',
  onLocalMutated,
  onBack,
  onDeleted,
  onNotify,
}: BotWorkspaceProps) {
  const isMovieBot = useMemo(
    () => isMediaBotIdentity(bot.templateId, bot.username, bot.name),
    [bot.templateId, bot.username, bot.name],
  );
  const visibleTabs = useMemo<Array<{ id: WorkspaceTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }>>(() => {
    const base: Array<{ id: WorkspaceTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
      { id: 'overview', label: 'Umumiy', shortLabel: 'Umumiy', icon: LayoutDashboard },
      { id: 'miniapp', label: 'Mini Ilova', shortLabel: 'Mini App', icon: Smartphone },
      { id: 'builder', label: 'Konstruktor', shortLabel: 'Tuzish', icon: Blocks },
    ];
    if (isMovieBot) {
      base.push({ id: 'movies', label: 'Kinolar', shortLabel: 'Kinolar', icon: Film });
      base.push({ id: 'catalog', label: 'VIP tariflar', shortLabel: 'VIP', icon: ShoppingBag });
    } else {
      base.push({ id: 'catalog', label: 'Katalog & Rasm', shortLabel: 'Katalog', icon: ShoppingBag });
    }
    base.push(
      { id: 'orders', label: 'Buyurtmalar', shortLabel: 'Buyurtma', icon: Package },
      { id: 'payments', label: 'To‘lovlar', shortLabel: 'To‘lov', icon: CreditCard },
      { id: 'marketing', label: 'Marketing', shortLabel: 'Marketing', icon: Megaphone },
      { id: 'analytics', label: 'Analitika', shortLabel: 'Statistika', icon: BarChart3 },
      { id: 'settings', label: 'Sozlamalar', shortLabel: 'Sozlama', icon: Settings },
    );
    return base;
  }, [isMovieBot]);

  const resolveInitialTab = (): WorkspaceTab => {
    if (initialTab === 'movies' && !isMovieBot) return 'catalog';
    return initialTab;
  };
  const [tab, setTab] = useState<WorkspaceTab>(resolveInitialTab);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<BotOrder[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveUsername, setLiveUsername] = useState('');

  useEffect(() => {
    void fetchLiveBotStatus(bot.id).then((st) => {
      setLiveConnected(Boolean(st.connected));
      setLiveUsername(st.telegramUsername || '');
    });
  }, [bot.id]);

  // Local editable drafts (never write on keystrokes)
  const [draftNodes, setDraftNodes] = useState(bot.nodes);
  const [draftCommands, setDraftCommands] = useState(bot.commands);
  const [draftTriggers, setDraftTriggers] = useState(bot.triggers);
  const [draftPayments, setDraftPayments] = useState(bot.payments);
  const [draftMarketing, setDraftMarketing] = useState(bot.marketing);
  const [flowDirty, setFlowDirty] = useState(false);
  const [configDirty, setConfigDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reset drafts when switching bots
  useEffect(() => {
    setDraftNodes(bot.nodes);
    setDraftCommands(bot.commands);
    setDraftTriggers(bot.triggers);
    setDraftPayments(bot.payments);
    setDraftMarketing(bot.marketing);
    setFlowDirty(false);
    setConfigDirty(false);
    setTab(initialTab === 'movies' && !isMovieBot ? 'catalog' : initialTab);
  }, [bot.id, initialTab, isMovieBot]);

  const loadBotData = useCallback(async () => {
    if (storageMode === 'local') {
      setItems(listLocalItems(bot.id));
      setOrders(listLocalOrders(bot.id));
      setBroadcasts(listLocalBroadcasts(bot.id));
      return;
    }
    try {
      const [nextItems, nextOrders, nextBrd] = await Promise.all([
        fetchBotItems(bot.id),
        fetchBotOrders(bot.id),
        fetchBotBroadcasts(bot.id),
      ]);
      setItems(nextItems);
      setOrders(nextOrders);
      setBroadcasts(nextBrd);
    } catch {
      // Retain last known UI state gracefully on transient network issue
    }
  }, [bot.id, storageMode]);

  const refreshLocal = () => {
    if (storageMode === 'local') {
      setItems(listLocalItems(bot.id));
      setOrders(listLocalOrders(bot.id));
      setBroadcasts(listLocalBroadcasts(bot.id));
    } else {
      void loadBotData();
    }
    onLocalMutated?.();
  };

  // Load items/orders/broadcasts from Render PostgreSQL & keep instantly synced on mutations
  useEffect(() => {
    void loadBotData();
    const unsub = subscribeStateChanges((scope, changedBotId) => {
      if (changedBotId && changedBotId !== bot.id) return;
      if (scope === 'items') {
        void fetchBotItems(bot.id).then(setItems).catch(() => {});
      } else if (scope === 'orders') {
        void fetchBotOrders(bot.id).then(setOrders).catch(() => {});
      } else if (scope === 'broadcasts') {
        void fetchBotBroadcasts(bot.id).then(setBroadcasts).catch(() => {});
      } else {
        void loadBotData();
      }
    });
    return unsub;
  }, [bot.id, loadBotData]);

  const handleSaveFlow = async () => {
    setSaving(true);
    try {
      const patch = {
        nodes: draftNodes,
        commands: draftCommands,
        triggers: draftTriggers,
      };
      if (storageMode === 'local') {
        updateLocalBotFields(bot.id, patch);
        onLocalMutated?.();
      } else {
        await updateBotFields(bot.id, patch);
      }
      setFlowDirty(false);
      if (liveConnected) {
        await syncLiveBot({ ...bot, ...patch }, items);
        onNotify('Konstruktor saqlandi va Telegram botga yangilandi.');
      } else {
        onNotify('Konstruktor o‘zgarishlari saqlandi.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      const patch = {
        payments: draftPayments,
        marketing: draftMarketing,
      };
      if (storageMode === 'local') {
        updateLocalBotFields(bot.id, patch);
        onLocalMutated?.();
      } else {
        await updateBotFields(bot.id, patch);
      }
      setConfigDirty(false);
      if (liveConnected) {
        await syncLiveBot({ ...bot, ...patch }, items);
        onNotify('Sozlamalar saqlandi va Telegram botga yangilandi.');
      } else {
        onNotify('To‘lov va marketing sozlamalari saqlandi.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImportLiveOrders = async (liveOrders: LiveTelegramOrder[]) => {
    const existingKeys = new Set(
      orders.flatMap((o) => [o.orderNumber, o.note]),
    );
    const allowedMethods: PaymentMethod[] = ['click', 'payme', 'uzum', 'stars', 'octo', 'cryptobot', 'cash'];
    let added = 0;
    for (const lo of liveOrders) {
      const marker = `Telegram botdan kelgan (${lo.orderNumber})`;
      if (existingKeys.has(lo.orderNumber) || existingKeys.has(marker)) continue;
      const method: PaymentMethod = allowedMethods.includes(lo.paymentMethod as PaymentMethod)
        ? (lo.paymentMethod as PaymentMethod)
        : 'cash';
      const input = {
        customerName: lo.customerName,
        customerUsername: lo.customerUsername,
        customerPhone: lo.customerPhone,
        itemsSummary: lo.itemsSummary,
        itemCount: lo.itemCount,
        subtotal: lo.subtotal,
        discount: lo.discount,
        deliveryFee: lo.deliveryFee,
        promoCode: lo.promoCode,
        paymentMethod: method,
        paymentStatus: method === 'cash' ? ('pending' as const) : ('paid' as const),
        source: 'manual' as const,
        note: marker,
      };
      if (storageMode === 'local') {
        createLocalOrder(bot, input);
      } else {
        await createOrder(uid, bot, input);
      }
      added++;
    }
    if (storageMode === 'local') refreshLocal();
    onNotify(
      added > 0
        ? `Telegramdan ${added} ta yangi buyurtma yuklandi.`
        : 'Barcha Telegram buyurtmalari allaqachon ro‘yxatda mavjud.',
    );
  };

  const handleSimOrder = async (payload: SimOrderPayload) => {
    const orderInput = {
      customerName: userDisplayName || 'Sinov Mijoz',
      customerUsername: '@sinov_mijoz',
      customerPhone: payload.customerPhone,
      itemsSummary: payload.itemsSummary,
      itemCount: payload.itemCount,
      subtotal: payload.subtotal,
      discount: payload.discount,
      deliveryFee: payload.deliveryFee,
      promoCode: payload.promoCode,
      paymentMethod: payload.paymentMethod,
      paymentStatus: payload.paymentMethod === 'cash' ? ('pending' as const) : ('paid' as const),
      source: 'simulator' as const,
      note: 'Jonli Telegram simulyator orqali',
    };
    if (storageMode === 'local') {
      createLocalOrder(bot, orderInput);
      refreshLocal();
    } else {
      await createOrder(uid, bot, orderInput);
    }
    onNotify('Sinov buyurtma saqlandi.');
  };

  const simBot = useMemo(
    () => ({
      name: bot.name,
      username: bot.username,
      avatarEmoji: bot.avatarEmoji,
      accentColor: bot.accentColor,
      templateId: bot.templateId,
      category: bot.category,
      description: bot.description,
      coverImage: bot.templateId ? getTemplateById(bot.templateId)?.coverImage : undefined,
      startNodeId: bot.startNodeId,
      nodes: draftNodes,
      commands: draftCommands,
      triggers: draftTriggers,
      payments: draftPayments,
      marketing: draftMarketing,
      items,
    }),
    [bot, draftNodes, draftCommands, draftTriggers, draftPayments, draftMarketing, items],
  );

  const showSideSimulator = tab === 'overview' || tab === 'builder';
  const statusMeta = BOT_STATUS_META[bot.status];
  const liveRevenue = orders
    .filter((o) => o.paymentStatus === 'paid' && o.status !== 'cancelled')
    .reduce((s, o) => s + o.total, 0);

  return (
    <div className="space-y-5">
      {/* Compact Bot Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Orqaga"
            className="w-10 h-10 rounded-xl ft-surface ft-surface-interactive flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl text-white shrink-0"
            style={{ backgroundColor: bot.accentColor || '#0284C7' }}
          >
            {bot.avatarEmoji}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white truncate">
              {bot.name}
            </h1>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-mono">@{bot.username}</span> ·{' '}
              <span className={`font-medium ${statusMeta.tone}`}>{statusMeta.label}</span> ·{' '}
              {bot.category}
              {storageMode === 'local' ? ' · Bulut bilan sinxronlangan' : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('marketing')}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              draftMarketing.forceSubEnabled
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                : 'ft-surface ft-surface-interactive text-slate-700 dark:text-slate-200'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            {draftMarketing.forceSubEnabled
              ? `Obuna: ${draftMarketing.forceSubChannels.length}`
              : '+ Majburiy obuna'}
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              liveConnected
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                : 'ft-surface ft-surface-interactive text-[#0284C7] dark:text-sky-400'
            }`}
          >
            {liveConnected ? `Jonli: @${liveUsername}` : 'Telegramga ulash'}
          </button>
          <button
            type="button"
            onClick={() => setSimModalOpen(true)}
            className="xl:hidden inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Sinab ko‘rish
          </button>
        </div>
      </div>

      {/* Mobile Management Tabs (crisp 3-column grid — zero cut-off text) */}
      <div className="grid grid-cols-3 gap-1.5 sm:hidden">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          const newCount = t.id === 'orders' ? orders.filter((o) => o.status === 'new').length : 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center justify-center gap-1 px-2 py-2.5 rounded-xl text-[11.5px] font-semibold transition-colors border ${
                active
                  ? 'ft-btn-primary border-transparent'
                  : 'ft-surface text-slate-700 dark:text-slate-300 border-slate-900/[0.06] dark:border-white/[0.08]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.shortLabel}</span>
              {newCount > 0 && (
                <span className={`text-[10px] font-mono ${active ? 'opacity-90' : 'text-[#0284C7] dark:text-sky-400'}`}>
                  {newCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop / Tablet Horizontal Management Tabs */}
      <div className="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-slate-900/[0.08] dark:border-white/[0.08] pb-px">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                active
                  ? 'border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
              {t.id === 'orders' && orders.filter((o) => o.status === 'new').length > 0 && (
                <span className="ml-0.5 text-xs font-mono tabular-nums text-[#0284C7] dark:text-sky-400">
                  ({orders.filter((o) => o.status === 'new').length})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Workspace Body */}
      <div className={showSideSimulator ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start' : ''}>
        <div className={showSideSimulator ? 'xl:col-span-8 min-w-0' : 'min-w-0'}>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                {[
                  { label: 'Obunachilar', value: formatCompact(bot.stats.subscribers) },
                  { label: 'Buyurtmalar', value: `${orders.length} ta` },
                  { label: 'Jami tushum', value: formatUZS(liveRevenue, bot.payments.currency) },
                  { label: 'Katalog', value: `${items.length} ta` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="ft-surface rounded-2xl p-4"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-950 dark:text-white mt-1.5 truncate">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Actions */}
              <div className="ft-surface rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Tezkor boshqaruv
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTab('builder')}
                    className="text-left p-3.5 rounded-xl bg-slate-900/[0.03] hover:bg-slate-900/[0.06] dark:bg-white/[0.04] dark:hover:bg-sky-400/[0.08] border border-transparent hover:border-sky-500/30 transition-colors"
                  >
                    <div className="text-sm font-medium text-slate-950 dark:text-white">
                      Menyularni tahrirlash
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {draftNodes.length} ta ekran
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab(isMovieBot ? 'movies' : 'catalog')}
                    className="text-left p-3.5 rounded-xl bg-slate-900/[0.03] hover:bg-slate-900/[0.06] dark:bg-white/[0.04] dark:hover:bg-sky-400/[0.08] border border-transparent hover:border-sky-500/30 transition-colors"
                  >
                    <div className="text-sm font-medium text-slate-950 dark:text-white">
                      {isMovieBot ? 'Kino joylash' : 'Mahsulot rasmlari'}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {isMovieBot
                        ? `${items.filter((i) => i.mediaType === 'movie' || Boolean(i.movieCode)).length} ta kino`
                        : `${items.length} ta mahsulot`}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('marketing')}
                    className="text-left p-3.5 rounded-xl bg-slate-900/[0.03] hover:bg-slate-900/[0.06] dark:bg-white/[0.04] dark:hover:bg-sky-400/[0.08] border border-transparent hover:border-sky-500/30 transition-colors"
                  >
                    <div className="text-sm font-medium text-slate-950 dark:text-white">
                      Rassilka yuborish
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {broadcasts.length} ta yuborilgan
                    </div>
                  </button>
                </div>
              </div>

              {/* Active Capabilities Summary */}
              <div className="ft-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Bot imkoniyatlari
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    Kod eksporti
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.05] dark:border-white/[0.06]">
                    <div className="text-slate-500 dark:text-slate-400">Buyruqlar</div>
                    <div className="font-semibold font-mono text-slate-950 dark:text-white mt-0.5">
                      {draftCommands.length} ta
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.05] dark:border-white/[0.06]">
                    <div className="text-slate-500 dark:text-slate-400">Avto-javoblar</div>
                    <div className="font-semibold font-mono text-slate-950 dark:text-white mt-0.5">
                      {draftTriggers.filter((t) => t.enabled).length} ta
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.05] dark:border-white/[0.06]">
                    <div className="text-slate-500 dark:text-slate-400">Promokodlar</div>
                    <div className="font-semibold font-mono text-slate-950 dark:text-white mt-0.5">
                      {draftMarketing.promoCodes.filter((p) => p.enabled).length} ta
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('marketing')}
                    className="text-left p-3 rounded-xl bg-slate-900/[0.03] hover:bg-sky-500/[0.08] dark:bg-white/[0.03] dark:hover:bg-sky-500/12 border border-slate-900/[0.05] dark:border-white/[0.06] transition-colors"
                  >
                    <div className="text-slate-500 dark:text-slate-400">Majburiy obuna</div>
                    <div className={`font-semibold mt-0.5 ${draftMarketing.forceSubEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0284C7] dark:text-sky-400'}`}>
                      {draftMarketing.forceSubEnabled
                        ? `Yoqilgan (${draftMarketing.forceSubChannels.length} kanal)`
                        : '+ Qo‘shish'}
                    </div>
                  </button>
                </div>
              </div>

              {/* Recent Orders */}
              <div className="ft-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Oxirgi buyurtmalar
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    Barchasi
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                    Hali buyurtma yo‘q. O‘ng tarafdagi jonli simulyatordan sinov buyurtma berib ko‘ring.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
                    {orders.slice(0, 5).map((o) => (
                      <div key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-950 dark:text-white truncate">
                            <span className="font-mono">{o.orderNumber}</span> · {o.customerName}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{o.itemsSummary}</div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-mono font-medium text-xs text-slate-950 dark:text-white">
                            {formatUZS(o.total, bot.payments.currency)}
                          </div>
                          <div className={`text-xs ${ORDER_STATUS_META[o.status].tone}`}>
                            {ORDER_STATUS_META[o.status].label} · {formatOrderDate(o)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'miniapp' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="ft-surface rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-[#0284C7] dark:text-sky-300 flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                        Telegram Mini Ilova
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Botingizning katalog, buyurtma, bron va to‘lov interfeysi Telegram ichida shunday ochiladi.
                      </p>
                    </div>
                  </div>

                  {liveConnected ? (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
                      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Jonli Mini Ilova havolasi tayyor
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 min-w-0 truncate px-2.5 py-2 rounded-lg bg-white/80 dark:bg-[#080D16] text-[11px] font-mono text-slate-800 dark:text-slate-200 border border-slate-900/[0.06] dark:border-white/[0.08]">
                          {`${window.location.origin}/miniapp/${bot.id}`}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/miniapp/${bot.id}`;
                            navigator.clipboard?.writeText(url).catch(() => {});
                            onNotify('Mini Ilova havolasi nusxalandi.');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Nusxa
                        </button>
                        <a
                          href={`/miniapp/${encodeURIComponent(bot.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#0F1726] border border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-200 shrink-0"
                          title="Yangi oynada ochish"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-sky-500/[0.08] border border-sky-500/20 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Telegramga ulasangiz, bot menyusiga ushbu Mini Ilova tugmasi avtomatik qo‘shiladi.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('settings')}
                        className="px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
                      >
                        Telegramga ulash
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1 tabular-nums">
                    <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04]">
                      <div className="text-slate-500 dark:text-slate-400">Mahsulot / xizmat</div>
                      <div className="font-mono font-semibold text-slate-950 dark:text-white mt-0.5">
                        {items.filter((i) => i.inStock).length} ta faol
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04]">
                      <div className="text-slate-500 dark:text-slate-400">To‘lov usullari</div>
                      <div className="font-mono font-semibold text-slate-950 dark:text-white mt-0.5">
                        {draftPayments.providers.filter((p) => p.enabled).length + (draftPayments.cashEnabled ? 1 : 0)} ta
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04]">
                      <div className="text-slate-500 dark:text-slate-400">Keshbek</div>
                      <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {draftMarketing.cashbackPercent}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center">
                <div className="w-full max-w-[390px] h-[660px] rounded-[2rem] overflow-hidden ft-surface border-2 border-slate-900/10 dark:border-white/15 shadow-2xl">
                  <BotMiniAppView
                    bot={simBot}
                    onOrderPlaced={handleSimOrder}
                    className="h-full"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'builder' && (
            <FlowBuilder
              nodes={draftNodes}
              startNodeId={bot.startNodeId}
              commands={draftCommands}
              triggers={draftTriggers}
              dirty={flowDirty}
              saving={saving}
              onChangeNodes={(n) => {
                setDraftNodes(n);
                setFlowDirty(true);
              }}
              onChangeCommands={(c) => {
                setDraftCommands(c);
                setFlowDirty(true);
              }}
              onChangeTriggers={(t) => {
                setDraftTriggers(t);
                setFlowDirty(true);
              }}
              onSave={handleSaveFlow}
            />
          )}

          {tab === 'movies' && (
            <MovieManager
              uid={uid}
              bot={bot}
              items={items}
              storageMode={storageMode}
              onMutated={refreshLocal}
              onNotify={onNotify}
            />
          )}

          {tab === 'catalog' && (
            <CatalogManager
              uid={uid}
              bot={bot}
              items={items}
              storageMode={storageMode}
              onMutated={refreshLocal}
              onNotify={onNotify}
            />
          )}

          {tab === 'orders' && (
            <OrdersManager
              uid={uid}
              bot={bot}
              items={items}
              orders={orders}
              storageMode={storageMode}
              onMutated={refreshLocal}
              onNotify={onNotify}
            />
          )}

          {tab === 'payments' && (
            <PaymentsManager
              bot={bot}
              payments={draftPayments}
              marketing={draftMarketing}
              dirty={configDirty}
              saving={saving}
              onChangePayments={(p) => {
                setDraftPayments(p);
                setConfigDirty(true);
              }}
              onChangeMarketing={(m) => {
                setDraftMarketing(m);
                setConfigDirty(true);
              }}
              onSave={handleSaveConfig}
              onNotify={onNotify}
            />
          )}

          {tab === 'marketing' && (
            <MarketingManager
              uid={uid}
              bot={bot}
              marketing={draftMarketing}
              broadcasts={broadcasts}
              storageMode={storageMode}
              onMutated={refreshLocal}
              dirty={configDirty}
              saving={saving}
              onChangeMarketing={(m) => {
                setDraftMarketing(m);
                setConfigDirty(true);
              }}
              onSave={handleSaveConfig}
              onNotify={onNotify}
            />
          )}

          {tab === 'analytics' && (
            <AnalyticsPanel
              uid={uid}
              bot={bot}
              items={items}
              orders={orders}
              storageMode={storageMode}
              onMutated={refreshLocal}
              onNotify={onNotify}
            />
          )}

          {tab === 'settings' && (
            <BotSettingsPanel
              bot={bot}
              items={items}
              onSaveSettings={async (patch) => {
                if (storageMode === 'local') {
                  updateLocalBotFields(bot.id, patch);
                  onLocalMutated?.();
                } else {
                  await updateBotFields(bot.id, patch);
                }
                if (liveConnected) {
                  await syncLiveBot({ ...bot, ...patch }, items);
                }
              }}
              onLiveStatusChange={(connected, tgUser) => {
                setLiveConnected(connected);
                setLiveUsername(tgUser || '');
                const patch = {
                  settings: { ...bot.settings, webhookConnected: connected },
                };
                if (storageMode === 'local') {
                  updateLocalBotFields(bot.id, patch);
                  onLocalMutated?.();
                } else {
                  void updateBotFields(bot.id, patch);
                }
              }}
              onImportLiveOrders={handleImportLiveOrders}
              onDeleteBot={async () => {
                if (storageMode === 'local') {
                  deleteLocalBotCascade(bot.id);
                  onLocalMutated?.();
                } else {
                  await deleteBotCascade(uid, bot.id);
                }
                onDeleted();
              }}
              onNotify={onNotify}
            />
          )}
        </div>

        {/* Desktop Live Telegram Simulator */}
        {showSideSimulator && (
          <div className="hidden xl:block xl:col-span-4 sticky top-20">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                Jonli Telegram ko‘rinishi
              </span>
              <span className="text-xs text-slate-400">Tugmalarni bosib sinang</span>
            </div>
            <TelegramSimulator
              bot={simBot}
              userFirstName={userDisplayName.split(' ')[0] || 'Azizbek'}
              isLocalMode={storageMode === 'local'}
              onOrderPlaced={handleSimOrder}
              className="h-[620px]"
            />
          </div>
        )}
      </div>

      {/* Mobile / Tablet Simulator Modal */}
      {simModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03060C]/80 p-0 sm:p-4">
          <div className="w-full sm:max-w-md h-[90vh] sm:h-[660px] animate-sheet-up">
            <TelegramSimulator
              bot={simBot}
              userFirstName={userDisplayName.split(' ')[0] || 'Azizbek'}
              isLocalMode={storageMode === 'local'}
              onOrderPlaced={handleSimOrder}
              onClose={() => setSimModalOpen(false)}
              className="h-full rounded-b-none sm:rounded-3xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
