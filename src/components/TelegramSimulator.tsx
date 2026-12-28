import {
  Check,
  CheckCheck,
  ExternalLink,
  Info,
  Lightbulb,
  Menu,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Send,
  ShoppingCart,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatUZS,
  generateSafeId,
  PAYMENT_PROVIDERS_META,
} from '../lib/format';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import { BotMiniAppView } from './BotMiniAppView';
import type {
  BotButton,
  BotButtonRow,
  BotCommand,
  BotMarketingConfig,
  BotNode,
  BotPaymentsConfig,
  BotTrigger,
  CatalogItem,
  PaymentMethod,
} from '../types/bot';

export interface SimBotData {
  name: string;
  username: string;
  avatarEmoji: string;
  accentColor: string;
  templateId?: string;
  category?: string;
  description?: string;
  coverImage?: string;
  startNodeId: string;
  nodes: BotNode[];
  commands: BotCommand[];
  triggers: BotTrigger[];
  payments: BotPaymentsConfig;
  marketing: BotMarketingConfig;
  items: Pick<
    CatalogItem,
    | 'id'
    | 'name'
    | 'description'
    | 'category'
    | 'emoji'
    | 'imageUrl'
    | 'price'
    | 'oldPrice'
    | 'inStock'
    | 'mediaType'
    | 'movieCode'
    | 'videoUrl'
    | 'year'
    | 'duration'
    | 'quality'
    | 'rating'
    | 'isVip'
  >[];
}

export interface SimOrderPayload {
  itemsSummary: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  promoCode: string;
  paymentMethod: PaymentMethod;
  customerPhone: string;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
  inlineRows?: BotButtonRow[];
  kind?: 'text' | 'catalog' | 'cart' | 'checkout' | 'forcesub';
}

interface TelegramSimulatorProps {
  bot: SimBotData;
  userFirstName?: string;
  onOrderPlaced?: (payload: SimOrderPayload) => Promise<void> | void;
  onClose?: () => void;
  isPreviewOnly?: boolean;
  isLocalMode?: boolean;
  jumpToNode?: { id: string; nonce: number } | null;
  initialMode?: 'chat' | 'miniapp';
  className?: string;
}

function nowTime(): string {
  const d = new Date();
  return d.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
}

function todayLabel(): string {
  const d = new Date();
  return d.toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric' });
}

type ChatWallpaper = 'midnight' | 'parchment' | 'classic';

const CHAT_WALLPAPER_KEY = 'botusta_chat_theme_v1';

const CHAT_WALLPAPERS: Array<{ id: ChatWallpaper; label: string; className: string; swatch: string }> = [
  { id: 'midnight', label: 'Sehrli tungi', className: 'tg-chat-midnight', swatch: '#14111F' },
  { id: 'parchment', label: 'Pergament', className: 'tg-chat-parchment', swatch: '#E7D8B6' },
  { id: 'classic', label: 'Klassik', className: 'tg-chat-classic', swatch: '#5BA4CF' },
];

function getSavedWallpaper(): ChatWallpaper {
  if (typeof window === 'undefined') return 'midnight';
  try {
    const saved = window.localStorage.getItem(CHAT_WALLPAPER_KEY);
    if (saved === 'classic' || saved === 'parchment' || saved === 'midnight') return saved;
  } catch {
    // ignore storage errors
  }
  return 'midnight';
}

interface ChatIdeaItem {
  title: string;
  tip: string;
  testLabel?: string;
  testText?: string;
}

function getContextualChatIdeas(bot: SimBotData): ChatIdeaItem[] {
  const tid = (bot.templateId || '').toLowerCase();
  const nameLow = `${bot.name} ${bot.username} ${bot.category || ''}`.toLowerCase();
  const firstMovieCode = bot.items.find((i) => i.movieCode)?.movieCode || '101';
  const firstPromo = bot.marketing.promoCodes.find((p) => p.enabled)?.code || 'SALOM10';

  if (tid.includes('kino') || tid.includes('anime') || tid.includes('drama') || nameLow.includes('kino')) {
    return [
      {
        title: 'Tezkor kino kodi qidiruvi',
        tip: 'Mijoz chatga faqat raqam (masalan 101) yozsa, bot darhol film posteri va Mini Ilova tugmasini yuboradi.',
        testLabel: `Sinash: ${firstMovieCode}`,
        testText: firstMovieCode,
      },
      {
        title: 'Barcha kodlar ro‘yxati',
        tip: 'Kanal postlari tagiga “kodlar” buyrug‘ini qo‘ying — obunachilar barcha filmlarni 1 soniyada ko‘radi.',
        testLabel: 'Sinash: kodlar',
        testText: 'kodlar',
      },
      {
        title: 'Majburiy kanal obunasi',
        tip: 'Filmni ochishdan oldin homiy kanallarga obuna tekshiruvini yoqib, kanalni tez o‘stiring.',
      },
      {
        title: 'VIP tarif va yopiq kanal',
        tip: 'Reklamasiz 4K va premyera filmlar uchun oylik obuna va avtomatik bir martalik havola ulang.',
      },
    ];
  }

  if (tid.includes('musiqa') || nameLow.includes('musiqa')) {
    return [
      {
        title: 'Qo‘shiq va ijrochi qidiruvi',
        tip: 'Matn yoki ijrochi nomini yozish orqali tez topish va pleylistga saqlash imkonini yoqing.',
        testLabel: 'Sinash: /start',
        testText: '/start',
      },
      {
        title: 'Mini Ilova audio pleyeri',
        tip: 'Foydalanuvchi chatdan chiqmasdan treklarni eshitib, sevimlilarni saqlashi mumkin.',
      },
      {
        title: 'Oylik Premium & reklamasiz',
        tip: 'Yuqori sifatli audio va cheksiz yuklab olish uchun Click/Payme/Stars obunasi qo‘shing.',
      },
      {
        title: 'Kunlik trend to‘plami',
        tip: 'Har kuni ertalab eng ko‘p tinglangan 5 ta trekni obunachilarga avtomatik yuboring.',
      },
    ];
  }

  if (tid.includes('smm') || tid.includes('nakrutka') || nameLow.includes('smm')) {
    return [
      {
        title: 'Balans va tezkor to‘ldirish',
        tip: 'Foydalanuvchi birinchi kirishda Mini Ilovada balansini ko‘rib, 1 bosishda to‘ldira olsin.',
        testLabel: 'Sinash: /start',
        testText: '/start',
      },
      {
        title: 'Promokodli birinchi buyurtma',
        tip: `Yangi mijozlarga "${firstPromo}" chegirma kodi berib, birinchi sinov buyurtmasini tezlashtiring.`,
      },
      {
        title: 'Referal bonus tizimi',
        tip: 'Do‘stini taklif qilgan mijozga har bir to‘ldirishdan 5–10% keshbek yozib boring.',
      },
      {
        title: 'Buyurtma holati bildirishnomasi',
        tip: 'Jarayonda / bajarildi statuslarini real vaqtda yuborish qayta murojaatlarni 60% ga kamaytiradi.',
      },
    ];
  }

  if (nameLow.includes('ta’lim') || nameLow.includes('kurs') || tid.includes('kurs') || tid.includes('viktorina')) {
    return [
      {
        title: 'Bepul sinov darsi tugmasi',
        tip: 'Asosiy menyuga “Bepul dars” inline tugmasini qo‘ysangiz, yozilish foizi 2 barobar oshadi.',
        testLabel: 'Sinash: /start',
        testText: '/start',
      },
      {
        title: 'Darajani aniqlash testi',
        tip: '5 ta qisqa savol orqali o‘quvchiga mos guruh va narxni avtomatik tavsiya qiling.',
      },
      {
        title: 'Dars jadvali eslatmalari',
        tip: 'Darsdan 1 soat oldin avtomatik xabar yuborib, davomat va to‘lovni nazorat qiling.',
      },
      {
        title: 'Bo‘lib to‘lash / Click & Payme',
        tip: 'Kursni oylarga bo‘lib to‘lash varianti katta chekli kurslarda savdoni keskin oshiradi.',
      },
    ];
  }

  return [
    {
      title: '1-bosishda katalog va savatcha',
      tip: 'Mijoz yozishmalarda adashmasin: asosiy menyuda eng kerakli 2–3 tugmani qoldiring va Mini Ilovani ulang.',
      testLabel: 'Sinash: /start',
      testText: '/start',
    },
    {
      title: 'Promokod bilan qayta xarid',
      tip: `Har bir buyurtmadan keyin mijozga keyingi xarid uchun "${firstPromo}" kodini yuborib, sodiqlikni oshiring.`,
    },
    {
      title: 'Tezkor kontakt va lokatsiya',
      tip: 'Telefon raqam va joylashuvni 1 bosishda qabul qilish buyurtma tasdiqlash vaqtini 3x qisqartiradi.',
    },
    {
      title: 'Bepul yetkazish maqsadi',
      tip: 'Savatchada “Bepul yetkazish uchun yana ... so‘m qo‘shing” satri o‘rtacha chekni 25–35% oshiradi.',
    },
  ];
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed);
}

