import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Power,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  connectLiveBot,
  disconnectLiveBot,
  fetchLiveBotStatus,
  fetchLiveTelegramOrders,
  sendLiveTestMessage,
  syncLiveBot,
  type LiveBotStatus,
  type LiveTelegramOrder,
} from '../lib/telegramLive';
import type { BotRecord, CatalogItem } from '../types/bot';

interface LiveTelegramPanelProps {
  bot: BotRecord;
  items: CatalogItem[];
  onStatusChange?: (connected: boolean, tgUsername?: string) => void;
  onImportOrders?: (orders: LiveTelegramOrder[]) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

export function LiveTelegramPanel({
  bot,
  items,
  onStatusChange,
  onImportOrders,
  onNotify,
}: LiveTelegramPanelProps) {
  const [token, setToken] = useState('');
  const [mode, setMode] = useState<'polling' | 'webhook'>('polling');
  const [status, setStatus] = useState<LiveBotStatus>({ connected: false, botId: bot.id });
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [testChatId, setTestChatId] = useState(bot.settings.adminIds[0] || '');
  const [sendingTest, setSendingTest] = useState(false);
  const [liveOrdersCount, setLiveOrdersCount] = useState(0);
  const [copiedKey, setCopiedKey] = useState('');

  const copyField = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1500);
  };

  const botFatherHandle = bot.username.endsWith('_bot')
    ? bot.username
    : `${bot.username.slice(0, 28)}_bot`;

  const refreshStatus = async () => {
    const st = await fetchLiveBotStatus(bot.id);
    setStatus(st);
    if (st.connected) {
      const ordData = await fetchLiveTelegramOrders(bot.id);
      setLiveOrdersCount(ordData.orders.length);
    } else {
      setLiveOrdersCount(0);
    }
  };

  useEffect(() => {
    void refreshStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot.id]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanToken = token.trim();
    if (!cleanToken) {
      setErrorMsg('@BotFather bergan tokenni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await connectLiveBot(bot, items, cleanToken, mode);
      if (!res.ok || !res.status) {
        setErrorMsg(res.error || 'Botni ulab bo‘lmadi.');
        return;
      }
      // Clear token from browser memory immediately after server verification
      setToken('');
      setStatus(res.status);
      onStatusChange?.(true, res.status.telegramUsername);
      onNotify(`@${res.status.telegramUsername} Telegramda jonli ishga tushdi!`);
    } catch {
      setErrorMsg('Server bilan aloqa o‘rnatib bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setErrorMsg('');
    try {
      const res = await syncLiveBot(bot, items);
      if (!res.ok || !res.status) {
        setErrorMsg(res.error || 'Yangilashda xatolik yuz berdi.');
        return;
      }
      setStatus(res.status);
      onNotify('Barcha ekranlar, tugmalar va katalog Telegramga yangilandi.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      await disconnectLiveBot(bot.id);
      setStatus({ connected: false, botId: bot.id });
      setLiveOrdersCount(0);
      onStatusChange?.(false);
      onNotify('Bot Telegramdan uzildi va token xotiradan tozalandi.');
    } finally {
      setLoading(false);
    }
  };

  const handleTestMessage = async () => {
    if (!testChatId.trim()) {
      setErrorMsg('O‘z Telegram ID raqamingizni kiriting (masalan: @userinfobot dan olinadi).');
      return;
    }
    setSendingTest(true);
    setErrorMsg('');
    try {
      const res = await sendLiveTestMessage(bot.id, testChatId);
      if (!res.ok) {
        setErrorMsg(res.error || 'Sinov xabari yuborilmadi.');
        return;
      }
      onNotify('Sinov xabari Telegramingizga yuborildi!');
    } finally {
      setSendingTest(false);
    }
  };

  const handlePullOrders = async () => {
    const { orders } = await fetchLiveTelegramOrders(bot.id);
    if (orders.length === 0) {
      onNotify('Hozircha Telegramdan yangi buyurtma kelmagan.');
      return;
    }
    await onImportOrders?.(orders);
    setLiveOrdersCount(orders.length);
  };

  return (
    <div className="ft-surface rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
            Haqiqiy Telegramga bir bosishda ulash
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            @BotFather tokenini kiriting — botingiz hozirning o‘zida haqiqiy Telegramda tugmalar, katalog, savatcha va buyruqlar bilan ishlay boshlaydi.
          </p>
        </div>
        {status.connected && status.telegramUsername && (
          <a
            href={`https://t.me/${status.telegramUsername}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
          >
            Telegramda ochish
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {!status.connected ? (
        <form onSubmit={handleConnect} className="space-y-3.5">
          <div className="space-y-2.5 bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.06] dark:border-white/[0.07] rounded-xl p-3">
            <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside">
              <li>
                Telegramda{' '}
                <a
                  href="https://t.me/BotFather"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[#0284C7] dark:text-sky-400 hover:underline"
                >
                  @BotFather
                </a>{' '}
                ga o‘ting va <span className="font-mono">/newbot</span> yuboring.
              </li>
              <li>Pastdagi tayyor nom va username ni bir bosishda nusxalab yuboring.</li>
              <li>Berilgan tokenni joylab, ishga tushirish tugmasini bosing.</li>
            </ol>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => copyField('cmd', '/newbot')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                {copiedKey === 'cmd' ? <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                <span>/newbot</span>
              </button>
              <button
                type="button"
                onClick={() => copyField('name', bot.name)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                {copiedKey === 'name' ? <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                <span>Nomni nusxa</span>
              </button>
              <button
                type="button"
                onClick={() => copyField('user', botFatherHandle)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                {copiedKey === 'user' ? <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <Copy className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                <span>Username</span>
              </button>
            </div>
            <div className="pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07] text-[11px] text-slate-500 dark:text-slate-400">
              💡 <strong>Maslahat:</strong> @BotFather ga kirmasdan yaratish uchun yuqoridagi <strong>+ Yangi bot → @BotFather siz</strong> bo‘limidan foydalaning.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-8">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                BotFather tokeni
              </label>
              <input
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="1234567890:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Aloqa rejimi
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'polling' | 'webhook')}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              >
                <option value="polling">Avto-polling (tavsiya)</option>
                <option value="webhook">Webhook (HTTPS)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Token bazaga yoki brauzerga saqlanmaydi — faqat server xotirasida himoyalanadi.
            </div>
            <button
              type="submit"
              disabled={loading || !token.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
            >
              <Zap className="w-4 h-4" />
              {loading ? 'Ulanmoqda...' : 'Telegramda ishga tushirish'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  @{status.telegramUsername} jonli ishlayapti
                </span>
              </div>
              <span className="text-[11px] font-mono text-emerald-700/80 dark:text-emerald-300/80 uppercase">
                {status.mode}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Obunachilar</div>
                <div className="font-mono font-semibold text-slate-950 dark:text-white">
                  {status.subscriberCount ?? 0} ta
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Xabar / bosishlar</div>
                <div className="font-mono font-semibold text-slate-950 dark:text-white">
                  {status.updateCount ?? 0} ta
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Buyurtmalar</div>
                <div className="font-mono font-semibold text-slate-950 dark:text-white">
                  {liveOrdersCount} ta
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Telegram Mini Ilova havolasi
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {typeof window !== 'undefined' ? `${window.location.origin}/miniapp/${bot.id}` : `/miniapp/${bot.id}`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/miniapp/${bot.id}`;
                  copyField('miniapp', url);
                  onNotify('Mini Ilova havolasi nusxalandi!');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] font-medium"
              >
                {copiedKey === 'miniapp' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-[#0284C7] dark:text-sky-400" />}
                Nusxa
              </button>
              <a
                href={`/miniapp/${bot.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg ft-btn-primary text-[11px] font-semibold"
              >
                Ochish
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Yangilanmoqda...' : 'O‘zgarishlarni Telegramga yuborish'}
            </button>
            {onImportOrders && (
              <button
                type="button"
                onClick={handlePullOrders}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors"
              >
                Buyurtmalarni yuklash ({liveOrdersCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshStatus()}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
            >
              Yangilash
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/18 text-rose-700 dark:text-rose-300 text-xs font-medium ml-auto transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              Uzish
            </button>
          </div>

          <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={testChatId}
              onChange={(e) => setTestChatId(e.target.value)}
              placeholder="Sinov uchun Telegram ID (masalan: 512345678)"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleTestMessage}
              disabled={sendingTest}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white/[0.1] text-white text-xs font-medium whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTest ? 'Yuborilmoqda...' : 'Test xabar'}
            </button>
          </div>
          {status.lastError && (
            <div className="text-xs text-amber-700 dark:text-amber-300">
              Oxirgi xabar: {status.lastError}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
