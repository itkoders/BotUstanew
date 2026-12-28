import { decryptSecret, encryptSecret } from './cryptoBox';
import { getAppSetting, setAppSetting } from './db';
import {
  DEFAULT_AI_PERSONA,
  detectProviderFromKey,
  isSafeCustomHttpsUrl,
  maskApiKey,
  type AiProviderId,
} from './aiAutoReply';

export type PlanCurrency = 'UZS' | 'USD';
export type PlanBillingPeriod = 'free' | 'monthly' | 'yearly' | 'once';

export type PlanFeatureKey =
  | 'live_clock'
  | 'personal_autoreply'
  | 'platform_ai'
  | 'ai_autoreply'
  | 'miniapp'
  | 'force_sub'
  | 'payments'
  | 'promocodes'
  | 'broadcast'
  | 'cinema_hd'
  | 'analytics'
  | 'custom_branding'
  | 'team_access'
  | 'priority_support';

export interface PlanFeatureDef {
  key: PlanFeatureKey;
  label: string;
  description: string;
  category: 'ai' | 'bot' | 'monetization' | 'growth';
  emoji: string;
}

export const PLAN_FEATURE_CATALOG: PlanFeatureDef[] = [
  {
    key: 'live_clock',
    label: 'Jonli soat & Avto-Bio',
    description: 'Telegram ism/familiya va Bio da real vaqtda yangilanuvchi soat hamda Always Online.',
    category: 'bot',
    emoji: '🕒',
  },
  {
    key: 'personal_autoreply',
    label: 'Shaxsiy avto-javob',
    description: 'Shaxsiy profilga yozganlarga kalit-so‘zli, ish vaqtidan tashqari 24/7 javob berish.',
    category: 'bot',
    emoji: '💬',
  },
  {
    key: 'platform_ai',
    label: 'Admin AI API dan foydalanish',
    description: 'Foydalanuvchi o‘z API kalitisiz admin panelidagi AI API dan foydalanadi.',
    category: 'ai',
    emoji: '🧠',
  },
  {
    key: 'ai_autoreply',
    label: 'Shaxsiy AI avto-javob',
    description: 'O‘z API kalitini ulab, AI fe’l-atvorini sozlash va 24/7 javob berish.',
    category: 'ai',
    emoji: '🤖',
  },
  {
    key: 'miniapp',
    label: 'Telegram Mini Ilova',
    description: 'Katalog, savatcha, video/musiqa pleyer va zamonaviy Mini App oynasi.',
    category: 'bot',
    emoji: '📱',
  },
  {
    key: 'force_sub',
    label: 'Majburiy obuna',
    description: 'Botdan foydalanishdan oldin homiy kanallarga obuna tekshirish.',
    category: 'growth',
    emoji: '📢',
  },
  {
    key: 'payments',
    label: 'To‘lov tizimlari',
    description: 'Click, Payme, Uzum, Paynet, Telegram Stars va naqd to‘lovlar.',
    category: 'monetization',
    emoji: '💳',
  },
  {
    key: 'promocodes',
    label: 'Promokod va chegirmalar',
    description: 'Aksiya kodlari, keshbek va maxsus chegirma kuponlari.',
    category: 'monetization',
    emoji: '🎟️',
  },
  {
    key: 'broadcast',
    label: 'Obunachilarga rassilka',
    description: 'Barcha bot foydalanuvchilariga bir bosishda xabar yuborish.',
    category: 'growth',
    emoji: '📨',
  },
  {
    key: 'cinema_hd',
    label: 'Kino va Musiqa HD katalog',
    description: 'Cheksiz kino kodlari, seriallar, anime va musiqa kutubxonasi.',
    category: 'bot',
    emoji: '🎬',
  },
  {
    key: 'analytics',
    label: 'Kengaytirilgan statistika',
    description: 'Kunlik buyurtmalar, tushum grafiklari va eng faol mijozlar tahlili.',
    category: 'growth',
    emoji: '📊',
  },
  {
    key: 'custom_branding',
    label: 'Shaxsiy brending',
    description: 'BotUsta belgisini olib tashlab, o‘z logo va nomingizni qo‘yish.',
    category: 'monetization',
    emoji: '✨',
  },
  {
    key: 'team_access',
    label: 'Jamoa / Ko‘p admin',
    description: 'Bir nechta administrator va operatorlarni botga biriktirish.',
    category: 'bot',
    emoji: '👥',
  },
  {
    key: 'priority_support',
    label: '24/7 ustuvor yordam',
    description: 'Shaxsiy yordamchi va tezkor sozlash ko‘magi.',
    category: 'growth',
    emoji: '🛡️',
  },
];

const VALID_FEATURE_KEYS = new Set<string>(PLAN_FEATURE_CATALOG.map((f) => f.key));

export interface PlatformPlan {
  id: string;
  name: string;
  emoji: string;
  badge: string;
  description: string;
  price: number;
  oldPrice: number;
  currency: PlanCurrency;
  billingPeriod: PlanBillingPeriod;
  annualDiscountPct: number;
  maxBots: number;
  maxSubscribers: number;
  aiDailyLimit: number;
  features: PlanFeatureKey[];
  perks: string[];
  highlight: boolean;
  active: boolean;
  ctaLabel: string;
  ctaUrl: string;
  sortOrder: number;
  createdAtMs: number;
  updatedAtMs: number;
}

