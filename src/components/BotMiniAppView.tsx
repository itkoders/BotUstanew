import {
  ArrowLeft,
  Award,
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Film,
  Flame,
  GraduationCap,
  Heart,
  HelpCircle,
  Home,
  LayoutGrid,
  Lightbulb,
  MapPin,
  MessageSquare,
  Minus,
  Music,
  Play,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  ThumbsUp,
  TrendingUp,
  Trophy,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { resolveProductImage } from '../data/productPhotos';
import { formatUZS, PAYMENT_PROVIDERS_META } from '../lib/format';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import type { PaymentMethod } from '../types/bot';
import { SafeImage } from './SafeImage';
import { CinemaPlayerModal, type CinemaMovieItem } from './CinemaPlayerModal';
import { MusicMiniAppPanel } from './MusicMiniAppPanel';
import { PremiumTariffsCard } from './PremiumTariffsCard';
import type { SimBotData, SimOrderPayload } from './TelegramSimulator';

interface BotMiniAppViewProps {
  bot: SimBotData;
  onOrderPlaced?: (payload: SimOrderPayload) => Promise<void> | void;
  onBackToChat?: () => void;
  isPreviewOnly?: boolean;
  className?: string;
}

type MiniAppMode = 'music' | 'cinema' | 'smm' | 'budget' | 'booking' | 'edu' | 'store';
type InnerTab = 'home' | 'secondary' | 'account';

interface LocalHistoryItem {
  number: string;
  summary: string;
  total: number;
  method: string;
  dateLabel: string;
  slot?: string;
  branch?: string;
}

const BOOKING_IDS = new Set([
  'stomatologiya',
  'gozallik-saloni',
  'avto-servis',
  'mehmonxona-dacha',
  'laboratoriya-tahlil',
  'tadbir-chipta',
  'fitnes-klub',
  'sayohat-agentligi',
  'kochmas-mulk',
  'hr-vakansiya',
  'qollab-quvvatlash',
  'kuryer-pochta',
  'avto-salon',
  'sartarosh-navbat-bot',
  'taxi-bot',
  'aloqa-bot',
  'mafia-bot',
]);

const EDU_IDS = new Set([
  'onlayn-kurs',
  'oquv-markazi',
  'viktorina-test',
  'milliy-sertifikat-bot',
]);

const REWARD_IDS = new Set([
  'open-budget-bot',
  'tekin-almaz-bot',
  'tekin-uc-bot',
  'star-konkurs-bot',
  'giveaway-bot',
  'konkurs-referal',
  'pul-ishla-bot',
]);

const CINEMA_IDS = new Set(['kino-bot', 'anime-bot', 'drama-bot']);
const MUSIC_IDS = new Set(['musiqa-bot']);

function detectMode(bot: SimBotData): MiniAppMode {
  const tid = (bot.templateId || '').toLowerCase();
  const cat = (bot.category || '').toLowerCase();
  const uname = (bot.username || '').toLowerCase();
  const name = (bot.name || '').toLowerCase();

  if (MUSIC_IDS.has(tid) || uname.includes('musiqa') || name.includes('musiqa')) {
    return 'music';
  }
  if (
    CINEMA_IDS.has(tid) ||
    uname.includes('kino') ||
    name.includes('kino') ||
    uname.includes('anime') ||
    name.includes('anime') ||
    uname.includes('drama') ||
    name.includes('drama')
  ) {
    return 'cinema';
  }
  if (
    tid === 'nakrutka-smm' ||
    uname.includes('smm') ||
    uname.includes('nakrutka') ||
    name.includes('nakrutka') ||
    name.includes('smm')
  ) {
    return 'smm';
  }
  if (
    REWARD_IDS.has(tid) ||
    uname.includes('budget') ||
    name.includes('open budget') ||
    name.includes('bujet')
  ) {
    return 'budget';
  }
  if (EDU_IDS.has(tid) || cat.includes('ta’lim') || cat.includes('talim')) return 'edu';
  if (BOOKING_IDS.has(tid) || cat === 'xizmatlar' || cat.includes('biznes')) {
    if (tid === 'menu-bot' || tid === 'pul-ishla-bot') return 'store';
    return 'booking';
  }
  return 'store';
}

function extractMovieCode(name: string, description: string, idx: number): string {
  const m = `${name} ${description}`.match(/\b([0-9]{2,5})\b/);
  return m ? m[1] : String(101 + idx);
}

function detectPlatform(item: { name: string; category: string }): string {
  const raw = `${item.name} ${item.category}`.toLowerCase();
  if (raw.includes('insta') || raw.includes('reels') || raw.includes('ig')) return 'Instagram';
  if (raw.includes('tele') || raw.includes('kanal') || raw.includes('tg')) return 'Telegram';
  if (raw.includes('you') || raw.includes('yt')) return 'YouTube';
  if (raw.includes('tik') || raw.includes('tt')) return 'TikTok';
  return 'Boshqa';
}

const BUDGET_LEADERBOARD = [
  { rank: 1, name: 'Azizbek T.', votes: 42, reward: 210000 },
  { rank: 2, name: 'Madina S.', votes: 35, reward: 175000 },
  { rank: 3, name: 'Sardor K.', votes: 29, reward: 145000 },
  { rank: 4, name: 'Nilufar M.', votes: 21, reward: 105000 },
];

interface RewardConfig {
  badge: string;
  homeTab: string;
  rankTab: string;
  accountTab: string;
  goalLabel: string;
  unit: string;
  goalStart: number;
  goalTarget: number;
  baseBalance: number;
  actionLabel: string;
  doneLabel: string;
  accountTitle: string;
  withdrawLabel: string;
  targetLabel: string;
  targetPlaceholder: string;
  isMoneyUnit: boolean;
  leaders: Array<{ rank: number; name: string; count: number; label: string }>;
}

const DEFAULT_REWARD_CONFIG: RewardConfig = {
  badge: 'Open Budget',
  homeTab: 'Ovoz',
  rankTab: 'Reyting',
  accountTab: 'Balans',
  goalLabel: 'Ovoz yig‘ish rejasi',
  unit: 'ovoz',
  goalStart: 342,
  goalTarget: 500,
  baseBalance: 15000,
  actionLabel: 'Ovoz berish',
  doneLabel: 'Ovoz berildi',
  accountTitle: 'Yig‘ilgan mukofot',
  withdrawLabel: 'Mukofotni yechib olish',
  targetLabel: 'Telefon raqam',
  targetPlaceholder: '+998 90 123 45 67',
  isMoneyUnit: true,
  leaders: BUDGET_LEADERBOARD.map((r) => ({
    rank: r.rank,
    name: r.name,
    count: r.votes,
    label: `${r.reward.toLocaleString('uz-UZ')} so‘m`,
  })),
};

const REWARD_PROFILES: Record<string, RewardConfig> = {
  'tekin-almaz-bot': {
    badge: 'Free Fire · Almaz',
    homeTab: 'Vazifalar',
    rankTab: 'TOP',
    accountTab: 'Almaz',
    goalLabel: 'Yechish chegarasi (Almaz)',
    unit: 'Almaz',
    goalStart: 65,
    goalTarget: 100,
    baseBalance: 65,
    actionLabel: 'Bajarish',
    doneLabel: 'Tasdiqlandi',
    accountTitle: 'Almaz balansingiz',
    withdrawLabel: 'Free Fire ID ga yechish',
    targetLabel: 'Free Fire Player ID',
    targetPlaceholder: 'Masalan: 2849103845',
    isMoneyUnit: false,
    leaders: [
      { rank: 1, name: 'FF_Legend', count: 48, label: '2 450 Almaz' },
      { rank: 2, name: 'Booyah_UZ', count: 39, label: '1 820 Almaz' },
      { rank: 3, name: 'AlmazKing', count: 31, label: '1 340 Almaz' },
      { rank: 4, name: 'Sniper_FF', count: 24, label: '910 Almaz' },
    ],
  },
  'tekin-uc-bot': {
    badge: 'PUBG Mobile · UC',
    homeTab: 'Vazifalar',
    rankTab: 'TOP',
    accountTab: 'UC',
    goalLabel: 'Royal Pass maqsadi (360 UC)',
    unit: 'UC',
    goalStart: 60,
    goalTarget: 360,
    baseBalance: 60,
    actionLabel: 'Bajarish',
    doneLabel: 'Bajarildi',
    accountTitle: 'UC balansingiz',
    withdrawLabel: 'PUBG ID ga yuborish',
    targetLabel: 'PUBG Mobile ID (10 raqam)',
    targetPlaceholder: 'Masalan: 5194827361',
    isMoneyUnit: false,
    leaders: [
      { rank: 1, name: 'Sniper_UZ', count: 52, label: '1 850 UC' },
      { rank: 2, name: 'VictorPro', count: 41, label: '1 320 UC' },
      { rank: 3, name: 'KlanLider', count: 33, label: '960 UC' },
      { rank: 4, name: 'Pochinki_7', count: 22, label: '610 UC' },
    ],
  },
  'star-konkurs-bot': {
    badge: 'Telegram Stars Konkurs',
    homeTab: 'Vazifalar',
    rankTab: 'Reyting',
    accountTab: 'Stars',
    goalLabel: 'Minimal chiqarish (50 ⭐)',
    unit: 'Stars',
    goalStart: 25,
    goalTarget: 50,
    baseBalance: 25,
    actionLabel: 'Tasdiqlash',
    doneLabel: 'Olindi',
    accountTitle: 'Yig‘ilgan Stars',
    withdrawLabel: 'Telegram @username ga yechish',
    targetLabel: 'Telegram @username',
    targetPlaceholder: '@sizning_username',
    isMoneyUnit: false,
    leaders: [
      { rank: 1, name: 'Nodira_A', count: 38, label: '485 ⭐' },
      { rank: 2, name: 'Javohir_T', count: 32, label: '410 ⭐' },
      { rank: 3, name: 'Diyor_UZ', count: 27, label: '360 ⭐' },
      { rank: 4, name: 'Kamola_S', count: 19, label: '220 ⭐' },
    ],
  },
  'giveaway-bot': {
    badge: 'GiveAway · Randomayzer',
    homeTab: 'Chiptalar',
    rankTab: 'G‘oliblar',
    accountTab: 'Raqamim',
    goalLabel: 'Ishtirok faolligi (chipta)',
    unit: 'chipta',
    goalStart: 3,
    goalTarget: 10,
    baseBalance: 3,
    actionLabel: 'Olish',
    doneLabel: 'Qo‘shildi',
    accountTitle: 'Sizning chiptalaringiz',
    withdrawLabel: 'Chiptalarni randomga tasdiqlash',
    targetLabel: 'Telefon / @username',
    targetPlaceholder: '+998 90 123 45 67',
    isMoneyUnit: false,
    leaders: [
      { rank: 1, name: 'Sardor M. (#1482)', count: 14, label: 'AirPods Pro' },
      { rank: 2, name: 'Nilufar K. (#2094)', count: 11, label: 'Smart Watch' },
      { rank: 3, name: 'Azizbek R. (#3110)', count: 9, label: 'Vaucher' },
      { rank: 4, name: 'Malika T. (#4055)', count: 7, label: 'Bonus paket' },
    ],
  },
  'pul-ishla-bot': {
    badge: 'Vazifalar & Daromad',
    homeTab: 'Vazifalar',
    rankTab: 'TOP',
    accountTab: 'Balans',
    goalLabel: 'Minimal yechish (15 000 so‘m)',
    unit: 'so‘m',
    goalStart: 18000,
    goalTarget: 50000,
    baseBalance: 18000,
    actionLabel: 'Bajarish',
    doneLabel: 'Tekshirildi',
    accountTitle: 'Joriy daromadingiz',
    withdrawLabel: 'Click / Payme / Kartaga yechish',
    targetLabel: 'Karta raqami yoki telefon',
    targetPlaceholder: '8600 •••• •••• 1234',
    isMoneyUnit: true,
    leaders: [
      { rank: 1, name: 'Bekzod_T', count: 120, label: '1 420 000 so‘m' },
      { rank: 2, name: 'Sevara_M', count: 94, label: '980 000 so‘m' },
      { rank: 3, name: 'Otabek_99', count: 76, label: '765 000 so‘m' },
      { rank: 4, name: 'Shahnoza', count: 55, label: '510 000 so‘m' },
    ],
  },
};

const UZ_SHORT_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const UZ_SHORT_WEEKDAYS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];

