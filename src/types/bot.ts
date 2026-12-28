export interface AppTimestamp {
  seconds: number;
  nanoseconds: number;
  toDate: () => Date;
  toMillis: () => number;
  toJSON?: () => { seconds: number; nanoseconds: number; type: string };
}

export type Timestamp = AppTimestamp;

export type BotCategory =
  | 'Savdo'
  | 'Ovqatlanish'
  | 'Xizmatlar'
  | 'Ta’lim'
  | 'Biznes va CRM'
  | 'Hamjamiyat'
  | 'Maxsus';

export type BotStatus = 'draft' | 'active' | 'paused';
export type BotLanguage = 'uz' | 'ru' | 'en' | 'multi';
export type KeyboardType = 'inline' | 'reply';

export type ButtonAction =
  | 'node'
  | 'catalog'
  | 'cart'
  | 'checkout'
  | 'url'
  | 'phone'
  | 'location'
  | 'message';

export type PaymentMethod =
  | 'click'
  | 'payme'
  | 'uzum'
  | 'stars'
  | 'octo'
  | 'cryptobot'
  | 'cash';

export type PaymentStatus = 'pending' | 'paid' | 'refunded';
export type OrderStatus = 'new' | 'confirmed' | 'delivering' | 'completed' | 'cancelled';
export type OrderSource = 'simulator' | 'manual' | 'demo';
export type BroadcastSegment = 'all' | 'buyers' | 'new';

export interface BotButton {
  id: string;
  emoji: string;
  label: string;
  action: ButtonAction;
  target: string; // nodeId, URL, or message text
}

export interface BotButtonRow {
  id: string;
  buttons: BotButton[];
}

export interface BotNode {
  id: string;
  title: string;
  text: string;
  keyboardType: KeyboardType;
  rows: BotButtonRow[];
}

export interface BotCommand {
  command: string;
  description: string;
  targetNodeId: string;
}

export interface BotTrigger {
  id: string;
  keywords: string; // comma-separated keywords
  response: string;
  targetNodeId: string;
  enabled: boolean;
}

export interface PaymentProviderConfig {
  id: Exclude<PaymentMethod, 'cash'>;
  enabled: boolean;
  mode: 'test' | 'live';
  merchantId: string;
  serviceId: string;
  commissionPercent: number;
}

export interface BotPaymentsConfig {
  currency: 'UZS' | 'USD';
  minOrder: number;
  deliveryFee: number;
  freeDeliveryFrom: number;
  autoReceipt: boolean;
  autoInviteChannel: boolean;
  cashEnabled: boolean;
  providers: PaymentProviderConfig[];
}

export interface PromoCode {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxUses: number;
  usedCount: number;
  enabled: boolean;
}

export interface BotMarketingConfig {
  forceSubEnabled: boolean;
  forceSubChannels: string[];
  referralEnabled: boolean;
  referralBonus: number;
  cashbackPercent: number;
  promoCodes: PromoCode[];
}

export interface BotSettingsConfig {
  phone: string;
  address: string;
  workHours: string;
  webhookConnected: boolean;
  adminIds: string[];
  notificationsEnabled: boolean;
}

export interface BotStats {
  subscribers: number;
  activeToday: number;
  totalOrders: number;
  totalRevenue: number;
  conversionRate: number;
  demoSeeded: boolean;
}

