import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lightbulb,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TelegramAccountUser } from '../context/AuthContext';
import { hapticImpact, hapticSuccess } from '../lib/telegram';

interface TelegramAuthModalProps {
  botLoginConfigured: boolean;
  botUsername: string;
  onClose: () => void;
  onAuthenticated: (user: TelegramAccountUser) => void;
}

const AUTH_IDEAS = [
  'Telegram orqali 1 marta kiring — barcha botlaringiz va buyurtmalaringiz shu hisobga biriktiriladi.',
  'Telefon + SMS orqali kirganingizda Jonli soat va Shaxsiy Avto-javob ham birato‘la faollashadi.',
  'BotUsta Mini Ilova Telegram ichida ochilsa, qayta kod kiritmasdan avtomatik kiradi.',
];

export function TelegramAuthModal({
  botLoginConfigured,
  botUsername,
  onClose,
  onAuthenticated,
}: TelegramAuthModalProps) {
  const [tab, setTab] = useState<'bot' | 'phone'>(botLoginConfigured && botUsername ? 'bot' : 'phone');

  // Bot 1-click deep-link login state
  const [startingBotLogin, setStartingBotLogin] = useState(false);
  const [loginToken, setLoginToken] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [deepLink, setDeepLink] = useState('');
  const [activeBotUsername, setActiveBotUsername] = useState(botUsername);
  const [botConfigured, setBotConfigured] = useState(botLoginConfigured);
  const [copiedLink, setCopiedLink] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  // Phone + SMS login state (via /api/userbot/*)
  const [phone, setPhone] = useState('+998');
  const [smsCode, setSmsCode] = useState('');
  const [password2fa, setPassword2fa] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'code' | 'password'>('phone');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneInfo, setPhoneInfo] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const startBotDeepLink = useCallback(async () => {
    stopPolling();
    setStartingBotLogin(true);
    setBotError(null);
    setLoginToken('');
    setDeepLink('');
    setLoginCode('');
    try {
      const res = await fetch('/api/auth/telegram/code/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        botUsername?: string;
        token?: string;
        code?: string;
        deepLink?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token) {
        setBotError(data?.error || 'Kirish havolasini yaratib bo‘lmadi.');
        return;
      }
      setBotConfigured(Boolean(data.configured));
      setActiveBotUsername(String(data.botUsername || ''));
      setLoginToken(data.token);
      setLoginCode(String(data.code || ''));
      setDeepLink(String(data.deepLink || ''));

      if (data.configured && data.token) {
        const tok = data.token;
        pollRef.current = window.setInterval(async () => {
          try {
            const pRes = await fetch(`/api/auth/telegram/code/poll/${encodeURIComponent(tok)}`, {
              credentials: 'same-origin',
            });
            const pData = (await pRes.json().catch(() => null)) as {
              ok?: boolean;
              confirmed?: boolean;
              expired?: boolean;
              user?: TelegramAccountUser;
            } | null;
            if (pData?.confirmed && pData.user) {
              stopPolling();
              hapticSuccess();
              onAuthenticated(pData.user);
            } else if (pData?.expired) {
              stopPolling();
              setBotError('Havola muddati tugadi. Yangi havola yarating.');
              setLoginToken('');
            }
          } catch {
            // Transient network error; retry on next interval
          }
        }, 2000);
      }
    } catch {
      setBotError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setStartingBotLogin(false);
    }
  }, [onAuthenticated, stopPolling]);

  useEffect(() => {
    if (tab === 'bot' && !loginToken && !startingBotLogin && !botError) {
      void startBotDeepLink();
    }
  }, [tab, loginToken, startingBotLogin, botError, startBotDeepLink]);

  const handleCopyLink = async () => {
    if (!deepLink) return;
    try {
      await navigator.clipboard.writeText(deepLink);
      setCopiedLink(true);
      hapticImpact('light');
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setBotError('Nusxalashda xatolik yuz berdi.');
    }
  };

  const handleSendSmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneBusy(true);
    setPhoneError(null);
    setPhoneInfo(null);
    try {
      const cleanPhone = phone.replace(/[\s()-]/g, '');
      const res = await fetch('/api/userbot/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        phoneMasked?: string;
        isCodeViaApp?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setPhoneError(data?.error || 'Kod yuborib bo‘lmadi.');
        return;
      }
      setPhoneStep('code');
      setPhoneInfo(
        data.isCodeViaApp
          ? `Tasdiqlash kodi Telegram ilovangizga (${data.phoneMasked || cleanPhone}) yuborildi.`
          : `Tasdiqlash kodi SMS orqali (${data.phoneMasked || cleanPhone}) yuborildi.`,
      );
      hapticImpact('light');
    } catch {
      setPhoneError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const finishFromSession = async () => {
    const sRes = await fetch('/api/auth/telegram/session', {
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'BotUsta' },
    });
    const sData = (await sRes.json().catch(() => null)) as {
      ok?: boolean;
      user?: TelegramAccountUser | null;
    } | null;
    if (sData?.ok && sData.user) {
      hapticSuccess();
      onAuthenticated(sData.user);
      return;
    }
    setPhoneError('Sessiyani tasdiqlab bo‘lmadi. Sahifani yangilab qayta urinib ko‘ring.');
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const res = await fetch('/api/userbot/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ code: smsCode.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        needPassword?: boolean;
        phoneMasked?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setPhoneError(data?.error || 'Kod noto‘g‘ri.');
        return;
      }
      if (data.needPassword) {
        setPhoneStep('password');
        setPhoneInfo('Hisobingizda 2FA bulutli parol yoqilgan. Uni kiriting:');
        return;
      }
      await finishFromSession();
    } catch {
      setPhoneError('Tasdiqlashda xatolik yuz berdi.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const res = await fetch('/api/userbot/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ password: password2fa }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        phoneMasked?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setPhoneError(data?.error || '2FA parol noto‘g‘ri.');
        return;
      }
      await finishFromSession();
    } catch {
      setPhoneError('Parolni tekshirishda xatolik yuz berdi.');
    } finally {
      setPhoneBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03060C]/80 p-0 sm:p-4">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0B111C] border border-slate-900/10 dark:border-white/12 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 animate-sheet-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#0284C7]/15 dark:bg-sky-400/15 border border-[#0284C7]/25 flex items-center justify-center text-[#0284C7] dark:text-sky-300 shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white leading-tight">
                Telegram orqali kirish
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Google shart emas — rasmiy Telegram akkauntingiz bilan kiring.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Method Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#0F1726] border border-slate-900/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setTab('bot');
            }}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'bot'
                ? 'ft-btn-primary'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            Bot (1 klik)
          </button>
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              stopPolling();
              setTab('phone');
            }}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold transition-colors ${
              tab === 'phone'
                ? 'ft-btn-primary'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            Telefon + SMS
          </button>
        </div>

        {/* TAB 1: Official Bot 1-Tap Deep Link */}
        {tab === 'bot' && (
          <div className="space-y-4">
            {botError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
                {botError}
              </div>
            )}

            {!botConfigured || !deepLink ? (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  Rasmiy bot tokeni ulanmagan
                </div>
                <p>
                  Render Environment Variables bo‘limiga <code className="font-mono font-semibold">BOTUSTA_BOT_TOKEN</code> ni kiritsangiz, 1 klik bilan Bot orqali kirish avtomatik ishlaydi.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setTab('phone')}
                    className="px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                  >
                    Telefon + SMS bilan kirish
                  </button>
                  <button
                    type="button"
                    onClick={() => void startBotDeepLink()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Qayta tekshirish
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="rounded-2xl bg-sky-500/[0.08] border border-sky-500/20 p-4 space-y-2 text-center">
                  <div className="text-[11px] font-mono text-[#0284C7] dark:text-sky-300 uppercase tracking-wider">
                    Tasdiqlash kodi
                  </div>
                  <div className="font-mono text-3xl font-bold tracking-[0.22em] text-slate-950 dark:text-white tabular-nums">
                    {loginCode || '••••••'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Quyidagi tugmani bosib <strong>@{activeBotUsername}</strong> da <strong>Start</strong> bosing — bu oyna avtomatik ochiladi.
                  </p>
                </div>

                <a
                  href={deepLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl ft-btn-primary text-sm font-semibold"
                >
                  <Send className="w-4 h-4" />
                  Telegramda tasdiqlash
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Havola nusxalandi' : 'Havolani nusxalash'}
                  </button>
                  <button
                    type="button"
                    disabled={startingBotLogin}
                    onClick={() => void startBotDeepLink()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${startingBotLogin ? 'animate-spin' : ''}`} />
                    Yangilash
                  </button>
                </div>

                <div className="text-center text-[11px] font-mono text-slate-400">
                  Tasdiqlash kutilmoqda...
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Phone + SMS / Telegram Code */}
        {tab === 'phone' && (
          <div className="space-y-3.5">
            {phoneInfo && (
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 px-3.5 py-2.5 text-xs text-[#0284C7] dark:text-sky-300">
                {phoneInfo}
              </div>
            )}
            {phoneError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
                {phoneError}
              </div>
            )}

            {phoneStep === 'phone' && (
              <form onSubmit={handleSendSmsCode} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Telegram telefon raqamingiz
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998901234567"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#070C14] border border-slate-900/12 dark:border-white/14 text-sm font-mono text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={phoneBusy}
                  className="w-full py-3 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
                >
                  {phoneBusy ? 'Kod yuborilmoqda...' : 'Tasdiqlash kodi olish'}
                </button>
              </form>
            )}

            {phoneStep === 'code' && (
              <form onSubmit={handleVerifyCode} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Telegram / SMS kodi
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={smsCode}
                    onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="12345"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#070C14] border border-slate-900/12 dark:border-white/14 text-center text-lg font-mono tracking-[0.25em] text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={phoneBusy}
                  className="w-full py-3 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
                >
                  {phoneBusy ? 'Tekshirilmoqda...' : 'Kirishni tasdiqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhoneStep('phone');
                    setSmsCode('');
                    setPhoneError(null);
                  }}
                  className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  Boshqa raqam kiritish
                </button>
              </form>
            )}

            {phoneStep === 'password' && (
              <form onSubmit={handleVerifyPassword} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#0284C7]" />
                    2FA Bulutli parol
                  </label>
                  <input
                    type="password"
                    required
                    value={password2fa}
                    onChange={(e) => setPassword2fa(e.target.value)}
                    placeholder="Telegram 2FA parolingiz"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#070C14] border border-slate-900/12 dark:border-white/14 text-sm text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={phoneBusy}
                  className="w-full py-3 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
                >
                  {phoneBusy ? 'Tekshirilmoqda...' : 'Parolni tasdiqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhoneStep('phone');
                    setSmsCode('');
                    setPassword2fa('');
                    setPhoneError(null);
                  }}
                  className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Boshqa raqam kiritish
                </button>
              </form>
            )}
          </div>
        )}

        {/* Prominent 100% Security Reassurance */}
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-500/30 p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Telegram akkauntingiz 100% xavfsiz saqlanadi
          </div>
          <ul className="space-y-1 text-[11px] text-emerald-900/85 dark:text-emerald-100/85 leading-snug">
            <li className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
              <span>2FA parol va kirish kodi brauzerda umuman saqlanmaydi.</span>
            </li>
            <li className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
              <span>1 bosishda chiqish (logout) va sessiyani yopish mumkin.</span>
            </li>
            <li className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
              <span>Reklama va spam yuborilmaydi — barcha kalitlar serverda himoyalanadi.</span>
            </li>
          </ul>
        </div>

        {/* Practical Ideas Footer */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#080D16] border border-slate-900/[0.06] dark:border-white/[0.08] p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            Foydali maslahatlar
          </div>
          <ul className="space-y-1.5">
            {AUTH_IDEAS.map((idea) => (
              <li key={idea} className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug flex gap-1.5">
                <span className="text-[#0284C7] dark:text-sky-400 shrink-0">•</span>
                <span>{idea}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
