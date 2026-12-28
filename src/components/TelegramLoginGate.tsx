import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ExternalLink,
  Eye,
  Headphones,
  KeyRound,
  Lightbulb,
  Loader2,
  Lock,
  Moon,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import castleHeroImg from '../assets/images/hogwarts_hero_castle_1798430849601.jpg';
import crestEmblemImg from '../assets/images/hogwarts_crest_emblem_1798430850182.jpg';
import type { TelegramAccountUser } from '../context/AuthContext';
import { BOT_TEMPLATES } from '../data/templates';
import { isInTelegram } from '../lib/telegram';

interface TelegramLoginGateProps {
  botLoginConfigured: boolean;
  userbotConfigured: boolean;
  botUsername: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (user: TelegramAccountUser) => void;
  /** Passed ONLY when server auth providers are not yet configured in preview sandbox. */
  onEnterPreview?: () => void;
}

type GateMethod = 'bot' | 'phone';

const SECURITY_GUARANTEES = [
  '2FA bulutli parolingiz va kirish kodingiz brauzerda umuman saqlanmaydi.',
  'Kirish faqat rasmiy Telegram protokoli orqali serverda imzo bilan tekshiriladi.',
  'Istalgan payt 1 bosishda hisobdan chiqish (logout) va sessiyani yopish mumkin.',
  'Akkauntingizdan ruxsatsiz reklama, spam yoki yashirin xabarlar yuborilmaydi.',
];

const LOGIN_IDEAS = [
  '1 marta Telegram bilan kirib, barcha 42 ta bot shabloni va buyurtmalaringizni boshqaring.',
  'Telefon + SMS orqali kirganingizda Jonli soat va Shaxsiy Avto-javob ham birato‘la ulanadi.',
  'BotUsta Mini Ilova Telegram ichida ochilsa, qayta kod kiritmasdan avtomatik kiradi.',
];