function buildUpcomingDays() {
  const out: Array<{ id: string; label: string; date: string }> = [];
  const base = new Date();
  for (let i = 0; i < 4; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const label = i === 0 ? 'Bugun' : i === 1 ? 'Ertaga' : UZ_SHORT_WEEKDAYS[d.getDay()];
    const date = `${d.getDate()} ${UZ_SHORT_MONTHS[d.getMonth()]}`;
    out.push({ id: `d${i}`, label, date });
  }
  return out;
}

interface QuizQuestion {
  q: string;
  options: string[];
  correct: number;
}

interface TemplateMiniAppProfile {
  badge: string;
  searchPlaceholder: string;
  branchHeading: string;
  branches: string[];
  slots: string[];
  bookingCta: string;
  bookingTabLabel: string;
  bookingConfirmTitle: string;
  storeStripLabel?: string;
  storeCtaLabel?: string;
  quiz?: QuizQuestion[];
}

const DEFAULT_BOOKING_PROFILE: TemplateMiniAppProfile = {
  badge: 'Onlayn Bron & QR',
  searchPlaceholder: 'Xizmat qidirish...',
  branchHeading: '1. Bo‘lim / mutaxassis',
  branches: ['Markaz filiali', 'Chilonzor', 'Yunusobod'],
  slots: ['10:00', '11:30', '13:00', '15:00', '16:30', '18:00', '19:30'],
  bookingCta: 'Bron qilish',
  bookingTabLabel: 'Bron qilish',
  bookingConfirmTitle: 'Bron tasdiqlandi!',
};

const TEMPLATE_MINIAPP_PROFILES: Record<string, Partial<TemplateMiniAppProfile>> = {
  'online-dokon': {
    badge: 'Rasmiy E-Dokon',
    searchPlaceholder: 'Telefon, quloqchin, aksessuar...',
    storeStripLabel: '1–3 soatda tez yetkazish · Kafolatli tovarlar',
    storeCtaLabel: '+ Savatga',
  },
  'restoran-yetkazish': {
    badge: 'Yetkazish · 30–45 daq',
    searchPlaceholder: 'Burger, lavash, kombo, ichimlik...',
    storeStripLabel: 'Issiq yetkazib berish · Kombo to‘plamlarga -15%',
    storeCtaLabel: '+ Buyurtma',
  },
  'kofexona-loyallik': {
    badge: 'Bonus karta · 6-kofe bepul',
    searchPlaceholder: 'Flat White, Latte, shirinlik...',
    storeStripLabel: 'Har 5 ta xariddan so‘ng 6-ichimlik BEPUL!',
    storeCtaLabel: '+ Tayyorlash',
  },
  'gul-dokoni': {
    badge: '60 daqiqada · Tabrik karta',
    searchPlaceholder: 'Atirgul, lola, sovg‘a quti...',
    storeStripLabel: 'Anonim yetkazish + bepul tabrik kartochkasi',
    storeCtaLabel: '+ Buket',
  },
  'kiyim-brendi': {
    badge: 'Yangi kolleksiya · O‘lchamlar',
    searchPlaceholder: 'Xudi, kurtka, futbolka...',
    storeStripLabel: '7 kunda bepul almashtirish · S / M / L / XL',
    storeCtaLabel: '+ Tanlash',
  },
  'mebel-zakaz': {
    badge: '3D loyiha · Nasiya',
    searchPlaceholder: 'Divan, shkaf, oshxona...',
    storeStripLabel: 'Bepul o‘lchovchi chaqirish · Bo‘lib to‘lash mavjud',
    storeCtaLabel: '+ Buyurtma',
  },
  'obuna-vip': {
    badge: 'Yopiq VIP Klub',
    searchPlaceholder: 'Tarif qidirish...',
    storeStripLabel: 'To‘lovdan keyin yopiq kanal havolasi avtomatik beriladi',
    storeCtaLabel: 'A’zo bo‘lish',
  },
  'konkurs-referal': {
    badge: 'Konkurs & Sovrinlar',
    searchPlaceholder: 'Chipta yoki paket...',
    storeStripLabel: 'Har bir taklif etilgan do‘st uchun bonus ball!',
    storeCtaLabel: 'Ishtirok etish',
  },
  stomatologiya: {
    badge: 'Stomatologiya & Qabul',
    branchHeading: '1. Shifokorni tanlang',
    branches: ['Dr. Sardor (Terapevt)', 'Dr. Malika (Ortodont)', 'Dr. Aziz (Implant)'],
    slots: ['09:00', '10:30', '12:00', '14:30', '16:00', '17:30'],
    bookingCta: 'Qabulga yozilish',
    bookingTabLabel: 'Qabul',
    bookingConfirmTitle: 'Shifokor qabuli tasdiqlandi!',
  },
  'gozallik-saloni': {
    badge: 'Salon & Barbershop',
    branchHeading: '1. Usta / yo‘nalish',
    branches: ['Barbershop VIP', 'Stilist & Bo‘yoq', 'Manikyur & SPA'],
    slots: ['10:00', '11:30', '13:30', '15:00', '17:00', '19:00', '20:30'],
    bookingCta: 'Ustaga yozilish',
    bookingTabLabel: 'Usta vaqt',
    bookingConfirmTitle: 'Ustaga yozilish tasdiqlandi!',
  },
  'avto-servis': {
    badge: 'Avto Servis & Deteyling',
    branchHeading: '1. Boks / xizmat turi',
    branches: ['Yuvish boxi #1', 'Kompyuter diagnostika', 'Shinomontaj'],
    slots: ['09:00', '10:00', '11:30', '14:00', '16:00', '18:00'],
    bookingCta: 'Navbat olish',
    bookingTabLabel: 'Navbat',
    bookingConfirmTitle: 'Avto-servis navbati tayyor!',
  },
  'mehmonxona-dacha': {
    badge: 'Dacha & Dam olish',
    branchHeading: '1. Hudud / joylashuv',
    branches: ['Chorvoq (basseyn)', 'Chimyon (tog‘)', 'Amirsoy (luks)'],
    slots: ['12:00 kirish', '14:00 kirish', '16:00 kirish', '18:00 kirish'],
    bookingCta: 'Sana band qilish',
    bookingTabLabel: 'Bron',
    bookingConfirmTitle: 'Dacha / xona band qilindi!',
  },
  'laboratoriya-tahlil': {
    badge: 'Laboratoriya & Check-up',
    branchHeading: '1. Topshirish usuli',
    branches: ['Markaziy lab.', 'Uyga hamshira', 'Ekspress 2 soat'],
    slots: ['08:00', '08:30', '09:30', '11:00', '13:00', '15:00'],
    bookingCta: 'Tahlilga yozilish',
    bookingTabLabel: 'Tahlil',
    bookingConfirmTitle: 'Tahlil vaqti tasdiqlandi!',
  },
  'tadbir-chipta': {
    badge: 'Tadbir & QR Chipta',
    branchHeading: '1. Sektor / joy turi',
    branches: ['VIP old qator', 'Standart zona', 'Onlayn translyatsiya'],
    slots: ['14:00 kirish', '16:00 asosiy', '18:30 netvorking'],
    bookingCta: 'Chipta olish',
    bookingTabLabel: 'Chiptalar',
    bookingConfirmTitle: 'QR chiptangiz tayyor!',
  },
  'fitnes-klub': {
    badge: 'Fitnes & Sportzal',
    branchHeading: '1. Zal / mashg‘ulot',
    branches: ['Trenajyor zali', 'Basseyn & Sauna', 'Guruh mashg‘ulot'],
    slots: ['07:00', '09:00', '12:00', '17:30', '19:00', '20:30'],
    bookingCta: 'Sinovga yozilish',
    bookingTabLabel: 'Mashg‘ulot',
    bookingConfirmTitle: 'Zal tashrifi tasdiqlandi!',
  },
  'sayohat-agentligi': {
    badge: 'Turizm & Aviabilet',
    branchHeading: '1. Yo‘nalishni tanlang',
    branches: ['Dubay', 'Turkiya (Antalya)', 'Umra safari', 'Misr'],
    slots: ['10:00 ofis', '12:00 qo‘ng‘iroq', '15:00 Telegram', '18:00 ofis'],
    bookingCta: 'Tur so‘rash',
    bookingTabLabel: 'Bron',
    bookingConfirmTitle: 'Tur bo‘yicha ariza qabul qilindi!',
  },
  'kochmas-mulk': {
    badge: 'Ko‘chmas Mulk & Ipoteka',
    branchHeading: '1. Ko‘rish shakli',
    branches: ['Shaxsiy ko‘rik', 'Video-ekskursiya', 'Ipoteka maslahat'],
    slots: ['10:00', '12:00', '14:30', '16:30', '18:30'],
    bookingCta: 'Ko‘rishga yozilish',
    bookingTabLabel: 'Ko‘rik',
    bookingConfirmTitle: 'Uy ko‘rigi belgilandi!',
  },
  'hr-vakansiya': {
    badge: 'HR & Vakansiyalar',
    branchHeading: '1. Suhbat shakli',
    branches: ['Onlayn (Zoom/TG)', 'Toshkent ofis', 'Texnik topshiriq'],
    slots: ['10:00', '11:30', '14:00', '16:00', '17:30'],
    bookingCta: 'Suhbatga yozilish',
    bookingTabLabel: 'Suhbat',
    bookingConfirmTitle: 'Suhbat vaqti tasdiqlandi!',
  },
  'qollab-quvvatlash': {
    badge: 'SLA Texnik Yordam',
    branchHeading: '1. Murojaat mavzusi',
    branches: ['Texnik muammo', 'To‘lov & chek', 'Hamkorlik'],
    slots: ['15 daq ichida', '1 soat ichida', 'Bugun 18:00 gacha'],
    bookingCta: 'Tiket ochish',
    bookingTabLabel: 'Tiket',
    bookingConfirmTitle: 'Murojaatingiz qabul qilindi!',
  },
  'kuryer-pochta': {
    badge: 'Express Kuryer',
    branchHeading: '1. Hudud / yo‘nalish',
    branches: ['Toshkent ichida', 'Samarqand', 'Buxoro / Vodiy'],
    slots: ['Hozir (60 daq)', '12:00–14:00', '15:00–18:00', '18:00–21:00'],
    bookingCta: 'Kuryer chaqirish',
    bookingTabLabel: 'Chaqirish',
    bookingConfirmTitle: 'Kuryer buyurtmasi tasdiqlandi!',
  },
  'avto-salon': {
    badge: 'Avto Salon & Nasiya',
    branchHeading: '1. Xizmat turi',
    branches: ['Test-drayv', 'Nasiya / kredit', 'Trade-in baholash'],
    slots: ['10:00', '12:00', '14:00', '16:00', '18:00'],
    bookingCta: 'Test-drayv bron',
    bookingTabLabel: 'Test-drayv',
    bookingConfirmTitle: 'Avto-salon uchrashuvi tasdiqlandi!',
  },
  'onlayn-kurs': {
    badge: 'Onlayn Kurslar',
    quiz: [
      {
        q: 'Yangi ko‘nikmani tez o‘zlashtirish uchun qaysi usul eng samarali?',
        options: ['Faqat video ko‘rish', 'Har kuni amaliy loyiha qilish', 'Oyiga 1 marta takrorlash', 'Konspekt yodlash'],
        correct: 1,
      },
      {
        q: 'Onlayn kursda natijaga chiqish uchun ideal dars davomiyligi qancha?',
        options: ['5 soat tanaffussiz', '25–45 daqiqalik modullar', 'Faqat matnli fayllar', 'Tanaffussiz marafon'],
        correct: 1,
      },
    ],
  },
  'oquv-markazi': {
    badge: 'O‘quv Markazi · IELTS / IT',
    quiz: [
      {
        q: 'IELTS imtihonida nechta asosiy bo‘lim (skill) baholanadi?',
        options: ['2 ta', '3 ta', '4 ta (L, R, W, S)', '5 ta'],
        correct: 2,
      },
      {
        q: 'Ingliz tili darajasini aniqlash uchun qaysi testdan boshlanadi?',
        options: ['Placement test', 'Final exam', 'Diploma', 'Interview only'],
        correct: 0,
      },
    ],
  },
  'viktorina-test': {
    badge: 'Viktorina & Reyting',
    quiz: [
      {
        q: 'O‘zbekiston poytaxti qaysi shahar?',
        options: ['Samarqand', 'Toshkent', 'Buxoro', 'Xiva'],
        correct: 1,
      },
      {
        q: '1 gigabayt (GB) nechta megabaytga (MB) teng?',
        options: ['512 MB', '1000 MB', '1024 MB', '2048 MB'],
        correct: 2,
      },
      {
        q: 'Telegram Mini App asosan qayerda ochiladi?',
        options: ['Faqat Windowsda', 'To‘g‘ridan-to‘g‘ri Telegram ichida', 'Faqat SMS orqali', 'Faqat Bluetoothda'],
        correct: 1,
      },
    ],
  },
  'milliy-sertifikat-bot': {
    badge: 'Milliy Sertifikat · DTM',
    quiz: [
      {
        q: 'Milliy Sertifikatda A+ daraja olish uchun necha balldan yuqori to‘plash kerak?',
        options: ['50+ ball', '60+ ball', '70+ ball', '85+ ball'],
        correct: 2,
      },
      {
        q: 'Qaysi darajadagi sertifikat DTM imtihonida maksimal ball imtiyozini beradi?',
        options: ['C+', 'B', 'B+ va undan yuqori', 'Faqat A+'],
        correct: 2,
      },
      {
        q: 'Ona tili va adabiyot imtihonida testdan tashqari qaysi yozma ish baholanadi?',
        options: ['Tarjima', 'Esse', 'Xat yozish', 'Diktant'],
        correct: 1,
      },
    ],
  },
  'sartarosh-navbat-bot': {
    badge: 'Barbershop · Jonli Navbat',
    branchHeading: '1. Ustani tanlang',
    branches: ['Jasur (Top Barber)', 'Bobur (Soqol & Fade)', 'Aziz (Klassik)'],
    slots: ['09:30', '11:00', '12:30', '14:30', '16:00', '18:00', '20:00'],
    bookingCta: 'Navbat olish',
    bookingTabLabel: 'Navbat',
    bookingConfirmTitle: 'Barber navbatingiz tayyor!',
  },
  'taxi-bot': {
    badge: 'Tezkor Taxi · 24/7',
    branchHeading: '1. Mashina klassi / turi',
    branches: ['Standart (Cobalt/Gentra)', 'Komfort (Tracker/Malibu)', 'Pochta / Paket'],
    slots: ['Hozir (10 daq)', '09:00', '12:00', '15:00', '18:00', '21:00'],
    bookingCta: 'Taksi chaqirish',
    bookingTabLabel: 'Chaqirish',
    bookingConfirmTitle: 'Haydovchi biriktirilmoqda!',
  },
  'aloqa-bot': {
    badge: 'Admin Aloqa & Tiket',
    branchHeading: '1. Murojaat turi',
    branches: ['Savol / Maslahat', 'Anonim taklif', 'Reklama & Hamkorlik'],
    slots: ['15 daq ichida', '1 soat ichida', 'Bugun 18:00 gacha'],
    bookingCta: 'Xabar yuborish',
    bookingTabLabel: 'Murojaat',
    bookingConfirmTitle: 'Murojaatingiz adminga yuborildi!',
  },
  'mafia-bot': {
    badge: 'Mafia Arena · 5 ta Rejim',
    branchHeading: '1. O‘yin rejimi / stolni tanlang',
    branches: ['Klasik (10 kishi)', 'Tezkor 5-daq Blitz', 'Tungi Bo‘ri', 'Sirli Rollar VIP', 'Juma Turniri'],
    slots: ['18:00', '19:30', '21:00', '22:30'],
    bookingCta: 'Stolga qo‘shilish',
    bookingTabLabel: 'Stollar',
    bookingConfirmTitle: 'Mafia stoliga ro‘yxatdan o‘tdingiz!',
  },
  'musiqa-bot': {
    badge: '0% Reklama · HD Audio',
    searchPlaceholder: 'Qo‘shiq, ijrochi yoki janr...',
  },
  'donat-shop-bot': {
    badge: 'O‘yin Donat Do‘koni',
    searchPlaceholder: 'PUBG UC, Almaz, Stars, Steam...',
    storeStripLabel: 'Parolsiz, faqat ID orqali · 2–5 daqiqada tushadi',
    storeCtaLabel: '+ Savatga',
  },
  'menu-bot': {
    badge: 'Universal Biznes Menyu',
    searchPlaceholder: 'Xizmat yoki paket qidirish...',
    storeStripLabel: 'Barcha xizmatlar, narxlar va filiallar bir joyda',
    storeCtaLabel: '+ Tanlash',
  },
  'anime-bot': {
    badge: 'Anime · O‘zbek Dub',
    searchPlaceholder: 'Anime nomi, janr yoki kod...',
  },
  'drama-bot': {
    badge: 'K-Drama & Seriallar',
    searchPlaceholder: 'Drama nomi, qism yoki kod...',
  },
};

