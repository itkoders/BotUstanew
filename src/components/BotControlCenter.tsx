import {
  Download,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveProductImage } from '../data/productPhotos';
import {
  fetchBotItems,
  saveCatalogItem,
  subscribeStateChanges,
  updateBotFields,
} from '../lib/botService';
import { formatUZS } from '../lib/format';
import {
  listLocalItems,
  saveLocalCatalogItem,
  updateLocalBotFields,
} from '../lib/localStore';
import {
  disconnectLiveBot,
  fetchLiveDiagnostics,
  pauseLiveBot,
  resetLiveBotData,
  sendLiveBroadcast,
  sendLiveDirectMessage,
  switchLiveBotMode,
  syncLiveBot,
  updateLiveBotProfile,
  type LiveBotDiagnostics,
  type LiveBotStatus,
} from '../lib/telegramLive';
import type { BotCommand, BotRecord, CatalogItem } from '../types/bot';
import { SafeImage } from './SafeImage';

interface BotControlCenterProps {
  uid: string;
  bots: BotRecord[];
  storageMode: 'cloud' | 'local';
  onLocalMutated?: () => void;
  onOpenBotWorkspace: (botId: string) => void;
  onCreateBot: () => void;
  onNotify: (msg: string) => void;
}

type ControlSection = 'overview' | 'profile' | 'audience' | 'catalog' | 'system';

