import {
  Check,
  Copy,
  ExternalLink,
  Lightbulb,
  Megaphone,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { FORCE_SUB_TEMPLATE_IDS, VIP_AUTO_TEMPLATE_IDS } from '../data/templates';
import { BOT_EMOJIS, PAYMENT_PROVIDERS_META, sanitizeUsername } from '../lib/format';
import { inspectLiveToken } from '../lib/telegramLive';
import { LIMITS, type BotTemplate } from '../types/bot';

interface CreateBotModalProps {
  template: BotTemplate | null; // null = blank custom bot
  onClose: () => void;
  onOpenAuth?: () => void;
  onCreate: (
    name: string,
    username: string,
    emoji: string,
    token?: string,
    forceSub?: { enabled: boolean; channels: string[] },
  ) => Promise<void>;
}

const USERNAME_SUFFIXES = ['_uz_bot', '_shop_bot', '_online_bot', '_pro_bot', '_hub_bot'];

function makeSuggestedUsername(raw: string, suffix?: string): string {
  const base = sanitizeUsername(raw)
    .replace(/_(uz|shop|online|pro|hub)?_?bot$/i, '')
    .slice(0, 20) || 'mening_bot';
  if (suffix) {
    return `${base}${suffix}`.slice(0, 32);
  }
  const rand = Math.floor(100 + Math.random() * 899);
  return `${base}_${rand}_bot`.slice(0, 32);
}

const CREATION_IDEAS = [
  'Username oxiri albatta _bot bilan tugashi va esda qolarli bo‘lishi kerak.',
  'Majburiy obunani yoqsangiz, har bir yangi foydalanuvchi avval kanalingizga a’zo bo‘ladi.',
  'Avtomatik yaratishda bot tavsifi va qisqa bio ham o‘zi to‘ldiriladi.',
];

export function CreateBotModal({ template, onClose, onOpenAuth, onCreate }: CreateBotModalProps) {
  const [name, setName] = useState(template ? template.name : '');
  const [username, setUsername] = useState(
    template ? template.defaultUsername : 'mening_yangi_bot',
  );
  const [emoji, setEmoji] = useState(template ? template.avatarEmoji : '🤖');
  const [showEmojis, setShowEmojis] = useState(false);
  const [connectMode, setConnectMode] = useState<'auto' | 'manual'>('auto');
  const [userbotConnected, setUserbotConnected] = useState<boolean | null>(null);
  const [userbotAccount, setUserbotAccount] = useState<string>('');
  const [autoCreating, setAutoCreating] = useState(false);
  const [autoStatus, setAutoStatus] = useState('');
  const [token, setToken] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [verifiedBot, setVerifiedBot] = useState<{
    id: number;
    first_name: string;
    username: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');
  const hasVipAuto = template ? VIP_AUTO_TEMPLATE_IDS.has(template.id) : false;
  const hasForceSub = template ? FORCE_SUB_TEMPLATE_IDS.has(template.id) : false;

  const [forceSubEnabled, setForceSubEnabled] = useState(false);
  const [forceSubChannels, setForceSubChannels] = useState<string[]>([]);
  const [channelInput, setChannelInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/userbot/status', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((data: { ok?: boolean; connected?: boolean; accountFirstName?: string; username?: string }) => {
        if (!active) return;
        const connected = Boolean(data?.ok && data.connected);
        setUserbotConnected(connected);
        if (connected) {
          setUserbotAccount(
            data.username ? `@${data.username}` : data.accountFirstName || 'Telegram akkaunt',
          );
        }
      })
      .catch(() => {
        if (active) setUserbotConnected(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const addForceSubChannel = (raw?: string) => {
    const clean = (raw ?? channelInput).trim();
    if (!clean || forceSubChannels.length >= LIMITS.MAX_FORCE_SUB_CHANNELS) return;
    const isPrivateId = /^-100\d{6,16}$/.test(clean);
    const formatted = isPrivateId
      ? clean
      : clean.startsWith('@')
        ? clean
        : `@${clean.replace(/^https?:\/\/t\.me\//i, '').replace(/\/.*$/, '')}`;
    if (!formatted || formatted === '@' || forceSubChannels.includes(formatted)) return;
    setForceSubChannels((prev) => [...prev, formatted]);
    if (!raw) setChannelInput('');
  };

  const previewHandle = sanitizeUsername(
    verifiedBot?.username || username || 'mening_bot',
  );
  const telegramReadyHandle = previewHandle.endsWith('bot')
    ? previewHandle
    : `${previewHandle.slice(0, 28)}_bot`;

  const copyField = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1500);
  };

  const handleVerifyToken = async (rawToken?: string) => {
    const clean = (rawToken ?? token).trim();
    if (!clean) {
      setErrorMsg('@BotFather bergan tokenni kiriting.');
      return;
    }
    setInspecting(true);
    setErrorMsg('');
    try {
      const res = await inspectLiveToken(clean);
      if (!res.ok || !res.bot) {
        setVerifiedBot(null);
        setErrorMsg(res.error || 'Token tasdiqlanmadi.');
        return;
      }
      setVerifiedBot(res.bot);
      if (res.bot.first_name) setName(res.bot.first_name);
      if (res.bot.username) setUsername(res.bot.username);
    } catch {
      setErrorMsg('Server bilan aloqa o‘rnatib bo‘lmadi.');
    } finally {
      setInspecting(false);
    }
  };

  // Real zero-BotFather automatic bot creation via authenticated Telegram session
  const handleAutoCreateBot = async () => {
    const cleanName = name.trim();
    if (forceSubEnabled && forceSubChannels.length === 0) {
      setErrorMsg('Majburiy obuna yoqilgan. Avval haqiqiy Telegram kanal username yoki ID sini qo‘shing.');
      return;
    }
    if (cleanName.length < 2) {
      setErrorMsg('Avval bot nomini kiriting (kamida 2 ta belgi).');
      return;
    }
    setErrorMsg('');
    setAutoCreating(true);
    setAutoStatus('Telegram bilan bog‘lanmoqda va bot yaratilmoqda...');
    try {
      const res = await fetch('/api/userbot/create-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: cleanName,
          username: telegramReadyHandle,
          description: template?.description?.slice(0, 480) || `${cleanName} — BotUsta orqali yaratilgan rasmiy Telegram bot.`,
          about: template?.shortTagline?.slice(0, 115) || `${cleanName} rasmiy boti`,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        name?: string;
        username?: string;
        token?: string;
        errorCode?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token) {
        if (data?.errorCode === 'username_taken') {
          setUsername(makeSuggestedUsername(cleanName));
        }
        setErrorMsg(data?.error || 'Botni avtomatik yaratib bo‘lmadi.');
        setAutoStatus('');
        return;
      }

      const finalUsername = data.username || telegramReadyHandle;
      setUsername(finalUsername);
      setVerifiedBot({
        id: 0,
        first_name: data.name || cleanName,
        username: finalUsername,
      });
      setAutoStatus(`@${finalUsername} yaratildi! BotUsta ga ulanmoqda...`);
      await onCreate(
        data.name || cleanName,
        sanitizeUsername(finalUsername),
        emoji,
        data.token,
        {
          enabled: forceSubEnabled,
          channels: forceSubEnabled ? forceSubChannels : [],
        },
      );
    } catch {
      setErrorMsg('Server bilan aloqa o‘rnatib bo‘lmadi.');
      setAutoStatus('');
    } finally {
      setAutoCreating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (forceSubEnabled && forceSubChannels.length === 0) {
      setErrorMsg('Majburiy obuna yoqilgan. Avval haqiqiy Telegram kanal username yoki ID sini qo‘shing.');
      return;
    }
    const finalName = (verifiedBot?.first_name || name).trim();
    if (finalName.length < 2) {
      setErrorMsg('Bot nomi kamida 2 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    if (creating || autoCreating) return;
    setCreating(true);
    try {
      const cleanToken = token.trim();
      await onCreate(
        finalName,
        sanitizeUsername(verifiedBot?.username || username),
        emoji,
        cleanToken || undefined,
        {
          enabled: forceSubEnabled,
          channels: forceSubEnabled ? forceSubChannels : [],
        },
      );
      setToken('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Bot yaratishda xatolik yuz berdi. Qaytadan urinib ko‘ring.',
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03060C]/80 p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white dark:bg-[#0D131D] border border-slate-900/10 dark:border-white/12 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 animate-sheet-up max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              {template ? 'Shablondan bot yaratish' : 'Yangi bot yaratish'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {template
                ? `${template.name} · ${template.nodes.length} ekran · ${template.commands.length} buyruq · ${template.sampleItems.length} namuna`
                : 'Noldan boshlang va o‘zingiz istagan menyuni tuzing'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowEmojis(!showEmojis)}
            title="Emoji belgisini o‘zgartirish"
            className="w-12 h-12 rounded-2xl text-2xl flex items-center justify-center text-white shrink-0 ring-1 ring-white/20"
            style={{ backgroundColor: template?.accentColor || '#0284C7' }}
          >
            {emoji}
          </button>
          <div className="flex-1 min-w-0">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Bot nomi</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Masalan: Baraka Do‘koni"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>
        </div>

        {showEmojis && (
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] grid grid-cols-10 gap-1">
            {BOT_EMOJIS.map((em, i) => (
              <button
                key={`${em}-${i}`}
                type="button"
                onClick={() => {
                  setEmoji(em);
                  setShowEmojis(false);
                }}
                className="h-8 rounded-lg hover:bg-slate-200 dark:hover:bg-white/[0.08] text-base"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Telegram username
            </label>
            <button
              type="button"
              onClick={() => {
                setVerifiedBot(null);
                setUsername(makeSuggestedUsername(name || username));
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0284C7] dark:text-sky-400 hover:underline"
            >
              <RefreshCw className="w-3 h-3" />
              Bo‘sh variant
            </button>
          </div>
          <div className="flex items-center px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] focus-within:border-[#0284C7] dark:focus-within:border-sky-400">
            <span className="text-slate-400 font-mono text-sm mr-1">@</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setVerifiedBot(null);
              }}
              className="w-full bg-transparent text-sm font-mono outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1.5">
            {USERNAME_SUFFIXES.map((sfx) => {
              const cand = makeSuggestedUsername(name || 'mening', sfx);
              return (
                <button
                  key={sfx}
                  type="button"
                  onClick={() => {
                    setVerifiedBot(null);
                    setUsername(cand);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-500/12 dark:bg-white/[0.06] dark:hover:bg-sky-400/15 text-[10.5px] font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors"
                >
                  {sfx}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Tayyor manzil:</span>
            <span className="font-mono text-[#0284C7] dark:text-sky-400 truncate">
              t.me/{telegramReadyHandle}
            </span>
          </div>
        </div>

        {/* Direct Force-Subscribe Setup right at bot creation */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-950 dark:text-white">
                  Majburiy kanalga obuna
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Botni ishlatishdan oldin kanalingizga a’zo bo‘lishini so‘raydi
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={forceSubEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setForceSubEnabled(next);
                }}
                className="sr-only peer"
              />
              <div className="w-10 h-5.5 bg-slate-200 dark:bg-white/[0.1] rounded-full peer peer-checked:bg-[#0284C7] dark:peer-checked:bg-sky-400 transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-[18px] after:w-[18px] after:transition-transform peer-checked:after:translate-x-[18px]" />
            </label>
          </div>

          {forceSubEnabled && (
            <div className="space-y-2 pt-1">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addForceSubChannel();
                    }
                  }}
                  placeholder="@kanal_username yoki -100..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#0D131D] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => addForceSubChannel()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl ft-btn-primary text-xs font-semibold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Qo‘shish
                </button>
              </div>
              {forceSubChannels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {forceSubChannels.map((ch) => (
                    <span
                      key={ch}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0D131D] border border-slate-900/[0.08] dark:border-white/[0.1] text-[11px] font-mono text-slate-800 dark:text-slate-100"
                    >
                      {ch}
                      <button
                        type="button"
                        aria-label="O‘chirish"
                        onClick={() => setForceSubChannels((prev) => prev.filter((x) => x !== ch))}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Real tekshiruv ishlashi uchun botingizni kanalga <strong>Admin</strong> qilib qo‘shing.
              </div>
            </div>
          )}
        </div>

        {/* Bot Connection Mode: 1) Auto WITHOUT @BotFather  2) Manual Token / @BotFather */}
        <div className="rounded-2xl bg-sky-500/[0.05] dark:bg-sky-400/[0.06] border border-sky-500/20 dark:border-sky-400/20 p-3.5 space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white dark:bg-[#080E18] border border-slate-900/[0.07] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setConnectMode('auto')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg text-[11.5px] font-semibold transition-colors ${
                connectMode === 'auto'
                  ? 'ft-btn-primary'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Rocket className="w-3.5 h-3.5 shrink-0" />
              @BotFather siz
            </button>
            <button
              type="button"
              onClick={() => setConnectMode('manual')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 rounded-lg text-[11.5px] font-semibold transition-colors ${
                connectMode === 'manual'
                  ? 'ft-btn-primary'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              Token bilan
            </button>
          </div>

          {connectMode === 'auto' ? (
            <div className="space-y-2.5 text-xs">
              {userbotConnected ? (
                <>
                  <div className="flex items-center gap-2 text-[11.5px] text-emerald-700 dark:text-emerald-300 font-medium">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Ulangan: <strong>{userbotAccount}</strong> — @BotFather ga kirmasdan 1 bosishda bot ochamiz!
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Server sizning nomingizdan yangi bot yaratadi, tavsif/bio qo‘yadi va tokenni darhol BotUsta ga jonli ulaydi.
                  </p>
                  {autoStatus && (
                    <div className="px-3 py-2 rounded-xl bg-sky-500/12 border border-sky-500/25 text-[11px] font-medium text-[#0284C7] dark:text-sky-300">
                      {autoStatus}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={autoCreating || creating || name.trim().length < 2}
                    onClick={() => void handleAutoCreateBot()}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {autoCreating ? 'Bot yaratilmoqda (3–6 soniya)...' : 'Avtomatik yaratish (@BotFather siz)'}
                  </button>
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong>@BotFather ga kirmasdan</strong> real bot yaratish uchun Telegram akkauntingizni 1 marta <strong>Telefon + SMS</strong> orqali ulang. Keyin barcha botlar 1 bosishda avtomatik ochiladi!
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Telegram ulash (1 daqiqa)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConnectMode('manual')}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      Token bor / Keyinroq ulash
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => copyField('cmd', '/newbot')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] font-mono text-slate-800 dark:text-slate-100 hover:border-[#0284C7]/50 transition-colors"
                >
                  {copiedKey === 'cmd' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-[#0284C7] dark:text-sky-400" />}
                  /newbot
                </button>
                <button
                  type="button"
                  onClick={() => copyField('name', name.trim() || 'Mening Botim')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] text-slate-800 dark:text-slate-100 hover:border-[#0284C7]/50 transition-colors truncate"
                >
                  {copiedKey === 'name' ? <Check className="w-3 h-3 text-emerald-500 shrink-0" /> : <Copy className="w-3 h-3 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                  <span className="truncate">Nomni nusxa</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyField('user', telegramReadyHandle)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] font-mono text-slate-800 dark:text-slate-100 hover:border-[#0284C7]/50 transition-colors truncate"
                >
                  {copiedKey === 'user' ? <Check className="w-3 h-3 text-emerald-500 shrink-0" /> : <Copy className="w-3 h-3 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                  <span className="truncate">Username</span>
                </button>
              </div>

              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-sky-500/30 dark:border-sky-400/30 text-xs font-semibold text-[#0284C7] dark:text-sky-300 hover:bg-sky-500/10 transition-colors"
              >
                @BotFather ni ochish va token olish
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <div className="pt-1 space-y-1.5">
                <label className="block text-[11px] text-slate-600 dark:text-slate-300">
                  Tokenni joylang (ixtiyoriy — darhol jonli ulanadi):
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="password"
                    autoComplete="off"
                    value={token}
                    onChange={(e) => {
                      setToken(e.target.value);
                      setVerifiedBot(null);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="1234567890:AAHdqTcv..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={inspecting || !token.trim()}
                    onClick={() => void handleVerifyToken()}
                    className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white/[0.1] text-white text-xs font-medium whitespace-nowrap disabled:opacity-40"
                  >
                    {inspecting ? '...' : 'Tekshirish'}
                  </button>
                </div>
                {verifiedBot && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    Topildi: {verifiedBot.first_name} (@{verifiedBot.username}) — yaratishda avtomatik ulanadi!
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
            <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
            Tokenlar server logs va brauzer xotirasida saqlanmaydi.
          </div>
        </div>

        {/* Ready ideas strip */}
        <div className="p-3 rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.07] dark:border-white/[0.08] space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            Tezkor g‘oyalar
          </div>
          {CREATION_IDEAS.map((tip) => (
            <div key={tip} className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug flex gap-1.5">
              <span className="text-[#0284C7] dark:text-sky-400 shrink-0">•</span>
              <span>{tip}</span>
            </div>
          ))}
        </div>

        {template && (
          <div className="p-3 rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.07] dark:border-white/[0.08] grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5 tabular-nums">
              <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <span>{template.nodes.length} ekran · {template.commands.length} buyruq</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <span className="truncate">
                {template.recommendedPayments
                  .slice(0, 3)
                  .map((p) => PAYMENT_PROVIDERS_META[p].name.split(' ')[0])
                  .join(' · ')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 col-span-2">
              <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <span>
                {hasForceSub && hasVipAuto
                  ? 'Majburiy obuna + avtomatik VIP kanal havolasi tayyor'
                  : hasForceSub
                    ? 'Majburiy obuna tekshiruvi yoqilgan'
                    : hasVipAuto
                      ? 'To‘lovdan keyin avtomatik VIP havola yoqilgan'
                      : 'SALOM10 promokodi va tayyor katalog qo‘shiladi'}
              </span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]"
          >
            Bekor qilish
          </button>
          <button
            type="submit"
            disabled={creating || autoCreating || name.trim().length < 2}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
          >
            {token.trim() && <Zap className="w-4 h-4" />}
            {creating
              ? token.trim()
                ? 'Yaratilib ulanmoqda...'
                : 'Yaratilmoqda...'
              : token.trim()
                ? 'Yaratish va Telegramga ulash'
                : 'Hozir yaratish (keyin ulayman)'}
          </button>
        </div>
      </form>
    </div>
  );
}