interface StoredPlansEnvelope {
  initialized: boolean;
  plans: PlatformPlan[];
  updatedAtMs: number;
}

export interface UserPlanAssignment {
  userId: string; // numeric Telegram ID string
  planId: string;
  note: string;
  assignedAtMs: number;
  expiresAtMs: number; // 0 = lifetime / no expiry
}

interface StoredAssignmentsEnvelope {
  assignments: UserPlanAssignment[];
  updatedAtMs: number;
}

export interface AdminAiPoolConfig {
  enabled: boolean;
  provider: AiProviderId;
  model: string;
  customBaseUrl: string;
  apiKeyEnc: string;
  apiKeyMasked: string;
  defaultDailyQuota: number;
  totalCalls: number;
  lastError: string;
  updatedAtMs: number;
}

export interface PublicAdminAiPoolStatus {
  configured: boolean;
  enabled: boolean;
  provider: AiProviderId;
  model: string;
  customBaseUrl: string;
  apiKeyMasked: string;
  defaultDailyQuota: number;
  totalCalls: number;
  lastError: string;
  updatedAtMs: number;
}

export interface DailyAiUsageEnvelope {
  dateKey: string; // YYYY-MM-DD (UTC)
  counts: Record<string, number>;
}

export interface UserEntitlements {
  userId: string;
  planId: string;
  planName: string;
  planEmoji: string;
  planBadge: string;
  isDefaultFree: boolean;
  isExpired: boolean;
  expiresAtMs: number;
  maxBots: number;
  maxSubscribers: number;
  features: PlanFeatureKey[];
  aiDailyLimit: number;
  aiUsedToday: number;
  aiRemainingToday: number;
  platformAiReady: boolean;
  platformAiProvider: AiProviderId;
  platformAiModel: string;
}

export interface AdminPlanIdea {
  id: string;
  title: string;
  strategy: string;
  preset: {
    name: string;
    emoji: string;
    badge: string;
    description: string;
    price: number;
    oldPrice: number;
    currency: PlanCurrency;
    billingPeriod: PlanBillingPeriod;
    annualDiscountPct: number;
    maxBots: number;
    maxSubscribers: number;
    aiDailyLimit: number;
    features: PlanFeatureKey[];
    perks: string[];
    highlight: boolean;
    ctaLabel: string;
  };
}

const PLATFORM_PLANS_SETTING_KEY = 'platform_plans';
const USER_ASSIGNMENTS_SETTING_KEY = 'user_plan_assignments_v1';
const ADMIN_AI_POOL_SETTING_KEY = 'admin_ai_pool_v1';
const DAILY_AI_USAGE_SETTING_KEY = 'platform_ai_daily_usage_v1';

export const DEFAULT_PLATFORM_PLANS: Omit<PlatformPlan, 'createdAtMs' | 'updatedAtMs'>[] = [
  {
    id: 'plan-start-free',
    name: 'Start',
    emoji: '🌱',
    badge: 'Bepul',
    description: 'BotUsta bilan tanishish va birinchi Telegram botni ishga tushirish uchun.',
    price: 0,
    oldPrice: 0,
    currency: 'UZS',
    billingPeriod: 'free',
    annualDiscountPct: 0,
    maxBots: 1,
    maxSubscribers: 500,
    aiDailyLimit: 0,
    features: ['miniapp'],
    perks: [
      '1 ta faol bot va Mini Ilova',
      '42 ta tayyor shablon bilan tanishish',
      'Standart buyurtmalar paneli',
      'Jonli soat va AI — pullik tariflarda',
    ],
    highlight: false,
    active: true,
    ctaLabel: 'Bepul boshlash',
    ctaUrl: '',
    sortOrder: 1,
  },
  {
    id: 'plan-pro-studio',
    name: 'Pro',
    emoji: '⚡',
    badge: 'Ommabop',
    description: 'Faol do‘kon, kino/musiqa kanali va kichik biznes egalari uchun ideal tarif.',
    price: 99000,
    oldPrice: 149000,
    currency: 'UZS',
    billingPeriod: 'monthly',
    annualDiscountPct: 20,
    maxBots: 5,
    maxSubscribers: 15000,
    aiDailyLimit: 250,
    features: [
      'live_clock',
      'personal_autoreply',
      'platform_ai',
      'ai_autoreply',
      'miniapp',
      'force_sub',
      'payments',
      'promocodes',
      'broadcast',
      'cinema_hd',
      'analytics',
    ],
    perks: [
      'Jonli soat, Avto-Bio & Shaxsiy avto-javob',
      'Admin AI API: kuniga 250 ta javob',
      '5 tagacha faol jonli bot',
      'Majburiy obuna va VIP kanal nazorati',
      'Click, Payme, Uzum, Stars to‘lovlari',
    ],
    highlight: true,
    active: true,
    ctaLabel: 'Pro tanlash',
    ctaUrl: '',
    sortOrder: 2,
  },
  {
    id: 'plan-vip-empire',
    name: 'VIP Biznes',
    emoji: '👑',
    badge: 'Maksimal',
    description: 'Agentliklar, katta kanallar va cheksiz o‘sish uchun to‘liq imkoniyatlar.',
    price: 249000,
    oldPrice: 349000,
    currency: 'UZS',
    billingPeriod: 'monthly',
    annualDiscountPct: 25,
    maxBots: 25,
    maxSubscribers: 100000,
    aiDailyLimit: 2000,
    features: [
      'live_clock',
      'personal_autoreply',
      'platform_ai',
      'ai_autoreply',
      'miniapp',
      'force_sub',
      'payments',
      'promocodes',
      'broadcast',
      'cinema_hd',
      'analytics',
      'custom_branding',
      'team_access',
      'priority_support',
    ],
    perks: [
      'Barcha 14 ta funksiya to‘liq ochiq',
      'Admin AI API: kuniga 2 000 ta javob',
      '25 tagacha faol bot va jamoa ishi',
      'Jonli soat, Avto-javob & Shaxsiy brending',
      '24/7 tezkor admin aloqasi',
    ],
    highlight: false,
    active: true,
    ctaLabel: 'VIP ulash',
    ctaUrl: '',
    sortOrder: 3,
  },
];