export function BotControlCenter({
  uid,
  bots,
  storageMode,
  onLocalMutated,
  onOpenBotWorkspace,
  onCreateBot,
  onNotify,
}: BotControlCenterProps) {
  const [selectedBotId, setSelectedBotId] = useState<string>(() => bots[0]?.id || '');
  const [section, setSection] = useState<ControlSection>('overview');

  const activeBot = useMemo(
    () => bots.find((b) => b.id === selectedBotId) || bots[0] || null,
    [bots, selectedBotId],
  );

  useEffect(() => {
    if (activeBot && activeBot.id !== selectedBotId) {
      setSelectedBotId(activeBot.id);
    }
  }, [activeBot, selectedBotId]);

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [status, setStatus] = useState<LiveBotStatus>({ connected: false, botId: '' });
  const [diagnostics, setDiagnostics] = useState<LiveBotDiagnostics | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);

  // Editable profile state
  const [botName, setBotName] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [description, setDescription] = useState('');
  const [menuButtonText, setMenuButtonText] = useState('Mini Ilova');
  const [commands, setCommands] = useState<BotCommand[]>([]);
  const [maintenanceMsg, setMaintenanceMsg] = useState(
    '🛠 Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!',
  );

  // Audience messaging
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState('');
  const [bcBtnText, setBcBtnText] = useState('');
  const [bcBtnUrl, setBcBtnUrl] = useState('');
  const [dmTargetId, setDmTargetId] = useState('');
  const [dmText, setDmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Sync form fields when switching bot
  useEffect(() => {
    if (!activeBot) return;
    setBotName(activeBot.name);
    setShortDesc(activeBot.description.slice(0, 120));
    setDescription(activeBot.description);
    setCommands(activeBot.commands.length > 0 ? activeBot.commands : [{ command: 'start', description: 'Botni boshlash', targetNodeId: activeBot.startNodeId }]);
    setMenuButtonText('Mini Ilova');
  }, [activeBot?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load items from server DB and stay synced live
  useEffect(() => {
    if (!activeBot) {
      setItems([]);
      return;
    }
    if (storageMode === 'local') {
      setItems(listLocalItems(activeBot.id));
      return;
    }
    let alive = true;
    const load = () => {
      void fetchBotItems(activeBot.id)
        .then((next) => {
          if (alive) setItems(next);
        })
        .catch(() => {});
    };
    load();
    const unsub = subscribeStateChanges((scope, changedBotId) => {
      if (scope === 'items' && (!changedBotId || changedBotId === activeBot.id)) {
        load();
      }
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [activeBot, storageMode]);

  const refreshDiagnostics = useCallback(async () => {
    if (!activeBot) return;
    setLoadingDiag(true);
    try {
      const res = await fetchLiveDiagnostics(activeBot.id);
      if (res.ok && res.status) {
        setStatus(res.status);
        setDiagnostics(res.diagnostics || null);
        if (res.status.maintenanceMessage) setMaintenanceMsg(res.status.maintenanceMessage);
        if (res.status.menuButtonText) setMenuButtonText(res.status.menuButtonText);
      } else {
        setStatus({ connected: false, botId: activeBot.id });
        setDiagnostics(null);
      }
    } finally {
      setLoadingDiag(false);
    }
  }, [activeBot]);

  useEffect(() => {
    void refreshDiagnostics();
  }, [refreshDiagnostics]);

  const handleTogglePause = async () => {
    if (!activeBot) return;
    setBusy(true);
    try {
      const nextPaused = status.connected ? !status.paused : activeBot.status === 'active';
      const nextLocalStatus = nextPaused ? 'paused' : 'active';
      if (storageMode === 'local') {
        updateLocalBotFields(activeBot.id, { status: nextLocalStatus });
        onLocalMutated?.();
      } else {
        await updateBotFields(activeBot.id, { status: nextLocalStatus });
      }
      if (status.connected) {
        const res = await pauseLiveBot(activeBot.id, nextPaused, maintenanceMsg);
        if (res.ok && res.status) setStatus(res.status);
      }
      onNotify(
        nextPaused
          ? 'Bot vaqtincha texnik tanaffusga qo‘yildi.'
          : 'Bot yana faol ishlay boshladi!',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBot) return;
    setBusy(true);
    try {
      const cleanCmds = commands
        .map((c) => ({
          ...c,
          command: c.command.replace(/^\/+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 32),
          description: c.description.trim().slice(0, 200) || 'Buyruq',
        }))
        .filter((c) => c.command.length > 0);

      if (storageMode === 'local') {
        updateLocalBotFields(activeBot.id, {
          name: botName.trim() || activeBot.name,
          description: description.trim(),
          commands: cleanCmds,
        });
        onLocalMutated?.();
      } else {
        await updateBotFields(activeBot.id, {
          name: botName.trim() || activeBot.name,
          description: description.trim(),
          commands: cleanCmds,
        });
      }

      if (status.connected) {
        const res = await updateLiveBotProfile(activeBot.id, {
          name: botName.trim(),
          shortDescription: shortDesc.trim(),
          description: description.trim(),
          menuButtonText: menuButtonText.trim() || 'Mini Ilova',
          commands: cleanCmds.map((c) => ({ command: c.command, description: c.description })),
        });
        if (res.ok && res.status) setStatus(res.status);
        const failed = res.results
          ? Object.entries(res.results).filter(([, v]) => !v.ok)
          : [];
        if (failed.length > 0) {
          onNotify(`Saqlandi. Telegram cheklovi: ${failed.map(([k]) => k).join(', ')}.`);
        } else {
          onNotify('Profil, buyruqlar va Menyu tugmasi Telegramga jonli yuborildi!');
        }
      } else {
        onNotify('Sozlamalar saqlandi. Telegramga ulanganingizda avtomatik qo‘llanadi.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBot || !bcMessage.trim()) return;
    if (!status.connected) {
      onNotify('Jonli rassilka yuborish uchun avval botni Telegramga ulang.');
      return;
    }
    setBusy(true);
    try {
      const res = await sendLiveBroadcast(activeBot.id, {
        title: bcTitle.trim(),
        message: bcMessage.trim(),
        buttonText: bcBtnText.trim(),
        buttonUrl: bcBtnUrl.trim(),
      });
      if (!res.ok) {
        onNotify(res.error || 'Rassilka yuborilmadi.');
      } else {
        setBcTitle('');
        setBcMessage('');
        onNotify(`Rassilka yuborildi: ${res.sent ?? 0} / ${res.total ?? 0} obunachiga.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBot || !dmTargetId.trim() || !dmText.trim()) return;
    if (!status.connected) {
      onNotify('Shaxsiy xabar yuborish uchun bot Telegramga ulangan bo‘lishi kerak.');
      return;
    }
    const idNum = Number(dmTargetId.trim());
    if (!Number.isFinite(idNum)) {
      onNotify('Chat ID raqam bo‘lishi kerak.');
      return;
    }
    setBusy(true);
    try {
      const res = await sendLiveDirectMessage(activeBot.id, {
        chatId: idNum,
        message: dmText.trim(),
      });
      if (res.ok) {
        setDmText('');
        onNotify('Xabar mijozga muvaffaqiyatli yuborildi!');
      } else {
        onNotify(res.error || 'Xabar yuborilmadi.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleItemStock = async (item: CatalogItem) => {
    if (!activeBot) return;
    const payload = {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      emoji: item.emoji,
      imageUrl: item.imageUrl || '',
      price: item.price,
      oldPrice: item.oldPrice,
      inStock: !item.inStock,
    };
    if (storageMode === 'local') {
      saveLocalCatalogItem(activeBot.id, payload);
      setItems(listLocalItems(activeBot.id));
      onLocalMutated?.();
    } else {
      await saveCatalogItem(uid, activeBot.id, payload);
    }
    onNotify(!item.inStock ? 'Mahsulot sotuvga qaytarildi.' : 'Mahsulot vaqtincha yashirildi.');
  };

  const handleQuickPriceSave = async (item: CatalogItem) => {
    if (!activeBot) return;
    const nextPrice = Math.max(0, Math.round(Number(priceDrafts[item.id]) || item.price));
    const payload = {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      emoji: item.emoji,
      imageUrl: item.imageUrl || '',
      price: nextPrice,
      oldPrice: item.oldPrice,
      inStock: item.inStock,
    };
    if (storageMode === 'local') {
      saveLocalCatalogItem(activeBot.id, payload);
      setItems(listLocalItems(activeBot.id));
      onLocalMutated?.();
    } else {
      await saveCatalogItem(uid, activeBot.id, payload);
    }
    if (status.connected) {
      const updatedItems = items.map((x) => (x.id === item.id ? { ...x, price: nextPrice } : x));
      await syncLiveBot(activeBot, updatedItems);
    }
    onNotify(`${item.name} narxi yangilandi.`);
  };

  const handleSyncAll = async () => {
    if (!activeBot) return;
    setBusy(true);
    try {
      const res = await syncLiveBot(activeBot, items);
      if (res.ok) {
        onNotify('Barcha ekran, mahsulot rasmi va narxlar Telegramga yangilandi!');
        void refreshDiagnostics();
      } else {
        onNotify(res.error || 'Avval botni Telegramga ulang.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchMode = async (nextMode: 'polling' | 'webhook', dropPending = false) => {
    if (!activeBot || !status.connected) return;
    setBusy(true);
    try {
      const res = await switchLiveBotMode(activeBot.id, nextMode, dropPending);
      if (res.status) setStatus(res.status);
      onNotify(
        res.ok
          ? `Aloqa rejimi: ${nextMode.toUpperCase()} faollashtirildi.`
          : res.error || 'Rejim almashmadi.',
      );
      void refreshDiagnostics();
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (target: 'carts' | 'orders' | 'errors' | 'all') => {
    if (!activeBot || !status.connected) return;
    const res = await resetLiveBotData(activeBot.id, target);
    if (res.ok && res.status) {
      setStatus(res.status);
      onNotify('Tanlangan vaqtinchalik ma’lumotlar tozalandi.');
      void refreshDiagnostics();
    }
  };

  const handleExportBackup = () => {
    if (!activeBot) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      bot: activeBot,
      items,
      subscribers: diagnostics?.subscribers || [],
      recentOrders: diagnostics?.recentOrders || [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `botusta_backup_${activeBot.username}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Botning to‘liq JSON zaxira nusxasi yuklab olindi!');
  };

  if (bots.length === 0) {
    return (
      <div className="ft-surface rounded-2xl p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-sky-500/12 text-[#0284C7] dark:text-sky-400 flex items-center justify-center mx-auto">
          <Sliders className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
            Hali boshqariladigan botingiz yo‘q
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Birinchi botingizni yarating va shu yerdan uni 100% nazorat qiling: to‘xtatish/yoqish, profil va buyruqlar, obunachilarga xabar, narxlar va diagnostika.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateBot}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          Birinchi botni yaratish
        </button>
      </div>
    );
  }

  const isPaused = status.connected ? Boolean(status.paused) : activeBot?.status === 'paused';

  return (
    <div className="space-y-5">
      {/* Bot Selector Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {bots.map((b) => {
            const active = b.id === activeBot?.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBotId(b.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-sky-500/12 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                    : 'ft-surface border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <span>{b.avatarEmoji}</span>
                <span>{b.name}</span>
              </button>
            );
          })}
        </div>

        {activeBot && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-medium whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
              Zaxira (.json)
            </button>
            <button
              type="button"
              onClick={() => onOpenBotWorkspace(activeBot.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
            >
              Tahrirlash
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Control Sub-navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl ft-surface w-full sm:w-fit overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'overview', label: 'Asosiy nazorat', icon: Sliders },
            { id: 'profile', label: 'Profil & Buyruqlar', icon: Settings2 },
            { id: 'audience', label: 'Mijozlar & Rassilka', icon: Users },
            { id: 'catalog', label: `Mahsulotlar (${items.length})`, icon: Smartphone },
            { id: 'system', label: 'Diagnostika', icon: ShieldCheck },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeBot && section === 'overview' && (
        <div className="space-y-4">
          {/* KPI Row — unboxed clean typography with hairline borders */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="ft-surface rounded-2xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Holat</div>
              <div
                className={`text-base font-semibold mt-1 ${
                  isPaused
                    ? 'text-amber-600 dark:text-amber-400'
                    : status.connected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#0284C7] dark:text-sky-400'
                }`}
              >
                {isPaused ? 'Texnik tanaffus' : status.connected ? 'Jonli faol' : 'Tayyor (ulash kutilmoqda)'}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                @{activeBot.username}
              </div>
            </div>
            <div className="ft-surface rounded-2xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Obunachilar</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                {status.connected ? status.subscriberCount ?? 0 : activeBot.stats.subscribers}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {status.connected ? 'Jonli Telegram bazasi' : 'Umumiy statistika'}
              </div>
            </div>
            <div className="ft-surface rounded-2xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Buyurtmalar</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                {status.connected ? status.orderCount ?? 0 : activeBot.stats.totalOrders}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {formatUZS(activeBot.stats.totalRevenue, activeBot.payments.currency)}
              </div>
            </div>
            <div className="ft-surface rounded-2xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Aloqa &amp; Faollik</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-950 dark:text-white mt-1">
                {status.connected ? `${status.updateCount ?? 0} so‘rov` : `${items.length} mahsulot`}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {status.connected ? status.mode : 'Local / Cloud'}
              </div>
            </div>
          </div>

          {/* Power & Maintenance Switch */}
          <div className="ft-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Botni yoqish / vaqtincha to‘xtatish (Texnik tanaffus)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tanaffusda foydalanuvchilar pastdagi xabarni oladi, adminlar esa botni bemalol tekshirishi mumkin.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTogglePause}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    isPaused
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {isPaused ? 'Botni qayta yoqish' : 'Tanaffusga qo‘yish'}
                </button>
                {status.connected && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSyncAll}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    Sinxronlash
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-500 dark:text-slate-400">
                Texnik tanaffus paytida mijozga ko‘rinadigan xabar
              </label>
              <input
                type="text"
                maxLength={300}
                value={maintenanceMsg}
                onChange={(e) => setMaintenanceMsg(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>

            {!status.connected && (
              <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Haqiqiy Telegramga ulasangiz, profil, buyruqlar, jonli rassilka va mijozlar ro‘yxati 100% real ishlaydi.
                </span>
                <button
                  type="button"
                  onClick={() => onOpenBotWorkspace(activeBot.id)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0284C7] dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Tokenni ulash →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeBot && section === 'profile' && (
        <form onSubmit={handleSaveProfile} className="ft-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Telegram profili, Tavsif va Menyu tugmasi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                O‘zgarishlar saqlanadi va bot ulangan bo‘lsa Telegram serveriga darhol yuboriladi.
              </p>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {busy ? 'Saqlanmoqda...' : 'Telegramga saqlash'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Bot nomi (maks. 64)
              </label>
              <input
                type="text"
                maxLength={64}
                value={botName}
                onChange={(e) => setBotName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Mini App Menu tugmasi matni
              </label>
              <input
                type="text"
                maxLength={24}
                value={menuButtonText}
                onChange={(e) => setMenuButtonText(e.target.value)}
                placeholder="Mini Ilova"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Qisqa tavsif — Profil About ({shortDesc.length}/120)
            </label>
            <input
              type="text"
              maxLength={120}
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              To‘liq tavsif — /start dan oldingi oyna ({description.length}/400)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>

          {/* Commands Manager */}
          <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Telegram / buyruqlar menyusi ({commands.length}/15)
              </span>
              {commands.length < 15 && (
                <button
                  type="button"
                  onClick={() =>
                    setCommands((prev) => [
                      ...prev,
                      { command: '', description: '', targetNodeId: activeBot.startNodeId },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] dark:text-sky-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Qo‘shish
                </button>
              )}
            </div>
            <div className="space-y-2">
              {commands.map((cmd, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="katalog"
                    value={cmd.command}
                    onChange={(e) =>
                      setCommands((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, command: e.target.value } : c)),
                      )
                    }
                    className="w-32 sm:w-40 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs font-mono outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Buyruq vazifasi..."
                    value={cmd.description}
                    onChange={(e) =>
                      setCommands((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, description: e.target.value } : c)),
                      )
                    }
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCommands((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="O‘chirish"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </form>
      )}

      {activeBot && section === 'audience' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Broadcast form */}
          <form onSubmit={handleBroadcast} className="ft-surface rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
              <Megaphone className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
              Barcha obunachilarga rassilka
            </div>
            <input
              type="text"
              maxLength={120}
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="Sarlavha (masalan: Bugungi 20% chegirma!)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none"
            />
            <textarea
              rows={3}
              maxLength={2000}
              required
              value={bcMessage}
              onChange={(e) => setBcMessage(e.target.value)}
              placeholder="Xabar matni..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={64}
                value={bcBtnText}
                onChange={(e) => setBcBtnText(e.target.value)}
                placeholder="Tugma matni (ixtiyoriy)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none"
              />
              <input
                type="url"
                maxLength={300}
                value={bcBtnUrl}
                onChange={(e) => setBcBtnUrl(e.target.value)}
                placeholder="https://..."
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs font-mono outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !status.connected}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {status.connected
                ? `Yuborish (${status.subscriberCount ?? 0} ta obunachiga)`
                : 'Avval botni Telegramga ulang'}
            </button>
          </form>

          {/* Direct Message & Subscriber Table */}
          <div className="ft-surface rounded-2xl p-5 space-y-4">
            <form onSubmit={handleSendDirect} className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
                <MessageSquare className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
                Mijozga shaxsiy xabar yuborish
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={dmTargetId}
                  onChange={(e) => setDmTargetId(e.target.value)}
                  placeholder="Telegram Chat ID"
                  className="w-40 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs font-mono outline-none"
                />
                <input
                  type="text"
                  maxLength={1000}
                  value={dmText}
                  onChange={(e) => setDmText(e.target.value)}
                  placeholder="Javob matni..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !status.connected}
                  className="px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50 shrink-0"
                >
                  Yuborish
                </button>
              </div>
            </form>

            <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Oxirgi faol obunachilar
                </span>
                <button
                  type="button"
                  onClick={() => void refreshDiagnostics()}
                  className="text-[#0284C7] dark:text-sky-400 hover:underline"
                >
                  Yangilash
                </button>
              </div>
              {!diagnostics || diagnostics.subscribers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  Hozircha jonli obunachilar ro‘yxati bo‘sh. Botingizga Telegramda /start bosilganda bu yerda ko‘rinadi.
                </p>
              ) : (
                <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.07] max-h-52 overflow-y-auto">
                  {diagnostics.subscribers.map((sub) => (
                    <div
                      key={sub.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {sub.firstName}{' '}
                          {sub.username && (
                            <span className="text-slate-400 font-mono">{sub.username}</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                          ID: {sub.id} · {sub.messageCount} xabar
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDmTargetId(String(sub.id))}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/12 text-[#0284C7] dark:text-sky-300 text-[11px] font-medium shrink-0"
                      >
                        Yozish
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeBot && section === 'catalog' && (
        <div className="ft-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-900/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Tezkor narx va mavjudlik nazorati
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rasm, narx yoki mavjudlikni bir bosishda o‘zgartiring va Telegramga sinxronlang.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenBotWorkspace(activeBot.id)}
              className="text-xs font-semibold text-[#0284C7] dark:text-sky-400 hover:underline whitespace-nowrap"
            >
              Rasm &amp; to‘liq katalog →
            </button>
          </div>
          {items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Bu botda hali mahsulotlar yo‘q. Bot ish maydonidan mahsulot qo‘shing.
            </div>
          ) : (
            <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.07]">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-12 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#080E18] shrink-0">
                      <SafeImage
                        src={resolveProductImage(item, activeBot.templateId, activeBot.category)}
                        alt={item.name}
                        fallbackLabel={item.emoji}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.category} ·{' '}
                        <span
                          className={
                            item.inStock
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }
                        >
                          {item.inStock ? 'Sotuvda' : 'Yashirilgan'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={0}
                      value={priceDrafts[item.id] ?? String(item.price)}
                      onChange={(e) =>
                        setPriceDrafts((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/10 text-xs font-mono tabular-nums text-right outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleQuickPriceSave(item)}
                      className="px-2.5 py-1.5 rounded-lg ft-btn-primary text-[11px] font-semibold"
                    >
                      Saqlash
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleItemStock(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.07] text-[11px] font-medium whitespace-nowrap"
                    >
                      {item.inStock ? 'Yashirish' : 'Yoqish'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeBot && section === 'system' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="ft-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Webhook &amp; Polling boshqaruvi
              </h3>
              <button
                type="button"
                disabled={loadingDiag}
                onClick={() => void refreshDiagnostics()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] dark:text-sky-400"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag ? 'animate-spin' : ''}`} />
                Tekshirish
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-900/[0.06] dark:border-white/[0.07]">
                <span className="text-slate-500">Ulanish rejimi</span>
                <span className="font-mono font-semibold text-slate-950 dark:text-white">
                  {status.connected ? status.mode : 'Ulanmagan'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-900/[0.06] dark:border-white/[0.07]">
                <span className="text-slate-500">Kutilayotgan yangilanishlar</span>
                <span className="font-mono tabular-nums text-slate-950 dark:text-white">
                  {diagnostics?.webhook.pendingUpdateCount ?? 0} ta
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-900/[0.06] dark:border-white/[0.07]">
                <span className="text-slate-500">Oxirgi xatolik</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 truncate max-w-[200px]">
                  {status.lastError || diagnostics?.webhook.lastErrorMessage || 'Yo‘q'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!status.connected || busy}
                onClick={() => void handleSwitchMode('polling', false)}
                className="px-3.5 py-2 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium disabled:opacity-50"
              >
                Polling rejimi
              </button>
              <button
                type="button"
                disabled={!status.connected || busy}
                onClick={() => void handleSwitchMode('webhook', false)}
                className="px-3.5 py-2 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium disabled:opacity-50"
              >
                Webhook (HTTPS)
              </button>
              <button
                type="button"
                disabled={!status.connected || busy}
                onClick={() => void handleSwitchMode(status.mode || 'polling', true)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-medium disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Navbatni tozalash
              </button>
            </div>
          </div>

          <div className="ft-surface rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
              Tozalash va xavfsiz uzish
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Vaqtinchalik savatchalar, xatolar logini yoki jonli buyurtma keshini tozalashingiz, yoki tokenni server xotirasidan butunlay o‘chirib uzishingiz mumkin.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!status.connected}
                onClick={() => void handleReset('carts')}
                className="py-2 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.07] text-xs font-medium disabled:opacity-50"
              >
                Savatchalarni tozalash
              </button>
              <button
                type="button"
                disabled={!status.connected}
                onClick={() => void handleReset('errors')}
                className="py-2 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.07] text-xs font-medium disabled:opacity-50"
              >
                Xatolarni tozalash
              </button>
            </div>
            <button
              type="button"
              disabled={!status.connected}
              onClick={async () => {
                await disconnectLiveBot(activeBot.id);
                setStatus({ connected: false, botId: activeBot.id });
                setDiagnostics(null);
                onNotify('Bot Telegramdan xavfsiz uzildi va token o‘chirildi.');
              }}
              className="w-full py-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              Telegramdan uzish va tokenni tozalash
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
