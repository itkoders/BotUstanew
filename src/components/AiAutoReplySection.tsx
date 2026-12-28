import {
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Crown,
  ExternalLink,
  KeyRound,
  Lightbulb,
  Loader2,
  Power,
  RefreshCw,
  Send,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Unplug,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AI_AUTO_REPLY_IDEAS,
  AI_PERSONA_CATEGORIES,
  AI_PERSONA_PRESETS,
  AI_PROVIDERS_UI,
  detectProviderFromKeyClient,
  getProviderLabel,
  type AiEmojiMode,
  type AiLanguageMode,
  type AiLengthMode,
  type AiPersonaCategory,
  type AiPersonaConfig,
  type AiProviderId,
} from '../data/aiAutoReply';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import {
  connectUserbotAi,
  disconnectUserbotAi,
  fetchUserbotAiModels,
  testUserbotAi,
} from '../lib/userbotLive';

interface AiAutoReplySectionProps {
  aiConfig: AiPersonaConfig;
  onChange: (next: AiPersonaConfig) => void;
  accountName: string;
  userbotConnected?: boolean;
  onNotify: (msg: string) => void;
}

interface AccountEntitlements {
  planId: string;
  planName: string;
  planEmoji: string;
  planBadge: string;
  isDefaultFree: boolean;
  isExpired: boolean;
  expiresAtMs: number;
  maxBots: number;
  maxSubscribers: number;
  features: string[];
  aiDailyLimit: number;
  aiUsedToday: number;
  aiRemainingToday: number;
  platformAiReady: boolean;
  platformAiProvider: string;
  platformAiModel: string;
}

const LENGTH_OPTIONS: { value: AiLengthMode; label: string }[] = [
  { value: 'short', label: 'Qisqa (1–2 gap)' },
  { value: 'medium', label: 'O‘rtacha' },
  { value: 'detailed', label: 'Batafsil' },
];

const EMOJI_OPTIONS: { value: AiEmojiMode; label: string }[] = [
  { value: 'none', label: 'Emojisiz' },
  { value: 'balanced', label: 'Me’yorida' },
  { value: 'rich', label: 'Faol emoji' },
];

const LANGUAGE_OPTIONS: { value: AiLanguageMode; label: string }[] = [
  { value: 'uz', label: 'O‘zbek' },
  { value: 'ru', label: 'Rus' },
  { value: 'en', label: 'Ingliz' },
  { value: 'auto', label: 'Avto (mijoz tilida)' },
];

