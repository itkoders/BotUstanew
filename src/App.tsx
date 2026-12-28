import {
  ArrowRight,
  Bot,
  Crown,
  Home,
  LayoutGrid,
  Lightbulb,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  User,
  Volume2,
  VolumeX,
  Wand2,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import castleHeroImg from './assets/images/hogwarts_hero_castle_1798430849601.jpg';
import greatHallImg from './assets/images/hogwarts_great_hall_1798430849297.jpg';
import crestEmblemImg from './assets/images/hogwarts_crest_emblem_1798430850182.jpg';
import potionVaultImg from './assets/images/hogwarts_potion_vault_1798430850688.jpg';
import goldenSnitchImg from './assets/images/hogwarts_golden_snitch_1798432454298.jpg';
import sortingHatImg from './assets/images/hogwarts_sorting_hat_1798432455242.jpg';
import wandAltarImg from './assets/images/hogwarts_wand_altar_1798432455679.jpg';
import owlExpressImg from './assets/images/hogwarts_owl_express_1798432456380.jpg';
import { AdminPanelView } from './components/AdminPanelView';
import { BootSplash } from './components/BootSplash';
import { BotWorkspace } from './components/BotWorkspace';
import { CreateBotModal } from './components/CreateBotModal';
import { IdeasHubView } from './components/IdeasHubView';
import { MagicAmbience, triggerSpellBurst } from './components/MagicAmbience';
import { MagicArtifacts3D } from './components/MagicArtifacts3D';
import { MagicCard } from './components/MagicCard';
import { MagicMusicPlayer } from './components/MagicMusicPlayer';
import { PerchedOwl, PerchedWizard } from './components/PerchedWizard';
import { MyBotsView } from './components/MyBotsView';
import { PlatformPlansCard } from './components/PlatformPlansCard';
import { QuestProgressCard } from './components/QuestProgressCard';
import { QuickSearchModal } from './components/QuickSearchModal';
import { SafeImage } from './components/SafeImage';
import { SortingQuizModal } from './components/SortingQuizModal';
import { TelegramAuthModal } from './components/TelegramAuthModal';
import { TelegramLoginGate } from './components/TelegramLoginGate';
import { TelegramServicesView } from './components/TelegramServicesView';
import { TemplateGallery } from './components/TemplateGallery';
import { TemplatePreviewModal } from './components/TemplatePreviewModal';
import { useAuth, type TelegramAccountUser } from './context/AuthContext';
import { BOT_IDEAS } from './data/ideas';
import { BOT_TEMPLATES, getTemplateById } from './data/templates';
import {
  createBlankBot,
  createBotFromTemplate,
  fetchBotItems,
  fetchMyBots,
  subscribeStateChanges,
} from './lib/botService';
import { connectLiveBot } from './lib/telegramLive';
import { formatCompact, formatUZS, PAYMENT_PROVIDERS_META } from './lib/format';
import {
  applyHouseTheme,
  getSavedHouse,
  getSavedMagicFx,
  HOGWARTS_HOUSES,
  saveMagicFx,
  type HogwartsHouseId,
} from './lib/houseTheme';
import { getSavedMagicSound, playMagicSfx, saveMagicSound } from './lib/magicAudio';
import {
  awardQuestAction,
  loadQuestProgress,
  toggleFavoriteTemplate,
  type QuestActionId,
  type QuestProgress,
} from './lib/questProgress';
import {
  getTelegramColorScheme,
  hapticImpact,
  initTelegramWebApp,
  isInTelegram,
  syncTelegramBackButton,
} from './lib/telegram';
import type { BotRecord, BotTemplate } from './types/bot';

type MainRoute = 'home' | 'templates' | 'services' | 'ideas' | 'bots' | 'account' | 'admin';

const NAV_ITEMS: Array<{ id: MainRoute; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Asosiy', icon: Home },
  { id: 'templates', label: 'Shablon', icon: LayoutGrid },
  { id: 'services', label: 'Xizmatlar', icon: Wrench },
  { id: 'ideas', label: 'G‘oyalar', icon: Lightbulb },
  { id: 'bots', label: 'Botlar', icon: Bot },
  { id: 'account', label: 'Hisob', icon: User },
];

const MOBILE_NAV_ITEMS: Array<{ id: MainRoute; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Asosiy', icon: Home },
  { id: 'templates', label: 'Shablon', icon: LayoutGrid },
  { id: 'services', label: 'Xizmat', icon: Wrench },
  { id: 'ideas', label: 'G‘oyalar', icon: Lightbulb },
  { id: 'bots', label: 'Botlar', icon: Bot },
];

export default function App() {
  const {
    telegramUser,
    ownerKey,
    profile,
    isAdmin,
    botLoginConfigured,
    userbotConfigured,
    authProvidersConfigured,
    botUsername,
    authReady,
    signingIn,
    authError,
    setTelegramUserLocal,
    signOut,
    clearAuthError,
  } = useAuth();

  const [isDark, setIsDark] = useState<boolean>(() => {
    const tgScheme = getTelegramColorScheme();
    if (tgScheme) return tgScheme === 'dark';
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('botusta_theme');
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
    }
    return true;
  });

  const [house, setHouse] = useState<HogwartsHouseId>(() => getSavedHouse());
  const [magicFx, setMagicFx] = useState<boolean>(() => getSavedMagicFx());
  const [magicSound, setMagicSound] = useState<boolean>(() => getSavedMagicSound());
  const [lumosKey, setLumosKey] = useState(0);
  const [sortingQuizOpen, setSortingQuizOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quest, setQuest] = useState<QuestProgress>(() => loadQuestProgress());

  const earnPoints = useCallback((action: QuestActionId, reward: number, msg?: string) => {
    setQuest((prev) => {
      const { next, gained } = awardQuestAction(prev, action, reward);
      if (gained > 0) {
        playMagicSfx('quest');
        triggerSpellBurst(window.innerWidth * 0.5, window.innerHeight * 0.3, 28);
        setToast(msg ? `${msg} (+${gained} ball)` : `+${gained} fakultet bali qo‘shildi!`);
      }
      return next;
    });
  }, []);

  const handleToggleFavTemplate = useCallback((templateId: string, name: string) => {
    hapticImpact('light');
    playMagicSfx('spark');
    setQuest((prev) => {
      const { next, added } = toggleFavoriteTemplate(prev, templateId);
      setToast(added ? `“${name}” sevimlilarga saqlandi` : `“${name}” sevimlilardan olindi`);
      return next;
    });
  }, []);

  const handleToggleTheme = useCallback(() => {
    setIsDark((d) => !d);
    setLumosKey((k) => k + 1);
    playMagicSfx('open');
  }, []);

  const handleSelectHouse = useCallback((next: HogwartsHouseId) => {
    hapticImpact('light');
    setHouse(next);
    applyHouseTheme(next);
    playMagicSfx('house');
    triggerSpellBurst(window.innerWidth * 0.5, 160, 26);
    const meta = HOGWARTS_HOUSES.find((h) => h.id === next);
    setQuest((prev) => {
      const { next: updated, gained } = awardQuestAction(prev, 'house_switch', 10);
      if (meta) {
        setToast(
          gained > 0
            ? `${meta.name} fakulteti qo‘llandi (+${gained} ball)`
            : `${meta.name} fakulteti ranglari qo‘llandi (${meta.uzTrait})`,
        );
      }
      return updated;
    });
  }, []);

  const handleToggleMagicFx = useCallback(() => {
    setMagicFx((prev) => {
      const next = !prev;
      saveMagicFx(next);
      return next;
    });
  }, []);

  const handleToggleMagicSound = useCallback(() => {
    setMagicSound((prev) => {
      const next = !prev;
      saveMagicSound(next);
      if (next) playMagicSfx('spark');
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((open) => !open);
        playMagicSfx('open');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [route, setRoute] = useState<MainRoute>('home');
  const [bots, setBots] = useState<BotRecord[]>([]);
  const [botsLoading, setBotsLoading] = useState(false);
  const [activeBotId, setActiveBotId] = useState<string | null>(null);
  const [activeBotInitialTab, setActiveBotInitialTab] = useState<'overview' | 'miniapp' | 'builder' | 'movies' | 'catalog' | 'orders' | 'payments' | 'marketing' | 'analytics' | 'settings'>('builder');
  const [previewTemplate, setPreviewTemplate] = useState<BotTemplate | null>(null);
  const [previewMode, setPreviewMode] = useState<'chat' | 'miniapp'>('chat');
  const [createTarget, setCreateTarget] = useState<{ open: boolean; template: BotTemplate | null }>({
    open: false,
    template: null,
  });
  const [pendingAction, setPendingAction] = useState<
    { type: 'create'; template: BotTemplate | null } | null
  >(null);
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [ideaIndex, setIdeaIndex] = useState(() => new Date().getDate() % BOT_IDEAS.length);
  const [toast, setToast] = useState<string | null>(null);
  const [bootDone, setBootDone] = useState(false);
  const [previewGuestMode, setPreviewGuestMode] = useState(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const handleBootFinished = useCallback(() => {
    setBootDone(true);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync Tailwind .dark class and Telegram WebApp header color
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('botusta_theme', isDark ? 'dark' : 'light');
    initTelegramWebApp(isDark);
  }, [isDark]);

  // Load bots from Render PostgreSQL / server store (strictly isolated per user session)
  const uid = ownerKey || 'guest';
  const storageMode: 'cloud' | 'local' = 'cloud';

  const reloadBots = useCallback(async () => {
    try {
      const list = await fetchMyBots();
      setBots(list);
    } catch {
      // Keep current list gracefully on transient network issue
    } finally {
      setBotsLoading(false);
    }
  }, []);

  const reloadLocalBots = useCallback(() => {
    void reloadBots();
  }, [reloadBots]);

  useEffect(() => {
    if (!authReady) return;
    if (ownerKey === 'guest') {
      setBots([]);
      setActiveBotId(null);
      setBotsLoading(false);
      return;
    }
    setBotsLoading(true);
    void reloadBots();
    const unsub = subscribeStateChanges((scope) => {
      if (scope === 'bots') {
        void reloadBots();
      }
    });
    return unsub;
  }, [authReady, ownerKey, reloadBots]);

  const activeBot = useMemo(
    () => bots.find((b) => b.id === activeBotId) ?? null,
    [bots, activeBotId],
  );

  // Sync native Telegram Mini App BackButton when viewing a modal or bot workspace
  useEffect(() => {
    const hasBack = Boolean(previewTemplate || createTarget.open || signInPromptOpen || activeBotId);
    return syncTelegramBackButton(hasBack, () => {
      hapticImpact('light');
      if (previewTemplate) {
        setPreviewTemplate(null);
      } else if (createTarget.open) {
        setCreateTarget({ open: false, template: null });
      } else if (signInPromptOpen) {
        setSignInPromptOpen(false);
        setPendingAction(null);
        clearAuthError();
      } else if (activeBotId) {
        setActiveBotId(null);
      }
    });
  }, [previewTemplate, createTarget.open, signInPromptOpen, activeBotId, clearAuthError]);

  const featuredTemplates = useMemo(
    () => BOT_TEMPLATES.filter((t) => t.featured).slice(0, 4),
    [],
  );

  const newTemplates = useMemo(
    () => BOT_TEMPLATES.filter((t) => t.isNew).slice(-4).reverse(),
    [],
  );

  const totals = useMemo(() => {
    return bots.reduce(
      (acc, b) => {
        acc.subscribers += b.stats.subscribers || 0;
        acc.orders += b.stats.totalOrders || 0;
        acc.revenue += b.stats.totalRevenue || 0;
        return acc;
      },
      { subscribers: 0, orders: 0, revenue: 0 },
    );
  }, [bots]);

  const requestCreate = (template: BotTemplate | null) => {
    setPreviewTemplate(null);
    setCreateTarget({ open: true, template });
  };

  const handleTelegramAuthenticated = (loggedIn: TelegramAccountUser) => {
    setTelegramUserLocal(loggedIn);
    setSignInPromptOpen(false);
    setActiveBotId(null);
    notify(`Xush kelibsiz, ${loggedIn.firstName}! Telegram akkauntingiz ulandi.`);
    if (pendingAction?.type === 'create') {
      setCreateTarget({ open: true, template: pendingAction.template });
      setPendingAction(null);
    }
  };

  const handleCreateBot = async (
    name: string,
    username: string,
    emoji: string,
    token?: string,
    forceSub?: { enabled: boolean; channels: string[] },
  ) => {
    const autoConnectIfToken = async (
      created: BotRecord,
      seededItems: Array<{
        id: string;
        botId: string;
        ownerId: string;
        name: string;
        description: string;
        category: string;
        emoji: string;
        price: number;
        oldPrice: number;
        inStock: boolean;
        salesCount: number;
      }>,
    ) => {
      if (!token) return { username: null as string | null, error: null as string | null };
      try {
        const res = await connectLiveBot(created, seededItems, token, 'polling');
        if (res.ok && res.status?.telegramUsername) {
          return { username: res.status.telegramUsername, error: null };
        }
        return { username: null, error: res.error || 'Token tasdiqlanmadi.' };
      } catch {
        return { username: null, error: 'Telegram serveri bilan aloqa uzildi.' };
      }
    };

    try {
      const created = createTarget.template
        ? await createBotFromTemplate(uid, createTarget.template, name, username, forceSub)
        : await createBlankBot(uid, name, username, emoji, forceSub);
      const savedItems = await fetchBotItems(created.id).catch(() => []);
      const conn = await autoConnectIfToken(created, savedItems);
      await reloadBots();
      setCreateTarget({ open: false, template: null });
      setRoute('bots');
      setActiveBotId(created.id);
      notify(
        conn.username
          ? `${created.name} yaratildi va @${conn.username} jonli ishga tushdi!`
          : conn.error
            ? `${created.name} bazaga saqlandi, lekin ulanishda xatolik: ${conn.error}`
            : `${created.name} server bazasiga muvaffaqiyatli saqlandi!`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bot yaratishda xatolik yuz berdi.');
    }
  };

  const navigate = (next: MainRoute) => {
    hapticImpact('light');
    setActiveBotId(null);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const firstName = telegramUser?.firstName || 'Foydalanuvchi';

  const visibleNavItems = isAdmin
    ? [...NAV_ITEMS, { id: 'admin' as MainRoute, label: 'Admin', icon: Crown }]
    : NAV_ITEMS;

  // Mandatory Telegram Account Login Gate for BotUsta Mini App
  if (!bootDone) {
    return <BootSplash ready={authReady} onFinished={handleBootFinished} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center gap-3 bg-[#F5F0E6] dark:bg-[#09080E] text-[#1C1610] dark:text-[#F4EFE4] px-6 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <p className="text-xs font-medium">Hisob holati tekshirilmoqda...</p>
      </div>
    );
  }

  if (!telegramUser && (authProvidersConfigured || !previewGuestMode)) {
    return (
      <TelegramLoginGate
        botLoginConfigured={botLoginConfigured}
        userbotConfigured={userbotConfigured}
        botUsername={botUsername}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleTelegramAuthenticated}
        onEnterPreview={!authProvidersConfigured ? () => setPreviewGuestMode(true) : undefined}
      />
    );
  }

  return (
    <div className="relative min-h-dvh flex ft-canvas text-[#1C1610] dark:text-[#F4EFE4]">
      <MagicAmbience />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 ft-chrome border-r z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[var(--hp-border)]">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-[#D4AF37]/45 bg-[#09080E] shrink-0">
            <img
              src={crestEmblemImg}
              alt="BotUsta"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-105"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-left min-w-0"
          >
            <div className="font-display text-base font-bold tracking-[0.04em] text-[#1C1610] dark:text-[#F4EFE4] leading-tight whitespace-nowrap">
              BotUsta
            </div>
            <div className="text-[10px] font-mono hp-accent-text leading-tight whitespace-nowrap">
              Telegram Mini App
            </div>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'hp-accent-soft hp-accent-text border hp-accent-border'
                    : 'text-[#6A5D4B] dark:text-[#ABA18D] hover:text-[#1C1610] dark:hover:text-[#F4EFE4] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{item.label}</span>
                {item.id === 'ideas' && (
                  <span className="ml-auto text-xs font-mono tabular-nums hp-accent-text">
                    {BOT_IDEAS.length}
                  </span>
                )}
                {item.id === 'bots' && bots.length > 0 && (
                  <span className="ml-auto text-xs font-mono tabular-nums text-[#8A7D6A] dark:text-[#8E8573]">
                    {bots.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--hp-border)] space-y-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#5A4E3E] dark:text-[#C5BCA8] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
          >
            {isDark ? <Sun className="w-[18px] h-[18px] hp-accent-text" /> : <Moon className="w-[18px] h-[18px]" />}
            <span>{isDark ? 'Pergament (yorug‘)' : 'Tun (qorong‘i)'}</span>
          </button>

          {telegramUser ? (
            <button
              type="button"
              onClick={() => navigate('account')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-left transition-colors"
            >
              <div
                className="w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 text-[#161004]"
                style={{
                  background: HOGWARTS_HOUSES.find((h) => h.id === house)?.swatchGradient || 'linear-gradient(135deg, #8E1E2B 0%, #D4AF37 100%)',
                  color: '#FFFDF8',
                }}
              >
                {(telegramUser.firstName || 'T')[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                  {telegramUser.firstName}
                </div>
                <div className="text-[11px] text-[#7D705C] dark:text-[#968C79] truncate">
                  {telegramUser.username ? `@${telegramUser.username}` : telegramUser.phoneMasked || `ID: ${telegramUser.id}`}
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSignInPromptOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              Telegram orqali kirish
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="relative z-10 flex-1 lg:pl-60 pt-[60px] lg:pt-0 flex flex-col min-w-0 overflow-x-hidden">
        {/* Mobile Compact Telegram Mini App Header (fixed solid opaque bar) */}
        <header className="lg:hidden fixed top-0 left-0 right-0 z-30 h-[60px] px-3 sm:px-4 pt-safe flex items-center justify-between gap-2 ft-chrome border-b">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2 text-left min-w-0 shrink"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#D4AF37]/45 bg-[#09080E] shrink-0">
              <img
                src={crestEmblemImg}
                alt="BotUsta"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-105"
              />
            </div>
            <div className="leading-tight min-w-0">
              <div className="font-display text-[15px] font-bold tracking-[0.04em] text-[#1C1610] dark:text-[#F4EFE4] truncate">
                BotUsta
              </div>
              <div className="text-[10px] font-mono hp-accent-text truncate">
                Telegram Mini App
              </div>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Mavzuni almashtirish"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-black/[0.04] dark:bg-white/[0.06] text-[#5A4E3E] dark:text-[#E2BA50]"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                aria-label="Admin panel"
                className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                  route === 'admin'
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-500'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] border-transparent text-amber-500'
                }`}
              >
                <Crown className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('account')}
              aria-label="Hisob"
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                route === 'account'
                  ? 'hp-accent-soft hp-accent-border hp-accent-text'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] border-transparent text-[#5A4E3E] dark:text-[#C5BCA8]'
              }`}
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => requestCreate(null)}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap active:scale-[0.97]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Yangi</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[88px] lg:pb-10 min-w-0">
          {!telegramUser && !authProvidersConfigured && (
            <div className="mb-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <span>
                <strong>Preview rejimi:</strong> haqiqiy majburiy Telegram kirish Render kalitlari (
                <code className="font-mono">BOTUSTA_BOT_TOKEN</code>,{' '}
                <code className="font-mono">TG_API_ID</code>,{' '}
                <code className="font-mono">TG_API_HASH</code>) kiritilgach ishlaydi.
              </span>
              <button
                type="button"
                onClick={() => setPreviewGuestMode(false)}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-semibold whitespace-nowrap"
              >
                Telegram bilan kirish
              </button>
            </div>
          )}
          {route === 'home' && !activeBot && (() => {
            const spotlightIdea = BOT_IDEAS[ideaIndex % BOT_IDEAS.length];
            const spotlightTpl = getTemplateById(spotlightIdea.recommendedTemplateId);
            const activeHouseMeta = HOGWARTS_HOUSES.find((h) => h.id === house) || HOGWARTS_HOUSES[0];
            return (
              <div className="space-y-5 sm:space-y-6">
                {/* Cinematic Hogwarts Castle Hero Banner */}
                <section className="relative rounded-3xl overflow-hidden border border-[#D4AF37]/35 bg-[#09080E] min-h-[270px] sm:min-h-[320px] flex items-end hp-reveal">
                  <img
                    src={castleHeroImg}
                    alt="BotUsta qal'asi"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  {/* Floating candlelight orbs across castle sky */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                    <span className="hp-candle hp-lantern-orb absolute left-[18%] top-[22%] w-16 h-16 rounded-full bg-[#FBE6A2]/25 blur-xl" />
                    <span className="hp-candle hp-lantern-orb absolute left-[58%] top-[16%] w-20 h-20 rounded-full bg-[#D4AF37]/22 blur-2xl" style={{ animationDelay: '1.1s' }} />
                    <span className="hp-candle hp-lantern-orb absolute right-[14%] top-[30%] w-14 h-14 rounded-full bg-[#FBE6A2]/25 blur-xl" style={{ animationDelay: '2.2s' }} />
                    <span className="hp-candle absolute left-[24%] top-[28%] w-1.5 h-3.5 rounded-sm bg-[#FBE6A2]/90 shadow-[0_0_12px_4px_rgba(251,230,162,0.55)]" style={{ animationDelay: '0.4s' }} />
                    <span className="hp-candle absolute left-[64%] top-[24%] w-1.5 h-3 rounded-sm bg-[#FBE6A2]/85 shadow-[0_0_10px_3px_rgba(212,175,55,0.5)]" style={{ animationDelay: '1.7s' }} />
                    <span className="hp-candle absolute right-[20%] top-[35%] w-1 h-2.5 rounded-sm bg-[#FBE6A2]/85 shadow-[0_0_10px_3px_rgba(251,230,162,0.45)]" style={{ animationDelay: '2.8s' }} />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(95deg, rgba(9,8,14,0.94) 0%, rgba(9,8,14,0.72) 48%, rgba(9,8,14,0.28) 100%)',
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(9,8,14,0.18) 0%, rgba(9,8,14,0.08) 45%, rgba(9,8,14,0.88) 100%)',
                    }}
                  />

                  <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                    <div className="max-w-xl space-y-2.5">
                      <div className="text-[11px] font-mono tracking-[0.14em] uppercase text-[#E2BA50]">
                        Salom, {firstName} · {BOT_TEMPLATES.length} shablon · {BOT_IDEAS.length} g‘oya
                      </div>
                      <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-[0.02em] text-[#FBF7EE] leading-tight">
                        BotUsta — Sehrli Bot &amp; Mini Ilova Ustaxonasi
                      </h1>
                      <p className="text-xs sm:text-sm text-[#D6CEBC] leading-relaxed max-w-lg">
                        Kod yozmasdan Telegram botlar, tayyor Mini Ilovalar va uzluksiz AI avto-javob tizimini bir necha daqiqada ishga tushiring.
                      </p>
                      <div className="flex flex-wrap items-end gap-x-3 gap-y-[70px] sm:gap-y-12 pt-[88px] sm:pt-[96px]">
                        <div className="relative">
                          <PerchedWizard
                            house={house}
                            className="absolute bottom-[calc(100%-8px)] left-1/2 -translate-x-1/2 z-20"
                          />
                          <button
                            type="button"
                            onClick={() => requestCreate(null)}
                            className="relative z-10 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary hp-shimmer-btn text-xs sm:text-sm font-semibold whitespace-nowrap active:scale-[0.97]"
                          >
                            <Plus className="w-4 h-4" />
                            Yangi bot yaratish
                          </button>
                        </div>
                        <div className="relative">
                          <PerchedOwl className="absolute bottom-[calc(100%-5px)] right-2 sm:right-2.5 z-20" />
                          <button
                            type="button"
                            onClick={() => {
                              playMagicSfx('open');
                              setSortingQuizOpen(true);
                            }}
                            className="relative z-10 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#161321]/92 hover:bg-[#211C31] border border-[#D4AF37]/45 text-xs sm:text-sm font-medium text-[#F4EFE4] whitespace-nowrap transition-colors"
                          >
                            <Wand2 className="w-3.5 h-3.5 text-[#E2BA50]" />
                            Saralovchi test
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playMagicSfx('open');
                            setQuickSearchOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#161321]/85 hover:bg-[#211C31] border border-white/15 text-xs font-medium text-[#E8E1D3] whitespace-nowrap transition-colors"
                        >
                          <Search className="w-3.5 h-3.5 text-[#E2BA50]" />
                          <span>Qidiruv</span>
                          <span className="hidden sm:inline text-[10px] font-mono opacity-65 ml-1">Ctrl+K</span>
                        </button>
                      </div>
                    </div>

                    <div className="hidden md:flex flex-col items-end text-right shrink-0 space-y-2">
                      <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#D4AF37]/65 shadow-2xl bg-[#09080E]">
                        <img
                          src={activeHouseMeta.crestImg}
                          alt={`${activeHouseMeta.name} gerbi`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <div className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#C9BA96]">
                          Tanlangan fakultet
                        </div>
                        <div className="font-display text-lg font-bold text-[#FBF7EE] leading-tight">
                          {activeHouseMeta.name}
                        </div>
                        <div className="text-[11px] text-[#D4AF37]">{activeHouseMeta.uzTrait}</div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Hogwarts House Theme Switcher + Audio/FX Toolbar */}
                <section className="ft-surface rounded-2xl p-3 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-3 hp-reveal">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                    {HOGWARTS_HOUSES.map((h) => {
                      const active = house === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => handleSelectHouse(h.id)}
                          className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap border ${
                            active
                              ? 'hp-accent-soft hp-accent-border text-[#1C1610] dark:text-[#F4EFE4] font-semibold'
                              : 'border-transparent text-[#6A5D4B] dark:text-[#ABA18D] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <img
                            src={h.crestImg}
                            alt={h.name}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 rounded-md object-cover shrink-0 border border-white/30 bg-[#09080E]"
                          />
                          <span>{h.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleMagicFx}
                      title="Sehrli effektlarni yoqish/o‘chirish"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors ${
                        magicFx
                          ? 'hp-accent-soft hp-accent-border hp-accent-text'
                          : 'border-[var(--hp-border)] text-[#7D705C] dark:text-[#ABA18D]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Effekt</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleMagicSound}
                      title="Sehrli ovozlarni yoqish/o‘chirish"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors ${
                        magicSound
                          ? 'hp-accent-soft hp-accent-border hp-accent-text'
                          : 'border-[var(--hp-border)] text-[#7D705C] dark:text-[#ABA18D]'
                      }`}
                    >
                      {magicSound ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">Ovoz</span>
                    </button>
                  </div>
                </section>

                {/* Interactive House Cup Quest Progress & Daily Bonus */}
                <QuestProgressCard
                  progress={quest}
                  houseName={activeHouseMeta.name}
                  houseGradient={activeHouseMeta.swatchGradient}
                  onClaimChest={() => {
                    earnPoints('daily_chest', 20, `Kunlik bonus ochildi! Bugungi g‘oya: ${spotlightIdea.title}`);
                  }}
                  onOpenSortingQuiz={() => {
                    playMagicSfx('open');
                    setSortingQuizOpen(true);
                  }}
                  onRunQuestShortcut={(id) => {
                    if (id === 'sorting_quiz') {
                      playMagicSfx('open');
                      setSortingQuizOpen(true);
                    } else if (id === 'open_miniapp') {
                      const kino = getTemplateById('kino-bot') || BOT_TEMPLATES[0];
                      setPreviewMode('miniapp');
                      setPreviewTemplate(kino);
                      earnPoints('open_miniapp', 15, 'Mini Ilova sinab ko‘rildi');
                    } else if (id === 'house_switch') {
                      const idx = HOGWARTS_HOUSES.findIndex((h) => h.id === house);
                      handleSelectHouse(HOGWARTS_HOUSES[(idx + 1) % HOGWARTS_HOUSES.length].id);
                    } else if (id === 'daily_chest') {
                      earnPoints('daily_chest', 20, `Kunlik bonus ochildi! Bugungi g‘oya: ${spotlightIdea.title}`);
                    }
                  }}
                />

                {/* Compact Live App KPI Strip */}
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {(bots.length > 0
                    ? [
                        { label: 'Botlarim', value: `${bots.length} ta` },
                        { label: 'Obunachilar', value: formatCompact(totals.subscribers) },
                        { label: 'Buyurtmalar', value: `${totals.orders} ta` },
                        { label: 'Tushum', value: formatUZS(totals.revenue) },
                      ]
                    : [
                        { label: 'Tayyor shablonlar', value: `${BOT_TEMPLATES.length} ta` },
                        { label: 'Biznes g‘oyalar', value: `${BOT_IDEAS.length} ta` },
                        { label: 'Mini Ilovalar', value: `${BOT_TEMPLATES.length} ta` },
                        { label: 'To‘lov tizimlari', value: '6 ta + naqd' },
                      ]
                  ).map((item) => (
                    <div
                      key={item.label}
                      className="ft-surface rounded-2xl p-3.5 sm:p-4"
                    >
                      <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D]">{item.label}</div>
                      <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#1C1610] dark:text-[#F4EFE4] mt-0.5 truncate">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Interactive Three.js 3D Harry Potter Artifacts Chamber */}
                <MagicArtifacts3D
                  houseId={house}
                  onTryIdeas={(artifact) => {
                    playMagicSfx('open');
                    if (artifact === 'snitch' || artifact === 'lantern') {
                      navigate('templates');
                    } else if (artifact === 'wand' || artifact === 'hourglass') {
                      navigate('services');
                    } else {
                      navigate('ideas');
                    }
                  }}
                />

                {/* Generated Wizarding Artwork Gallery & Interactive Shortcuts */}
                <section className="space-y-3">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                        Sehrli Galereya
                      </h2>
                      <p className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                        Har bir illyustratsiya — tayyor bot g‘oyasi va bo‘limga tezkor yo‘lak.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[
                      {
                        img: goldenSnitchImg,
                        tag: 'Tezkor',
                        title: 'Oltin Snitch',
                        desc: 'Konkurs, Giveaway va tezkor VIP buyurtma botlari',
                        action: () => {
                          const tpl = getTemplateById('giveaway-bot') || BOT_TEMPLATES[0];
                          setPreviewMode('miniapp');
                          setPreviewTemplate(tpl);
                        },
                      },
                      {
                        img: wandAltarImg,
                        tag: 'AI Avto',
                        title: 'Tayoqcha & Kitob',
                        desc: '24/7 uzluksiz AI avto-javob va kalit so‘zlar',
                        action: () => navigate('services'),
                      },
                      {
                        img: sortingHatImg,
                        tag: 'Test',
                        title: 'Saralovchi Shlyapa',
                        desc: '3 savolda sizga eng mos biznes botni toping',
                        action: () => {
                          playMagicSfx('open');
                          setSortingQuizOpen(true);
                        },
                      },
                      {
                        img: owlExpressImg,
                        tag: 'Sayohat',
                        title: 'Tungi Ekspress',
                        desc: 'Kino, Musiqa va Sayohat Mini Ilova shablonlari',
                        action: () => navigate('templates'),
                      },
                    ].map((card) => (
                      <MagicCard key={card.title} className="rounded-2xl">
                        <button
                          type="button"
                          onClick={card.action}
                          className="group relative w-full h-48 rounded-2xl overflow-hidden border border-[#D4AF37]/30 text-left bg-[#09080E] block"
                        >
                          <img
                            src={card.img}
                            alt={card.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#09080E] via-[#09080E]/35 to-transparent" />
                          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#09080E]/85 border border-[#D4AF37]/40 text-[10px] font-mono text-[#F6DF93]">
                            {card.tag}
                          </span>
                          <div className="absolute bottom-3 left-3 right-3">
                            <div className="font-display text-sm font-bold text-[#FBF7EE]">
                              {card.title}
                            </div>
                            <div className="text-[11px] text-[#DED5C2] leading-snug line-clamp-2 mt-0.5">
                              {card.desc}
                            </div>
                          </div>
                        </button>
                      </MagicCard>
                    ))}
                  </div>
                </section>

                {/* Editorial Atmospheric Feature Cards */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => navigate('templates')}
                    className="group relative rounded-2xl overflow-hidden border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] min-h-[156px] text-left flex items-end transition-colors bg-[#100E16]"
                  >
                    <img
                      src={greatHallImg}
                      alt="Botlar ustaxonasi"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(100deg, rgba(10,8,14,0.92) 0%, rgba(10,8,14,0.68) 55%, rgba(10,8,14,0.32) 100%)',
                      }}
                    />
                    <div className="relative z-10 p-5 space-y-1">
                      <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#E2BA50]">
                        Katalog &amp; Chatlar
                      </div>
                      <div className="font-display text-lg font-bold text-[#FBF7EE]">
                        {BOT_TEMPLATES.length} ta tayyor shablon
                      </div>
                      <div className="text-xs text-[#CFC7B5] max-w-sm">
                        Har bir bot chati va Mini Ilovasida tayyor tugmalar, fonlar va savdo g‘oyalari.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('services')}
                    className="group relative rounded-2xl overflow-hidden border border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] min-h-[156px] text-left flex items-end transition-colors bg-[#100E16]"
                  >
                    <img
                      src={potionVaultImg}
                      alt="AI avto-javob va xizmatlar"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(100deg, rgba(10,8,14,0.92) 0%, rgba(10,8,14,0.68) 55%, rgba(10,8,14,0.32) 100%)',
                      }}
                    />
                    <div className="relative z-10 p-5 space-y-1">
                      <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#E2BA50]">
                        12 ta AI provayder
                      </div>
                      <div className="font-display text-lg font-bold text-[#FBF7EE]">
                        Uzluksiz avto-javob &amp; xizmatlar
                      </div>
                      <div className="text-xs text-[#CFC7B5] max-w-sm">
                        Istalgan AI API kalitini ulang, fe’l-atvorini sozlang va 24/7 ishlab tursin.
                      </div>
                    </div>
                  </button>
                </section>

                {/* 4-Tile Quick Actions */}
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => requestCreate(BOT_TEMPLATES[0])}
                    className="ft-surface ft-surface-interactive rounded-2xl p-3.5 flex items-center gap-3 text-left active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 rounded-xl hp-accent-soft hp-accent-text flex items-center justify-center shrink-0">
                      <Plus className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">Yangi bot</div>
                      <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">1 daqiqada</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('ideas')}
                    className="ft-surface ft-surface-interactive rounded-2xl p-3.5 flex items-center gap-3 text-left active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-[#E2BA50] flex items-center justify-center shrink-0">
                      <Lightbulb className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">{BOT_IDEAS.length} g‘oya</div>
                      <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">Daromad rejalari</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const kino = getTemplateById('kino-bot') || BOT_TEMPLATES[0];
                      setPreviewMode('miniapp');
                      setPreviewTemplate(kino);
                    }}
                    className="ft-surface ft-surface-interactive rounded-2xl p-3.5 flex items-center gap-3 text-left active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">Mini Ilova</div>
                      <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">Jonli ko‘rish</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('services')}
                    className="ft-surface ft-surface-interactive rounded-2xl p-3.5 flex items-center gap-3 text-left active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">Xizmatlar</div>
                      <div className="text-[11px] text-[#7D705C] dark:text-[#ABA18D] truncate">Soat &amp; AI nazorat</div>
                    </div>
                  </button>
                </section>

                {/* Active user's bots launcher */}
                {bots.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base sm:text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                        Faol botlarim
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigate('bots')}
                        className="text-xs font-semibold hp-accent-text hover:underline"
                      >
                        Barchasi ({bots.length})
                      </button>
                    </div>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
                      {bots.slice(0, 6).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setRoute('bots');
                            setActiveBotId(b.id);
                          }}
                          className="snap-start shrink-0 w-64 text-left ft-surface ft-surface-interactive rounded-2xl p-3.5 flex items-center gap-3 active:scale-[0.98]"
                        >
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0"
                            style={{ backgroundColor: b.accentColor || '#8E1E2B' }}
                          >
                            {b.avatarEmoji}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                              {b.name}
                            </div>
                            <div className="text-[11px] text-[#7D705C] dark:text-[#968C79] font-mono truncate">
                              @{b.username}
                            </div>
                            <div className="text-[10.5px] text-[#8A7D6A] dark:text-[#8E8573] mt-0.5 tabular-nums truncate">
                              {b.stats.totalOrders} buyurtma · {formatUZS(b.stats.totalRevenue, b.payments.currency)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Daily Idea Spotlight Card */}
                <section className="ft-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl text-white shrink-0"
                      style={{ backgroundColor: spotlightIdea.accentColor }}
                    >
                      {spotlightIdea.emoji}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono hp-accent-text">
                        <span>G‘OYA #{String(spotlightIdea.number).padStart(2, '0')} / {BOT_IDEAS.length}</span>
                        <span className="text-emerald-700 dark:text-emerald-400">· {spotlightIdea.estimatedRevenue}</span>
                      </div>
                      <h2 className="font-display text-sm sm:text-base font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                        {spotlightIdea.title}
                      </h2>
                      <p className="text-xs text-[#5A4E3E] dark:text-[#C5BCA8] leading-relaxed max-w-2xl">
                        {spotlightIdea.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIdeaIndex((i) => (i + 1) % BOT_IDEAS.length)}
                      title="Keyingi g‘oya"
                      className="w-9 h-9 rounded-xl bg-black/[0.06] hover:bg-black/[0.1] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] flex items-center justify-center text-[#3D3326] dark:text-[#F4EFE4]"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    {spotlightTpl && (
                      <button
                        type="button"
                        onClick={() => requestCreate(spotlightTpl)}
                        className="px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold whitespace-nowrap active:scale-[0.97]"
                      >
                        Boshlash
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('ideas')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4] whitespace-nowrap"
                    >
                      Barchasi
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </section>

                {/* Horizontal Swipeable Trend Templates Carousel */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                      Ommabop shablonlar
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('templates')}
                      className="text-xs font-semibold hp-accent-text hover:underline whitespace-nowrap"
                    >
                      Barcha {BOT_TEMPLATES.length} ta
                    </button>
                  </div>

                  <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 snap-x">
                    {featuredTemplates.map((tpl) => {
                      const isFav = quest.favTemplates.includes(tpl.id);
                      return (
                        <MagicCard
                          key={tpl.id}
                          className="snap-start shrink-0 w-[268px] sm:w-[290px] flex flex-col ft-surface ft-surface-interactive rounded-2xl overflow-hidden"
                        >
                          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1E1912] dark:bg-[#0D0B14]">
                            <SafeImage
                              src={tpl.coverImage}
                              alt={tpl.name}
                              fallbackLabel={tpl.avatarEmoji}
                              accentColor={tpl.accentColor}
                              className="w-full h-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09080E]/82 via-transparent to-transparent" />
                            <button
                              type="button"
                              onClick={() => handleToggleFavTemplate(tpl.id, tpl.name)}
                              aria-label="Sevimlilarga qo‘shish"
                              className="absolute top-2.5 left-2.5 w-7 h-7 rounded-lg bg-[#09080E]/75 border border-[#D4AF37]/30 flex items-center justify-center transition-transform active:scale-90"
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${
                                  isFav ? 'text-[#E2BA50] fill-[#E2BA50]' : 'text-[#F4EFE4]'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewMode('miniapp');
                                setPreviewTemplate(tpl);
                                earnPoints('open_miniapp', 15, 'Mini Ilova ochildi');
                              }}
                              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl ft-btn-primary hp-shimmer-btn text-[10.5px] font-semibold transition-all active:scale-95"
                            >
                              <Smartphone className="w-3 h-3" />
                              Mini Ilova
                            </button>
                            <div className="absolute bottom-2.5 left-3 right-3 text-[11px] font-medium text-[#F4EFE4] flex items-center justify-between pointer-events-none">
                              <span>{tpl.category}</span>
                              <span className="font-mono text-[#E2BA50]">~{tpl.launchMinutes ?? 4} daq</span>
                            </div>
                          </div>
                          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                            <div>
                              <h3 className="text-sm font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                                {tpl.avatarEmoji} {tpl.name}
                              </h3>
                              <p className="text-xs text-[#6A5D4B] dark:text-[#ABA18D] mt-0.5 line-clamp-2">
                                {tpl.shortTagline}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewMode('miniapp');
                                  setPreviewTemplate(tpl);
                                  earnPoints('open_miniapp', 15, 'Mini Ilova ochildi');
                                }}
                                className="px-2.5 py-2 rounded-xl hp-accent-soft hp-accent-text text-xs font-medium"
                              >
                                Mini
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewMode('chat');
                                  setPreviewTemplate(tpl);
                                }}
                                className="flex-1 py-2 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
                              >
                                Sinash
                              </button>
                              <button
                                type="button"
                                onClick={() => requestCreate(tpl)}
                                className="flex-1 py-2 rounded-xl ft-btn-primary hp-shimmer-btn text-xs font-semibold"
                              >
                                Yaratish
                              </button>
                            </div>
                          </div>
                        </MagicCard>
                      );
                    })}
                  </div>
                </section>

                {/* Newest Templates with Generated Covers */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                      Yangi professional shablonlar
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('templates')}
                      className="text-xs font-semibold hp-accent-text hover:underline whitespace-nowrap"
                    >
                      Hammasi
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                    {newTemplates.map((tpl) => {
                      const isFav = quest.favTemplates.includes(tpl.id);
                      return (
                        <MagicCard
                          key={tpl.id}
                          className="flex flex-col ft-surface ft-surface-interactive rounded-2xl overflow-hidden"
                        >
                          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1E1912] dark:bg-[#0D0B14]">
                            <SafeImage
                              src={tpl.coverImage}
                              alt={tpl.name}
                              fallbackLabel={tpl.avatarEmoji}
                              accentColor={tpl.accentColor}
                              className="w-full h-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09080E]/82 via-transparent to-transparent" />
                            <button
                              type="button"
                              onClick={() => handleToggleFavTemplate(tpl.id, tpl.name)}
                              aria-label="Sevimlilarga qo‘shish"
                              className="absolute top-2 left-2 w-7 h-7 rounded-lg bg-[#09080E]/75 border border-[#D4AF37]/30 flex items-center justify-center transition-transform active:scale-90"
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${
                                  isFav ? 'text-[#E2BA50] fill-[#E2BA50]' : 'text-[#F4EFE4]'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewMode('miniapp');
                                setPreviewTemplate(tpl);
                                earnPoints('open_miniapp', 15, 'Mini Ilova ochildi');
                              }}
                              className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg ft-btn-primary hp-shimmer-btn text-[10px] font-semibold transition-all active:scale-95"
                            >
                              <Smartphone className="w-3 h-3" />
                              Mini Ilova
                            </button>
                            <div className="absolute bottom-2 left-3 right-3 text-[10.5px] font-medium text-[#F4EFE4] flex items-center justify-between pointer-events-none">
                              <span>{tpl.category}</span>
                              <span className="text-[#E2BA50] font-semibold">Yangi</span>
                            </div>
                          </div>
                          <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                            <div>
                              <h3 className="text-sm font-semibold text-[#1C1610] dark:text-[#F4EFE4] line-clamp-1">
                                {tpl.avatarEmoji} {tpl.name}
                              </h3>
                              <p className="text-xs text-[#6A5D4B] dark:text-[#ABA18D] mt-0.5 line-clamp-2">
                                {tpl.shortTagline}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewMode('miniapp');
                                  setPreviewTemplate(tpl);
                                  earnPoints('open_miniapp', 15, 'Mini Ilova ochildi');
                                }}
                                className="px-2.5 py-2 rounded-xl hp-accent-soft hp-accent-text text-xs font-medium"
                              >
                                Mini
                              </button>
                              <button
                                type="button"
                                onClick={() => requestCreate(tpl)}
                                className="flex-1 py-2 rounded-xl ft-btn-primary hp-shimmer-btn text-xs font-semibold"
                              >
                                Yaratish
                              </button>
                            </div>
                          </div>
                        </MagicCard>
                      );
                    })}
                  </div>
                </section>

                {/* Compact Connected Payments Row */}
                <section className="ft-surface rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#3D3326] dark:text-[#E8E1D3]">
                    Ulangan to‘lov tizimlari:
                  </span>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#7D705C] dark:text-[#ABA18D]">
                    {Object.values(PAYMENT_PROVIDERS_META)
                      .filter((p) => p.id !== 'cash')
                      .map((p) => (
                        <span key={p.id}>{p.name}</span>
                      ))}
                  </div>
                </section>
              </div>
            );
          })()}

          {route === 'templates' && !activeBot && (
            <TemplateGallery
              onPreview={(t) => {
                setPreviewMode('chat');
                setPreviewTemplate(t);
              }}
              onOpenMiniApp={(t) => {
                setPreviewMode('miniapp');
                setPreviewTemplate(t);
              }}
              onUse={(t) => requestCreate(t)}
              onCreateBlank={() => requestCreate(null)}
            />
          )}

          {route === 'services' && !activeBot && (
            <TelegramServicesView
              uid={uid}
              bots={bots}
              storageMode={storageMode}
              onLocalMutated={reloadLocalBots}
              onOpenBotWorkspace={(id, initialTab) => {
                setActiveBotInitialTab(initialTab || 'builder');
                setRoute('bots');
                setActiveBotId(id);
              }}
              onCreateBot={(templateId) => {
                const tpl = templateId
                  ? BOT_TEMPLATES.find((t) => t.id === templateId) || null
                  : null;
                requestCreate(tpl);
              }}
              defaultFirstName={firstName}
              onNotify={notify}
            />
          )}

          {route === 'ideas' && !activeBot && (
            <IdeasHubView
              uid={uid}
              onUseTemplate={(t) => requestCreate(t)}
              onPreviewMiniApp={(t) => {
                setPreviewMode('miniapp');
                setPreviewTemplate(t);
              }}
              onNotify={notify}
            />
          )}

          {route === 'bots' && !activeBot && (
            <>
              {!authReady ? (
                <div className="h-48 rounded-2xl ft-surface animate-pulse" />
              ) : (
                <MyBotsView
                  bots={bots}
                  loading={botsLoading}
                  storageMode={storageMode}
                  templateCount={BOT_TEMPLATES.length}
                  onSelectBot={(id) => setActiveBotId(id)}
                  onOpenTemplates={() => navigate('templates')}
                  onCreateBlank={() => requestCreate(null)}
                  onMutated={reloadLocalBots}
                  onSignInPrompt={() => setSignInPromptOpen(true)}
                  onNotify={notify}
                />
              )}
            </>
          )}

          {activeBot && (
            <BotWorkspace
              uid={uid}
              userDisplayName={telegramUser?.firstName || 'Foydalanuvchi'}
              bot={activeBot}
              initialTab={activeBotInitialTab}
              storageMode={storageMode}
              onLocalMutated={reloadLocalBots}
              onBack={() => {
                setActiveBotId(null);
                setActiveBotInitialTab('builder');
              }}
              onDeleted={() => {
                setActiveBotId(null);
                setActiveBotInitialTab('builder');
                notify('Bot o‘chirildi.');
              }}
              onNotify={notify}
            />
          )}

          {route === 'account' && !activeBot && (
            <div className="max-w-4xl space-y-6">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                Hisob va sozlamalar
              </h1>

              <div className="ft-surface rounded-2xl p-6 space-y-5">
                {telegramUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        className="w-12 h-12 rounded-2xl text-lg font-bold flex items-center justify-center shrink-0 text-[#FFFDF8]"
                        style={{
                          background: HOGWARTS_HOUSES.find((h) => h.id === house)?.swatchGradient || 'linear-gradient(135deg, #8E1E2B 0%, #D4AF37 100%)',
                        }}
                      >
                        {(telegramUser.firstName || 'T')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-base font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                          {[telegramUser.firstName, telegramUser.lastName].filter(Boolean).join(' ')}
                        </div>
                        <div className="text-xs text-[#7D705C] dark:text-[#ABA18D] truncate">
                          {telegramUser.username
                            ? `@${telegramUser.username}`
                            : telegramUser.phoneMasked || `ID: ${telegramUser.id}`}
                        </div>
                        <div className="text-xs hp-accent-text mt-0.5">
                          Telegram hisob ulangan ·{' '}
                          {telegramUser.authMethod === 'webapp'
                            ? 'Mini Ilova'
                            : telegramUser.authMethod === 'bot_link'
                              ? 'Rasmiy Bot'
                              : 'Telefon + SMS'}
                          {profile?.plan === 'pro' ? ' · Pro' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await signOut();
                          setBots([]);
                          setActiveBotId(null);
                          setPreviewTemplate(null);
                          setPreviewGuestMode(false);
                          setRoute('home');
                          setSignInPromptOpen(true);
                          notify('Boshqa Telegram akkaunt bilan kirishingiz mumkin.');
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl hp-accent-soft hp-accent-text text-xs font-medium"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Boshqa akkaunt
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await signOut();
                          setBots([]);
                          setActiveBotId(null);
                          setPreviewTemplate(null);
                          setPreviewGuestMode(false);
                          setRoute('home');
                          notify('Sessiya tozalandi va hisobdan chiqdingiz.');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black/[0.06] hover:bg-black/[0.1] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Chiqish
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-sm text-[#5A4E3E] dark:text-[#C5BCA8]">
                      Telegram akkauntingiz bilan kiring — botlaringiz, majburiy obuna sozlamalari va buyurtmalaringiz shu hisobga ulanadi.
                    </div>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => setSignInPromptOpen(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      {signingIn ? 'Tekshirilmoqda...' : 'Telegram orqali kirish'}
                    </button>
                    {authError && <p className="text-xs text-rose-500">{authError}</p>}
                  </div>
                )}

                <div className="rounded-xl bg-emerald-500/[0.08] border border-emerald-500/20 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                  Har bir Telegram hisobi alohida shifrlangan sessiya bilan ajratilgan. Boshqa qurilma yoki foydalanuvchi sizning botlaringiz, profilingiz va AI kalitingizni ko‘ra olmaydi.
                </div>

                {/* Hogwarts House Color Selector */}
                <div className="pt-4 border-t border-[var(--hp-border)] space-y-3">
                  <div>
                    <div className="text-sm font-medium text-[#1C1610] dark:text-[#F4EFE4]">
                      Fakultet ranglari
                    </div>
                    <div className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                      Ilovaning oltin, zumrad, safir yoki qahrabo aksentlarini tanlang.
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {HOGWARTS_HOUSES.map((h) => {
                      const active = house === h.id;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => handleSelectHouse(h.id)}
                          className={`rounded-xl p-2.5 border text-left transition-all flex items-center gap-2.5 ${
                            active
                              ? 'hp-accent-soft hp-accent-border'
                              : 'border-[var(--hp-border)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border border-white/40"
                            style={{ background: h.swatchGradient }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                              {h.name}
                            </div>
                            <div className="text-[10px] text-[#7D705C] dark:text-[#968C79] truncate">
                              {h.uzTrait}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--hp-border)] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#1C1610] dark:text-[#F4EFE4]">
                      Sehrli uchqunlar effekti
                    </div>
                    <div className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                      Sichqoncha izi, bosganda uchqun portlashi va yulduzli osmon effekti.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleMagicFx}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      magicFx
                        ? 'hp-accent-soft hp-accent-border hp-accent-text'
                        : 'border-[var(--hp-border)] text-[#7D705C] dark:text-[#ABA18D]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {magicFx ? 'Yoqilgan' : 'O‘chirilgan'}
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--hp-border)] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#1C1610] dark:text-[#F4EFE4]">
                      Sehrli ovoz effektlari
                    </div>
                    <div className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                      Fakultet almashtirish va bonus ochishda yengil qo‘ng‘iroq ovozi.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleMagicSound}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      magicSound
                        ? 'hp-accent-soft hp-accent-border hp-accent-text'
                        : 'border-[var(--hp-border)] text-[#7D705C] dark:text-[#ABA18D]'
                    }`}
                  >
                    {magicSound ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {magicSound ? 'Yoqilgan' : 'O‘chirilgan'}
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--hp-border)] flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-[#1C1610] dark:text-[#F4EFE4]">
                      Ilova mavzusi
                    </div>
                    <div className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                      Pergament (yorug‘) yoki Tungi qasr rejimini tanlang.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleTheme}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/[0.06] dark:bg-white/[0.07] text-xs font-medium text-[#1C1610] dark:text-[#F4EFE4]"
                  >
                    {isDark ? <Sun className="w-4 h-4 hp-accent-text" /> : <Moon className="w-4 h-4" />}
                    {isDark ? 'Pergament' : 'Tungi'}
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--hp-border)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#1C1610] dark:text-[#F4EFE4]">
                      Telegram Bot Mini App
                    </div>
                    <div className="text-xs text-[#7D705C] dark:text-[#ABA18D]">
                      {isInTelegram()
                        ? 'Telegram ichida faol ishlamoqda — barcha tugmalar va mavzu moslashgan.'
                        : 'Bot yaratib, @BotFather → Menu Button orqali ushbu Mini Ilovani botingizga ulang.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('bots')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hp-accent-soft hp-accent-text text-xs font-semibold whitespace-nowrap"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Botlarim
                  </button>
                </div>
              </div>

              <PlatformPlansCard onNotify={notify} />
            </div>
          )}
          {route === 'admin' && !activeBot && isAdmin && (
            <AdminPanelView onNotify={notify} />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (60px, 5 native tabs) */}
      <nav
        aria-label="Asosiy navigatsiya"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 ft-chrome border-t pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`min-w-0 flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active
                    ? 'hp-accent-text'
                    : 'text-[#7D705C] dark:text-[#968C79]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-[10.5px] font-medium leading-tight truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Template Live Preview Modal */}
      {previewTemplate && (
        <TemplatePreviewModal
          template={previewTemplate}
          initialView={previewMode}
          userFirstName={firstName}
          onClose={() => setPreviewTemplate(null)}
          onUseTemplate={(tpl) => requestCreate(tpl)}
        />
      )}

      {/* Create Bot Modal */}
      {createTarget.open && (
        <CreateBotModal
          template={createTarget.template}
          onClose={() => setCreateTarget({ open: false, template: null })}
          onOpenAuth={() => setSignInPromptOpen(true)}
          onCreate={handleCreateBot}
        />
      )}

      {/* Telegram Account Sign-In Modal */}
      {signInPromptOpen && (
        <TelegramAuthModal
          botLoginConfigured={botLoginConfigured}
          botUsername={botUsername}
          onClose={() => {
            setSignInPromptOpen(false);
            setPendingAction(null);
            clearAuthError();
          }}
          onAuthenticated={handleTelegramAuthenticated}
        />
      )}

      {/* Sorting Hat Bot & House Matchmaker Modal */}
      {sortingQuizOpen && (
        <SortingQuizModal
          onClose={() => setSortingQuizOpen(false)}
          onApplyHouse={handleSelectHouse}
          onPreviewTemplate={(tpl, mode) => {
            setPreviewMode(mode);
            setPreviewTemplate(tpl);
          }}
          onUseTemplate={(tpl) => requestCreate(tpl)}
          onCompleted={() => earnPoints('sorting_quiz', 25, 'Saralovchi test yakunlandi!')}
        />
      )}

      {/* Ctrl+K Quick Search Modal */}
      {quickSearchOpen && (
        <QuickSearchModal
          onClose={() => setQuickSearchOpen(false)}
          onSelectTemplate={(tpl, mode) => {
            setPreviewMode(mode);
            setPreviewTemplate(tpl);
            if (mode === 'miniapp') earnPoints('open_miniapp', 15, 'Mini Ilova ochildi');
          }}
          onCreateTemplate={(tpl) => requestCreate(tpl)}
          onSelectHouse={handleSelectHouse}
          onOpenSortingQuiz={() => setSortingQuizOpen(true)}
          onNavigate={(target) => navigate(target)}
        />
      )}

      {/* Continuous Magical Ambient Soundtrack Player */}
      <MagicMusicPlayer />

      {/* Lumos / Nox Theme Transition Flash */}
      {lumosKey > 0 && <div key={lumosKey} className="hp-lumos-flash" aria-hidden="true" />}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#14111B] border border-[#D4AF37]/40 text-[#FBF7EE] text-xs font-medium shadow-lg animate-sheet-up whitespace-nowrap max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