export function TelegramLoginGate({
  botLoginConfigured,
  userbotConfigured,
  botUsername,
  isDark,
  onToggleTheme,
  onAuthenticated,
  onEnterPreview,
}: TelegramLoginGateProps) {
  const [method, setMethod] = useState<GateMethod>(botLoginConfigured ? 'bot' : 'phone');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  // Bot deep-link login state
  const [botToken, setBotToken] = useState('');
  const [botCode, setBotCode] = useState('');
  const [deepLink, setDeepLink] = useState('');
  const [polling, setPolling] = useState(false);

  // Phone + SMS + 2FA state
  const [phone, setPhone] = useState('+998');
  const [smsCode, setSmsCode] = useState('');
  const [password, setPassword] = useState('');
  const [phoneStep, setPhoneStep] = useState<'phone' | 'code' | 'password'>('phone');

  const anyConfigured = botLoginConfigured || userbotConfigured;

  useEffect(() => {
    if (!polling || !botToken) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/telegram/code/poll/${encodeURIComponent(botToken)}`, {
          credentials: 'same-origin',
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          confirmed?: boolean;
          expired?: boolean;
          user?: TelegramAccountUser;
        } | null;
        if (data?.confirmed && data.user) {
          setPolling(false);
          onAuthenticated(data.user);
        } else if (data?.expired) {
          setPolling(false);
          setError('Kirish havolasining muddati tugadi. Qaytadan boshlang.');
        }
      } catch {
        // Retry silently on transient network glitches
      }
    }, 1800);
    return () => window.clearInterval(timer);
  }, [polling, botToken, onAuthenticated]);

  const finishFromServerSession = async (): Promise<boolean> => {
    const sRes = await fetch('/api/auth/telegram/session', {
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'BotUsta' },
    });
    const sData = (await sRes.json().catch(() => null)) as {
      ok?: boolean;
      user?: TelegramAccountUser | null;
    } | null;
    if (sData?.ok && sData.user) {
      onAuthenticated(sData.user);
      return true;
    }
    setError('Sessiyani tasdiqlab bo‘lmadi. Sahifani yangilab qayta urinib ko‘ring.');
    return false;
  };

  const startBotLogin = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/telegram/code/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        token?: string;
        code?: string;
        deepLink?: string;
        error?: string;
      } | null;
      if (!data?.ok) {
        setError(data?.error || 'Bot orqali kirishni boshlab bo‘lmadi.');
        return;
      }
      if (!data.configured || !data.deepLink) {
        setError('Serverda BOTUSTA_BOT_TOKEN sozlanmagan. Render Environment Variables ga tokenni kiriting yoki Telefon + SMS usulidan foydalaning.');
        return;
      }
      setBotToken(data.token || '');
      setBotCode(data.code || '');
      setDeepLink(data.deepLink);
      setPolling(true);
    } catch {
      setError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setLoading(false);
    }
  };

  const sendSmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanPhone = phone.replace(/[\s()-]/g, '');
    if (!/^\+\d{9,15}$/.test(cleanPhone)) {
      setError('Telefon raqamni xalqaro formatda kiriting: +998901234567');
      return;
    }
    setLoading(true);
    try {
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
        setError(data?.error || 'Tasdiqlash kodini yuborib bo‘lmadi.');
        return;
      }
      setPhoneStep('code');
      setInfo(
        data.isCodeViaApp
          ? `Tasdiqlash kodi Telegram ilovangizga (${data.phoneMasked || cleanPhone}) yuborildi.`
          : `Tasdiqlash kodi SMS orqali (${data.phoneMasked || cleanPhone}) yuborildi.`,
      );
    } catch {
      setError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setLoading(false);
    }
  };

  const verifySmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = smsCode.replace(/\D/g, '').slice(0, 8);
    if (cleanCode.length < 4) {
      setError('Telegram yoki SMS orqali kelgan kodni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/userbot/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        needPassword?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Kod noto‘g‘ri yoki muddati tugagan.');
        return;
      }
      if (data.needPassword) {
        setPhoneStep('password');
        setInfo('Hisobingizda 2FA bulutli parol yoqilgan. Davom etish uchun uni kiriting.');
        return;
      }
      await finishFromServerSession();
    } catch {
      setError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setLoading(false);
    }
  };

  const verify2faPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('2FA bulutli parolni kiriting.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/userbot/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        credentials: 'same-origin',
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || '2FA parol noto‘g‘ri.');
        return;
      }
      await finishFromServerSession();
    } catch {
      setError('Server bilan aloqa o‘rnatilmadi.');
    } finally {
      setLoading(false);
    }
  };

  const resetPhoneFlow = () => {
    setPhoneStep('phone');
    setSmsCode('');
    setPassword('');
    setError('');
    setInfo('');
  };

  return (
    <div className="relative min-h-dvh w-full bg-[#F5F0E6] dark:bg-[#09080E] text-[#1C1610] dark:text-[#F4EFE4] flex flex-col overflow-x-hidden">
      {/* Subtle full-bleed Hogwarts castle twilight background on dark mode */}
      <img
        src={castleHeroImg}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="hidden dark:block pointer-events-none fixed inset-0 w-full h-full object-cover opacity-22"
      />
      <div
        aria-hidden="true"
        className="hidden dark:block pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 35%, rgba(9,8,14,0.45) 0%, rgba(9,8,14,0.92) 78%, #09080E 100%)',
        }}
      />

      {/* Top Bar */}
      <header className="relative z-10 px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between border-b border-[var(--hp-border)] ft-chrome">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full overflow-hidden border border-[#D4AF37]/45 bg-[#09080E] shrink-0">
            <img
              src={crestEmblemImg}
              alt="BotUsta"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-105"
            />
          </div>
          <div className="leading-tight">
            <div className="font-display text-base font-bold tracking-[0.04em] text-[#1C1610] dark:text-[#F4EFE4]">
              BotUsta
            </div>
            <div className="text-[10px] font-mono hp-accent-text">
              Telegram Mini App Platforma
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Mavzuni o‘zgartirish"
          className="w-9 h-9 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-[#5A4E3E] dark:text-[#E2BA50]"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main Split Gate — Login Card renders FIRST on mobile so Telefon + SMS inputs are immediately visible */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start lg:items-center">
        {/* Login Card (Mobile first!) */}
        <section className="order-1 lg:order-2 lg:col-span-6 w-full">
          <div className="rounded-3xl bg-[#FFFDF8] dark:bg-[#12101A] border border-[var(--hp-border)] p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                  Telegram akkaunt bilan kirish
                </h2>
                <p className="text-xs text-[#6A5D4B] dark:text-[#ABA18D] mt-0.5">
                  {isInTelegram()
                    ? 'Mini Ilova orqali avtomatik tekshirish tayyor'
                    : 'Telefon raqam + SMS yoki rasmiy bot orqali kiring'}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl ft-btn-primary flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
            </div>

            {/* Method Selector */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EFE8D9] dark:bg-[#0B0912] border border-[var(--hp-border)]">
              <button
                type="button"
                onClick={() => {
                  setMethod('phone');
                  setError('');
                  setInfo('');
                }}
                className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  method === 'phone'
                    ? 'ft-btn-primary'
                    : 'text-[#5A4E3E] dark:text-[#ABA18D]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Telefon + SMS
              </button>
              <button
                type="button"
                onClick={() => {
                  setMethod('bot');
                  setError('');
                  setInfo('');
                }}
                className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  method === 'bot'
                    ? 'ft-btn-primary'
                    : 'text-[#5A4E3E] dark:text-[#ABA18D]'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                Bot (1 bosish)
              </button>
            </div>

            {method === 'phone' ? (
              <form
                onSubmit={
                  phoneStep === 'phone'
                    ? sendSmsCode
                    : phoneStep === 'code'
                      ? verifySmsCode
                      : verify2faPassword
                }
                className="space-y-3"
              >
                {phoneStep === 'phone' && (
                  <>
                    <div>
                      <label
                        htmlFor="gate-phone-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                      >
                        Telegram telefon raqamingiz
                      </label>
                      <input
                        id="gate-phone-input"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+998 90 123 45 67"
                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.14] dark:border-white/[0.16] text-base font-mono text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Xalqaro format: +998 90 123 45 67 (kod Telegram ilovasi yoki SMS ga keladi)
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] rounded-2xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                      Tasdiqlash kodini yuborish
                    </button>
                  </>
                )}

                {phoneStep === 'code' && (
                  <>
                    <div>
                      <label
                        htmlFor="gate-code-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                      >
                        Telegram / SMS tasdiqlash kodi
                      </label>
                      <input
                        id="gate-code-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={smsCode}
                        onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        placeholder="12345"
                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.14] dark:border-white/[0.16] text-center text-xl font-mono tracking-[0.28em] text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || smsCode.trim().length < 4}
                      className="w-full min-h-[48px] rounded-2xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-sm font-bold disabled:opacity-50"
                    >
                      {loading ? 'Tekshirilmoqda...' : 'Kirishni tasdiqlash'}
                    </button>
                    <button
                      type="button"
                      onClick={resetPhoneFlow}
                      className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Boshqa raqam kiritish
                    </button>
                  </>
                )}

                {phoneStep === 'password' && (
                  <>
                    <div>
                      <label
                        htmlFor="gate-2fa-input"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5 inline-flex items-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" />
                        2FA Bulutli parol (Two-Step Verification)
                      </label>
                      <input
                        id="gate-2fa-input"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Telegram 2FA parolingiz"
                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.14] dark:border-white/[0.16] text-base text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !password}
                      className="w-full min-h-[48px] rounded-2xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-sm font-bold disabled:opacity-50"
                    >
                      {loading ? 'Tekshirilmoqda...' : 'Parolni tasdiqlash'}
                    </button>
                    <button
                      type="button"
                      onClick={resetPhoneFlow}
                      className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Boshqa raqam kiritish
                    </button>
                  </>
                )}
              </form>
            ) : (
              <div className="space-y-3.5">
                {!deepLink ? (
                  <>
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.06] dark:border-white/[0.07] p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        Eng tez va xavfsiz kirish usuli
                      </div>
                      <p>
                        {botUsername
                          ? `@${botUsername} botida «Start» tugmasini bosasiz — hisobingiz 2 soniyada ochiladi.`
                          : 'Tugmani bosganingizda rasmiy BotUsta botiga bir martalik xavfsiz havola yaratiladi.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void startBotLogin()}
                      className="w-full min-h-[48px] rounded-2xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      Telegram bot orqali kirish
                    </button>
                  </>
                ) : (
                  <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-500/30 p-4 space-y-3 text-center">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Tasdiqlash kodi:{' '}
                      <span className="font-mono text-base text-[#0284C7] dark:text-sky-300 tracking-widest">
                        {botCode}
                      </span>
                    </div>
                    <a
                      href={deepLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] rounded-2xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      Telegramni ochib tasdiqlash
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <div className="flex items-center justify-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
                      Telegramda tasdiqlashingiz kutilmoqda...
                    </div>
                  </div>
                )}
              </div>
            )}

            {info && (
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2.5 text-xs text-[#0284C7] dark:text-sky-300 leading-relaxed">
                {info}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2.5 text-xs text-rose-600 dark:text-rose-300 leading-relaxed">
                {error}
              </div>
            )}

            {/* Prominent Security Guarantee Card */}
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/[0.08] border border-emerald-500/30 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Telegram akkauntingiz 100% xavfsiz saqlanadi
              </div>
              <ul className="space-y-1">
                {SECURITY_GUARANTEES.map((item) => (
                  <li
                    key={item}
                    className="text-[11px] text-emerald-900/85 dark:text-emerald-100/85 leading-snug flex items-start gap-1.5"
                  >
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {!anyConfigured && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <div className="font-bold">Preview rejimi — Render kalitlari kiritilmagan</div>
                <p className="leading-relaxed text-[11.5px]">
                  Haqiqiy SMS/Bot kirish ishlashi uchun Render Environment Variables ga{' '}
                  <code className="font-mono font-semibold">BOTUSTA_BOT_TOKEN</code>,{' '}
                  <code className="font-mono font-semibold">TG_API_ID</code>,{' '}
                  <code className="font-mono font-semibold">TG_API_HASH</code> va{' '}
                  <code className="font-mono font-semibold">ADMIN_CHAT_ID</code> ni kiriting. Ular ulangach kirish majburiy bo‘ladi.
                </p>
                {onEnterPreview && (
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    className="w-full min-h-[42px] rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-950 dark:text-amber-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Ilovani ko‘rib chiqish (preview rejimi)
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Brand Showcase & Login Ideas (Second on mobile, left column on desktop) */}
        <section className="order-2 lg:order-1 lg:col-span-6 space-y-4 sm:space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-500/12 border border-sky-500/25 text-xs font-mono font-semibold text-[#0284C7] dark:text-sky-300">
            <Lock className="w-3.5 h-3.5" />
            Majburiy Telegram Kirish
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            Telegram bot va Mini Ilovalar markaziga xush kelibsiz
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
            Botlaringiz, majburiy obuna kanallari, Jonli Soat va buyurtmalaringiz shaxsiy Telegram akkauntingizga xavfsiz bog‘lanadi. Google akkaunt talab qilinmaydi.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { icon: Bot, title: `${BOT_TEMPLATES.length} ta tayyor shablon`, desc: 'Har biri o‘z Mini Ilovasi bilan' },
              { icon: Sparkles, title: '@BotFather siz yaratish', desc: '1 bosishda avtomatik ishga tushadi' },
              { icon: Users, title: 'Majburiy obuna', desc: 'Ochiq va yopiq -100... kanallar' },
              { icon: Headphones, title: 'Reklamasiz Musiqa & Mafia', desc: '0% reklama & 5 ta o‘yin rejimi' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white dark:bg-[#0D131D] border border-slate-900/[0.08] dark:border-white/[0.1] p-3.5 flex items-start gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-950 dark:text-white">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0D131D] border border-slate-900/[0.08] dark:border-white/[0.1] p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              Foydali g‘oyalar va maslahatlar
            </div>
            <ul className="space-y-1.5">
              {LOGIN_IDEAS.map((idea) => (
                <li
                  key={idea}
                  className="text-xs text-slate-600 dark:text-slate-300 leading-snug flex gap-2"
                >
                  <span className="text-[#0284C7] dark:text-sky-400 shrink-0">•</span>
                  <span>{idea}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