export interface BotRecord {
  id: string;
  ownerId: string;
  name: string;
  username: string;
  description: string;
  templateId: string;
  category: BotCategory;
  avatarEmoji: string;
  accentColor: string;
  status: BotStatus;
  language: BotLanguage;
  startNodeId: string;
  nodes: BotNode[];
  commands: BotCommand[];
  triggers: BotTrigger[];
  payments: BotPaymentsConfig;
  marketing: BotMarketingConfig;
  settings: BotSettingsConfig;
  stats: BotStats;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CatalogItem {
  id: string;
  botId: string;
  ownerId: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  imageUrl?: string;
  mediaType?: 'product' | 'movie';
  movieCode?: string;
  videoUrl?: string;
  year?: number;
  duration?: string;
  quality?: string;
  rating?: number;
  isVip?: boolean;
  price: number;
  oldPrice: number;
  inStock: boolean;
  salesCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BotOrder {
  id: string;
  botId: string;
  ownerId: string;
  orderNumber: string;
  customerName: string;
  customerUsername: string;
  customerPhone: string;
  itemsSummary: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  promoCode: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  source: OrderSource;
  note: string;
  dayOffset: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BroadcastRecord {
  id: string;
  botId: string;
  ownerId: string;
  title: string;
  message: string;
  segment: BroadcastSegment;
  buttonText: string;
  buttonUrl: string;
  recipientCount: number;
  deliveredCount: number;
  clickCount: number;
  status: 'sent' | 'scheduled';
  createdAt?: Timestamp;
}

export interface TemplateCatalogSeed {
  name: string;
  description: string;
  category: string;
  emoji: string;
  imageUrl?: string;
  mediaType?: 'product' | 'movie';
  movieCode?: string;
  videoUrl?: string;
  year?: number;
  duration?: string;
  quality?: string;
  rating?: number;
  isVip?: boolean;
  price: number;
  oldPrice?: number;
}

export type TemplateFeatureTag =
  | 'Savatcha'
  | 'Navbat / Bron'
  | 'Obuna / VIP'
  | 'Test / Quiz'
  | 'Yetkazish'
  | 'Majburiy obuna';

export interface BotTemplate {
  id: string;
  name: string;
  shortTagline: string;
  description: string;
  category: Exclude<BotCategory, 'Maxsus'>;
  avatarEmoji: string;
  accentColor: string;
  coverImage?: string;
  defaultUsername: string;
  featured?: boolean;
  isNew?: boolean;
  bestFor?: string;
  launchMinutes?: number;
  featureTags?: TemplateFeatureTag[];
  proIdeas?: string[];
  highlights: string[];
  recommendedPayments: PaymentMethod[];
  startNodeId: string;
  nodes: BotNode[];
  commands: BotCommand[];
  triggers: BotTrigger[];
  sampleItems: TemplateCatalogSeed[];
  defaultDeliveryFee: number;
  defaultMinOrder: number;
  defaultCashback: number;
  defaultReferralBonus: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  plan: 'free' | 'pro' | 'business';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Shared validation boundaries synchronized between frontend and Render PostgreSQL API
export const LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  USERNAME_PATTERN: /^[a-zA-Z][a-zA-Z0-9_]{2,63}$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{3,8}$/,
  BOT_NAME_MIN: 2,
  BOT_NAME_MAX: 80,
  BOT_USERNAME_MIN: 3,
  BOT_USERNAME_MAX: 64,
  BOT_DESC_MAX: 400,
  MAX_NODES: 25,
  MAX_COMMANDS: 15,
  MAX_TRIGGERS: 25,
  MAX_PROVIDERS: 8,
  MAX_FORCE_SUB_CHANNELS: 5,
  MAX_PROMO_CODES: 20,
  MAX_ADMIN_IDS: 10,
  ITEM_NAME_MAX: 120,
  ITEM_DESC_MAX: 400,
  ITEM_CATEGORY_MAX: 60,
  MAX_PRICE: 1_000_000_000,
  ORDER_CUSTOMER_NAME_MAX: 100,
  ORDER_USERNAME_MAX: 64,
  ORDER_PHONE_MAX: 32,
  ORDER_SUMMARY_MAX: 500,
  ORDER_NOTE_MAX: 300,
  BROADCAST_TITLE_MAX: 120,
  BROADCAST_MESSAGE_MAX: 2000,
  BROADCAST_BTN_TEXT_MAX: 64,
  BROADCAST_BTN_URL_MAX: 300,
} as const;