// Safe React renderer for Telegram-style *bold*, _italic_, and clickable `code` tokens
function renderFormattedText(text: string, onCodeTap?: (val: string) => void): ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts: ReactNode[] = [];
    const regex = /(\*[^*\n]+\*|`[^`\n]+`|_[^_\n]+_)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(line.slice(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('*') && token.endsWith('*')) {
        parts.push(
          <strong key={`${lineIdx}-${match.index}`} className="font-semibold">
            {token.slice(1, -1)}
          </strong>,
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const val = token.slice(1, -1);
        parts.push(
          <button
            key={`${lineIdx}-${match.index}`}
            type="button"
            onClick={() => onCodeTap?.(val)}
            title="Bosib nusxalang"
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-sky-500/12 hover:bg-sky-500/20 dark:bg-sky-400/16 dark:hover:bg-sky-400/25 text-[#0369A1] dark:text-sky-300 font-mono text-[12px] border border-sky-500/20 dark:border-sky-400/25 transition-colors cursor-pointer"
          >
            {val}
          </button>,
        );
      } else if (token.startsWith('_') && token.endsWith('_')) {
        parts.push(
          <em key={`${lineIdx}-${match.index}`} className="italic opacity-90">
            {token.slice(1, -1)}
          </em>,
        );
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      parts.push(line.slice(lastIndex));
    }
    return (
      <span key={lineIdx}>
        {parts}
        {lineIdx < lines.length - 1 ? '\n' : null}
      </span>
    );
  });
}

export function TelegramSimulator({
  bot,
  userFirstName = 'Azizbek',
  onOrderPlaced,
  onClose,
  isPreviewOnly = false,
  isLocalMode = false,
  jumpToNode = null,
  initialMode = 'chat',
  className = '',
}: TelegramSimulatorProps) {
  const [viewMode, setViewMode] = useState<'chat' | 'miniapp'>(initialMode);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyRows, setReplyRows] = useState<BotButtonRow[]>([]);
  const [input, setInput] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoFeedback, setPromoFeedback] = useState('');
  const [subscribed, setSubscribed] = useState(!bot.marketing.forceSubEnabled);
  const [phone, setPhone] = useState('+998 90 123 45 67');
  const [paying, setPaying] = useState(false);
  const [showCommands, setShowCommands] = useState(false);
  const [showBotInfo, setShowBotInfo] = useState(false);
  const [showIdeas, setShowIdeas] = useState(false);
  const [showWallpapers, setShowWallpapers] = useState(false);
  const [wallpaper, setWallpaper] = useState<ChatWallpaper>(() => getSavedWallpaper());
  const [botTyping, setBotTyping] = useState(false);
  const typingTimerRef = useRef<number | null>(null);
  const [copiedToast, setCopiedToast] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatIdeas = useMemo(() => getContextualChatIdeas(bot), [bot]);

  const handleSelectWallpaper = (next: ChatWallpaper) => {
    hapticImpact('light');
    setWallpaper(next);
    try {
      window.localStorage.setItem(CHAT_WALLPAPER_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const withTyping = (fn: () => void, delayMs = 240) => {
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    setBotTyping(true);
    typingTimerRef.current = window.setTimeout(() => {
      setBotTyping(false);
      fn();
    }, delayMs);
  };

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  const activeWallpaperClass =
    CHAT_WALLPAPERS.find((w) => w.id === wallpaper)?.className || 'tg-chat-midnight';

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode, bot.username]);

  useEffect(() => {
    if (jumpToNode) {
      setViewMode('chat');
    }
  }, [jumpToNode]);

  const availableItems = useMemo(() => bot.items.filter((i) => i.inStock), [bot.items]);

  const showToast = (msg: string) => {
    setCopiedToast(msg);
    setTimeout(() => setCopiedToast((prev) => (prev === msg ? '' : prev)), 1600);
  };

  const handleCodeTap = (val: string) => {
    hapticImpact('light');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setInput(val);
    showToast(`Nusxalandi: ${val}`);
  };

  const quickChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; kind: 'cmd' | 'text'; value: string }> = [];
    const firstMovie = bot.items.find((i) => i.movieCode);
    if (firstMovie?.movieCode) {
      chips.push({ key: 'mv-code', label: `🎬 ${firstMovie.movieCode}`, kind: 'text', value: String(firstMovie.movieCode) });
      chips.push({ key: 'mv-list', label: 'Kodlar', kind: 'text', value: 'kodlar' });
    }
    for (const c of bot.commands) {
      if (c.command === 'start') continue;
      chips.push({ key: `c-${c.command}`, label: `/${c.command}`, kind: 'cmd', value: c.targetNodeId });
      if (chips.length >= 4) break;
    }
    for (const t of bot.triggers) {
      if (!t.enabled) continue;
      const firstKey = t.keywords.split(',')[0]?.trim();
      if (firstKey && firstKey.length <= 16) {
        chips.push({ key: `t-${t.id}`, label: firstKey, kind: 'text', value: firstKey });
        if (chips.length >= 6) break;
      }
    }
    return chips;
  }, [bot.commands, bot.triggers, bot.items]);

  const interpolate = (text: string) =>
    text
      .replace(/\{ism\}/gi, userFirstName)
      .replace(/\{balans\}/gi, formatUZS(25000, bot.payments.currency))
      .replace(/\{sana\}/gi, todayLabel())
      .replace(/\{username\}/gi, `@${bot.username}`);

  const findNode = (id: string): BotNode | undefined =>
    bot.nodes.find((n) => n.id === id) || bot.nodes[0];

  const pushNode = (nodeId: string, reset = false) => {
    const target = findNode(nodeId);
    if (!target) return;
    const msg: ChatMessage = {
      id: generateSafeId('m'),
      sender: 'bot',
      text: interpolate(target.text),
      time: nowTime(),
      inlineRows: target.keyboardType === 'inline' ? target.rows : undefined,
      kind: 'text',
    };
    setReplyRows(target.keyboardType === 'reply' ? target.rows : []);
    setMessages((prev) => (reset ? [msg] : [...prev, msg]));
  };

  const restart = () => {
    hapticImpact('light');
    setCart({});
    setAppliedPromo(null);
    setPromoInput('');
    setPromoFeedback('');
    setInput('');
    const needSub = bot.marketing.forceSubEnabled && bot.marketing.forceSubChannels.length > 0;
    setSubscribed(!needSub);
    if (needSub) {
      setReplyRows([]);
      setMessages([
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: `Assalomu alaykum, ${userFirstName}! 👋\n\nBotdan foydalanish uchun quyidagi kanallarga obuna bo‘ling va "Obunani tekshirish" tugmasini bosing:`,
          time: nowTime(),
          kind: 'forcesub',
        },
      ]);
    } else {
      pushNode(bot.startNodeId, true);
    }
  };

  // Reset only when switching to a different bot
  useEffect(() => {
    restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot.username, bot.startNodeId]);

  // Allow external scenario maps to jump directly to a screen
  useEffect(() => {
    if (!jumpToNode) return;
    const target = findNode(jumpToNode.id);
    if (!target) return;
    hapticImpact('light');
    setSubscribed(true);
    setShowCommands(false);
    setMessages((prev) => [
      ...prev,
      {
        id: generateSafeId('m'),
        sender: 'user',
        text: `📍 ${target.title}`,
        time: nowTime(),
      },
    ]);
    pushNode(target.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpToNode?.nonce]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, botTyping]);

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = availableItems.find((i) => i.id === id);
        return item ? { item, qty } : null;
      })
      .filter((e): e is { item: SimBotData['items'][number]; qty: number } => Boolean(e));
  }, [cart, availableItems]);

  const cartCount = cartEntries.reduce((s, e) => s + e.qty, 0);
  const subtotal = cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0);
  const deliveryFee =
    subtotal === 0
      ? 0
      : bot.payments.freeDeliveryFrom > 0 && subtotal >= bot.payments.freeDeliveryFrom
        ? 0
        : bot.payments.deliveryFee;
  const discount = appliedPromo ? Math.min(subtotal, appliedPromo.discount) : 0;
  const total = Math.max(0, subtotal - discount + deliveryFee);
  const cashbackEarned =
    bot.marketing.cashbackPercent > 0
      ? Math.round((total * bot.marketing.cashbackPercent) / 100)
      : 0;
  const freeDeliveryRemaining =
    bot.payments.freeDeliveryFrom > 0 && subtotal > 0 && subtotal < bot.payments.freeDeliveryFrom
      ? bot.payments.freeDeliveryFrom - subtotal
      : 0;

  const enabledPaymentMethods: PaymentMethod[] = useMemo(() => {
    const list: PaymentMethod[] = bot.payments.providers
      .filter((p) => p.enabled)
      .map((p) => p.id);
    if (bot.payments.cashEnabled) list.push('cash');
    return list.length > 0 ? list : ['click', 'payme', 'cash'];
  }, [bot.payments]);

  const adjustCart = (itemId: string, delta: number) => {
    hapticImpact('light');
    setCart((prev) => {
      const next = Math.max(0, (prev[itemId] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  };

  const applyPromoCode = () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) return;
    const found = bot.marketing.promoCodes.find(
      (p) => p.enabled && p.code.toUpperCase() === clean && (p.maxUses === 0 || p.usedCount < p.maxUses),
    );
    if (!found) {
      setAppliedPromo(null);
      setPromoFeedback('Promokod topilmadi yoki muddati tugagan.');
      return;
    }
    const calc =
      found.type === 'percent' ? Math.round((subtotal * found.value) / 100) : found.value;
    setAppliedPromo({ code: found.code, discount: calc });
    setPromoFeedback(
      `${found.code} qo‘llandi: -${formatUZS(calc, bot.payments.currency)}`,
    );
    hapticSuccess();
  };

  const handleCheckoutPay = async (method: PaymentMethod) => {
    if (cartEntries.length === 0 || paying) return;
    hapticSuccess();
    setPaying(true);
    const summary = cartEntries.map((e) => `${e.item.emoji} ${e.item.name} × ${e.qty}`).join(', ');
    const methodMeta = PAYMENT_PROVIDERS_META[method];
    const orderNum = `BU-${Math.floor(1000 + Math.random() * 9000)}`;

    let saveFailed = false;
    try {
      if (onOrderPlaced) {
        await onOrderPlaced({
          itemsSummary: summary,
          itemCount: cartCount,
          subtotal,
          discount,
          deliveryFee,
          promoCode: appliedPromo?.code || '',
          paymentMethod: method,
          customerPhone: phone,
        });
      }
    } catch {
      saveFailed = true;
    } finally {
      setPaying(false);
    }

    if (saveFailed) {
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: '⚠️ Buyurtmani server bazasiga saqlashda xatolik yuz berdi. Iltimos, qaytadan urinib ko‘ring.',
          time: nowTime(),
        },
      ]);
      return;
    }

    const inviteNote =
      !isPreviewOnly && bot.payments.autoInviteChannel && method !== 'cash'
        ? '\n\n🔗 Yopiq kanalga bir martalik havola haqiqiy botda yuboriladi.'
        : '';
    const receiptNote =
      !isPreviewOnly && bot.payments.autoReceipt
        ? '\n🧾 Chek "Buyurtmalar" bo‘limida shakllantirildi.'
        : '';
    const savedNote = isPreviewOnly
      ? '\n\n_(Bu shablon sinov rejimi — buyurtma haqiqiy emas. Botni yaratsangiz buyurtmalar server bazasiga saqlanadi.)_'
      : '\n\n_(Buyurtma Render SQL / server bazasidagi "Buyurtmalar" va "Analitika" bo‘limiga saqlandi.)_';

    setMessages((prev) => [
      ...prev,
      {
        id: generateSafeId('m'),
        sender: 'user',
        text: `💳 ${methodMeta.name} orqali to‘lash`,
        time: nowTime(),
      },
      {
        id: generateSafeId('m'),
        sender: 'bot',
        text: `✅ Buyurtma qabul qilindi! (${orderNum})\n\n${summary}\nTo‘lov usuli: ${methodMeta.name}\nHolat: ${method === 'cash' ? 'Kuryerga to‘lanadi' : 'Muvaffaqiyatli to‘landi'}\nJami: ${formatUZS(total, bot.payments.currency)}${receiptNote}${inviteNote}${savedNote}`,
        time: nowTime(),
        inlineRows: [
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '🏠', label: 'Asosiy menyu', action: 'node', target: bot.startNodeId },
              { id: generateSafeId('b'), emoji: '🛍️', label: 'Yana xarid', action: 'catalog', target: 'all' },
            ],
          },
        ],
      },
    ]);
    setCart({});
    setAppliedPromo(null);
    setPromoInput('');
    setPromoFeedback('');
  };

  const movieItems = useMemo(
    () => bot.items.filter((i) => i.mediaType === 'movie' || Boolean(i.movieCode)),
    [bot.items],
  );
  const isMusicBot = bot.templateId === 'musiqa-bot';
  const musicTracks = useMemo(
    () => (isMusicBot ? bot.items.filter((i) => i.price === 0) : []),
    [bot.items, isMusicBot],
  );

  const pushMovieCard = (movie: SimBotData['items'][number]) => {
    const codeLabel = movie.movieCode ? `#${movie.movieCode}` : '';
    const meta = [
      movie.category,
      movie.year,
      movie.quality,
      movie.duration,
      movie.rating ? `⭐ ${Number(movie.rating).toFixed(1)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    setMessages((prev) => [
      ...prev,
      {
        id: generateSafeId('m'),
        sender: 'bot',
        text: `🎬 ${movie.name} ${codeLabel}\n${meta}\n\n${movie.description || 'Film tafsilotlari tayyor.'}${movie.isVip ? '\n\n👑 VIP tarif talab qilinadi.' : '\n\n✅ Bepul tomosha qilish mumkin.'}${movie.videoUrl ? '\n▶️ Video havolasi ulangan — Mini Ilovada tomosha qiling!' : ''}`,
        time: nowTime(),
        inlineRows: [
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '📱', label: 'Mini Ilovada ko‘rish', action: 'catalog', target: '' },
              { id: generateSafeId('b'), emoji: '🎬', label: 'Barcha kodlar', action: 'message', target: 'kodlar' },
            ],
          },
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '🎲', label: 'Tasodifiy film', action: 'message', target: 'random' },
            ],
          },
        ],
      },
    ]);
  };

  const pushMovieCodesList = () => {
    if (movieItems.length === 0) return;
    const listLines = movieItems
      .slice(0, 15)
      .map(
        (m, idx) =>
          `${m.movieCode ? `#${m.movieCode}` : `#${idx + 101}`} — ${m.name}${m.isVip ? ' 👑' : ''}${m.quality ? ` (${m.quality})` : ''}`,
      )
      .join('\n');
    const quickButtons = movieItems.slice(0, 3).map((m, idx) => ({
      id: generateSafeId('b'),
      emoji: '🎬',
      label: `#${m.movieCode || idx + 101}`,
      action: 'message' as const,
      target: `movie:${m.movieCode || m.id}`,
    }));
    setMessages((prev) => [
      ...prev,
      {
        id: generateSafeId('m'),
        sender: 'bot',
        text: `🎬 Faol kino kodlar ro‘yxati (${movieItems.length} ta):\n\n${listLines}\n\nKerakli film kodini chatga yozing (masalan: ${movieItems[0]?.movieCode || '101'}).`,
        time: nowTime(),
        inlineRows: [
          ...(quickButtons.length > 0 ? [{ id: generateSafeId('r'), buttons: quickButtons }] : []),
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '📱', label: 'Kinoteatr Mini App', action: 'catalog', target: '' },
              { id: generateSafeId('b'), emoji: '🎲', label: 'Tasodifiy', action: 'message', target: 'random' },
            ],
          },
        ],
      },
    ]);
  };

  const pushMusicTracks = (list: SimBotData['items'], heading: string) => {
    if (list.length === 0) return;
    const lines = list
      .slice(0, 10)
      .map((t, idx) => `${idx + 1}. ${t.emoji || '🎵'} ${t.name} (${t.category})${t.videoUrl ? ' · MP3' : ''}`)
      .join('\n');
    setMessages((prev) => [
      ...prev,
      {
        id: generateSafeId('m'),
        sender: 'bot',
        text: `${heading}\n\n${lines}\n\nReklamasiz tinglash uchun Mini Ilovani oching!`,
        time: nowTime(),
        inlineRows: [
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '🎧', label: 'Musiqa pleyerini ochish', action: 'catalog', target: '' },
              { id: generateSafeId('b'), emoji: '🎲', label: 'Tasodifiy trek', action: 'message', target: 'random' },
            ],
          },
        ],
      },
    ]);
  };

  const handleButtonPress = (button: BotButton) => {
    hapticImpact('light');
    const displayText = `${button.emoji ? button.emoji + ' ' : ''}${button.label}`.trim();

    if (button.action === 'url') {
      setMessages((prev) => [
        ...prev,
        { id: generateSafeId('m'), sender: 'user', text: displayText, time: nowTime() },
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: `🔗 Tashqi havola: ${button.target || 'https://t.me'}`,
          time: nowTime(),
        },
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      { id: generateSafeId('m'), sender: 'user', text: displayText, time: nowTime() },
    ]);

    if (button.action === 'node') {
      withTyping(() => pushNode(button.target), 190);
    } else if (button.action === 'catalog') {
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text:
            availableItems.length > 0
              ? isMusicBot
                ? '🎧 Reklamasiz musiqa pleeri tayyor — quyidan trek tanlang:'
                : movieItems.length > 0
                  ? '🎬 Kinoteatr katalogidan filmni tanlang:'
                  : '🛍️ Kerakli mahsulot yoki xizmatni tanlab savatchaga qo‘shing:'
              : 'Hozircha katalogda faol mahsulot yo‘q. "Katalog" bo‘limidan qo‘shing.',
          time: nowTime(),
          kind: availableItems.length > 0 ? 'catalog' : 'text',
        },
      ]);
    } else if (button.action === 'cart') {
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: '🛒 Sizning savatchangiz:',
          time: nowTime(),
          kind: 'cart',
        },
      ]);
    } else if (button.action === 'checkout') {
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: '💳 Qulay to‘lov tizimini tanlang:',
          time: nowTime(),
          kind: 'checkout',
        },
      ]);
    } else if (button.action === 'phone') {
      hapticSuccess();
      setMessages((prev) => [
        ...prev,
        { id: generateSafeId('m'), sender: 'user', text: `📱 Kontakt: ${phone}`, time: nowTime() },
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: interpolate(button.target || '✅ Telefon raqamingiz qabul qilindi!'),
          time: nowTime(),
        },
      ]);
    } else if (button.action === 'location') {
      hapticSuccess();
      setMessages((prev) => [
        ...prev,
        { id: generateSafeId('m'), sender: 'user', text: '📍 Joylashuv: Toshkent, Markaz', time: nowTime() },
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: interpolate(button.target || '✅ Manzilingiz qabul qilindi!'),
          time: nowTime(),
        },
      ]);
    } else if (button.action === 'message') {
      const targetNorm = (button.target || '').trim().toLowerCase();
      if ((targetNorm === 'kodlar' || targetNorm === '/kodlar') && movieItems.length > 0) {
        pushMovieCodesList();
        return;
      }
      if (targetNorm === 'random' || targetNorm === '/random') {
        if (movieItems.length > 0) {
          const picked = movieItems[Math.floor(Math.random() * movieItems.length)];
          pushMovieCard(picked);
          return;
        }
        if (musicTracks.length > 0) {
          const picked = musicTracks[Math.floor(Math.random() * musicTracks.length)];
          pushMusicTracks([picked], '🎲 Tasodifiy trek siz uchun:');
          return;
        }
      }
      if (targetNorm.startsWith('movie:') && movieItems.length > 0) {
        const key = targetNorm.slice(6).trim();
        const found = movieItems.find(
          (m) => String(m.movieCode || '').trim().toLowerCase() === key || m.id.toLowerCase() === key,
        );
        if (found) {
          pushMovieCard(found);
          return;
        }
      }
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: interpolate(button.target || 'Rahmat!'),
          time: nowTime(),
        },
      ]);
    }
  };

  const sendRawText = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setInput('');
    hapticImpact('light');

    if (text.toLowerCase() === '/start') {
      restart();
      return;
    }

    if (!subscribed) {
      setMessages((prev) => [
        ...prev,
        { id: generateSafeId('m'), sender: 'user', text, time: nowTime() },
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: 'Avval yuqoridagi kanallarga obuna bo‘lib, "Obunani tekshirish" tugmasini bosing.',
          time: nowTime(),
        },
      ]);
      return;
    }

    // Check matching reply button
    for (const r of replyRows) {
      for (const b of r.buttons) {
        const full = `${b.emoji ? b.emoji + ' ' : ''}${b.label}`.trim();
        if (full === text || b.label.toLowerCase() === text.toLowerCase()) {
          handleButtonPress(b);
          return;
        }
      }
    }

    setMessages((prev) => [
      ...prev,
      { id: generateSafeId('m'), sender: 'user', text, time: nowTime() },
    ]);

    const low = text.toLowerCase();

    // Dynamic slash commands for cinema & music bots
    if (low === '/kodlar' && movieItems.length > 0) {
      pushMovieCodesList();
      return;
    }
    if ((low === '/random' || low === 'random' || low.includes('tasodifiy')) && movieItems.length > 0) {
      const picked = movieItems[Math.floor(Math.random() * movieItems.length)];
      pushMovieCard(picked);
      return;
    }
    if (isMusicBot && musicTracks.length > 0) {
      if (low === '/random' || low === 'random' || low.includes('tasodifiy')) {
        const picked = musicTracks[Math.floor(Math.random() * musicTracks.length)];
        pushMusicTracks([picked], '🎲 Tasodifiy trek siz uchun:');
        return;
      }
      if (low === '/top' || low === 'top' || low.includes('chart')) {
        pushMusicTracks(musicTracks.slice(0, 6), '🔥 Top Chart — eng mashhur treklar:');
        return;
      }
    }

    // Check slash commands
    if (text.startsWith('/')) {
      const cmdName = text.slice(1).split(' ')[0].toLowerCase();
      const foundCmd = bot.commands.find((c) => c.command.toLowerCase() === cmdName);
      if (foundCmd) {
        withTyping(() => pushNode(foundCmd.targetNodeId), 200);
        return;
      }
    }

    // Check dynamic live movie codes & title/genre search from bot.items
    if (movieItems.length > 0) {
      const normalizedQuery = text.replace(/^#/, '').trim().toLowerCase();
      const matchedMovie = movieItems.find((m) => {
        const mc = String(m.movieCode || '').trim().replace(/^#/, '').toLowerCase();
        return mc && (mc === normalizedQuery || normalizedQuery === `kod ${mc}`);
      });
      if (matchedMovie) {
        pushMovieCard(matchedMovie);
        return;
      }

      if (
        low === 'kodlar' ||
        low.includes('kodlar') ||
        low.includes('kino kodi') ||
        low.includes('kod orqali') ||
        low.includes('top 5') ||
        low === 'filmlar'
      ) {
        pushMovieCodesList();
        return;
      }

      if (!text.startsWith('/') && low.length >= 3) {
        const matchedMovies = movieItems.filter((m) =>
          `${m.name} ${m.category} ${m.description}`.toLowerCase().includes(low),
        );
        if (matchedMovies.length === 1) {
          pushMovieCard(matchedMovies[0]);
          return;
        }
        if (matchedMovies.length > 1) {
          const lines = matchedMovies
            .slice(0, 8)
            .map((m) => `#${m.movieCode || '?'} — ${m.name} (${m.category})`)
            .join('\n');
          const quickButtons = matchedMovies.slice(0, 3).map((m) => ({
            id: generateSafeId('b'),
            emoji: '🎬',
            label: `#${m.movieCode || m.name.slice(0, 8)}`,
            action: 'message' as const,
            target: `movie:${m.movieCode || m.id}`,
          }));
          setMessages((prev) => [
            ...prev,
            {
              id: generateSafeId('m'),
              sender: 'bot',
              text: `🔎 “${text}” bo‘yicha ${matchedMovies.length} ta film topildi:\n\n${lines}`,
              time: nowTime(),
              inlineRows: [
                { id: generateSafeId('r'), buttons: quickButtons },
                {
                  id: generateSafeId('r'),
                  buttons: [
                    { id: generateSafeId('b'), emoji: '📱', label: 'Mini Ilovada ochish', action: 'catalog', target: '' },
                  ],
                },
              ],
            },
          ]);
          return;
        }
      }
    }

    // Music bot live track search by title, artist, or genre
    if (isMusicBot && musicTracks.length > 0 && !text.startsWith('/') && low.length >= 2) {
      const matchedTracks = musicTracks.filter((t) =>
        `${t.name} ${t.category} ${t.description}`.toLowerCase().includes(low),
      );
      if (matchedTracks.length > 0) {
        pushMusicTracks(matchedTracks, `🎵 “${text}” bo‘yicha ${matchedTracks.length} ta trek topildi:`);
        return;
      }
    }

    // Check auto-reply triggers
    const matchedTrig = bot.triggers.find(
      (t) =>
        t.enabled &&
        t.keywords
          .split(',')
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
          .some((k) => low.includes(k)),
    );
    if (matchedTrig) {
      withTyping(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: generateSafeId('m'),
            sender: 'bot',
            text: interpolate(matchedTrig.response),
            time: nowTime(),
          },
        ]);
        if (matchedTrig.targetNodeId) {
          const targetNode = findNode(matchedTrig.targetNodeId);
          if (targetNode && targetNode.rows.length > 0) {
            pushNode(targetNode.id);
          }
        }
      }, 240);
      return;
    }

    // Default helpful response (honest — never fakes "sent to operator" in preview mode)
    withTyping(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: generateSafeId('m'),
          sender: 'bot',
          text: isPreviewOnly
            ? 'Bu sinov rejimi — xabar haqiqiy operatorga yuborilmaydi. Menyudan tanlang yoki mavjud buyruq/kodni yozing.'
            : 'Murojaatingiz qabul qilindi. Tezkor bo‘limlar uchun menyuni oching.',
          time: nowTime(),
          inlineRows: [
            {
              id: generateSafeId('r'),
              buttons: [
                { id: generateSafeId('b'), emoji: '🏠', label: 'Asosiy menyu', action: 'node', target: bot.startNodeId },
                ...(movieItems.length > 0
                  ? [{ id: generateSafeId('b'), emoji: '🎬', label: 'Kino kodlari', action: 'message' as const, target: 'kodlar' }]
                  : []),
              ],
            },
          ],
        },
      ]);
    }, 260);
  };

  const handleSendText = () => {
    sendRawText(input);
  };

  if (viewMode === 'miniapp') {
    return (
      <div className={`flex flex-col ft-surface rounded-3xl overflow-hidden ${className}`}>
        <BotMiniAppView
          bot={bot}
          onOrderPlaced={onOrderPlaced}
          onBackToChat={() => setViewMode('chat')}
          isPreviewOnly={isPreviewOnly}
          className="flex-1 min-h-0"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col ft-surface rounded-3xl overflow-hidden ${className}`}
    >
      {/* Telegram Chat Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#FAF6ED] dark:bg-[#0D0B14] border-b border-[var(--hp-border)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0 text-white border border-[#D4AF37]/35"
            style={{ backgroundColor: bot.accentColor || '#8E1E2B' }}
          >
            {bot.avatarEmoji || '🤖'}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
              {bot.name}
            </div>
            <div className="text-[11px] font-mono hp-accent-text truncate">
              {botTyping ? 'yozmoqda...' : `@${bot.username} · bot`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setViewMode('miniapp');
            }}
            title="Mini Ilovani ochish"
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl ft-btn-primary text-[11px] font-semibold whitespace-nowrap mr-0.5"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mini Ilova</span>
          </button>
          {cartCount > 0 && (
            <button
              type="button"
              onClick={() =>
                handleButtonPress({
                  id: 'hdr_cart',
                  emoji: '🛒',
                  label: `Savatcha (${cartCount})`,
                  action: 'cart',
                  target: 'open',
                })
              }
              aria-label="Savatchani ochish"
              className="inline-flex items-center gap-1 px-2 h-8 rounded-xl hp-accent-soft hp-accent-text text-xs font-medium tabular-nums"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              {cartCount}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowIdeas((v) => !v);
              setShowWallpapers(false);
              setShowBotInfo(false);
            }}
            title="Chat g‘oyalari"
            aria-label="Chat g‘oyalari"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
              showIdeas
                ? 'hp-accent-soft hp-accent-text'
                : 'text-[#6A5D4B] hover:text-[#1C1610] hover:bg-black/[0.05] dark:text-[#ABA18D] dark:hover:text-[#F4EFE4] dark:hover:bg-white/[0.08]'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowWallpapers((v) => !v);
              setShowIdeas(false);
              setShowBotInfo(false);
            }}
            title="Chat fonini almashtirish"
            aria-label="Chat foni"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
              showWallpapers
                ? 'hp-accent-soft hp-accent-text'
                : 'text-[#6A5D4B] hover:text-[#1C1610] hover:bg-black/[0.05] dark:text-[#ABA18D] dark:hover:text-[#F4EFE4] dark:hover:bg-white/[0.08]'
            }`}
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBotInfo((v) => !v);
              setShowIdeas(false);
              setShowWallpapers(false);
            }}
            title="Bot haqida ma‘lumot"
            aria-label="Bot ma‘lumoti"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
              showBotInfo
                ? 'hp-accent-soft hp-accent-text'
                : 'text-[#6A5D4B] hover:text-[#1C1610] hover:bg-black/[0.05] dark:text-[#ABA18D] dark:hover:text-[#F4EFE4] dark:hover:bg-white/[0.08]'
            }`}
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={restart}
            title="Qayta boshlash (/start)"
            aria-label="Qayta boshlash"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6A5D4B] hover:text-[#1C1610] hover:bg-black/[0.05] dark:text-[#ABA18D] dark:hover:text-[#F4EFE4] dark:hover:bg-white/[0.08] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Yopish"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6A5D4B] hover:text-[#1C1610] hover:bg-black/[0.05] dark:text-[#ABA18D] dark:hover:text-[#F4EFE4] dark:hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Wallpaper Picker Bar */}
      {showWallpapers && (
        <div className="px-4 py-2.5 bg-[#FAF6ED] dark:bg-[#12101A] border-b border-[var(--hp-border)] flex flex-wrap items-center justify-between gap-2 shrink-0 animate-sheet-up">
          <span className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
            Chat foni:
          </span>
          <div className="flex items-center gap-1.5">
            {CHAT_WALLPAPERS.map((wp) => {
              const active = wallpaper === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => handleSelectWallpaper(wp.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors ${
                    active
                      ? 'hp-accent-soft hp-accent-border text-[#1C1610] dark:text-[#F4EFE4]'
                      : 'border-[var(--hp-border)] text-[#6A5D4B] dark:text-[#ABA18D]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: wp.swatch }}
                  />
                  {wp.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Contextual Chat Ideas Drawer */}
      {showIdeas && (
        <div className="px-4 py-3 bg-[#FAF6ED] dark:bg-[#12101A] border-b border-[var(--hp-border)] space-y-2.5 text-xs shrink-0 max-h-56 overflow-y-auto animate-sheet-up">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 hp-accent-text" />
              Ushbu bot chati uchun g‘oyalar
            </span>
            <button
              type="button"
              onClick={() => setShowIdeas(false)}
              className="text-[#7D705C] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]"
            >
              Yopish
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {chatIdeas.map((idea) => (
              <div
                key={idea.title}
                className="p-2.5 rounded-xl bg-white dark:bg-[#191624] border border-[var(--hp-border)] space-y-1.5"
              >
                <div className="font-semibold text-[#1C1610] dark:text-[#F4EFE4]">{idea.title}</div>
                <p className="text-[11px] text-[#6A5D4B] dark:text-[#ABA18D] leading-relaxed">{idea.tip}</p>
                {idea.testText && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowIdeas(false);
                      sendRawText(idea.testText!);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hp-accent-soft hp-accent-text text-[10.5px] font-semibold"
                  >
                    {idea.testLabel || 'Sinash'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Optional Bot Info Panel */}
      {showBotInfo && (
        <div className="px-4 py-3 bg-[#FAF6ED] dark:bg-[#12101A] border-b border-[var(--hp-border)] space-y-2.5 text-xs shrink-0 animate-sheet-up">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
              Bot parametrlari
            </span>
            <button
              type="button"
              onClick={() => setShowBotInfo(false)}
              className="text-[#7D705C] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]"
            >
              Yopish
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="p-2 rounded-xl bg-white dark:bg-[#191624] border border-[var(--hp-border)]">
              <div className="text-[10px] text-[#7D705C] dark:text-[#968C79]">Ekranlar / Buyruqlar</div>
              <div className="font-mono font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
                {bot.nodes.length} / {bot.commands.length}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-[#191624] border border-[var(--hp-border)]">
              <div className="text-[10px] text-[#7D705C] dark:text-[#968C79]">To‘lov usullari</div>
              <div className="font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
                {enabledPaymentMethods.length} ta faol
              </div>
            </div>
          </div>
          {bot.marketing.forceSubEnabled && bot.marketing.forceSubChannels.length > 0 && (
            <div className="text-[11px] text-amber-700 dark:text-[#E2BA50]">
              Majburiy obuna: <span className="font-mono">{bot.marketing.forceSubChannels.join(', ')}</span>
            </div>
          )}
          {bot.marketing.promoCodes.some((p) => p.enabled) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5A4E3E] dark:text-[#C5BCA8]">
              <span>Promokod:</span>
              {bot.marketing.promoCodes
                .filter((p) => p.enabled)
                .slice(0, 3)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleCodeTap(p.code)}
                    className="px-1.5 py-0.5 rounded hp-accent-soft hp-accent-text font-mono"
                  >
                    {p.code}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Copy feedback bar */}
      {copiedToast && (
        <div className="px-4 py-1.5 ft-btn-primary text-xs font-medium text-center shrink-0">
          {copiedToast} — yuborish uchun Enter bosing
        </div>
      )}

      {/* Chat Messages Area */}
      <div
        ref={scrollRef}
        className={`flex-1 overflow-y-auto px-3 py-3.5 space-y-2.5 min-h-[340px] ${activeWallpaperClass}`}
      >
        <div className="text-center">
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
              wallpaper === 'parchment'
                ? 'bg-[#6B5432]/15 text-[#4A371C]'
                : 'bg-white/[0.10] border border-[#D4AF37]/20 text-[#E8E1D3]'
            }`}
          >
            Bugun · Jonli sinov
          </span>
        </div>

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col animate-msg-in ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${
                m.sender === 'user'
                  ? 'ft-btn-primary rounded-br-md font-normal'
                  : wallpaper === 'parchment'
                    ? 'bg-[#FFFDF8] border border-[#B38728]/25 text-[#231B12] rounded-bl-md'
                    : 'bg-white dark:bg-[#161322] dark:border dark:border-[#D4AF37]/18 text-[#1C1610] dark:text-[#F4EFE4] rounded-bl-md'
              }`}
            >
              <div className="whitespace-pre-line break-words">
                {renderFormattedText(m.text, handleCodeTap)}
              </div>

              {/* Force Subscribe Block */}
              {m.kind === 'forcesub' && (
                <div className="mt-2.5 space-y-1.5">
                  {bot.marketing.forceSubChannels.map((ch) => (
                    <div
                      key={ch}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] text-xs font-medium text-[#0284C7] dark:text-sky-400"
                    >
                      <span>📢 {ch}</span>
                      <span>Obuna bo‘lish</span>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      hapticSuccess();
                      setSubscribed(true);
                      setMessages((prev) => [
                        ...prev,
                        { id: generateSafeId('m'), sender: 'user', text: '✅ Obunani tekshirish', time: nowTime() },
                      ]);
                      pushNode(bot.startNodeId);
                    }}
                    className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
                  >
                    ✅ Obunani tekshirish
                  </button>
                </div>
              )}

              {/* Catalog Cards inside Chat */}
              {m.kind === 'catalog' && (
                <div className="mt-2.5 space-y-2">
                  {availableItems.slice(0, 8).map((item) => {
                    const qty = cart[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0A101B] border border-slate-900/[0.08] dark:border-white/[0.08] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-950 dark:text-white">
                              {item.emoji} {item.name}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="tabular-nums">
                            <span className="text-xs font-semibold text-slate-950 dark:text-white font-mono">
                              {formatUZS(item.price, bot.payments.currency)}
                            </span>
                            {item.oldPrice > item.price && (
                              <span className="ml-1.5 text-[10px] text-slate-400 line-through font-mono">
                                {formatUZS(item.oldPrice, bot.payments.currency)}
                              </span>
                            )}
                          </div>
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => adjustCart(item.id, 1)}
                              className="px-2.5 py-1 rounded-lg ft-btn-primary text-[11px] font-semibold whitespace-nowrap"
                            >
                              + Qo‘shish
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#101827] border border-slate-900/10 dark:border-white/12 rounded-lg px-1 py-0.5">
                              <button
                                type="button"
                                onClick={() => adjustCart(item.id, -1)}
                                className="w-6 h-6 flex items-center justify-center text-slate-700 dark:text-slate-200"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-semibold tabular-nums min-w-[16px] text-center">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustCart(item.id, 1)}
                                className="w-6 h-6 flex items-center justify-center text-[#0284C7] dark:text-sky-400"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {cartCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleButtonPress({
                          id: 'go_cart',
                          emoji: '🛒',
                          label: `Savatchaga o‘tish (${cartCount})`,
                          action: 'cart',
                          target: 'open',
                        })
                      }
                      className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors tabular-nums"
                    >
                      🛒 Savatcha ({cartCount}) · {formatUZS(subtotal, bot.payments.currency)}
                    </button>
                  )}
                </div>
              )}

              {/* Cart inside Chat */}
              {m.kind === 'cart' && (
                <div className="mt-2.5 space-y-2">
                  {cartEntries.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Savatchangiz bo‘sh. Katalogdan mahsulot qo‘shing.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
                        {cartEntries.map(({ item, qty }) => (
                          <div key={item.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium">
                                {item.emoji} {item.name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatUZS(item.price * qty, bot.payments.currency)}
                              </div>
                            </div>
                            <div className="inline-flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => adjustCart(item.id, -1)}
                                aria-label="Kamaytirish"
                                className="w-6 h-6 rounded-md bg-slate-900/[0.06] dark:bg-white/[0.08] flex items-center justify-center"
                              >
                                {qty === 1 ? <Trash2 className="w-3 h-3 text-rose-500" /> : <Minus className="w-3 h-3" />}
                              </button>
                              <span className="min-w-[16px] text-center font-mono tabular-nums font-semibold">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustCart(item.id, 1)}
                                aria-label="Ko‘paytirish"
                                className="w-6 h-6 rounded-md bg-slate-900/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[#0284C7] dark:text-sky-400"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      {freeDeliveryRemaining > 0 && (
                        <div className="text-[11px] text-[#0284C7] dark:text-sky-400 bg-sky-500/8 dark:bg-sky-400/10 px-2.5 py-1.5 rounded-lg tabular-nums">
                          🚚 Bepul yetkazish uchun yana {formatUZS(freeDeliveryRemaining, bot.payments.currency)} qo‘shing
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder="Promokod (SALOM10)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#0A101B] border border-slate-900/10 dark:border-white/12 outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                        />
                        <button
                          type="button"
                          onClick={applyPromoCode}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white/[0.1] text-white text-xs font-medium whitespace-nowrap"
                        >
                          Qo‘llash
                        </button>
                      </div>
                      {promoFeedback && (
                        <div className="text-[11px] text-[#0284C7] dark:text-sky-400">
                          {promoFeedback}
                        </div>
                      )}
                      <div className="pt-1.5 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-1 text-xs tabular-nums">
                        {discount > 0 && (
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                            <span>Chegirma ({appliedPromo?.code})</span>
                            <span className="font-mono">-{formatUZS(discount, bot.payments.currency)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-500 dark:text-slate-400">
                          <span>Yetkazib berish</span>
                          <span className="font-mono">
                            {deliveryFee === 0 ? 'Bepul' : formatUZS(deliveryFee, bot.payments.currency)}
                          </span>
                        </div>
                        {cashbackEarned > 0 && (
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                            <span>Keshbek ({bot.marketing.cashbackPercent}%)</span>
                            <span className="font-mono">+{formatUZS(cashbackEarned, bot.payments.currency)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-semibold text-slate-950 dark:text-white">
                          <span>Jami</span>
                          <span className="font-mono">{formatUZS(total, bot.payments.currency)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleButtonPress({
                            id: 'go_pay',
                            emoji: '💳',
                            label: 'To‘lovga o‘tish',
                            action: 'checkout',
                            target: 'pay',
                          })
                        }
                        className="w-full py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                      >
                        💳 Buyurtmani rasmiylashtirish
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Checkout inside Chat */}
              {m.kind === 'checkout' && (
                <div className="mt-2.5 space-y-2">
                  {cartEntries.length === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      To‘lov uchun avval savatchaga mahsulot qo‘shing.
                    </div>
                  ) : (
                    <>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+998 90 123 45 67"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#0A101B] border border-slate-900/10 dark:border-white/12 outline-none focus:border-[#0284C7] dark:focus:border-sky-400 font-mono"
                      />
                      <div className="text-xs font-semibold tabular-nums font-mono">
                        To‘lov summasi: {formatUZS(total, bot.payments.currency)}
                      </div>
                      <div className="space-y-1.5">
                        {enabledPaymentMethods.map((method) => {
                          const meta = PAYMENT_PROVIDERS_META[method];
                          return (
                            <button
                              key={method}
                              type="button"
                              disabled={paying}
                              onClick={() => handleCheckoutPay(method)}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] dark:bg-white/[0.06] dark:hover:bg-sky-400/12 border border-transparent dark:border-white/[0.08] text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors disabled:opacity-50"
                            >
                              <span>{method === 'cash' ? '💵' : method === 'stars' ? '⭐' : '💳'} {meta.name}</span>
                              <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div
                className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                  m.sender === 'user' ? 'text-white/75' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <span>{m.time}</span>
                {m.sender === 'user' && <CheckCheck className="w-3 h-3" />}
              </div>
            </div>

            {/* Inline Emoji Keyboard */}
            {m.sender === 'bot' && m.inlineRows && m.inlineRows.length > 0 && (
              <div className="mt-1.5 max-w-[88%] w-full space-y-1">
                {m.inlineRows.map((r) => (
                  <div key={r.id} className="flex gap-1">
                    {r.buttons.map((b) => {
                      const label = `${b.emoji ? b.emoji + ' ' : ''}${b.label}`.trim();
                      if (b.action === 'url' && isSafeHttpUrl(b.target)) {
                        return (
                          <a
                            key={b.id}
                            href={b.target.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 dark:bg-[#102038] dark:hover:bg-[#162C4D] border border-white/10 dark:border-sky-400/25 text-white dark:text-sky-100 text-xs font-medium truncate active:scale-[0.98] transition-all"
                          >
                            <span className="truncate">{label}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                          </a>
                        );
                      }
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleButtonPress(b)}
                          className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 dark:bg-[#102038] dark:hover:bg-[#162C4D] border border-white/10 dark:border-sky-400/25 text-white dark:text-sky-100 text-xs font-medium truncate active:scale-[0.98] transition-all"
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* Smooth typing indicator */}
        {botTyping && (
          <div className="flex items-start animate-msg-in">
            <div className="rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-white dark:bg-[#161322] border border-[#D4AF37]/20 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-typing-dot" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-typing-dot" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-typing-dot" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
      </div>

      {/* Reply Keyboard (when active screen uses reply keyboard) */}
      {replyRows.length > 0 && (
        <div className="p-2 bg-slate-100 dark:bg-[#080D16] border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-1.5 shrink-0">
          {replyRows.map((r) => (
            <div key={r.id} className="flex gap-1.5">
              {r.buttons.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleButtonPress(b)}
                  className="flex-1 min-w-0 px-2.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-[#111A2B] dark:hover:bg-[#18243A] dark:border dark:border-white/[0.07] text-slate-900 dark:text-slate-100 text-xs font-medium truncate shadow-[0_1px_1px_rgba(0,0,0,0.05)] active:scale-[0.98] transition-transform"
                >
                  {b.emoji ? `${b.emoji} ` : ''}
                  {b.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Quick Slash-Command Strip */}
      {showCommands && bot.commands.length > 0 && (
        <div className="px-3 py-2 bg-slate-50 dark:bg-[#080D16] border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-1 shrink-0 max-h-40 overflow-y-auto">
          {bot.commands.map((c) => (
            <button
              key={c.command}
              type="button"
              onClick={() => {
                hapticImpact('light');
                setShowCommands(false);
                if (c.command === 'start') {
                  restart();
                  return;
                }
                setSubscribed(true);
                setMessages((prev) => [
                  ...prev,
                  { id: generateSafeId('m'), sender: 'user', text: `/${c.command}`, time: nowTime() },
                ]);
                pushNode(c.targetNodeId);
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] text-left transition-colors"
            >
              <span className="text-xs font-mono font-medium text-[#0284C7] dark:text-sky-400">
                /{c.command}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {c.description}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Quick Command, Mini App & Trigger Chips */}
      {!showCommands && (
        <div className="px-2.5 py-1.5 bg-[#FAF6ED] dark:bg-[#0D0B14] border-t border-[var(--hp-border)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setViewMode('miniapp');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hp-accent-soft border hp-accent-border text-[11px] font-semibold hp-accent-text whitespace-nowrap shrink-0 transition-colors"
          >
            <Smartphone className="w-3 h-3" />
            Mini Ilova
          </button>
          {quickChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                hapticImpact('light');
                if (chip.kind === 'cmd') {
                  setSubscribed(true);
                  setMessages((prev) => [
                    ...prev,
                    { id: generateSafeId('m'), sender: 'user', text: chip.label, time: nowTime() },
                  ]);
                  withTyping(() => pushNode(chip.value), 190);
                } else {
                  sendRawText(chip.value);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#171423] hover:border-[var(--hp-border-hover)] border border-[var(--hp-border)] text-[11px] font-mono font-medium text-[#3D3326] dark:text-[#E8E1D3] whitespace-nowrap shrink-0 transition-colors"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendText();
        }}
        className="flex items-center gap-2 px-3 py-2.5 bg-[#FAF6ED] dark:bg-[#0D0B14] border-t border-[var(--hp-border)] shrink-0"
      >
        {bot.commands.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCommands((v) => !v)}
            aria-label="Buyruqlar menyusi"
            title="Buyruqlar (/)"
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              showCommands
                ? 'ft-btn-primary'
                : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#5A4E3E] dark:text-[#C5BCA8] hover:bg-black/[0.09] dark:hover:bg-white/[0.11]'
            }`}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Xabar yoki /start yozing..."
          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl bg-white dark:bg-[#161322] border border-[var(--hp-border)] text-[#1C1610] dark:text-[#F4EFE4] placeholder:text-[#8E816D] outline-none focus:border-[var(--hp-border-hover)]"
        />
        <button
          type="submit"
          aria-label="Yuborish"
          className="w-10 h-10 rounded-xl ft-btn-primary flex items-center justify-center shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