export const ADMIN_PLAN_IDEAS: AdminPlanIdea[] = [
  {
    id: 'idea-trial-7d',
    title: '7 kunlik AI Sinov tarifi',
    strategy: 'Arzon kirish narxi + kuniga 50 ta Admin AI javob mijoz qo‘rquvini yo‘qotadi va Pro ga o‘tishni 2x oshiradi.',
    preset: {
      name: 'Sinov 7 kun',
      emoji: '🧪',
      badge: 'Sinov',
      description: 'Barcha Pro funksiyalar va Admin AI API ni 7 kun sinab ko‘ring.',
      price: 19000,
      oldPrice: 49000,
      currency: 'UZS',
      billingPeriod: 'once',
      annualDiscountPct: 0,
      maxBots: 2,
      maxSubscribers: 2000,
      aiDailyLimit: 50,
      features: ['platform_ai', 'ai_autoreply', 'miniapp', 'force_sub', 'payments'],
      perks: [
        'Admin AI API: kuniga 50 ta javob',
        '7 kun barcha Pro funksiyalar ochiq',
        '2 tagacha jonli bot ulash',
        'Tezkor ishga tushirish yordami',
      ],
      highlight: false,
      ctaLabel: 'Sinab ko‘rish',
    },
  },
  {
    id: 'idea-kino-vip',
    title: 'Kino & Serial egasi paketi',
    strategy: 'Kino kanal adminlari uchun majburiy obuna + HD kino kodi + kuniga 100 ta AI javob.',
    preset: {
      name: 'Kino Pro',
      emoji: '🎬',
      badge: 'Hit',
      description: 'Kino, serial va anime kanallari uchun kodli qidiruv va VIP obuna tizimi.',
      price: 79000,
      oldPrice: 120000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 20,
      maxBots: 3,
      maxSubscribers: 25000,
      aiDailyLimit: 100,
      features: ['platform_ai', 'miniapp', 'force_sub', 'cinema_hd', 'broadcast', 'payments'],
      perks: [
        'Cheksiz kino va serial kodlari',
        'Admin AI API: kuniga 100 ta javob',
        'Majburiy obuna (homiy kanallar)',
        'Haftalik obunachilar rassilkasi',
      ],
      highlight: true,
      ctaLabel: 'Kino Pro olish',
    },
  },
  {
    id: 'idea-ai-only',
    title: 'Faqat AI Avto-javob paketi',
    strategy: 'O‘z Telegram profiliga API kalit topolmaydigan biznesmenlarga tayyor Admin AI API ulangan arzon tarif.',
    preset: {
      name: 'AI Yordamchi',
      emoji: '🧠',
      badge: 'AI Hit',
      description: 'API kalit izlamang — shaxsiy profilingizga 1 bosishda Admin AI ni ulang.',
      price: 59000,
      oldPrice: 99000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 20,
      maxBots: 1,
      maxSubscribers: 5000,
      aiDailyLimit: 500,
      features: ['live_clock', 'personal_autoreply', 'platform_ai', 'ai_autoreply', 'analytics'],
      perks: [
        'Admin AI API: kuniga 500 ta aqlli javob',
        'Jonli soat & Shaxsiy avto-javob',
        'O‘z AI fe’l-atvorini sozlash',
        '24/7 uzluksiz javob berish',
      ],
      highlight: true,
      ctaLabel: 'AI ni ulash',
    },
  },
  {
    id: 'idea-clock-micro',
    title: '«Jonli Soat + Avto-Javob» mikro-tarifi',
    strategy: 'Arzon narxli mikro-tarif ko‘p foydalanuvchini birinchi xaridga undaydi, keyin esa Pro/AI ga o‘tkazish oson bo‘ladi.',
    preset: {
      name: 'Profil Plus',
      emoji: '🕒',
      badge: 'Arzon',
      description: 'Telegram profilingizda 24/7 jonli soat, Avto-Bio va kalit-so‘zli avto-javob.',
      price: 29000,
      oldPrice: 49000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 20,
      maxBots: 1,
      maxSubscribers: 1000,
      aiDailyLimit: 0,
      features: ['live_clock', 'personal_autoreply', 'miniapp'],
      perks: [
        'Ism va Bio da real vaqt jonli soat',
        'Always Online va 18 ta soat shabloni',
        'Shaxsiy kalit-so‘zli avto-javob',
        'Mini Ilova yopilsa ham 24/7 ishlaydi',
      ],
      highlight: false,
      ctaLabel: 'Profil Plus olish',
    },
  },
  {
    id: 'idea-channel-growth',
    title: 'Kanal Egasi (Obuna + Rassilka)',
    strategy: 'Telegram kanal adminlari eng tez to‘lov qiladigan mijozlar: majburiy obuna + rassilka orqali obunachi ko‘paytirishadi.',
    preset: {
      name: 'Kanal Growth',
      emoji: '📢',
      badge: 'Kanal',
      description: 'Kanal adminlari uchun majburiy obuna, rassilka va analitika to‘plami.',
      price: 49000,
      oldPrice: 79000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 20,
      maxBots: 2,
      maxSubscribers: 10000,
      aiDailyLimit: 0,
      features: ['miniapp', 'force_sub', 'broadcast', 'analytics', 'cinema_hd'],
      perks: [
        'Majburiy obuna (homiy kanallar)',
        'Obunachilarga cheksiz rassilka',
        '2 tagacha faol jonli bot',
        'Kengaytirilgan obunachi statistikasi',
      ],
      highlight: false,
      ctaLabel: 'Kanal Growth ulash',
    },
  },
  {
    id: 'idea-bundle-3in1',
    title: 'Biznes 3-in-1 to‘plam',
    strategy: 'Bitta bot o‘rniga 3 ta botni (Do‘kon + Aloqa + Konkurs) chegirma bilan sotish o‘rtacha chekni oshiradi.',
    preset: {
      name: 'Biznes 3-in-1',
      emoji: '🎁',
      badge: '−30% tejash',
      description: 'Do‘kon, Aloqa va Konkurs botlarini bitta qulay paketda boshqaring.',
      price: 159000,
      oldPrice: 229000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 25,
      maxBots: 3,
      maxSubscribers: 30000,
      aiDailyLimit: 400,
      features: ['platform_ai', 'ai_autoreply', 'miniapp', 'payments', 'promocodes', 'broadcast', 'analytics'],
      perks: [
        'Online Do‘kon + Mini Ilova',
        'Admin AI API: kuniga 400 ta javob',
        'Konkurs va promokod tizimi',
        'Barcha to‘lov usullari ochiq',
      ],
      highlight: false,
      ctaLabel: 'Paketni olish',
    },
  },
  {
    id: 'idea-agency-yearly',
    title: 'Agentlik / SMM yillik tarifi',
    strategy: 'SMM mutaxassislari uchun ko‘p bot, shaxsiy brending, jamoa va katta AI kvotasi.',
    preset: {
      name: 'Agentlik',
      emoji: '🏢',
      badge: 'Jamoa',
      description: 'O‘nlab mijozlar uchun botlar yaratuvchi studiya va SMM agentliklari uchun.',
      price: 499000,
      oldPrice: 699000,
      currency: 'UZS',
      billingPeriod: 'monthly',
      annualDiscountPct: 30,
      maxBots: 50,
      maxSubscribers: 250000,
      aiDailyLimit: 5000,
      features: [
        'platform_ai',
        'ai_autoreply',
        'miniapp',
        'force_sub',
        'payments',
        'promocodes',
        'broadcast',
        'cinema_hd',
        'analytics',
        'custom_branding',
        'team_access',
        'priority_support',
      ],
      perks: [
        '50 tagacha faol mijoz boti',
        'Admin AI API: kuniga 5 000 ta javob',
        'Shaxsiy brending va ko‘p admin',
        '24/7 ustuvor VIP yordam',
      ],
      highlight: false,
      ctaLabel: 'Agentlik ulash',
    },
  },
  {
    id: 'idea-founder-lifetime',
    title: 'Umrbod (Lifetime) asoschi tarifi',
    strategy: 'Cheklangan joylar bilan bir martalik yuqori narx tezda boshlang‘ich kapital yig‘adi.',
    preset: {
      name: 'Asoschi Lifetime',
      emoji: '💎',
      badge: 'Cheklangan',
      description: 'Bir marta to‘lab barcha yangilanishlar va VIP imkoniyatlarga umrbod ega bo‘ling.',
      price: 1490000,
      oldPrice: 2990000,
      currency: 'UZS',
      billingPeriod: 'once',
      annualDiscountPct: 0,
      maxBots: 15,
      maxSubscribers: 100000,
      aiDailyLimit: 1000,
      features: [
        'platform_ai',
        'ai_autoreply',
        'miniapp',
        'force_sub',
        'payments',
        'promocodes',
        'broadcast',
        'cinema_hd',
        'analytics',
        'custom_branding',
        'priority_support',
      ],
      perks: [
        'Bir martalik to‘lov — oylik to‘lov yo‘q',
        'Admin AI API: kuniga 1 000 ta javob',
        '15 tagacha faol bot',
        'Barcha kelajakdagi shablonlar bepul',
      ],
      highlight: true,
      ctaLabel: 'Joyni band qilish',
    },
  },
];

function sanitizePlanUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 300);
  if (!s) return '';
  if (/^@[a-zA-Z0-9_]{4,32}$/.test(s)) {
    return `https://t.me/${s.slice(1)}`;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'tg:') {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return '';
  }
  return '';
}

function normalizePlanPerks(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\r?\n/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    const clean = String(item || '').trim().replace(/\s+/g, ' ').slice(0, 140);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

function normalizePlanFeatures(raw: unknown): PlanFeatureKey[] {
  if (!Array.isArray(raw)) return [];
  const out: PlanFeatureKey[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const key = String(item || '').trim();
    if (!VALID_FEATURE_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key as PlanFeatureKey);
  }
  return out;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampPrice(val: unknown, currency: PlanCurrency, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  const max = currency === 'USD' ? 100000 : 1000000000;
  return Math.min(max, Math.round(currency === 'USD' ? n * 100 : n) / (currency === 'USD' ? 100 : 1));
}

function normalizeBillingPeriod(raw: unknown): PlanBillingPeriod {
  if (raw === 'free' || raw === 'monthly' || raw === 'yearly' || raw === 'once') return raw;
  return 'monthly';
}

function normalizeCurrency(raw: unknown): PlanCurrency {
  return raw === 'USD' ? 'USD' : 'UZS';
}

export function normalizePlanInput(
  raw: Record<string, unknown>,
  existing?: PlatformPlan,
  defaultSortOrder = 1,
): { plan?: PlatformPlan; error?: string } {
  const now = Date.now();
  const name = String(raw.name ?? existing?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (name.length < 2) {
    return { error: 'Tarif nomini kiriting (kamida 2 belgi).' };
  }
  const currency = raw.currency !== undefined ? normalizeCurrency(raw.currency) : existing?.currency ?? 'UZS';
  const billingPeriod =
    raw.billingPeriod !== undefined
      ? normalizeBillingPeriod(raw.billingPeriod)
      : existing?.billingPeriod ?? 'monthly';
  const price =
    billingPeriod === 'free'
      ? 0
      : raw.price !== undefined
        ? clampPrice(raw.price, currency, existing?.price ?? 0)
        : existing?.price ?? 0;
  const rawOldPrice =
    billingPeriod === 'free'
      ? 0
      : raw.oldPrice !== undefined
        ? clampPrice(raw.oldPrice, currency, existing?.oldPrice ?? 0)
        : existing?.oldPrice ?? 0;
  const oldPrice = rawOldPrice > price ? rawOldPrice : 0;

  const emoji = String(raw.emoji ?? existing?.emoji ?? '💎').trim().slice(0, 8) || '💎';
  const badge = String(raw.badge ?? existing?.badge ?? '').trim().slice(0, 28);
  const description = String(raw.description ?? existing?.description ?? '').trim().slice(0, 260);
  const annualDiscountPct =
    billingPeriod === 'monthly'
      ? clampInt(raw.annualDiscountPct ?? existing?.annualDiscountPct ?? 0, 0, 80, 0)
      : 0;
  const maxBots = clampInt(raw.maxBots ?? existing?.maxBots ?? 3, 1, 1000, 3);
  const maxSubscribers = clampInt(raw.maxSubscribers ?? existing?.maxSubscribers ?? 5000, 10, 10000000, 5000);
  const features =
    raw.features !== undefined
      ? normalizePlanFeatures(raw.features)
      : existing?.features ?? ['miniapp', 'ai_autoreply'];
  const rawAiLimit =
    raw.aiDailyLimit !== undefined
      ? clampInt(raw.aiDailyLimit, 0, 100000, 0)
      : existing?.aiDailyLimit ?? (features.includes('platform_ai') ? 100 : 0);
  const aiDailyLimit = features.includes('platform_ai') ? rawAiLimit : 0;
  const perks = raw.perks !== undefined ? normalizePlanPerks(raw.perks) : existing?.perks ?? [];
  const highlight = typeof raw.highlight === 'boolean' ? raw.highlight : existing?.highlight ?? false;
  const active = typeof raw.active === 'boolean' ? raw.active : existing?.active ?? true;
  const ctaLabel = String(raw.ctaLabel ?? existing?.ctaLabel ?? 'Tanlash').trim().slice(0, 36) || 'Tanlash';
  const ctaUrl = raw.ctaUrl !== undefined ? sanitizePlanUrl(raw.ctaUrl) : existing?.ctaUrl ?? '';
  const sortOrder = clampInt(raw.sortOrder ?? existing?.sortOrder ?? defaultSortOrder, 0, 9999, defaultSortOrder);

  const id =
    existing?.id ||
    `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    plan: {
      id,
      name,
      emoji,
      badge,
      description,
      price,
      oldPrice,
      currency,
      billingPeriod,
      annualDiscountPct,
      maxBots,
      maxSubscribers,
      aiDailyLimit,
      features,
      perks,
      highlight,
      active,
      ctaLabel,
      ctaUrl,
      sortOrder,
      createdAtMs: existing?.createdAtMs ?? now,
      updatedAtMs: now,
    },
  };
}

function sortPlans(plans: PlatformPlan[]): PlatformPlan[] {
  return [...plans].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
}

export async function getPlatformPlans(): Promise<PlatformPlan[]> {
  const stored = await getAppSetting<StoredPlansEnvelope | null>(PLATFORM_PLANS_SETTING_KEY, null);
  if (stored && typeof stored === 'object' && stored.initialized && Array.isArray(stored.plans)) {
    return sortPlans(
      stored.plans
        .filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string')
        .map((p, idx) => {
          // Ensure older saved plans without `features` receive smart defaults based on their ID/price
          const legacyFeatures: PlanFeatureKey[] = Array.isArray(p.features)
            ? p.features
            : p.price <= 0
              ? ['miniapp']
              : p.price >= 200000
                ? PLAN_FEATURE_CATALOG.map((f) => f.key)
                : ['live_clock', 'personal_autoreply', 'platform_ai', 'ai_autoreply', 'miniapp', 'force_sub', 'payments', 'promocodes', 'broadcast', 'analytics'];
          const normalized = normalizePlanInput(
            { ...(p as unknown as Record<string, unknown>), features: legacyFeatures },
            { ...p, features: legacyFeatures },
            idx + 1,
          );
          return normalized.plan || { ...p, features: legacyFeatures };
        }),
    );
  }
  const now = Date.now();
  const seeded: PlatformPlan[] = DEFAULT_PLATFORM_PLANS.map((p) => ({
    ...p,
    createdAtMs: now,
    updatedAtMs: now,
  }));
  await setAppSetting<StoredPlansEnvelope>(PLATFORM_PLANS_SETTING_KEY, {
    initialized: true,
    plans: seeded,
    updatedAtMs: now,
  });
  return seeded;
}

export async function savePlatformPlans(plans: PlatformPlan[]): Promise<PlatformPlan[]> {
  const sorted = sortPlans(plans);
  await setAppSetting<StoredPlansEnvelope>(PLATFORM_PLANS_SETTING_KEY, {
    initialized: true,
    plans: sorted,
    updatedAtMs: Date.now(),
  });
  return sorted;
}

// ---------------------------------------------------------------------------
// User Plan Assignments
// ---------------------------------------------------------------------------

export function normalizeTelegramUserId(raw: unknown): string {
  const cleaned = String(raw || '').trim().replace(/^tg_/i, '');
  if (!/^\d{4,16}$/.test(cleaned)) return '';
  return cleaned;
}

export async function listUserPlanAssignments(): Promise<UserPlanAssignment[]> {
  const stored = await getAppSetting<StoredAssignmentsEnvelope | null>(USER_ASSIGNMENTS_SETTING_KEY, null);
  if (!stored || !Array.isArray(stored.assignments)) return [];
  return stored.assignments.filter(
    (a) => a && typeof a.userId === 'string' && typeof a.planId === 'string',
  );
}

export async function assignUserPlan(input: {
  userId: string;
  planId: string;
  days?: number; // 0 = lifetime
  note?: string;
}): Promise<{ ok: boolean; assignment?: UserPlanAssignment; assignments?: UserPlanAssignment[]; error?: string }> {
  const userId = normalizeTelegramUserId(input.userId);
  if (!userId) {
    return { ok: false, error: 'Telegram foydalanuvchi ID raqami noto‘g‘ri (masalan: 123456789).' };
  }
  const plans = await getPlatformPlans();
  if (!plans.some((p) => p.id === input.planId)) {
    return { ok: false, error: 'Tanlangan tarif topilmadi.' };
  }
  const days = clampInt(input.days ?? 30, 0, 3650, 30);
  const now = Date.now();
  const assignment: UserPlanAssignment = {
    userId,
    planId: input.planId,
    note: String(input.note || '').trim().slice(0, 140),
    assignedAtMs: now,
    expiresAtMs: days > 0 ? now + days * 24 * 60 * 60 * 1000 : 0,
  };
  const existing = await listUserPlanAssignments();
  const next = [assignment, ...existing.filter((a) => a.userId !== userId)].slice(0, 2000);
  await setAppSetting<StoredAssignmentsEnvelope>(USER_ASSIGNMENTS_SETTING_KEY, {
    assignments: next,
    updatedAtMs: now,
  });
  return { ok: true, assignment, assignments: next };
}

export async function revokeUserPlan(userIdRaw: string): Promise<UserPlanAssignment[]> {
  const userId = normalizeTelegramUserId(userIdRaw);
  const existing = await listUserPlanAssignments();
  const next = existing.filter((a) => a.userId !== userId);
  await setAppSetting<StoredAssignmentsEnvelope>(USER_ASSIGNMENTS_SETTING_KEY, {
    assignments: next,
    updatedAtMs: Date.now(),
  });
  return next;
}

// ---------------------------------------------------------------------------
// Admin AI API Pool (encrypted at rest using cryptoBox.ts AES-256-GCM)
// ---------------------------------------------------------------------------

function defaultPool(): AdminAiPoolConfig {
  return {
    enabled: false,
    provider: 'auto',
    model: DEFAULT_AI_PERSONA.model || '',
    customBaseUrl: '',
    apiKeyEnc: '',
    apiKeyMasked: '',
    defaultDailyQuota: 200,
    totalCalls: 0,
    lastError: '',
    updatedAtMs: 0,
  };
}

export async function getAdminAiPoolRaw(): Promise<AdminAiPoolConfig> {
  const stored = await getAppSetting<Partial<AdminAiPoolConfig> | null>(ADMIN_AI_POOL_SETTING_KEY, null);
  if (!stored || typeof stored !== 'object') return defaultPool();
  return {
    enabled: Boolean(stored.enabled),
    provider: (stored.provider || 'auto') as AiProviderId,
    model: String(stored.model || '').slice(0, 120),
    customBaseUrl: String(stored.customBaseUrl || '').slice(0, 240),
    apiKeyEnc: String(stored.apiKeyEnc || ''),
    apiKeyMasked: String(stored.apiKeyMasked || '').slice(0, 32),
    defaultDailyQuota: clampInt(stored.defaultDailyQuota ?? 200, 1, 100000, 200),
    totalCalls: clampInt(stored.totalCalls ?? 0, 0, 1000000000, 0),
    lastError: String(stored.lastError || '').slice(0, 200),
    updatedAtMs: Number(stored.updatedAtMs || 0),
  };
}

export function toPublicAdminAiPool(cfg: AdminAiPoolConfig): PublicAdminAiPoolStatus {
  return {
    configured: Boolean(cfg.apiKeyEnc),
    enabled: Boolean(cfg.enabled && cfg.apiKeyEnc),
    provider: cfg.provider,
    model: cfg.model,
    customBaseUrl: cfg.customBaseUrl,
    apiKeyMasked: cfg.apiKeyMasked,
    defaultDailyQuota: cfg.defaultDailyQuota,
    totalCalls: cfg.totalCalls,
    lastError: cfg.lastError,
    updatedAtMs: cfg.updatedAtMs,
  };
}

export async function getAdminAiPoolStatus(): Promise<PublicAdminAiPoolStatus> {
  const raw = await getAdminAiPoolRaw();
  return toPublicAdminAiPool(raw);
}

export async function saveAdminAiPoolConfig(input: {
  enabled?: boolean;
  provider?: AiProviderId;
  model?: string;
  customBaseUrl?: string;
  apiKey?: string;
  defaultDailyQuota?: number;
  lastError?: string;
}): Promise<{ ok: boolean; status?: PublicAdminAiPoolStatus; error?: string }> {
  const current = await getAdminAiPoolRaw();
  const cleanCustomUrl =
    input.customBaseUrl !== undefined ? String(input.customBaseUrl || '').trim().slice(0, 240) : current.customBaseUrl;
  const incomingKey = input.apiKey !== undefined ? String(input.apiKey || '').trim() : '';
  const providerCandidate = (input.provider || current.provider || 'auto') as AiProviderId;

  if (providerCandidate === 'custom' && cleanCustomUrl && !isSafeCustomHttpsUrl(cleanCustomUrl)) {
    return { ok: false, error: 'Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi.' };
  }

  let apiKeyEnc = current.apiKeyEnc;
  let apiKeyMasked = current.apiKeyMasked;
  let resolvedProvider = providerCandidate;

  if (incomingKey) {
    if (incomingKey.length < 8) {
      return { ok: false, error: 'API kalit juda qisqa.' };
    }
    apiKeyEnc = await encryptSecret(incomingKey);
    apiKeyMasked = maskApiKey(incomingKey);
    resolvedProvider = detectProviderFromKey(incomingKey, providerCandidate, cleanCustomUrl);
  }

  const next: AdminAiPoolConfig = {
    enabled:
      input.enabled !== undefined
        ? Boolean(input.enabled) && Boolean(apiKeyEnc)
        : current.enabled && Boolean(apiKeyEnc),
    provider: resolvedProvider,
    model: input.model !== undefined ? String(input.model || '').trim().slice(0, 120) : current.model,
    customBaseUrl: cleanCustomUrl,
    apiKeyEnc,
    apiKeyMasked,
    defaultDailyQuota:
      input.defaultDailyQuota !== undefined
        ? clampInt(input.defaultDailyQuota, 1, 100000, current.defaultDailyQuota)
        : current.defaultDailyQuota,
    totalCalls: current.totalCalls,
    lastError: input.lastError !== undefined ? String(input.lastError).slice(0, 200) : '',
    updatedAtMs: Date.now(),
  };

  await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, next);
  return { ok: true, status: toPublicAdminAiPool(next) };
}

export async function clearAdminAiPoolConfig(): Promise<PublicAdminAiPoolStatus> {
  const fresh = defaultPool();
  fresh.updatedAtMs = Date.now();
  await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, fresh);
  return toPublicAdminAiPool(fresh);
}

// ---------------------------------------------------------------------------
// Daily Usage & Entitlement Resolution
// ---------------------------------------------------------------------------

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getDailyUsage(): Promise<DailyAiUsageEnvelope> {
  const today = todayKey();
  const stored = await getAppSetting<DailyAiUsageEnvelope | null>(DAILY_AI_USAGE_SETTING_KEY, null);
  if (!stored || stored.dateKey !== today || !stored.counts || typeof stored.counts !== 'object') {
    return { dateKey: today, counts: {} };
  }
  return stored;
}

export async function getUserEntitlements(ownerKeyOrId: string | null | undefined): Promise<UserEntitlements> {
  const userId = normalizeTelegramUserId(ownerKeyOrId);
  const [plans, assignments, pool, usage] = await Promise.all([
    getPlatformPlans(),
    listUserPlanAssignments(),
    getAdminAiPoolRaw(),
    getDailyUsage(),
  ]);

  const assignment = userId ? assignments.find((a) => a.userId === userId) : undefined;
  const now = Date.now();
  const isExpired = Boolean(assignment && assignment.expiresAtMs > 0 && assignment.expiresAtMs <= now);

  let resolvedPlan: PlatformPlan | undefined;
  let isDefaultFree = false;
  if (assignment && !isExpired) {
    resolvedPlan = plans.find((p) => p.id === assignment.planId);
  }
  if (!resolvedPlan) {
    isDefaultFree = true;
    resolvedPlan =
      plans.find((p) => p.active && p.billingPeriod === 'free') ||
      plans.find((p) => p.active && p.price === 0) ||
      {
        id: 'default-free',
        name: 'Start',
        emoji: '🌱',
        badge: 'Bepul',
        description: '',
        price: 0,
        oldPrice: 0,
        currency: 'UZS',
        billingPeriod: 'free',
        annualDiscountPct: 0,
        maxBots: 1,
        maxSubscribers: 500,
        aiDailyLimit: 0,
        features: ['miniapp'],
        perks: [],
        highlight: false,
        active: true,
        ctaLabel: '',
        ctaUrl: '',
        sortOrder: 0,
        createdAtMs: 0,
        updatedAtMs: 0,
      };
  }

  const features = Array.isArray(resolvedPlan.features) ? resolvedPlan.features : [];
  const hasPlatformAi = features.includes('platform_ai');
  const aiDailyLimit = hasPlatformAi
    ? resolvedPlan.aiDailyLimit > 0
      ? resolvedPlan.aiDailyLimit
      : pool.defaultDailyQuota
    : 0;
  const aiUsedToday = userId ? Number(usage.counts[userId] || 0) : 0;
  const aiRemainingToday = Math.max(0, aiDailyLimit - aiUsedToday);

  return {
    userId,
    planId: resolvedPlan.id,
    planName: resolvedPlan.name,
    planEmoji: resolvedPlan.emoji,
    planBadge: resolvedPlan.badge,
    isDefaultFree,
    isExpired,
    expiresAtMs: assignment && !isExpired ? assignment.expiresAtMs : 0,
    maxBots: resolvedPlan.maxBots,
    maxSubscribers: resolvedPlan.maxSubscribers,
    features,
    aiDailyLimit,
    aiUsedToday,
    aiRemainingToday,
    platformAiReady: Boolean(hasPlatformAi && pool.enabled && pool.apiKeyEnc && aiRemainingToday > 0),
    platformAiProvider: pool.provider,
    platformAiModel: pool.model,
  };
}

/**
 * Resolves the Admin panel's encrypted AI API key strictly server-side
 * ONLY when the user's active plan includes `platform_ai` and daily quota remains.
 */
export async function resolvePlatformAiForUser(
  ownerKeyOrId: string | null | undefined,
  options?: { isOwnerAdmin?: boolean },
): Promise<
  | {
      ok: true;
      apiKey: string;
      provider: AiProviderId;
      model: string;
      customBaseUrl: string;
      dailyLimit: number;
      usedToday: number;
    }
  | { ok: false; error: string }
> {
  const pool = await getAdminAiPoolRaw();
  if (!pool.enabled || !pool.apiKeyEnc) {
    return { ok: false, error: 'Admin panelidagi umumiy AI API hali ulanmagan.' };
  }

  const entitlements = await getUserEntitlements(ownerKeyOrId);
  if (!options?.isOwnerAdmin && !entitlements.features.includes('platform_ai')) {
    return {
      ok: false,
      error: `Sizning «${entitlements.planName}» tarifingizda Admin AI API funksiyasi yoqilmagan.`,
    };
  }
  if (!options?.isOwnerAdmin && entitlements.aiRemainingToday <= 0) {
    return {
      ok: false,
      error: `Bugungi AI kvotangiz tugadi (${entitlements.aiDailyLimit}/${entitlements.aiDailyLimit}). Ertaga yangilanadi.`,
    };
  }

  const apiKey = await decryptSecret(pool.apiKeyEnc);
  if (!apiKey) {
    return { ok: false, error: 'Admin AI API kalitini ochishda xatolik — admin qayta ulashi kerak.' };
  }

  return {
    ok: true,
    apiKey,
    provider: pool.provider,
    model: pool.model,
    customBaseUrl: pool.customBaseUrl,
    dailyLimit: options?.isOwnerAdmin ? 999999 : entitlements.aiDailyLimit,
    usedToday: entitlements.aiUsedToday,
  };
}

export async function recordPlatformAiUsage(ownerKeyOrId: string | null | undefined, errorMsg = ''): Promise<void> {
  const userId = normalizeTelegramUserId(ownerKeyOrId);
  const [pool, usage] = await Promise.all([getAdminAiPoolRaw(), getDailyUsage()]);

  if (errorMsg) {
    pool.lastError = String(errorMsg).slice(0, 200);
    await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, pool);
    return;
  }

  pool.totalCalls = (pool.totalCalls || 0) + 1;
  pool.lastError = '';
  if (userId) {
    usage.counts[userId] = (Number(usage.counts[userId]) || 0) + 1;
  }
  await Promise.all([
    setAppSetting(ADMIN_AI_POOL_SETTING_KEY, pool),
    setAppSetting(DAILY_AI_USAGE_SETTING_KEY, usage),
  ]);
}
