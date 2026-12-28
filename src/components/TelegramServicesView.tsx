import {
  Bookmark,
  Camera,
  Check,
  Clock,
  Code2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Film,
  Lightbulb,
  Lock,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AUTO_REPLY_PRESETS,
  BIO_IDEA_PRESETS,
  buildClockScript,
  buildPersonalSuiteScript,
  CLOCK_FONT_PRESETS,
  CLOCK_SEPARATORS,
  CLOCK_TEMPLATES,
  CLOCK_TIMEZONES,
  DEFAULT_AUTO_REPLY_CONFIG,
  DEFAULT_CLOCK_CONFIG,
  ENV_EXAMPLE_CONTENT,
  renderClockPreview,
  SERVICE_CATEGORIES,
  TELEGRAM_SERVICE_IDEAS,
  TELEGRAM_SERVICES,
  type ClockConfig,
  type ClockPlacement,
  type PersonalAutoReplyConfig,
  type ServiceCategory,
  type TelegramServiceItem,
} from '../data/telegramServices';
import { DEFAULT_AI_PERSONA, type AiPersonaConfig } from '../data/aiAutoReply';
import { isMediaBotIdentity } from '../data/templates';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import { useEntitlements } from '../lib/useEntitlements';
import type { UserbotStatusResponse } from '../lib/userbotLive';
import type { BotRecord } from '../types/bot';
import { BotControlCenter } from './BotControlCenter';
import { ForceSubscribeHubPanel } from './ForceSubscribeHubPanel';
import { PersonalAutoReplyPanel } from './PersonalAutoReplyPanel';
import { PersonalProfileLiveCard } from './PersonalProfileLiveCard';

interface TelegramServicesViewProps {
  uid: string;
  bots: BotRecord[];
  storageMode: 'cloud' | 'local';
  onLocalMutated?: () => void;
  onOpenBotWorkspace: (
    botId: string,
    initialTab?: 'overview' | 'miniapp' | 'builder' | 'movies' | 'catalog' | 'orders' | 'payments' | 'marketing' | 'analytics' | 'settings',
  ) => void;
  onCreateBot: (templateId?: string) => void;
  defaultFirstName?: string;
  onNotify: (msg: string) => void;
}

type ServicesTab = 'control' | 'forcesub' | 'clock' | 'catalog' | 'ideas';

const CLOCK_STORAGE_KEY = 'botusta_tg_clock_cfg_v1';
const AUTO_REPLY_STORAGE_KEY = 'botusta_tg_autoreply_cfg_v1';
const AI_PERSONA_STORAGE_KEY = 'botusta_ai_persona_v1';
const SAVED_IDEAS_KEY = 'botusta_tg_service_ideas_v1';