const DEFAULT_QUIZ: QuizQuestion[] = [
  {
    q: 'Muvaffaqiyatli o‘rganish uchun kuniga eng kamida necha daqiqa amaliyot tavsiya etiladi?',
    options: ['5 daqiqa', '25–30 daqiqa', 'Haftada 1 marta', 'Faqat imtihon kuni'],
    correct: 1,
  },
  {
    q: 'Telegram Mini App orqali mijozlar buyurtmani qayerda yakunlashi mumkin?',
    options: ['Faqat ofisda', 'Telefon qo‘ng‘irog‘ida', 'To‘g‘ridan-to‘g‘ri Telegram ichida', 'Pochta orqali'],
    correct: 2,
  },
];

// Deterministic clean SVG QR-style pattern (no external deps, zero innerHTML)
function DigitalQrMatrix({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    const grid: boolean[] = [];
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    const size = 9;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const corner =
          (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
        if (corner) {
          const inner = (r === 1 && c === 1) || (r === 1 && c === size - 2) || (r === size - 2 && c === 1);
          const edge =
            r === 0 || r === 2 || c === 0 || c === 2 ||
            r === size - 1 || r === size - 3 || c === size - 1 || c === size - 3;
          grid.push(inner || edge);
        } else {
          hash = (hash * 1664525 + 1013904223) >>> 0;
          grid.push((hash & 3) !== 0);
        }
      }
    }
    return grid;
  }, [seed]);

  return (
    <div className="inline-grid grid-cols-9 gap-[3px] p-3 rounded-2xl bg-white shadow-inner border border-slate-200">
      {cells.map((on, i) => (
        <div
          key={i}
          className={`w-3 h-3 rounded-[2px] ${on ? 'bg-slate-950' : 'bg-slate-100'}`}
        />
      ))}
    </div>
  );
}

function getMiniAppIdeas(mode: MiniAppMode): Array<{ title: string; tip: string }> {
  switch (mode) {
    case 'cinema':
      return [
        { title: 'Kino kodi + trailer', tip: 'Har bir film kartasida kod va qisqa treyler bo‘lsa, tomoshabinlar tezroq tanlaydi.' },
        { title: 'VIP premyera bo‘limi', tip: 'Yangi 4K filmlarni alohida VIP bo‘limga qo‘yib, oylik obunadan barqaror daromad oling.' },
        { title: 'Saqlanganlar ro‘yxati', tip: 'Foydalanuvchi yoqtirgan filmlarini saqlab, keyin qaytib kelib tomosha qiladi.' },
      ];
    case 'music':
      return [
        { title: 'Sevimli pleylistlar', tip: 'Kayfiyat bo‘yicha tayyor to‘plamlar (Yo‘lda, Sport, Tungi) tinglash vaqtini 2x oshiradi.' },
        { title: 'Tezkor qidiruv + matn', tip: 'Ijrochi yoki qo‘shiq satri bo‘yicha darhol topish foydalanuvchini botda ushlab qoladi.' },
        { title: 'Reklamasiz Premium', tip: 'Sifatli MP3 va cheksiz yuklab olish uchun arzon oylik obuna qo‘shing.' },
      ];
    case 'smm':
      return [
        { title: 'Sinov paketi (boshlang‘ich)', tip: 'Arzon sinov xizmati mijozda ishonch uyg‘otadi va katta buyurtmalarga yo‘l ochadi.' },
        { title: 'Ommabop tarif belgisi', tip: 'Eng ko‘p sotiladigan xizmatni yuqorida ko‘rsatish buyurtma tanlashni tezlashtiradi.' },
        { title: 'Doimiy keshbek', tip: 'Har bir to‘ldirishdan 5% bonus berish mijozlarni raqobatchiga ketishdan saqlaydi.' },
      ];
    case 'budget':
      return [
        { title: 'Kunlik vazifa bonusi', tip: 'Har kuni kirgan foydalanuvchiga kichik mukofot berib, faollikni saqlang.' },
        { title: 'Jonli reyting jadvali', tip: 'TOP-10 ishtirokchilarga qo‘shimcha sovg‘a va’da qilish referal oqimini keskin oshiradi.' },
        { title: 'Shaffof yechish qoidalari', tip: 'Minimal summa va tekshiruv vaqtini aniq yozish ishonchni kuchaytiradi.' },
      ];
    case 'booking':
      return [
        { title: 'Tezkor vaqt tanlash', tip: 'Mijoz bo‘sh soatni 2 bosishda band qilsa, qo‘ng‘iroq qilishga hojat qolmaydi.' },
        { title: 'QR talon / eslatma', tip: 'Bron tasdiqlangach avtomatik talon va 1 soat oldin eslatma yuboring.' },
        { title: 'Mutaxassis kartalari', tip: 'Usta yoki shifokor reytingini ko‘rsatish mijoz ishonchini sezilarli oshiradi.' },
      ];
    case 'edu':
      return [
        { title: 'Bepul 1-dars', tip: 'Dastlabki darsni ochiq qoldirish kurs sotilishini 2 baravargacha oshiradi.' },
        { title: 'Sertifikat maqsadi', tip: 'Progress ko‘rsatkichi o‘quvchini kursni oxirigacha bitirishga undaydi.' },
        { title: 'Chegirmali to‘plamlar', tip: 'Bir nechta modulni birga xarid qilganga maxsus promokod bering.' },
      ];
    default:
      return [
        { title: 'Bepul yetkazish maqsadi', tip: 'Savatchadagi progress satri mijozlarni yana 1 ta mahsulot qo‘shishga undaydi.' },
        { title: '1-bosishda promokod', tip: 'Faol chegirma kodini savatchada bosiladigan tugma sifatida ko‘rsating.' },
        { title: 'Qayta xarid keshbeki', tip: 'Har bir buyurtmadan bonus qaytarish mijozni doimiy xaridorga aylantiradi.' },
      ];
  }
}