export function AiAutoReplySection({
  aiConfig,
  onChange,
  accountName,
  userbotConnected,
  onNotify,
}: AiAutoReplySectionProps) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [liveModels, setLiveModels] = useState<string[]>([]);
  const [liveModelsNote, setLiveModelsNote] = useState('');
  const [error, setError] = useState('');
  const [testInput, setTestInput] = useState('Assalomu alaykum, narxi qancha va dostavka bormi?');
  const [testReply, setTestReply] = useState('');
  const [testMeta, setTestMeta] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(true);
  const [personaCategory, setPersonaCategory] = useState<AiPersonaCategory>('all');
  const [entitlements, setEntitlements] = useState<AccountEntitlements | null>(null);
  const [isOwner, setIsOwner] = useState(false);

  const filteredPresets = useMemo(() => {
    if (personaCategory === 'all') return AI_PERSONA_PRESETS;
    return AI_PERSONA_PRESETS.filter((p) => p.category === personaCategory);
  }, [personaCategory]);

  const handleRandomPersona = () => {
    const pool = filteredPresets.length > 0 ? filteredPresets : AI_PERSONA_PRESETS;
    const other = pool.filter((p) => p.patch.assistantName !== aiConfig.assistantName);
    const list = other.length > 0 ? other : pool;
    const picked = list[Math.floor(Math.random() * list.length)];
    if (picked) {
      applyPreset(picked.patch, picked.title);
    }
  };

  const QUICK_TEST_PROMPTS = [
    'Assalomu alaykum, narxi qancha va dostavka bormi?',
    'Biroz qimmat ekan, chegirma qilib berasizmi?',
    'Kechirasiz, buyurtmam kechikib qoldi',
    'Salom! Hamkorlik qilmoqchi edim',
  ];

  useEffect(() => {
    let active = true;
    fetch('/api/account/entitlements', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json())
      .then((json: { ok?: boolean; isOwner?: boolean; entitlements?: AccountEntitlements }) => {
        if (!active || !json?.ok) return;
        setIsOwner(Boolean(json.isOwner));
        if (json.entitlements) setEntitlements(json.entitlements);
      })
      .catch(() => {
        // Silent fallback when offline
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshEntitlements = () => {
    fetch('/api/account/entitlements', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json())
      .then((json: { ok?: boolean; isOwner?: boolean; entitlements?: AccountEntitlements }) => {
        if (!json?.ok) return;
        setIsOwner(Boolean(json.isOwner));
        if (json.entitlements) setEntitlements(json.entitlements);
      })
      .catch(() => {
        // Ignore
      });
  };

  const detectedProvider = useMemo(
    () => detectProviderFromKeyClient(apiKeyInput, aiConfig.provider),
    [apiKeyInput, aiConfig.provider],
  );

  const activeProviderSpec = useMemo(
    () => AI_PROVIDERS_UI.find((p) => p.id === (detectedProvider === 'auto' ? aiConfig.provider : detectedProvider)) || AI_PROVIDERS_UI[0],
    [aiConfig.provider, detectedProvider],
  );

  const modelChoices = useMemo(() => {
    const merged = Array.from(new Set([...liveModels, ...activeProviderSpec.models]));
    return merged.slice(0, 60);
  }, [activeProviderSpec.models, liveModels]);

  const isConnected = Boolean(aiConfig.apiKeyMasked);
  const usingPlatformAi = aiConfig.apiKeyMasked === 'Admin AI API (Tarif)';
  const hasPlatformAiFeature = Boolean(isOwner || entitlements?.features?.includes('platform_ai'));
  const platformAiAvailable = Boolean(entitlements?.platformAiReady);
  const canTestAi = Boolean(isConnected || apiKeyInput.trim() || platformAiAvailable);

  const handleConnectPlatformAi = async () => {
    setError('');
    setConnecting(true);
    try {
      const res = await connectUserbotAi('', { ...aiConfig, enabled: true }, true);
      if (res.aiConfig) {
        onChange(res.aiConfig);
      } else {
        onChange({
          ...aiConfig,
          enabled: true,
          provider: res.provider || aiConfig.provider,
          model: res.model || aiConfig.model,
          apiKeyMasked: 'Admin AI API (Tarif)',
        });
      }
      if (res.testReply) {
        const latencyTag = res.latencyMs ? ` · ${res.latencyMs} ms` : '';
        setTestReply(res.testReply);
        setTestMeta(`Admin AI API · ${res.model || ''}${latencyTag}`);
      }
      hapticSuccess();
      refreshEntitlements();
      onNotify(
        res.connected
          ? 'Tarifingiz orqali Admin AI API ulandi va jonli ishlayapti!'
          : 'Admin AI API tayyor! Shaxsiy profilingizni ulasangiz avtomatik javob beradi.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin AI API ni ulashda xatolik');
    } finally {
      setConnecting(false);
    }
  };

  const handleConnect = async () => {
    setError('');
    setConnecting(true);
    try {
      const res = await connectUserbotAi(apiKeyInput.trim(), aiConfig);
      if (res.aiConfig) {
        onChange(res.aiConfig);
      } else {
        onChange({
          ...aiConfig,
          enabled: true,
          provider: res.provider || detectedProvider,
          model: res.model || aiConfig.model,
          apiKeyMasked: res.apiKeyMasked || aiConfig.apiKeyMasked,
        });
      }
      if (res.testReply) {
        const latencyTag = res.latencyMs ? ` · ${res.latencyMs} ms` : '';
        const fallbackTag = res.usedFallback ? ' · zaxira model' : '';
        setTestReply(res.testReply);
        setTestMeta(`${getProviderLabel(res.provider || aiConfig.provider)} · ${res.model || ''}${latencyTag}${fallbackTag}`);
      }
      setApiKeyInput('');
      hapticSuccess();
      const fallbackInfo = res.usedFallback && res.model ? ` (zaxira faol model: ${res.model})` : '';
      onNotify(
        res.connected
          ? `AI (${getProviderLabel(res.provider || aiConfig.provider)}) ulandi${fallbackInfo} va fon rejimiga saqlandi!`
          : `AI kaliti tekshirildi${fallbackInfo}! Endi shaxsiy profilingizni ulasangiz jonli ishlaydi.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI kalitini ulashda xatolik');
    } finally {
      setConnecting(false);
    }
  };

  const handleLoadLiveModels = async () => {
    setError('');
    setLiveModelsNote('');
    setLoadingModels(true);
    try {
      const res = await fetchUserbotAiModels(aiConfig, apiKeyInput.trim() || undefined);
      const list = Array.isArray(res.models) ? res.models : [];
      setLiveModels(list);
      if (list.length > 0 && (!aiConfig.model || !list.includes(aiConfig.model))) {
        onChange({
          ...aiConfig,
          provider: res.provider || aiConfig.provider,
          model: list[0],
        });
      }
      setLiveModelsNote(
        res.live
          ? `${list.length} ta faol model API dan yuklandi.`
          : `${list.length} ta tavsiya etilgan model tayyor.`,
      );
      hapticSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modellarni yuklab bo‘lmadi');
    } finally {
      setLoadingModels(false);
    }
  };

  const handleDisconnect = async () => {
    setError('');
    setConnecting(true);
    try {
      await disconnectUserbotAi();
      onChange({ ...aiConfig, enabled: false, apiKeyMasked: '' });
      setTestReply('');
      setTestMeta('');
      setLiveModels([]);
      setLiveModelsNote('');
      hapticImpact('medium');
      onNotify('AI avto-javob uzildi va serverdagi kalit o‘chirildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uzishda xatolik');
    } finally {
      setConnecting(false);
    }
  };

  const handleLiveTest = async () => {
    if (!testInput.trim()) return;
    setError('');
    setTesting(true);
    try {
      const res = await testUserbotAi(
        testInput.trim(),
        aiConfig,
        apiKeyInput.trim() || undefined,
      );
      const latencyTag = res.latencyMs ? ` · ${res.latencyMs} ms` : '';
      const fallbackTag = res.usedFallback ? ' · zaxira model' : '';
      setTestReply(res.reply || '');
      setTestMeta(`${getProviderLabel(res.provider || aiConfig.provider)} · ${res.model || ''}${latencyTag}${fallbackTag}`);
      refreshEntitlements();
      hapticSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sinov xabarini yuborishda xatolik');
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (patch: Partial<AiPersonaConfig>, title: string) => {
    hapticSuccess();
    onChange({ ...aiConfig, ...patch });
    onNotify(`«${title}» AI fe’l-atvori qo‘llandi!`);
  };

  return (
    <div className="rounded-3xl bg-slate-50 dark:bg-[#080E18] border border-sky-500/30 p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                AI Avto-Javob (Barcha modellar)
              </h4>
              {isConnected ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10.5px] font-mono font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  {getProviderLabel(aiConfig.provider)} · {aiConfig.apiKeyMasked}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/12 text-[#0284C7] dark:text-sky-300 text-[10.5px] font-mono">
                  12 ta provayder · Avto-ulash
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Gemini, OpenAI (GPT), Claude, Groq, OpenRouter, DeepSeek, Mistral, Grok, Together, Perplexity, Qwen yoki maxsus HTTPS API kalitini joylang — o‘zi aniqlab ulaydi.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isConnected && !platformAiAvailable) {
              onNotify('Avval AI API kalitini ulang yoki Admin AI bilan yoqing.');
              return;
            }
            if (!isConnected && platformAiAvailable) {
              void handleConnectPlatformAi();
              return;
            }
            hapticImpact('light');
            onChange({ ...aiConfig, enabled: !aiConfig.enabled });
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
            aiConfig.enabled && isConnected
              ? 'bg-emerald-500 text-white'
              : 'bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          {aiConfig.enabled && isConnected ? 'AI YOQIQ' : 'AI O‘chiq'}
        </button>
      </div>

      {/* Plan-included Admin AI API Banner */}
      {entitlements && (
        <div
          className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            usingPlatformAi && aiConfig.enabled
              ? 'bg-emerald-500/10 border-emerald-500/35'
              : hasPlatformAiFeature && platformAiAvailable
                ? 'hp-accent-soft hp-accent-border'
                : 'ft-surface'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              {hasPlatformAiFeature ? <Cpu className="w-4 h-4" /> : <Crown className="w-4 h-4" />}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                  {entitlements.planEmoji} {entitlements.planName}
                </span>
                {usingPlatformAi && aiConfig.enabled ? (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    Admin AI faol ✓
                  </span>
                ) : hasPlatformAiFeature ? (
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    Tarifingizda Admin AI bor
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-slate-500/15 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                    Shaxsiy kalit rejimi
                  </span>
                )}
              </div>
              {hasPlatformAiFeature ? (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  {platformAiAvailable
                    ? `O‘z API kalitingiz shart emas! Bugungi kvota: ${
                        isOwner ? 'Cheksiz (Egasi)' : `${entitlements.aiRemainingToday} / ${entitlements.aiDailyLimit} ta javob`
                      }${entitlements.platformAiModel ? ` · ${entitlements.platformAiModel}` : ''}.`
                    : entitlements.aiDailyLimit > 0 && entitlements.aiRemainingToday <= 0
                      ? `Bugungi Admin AI kvotangiz tugadi (${entitlements.aiDailyLimit}/${entitlements.aiDailyLimit}). Ertaga yangilanadi yoki pastda o‘z kalitingizni ulang.`
                      : 'Admin panelidagi umumiy AI API hozircha ulanmagan — pastda o‘z API kalitingizni kiriting.'}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  API kalit olishni istamasangiz, «Hisob» bo‘limida Admin AI API kiritilgan tarifni tanlang — 1 bosishda ishlaydi.
                </p>
              )}
            </div>
          </div>

          {hasPlatformAiFeature && platformAiAvailable && (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void handleConnectPlatformAi()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              {usingPlatformAi && aiConfig.enabled ? 'Admin AI ni qayta tekshirish' : 'Admin AI bilan yoqish'}
            </button>
          )}
        </div>
      )}

      {/* API Key Auto-Connect Card */}
      <div className="rounded-2xl ft-surface p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              AI Provayder
            </label>
            <select
              value={aiConfig.provider}
              onChange={(e) => {
                const nextProvider = e.target.value as AiProviderId;
                const spec = AI_PROVIDERS_UI.find((p) => p.id === nextProvider);
                setLiveModels([]);
                setLiveModelsNote('');
                onChange({
                  ...aiConfig,
                  provider: nextProvider,
                  model: spec?.defaultModel || '',
                });
              }}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
            >
              {AI_PROVIDERS_UI.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.badge})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-7 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                API Kalit {isConnected ? '(yangilash uchun kiriting)' : ''}
              </label>
              {detectedProvider !== 'auto' && apiKeyInput.trim() && (
                <span className="text-[10.5px] font-mono text-emerald-600 dark:text-emerald-400">
                  Aniqlangan: {getProviderLabel(detectedProvider)} ✓
                </span>
              )}
            </div>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                autoComplete="off"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={activeProviderSpec.keyHint}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>
        </div>

        {/* Model + optional custom base URL */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className={`${aiConfig.provider === 'custom' ? 'sm:col-span-6' : 'sm:col-span-12'} space-y-1`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Model (bo‘sh qoldirsangiz eng yangi faol model tanlanadi)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={loadingModels || (!apiKeyInput.trim() && !isConnected)}
                  onClick={() => void handleLoadLiveModels()}
                  className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[#0284C7] dark:text-sky-400 hover:underline disabled:opacity-45"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${loadingModels ? 'animate-spin' : ''}`} />
                  Modellarni yuklash
                </button>
                {activeProviderSpec.keyUrl && (
                  <a
                    href={activeProviderSpec.keyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10.5px] text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    Kalit olish <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
            </div>
            {modelChoices.length > 0 ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={modelChoices.includes(aiConfig.model) ? aiConfig.model : ''}
                  onChange={(e) => onChange({ ...aiConfig, model: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
                >
                  <option value="">Avto ({activeProviderSpec.defaultModel || modelChoices[0]})</option>
                  {modelChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={aiConfig.model}
                  onChange={(e) => onChange({ ...aiConfig, model: e.target.value })}
                  placeholder="Yoki model nomini yozing..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
                />
              </div>
            ) : (
              <input
                type="text"
                value={aiConfig.model}
                onChange={(e) => onChange({ ...aiConfig, model: e.target.value })}
                placeholder="Bo‘sh = avto (masalan: gemini-helium, gpt-6-luna)"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
              />
            )}
            {liveModelsNote && (
              <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-mono">
                ✓ {liveModelsNote}
              </div>
            )}
          </div>

          {aiConfig.provider === 'custom' && (
            <div className="sm:col-span-6 space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Custom HTTPS Base URL (OpenAI /chat/completions)
              </label>
              <input
                type="url"
                value={aiConfig.customBaseUrl}
                onChange={(e) => onChange({ ...aiConfig, customBaseUrl: e.target.value })}
                placeholder="https://api.sizning-ai.uz/v1/chat/completions"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none focus:border-[#0284C7]"
              />
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={connecting || (!apiKeyInput.trim() && !isConnected)}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
          >
            {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {isConnected && !apiKeyInput.trim() ? 'Sozlamani saqlash va tekshirish' : 'Avto-ulash va tekshirish'}
          </button>

          {isConnected && (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-semibold disabled:opacity-50"
            >
              <Unplug className="w-3.5 h-3.5" />
              AI ni uzish
            </button>
          )}

          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1 ml-auto">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            Kalit serverda AES-256 bilan shifrlanadi
          </div>
        </div>

        {!userbotConnected && (
          <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
            AI kalitini hozir sinab ko‘rishingiz mumkin. Real Telegram xabarlariga fon rejimida javob berishi uchun tepada shaxsiy akkauntingizni ulang.
          </div>
        )}

        {error && (
          <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            {error}
          </div>
        )}
      </div>

      {/* 20 Categorized AI Characters */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
            AI xarakterlari ({AI_PERSONA_PRESETS.length} ta tayyor fe’l-atvor)
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleRandomPersona}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold transition-colors"
            >
              <Shuffle className="w-3 h-3" />
              Tasodifiy
            </button>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400 hover:underline"
            >
              {showAdvanced ? 'Nozik sozlamani yashirish' : 'Nozik sozlama'}
            </button>
          </div>
        </div>

        {/* Category filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {AI_PERSONA_CATEGORIES.map((cat) => {
            const selected = personaCategory === cat.id;
            const count =
              cat.id === 'all'
                ? AI_PERSONA_PRESETS.length
                : AI_PERSONA_PRESETS.filter((p) => p.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  setPersonaCategory(cat.id);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  selected
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 hover:bg-sky-500/12'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {filteredPresets.map((preset) => {
            const active = aiConfig.assistantName === preset.patch.assistantName;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.patch, preset.title)}
                className={`text-left p-2.5 rounded-xl border transition-colors flex flex-col gap-1 ${
                  active
                    ? 'bg-sky-500/12 border-[#0284C7]/55'
                    : 'ft-surface hover:bg-sky-500/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-950 dark:text-white">
                  <span className="truncate">{preset.emoji} {preset.title}</span>
                  {active && <Check className="w-3 h-3 text-[#0284C7] dark:text-sky-400 shrink-0" />}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {preset.subtitle}
                </div>
                <div className="text-[10px] italic text-sky-700/85 dark:text-sky-300/80 line-clamp-2 pt-0.5 border-t border-slate-900/[0.05] dark:border-white/[0.06]">
                  «{preset.sample}»
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Personality Controls */}
      {showAdvanced && (
        <div className="rounded-2xl ft-surface p-3.5 sm:p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Yordamchi ismi / roli
              </label>
              <input
                type="text"
                maxLength={60}
                value={aiConfig.assistantName}
                onChange={(e) => onChange({ ...aiConfig, assistantName: e.target.value })}
                placeholder="Masalan: Savdo menejeri"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Ohang / Xarakter (tone)
              </label>
              <input
                type="text"
                maxLength={120}
                value={aiConfig.tone}
                onChange={(e) => onChange({ ...aiConfig, tone: e.target.value })}
                placeholder="samimiy, hazilkash, rasmiy..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Javob uzunligi
              </label>
              <select
                value={aiConfig.length}
                onChange={(e) => onChange({ ...aiConfig, length: e.target.value as AiLengthMode })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              >
                {LENGTH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Emoji darajasi
              </label>
              <select
                value={aiConfig.emojiLevel}
                onChange={(e) => onChange({ ...aiConfig, emojiLevel: e.target.value as AiEmojiMode })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              >
                {EMOJI_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Javob tili
              </label>
              <select
                value={aiConfig.language}
                onChange={(e) => onChange({ ...aiConfig, language: e.target.value as AiLanguageMode })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              >
                {LANGUAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                AI ga shaxsiy ko‘rsatma (fe’l-atvor, biznisingiz, narxlar, qoidalar)
              </label>
              <span className="text-[10px] font-mono text-slate-400">{aiConfig.systemPrompt.length}/2000</span>
            </div>
            <textarea
              rows={3}
              maxLength={2000}
              value={aiConfig.systemPrompt}
              onChange={(e) => onChange({ ...aiConfig, systemPrompt: e.target.value })}
              placeholder="Masalan: Meni ismim Jasur, krossovka sotaman. Yetkazib berish Toshkentda 25 000 so‘m..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs leading-relaxed outline-none focus:border-[#0284C7]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-7 space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Taqiqlangan mavzular (AI bularga javob bermaydi)
              </label>
              <input
                type="text"
                maxLength={300}
                value={aiConfig.forbiddenTopics}
                onChange={(e) => onChange({ ...aiConfig, forbiddenTopics: e.target.value })}
                placeholder="parol, SMS kod, karta PIN/CVV..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="sm:col-span-5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Ijodkorlik</span>
                <span className="font-mono text-[#0284C7] dark:text-sky-400">{aiConfig.temperature.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={aiConfig.temperature}
                onChange={(e) => onChange({ ...aiConfig, temperature: Number(e.target.value) })}
                className="w-full accent-[#0284C7]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...aiConfig, rememberContext: !aiConfig.rememberContext })}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                aiConfig.rememberContext
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.06] border-transparent text-slate-500'
              }`}
            >
              {aiConfig.rememberContext ? '✓ Suhbat xotirasi (6 xabar)' : 'Suhbat xotirasi o‘chiq'}
            </button>

            <button
              type="button"
              onClick={() => onChange({ ...aiConfig, fallbackToStatic: !aiConfig.fallbackToStatic })}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                aiConfig.fallbackToStatic
                  ? 'bg-sky-500/12 border-[#0284C7]/35 text-[#0284C7] dark:text-sky-300'
                  : 'bg-slate-900/[0.04] dark:bg-white/[0.06] border-transparent text-slate-500'
              }`}
            >
              {aiConfig.fallbackToStatic ? '✓ Zaxira oddiy javob yoqiq' : 'Zaxira oddiy javob o‘chiq'}
            </button>
          </div>
        </div>
      )}

      {/* Real Live AI Test Chat */}
      <div className="rounded-2xl bg-[#0B1626] border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <span className="text-sky-300">Jonli AI sinov chati (haqiqiy API javobi)</span>
          {testMeta && <span className="text-emerald-300">{testMeta}</span>}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={testInput}
            onChange={(e) => setTestInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleLiveTest();
              }
            }}
            placeholder="Mijoz xabarini yozib AI javobini sinang..."
            className="flex-1 px-3 py-2 rounded-xl bg-white/10 border border-white/12 text-xs text-white placeholder:text-slate-400 outline-none focus:border-sky-400"
          />
          <button
            type="button"
            disabled={testing || !canTestAi}
            onClick={() => void handleLiveTest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Sinash
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TEST_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setTestInput(q)}
              className="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[10px] text-sky-200 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {testReply && (
          <div className="flex justify-end">
            <div className="max-w-[90%] px-3.5 py-2.5 rounded-2xl rounded-tr-sm bg-[#0284C7] text-white text-xs leading-relaxed">
              <div className="text-[10px] opacity-80 mb-0.5">
                {accountName || 'Siz'} · {aiConfig.assistantName || 'AI'}
              </div>
              {testReply}
            </div>
          </div>
        )}
      </div>

      {/* Practical AI Auto-Reply Ideas */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          AI avto-javob g‘oyalari ({AI_AUTO_REPLY_IDEAS.length} ta tayyor g‘oya)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {AI_AUTO_REPLY_IDEAS.map((idea) => (
            <button
              key={idea.id}
              type="button"
              onClick={() => applyPreset(idea.patch, idea.title)}
              className="text-left p-3 rounded-2xl ft-surface hover:border-[#0284C7]/40 transition-colors space-y-1"
            >
              <div className="text-xs font-semibold text-slate-950 dark:text-white">
                {idea.emoji} {idea.title}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {idea.desc}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