function scopedKey(base: string, uid: string): string {
  const safe = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'guest';
  return `${base}_${safe}`;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TelegramServicesView({
  uid,
  bots,
  storageMode,
  onLocalMutated,
  onOpenBotWorkspace,
  onCreateBot,
  defaultFirstName = 'Azizbek',
  onNotify,
}: TelegramServicesViewProps) {
  const [subTab, setSubTab] = useState<ServicesTab>('control');
  const [now, setNow] = useState<Date>(() => new Date());
  const { entitlements, hasFeature } = useEntitlements();
  const canUseClock = hasFeature('live_clock');
  const canUseAutoReply = hasFeature('personal_autoreply');
  const canUseForceSub = hasFeature('force_sub');
  const activePlanName = entitlements?.planName || 'Start';

  const loadClockForUser = useCallback(
    (userKey: string, fallbackName: string): ClockConfig => {
      try {
        const raw = localStorage.getItem(scopedKey(CLOCK_STORAGE_KEY, userKey));
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<ClockConfig>;
          return { ...DEFAULT_CLOCK_CONFIG, ...parsed };
        }
      } catch {
        // Ignore storage read error
      }
      return { ...DEFAULT_CLOCK_CONFIG, firstName: fallbackName || 'Azizbek' };
    },
    [],
  );

  const loadAutoReplyForUser = useCallback((userKey: string): PersonalAutoReplyConfig => {
    try {
      const raw = localStorage.getItem(scopedKey(AUTO_REPLY_STORAGE_KEY, userKey));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersonalAutoReplyConfig>;
        return { ...DEFAULT_AUTO_REPLY_CONFIG, ...parsed };
      }
    } catch {
      // Ignore storage read error
    }
    return DEFAULT_AUTO_REPLY_CONFIG;
  }, []);

  const loadAiForUser = useCallback((userKey: string): AiPersonaConfig => {
    try {
      const raw = localStorage.getItem(scopedKey(AI_PERSONA_STORAGE_KEY, userKey));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AiPersonaConfig>;
        // Never restore apiKeyMasked from localStorage — server is source of truth
        return { ...DEFAULT_AI_PERSONA, ...parsed, apiKeyMasked: '', enabled: false };
      }
    } catch {
      // Ignore storage read error
    }
    return DEFAULT_AI_PERSONA;
  }, []);

  const loadIdeasForUser = useCallback((userKey: string): string[] => {
    try {
      const raw = localStorage.getItem(scopedKey(SAVED_IDEAS_KEY, userKey));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    } catch {
      // Ignore
    }
    return [];
  }, []);

  const [clockCfg, setClockCfg] = useState<ClockConfig>(() => loadClockForUser(uid, defaultFirstName));
  const [autoReplyCfg, setAutoReplyCfg] = useState<PersonalAutoReplyConfig>(() => loadAutoReplyForUser(uid));
  const [aiConfig, setAiConfig] = useState<AiPersonaConfig>(() => loadAiForUser(uid));
  const [userbotConnected, setUserbotConnected] = useState(false);

  const handleUserbotStatusChange = useCallback((st: UserbotStatusResponse) => {
    setUserbotConnected(Boolean(st.connected));
    if (st.aiConfig) {
      setAiConfig((prev) => ({
        ...prev,
        ...st.aiConfig,
        apiKeyMasked: st.aiConfig?.apiKeyMasked || '',
      }));
    } else if (!st.connected) {
      setAiConfig((prev) => ({ ...prev, apiKeyMasked: '', enabled: false }));
    }
  }, []);

  const [tplFilter, setTplFilter] = useState<'Barchasi' | 'Biznes' | 'Minimal' | 'Zamonaviy' | 'Xalqaro' | 'Savdo'>('Barchasi');
  const [showScript, setShowScript] = useState(false);
  const [category, setCategory] = useState<ServiceCategory>('Barchasi');
  const [search, setSearch] = useState('');
  const [activeService, setActiveService] = useState<TelegramServiceItem | null>(null);
  const [serviceCustomInput, setServiceCustomInput] = useState('');
  const [savedIdeaIds, setSavedIdeaIds] = useState<string[]>(() => loadIdeasForUser(uid));

  // Immediately isolate & reload all local preferences whenever the active account changes
  useEffect(() => {
    setClockCfg(loadClockForUser(uid, defaultFirstName));
    setAutoReplyCfg(loadAutoReplyForUser(uid));
    setAiConfig(loadAiForUser(uid));
    setSavedIdeaIds(loadIdeasForUser(uid));
    setUserbotConnected(false);
  }, [uid, defaultFirstName, loadClockForUser, loadAutoReplyForUser, loadAiForUser, loadIdeasForUser]);

  // Real-time ticking clock (updates every second)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist clock config locally (strictly scoped by uid)
  useEffect(() => {
    try {
      localStorage.setItem(scopedKey(CLOCK_STORAGE_KEY, uid), JSON.stringify(clockCfg));
    } catch {
      // Ignore quota errors
    }
  }, [clockCfg, uid]);

  // Persist auto-reply config locally (strictly scoped by uid)
  useEffect(() => {
    try {
      localStorage.setItem(scopedKey(AUTO_REPLY_STORAGE_KEY, uid), JSON.stringify(autoReplyCfg));
    } catch {
      // Ignore quota errors
    }
  }, [autoReplyCfg, uid]);

  // Persist non-sensitive AI persona prefs locally (strictly scoped by uid, never API keys)
  useEffect(() => {
    try {
      const { apiKeyMasked: _omit, ...safePrefs } = aiConfig;
      localStorage.setItem(scopedKey(AI_PERSONA_STORAGE_KEY, uid), JSON.stringify(safePrefs));
    } catch {
      // Ignore quota errors
    }
  }, [aiConfig, uid]);

  // Persist bookmarked ideas locally (strictly scoped by uid)
  useEffect(() => {
    try {
      localStorage.setItem(scopedKey(SAVED_IDEAS_KEY, uid), JSON.stringify(savedIdeaIds));
    } catch {
      // Ignore quota errors
    }
  }, [savedIdeaIds, uid]);

  const preview = useMemo(() => renderClockPreview(clockCfg, now), [clockCfg, now]);
  const clockScript = useMemo(() => buildClockScript(clockCfg), [clockCfg]);
  const suiteScript = useMemo(
    () => buildPersonalSuiteScript(clockCfg, autoReplyCfg),
    [clockCfg, autoReplyCfg],
  );
  const filteredClockTemplates = useMemo(
    () => (tplFilter === 'Barchasi' ? CLOCK_TEMPLATES : CLOCK_TEMPLATES.filter((t) => t.category === tplFilter)),
    [tplFilter],
  );
  const handleDownloadSuite = () => {
    hapticSuccess();
    downloadTextFile('botusta_profil_suite.py', suiteScript);
    onNotify('botusta_profil_suite.py (Soat + Avto-Javob) yuklab olindi!');
  };

  const copyText = (text: string, label: string) => {
    hapticSuccess();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    onNotify(`${label} nusxalandi.`);
  };

  const openServiceModal = (svc: TelegramServiceItem) => {
    hapticImpact('light');
    if (svc.isClockBuilder) {
      setSubTab('clock');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (svc.id === 'bot-full-control') {
      setSubTab('control');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveService(svc);
    setServiceCustomInput(svc.defaultInputValue || '');
  };

  const toggleSaveIdea = (id: string) => {
    hapticImpact('light');
    setSavedIdeaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TELEGRAM_SERVICES.filter((s) => {
      const featureByServiceId: Record<string, string> = {
        'name-clock': 'live_clock',
        'auto-bio': 'live_clock',
        'always-online': 'live_clock',
        'avatar-clock': 'live_clock',
        'auto-reply': 'personal_autoreply',
      };
      const requiredFeature = featureByServiceId[s.id];
      if (requiredFeature && !hasFeature(requiredFeature)) return false;
      if (category !== 'Barchasi' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.shortDesc.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.ideas.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [category, search, hasFeature]);

  const filteredIdeas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TELEGRAM_SERVICE_IDEAS.filter((idea) => {
      if (idea.actionType === 'clock' && !canUseClock) return false;
      if (idea.actionType === 'service' && idea.targetServiceId) {
        const gatedServiceIds: Record<string, string> = {
          'auto-reply': 'personal_autoreply',
          'avatar-clock': 'live_clock',
          'anti-delete': 'platform_ai',
          'tg-stars': 'payments',
          'invite-links': 'payments',
          'giveaway-picker': 'promocodes',
          'channel-stats': 'analytics',
          'channel-mirror': 'broadcast',
        };
        const requiredFeature = gatedServiceIds[idea.targetServiceId];
        if (requiredFeature && !hasFeature(requiredFeature)) return false;
      }
      if (category !== 'Barchasi' && idea.category !== category) return false;
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.summary.toLowerCase().includes(q) ||
        idea.category.toLowerCase().includes(q)
      );
    });
  }, [category, search, canUseClock, hasFeature]);

  useEffect(() => {
    if (subTab === 'forcesub' && !canUseForceSub) setSubTab('catalog');
    if (subTab === 'clock' && !canUseClock && !canUseAutoReply) setSubTab('catalog');
  }, [subTab, canUseForceSub, canUseClock, canUseAutoReply]);

  const activeScript = useMemo(() => {
    if (!activeService?.buildScript) return '';
    return activeService.buildScript(serviceCustomInput);
  }, [activeService, serviceCustomInput]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0284C7] dark:text-sky-400">
            <Wrench className="w-3.5 h-3.5" />
            100% Bot Nazorati &amp; Telegram Xizmatlari
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white mt-0.5">
            Xizmatlar va Bot Nazorati
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Botlaringizga real mahsulot rasmi va kino joylash, 100% jonli boshqaruv, ism yoniga soat hamda {TELEGRAM_SERVICES.length} ta xizmat va {TELEGRAM_SERVICE_IDEAS.length} ta tayyor g‘oya.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ft-surface text-xs font-mono text-[#0284C7] dark:text-sky-300 self-start sm:self-auto tabular-nums">
          <Clock className="w-3.5 h-3.5" />
          {preview.rawTime} · {clockCfg.timeZone.split('/')[1]?.replace('_', ' ') || 'Toshkent'}
        </div>
      </div>

      {/* Sub-navigation Tabs (flat solid opaque pills — zero gradient/shadow conflict on Android Chrome) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#0D131D] border border-slate-900/[0.09] dark:border-white/[0.12] w-full">
        {(
          [
            { id: 'control', label: 'Bot Nazorati', icon: Sliders, available: true },
            { id: 'forcesub', label: 'Majburiy obuna', icon: Users, available: canUseForceSub },
            { id: 'clock', label: 'Jonli soat & Profil', icon: Clock, available: canUseClock || canUseAutoReply },
            { id: 'catalog', label: `Xizmatlar (${filteredServices.length})`, icon: Sparkles, available: true },
            { id: 'ideas', label: `G‘oyalar (${filteredIdeas.length})`, icon: Lightbulb, available: true },
          ] as const
        ).filter((tab) => tab.available).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                hapticImpact('light');
                setSubTab(tab.id);
              }}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A]'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: 100% BOT CONTROL CENTER */}
      {subTab === 'control' && (
        <BotControlCenter
          uid={uid}
          bots={bots}
          storageMode={storageMode}
          onLocalMutated={onLocalMutated}
          onOpenBotWorkspace={onOpenBotWorkspace}
          onCreateBot={onCreateBot}
          onNotify={onNotify}
        />
      )}

      {/* TAB 0.5: DEDICATED FORCE-SUBSCRIBE FOR ALL 42 TEMPLATES */}
      {subTab === 'forcesub' && canUseForceSub && (
        <div className="space-y-4">
          {!canUseForceSub && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-slate-950 dark:text-white flex flex-wrap items-center gap-1.5">
                    Majburiy obuna «{activePlanName}» tarifingizda qulflangan
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    Kanal obunachilarini avtomatik o‘stirish uchun <b>Kanal Growth</b>, <b>Pro</b> yoki <b>VIP</b> tarifiga o‘ting. Sozlamalar serverda himoyalangan.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-[11px] font-bold shrink-0">
                <Crown className="w-3.5 h-3.5" />
                Hisob → Tariflar
              </span>
            </div>
          )}
          <ForceSubscribeHubPanel
            uid={uid}
            bots={bots}
            storageMode={storageMode}
            onLocalMutated={onLocalMutated}
            onCreateBot={onCreateBot}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* TAB 1: REAL-TIME TELEGRAM PROFILE CLOCK + AUTO-REPLY + 1-STEP PHONE/SMS STUDIO */}
      {subTab === 'clock' && (canUseClock || canUseAutoReply) && (
        <div className="space-y-5">
          {!canUseClock && (
            <div className="rounded-3xl border border-amber-500/40 bg-amber-500/[0.09] p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      Jonli soat &amp; Avto-javob «{activePlanName}» tarifida yo‘q
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      Shablonlarni ko‘rishingiz mumkin, lekin real Telegram profilga jonli soat, Always Online va avto-javob ulash faqat <b>Profil Plus</b>, <b>Pro</b> yoki <b>VIP</b> tariflarida ishlaydi.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold shrink-0 self-start sm:self-center">
                  <Crown className="w-4 h-4" />
                  Hisob → Tariflar
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  {
                    emoji: '🕒',
                    title: 'Brend ishonchi',
                    body: 'Ism yonidagi jonli soat mijozlarga siz doimo aloqada ekaningizni ko‘rsatadi.',
                  },
                  {
                    emoji: '💬',
                    title: 'Birorta mijoz yo‘qolmaydi',
                    body: 'Band paytingizda shaxsiy avto-javob va AI 24/7 javob qaytaradi.',
                  },
                  {
                    emoji: '💡',
                    title: 'Profil Plus · 29 000 so‘m',
                    body: 'Agar bot kerak bo‘lmasa, arzon mikro-tarif bilan soat va avto-javobni yoqing.',
                  },
                ].map((idea) => (
                  <div
                    key={idea.title}
                    className="rounded-2xl ft-surface p-3 border border-amber-500/20"
                  >
                    <div className="text-xs font-bold text-slate-950 dark:text-white">
                      {idea.emoji} {idea.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {idea.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 1-Step Phone + SMS Live Connector */}
          <PersonalProfileLiveCard
            key={`ub_${uid}`}
            clockCfg={clockCfg}
            autoReplyCfg={autoReplyCfg}
            aiConfig={aiConfig}
            canUseClock={canUseClock}
            canUseAutoReply={canUseAutoReply}
            planName={activePlanName}
            onStatusChange={handleUserbotStatusChange}
            onNotify={onNotify}
            onDownloadSuite={handleDownloadSuite}
          />

          {/* 18 Ready-Made Live Clock Templates Gallery */}
          <section className="ft-surface rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Tayyor jonli soat shablonlari ({CLOCK_TEMPLATES.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Yoqqan uslubni 1 marta bosing — ism yonidagi soat, Bio va mos avto-javob darhol qo‘llanadi.
                </p>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(['Barchasi', 'Biznes', 'Minimal', 'Zamonaviy', 'Xalqaro', 'Savdo'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTplFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      tplFilter === cat
                        ? 'ft-btn-primary'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredClockTemplates.map((tpl) => {
                const tplPreview = renderClockPreview({ ...clockCfg, ...tpl.config }, now);
                const selected =
                  clockCfg.fontId === (tpl.config.fontId ?? clockCfg.fontId) &&
                  clockCfg.placement === (tpl.config.placement ?? clockCfg.placement) &&
                  clockCfg.separator === (tpl.config.separator ?? clockCfg.separator) &&
                  clockCfg.timeZone === (tpl.config.timeZone ?? clockCfg.timeZone);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      hapticSuccess();
                      setClockCfg((c) => ({ ...c, ...tpl.config }));
                      if (tpl.recommendedAutoReplyId) {
                        const ar = AUTO_REPLY_PRESETS.find((p) => p.id === tpl.recommendedAutoReplyId);
                        if (ar) {
                          setAutoReplyCfg((prev) => ({
                            ...prev,
                            enabled: true,
                            ...ar.patch,
                            rules: ar.patch.rules ?? prev.rules,
                          }));
                        }
                      }
                      onNotify(`"${tpl.name}" shabloni qo‘llandi!`);
                    }}
                    className={`text-left p-3 rounded-2xl border transition-all active:scale-[0.98] ${
                      selected
                        ? 'bg-sky-500/12 border-[#0284C7] dark:border-sky-400'
                        : 'bg-slate-900/[0.025] hover:bg-slate-900/[0.05] dark:bg-white/[0.035] dark:hover:bg-white/[0.06] border-slate-900/[0.06] dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-slate-950 dark:text-white truncate">
                        {tpl.emoji} {tpl.name}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-[#0284C7] dark:text-sky-300 truncate">
                      {tplPreview.displayFirst}
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-slate-400 truncate">
                      {tpl.tag}
                      {tpl.recommendedAutoReplyId ? ' · +Avto-javob' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Authentic Live Telegram Profile Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl overflow-hidden ft-surface border border-sky-500/20">
              {/* Telegram Profile Banner */}
              <div className="relative h-24 bg-gradient-to-br from-[#0B1E38] via-[#0F2A4D] to-[#081326] p-4 flex items-start justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#081220] border border-white/15 text-[10.5px] font-mono text-sky-200">
                  <Clock className="w-3 h-3" />
                  Jonli ko‘rinish
                </span>
                <span className="text-[11px] font-mono text-white/85 tabular-nums whitespace-nowrap">
                  {preview.dateLabel}
                </span>
              </div>

              {/* Avatar + Live Name (relative z-10 prevents banner clipping) */}
              <div className="relative z-10 px-5 pb-5 -mt-10 space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#0284C7] to-[#38BDF8] border-4 border-white dark:border-[#0D1524] flex items-center justify-center text-2xl font-display font-bold text-white shadow-lg shrink-0">
                    {(clockCfg.firstName.trim() || 'A')[0].toUpperCase()}
                  </div>
                  <div className="text-right pt-11 pb-0.5 leading-tight">
                    <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                      online{clockCfg.alwaysOnline ? ' (doimiy)' : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                      {preview.weekday}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-display text-xl font-bold text-slate-950 dark:text-white break-words leading-snug">
                    {preview.displayFirst}
                    {preview.displayLast ? ` ${preview.displayLast}` : ''}
                  </div>
                  <div className="text-xs font-mono text-[#0284C7] dark:text-sky-400 break-all">
                    @sizning_username · {clockCfg.timeZone}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                    <span className="text-slate-500 dark:text-slate-400">
                      Bio (O‘zingiz haqingizda)
                    </span>
                    <span
                      className={
                        preview.bioOverflowed
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      }
                    >
                      {preview.bioText.length}/70
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed break-words">
                    {preview.bioText || 'Bio matnini o‘ng tarafdan kiriting.'}
                  </div>
                  {preview.bioOverflowed && (
                    <div className="text-[10.5px] text-amber-600 dark:text-amber-400">
                      So‘z kesilmasligi uchun Bio avtomatik ixchamlashtirildi.
                    </div>
                  )}
                </div>

                {/* Instant 1-tap Copy Buttons */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `${preview.displayFirst}${preview.displayLast ? ' ' + preview.displayLast : ''}`,
                        'Soatli ism',
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-900 dark:text-white transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                    Ismni nusxalash
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(preview.bioText, 'Bio matni')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-900 dark:text-white transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                    Bio nusxalash
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSuccess();
                      downloadTextFile('botusta_soat.py', clockScript);
                      onNotify('botusta_soat.py yuklab olindi!');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Skriptni yuklash (.py)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScript((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 text-xs font-semibold transition-colors"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {showScript ? 'Kodni yashirish' : 'Kod & qo‘llanma'}
                  </button>
                </div>
              </div>
            </div>

            {/* Security Honesty Card */}
            <div className="ft-surface rounded-2xl p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>Xavfsizlik:</strong> Serverdagi <code className="font-mono text-[11px]">TG_API_ID</code> /{' '}
                <code className="font-mono text-[11px]">TG_API_HASH</code> brauzerga hech qachon yuborilmaydi. SMS kodi, 2FA parol va sessiyalar saqlanmaydi; xohlasangiz o‘z VPS ingizda <code className="font-mono text-[11px]">.py</code> fayl orqali ham ishlata olasiz.
              </p>
            </div>
          </div>

          {/* Right: Clock Customization Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="ft-surface rounded-3xl p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Ismingiz
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={clockCfg.firstName}
                    onChange={(e) => setClockCfg((c) => ({ ...c, firstName: e.target.value }))}
                    placeholder="Masalan: Azizbek"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Familiya (ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={clockCfg.lastName}
                    onChange={(e) => setClockCfg((c) => ({ ...c, lastName: e.target.value }))}
                    placeholder="Masalan: Karimov"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                </div>
              </div>

              {/* Placement */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Soat joylashuvi
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'suffix', label: 'Ism oxirida' },
                      { id: 'prefix', label: 'Ism boshida' },
                      { id: 'lastname', label: 'Familiya o‘rniga' },
                      { id: 'bio', label: 'Faqat Bio da' },
                    ] as Array<{ id: ClockPlacement; label: string }>
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setClockCfg((c) => ({ ...c, placement: p.id }))}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        clockCfg.placement === p.id
                          ? 'ft-btn-primary'
                          : 'bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border border-slate-900/[0.06] dark:border-white/[0.08]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Style */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Soat raqamlari shrifti
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {CLOCK_FONT_PRESETS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setClockCfg((c) => ({ ...c, fontId: f.id }))}
                      className={`p-2.5 rounded-xl text-center transition-colors border ${
                        clockCfg.fontId === f.id
                          ? 'bg-sky-500/12 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.06] dark:border-white/[0.08] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-semibold">{f.sample}</div>
                      <div className="text-[10.5px] opacity-80 mt-0.5">{f.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Separator & Timezone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Ajratuvchi belgi
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CLOCK_SEPARATORS.map((sep) => (
                      <button
                        key={sep.label}
                        type="button"
                        onClick={() => setClockCfg((c) => ({ ...c, separator: sep.id }))}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          clockCfg.separator === sep.id
                            ? 'bg-sky-500/15 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                            : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.06] dark:border-white/[0.08]'
                        }`}
                      >
                        {sep.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Vaqt zonasi
                  </label>
                  <select
                    value={clockCfg.timeZone}
                    onChange={(e) => setClockCfg((c) => ({ ...c, timeZone: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-medium outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  >
                    {CLOCK_TIMEZONES.map((tz) => (
                      <option key={tz.id} value={tz.id}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bio & Countdown Settings */}
              <div className="pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-3.5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Avto-Bio asosiy matni
                    </label>
                    <span className="text-[10.5px] font-mono text-slate-400">
                      {clockCfg.bioBase.length}/45 tavsiya
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={60}
                    value={clockCfg.bioBase}
                    onChange={(e) => setClockCfg((c) => ({ ...c, bioBase: e.target.value }))}
                    placeholder="Masalan: BotUsta · Telegram bot"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                  <div className="space-y-1.5 pt-0.5">
                    <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                      <Lightbulb className="w-3 h-3 text-amber-500" />
                      Tayyor Bio g‘oyalari (70 belgiga ideal sig‘adi):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BIO_IDEA_PRESETS.map((bp) => {
                        const active = clockCfg.bioBase.trim() === bp.text;
                        return (
                          <button
                            key={bp.id}
                            type="button"
                            onClick={() => {
                              hapticImpact('light');
                              setClockCfg((c) => ({ ...c, bioBase: bp.text }));
                              onNotify(`Bio qo‘llandi: "${bp.label}"`);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                              active
                                ? 'bg-sky-500/15 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                                : 'bg-slate-900/[0.03] hover:bg-slate-900/[0.07] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border-slate-900/[0.07] dark:border-white/[0.09] text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {bp.emoji} {bp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sanagich nomi (masalan: Yangi yilgacha)
                    </label>
                    <input
                      type="text"
                      maxLength={28}
                      value={clockCfg.countdownLabel}
                      onChange={(e) => setClockCfg((c) => ({ ...c, countdownLabel: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-500 dark:text-slate-400">
                      Maqsad sana
                    </label>
                    <input
                      type="date"
                      value={clockCfg.countdownDate}
                      onChange={(e) => setClockCfg((c) => ({ ...c, countdownDate: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs font-mono outline-none"
                    />
                  </div>
                </div>

                {/* Compact Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {[
                    {
                      checked: clockCfg.includeAnalogEmoji,
                      label: 'Analog soat emojisi (🕑)',
                      onToggle: () =>
                        setClockCfg((c) => ({ ...c, includeAnalogEmoji: !c.includeAnalogEmoji })),
                    },
                    {
                      checked: clockCfg.includeSecondsPreview,
                      label: 'Soniyalarni ko‘rish (sinovda)',
                      onToggle: () =>
                        setClockCfg((c) => ({ ...c, includeSecondsPreview: !c.includeSecondsPreview })),
                    },
                    {
                      checked: clockCfg.autoBioIncludeDate,
                      label: 'Bio ga joriy sanani qo‘shish',
                      onToggle: () =>
                        setClockCfg((c) => ({ ...c, autoBioIncludeDate: !c.autoBioIncludeDate })),
                    },
                    {
                      checked: clockCfg.alwaysOnline,
                      label: 'Skriptda Always Online rejimi',
                      onToggle: () =>
                        setClockCfg((c) => ({ ...c, alwaysOnline: !c.alwaysOnline })),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onToggle}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                        item.checked
                          ? 'bg-sky-500/10 border-[#0284C7]/40 dark:border-sky-400/40 text-slate-950 dark:text-white'
                          : 'bg-slate-900/[0.02] dark:bg-white/[0.03] border-slate-900/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                          item.checked
                            ? 'bg-[#0284C7] dark:bg-sky-400 text-white dark:text-slate-950'
                            : 'bg-slate-200 dark:bg-white/10'
                        }`}
                      >
                        {item.checked && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Expandable Python Script & 3-Step Guide */}
            {showScript && (
              <div className="ft-surface rounded-3xl p-5 space-y-4 animate-sheet-up">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                      3 qadamda real ishga tushirish
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Telethon kutubxonasi orqali har daqiqada Telegram profilingizni xavfsiz yangilaydi.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyText(ENV_EXAMPLE_CONTENT, '.env namuna')}
                      className="px-3 py-1.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium"
                    >
                      .env nusxa
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(clockScript, 'Python skript')}
                      className="px-3 py-1.5 rounded-lg ft-btn-primary text-xs font-semibold"
                    >
                      Kodni nusxalash
                    </button>
                  </div>
                </div>

                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-sky-500/15 text-[#0284C7] dark:text-sky-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      <a
                        href="https://my.telegram.org"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[#0284C7] dark:text-sky-400 hover:underline font-medium"
                      >
                        my.telegram.org <ExternalLink className="w-3 h-3" />
                      </a>{' '}
                      ga kiring → API Development tools → <code className="font-mono">API_ID</code> va{' '}
                      <code className="font-mono">API_HASH</code> ni oling.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-sky-500/15 text-[#0284C7] dark:text-sky-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Terminalda o‘rnating:{' '}
                      <code className="font-mono px-1.5 py-0.5 rounded bg-slate-900/[0.06] dark:bg-white/[0.08]">
                        pip install telethon python-dotenv tzdata
                      </code>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-sky-500/15 text-[#0284C7] dark:text-sky-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      <code className="font-mono">.env</code> faylni to‘ldirib ishga tushiring:{' '}
                      <code className="font-mono px-1.5 py-0.5 rounded bg-slate-900/[0.06] dark:bg-white/[0.08]">
                        python botusta_soat.py
                      </code>
                    </span>
                  </li>
                </ol>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-[11px] text-slate-400">
                    Bitta faylda Jonli Soat + Avto-Bio + Shaxsiy Avto-Javob:
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSuite}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg ft-btn-primary text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    To‘liq skript (.py)
                  </button>
                </div>

                <pre className="max-h-72 overflow-auto rounded-2xl bg-[#06090F] border border-white/10 p-3.5 text-[11px] leading-relaxed font-mono text-sky-100">
                  {suiteScript}
                </pre>
              </div>
            )}
          </div>
          </div>

          {/* Personal Profile Auto-Reply & Universal AI Studio */}
          <PersonalAutoReplyPanel
            key={`ar_${uid}`}
            config={autoReplyCfg}
            onChange={setAutoReplyCfg}
            aiConfig={aiConfig}
            onAiConfigChange={setAiConfig}
            userbotConnected={userbotConnected}
            accountName={clockCfg.firstName || 'Siz'}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Shared Search & Category Bar for Catalog & Ideas */}
      {(subTab === 'catalog' || subTab === 'ideas') && (
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {SERVICE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    category === cat
                      ? 'ft-btn-primary font-semibold'
                      : 'ft-surface text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Xizmat yoki g‘oya qidirish..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#0A0F18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALL 34 TELEGRAM SERVICES + FEATURED PRODUCT PHOTO SHOWCASE */}
      {subTab === 'catalog' && (
        <div className="space-y-6">
          {(category === 'Barchasi' || category === 'Sotuv & Rasm') && !search.trim() && (
            <section className="ft-surface rounded-3xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
                    <Camera className="w-3.5 h-3.5" />
                    Galereya / Kamera · MP4 / Telegram / YouTube
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white mt-0.5">
                    Botlaringizga rasm va kino joylash
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
                    Endi havola nusxalash shart emas: do‘kon botingizga telefon galereyasidan mahsulot rasmini, kino botingizga esa poster va film videosini to‘g‘ridan-to‘g‘ri yuklang.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      hapticImpact('light');
                      onCreateBot('online-dokon');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Do‘kon bot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticImpact('light');
                      onCreateBot('kino-bot');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 border border-sky-500/25 text-xs font-semibold whitespace-nowrap transition-colors"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Kino bot yaratish
                  </button>
                </div>
              </div>

              {bots.length === 0 ? (
                <div className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-dashed border-slate-900/15 dark:border-white/15 p-5 text-center space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Hozircha botingiz yo‘q. Yuqoridagi tugmalardan <strong>Do‘kon bot</strong> yoki <strong>Kino bot</strong> yarating va darhol rasm hamda kino yuklashni boshlang!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {bots.map((b) => {
                    const isMovie = isMediaBotIdentity(b.templateId, b.username, b.name);
                    const mediaTag =
                      b.templateId === 'anime-bot'
                        ? 'Anime bot'
                        : b.templateId === 'drama-bot'
                        ? 'Drama bot'
                        : 'Kino bot';
                    return (
                      <div
                        key={b.id}
                        className="rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.07] dark:border-white/[0.09] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0"
                            style={{ backgroundColor: b.accentColor || '#0284C7' }}
                          >
                            {b.avatarEmoji || (isMovie ? '🎬' : '🛍️')}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                              {b.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              @{b.username} · {isMovie ? mediaTag : b.category}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              hapticImpact('light');
                              onOpenBotWorkspace(b.id, isMovie ? 'movies' : 'catalog');
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                          >
                            {isMovie ? (
                              <>
                                <Film className="w-3.5 h-3.5" />
                                Kino joylash
                              </>
                            ) : (
                              <>
                                <Camera className="w-3.5 h-3.5" />
                                Rasm yuklash
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              hapticImpact('light');
                              onOpenBotWorkspace(b.id, 'miniapp');
                            }}
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#0D1524] border border-slate-900/10 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                          >
                            Mini Ilova
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredServices.map((svc) => (
              <button
                key={svc.id}
                type="button"
                onClick={() => openServiceModal(svc)}
                className="text-left ft-surface ft-surface-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 active:scale-[0.99]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-sky-500/10 dark:bg-white/[0.06] flex items-center justify-center text-2xl shrink-0">
                      {svc.emoji}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {svc.popular && (
                        <span className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Top
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.07] text-[10.5px] font-mono text-slate-600 dark:text-slate-300">
                        {svc.badge}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug">
                      {svc.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                      {svc.shortDesc}
                    </p>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.07] flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{svc.category}</span>
                  <span className="font-semibold text-[#0284C7] dark:text-sky-400">
                    {svc.isClockBuilder
                      ? 'Sozlash →'
                      : svc.id === 'bot-full-control'
                      ? 'Nazoratga o‘tish →'
                      : svc.buildScript
                      ? 'Skript olish →'
                      : 'Qo‘llanma →'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: 52 TELEGRAM IDEAS */}
      {subTab === 'ideas' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredIdeas.map((idea) => {
            const saved = savedIdeaIds.includes(idea.id);
            return (
              <div
                key={idea.id}
                className="ft-surface ft-surface-interactive rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl leading-none">{idea.emoji}</span>
                      <span className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
                        #{String(idea.number).padStart(2, '0')} · {idea.category}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSaveIdea(idea.id)}
                      aria-label="G‘oyani saqlash"
                      className="w-8 h-8 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06] flex items-center justify-center shrink-0"
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          saved ? 'fill-[#0284C7] text-[#0284C7] dark:fill-sky-400 dark:text-sky-400' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug">
                    {idea.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {idea.summary}
                  </p>
                  {idea.copySample && (
                    <div className="p-2.5 rounded-xl bg-slate-900/[0.04] dark:bg-[#080E18] text-[11px] font-mono text-slate-700 dark:text-slate-200 break-words">
                      {idea.copySample}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (idea.actionType === 'clock' && idea.clockPreset) {
                      hapticSuccess();
                      setClockCfg((c) => ({ ...c, ...idea.clockPreset }));
                      setSubTab('clock');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      onNotify(`"${idea.title}" uslubi jonli soatga qo‘llandi!`);
                    } else if (idea.actionType === 'autoreply' && idea.autoReplyPresetId) {
                      const preset = AUTO_REPLY_PRESETS.find((p) => p.id === idea.autoReplyPresetId);
                      if (preset) {
                        hapticSuccess();
                        setAutoReplyCfg((prev) => ({
                          ...prev,
                          enabled: true,
                          ...preset.patch,
                          rules: preset.patch.rules ?? prev.rules,
                        }));
                        setSubTab('clock');
                        window.scrollTo({ top: 420, behavior: 'smooth' });
                        onNotify(`"${preset.label}" avto-javob shabloni qo‘llandi!`);
                      }
                    } else if (idea.actionType === 'connect') {
                      hapticImpact('light');
                      setSubTab('clock');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    } else if (idea.actionType === 'copy' && idea.copySample) {
                      copyText(idea.copySample, 'Shablon');
                    } else if (idea.targetServiceId) {
                      const found = TELEGRAM_SERVICES.find((s) => s.id === idea.targetServiceId);
                      if (found) openServiceModal(found);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
                >
                  {idea.actionType === 'clock'
                    ? 'Soatga qo‘llash'
                    : idea.actionType === 'autoreply'
                    ? 'Avto-javobga qo‘llash'
                    : idea.actionType === 'connect'
                    ? 'Telefon + SMS ulash'
                    : idea.actionType === 'copy'
                    ? 'Matnni nusxalash'
                    : 'Xizmatni ochish'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Service Detail & Script Modal */}
      {activeService && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03060C]/80 p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#0B111C] border border-slate-900/10 dark:border-white/12 rounded-t-3xl sm:rounded-3xl overflow-hidden animate-sheet-up">
            <div className="px-5 py-4 border-b border-slate-900/[0.08] dark:border-white/[0.08] flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-sky-500/12 flex items-center justify-center text-2xl shrink-0">
                  {activeService.emoji}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
                    {activeService.category} · {activeService.badge}
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-950 dark:text-white truncate">
                    {activeService.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveService(null)}
                aria-label="Yopish"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeService.shortDesc}
              </p>

              {activeService.defaultInputLabel && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {activeService.defaultInputLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={serviceCustomInput}
                    onChange={(e) => setServiceCustomInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs leading-relaxed outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Qanday sozlanadi:
                </div>
                <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {activeService.steps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-5 h-5 rounded-md bg-sky-500/12 text-[#0284C7] dark:text-sky-300 font-mono text-[10.5px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5">{st}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {activeService.ideas.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                    Foydali g‘oyalar:
                  </div>
                  <div className="space-y-1.5">
                    {activeService.ideas.map((idText, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-amber-500/[0.07] border border-amber-500/20 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                      >
                        {idText}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeScript && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Tayyor Python skript ({activeService.scriptFilename || 'script.py'})
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(activeScript, 'Skript')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/12 text-[#0284C7] dark:text-sky-300 text-[11px] font-semibold"
                    >
                      <Copy className="w-3 h-3" />
                      Nusxa
                    </button>
                  </div>
                  <pre className="max-h-60 overflow-auto rounded-2xl bg-[#06090F] border border-white/10 p-3.5 text-[11px] font-mono text-sky-100 leading-relaxed">
                    {activeScript}
                  </pre>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-end gap-2 shrink-0">
              {activeService.category === 'Bot Nazorati' && (
                <button
                  type="button"
                  onClick={() => {
                    hapticImpact('light');
                    setActiveService(null);
                    setSubTab('control');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500/12 text-[#0284C7] dark:text-sky-300 text-xs font-semibold"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Bot Nazoratiga o‘tish
                </button>
              )}
              {activeScript && (
                <button
                  type="button"
                  onClick={() => {
                    hapticSuccess();
                    downloadTextFile(activeService.scriptFilename || 'botusta_service.py', activeScript);
                    onNotify(`${activeService.scriptFilename || 'script.py'} yuklab olindi!`);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Skriptni yuklab olish
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveService(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
