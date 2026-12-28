import {
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AiPersonaConfig } from '../data/aiAutoReply';
import type { ClockConfig, PersonalAutoReplyConfig } from '../data/telegramServices';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import {
  disconnectUserbot,
  fetchUserbotStatus,
  sendUserbotCode,
  syncUserbotNow,
  updateUserbotConfig,
  verifyUserbotCode,
  verifyUserbotPassword,
  type UserbotStatusResponse,
} from '../lib/userbotLive';

interface PersonalProfileLiveCardProps {
  clockCfg: ClockConfig;
  autoReplyCfg: PersonalAutoReplyConfig;
  aiConfig?: AiPersonaConfig;
  canUseClock?: boolean;
  canUseAutoReply?: boolean;
  planName?: string;
  onStatusChange?: (status: UserbotStatusResponse) => void;
  onNotify: (msg: string) => void;
  onDownloadSuite: () => void;
}

type LoginStep = 'phone' | 'code' | 'password';

export function PersonalProfileLiveCard({
  clockCfg,
  autoReplyCfg,
  aiConfig,
  canUseClock = true,
  canUseAutoReply = true,
  planName = 'Start',
  onStatusChange,
  onNotify,
  onDownloadSuite,
}: PersonalProfileLiveCardProps) {
  const [status, setStatus] = useState<UserbotStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [step, setStep] = useState<LoginStep>('phone');
  const [phone, setPhone] = useState('+998');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [isCodeViaApp, setIsCodeViaApp] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchUserbotStatus();
      setStatus(data);
      onStatusChange?.(data);
      if (data.pendingPhone && !data.connected) {
        setStep('code');
      }
      setError('');
    } catch {
      // Quiet fallback when offline
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await sendUserbotCode(phone.trim());
      setIsCodeViaApp(Boolean(res.isCodeViaApp));
      setStep('code');
      hapticSuccess();
      onNotify(
        res.isCodeViaApp
          ? 'Tasdiqlash kodi Telegram ilovangizga yuborildi!'
          : 'Tasdiqlash kodi SMS orqali yuborildi!',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod yuborishda xatolik');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await verifyUserbotCode(code.trim(), clockCfg, autoReplyCfg, aiConfig);
      if (res.needPassword) {
        setStep('password');
        onNotify('Akkauntingizda 2FA yoqilgan — bulutli parolni kiriting.');
      } else {
        setStatus(res);
        onStatusChange?.(res);
        setCode('');
        setPassword('');
        setStep('phone');
        hapticSuccess();
        onNotify('Shaxsiy profilingiz doimiy ulandi! Ilova yopilsa ham fon rejimida ishlaydi.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod noto‘g‘ri');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await verifyUserbotPassword(password, clockCfg, autoReplyCfg, aiConfig);
      setStatus(res);
      onStatusChange?.(res);
      setCode('');
      setPassword('');
      setStep('phone');
      hapticSuccess();
      onNotify('2FA tasdiqlandi! Jonli soat va avto-javob doimiy ishlamoqda.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parol noto‘g‘ri');
    } finally {
      setBusy(false);
    }
  };

  const handlePushConfig = async (overrides?: { clockActive?: boolean; autoReplyEnabled?: boolean }) => {
    setBusy(true);
    setError('');
    try {
      const nextAutoReply =
        typeof overrides?.autoReplyEnabled === 'boolean'
          ? { ...autoReplyCfg, enabled: overrides.autoReplyEnabled }
          : autoReplyCfg;
      const res = await updateUserbotConfig({
        clockActive: overrides?.clockActive,
        clockConfig: clockCfg,
        autoReplyConfig: nextAutoReply,
        aiConfig,
      });
      setStatus(res);
      onStatusChange?.(res);
      hapticSuccess();
      onNotify('Profil va AI sozlamalari jonli yangilandi va saqlandi!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yangilashda xatolik');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      const res = await syncUserbotNow();
      setStatus(res);
      hapticSuccess();
      onNotify('Soat hozir Telegram profilingizda yangilandi!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      const res = await disconnectUserbot(true);
      setStatus(res);
      setStep('phone');
      setCode('');
      setPassword('');
      hapticImpact('medium');
      onNotify('Shaxsiy akkaunt xavfsiz uzildi va sessiya o‘chirildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uzishda xatolik');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-36 rounded-3xl ft-surface animate-pulse" />;
  }

  // CONNECTED STATE
  if (status?.connected) {
    const lastClockText = status.lastClockUpdateAtMs
      ? new Date(status.lastClockUpdateAtMs).toLocaleTimeString('uz-UZ', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : 'Kutilmoqda';

    return (
      <div className="rounded-3xl ft-surface border border-emerald-500/30 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Saqlangan · Fon rejimida faol · {status.phoneMasked}
              </div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white truncate">
                {status.accountFirstName}
                {status.username ? ` (@${status.username})` : ''}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Ilovani yopsangiz ham soat, avto-javob{status.aiConnected ? ' va AI' : ''} to‘xtamaydi — qayta kirganingizda raqam so‘ralmaydi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePushConfig()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              O‘zgarishni qo‘llash
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncNow()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Hozir yangilash
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-semibold disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              Uzish
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!canUseClock && !status.clockActive) {
                onNotify(`Jonli soat «${planName}» tarifida yo‘q. Profil Plus, Pro yoki VIP tarifini ulang.`);
                return;
              }
              void handlePushConfig({ clockActive: !status.clockActive });
            }}
            className={`text-left p-3 rounded-2xl border transition-colors ${
              !canUseClock
                ? 'bg-amber-500/[0.06] border-amber-500/30 opacity-90'
                : status.clockActive
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.08] dark:border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {canUseClock ? <Clock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
              {!canUseClock ? 'TARIF KERAK' : status.clockActive ? 'YOQIQ' : 'PAUZA'}
            </div>
            <div className="text-sm font-bold text-slate-950 dark:text-white mt-1 tabular-nums">
              {canUseClock ? `${status.clockUpdateCount || 0} marta` : 'Qulflangan'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
              {canUseClock ? `Oxirgisi: ${lastClockText}` : 'Profil Plus / Pro / VIP'}
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!canUseAutoReply && !status.autoReplyConfig?.enabled) {
                onNotify(`Shaxsiy avto-javob «${planName}» tarifida yo‘q. Profil Plus, Pro yoki VIP tarifini ulang.`);
                return;
              }
              void handlePushConfig({ autoReplyEnabled: !status.autoReplyConfig?.enabled });
            }}
            className={`text-left p-3 rounded-2xl border transition-colors ${
              !canUseAutoReply
                ? 'bg-amber-500/[0.06] border-amber-500/30 opacity-90'
                : status.autoReplyConfig?.enabled
                  ? 'bg-sky-500/10 border-sky-500/30'
                  : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.08] dark:border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {canUseAutoReply ? <MessageSquare className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
              {!canUseAutoReply ? 'TARIF KERAK' : status.autoReplyConfig?.enabled ? 'YOQIQ' : 'O‘CHIQ'}
            </div>
            <div className="text-sm font-bold text-slate-950 dark:text-white mt-1 tabular-nums">
              {canUseAutoReply ? `${status.autoReplyCount || 0} ta javob` : 'Qulflangan'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">
              {!canUseAutoReply
                ? 'Profil Plus / Pro / VIP'
                : status.aiConnected
                  ? `AI ulangan · ${status.aiReplyCount || 0} ta AI javob`
                  : 'Bosing — yoqish/o‘chirish'}
            </div>
          </button>

          <div className="p-3 rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08] col-span-2">
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Oxirgi avto-javoblar
            </div>
            {status.recentReplies && status.recentReplies.length > 0 ? (
              <div className="mt-1.5 space-y-1 max-h-16 overflow-y-auto">
                {status.recentReplies.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-200"
                  >
                    <span className="truncate font-medium">{entry.senderName}</span>
                    <span className="text-slate-400 font-mono shrink-0">{entry.matchedRule}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">
                Hali avto-javob yuborilmadi. Kimdir shaxsiyga yozishi bilan bu yerda ko‘rinadi.
              </p>
            )}
          </div>
        </div>

        {(error || status.lastError) && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300">
            {error || status.lastError}
          </div>
        )}
      </div>
    );
  }

  // DISCONNECTED STATE: Ultra-easy 1-step Phone + SMS form
  const configured = Boolean(status?.configured);

  return (
    <div className="rounded-3xl ft-surface border border-sky-500/25 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400 truncate">
              Telefon + SMS · 1 daqiqada ulash
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug">
              Shaxsiy profilni jonli ulash
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Kod va murakkab sozlamalarsiz — telefon raqam va kelgan tasdiqlash kodini kiriting, qolganini o‘zi bajaradi.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDownloadSuite}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap self-start sm:self-auto"
        >
          Yoki .py fayl yuklash
        </button>
      </div>

      {/* Step Indicator */}
      <div className="flex items-center gap-2 text-[11px] font-mono">
        {[
          { id: 'phone', label: '1. Telefon raqam' },
          { id: 'code', label: '2. SMS/Telegram kod' },
          { id: 'password', label: '3. 2FA (bo‘lsa)' },
        ].map((item) => {
          const active = step === item.id;
          return (
            <div
              key={item.id}
              className={`px-2.5 py-1 rounded-lg border ${
                active
                  ? 'bg-sky-500/12 border-[#0284C7]/40 text-[#0284C7] dark:text-sky-300 font-semibold'
                  : 'border-slate-900/[0.06] dark:border-white/[0.08] text-slate-400'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {!configured && (
        <div className="p-3.5 rounded-2xl bg-amber-500/[0.09] border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <strong>1 martalik server kaliti kerak:</strong> Telefon + SMS orqali to‘g‘ridan-to‘g‘ri ishlashi uchun loyiha egasi{' '}
            <a
              href="https://my.telegram.org"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 underline font-semibold"
            >
              my.telegram.org <ExternalLink className="w-3 h-3" />
            </a>{' '}
            dan olingan <code className="font-mono">TG_API_ID</code> va <code className="font-mono">TG_API_HASH</code> ni serverdagi{' '}
            <strong>Secrets</strong> bo‘limiga qo‘shishi kifoya. Ungacha barcha shablonlar va tayyor <strong>.py fayl</strong> to‘liq ishlaydi.
          </div>
        </div>
      )}

      {step === 'phone' && (
        <form onSubmit={handleSendCode} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
              disabled={!configured || busy}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400 disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={!configured || busy || phone.replace(/\D/g, '').length < 9}
            className="px-5 py-3 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap disabled:opacity-50"
          >
            {busy ? 'Yuborilmoqda...' : 'Kod olish →'}
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={handleVerifyCode} className="space-y-2.5">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {isCodeViaApp
              ? 'Tasdiqlash kodi rasmiy Telegram ilovangiz chatiga keldi.'
              : 'Tasdiqlash kodi telefoningizga SMS orqali yuborildi.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Masalan: 54321"
                disabled={busy}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm font-mono tracking-widest outline-none focus:border-[#0284C7]"
              />
            </div>
            <button
              type="submit"
              disabled={busy || code.length < 4}
              className="px-5 py-3 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {busy ? 'Tekshirilmoqda...' : 'Tasdiqlash va Yoqish'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('phone');
                setCode('');
                setError('');
              }}
              className="px-4 py-3 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium"
            >
              Orqaga
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handleVerifyPassword} className="space-y-2.5">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Akkauntingizda ikki bosqichli himoya (2FA) yoqilgan. Bulutli parolni kiriting — u saqlanmaydi.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="2FA bulutli parol"
              disabled={busy}
              className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm outline-none focus:border-[#0284C7]"
            />
            <button
              type="submit"
              disabled={busy || !password}
              className="px-5 py-3 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {busy ? 'Kirilmoqda...' : 'Kirish va Yoqish'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        SMS kodi va 2FA parolingiz hech qayerga saqlanmaydi. Sessiya bir marta AES-256 bilan shifrlangan holda serverda saqlanadi — qayta raqam so‘ramaydi va xohlagan paytda 1 klikda uzishingiz mumkin.
      </div>
    </div>
  );
}