export function BotMiniAppView({
  bot,
  onOrderPlaced,
  onBackToChat,
  isPreviewOnly = false,
  className = '',
}: BotMiniAppViewProps) {
  const mode = useMemo(() => detectMode(bot), [bot]);
  const currency = bot.payments?.currency === 'USD' ? 'USD' : 'UZS';
  const availableItems = useMemo(() => (Array.isArray(bot.items) ? bot.items : []).filter((i) => i.inStock !== false), [bot.items]);

  const moviePool = useMemo(() => {
    const explicit = availableItems.filter((i) => i.mediaType === 'movie' || Boolean(i.movieCode));
    return explicit.length > 0 ? explicit : availableItems;
  }, [availableItems]);

  const vipPool = useMemo(
    () => availableItems.filter((i) => i.mediaType !== 'movie' && !i.movieCode && i.price > 0),
    [availableItems],
  );

  const categories = useMemo(() => {
    const source = mode === 'cinema' ? moviePool : availableItems;
    const unique = Array.from(new Set(source.map((i) => i.category).filter(Boolean)));
    return ['Barchasi', ...unique];
  }, [availableItems, moviePool, mode]);

  const enabledPayments = useMemo(() => {
    const providers = Array.isArray(bot.payments?.providers) ? bot.payments.providers : [];
    const list: PaymentMethod[] = providers
      .filter((p) => p?.enabled)
      .map((p) => p.id);
    if (bot.payments?.cashEnabled) list.push('cash');
    return list.length > 0 ? list : (['cash'] as PaymentMethod[]);
  }, [bot.payments]);

  // Core shared navigation & state
  const [innerTab, setInnerTab] = useState<InnerTab>('home');
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Barchasi');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showIdeas, setShowIdeas] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const miniAppIdeas = useMemo(() => getMiniAppIdeas(mode), [mode]);
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoMsg, setPromoMsg] = useState('');
  const [phone, setPhone] = useState('+998 90 123 45 67');
  const [selectedPay, setSelectedPay] = useState<PaymentMethod>(enabledPayments[0]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<LocalHistoryItem | null>(null);
  const [history, setHistory] = useState<LocalHistoryItem[]>([]);
  const [toast, setToast] = useState('');

  // Cinema mode state
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [activeMovie, setActiveMovie] = useState<(typeof availableItems)[number] | null>(null);
  const [cinemaFilter, setCinemaFilter] = useState<'all' | 'free' | 'vip' | '4k'>('all');
  const [watchProgress, setWatchProgress] = useState<Record<string, { pct: number; ep?: number }>>(() => {
    try {
      const raw = localStorage.getItem('botusta_cinema_progress_v1');
      return raw ? (JSON.parse(raw) as Record<string, { pct: number; ep?: number }>) : {};
    } catch {
      return {};
    }
  });
  const [movieRatings, setMovieRatings] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('botusta_cinema_ratings_v1');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  // SMM mode state
  const [smmPlatform, setSmmPlatform] = useState('Barchasi');
  const [smmSelectedId, setSmmSelectedId] = useState<string>(availableItems[0]?.id || '');
  const [smmQty, setSmmQty] = useState(1000);
  const [smmLink, setSmmLink] = useState('https://instagram.com/sizning_profil');

  // Open Budget / Reward / Giveaway mode state
  const rewardCfg = useMemo<RewardConfig>(() => {
    const tid = (bot.templateId || '').toLowerCase();
    return REWARD_PROFILES[tid] || DEFAULT_REWARD_CONFIG;
  }, [bot.templateId]);
  const [myVotes, setMyVotes] = useState(3);
  const [rewardBonusEarned, setRewardBonusEarned] = useState(0);
  const [rewardTargetInput, setRewardTargetInput] = useState('');
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});

  const tplProfile = useMemo<TemplateMiniAppProfile>(() => {
    const tid = (bot.templateId || '').toLowerCase();
    return {
      ...DEFAULT_BOOKING_PROFILE,
      ...(TEMPLATE_MINIAPP_PROFILES[tid] || {}),
    };
  }, [bot.templateId]);
  const upcomingDays = useMemo(() => buildUpcomingDays(), []);
  const quizList = tplProfile.quiz && tplProfile.quiz.length > 0 ? tplProfile.quiz : DEFAULT_QUIZ;

  // Booking mode state
  const [selectedServiceId, setSelectedServiceId] = useState<string>(availableItems[0]?.id || '');
  const [selectedDay, setSelectedDay] = useState(upcomingDays[0].id);
  const [selectedSlot, setSelectedSlot] = useState(tplProfile.slots[1] || tplProfile.slots[0]);
  const [selectedBranch, setSelectedBranch] = useState(tplProfile.branches[0]);

  // Education mode state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizPicked, setQuizPicked] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [enrolledIds, setEnrolledIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setInnerTab('home');
    setSearch('');
    setActiveCategory('Barchasi');
    setConfirmedOrder(null);
    setSelectedServiceId(availableItems[0]?.id || '');
    setSelectedDay(upcomingDays[0].id);
    setSelectedSlot(tplProfile.slots[1] || tplProfile.slots[0]);
    setSelectedBranch(tplProfile.branches[0]);
    setQuizIdx(0);
    setQuizPicked(null);
    setQuizScore(0);
    setSmmPlatform('Barchasi');
    setSmmSelectedId(availableItems[0]?.id || '');
    setActiveMovie(null);
    setCinemaFilter('all');
    setVotedIds({});
    setRewardBonusEarned(0);
    setRewardTargetInput('');
    // Reset only when switching template/bot identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot.templateId, bot.username]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 1800);
  };

  const copyCode = (code: string) => {
    hapticImpact('light');
    navigator.clipboard?.writeText(code).catch(() => {});
    flash(`Nusxalandi: ${code}`);
  };

  const toggleFavorite = (id: string) => {
    hapticImpact('light');
    setFavorites((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateWatchProgress = (movieId: string, pct: number, ep?: number) => {
    setWatchProgress((prev) => {
      const next = { ...prev, [movieId]: { pct: Math.min(100, Math.max(0, pct)), ep } };
      try {
        localStorage.setItem('botusta_cinema_progress_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const rateMovie = (movieId: string, stars: number) => {
    setMovieRatings((prev) => {
      const next = { ...prev, [movieId]: stars };
      try {
        localStorage.setItem('botusta_cinema_ratings_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    flash(`Bahoyingiz saqlandi: ${stars}/5 ⭐`);
  };

  const shareMovie = (movie: CinemaMovieItem, code: string) => {
    hapticImpact('light');
    const txt = `🎬 ${movie.name}${movie.year ? ` (${movie.year})` : ''} — Botda #${code} kodini yuborib HD sifatda ko‘ring!`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    flash(`Ulashish matni nusxalandi (#${code})`);
  };

  const continueWatching = useMemo(
    () =>
      moviePool
        .filter((m) => (watchProgress[m.id]?.pct || 0) > 0 && (watchProgress[m.id]?.pct || 0) < 100)
        .slice(0, 4),
    [moviePool, watchProgress],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = mode === 'cinema' ? moviePool : availableItems;
    return source.filter((item) => {
      if (mode === 'smm') {
        if (smmPlatform !== 'Barchasi' && detectPlatform(item) !== smmPlatform) return false;
      } else if (activeCategory !== 'Barchasi' && item.category !== activeCategory) {
        return false;
      }
      if (mode === 'cinema') {
        if (cinemaFilter === 'free' && item.isVip) return false;
        if (cinemaFilter === 'vip' && !item.isVip) return false;
        if (cinemaFilter === '4k' && !(item.quality || '').toUpperCase().includes('4K')) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.movieCode || '').toLowerCase().includes(q)
      );
    });
  }, [availableItems, moviePool, activeCategory, search, mode, smmPlatform, cinemaFilter]);

  // Cart calculations
  const cartEntries = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, q]) => q > 0)
        .map(([id, qty]) => {
          const item = availableItems.find((i) => i.id === id);
          return item ? { item, qty } : null;
        })
        .filter((x): x is { item: (typeof availableItems)[number]; qty: number } => Boolean(x)),
    [cart, availableItems],
  );

  const cartCount = cartEntries.reduce((s, e) => s + e.qty, 0);
  const subtotal = cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0);
  const discount = appliedPromo ? Math.min(appliedPromo.discount, subtotal) : 0;
  const freeFrom = bot.payments.freeDeliveryFrom || 0;
  const deliveryFee =
    subtotal === 0
      ? 0
      : freeFrom > 0 && subtotal >= freeFrom
      ? 0
      : bot.payments.deliveryFee || 0;
  const total = Math.max(0, subtotal - discount + deliveryFee);
  const cashbackValue =
    bot.marketing.cashbackPercent > 0
      ? Math.round(((subtotal - discount) * bot.marketing.cashbackPercent) / 100)
      : 0;
  const freeProgress = freeFrom > 0 ? Math.min(100, Math.round((subtotal / freeFrom) * 100)) : 100;

  const updateQty = (id: string, delta: number) => {
    hapticImpact('light');
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const applyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    const match = bot.marketing.promoCodes.find(
      (p) => p.enabled && p.code.toUpperCase() === code && (p.maxUses === 0 || p.usedCount < p.maxUses),
    );
    if (!match) {
      setAppliedPromo(null);
      setPromoMsg('Promokod topilmadi yoki muddati tugagan.');
      return;
    }
    const val =
      match.type === 'percent'
        ? Math.round((subtotal * match.value) / 100)
        : Math.min(match.value, subtotal);
    setAppliedPromo({ code: match.code.toUpperCase(), discount: val });
    setPromoMsg(`${match.code.toUpperCase()} qo‘llandi (-${formatUZS(val, currency)})`);
    hapticSuccess();
  };

  const [submitError, setSubmitError] = useState<string | null>(null);

  const submitCustomOrder = async (
    payload: SimOrderPayload,
    extra?: { slot?: string; branch?: string },
  ) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      if (onOrderPlaced) {
        await onOrderPlaced(payload);
      }
      const orderNum = isPreviewOnly
        ? `DEMO-${Math.floor(1000 + Math.random() * 8999)}`
        : `MA-${Math.floor(1000 + Math.random() * 8999)}`;
      const calcTotal = Math.max(0, payload.subtotal - payload.discount + payload.deliveryFee);
      const record: LocalHistoryItem = {
        number: orderNum,
        summary: payload.itemsSummary,
        total: calcTotal,
        method: isPreviewOnly
          ? `Test rejimi (demo) · ${PAYMENT_PROVIDERS_META[payload.paymentMethod]?.name || payload.paymentMethod}`
          : PAYMENT_PROVIDERS_META[payload.paymentMethod]?.name || payload.paymentMethod,
        dateLabel: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }),
        slot: extra?.slot,
        branch: extra?.branch,
      };
      setHistory((prev) => [record, ...prev]);
      setConfirmedOrder(record);
      setCart({});
      setDrawerOpen(false);
      hapticSuccess();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Buyurtmani serverga saqlab bo‘lmadi. Qaytadan urinib ko‘ring.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStoreCheckout = async () => {
    if (cartEntries.length === 0) return;
    await submitCustomOrder({
      itemsSummary: cartEntries.map((e) => `${e.item.emoji} ${e.item.name} ×${e.qty}`).join(', '),
      itemCount: cartCount,
      subtotal,
      discount,
      deliveryFee,
      promoCode: appliedPromo?.code || '',
      paymentMethod: selectedPay,
      customerPhone: phone.trim() || '+998 90 123 45 67',
    });
  };

  // SMM calculation
  const smmItem =
    availableItems.find((i) => i.id === smmSelectedId) || filteredItems[0] || availableItems[0];
  const smmTotalPrice = smmItem ? Math.round((smmItem.price * smmQty) / 1000) : 0;

  // Booking selection
  const bookingService =
    availableItems.find((i) => i.id === selectedServiceId) || availableItems[0];

  // Cinema VIP unlock
  const vipItem =
    vipPool.find((i) => i.name.toLowerCase().includes('vip')) ||
    vipPool[0] ||
    availableItems.find((i) => i.name.toLowerCase().includes('vip') || i.price > 0);
  const favoriteItems = moviePool.filter((i) => favorites[i.id]);

  // Budget / Reward calculations
  const isCustomReward = rewardCfg !== DEFAULT_REWARD_CONFIG;
  const rewardPerVote = bot.marketing.referralBonus > 0 ? bot.marketing.referralBonus : 5000;
  const totalBudgetEarned = isCustomReward
    ? rewardCfg.baseBalance + rewardBonusEarned
    : myVotes * rewardPerVote;
  const budgetGoal = rewardCfg.goalTarget;
  const budgetCurrent = isCustomReward ? totalBudgetEarned : rewardCfg.goalStart + myVotes;
  const budgetPct = Math.min(100, Math.round((budgetCurrent / Math.max(1, budgetGoal)) * 100));

  const cinemaNoun =
    bot.templateId === 'anime-bot'
      ? { tab: 'Animelar', savedTitle: 'Saqlangan animelar', emptySaved: 'Yurakcha belgisini bosib yoqqan animelaringizni saqlang.', search: 'Anime nomi, janr yoki kod...' }
      : bot.templateId === 'drama-bot'
      ? { tab: 'Dramalar', savedTitle: 'Saqlangan dramalar', emptySaved: 'Yurakcha belgisini bosib yoqqan dramalaringizni saqlang.', search: 'Drama nomi, qism yoki kod...' }
      : { tab: 'Kinolar', savedTitle: 'Saqlangan kinolar', emptySaved: 'Yurakcha belgisini bosib yoqqan kinolaringizni shu yerga saqlang.', search: 'Kino nomi, janr yoki kod...' };

  // Tab configuration per mode
  const navTabs = useMemo<Array<{ id: InnerTab; label: string; icon: typeof Home; badge?: number }>>(() => {
    if (mode === 'music') {
      const musicFavCount = availableItems.filter((i) => i.price === 0 && favorites[i.id]).length;
      return [
        { id: 'home' as const, label: 'Chart', icon: Music },
        { id: 'secondary' as const, label: 'Sevimli', icon: Heart, badge: musicFavCount },
        { id: 'account' as const, label: 'VIP', icon: Crown },
      ];
    }
    if (mode === 'cinema') {
      return [
        { id: 'home' as const, label: cinemaNoun.tab, icon: Film },
        { id: 'secondary' as const, label: 'Saqlangan', icon: Heart, badge: favoriteItems.length },
        { id: 'account' as const, label: 'Profil', icon: User },
      ];
    }
    if (mode === 'smm') {
      return [
        { id: 'home' as const, label: 'Xizmatlar', icon: TrendingUp },
        { id: 'secondary' as const, label: 'Hisob', icon: Wallet },
        { id: 'account' as const, label: 'Buyurtma', icon: Bookmark, badge: history.length },
      ];
    }
    if (mode === 'budget') {
      return [
        { id: 'home' as const, label: rewardCfg.homeTab, icon: ThumbsUp },
        { id: 'secondary' as const, label: rewardCfg.rankTab, icon: Trophy },
        { id: 'account' as const, label: rewardCfg.accountTab, icon: Wallet },
      ];
    }
    if (mode === 'booking') {
      return [
        { id: 'home' as const, label: 'Xizmatlar', icon: LayoutGrid },
        { id: 'secondary' as const, label: tplProfile.bookingTabLabel, icon: Calendar },
        { id: 'account' as const, label: 'Talonlar', icon: QrCode, badge: history.length },
      ];
    }
    if (mode === 'edu') {
      return [
        { id: 'home' as const, label: 'Kurslar', icon: BookOpen },
        { id: 'secondary' as const, label: 'Mini Test', icon: HelpCircle },
        { id: 'account' as const, label: 'Natija', icon: GraduationCap },
      ];
    }
    return [
      { id: 'home' as const, label: 'Asosiy', icon: Home },
      { id: 'secondary' as const, label: 'Katalog', icon: LayoutGrid },
      { id: 'account' as const, label: 'Savatcha', icon: ShoppingBag, badge: cartCount },
    ];
  }, [mode, availableItems, favorites, favoriteItems.length, history.length, cartCount, tplProfile.bookingTabLabel, cinemaNoun.tab, rewardCfg]);

  const modeBadgeLabel: Record<MiniAppMode, string> = {
    music: '0% Reklama · HD Audio',
    cinema: TEMPLATE_MINIAPP_PROFILES[(bot.templateId || '').toLowerCase()]?.badge || 'HD / 4K Kinoteatr',
    smm: 'SMM Panel',
    budget: rewardCfg.badge,
    booking: tplProfile.badge,
    edu: tplProfile.badge,
    store: TEMPLATE_MINIAPP_PROFILES[(bot.templateId || '').toLowerCase()]?.badge || bot.category || 'Mini Do‘kon',
  };

  const renderHeroBanner = (ctaLabel?: string, onCta?: () => void) => (
    <div className="relative rounded-2xl overflow-hidden border border-slate-900/[0.08] dark:border-white/[0.12] bg-gradient-to-br from-[#0A1324] via-[#0F1F38] to-[#081526] text-white min-h-[126px] flex flex-col justify-end">
      {bot.coverImage ? (
        <SafeImage
          src={bot.coverImage}
          alt={bot.name}
          fallbackLabel={bot.avatarEmoji}
          accentColor={bot.accentColor}
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
      ) : null}
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-[#06090F]/55 to-[#06090F]/15"
        aria-hidden="true"
      />
      <div className="relative p-3.5 flex items-end justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#081220] border border-white/15 text-[10px] font-mono text-sky-200">
            <Sparkles className="w-2.5 h-2.5" />
            {modeBadgeLabel[mode]}
          </div>
          <h3 className="font-display text-base font-bold leading-tight truncate">{bot.name}</h3>
          <p className="text-[11px] text-slate-200/90 line-clamp-2 leading-snug">
            {bot.description || 'Telegram ichida tezkor, qulay va zamonaviy Mini Ilova.'}
          </p>
        </div>
        {ctaLabel && onCta ? (
          <button
            type="button"
            onClick={onCta}
            className="shrink-0 px-3 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-bold transition-colors whitespace-nowrap active:scale-95"
          >
            {ctaLabel}
          </button>
        ) : bot.marketing.cashbackPercent > 0 ? (
          <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/35 text-center">
            <div className="text-xs font-mono font-bold text-emerald-200">+{bot.marketing.cashbackPercent}%</div>
            <div className="text-[9.5px] text-emerald-100/90">keshbek</div>
          </div>
        ) : null}
      </div>
    </div>
  );

  const renderConfirmedCard = (item: LocalHistoryItem) => (
    <div className="rounded-2xl bg-white dark:bg-[#0D1524] border border-emerald-500/30 p-5 text-center space-y-3 my-3">
      <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
        <CheckCircle2 className="w-6 h-6" />
      </div>
      <div>
        <div className="text-base font-display font-bold text-slate-950 dark:text-white">
          {mode === 'booking'
            ? tplProfile.bookingConfirmTitle
            : mode === 'budget'
            ? 'So‘rov qabul qilindi!'
            : mode === 'edu'
            ? 'Kursga yozildingiz!'
            : 'Buyurtma rasmiylashtirildi!'}
        </div>
        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
          #{item.number} · {item.method}
        </div>
      </div>

      {mode === 'booking' && (
        <div className="space-y-2 py-1">
          <DigitalQrMatrix seed={`${bot.username}-${item.number}-${item.slot || ''}`} />
          <div className="text-[11px] text-slate-500 dark:text-slate-300 flex items-center justify-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-sky-400" />
              {item.slot}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-sky-400" />
              {item.branch}
            </span>
          </div>
        </div>
      )}

      <div className="text-lg font-mono font-bold text-[#0284C7] dark:text-sky-400 tabular-nums">
        {formatUZS(item.total, currency)}
      </div>

      {isPreviewOnly && (
        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
          Test rejimi (demo) — bu buyurtma haqiqiy emas. Botni yaratsangiz buyurtmalar server bazasiga saqlanadi.
        </p>
      )}

      <div className="flex items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            setConfirmedOrder(null);
            if (mode === 'booking') setInnerTab('account');
          }}
          className="px-4 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
        >
          {mode === 'booking' ? 'Talonni ko‘rish' : 'Davom etish'}
        </button>
        {onBackToChat && (
          <button
            type="button"
            onClick={onBackToChat}
            className="px-4 py-2 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] text-xs font-medium"
          >
            Chatga qaytish
          </button>
        )}
      </div>
    </div>
  );

  const renderStoreGrid = () => (
    <>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tplProfile.searchPlaceholder || 'Katalogdan qidirish...'}
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.09] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
        />
      </div>

      {categories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeCategory === cat
                  ? 'ft-btn-primary font-semibold'
                  : 'bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-6 text-center text-xs text-slate-500">
          Katalogda mos element topilmadi.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {filteredItems.map((item) => {
            const qty = cart[item.id] || 0;
            const hasDiscount = item.oldPrice > item.price && item.price > 0;
            const pct = hasDiscount
              ? Math.round(((item.oldPrice - item.price) / item.oldPrice) * 100)
              : 0;
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-[#080E18] overflow-hidden">
                    <SafeImage
                      src={resolveProductImage(item as { name: string; description?: string; category?: string; imageUrl?: string }, bot.templateId, bot.category)}
                      alt={item.name}
                      fallbackLabel={item.emoji || '📦'}
                      accentColor={bot.accentColor}
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
                    {hasDiscount && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-600/92 text-white text-[10px] font-mono font-semibold shadow-sm">
                        <Flame className="w-2.5 h-2.5" />-{pct}%
                      </span>
                    )}
                    <span className="absolute bottom-1.5 left-2 text-sm leading-none drop-shadow">
                      {item.emoji || '📦'}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1">
                    <div className="text-xs font-semibold text-slate-950 dark:text-white line-clamp-2 leading-snug">
                      {item.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {item.description}
                    </div>
                  </div>
                </div>

                <div className="px-2.5 pb-2.5 pt-1.5 space-y-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                  <div className="leading-tight">
                    {hasDiscount && (
                      <div className="text-[10px] font-mono line-through text-slate-400 tabular-nums">
                        {formatUZS(item.oldPrice, currency)}
                      </div>
                    )}
                    <div className="text-xs font-mono font-bold text-[#0284C7] dark:text-sky-400 tabular-nums">
                      {item.price > 0 ? formatUZS(item.price, currency) : 'Bepul'}
                    </div>
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="w-full py-1.5 rounded-xl bg-slate-900/[0.05] hover:bg-[#0284C7] hover:text-white dark:bg-white/[0.07] dark:hover:bg-sky-500 text-slate-800 dark:text-slate-100 text-[11px] font-semibold transition-colors"
                    >
                      {tplProfile.storeCtaLabel || '+ Tanlash'}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between bg-sky-500/12 dark:bg-sky-400/15 rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, -1)}
                        className="w-6 h-6 rounded-lg bg-white dark:bg-[#0D1524] flex items-center justify-center text-slate-700 dark:text-slate-200"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-mono font-bold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, 1)}
                        className="w-6 h-6 rounded-lg bg-[#0284C7] dark:bg-sky-400 text-white dark:text-slate-950 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const renderProfileHistory = () => (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 flex items-center gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center text-lg text-white shrink-0"
          style={{ backgroundColor: bot.accentColor || '#0284C7' }}
        >
          {bot.avatarEmoji || '👤'}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
            Telegram Foydalanuvchi
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {phone} · {history.length} ta buyurtma
          </div>
        </div>
      </div>

      {/* Category-tailored Premium Tariffs (Start / Pro / VIP) & Monetization Ideas */}
      <PremiumTariffsCard
        mode={mode}
        botCategory={bot.templateId || bot.category || ''}
        botName={bot.name}
        currency={currency}
        onSelectPlan={(plan, billing, finalPrice) => {
          void submitCustomOrder({
            itemsSummary: `👑 ${plan.name} tarifi (${billing === 'yearly' ? 'Yillik' : 'Oylik'}) — ${bot.name}`,
            itemCount: 1,
            subtotal: finalPrice,
            discount: 0,
            deliveryFee: 0,
            promoCode: '',
            paymentMethod: selectedPay,
            customerPhone: phone,
          });
        }}
      />

      {history.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Hali buyurtmalar yo‘q. Mini Ilova ichidan sinov buyurtma bering!
        </div>
      ) : (
        <div className="space-y-2">
          {history.map((h) => (
            <div
              key={h.number}
              className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-bold text-[#0284C7] dark:text-sky-400">
                  #{h.number}
                </span>
                <span className="text-[10.5px] text-slate-400">{h.dateLabel}</span>
              </div>
              <div className="text-[11.5px] text-slate-700 dark:text-slate-200 line-clamp-2">
                {h.summary}
              </div>
              {mode === 'booking' && (
                <div className="flex items-center gap-3 text-[10.5px] text-emerald-600 dark:text-emerald-400">
                  <span>{h.slot}</span>
                  <span>· {h.branch}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-slate-900/[0.06] dark:border-white/[0.06] text-xs">
                <span className="text-[10.5px] text-slate-500">{h.method}</span>
                <span className="font-mono font-bold tabular-nums">{formatUZS(h.total, currency)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderQuiz = () => {
    const q = quizList[quizIdx % quizList.length];
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
          <span>SAVOL {quizIdx + 1} / {quizList.length}</span>
          <span>Ball: {quizScore}</span>
        </div>
        <div className="text-xs font-semibold text-slate-950 dark:text-white leading-relaxed">
          {q.q}
        </div>
        <div className="space-y-2">
          {q.options.map((opt, idx) => {
            const picked = quizPicked === idx;
            const isRight = idx === q.correct;
            let cls =
              'bg-slate-50 dark:bg-[#070C15] border-slate-900/[0.08] dark:border-white/[0.08] text-slate-700 dark:text-slate-200';
            if (quizPicked !== null) {
              if (isRight) {
                cls = 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300';
              } else if (picked) {
                cls = 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300';
              }
            }
            return (
              <button
                key={opt}
                type="button"
                disabled={quizPicked !== null}
                onClick={() => {
                  setQuizPicked(idx);
                  if (idx === q.correct) {
                    setQuizScore((s) => s + 10);
                    hapticSuccess();
                  } else {
                    hapticImpact('light');
                  }
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${cls}`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {quizPicked !== null && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {quizPicked === q.correct ? 'To‘g‘ri javob! +10 ball' : 'Keyingisida omad!'}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuizPicked(null);
                setQuizIdx((i) => (i + 1) % quizList.length);
              }}
              className="px-3 py-1.5 rounded-lg ft-btn-primary text-[11px] font-semibold"
            >
              Keyingi savol
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`relative flex flex-col h-full min-h-0 bg-[#F5F0E6] dark:bg-[#09080E] text-[#1C1610] dark:text-[#F4EFE4] overflow-hidden ${className}`}
    >
      {submitError && (
        <div
          role="alert"
          className="shrink-0 mx-3 mt-2 rounded-xl bg-rose-500/12 border border-rose-500/35 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300"
        >
          <span className="min-w-0 truncate">{submitError}</span>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            aria-label="Yopish"
            className="p-1 rounded-lg hover:bg-rose-500/15 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Telegram Mini App Top Bar */}
      <div className="shrink-0 px-3.5 py-2.5 bg-[#FAF6ED] dark:bg-[#0D0B14] border-b border-[var(--hp-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBackToChat && (
            <button
              type="button"
              onClick={onBackToChat}
              aria-label="Chatga qaytish"
              className="w-8 h-8 rounded-xl bg-black/[0.05] hover:bg-black/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] flex items-center justify-center shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-sm text-white shrink-0 border border-[#D4AF37]/30"
            style={{ backgroundColor: bot.accentColor || '#8E1E2B' }}
          >
            {bot.avatarEmoji || '📱'}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1C1610] dark:text-[#F4EFE4] truncate">
              {bot.name}
            </div>
            <div className="text-[10.5px] font-mono hp-accent-text truncate">
              @{bot.username} · Mini App
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setShowIdeas((v) => !v);
            }}
            title="Mini Ilova g‘oyalari"
            aria-label="Mini Ilova g‘oyalari"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
              showIdeas
                ? 'hp-accent-soft hp-accent-text'
                : 'bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-[#6A5D4B] dark:text-[#ABA18D]'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          {mode === 'store' && cartCount > 0 && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl ft-btn-primary text-[11px] font-semibold tabular-nums"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {cartCount}
            </button>
          )}
          {onBackToChat && (
            <button
              type="button"
              onClick={onBackToChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-[11px] font-medium text-[#3D3326] dark:text-[#E8E1D3]"
            >
              <MessageSquare className="w-3 h-3" />
              Chat
            </button>
          )}
        </div>
      </div>

      {/* Contextual Mini App Ideas Panel */}
      {showIdeas && (
        <div className="shrink-0 px-3.5 py-3 bg-[#FAF6ED] dark:bg-[#12101A] border-b border-[var(--hp-border)] space-y-2 animate-sheet-up">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#1C1610] dark:text-[#F4EFE4] inline-flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 hp-accent-text" />
              Mini Ilova uchun savdo g‘oyalari
            </span>
            <button
              type="button"
              onClick={() => setShowIdeas(false)}
              className="text-[11px] text-[#7D705C] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]"
            >
              Yopish
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {miniAppIdeas.map((idea) => (
              <div
                key={idea.title}
                className="p-2.5 rounded-xl bg-white dark:bg-[#191624] border border-[var(--hp-border)]"
              >
                <div className="text-[11.5px] font-semibold text-[#1C1610] dark:text-[#F4EFE4]">
                  {idea.title}
                </div>
                <div className="text-[10.5px] text-[#6A5D4B] dark:text-[#ABA18D] leading-relaxed mt-0.5">
                  {idea.tip}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Scrollable Mini App Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5">
        {confirmedOrder ? (
          renderConfirmedCard(confirmedOrder)
        ) : mode === 'music' ? (
          <MusicMiniAppPanel
            botName={bot.name}
            items={availableItems}
            currency={currency}
            innerTab={innerTab}
            favorites={Object.keys(favorites).filter((k) => favorites[k])}
            onToggleFavorite={toggleFavorite}
            onSwitchTab={setInnerTab}
            onOrderVip={(vip) =>
              void submitCustomOrder({
                itemsSummary: `👑 ${vip.name} (Reklamasiz 320kbps)`,
                itemCount: 1,
                subtotal: Math.max(vip.price, 15000),
                discount: 0,
                deliveryFee: 0,
                promoCode: '',
                paymentMethod: selectedPay,
                customerPhone: phone,
              })
            }
          />
        ) : mode === 'cinema' ? (
          /* CINEMA MINI APP */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner(
                  vipItem ? 'VIP' : undefined,
                  vipItem
                    ? () =>
                        void submitCustomOrder({
                          itemsSummary: `👑 VIP obuna — ${vipItem.name}`,
                          itemCount: 1,
                          subtotal: Math.max(vipItem.price, 29000),
                          discount: 0,
                          deliveryFee: 0,
                          promoCode: '',
                          paymentMethod: selectedPay,
                          customerPhone: phone,
                        })
                    : undefined,
                )}
                {/* Continue Watching Strip */}
                {continueWatching.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                      Davom ettirish ({continueWatching.length})
                    </div>
                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                      {continueWatching.map((m) => {
                        const prog = watchProgress[m.id];
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              hapticImpact('light');
                              setActiveMovie(m);
                            }}
                            className="shrink-0 w-44 rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.1] p-2 text-left space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10.5px]">
                              <span className="font-semibold text-slate-950 dark:text-white truncate">{m.name}</span>
                              <span className="font-mono text-[#0284C7] dark:text-sky-400 shrink-0">{prog?.pct || 0}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#0284C7] dark:bg-[#38BDF8]"
                                style={{ width: `${prog?.pct || 0}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={cinemaNoun.search}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.09] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                </div>

                {/* Quick Access Filter Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'all' as const, label: 'Barchasi' },
                    { id: 'free' as const, label: 'Bepul' },
                    { id: 'vip' as const, label: 'VIP' },
                    { id: '4k' as const, label: '4K Ultra' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCinemaFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                        cinemaFilter === f.id
                          ? 'bg-sky-500/15 border-sky-500/35 text-[#0284C7] dark:text-sky-300'
                          : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        activeCategory === cat
                          ? 'ft-btn-primary font-semibold'
                          : 'bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredItems.map((item, idx) => {
                    const code = item.movieCode?.trim() || extractMovieCode(item.name, item.description, idx);
                    const fav = Boolean(favorites[item.id]);
                    const poster = resolveProductImage(item, bot.templateId, bot.category);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="relative aspect-[4/3] w-full bg-[#080E18] overflow-hidden">
                            <SafeImage
                              src={poster}
                              alt={item.name}
                              fallbackLabel={item.emoji || '🎬'}
                              accentColor={bot.accentColor}
                              className="w-full h-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                            <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                              <span className="px-1.5 py-0.5 rounded-md bg-black/80 text-sky-200 font-mono text-[9.5px] font-semibold">
                                #{code}
                              </span>
                              {item.quality && (
                                <span className="px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[9.5px] font-mono">
                                  {item.quality}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleFavorite(item.id)}
                              aria-label="Saqlash"
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/75 flex items-center justify-center"
                            >
                              <Heart
                                className={`w-3 h-3 ${fav ? 'fill-rose-500 text-rose-500' : 'text-white'}`}
                              />
                            </button>
                            <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1 text-[10px]">
                              <span className={`font-semibold ${item.isVip ? 'text-amber-300' : 'text-emerald-300'}`}>
                                {item.isVip ? 'VIP' : 'Bepul'}
                              </span>
                              {typeof item.rating === 'number' && item.rating > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-amber-300 font-mono font-semibold">
                                  <Star className="w-2.5 h-2.5 fill-amber-300" />
                                  {item.rating.toFixed(1)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-2.5 space-y-1">
                            <div className="text-xs font-semibold text-slate-950 dark:text-white line-clamp-1 leading-snug">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {[item.category, item.year, item.duration].filter(Boolean).join(' · ') || item.description}
                            </div>
                          </div>
                        </div>

                        <div className="px-2.5 pb-2.5 pt-1.5 flex items-center gap-1.5 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                          <button
                            type="button"
                            onClick={() => {
                              hapticImpact('light');
                              setActiveMovie(item);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg ft-btn-primary text-[10.5px] font-semibold"
                          >
                            <Play className="w-3 h-3" />
                            Ko‘rish
                          </button>
                          <button
                            type="button"
                            onClick={() => copyCode(code)}
                            title="Kod nusxa"
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sky-500/12 hover:bg-sky-500/20 text-[#0284C7] dark:text-sky-300 shrink-0"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {innerTab === 'secondary' && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-950 dark:text-white">
                  {cinemaNoun.savedTitle} ({favoriteItems.length})
                </div>
                {favoriteItems.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-6 text-center text-xs text-slate-500">
                    {cinemaNoun.emptySaved}
                  </div>
                ) : (
                  favoriteItems.map((item, idx) => {
                    const code = item.movieCode?.trim() || extractMovieCode(item.name, item.description, idx);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-11 h-9 rounded-lg overflow-hidden bg-[#080E18] shrink-0">
                            <SafeImage
                              src={resolveProductImage(item, bot.templateId, bot.category)}
                              alt={item.name}
                              fallbackLabel={item.emoji || '🎬'}
                              accentColor={bot.accentColor}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{item.name}</div>
                            <div className="text-[10.5px] font-mono text-sky-400">
                              #{code}{item.quality ? ` · ${item.quality}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveMovie(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg ft-btn-primary text-[10.5px] font-semibold shrink-0"
                        >
                          <Play className="w-3 h-3" />
                          Ko‘rish
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {innerTab === 'account' && (
              <div className="space-y-3">
                {vipPool.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-950 dark:text-white inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      VIP tariflar
                    </div>
                    {vipPool.map((plan) => (
                      <div
                        key={plan.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-amber-500/25 p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                            {plan.emoji} {plan.name}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                            {plan.description}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void submitCustomOrder({
                              itemsSummary: `👑 VIP obuna — ${plan.name}`,
                              itemCount: 1,
                              subtotal: plan.price,
                              discount: 0,
                              deliveryFee: 0,
                              promoCode: '',
                              paymentMethod: selectedPay,
                              customerPhone: phone,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl ft-btn-primary text-[10.5px] font-mono font-bold shrink-0"
                        >
                          {formatUZS(plan.price, currency)}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {renderProfileHistory()}
              </div>
            )}
          </div>
        ) : mode === 'smm' ? (
          /* SMM PANEL MINI APP */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner()}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {['Barchasi', 'Instagram', 'Telegram', 'YouTube', 'TikTok'].map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setSmmPlatform(plat)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        smmPlatform === plat
                          ? 'ft-btn-primary font-semibold'
                          : 'bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {plat}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {filteredItems.map((item) => {
                    const active = smmItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          hapticImpact('light');
                          setSmmSelectedId(item.id);
                        }}
                        className={`w-full text-left p-3 rounded-2xl border transition-colors flex items-center justify-between gap-2.5 ${
                          active
                            ? 'bg-sky-500/[0.08] border-[#0284C7] dark:border-sky-400'
                            : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-lg shrink-0">{item.emoji || '🚀'}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {detectPlatform(item)} · 1 000 dona uchun
                            </div>
                          </div>
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#0284C7] dark:text-sky-400 shrink-0 tabular-nums">
                          {formatUZS(item.price, currency)}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {smmItem && (
                  <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Miqdor</span>
                      <span className="font-mono font-bold tabular-nums">
                        {smmQty.toLocaleString('uz-UZ')} dona
                      </span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={25000}
                      step={100}
                      value={smmQty}
                      onChange={(e) => setSmmQty(Number(e.target.value))}
                      className="w-full accent-[#0284C7]"
                    />
                    <input
                      type="text"
                      value={smmLink}
                      onChange={(e) => setSmmLink(e.target.value)}
                      placeholder="https://instagram.com/..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#070C15] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                    />
                    <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                      <div>
                        <div className="text-[10.5px] text-slate-500">Jami to‘lov</div>
                        <div className="text-base font-mono font-bold text-[#0284C7] dark:text-sky-400 tabular-nums">
                          {formatUZS(smmTotalPrice, currency)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void submitCustomOrder({
                            itemsSummary: `${smmItem.emoji} ${smmItem.name} (${smmQty.toLocaleString('uz-UZ')} dona) → ${smmLink.trim() || 'profil'}`,
                            itemCount: 1,
                            subtotal: smmTotalPrice,
                            discount: 0,
                            deliveryFee: 0,
                            promoCode: '',
                            paymentMethod: selectedPay,
                            customerPhone: phone.trim() || smmLink.trim(),
                          })
                        }
                        className="px-4 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
                      >
                        {submitting ? 'Yuborilmoqda...' : 'Buyurtma berish'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {innerTab === 'secondary' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 bg-gradient-to-br from-[#0B172A] to-[#0A2540] border border-sky-400/25 text-white space-y-1">
                  <div className="text-[11px] font-mono text-sky-300">SMM Hisobingiz</div>
                  <div className="text-2xl font-mono font-bold tabular-nums">
                    {formatUZS(125000, currency)}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Click, Payme, Uzum va Telegram Stars orqali bir zumda to‘ldirish
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {enabledPayments.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => {
                        setSelectedPay(pm);
                        flash(`${PAYMENT_PROVIDERS_META[pm]?.name || pm} tanlandi`);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                        selectedPay === pm
                          ? 'border-[#0284C7] dark:border-sky-400 bg-sky-500/12 text-[#0284C7] dark:text-sky-300'
                          : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
                      }`}
                    >
                      {PAYMENT_PROVIDERS_META[pm]?.name || pm}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {innerTab === 'account' && renderProfileHistory()}
          </div>
        ) : mode === 'budget' ? (
          /* OPEN BUDGET / REWARDS / GIVEAWAY / ALMAZ / UC / STARS MINI APP */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner()}
                <div className="rounded-2xl p-4 bg-gradient-to-br from-[#06211F] via-[#0B2930] to-[#0B172A] border border-emerald-400/25 text-white space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-emerald-300 uppercase">
                      <Award className="w-3 h-3" />
                      {rewardCfg.goalLabel}
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-300 tabular-nums">
                      {budgetPct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-200 tabular-nums">
                    <span>
                      {budgetCurrent.toLocaleString('uz-UZ')} / {budgetGoal.toLocaleString('uz-UZ')} {rewardCfg.unit}
                    </span>
                    <span className="font-mono font-semibold text-white">
                      {rewardCfg.isMoneyUnit
                        ? formatUZS(totalBudgetEarned, currency)
                        : `${totalBudgetEarned.toLocaleString('uz-UZ')} ${rewardCfg.unit}`}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {availableItems.map((item) => {
                    const voted = Boolean(votedIds[item.id]);
                    const reward = item.price > 0 ? item.price : rewardPerVote;
                    const rewardText = rewardCfg.isMoneyUnit
                      ? `+${formatUZS(reward, currency)}`
                      : `+${reward} ${rewardCfg.unit}`;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="text-xl shrink-0">{item.emoji || '🎁'}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">{item.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                              {item.description}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                          <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {rewardText}
                          </span>
                          <button
                            type="button"
                            disabled={voted}
                            onClick={() => {
                              hapticSuccess();
                              setVotedIds((p) => ({ ...p, [item.id]: true }));
                              setMyVotes((v) => v + 1);
                              setRewardBonusEarned((b) => b + reward);
                              flash(`${rewardCfg.doneLabel}! ${rewardText}`);
                            }}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${
                              voted
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'ft-btn-primary'
                            }`}
                          >
                            {voted ? <Check className="w-3.5 h-3.5" /> : <ThumbsUp className="w-3.5 h-3.5" />}
                            {voted ? rewardCfg.doneLabel : rewardCfg.actionLabel}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {innerTab === 'secondary' && (
              <div className="space-y-2">
                <div className="text-xs font-semibold">Faol ishtirokchilar reytingi (namuna)</div>
                {rewardCfg.leaders.map((row) => (
                  <div
                    key={row.rank}
                    className="rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-sky-500/12 text-[#0284C7] dark:text-sky-300 flex items-center justify-center font-mono text-xs font-bold shrink-0">
                        {row.rank === 1 ? <Trophy className="w-3.5 h-3.5 text-amber-500" /> : row.rank}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{row.name}</div>
                        <div className="text-[10.5px] text-slate-500 tabular-nums">
                          {row.count} ta tasdiqlangan harakat
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                      {row.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {innerTab === 'account' && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 bg-gradient-to-br from-[#06211F] to-[#0B172A] border border-emerald-400/25 text-white space-y-1">
                  <div className="text-[11px] font-mono text-emerald-300">{rewardCfg.accountTitle}</div>
                  <div className="text-2xl font-mono font-bold tabular-nums">
                    {rewardCfg.isMoneyUnit
                      ? formatUZS(totalBudgetEarned, currency)
                      : `${totalBudgetEarned.toLocaleString('uz-UZ')} ${rewardCfg.unit}`}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {Object.keys(votedIds).length} ta vazifa bajarilgan
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {rewardCfg.targetLabel}
                  </label>
                  <input
                    type="text"
                    value={rewardTargetInput}
                    onChange={(e) => setRewardTargetInput(e.target.value)}
                    placeholder={rewardCfg.targetPlaceholder}
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void submitCustomOrder({
                      itemsSummary: `🎁 ${bot.name} — ${totalBudgetEarned.toLocaleString('uz-UZ')} ${rewardCfg.unit} (${rewardTargetInput.trim() || phone})`,
                      itemCount: Math.max(1, Object.keys(votedIds).length),
                      subtotal: rewardCfg.isMoneyUnit ? totalBudgetEarned : 0,
                      discount: 0,
                      deliveryFee: 0,
                      promoCode: '',
                      paymentMethod: selectedPay,
                      customerPhone: rewardTargetInput.trim() || phone,
                    })
                  }
                  className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  {rewardCfg.withdrawLabel}
                </button>
              </div>
            )}
          </div>
        ) : mode === 'booking' ? (
          /* BOOKING & QR-PASS MINI APP */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner(tplProfile.bookingCta, () => setInnerTab('secondary'))}
                <div className="grid grid-cols-1 gap-2.5">
                  {availableItems.map((item) => {
                    const active = bookingService?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                          active
                            ? 'bg-sky-500/[0.08] border-[#0284C7] dark:border-sky-400'
                            : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-xl shrink-0">
                            {item.emoji || '📅'}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                              {item.description}
                            </div>
                            <div className="text-xs font-mono font-bold text-[#0284C7] dark:text-sky-400 mt-1 tabular-nums">
                              {item.price > 0 ? formatUZS(item.price, currency) : 'Bepul maslahat'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            hapticImpact('light');
                            setSelectedServiceId(item.id);
                            setInnerTab('secondary');
                          }}
                          className="shrink-0 px-3 py-2 rounded-xl ft-btn-primary text-[11px] font-semibold"
                        >
                          Tanlash
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {innerTab === 'secondary' && (
              <div className="space-y-3.5">
                {bookingService && (
                  <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-sky-500/30 p-3.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl">{bookingService.emoji || '📅'}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{bookingService.name}</div>
                        <div className="text-[11px] font-mono text-[#0284C7] dark:text-sky-400">
                          {bookingService.price > 0 ? formatUZS(bookingService.price, currency) : 'Bepul'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {tplProfile.branchHeading}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {tplProfile.branches.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setSelectedBranch(b)}
                        className={`px-3 py-2 rounded-xl text-[11px] font-medium whitespace-nowrap ${
                          selectedBranch === b
                            ? 'ft-btn-primary font-semibold'
                            : 'bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    2. Kunni tanlang
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {upcomingDays.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedDay(d.id)}
                        className={`py-2 px-1 rounded-xl text-center border transition-colors ${
                          selectedDay === d.id
                            ? 'ft-btn-primary border-transparent'
                            : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{d.label}</div>
                        <div className="text-[10px] opacity-80">{d.date}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    3. Bo‘sh vaqt
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {tplProfile.slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-mono font-semibold border transition-colors truncate ${
                          selectedSlot === slot
                            ? 'bg-sky-500/15 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                            : 'bg-white dark:bg-[#0C1422] border-slate-900/[0.08] dark:border-white/[0.08]'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+998 90 123 45 67"
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none"
                />

                <button
                  type="button"
                  disabled={submitting || !bookingService}
                  onClick={() => {
                    if (!bookingService) return;
                    const dayObj = upcomingDays.find((d) => d.id === selectedDay) || upcomingDays[0];
                    void submitCustomOrder(
                      {
                        itemsSummary: `${bookingService.emoji} ${bookingService.name} · ${dayObj.label} ${selectedSlot} (${selectedBranch})`,
                        itemCount: 1,
                        subtotal: bookingService.price,
                        discount: 0,
                        deliveryFee: 0,
                        promoCode: '',
                        paymentMethod: selectedPay,
                        customerPhone: phone,
                      },
                      { slot: `${dayObj.date}, ${selectedSlot}`, branch: selectedBranch },
                    );
                  }}
                  className="w-full py-3 rounded-2xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
                >
                  {submitting ? 'Tasdiqlanmoqda...' : `${tplProfile.bookingCta} & QR talon`}
                </button>
              </div>
            )}

            {innerTab === 'account' && (
              <div className="space-y-3">
                {history.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-6 text-center text-xs text-slate-500">
                    Hali faol QR talonlar yo‘q. Xizmatni tanlab bron qiling.
                  </div>
                ) : (
                  history.map((h) => (
                    <div
                      key={h.number}
                      className="rounded-2xl bg-white dark:bg-[#0C1422] border border-sky-500/25 p-4 text-center space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-[#0284C7] dark:text-sky-400">
                          TALON #{h.number}
                        </span>
                        <span className="text-[11px] text-emerald-500 font-semibold">Faol</span>
                      </div>
                      <DigitalQrMatrix seed={`${bot.username}-${h.number}`} />
                      <div className="text-xs font-semibold">{h.summary}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : mode === 'edu' ? (
          /* EDUCATION & QUIZ MINI APP */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner('Mini Test', () => setInnerTab('secondary'))}
                <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">O‘quv jarayoni</span>
                    <span className="font-mono font-bold text-[#0284C7] dark:text-sky-400">
                      {Object.keys(enrolledIds).length > 0 ? '35%' : '0%'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all"
                      style={{ width: Object.keys(enrolledIds).length > 0 ? '35%' : '6%' }}
                    />
                  </div>
                </div>
                <div className="space-y-2.5">
                  {availableItems.map((item) => {
                    const enrolled = Boolean(enrolledIds[item.id]);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-xl shrink-0">
                            {item.emoji || '📚'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold">{item.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                              {item.description}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
                          <span className="text-xs font-mono font-bold text-[#0284C7] dark:text-sky-400 tabular-nums">
                            {item.price > 0 ? formatUZS(item.price, currency) : 'Bepul'}
                          </span>
                          <button
                            type="button"
                            disabled={enrolled || submitting}
                            onClick={() => {
                              setEnrolledIds((prev) => ({ ...prev, [item.id]: true }));
                              void submitCustomOrder({
                                itemsSummary: `📚 Kursga yozilish: ${item.name}`,
                                itemCount: 1,
                                subtotal: item.price,
                                discount: 0,
                                deliveryFee: 0,
                                promoCode: '',
                                paymentMethod: selectedPay,
                                customerPhone: phone,
                              });
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold ${
                              enrolled
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'ft-btn-primary'
                            }`}
                          >
                            {enrolled ? 'Yozilgan' : 'Yozilish'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {innerTab === 'secondary' && renderQuiz()}

            {innerTab === 'account' && (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500">Test natijangiz</div>
                    <div className="text-xl font-mono font-bold text-[#0284C7] dark:text-sky-400">
                      {quizScore} ball
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                    <Star className="w-5 h-5" />
                  </div>
                </div>
                {renderProfileHistory()}
              </div>
            )}
          </div>
        ) : (
          /* STOREFRONT MINI APP (Distinct Asosiy vs Katalog tabs) */
          <div className="space-y-3.5">
            {innerTab === 'home' && (
              <>
                {renderHeroBanner('Katalog', () => setInnerTab('secondary'))}
                {tplProfile.storeStripLabel && (
                  <div className="rounded-xl px-3 py-2 bg-sky-500/10 border border-sky-500/20 text-[11px] font-medium text-[#0284C7] dark:text-sky-300 flex items-center justify-between gap-2">
                    <span className="truncate">{tplProfile.storeStripLabel}</span>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-950 dark:text-white">
                    Ommabop tanlovlar
                  </span>
                  <button
                    type="button"
                    onClick={() => setInnerTab('secondary')}
                    className="text-[11px] font-semibold text-[#0284C7] dark:text-sky-400"
                  >
                    Barchasi ({availableItems.length}) →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {availableItems.slice(0, 4).map((item) => {
                    const qty = cart[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-[#0C1422] border border-slate-900/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col justify-between"
                      >
                        <div className="relative aspect-[4/3] bg-slate-100 dark:bg-[#080E18] overflow-hidden">
                          <SafeImage
                            src={resolveProductImage(item, bot.templateId, bot.category)}
                            alt={item.name}
                            fallbackLabel={item.emoji || '📦'}
                            accentColor={bot.accentColor}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-1.5 left-1.5 text-sm drop-shadow">
                            {item.emoji || '📦'}
                          </span>
                        </div>
                        <div className="p-2.5 space-y-2">
                          <div className="text-xs font-semibold text-slate-950 dark:text-white line-clamp-1">
                            {item.name}
                          </div>
                          <div className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-sky-400 tabular-nums">
                            {item.price > 0 ? formatUZS(item.price, currency) : 'Bepul'}
                          </div>
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, 1)}
                              className="w-full py-1.5 rounded-lg ft-btn-primary text-[10.5px] font-semibold"
                            >
                              {tplProfile.storeCtaLabel || '+ Tanlash'}
                            </button>
                          ) : (
                            <div className="flex items-center justify-between bg-sky-500/12 rounded-lg p-0.5">
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, -1)}
                                className="w-6 h-6 rounded-md bg-white dark:bg-[#0D1524] flex items-center justify-center"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-mono font-bold">{qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, 1)}
                                className="w-6 h-6 rounded-md bg-[#0284C7] text-white flex items-center justify-center"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {innerTab === 'secondary' && renderStoreGrid()}
            {innerTab === 'account' && renderProfileHistory()}
          </div>
        )}
      </div>

      {/* Store Sticky Bottom Checkout Bar */}
      {mode === 'store' && cartCount > 0 && !drawerOpen && !confirmedOrder && (
        <div className="shrink-0 px-3 pt-2 pb-1 bg-white/95 dark:bg-[#0B1220]/95 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl ft-btn-primary text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <ShoppingBag className="w-4 h-4" />
              Savatcha ({cartCount})
            </span>
            <span className="font-mono font-bold tabular-nums">{formatUZS(total, currency)}</span>
          </button>
        </div>
      )}

      {/* Authentic Telegram Mini App Internal Bottom Tab Bar */}
      <nav className="shrink-0 grid grid-cols-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0B1220]">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = innerTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                hapticImpact('light');
                setConfirmedOrder(null);
                if (mode === 'store' && t.id === 'account' && cartCount > 0) {
                  setDrawerOpen(true);
                  return;
                }
                setInnerTab(t.id);
              }}
              className={`relative py-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-[#0284C7] dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4" strokeWidth={active ? 2.2 : 1.8} />
                {Boolean(t.badge && t.badge > 0) && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0284C7] dark:bg-sky-400 text-white dark:text-slate-950 text-[9px] font-mono font-bold flex items-center justify-center">
                    {t.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Checkout Drawer Sheet */}
      {drawerOpen && (
        <div className="absolute inset-0 z-20 bg-[#03060C]/75 flex flex-col justify-end">
          <div className="bg-white dark:bg-[#0B1220] border-t border-slate-900/10 dark:border-white/12 rounded-t-3xl p-4 space-y-3 max-h-[85%] overflow-y-auto animate-sheet-up">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-display font-bold text-slate-950 dark:text-white">
                Savatcha va to‘lov
              </h4>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {freeFrom > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {subtotal >= freeFrom
                    ? 'Bepul yetkazib berish faollashdi!'
                    : `Bepul yetkazish uchun yana ${formatUZS(freeFrom - subtotal, currency)} qo‘shing`}
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${freeProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              {cartEntries.map(({ item, qty }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-900/[0.06] dark:border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      {item.emoji} {item.name}
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-500 tabular-nums">
                      {formatUZS(item.price, currency)} × {qty}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, -1)}
                      className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono w-4 text-center">{qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {bot.marketing.promoCodes.some((p) => p.enabled) && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-[#7D705C] dark:text-[#ABA18D]">Faol kod:</span>
                  {bot.marketing.promoCodes
                    .filter((p) => p.enabled)
                    .slice(0, 3)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          hapticImpact('light');
                          setPromoInput(p.code);
                        }}
                        className="px-2 py-0.5 rounded-lg hp-accent-soft hp-accent-text text-[10.5px] font-mono font-semibold border border-[var(--hp-border)]"
                      >
                        {p.code}
                      </button>
                    ))}
                </div>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Promokod (masalan: SALOM10)"
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-white dark:bg-[#12101A] border border-[var(--hp-border)] text-xs font-mono outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={applyPromo}
                    className="px-3 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
                  >
                    Qo‘llash
                  </button>
                </div>
                {promoMsg && <div className="text-[11px] hp-accent-text">{promoMsg}</div>}
              </div>
            )}

            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+998 90 123 45 67"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#070C15] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none"
            />

            <div className="flex flex-wrap gap-1.5">
              {enabledPayments.map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setSelectedPay(pm)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors ${
                    selectedPay === pm
                      ? 'border-[#0284C7] dark:border-sky-400 bg-sky-500/12 text-[#0284C7] dark:text-sky-300'
                      : 'border-slate-900/[0.08] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {PAYMENT_PROVIDERS_META[pm]?.name || pm}
                </button>
              ))}
            </div>

            <div className="space-y-1 text-xs pt-1 border-t border-slate-900/[0.06] dark:border-white/[0.06] tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span>Oraliq summa</span>
                <span className="font-mono">{formatUZS(subtotal, currency)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Chegirma ({appliedPromo?.code})</span>
                  <span className="font-mono">-{formatUZS(discount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>Yetkazish</span>
                <span className="font-mono">{deliveryFee === 0 ? 'Bepul' : formatUZS(deliveryFee, currency)}</span>
              </div>
              {cashbackValue > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Keshbek bonusi</span>
                  <span className="font-mono">+{formatUZS(cashbackValue, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-950 dark:text-white pt-1">
                <span>Jami</span>
                <span className="font-mono">{formatUZS(total, currency)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleStoreCheckout()}
              className="w-full py-3 rounded-2xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
            >
              {submitting ? 'Rasmiylashtirilmoqda...' : 'Buyurtmani tasdiqlash'}
            </button>
          </div>
        </div>
      )}

      {/* Upgraded Cinema Player Window */}
      {activeMovie && (
        <CinemaPlayerModal
          movie={activeMovie}
          allMovies={moviePool}
          templateId={bot.templateId || ''}
          botCategory={bot.category || ''}
          accentColor={bot.accentColor}
          isFavorite={Boolean(favorites[activeMovie.id])}
          userRating={movieRatings[activeMovie.id] || 0}
          onClose={() => setActiveMovie(null)}
          onSelectMovie={(m) => {
            const full = moviePool.find((x) => x.id === m.id);
            if (full) setActiveMovie(full);
          }}
          onToggleFavorite={toggleFavorite}
          onCopyCode={copyCode}
          onShareMovie={shareMovie}
          onProgressChange={updateWatchProgress}
          onRateMovie={rateMovie}
          onUnlockVip={
            vipItem
              ? () => {
                  setActiveMovie(null);
                  void submitCustomOrder({
                    itemsSummary: `👑 VIP obuna — ${vipItem.name}`,
                    itemCount: 1,
                    subtotal: Math.max(vipItem.price, 29000),
                    discount: 0,
                    deliveryFee: 0,
                    promoCode: '',
                    paymentMethod: selectedPay,
                    customerPhone: phone,
                  });
                }
              : undefined
          }
        />
      )}

      {/* Subtle Floating Toast */}
      {toast && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-xl bg-slate-950/90 text-white text-[11px] font-medium shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
