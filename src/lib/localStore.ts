import type { AppTimestamp as Timestamp } from '../types/bot';
import type {
  BotOrder,
  BotRecord,
  BotTemplate,
  BroadcastRecord,
  BroadcastSegment,
  CatalogItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '../types/bot';
import { FORCE_SUB_TEMPLATE_IDS, VIP_AUTO_TEMPLATE_IDS } from '../data/templates';
import { LIMITS } from '../types/bot';
import {
  buildDefaultProviders,
  clampNumber,
  clampString,
  generateSafeId,
  sanitizeUsername,
} from './format';

const STORAGE_KEY = 'botusta_local_v1';
export const LOCAL_UID = 'local';
let activeStoreOwner = 'guest';
let remoteWriteQueue: Promise<void> = Promise.resolve();

function getStorageKey(): string {
  return activeStoreOwner === 'guest' ? STORAGE_KEY : `${STORAGE_KEY}_tg_${activeStoreOwner}`;
}

function getLocalOwnerId(): string {
  return activeStoreOwner === 'guest' ? LOCAL_UID : `tg_${activeStoreOwner}`;
}

export function setLocalStoreOwner(telegramUserId?: string | null): void {
  const clean = String(telegramUserId || '').replace(/[^0-9]/g, '').slice(0, 24);
  activeStoreOwner = clean || 'guest';
}

export function getLocalDatabaseSnapshot(): LocalDatabase {
  return readDB();
}

export function replaceLocalDatabase(data: unknown): void {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const source = data as Partial<LocalDatabase>;
  writeDB({
    bots: Array.isArray(source.bots) ? source.bots : [],
    items: Array.isArray(source.items) ? source.items : [],
    orders: Array.isArray(source.orders) ? source.orders : [],
    broadcasts: Array.isArray(source.broadcasts) ? source.broadcasts : [],
  }, false);
}

type StoredBot = Omit<BotRecord, 'createdAt' | 'updatedAt'> & {
  createdAtMs: number;
  updatedAtMs: number;
};

type StoredItem = Omit<CatalogItem, 'createdAt' | 'updatedAt'> & {
  createdAtMs: number;
  updatedAtMs: number;
};

type StoredOrder = Omit<BotOrder, 'createdAt' | 'updatedAt'> & {
  createdAtMs: number;
  updatedAtMs: number;
};

type StoredBroadcast = Omit<BroadcastRecord, 'createdAt'> & {
  createdAtMs: number;
};

interface LocalDatabase {
  bots: StoredBot[];
  items: StoredItem[];
  orders: StoredOrder[];
  broadcasts: StoredBroadcast[];
}

function makeFakeTimestamp(ms: number): Timestamp {
  return {
    seconds: Math.floor(ms / 1000),
    nanoseconds: (ms % 1000) * 1_000_000,
    toDate: () => new Date(ms),
    toMillis: () => ms,
    isEqual: (other: Timestamp) => other?.toMillis?.() === ms,
    valueOf: () => String(ms),
    toJSON: () => ({ seconds: Math.floor(ms / 1000), nanoseconds: 0, type: 'local' }),
  } as unknown as Timestamp;
}

function readDB(): LocalDatabase {
  if (typeof window === 'undefined') {
    return { bots: [], items: [], orders: [], broadcasts: [] };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey());
    if (!raw) return { bots: [], items: [], orders: [], broadcasts: [] };
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      bots: Array.isArray(parsed.bots) ? parsed.bots : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      broadcasts: Array.isArray(parsed.broadcasts) ? parsed.broadcasts : [],
    };
  } catch {
    return { bots: [], items: [], orders: [], broadcasts: [] };
  }
}

function writeDB(db: LocalDatabase, syncRemote = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(), JSON.stringify(db));
  } catch {
    window.dispatchEvent(new CustomEvent('botusta:sync-error', {
      detail: 'Qurilma xotirasiga yozib bo‘lmadi. Bulutga saqlash davom ettiriladi.',
    }));
  }

  if (syncRemote && activeStoreOwner !== 'guest') {
    const snapshot = JSON.stringify({ data: db });
    remoteWriteQueue = remoteWriteQueue.then(async () => {
      const response = await fetch('/api/user-data', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
        body: snapshot,
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        window.dispatchEvent(new CustomEvent('botusta:sync-error', {
          detail: result?.error || 'Ma’lumotlarni serverga saqlab bo‘lmadi.',
        }));
      } else {
        window.dispatchEvent(new CustomEvent('botusta:sync-saved'));
      }
    }).catch(() => {
      window.dispatchEvent(new CustomEvent('botusta:sync-error', {
        detail: 'Internet yoki server bilan aloqa uzildi. Ma’lumot qurilmada saqlandi.',
      }));
    });
  }
}

function hydrateBot(b: StoredBot): BotRecord {
  const { createdAtMs, updatedAtMs, ...rest } = b;
  return {
    ...rest,
    createdAt: makeFakeTimestamp(createdAtMs),
    updatedAt: makeFakeTimestamp(updatedAtMs),
  };
}

function hydrateItem(i: StoredItem): CatalogItem {
  const { createdAtMs, updatedAtMs, ...rest } = i;
  return {
    ...rest,
    createdAt: makeFakeTimestamp(createdAtMs),
    updatedAt: makeFakeTimestamp(updatedAtMs),
  };
}

function hydrateOrder(o: StoredOrder): BotOrder {
  const { createdAtMs, updatedAtMs, ...rest } = o;
  return {
    ...rest,
    createdAt: makeFakeTimestamp(createdAtMs),
    updatedAt: makeFakeTimestamp(updatedAtMs),
  };
}

function hydrateBroadcast(b: StoredBroadcast): BroadcastRecord {
  const { createdAtMs, ...rest } = b;
  return {
    ...rest,
    createdAt: makeFakeTimestamp(createdAtMs),
  };
}

export function listLocalBots(): BotRecord[] {
  return readDB()
    .bots.slice()
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .map(hydrateBot);
}

export function listLocalItems(botId: string): CatalogItem[] {
  return readDB()
    .items.filter((i) => i.botId === botId)
    .map(hydrateItem);
}

export function listLocalOrders(botId: string): BotOrder[] {
  return readDB()
    .orders.filter((o) => o.botId === botId)
    .sort((a, b) => {
      if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
      return b.createdAtMs - a.createdAtMs;
    })
    .map(hydrateOrder);
}

export function listLocalBroadcasts(botId: string): BroadcastRecord[] {
  return readDB()
    .broadcasts.filter((b) => b.botId === botId)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map(hydrateBroadcast);
}

export function createLocalBotFromTemplate(
  template: BotTemplate,
  customName?: string,
  customUsername?: string,
  forceSub?: { enabled: boolean; channels: string[] },
): BotRecord {
  const db = readDB();
  const botId = generateSafeId('lbot');
  const now = Date.now();
  const name = clampString(customName || template.name, LIMITS.BOT_NAME_MAX);
  const safeName = name.length >= LIMITS.BOT_NAME_MIN ? name : template.name;
  const username = sanitizeUsername(customUsername || template.defaultUsername);
  const effectiveForceSubEnabled = forceSub
    ? Boolean(forceSub.enabled)
    : FORCE_SUB_TEMPLATE_IDS.has(template.id);
  const effectiveForceSubChannels = forceSub
    ? forceSub.channels.map((c) => c.trim()).filter(Boolean).slice(0, LIMITS.MAX_FORCE_SUB_CHANNELS)
    : effectiveForceSubEnabled
      ? ['@rasmiy_kanal']
      : [];

  const storedBot: StoredBot = {
    id: botId,
    ownerId: getLocalOwnerId(),
    name: safeName,
    username,
    description: clampString(template.description, LIMITS.BOT_DESC_MAX),
    templateId: template.id,
    category: template.category,
    avatarEmoji: clampString(template.avatarEmoji, 16) || '🤖',
    accentColor: LIMITS.HEX_COLOR_PATTERN.test(template.accentColor)
      ? template.accentColor
      : '#0284C7',
    status: 'active',
    language: 'uz',
    startNodeId: template.startNodeId,
    nodes: structuredClone(template.nodes.slice(0, LIMITS.MAX_NODES)),
    commands: structuredClone(template.commands.slice(0, LIMITS.MAX_COMMANDS)),
    triggers: structuredClone(template.triggers.slice(0, LIMITS.MAX_TRIGGERS)),
    payments: {
      currency: 'UZS',
      minOrder: template.defaultMinOrder,
      deliveryFee: template.defaultDeliveryFee,
      freeDeliveryFrom: template.defaultDeliveryFee > 0 ? 300000 : 0,
      autoReceipt: true,
      autoInviteChannel: VIP_AUTO_TEMPLATE_IDS.has(template.id),
      cashEnabled: template.category !== 'Hamjamiyat',
      providers: buildDefaultProviders(template.recommendedPayments),
    },
    marketing: {
      forceSubEnabled: effectiveForceSubEnabled,
      forceSubChannels: effectiveForceSubChannels,
      referralEnabled: template.defaultReferralBonus > 0,
      referralBonus: template.defaultReferralBonus,
      cashbackPercent: template.defaultCashback,
      promoCodes: [
        {
          id: generateSafeId('pr'),
          code: 'SALOM10',
          type: 'percent',
          value: 10,
          maxUses: 100,
          usedCount: 0,
          enabled: true,
        },
      ],
    },
    settings: {
      phone: '+998 90 123 45 67',
      address: 'Toshkent shahri',
      workHours: '09:00 – 22:00',
      webhookConnected: false,
      adminIds: [],
      notificationsEnabled: true,
    },
    stats: {
      subscribers: 0,
      activeToday: 0,
      totalOrders: 0,
      totalRevenue: 0,
      conversionRate: 0,
      demoSeeded: false,
    },
    createdAtMs: now,
    updatedAtMs: now,
  };

  const seededItems: StoredItem[] = template.sampleItems.slice(0, 10).map((item) => ({
    id: generateSafeId('litm'),
    botId,
    ownerId: getLocalOwnerId(),
    name: clampString(item.name, LIMITS.ITEM_NAME_MAX),
    description: clampString(item.description, LIMITS.ITEM_DESC_MAX),
    category: clampString(item.category, LIMITS.ITEM_CATEGORY_MAX) || 'Umumiy',
    emoji: clampString(item.emoji, 16) || '📦',
    imageUrl: clampString(item.imageUrl || '', 500),
    mediaType: item.mediaType === 'movie' ? 'movie' : 'product',
    movieCode: clampString(item.movieCode || '', 24),
    videoUrl: clampString(item.videoUrl || '', 500),
    year: clampNumber(item.year ?? 0, 0, 2100),
    duration: clampString(item.duration || '', 40),
    quality: clampString(item.quality || '', 24),
    rating: clampNumber(item.rating ?? 0, 0, 10),
    isVip: Boolean(item.isVip),
    price: clampNumber(item.price, 0, LIMITS.MAX_PRICE),
    oldPrice: clampNumber(item.oldPrice ?? 0, 0, LIMITS.MAX_PRICE),
    inStock: true,
    salesCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  }));

  db.bots.unshift(storedBot);
  db.items.push(...seededItems);
  writeDB(db);
  return hydrateBot(storedBot);
}

export function createLocalBlankBot(
  name: string,
  username: string,
  emoji = '🤖',
  forceSub?: { enabled: boolean; channels: string[] },
): BotRecord {
  const db = readDB();
  const botId = generateSafeId('lbot');
  const now = Date.now();
  const cleanName = clampString(name, LIMITS.BOT_NAME_MAX);
  const safeName = cleanName.length >= LIMITS.BOT_NAME_MIN ? cleanName : 'Mening Botim';
  const cleanUsername = sanitizeUsername(username);
  const effectiveForceSubEnabled = Boolean(forceSub?.enabled);
  const effectiveForceSubChannels = effectiveForceSubEnabled
    ? (forceSub?.channels || []).map((c) => c.trim()).filter(Boolean).slice(0, LIMITS.MAX_FORCE_SUB_CHANNELS)
    : [];

  const storedBot: StoredBot = {
    id: botId,
    ownerId: getLocalOwnerId(),
    name: safeName,
    username: cleanUsername,
    description: 'Noldan yaratilgan maxsus Telegram bot (AI siz, to‘liq shablon asosida).',
    templateId: 'custom',
    category: 'Maxsus',
    avatarEmoji: clampString(emoji, 16) || '🤖',
    accentColor: '#0284C7',
    status: 'draft',
    language: 'uz',
    startNodeId: 'start',
    nodes: [
      {
        id: 'start',
        title: 'Asosiy menyu',
        text: `Assalomu alaykum, {ism}! 👋\n\n*${safeName}* botiga xush kelibsiz.\nKerakli bo‘limni tanlang:`,
        keyboardType: 'inline',
        rows: [
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '🛍️', label: 'Katalog', action: 'catalog', target: 'all' },
              { id: generateSafeId('b'), emoji: '📞', label: 'Aloqa', action: 'node', target: 'contact' },
            ],
          },
        ],
      },
      {
        id: 'contact',
        title: 'Aloqa',
        text: '📞 Biz bilan bog‘lanish uchun telefon raqamingizni yuboring.',
        keyboardType: 'inline',
        rows: [
          {
            id: generateSafeId('r'),
            buttons: [
              { id: generateSafeId('b'), emoji: '⬅️', label: 'Orqaga', action: 'node', target: 'start' },
            ],
          },
        ],
      },
    ],
    commands: [{ command: 'start', description: 'Botni boshlash', targetNodeId: 'start' }],
    triggers: [],
    payments: {
      currency: 'UZS',
      minOrder: 0,
      deliveryFee: 0,
      freeDeliveryFrom: 0,
      autoReceipt: true,
      autoInviteChannel: false,
      cashEnabled: true,
      providers: buildDefaultProviders(['click', 'payme']),
    },
    marketing: {
      forceSubEnabled: effectiveForceSubEnabled,
      forceSubChannels: effectiveForceSubChannels,
      referralEnabled: false,
      referralBonus: 10000,
      cashbackPercent: 0,
      promoCodes: [],
    },
    settings: {
      phone: '',
      address: '',
      workHours: '09:00 – 18:00',
      webhookConnected: false,
      adminIds: [],
      notificationsEnabled: true,
    },
    stats: {
      subscribers: 0,
      activeToday: 0,
      totalOrders: 0,
      totalRevenue: 0,
      conversionRate: 0,
      demoSeeded: false,
    },
    createdAtMs: now,
    updatedAtMs: now,
  };

  db.bots.unshift(storedBot);
  writeDB(db);
  return hydrateBot(storedBot);
}

export function updateLocalBotFields(
  botId: string,
  patch: Partial<
    Pick<
      BotRecord,
      | 'name'
      | 'username'
      | 'description'
      | 'avatarEmoji'
      | 'accentColor'
      | 'status'
      | 'language'
      | 'startNodeId'
      | 'nodes'
      | 'commands'
      | 'triggers'
      | 'payments'
      | 'marketing'
      | 'settings'
      | 'stats'
    >
  >,
): void {
  const db = readDB();
  const idx = db.bots.findIndex((b) => b.id === botId);
  if (idx < 0) return;
  const current = db.bots[idx];
  db.bots[idx] = {
    ...current,
    ...(patch.name !== undefined ? { name: clampString(patch.name, LIMITS.BOT_NAME_MAX) } : {}),
    ...(patch.username !== undefined ? { username: sanitizeUsername(patch.username) } : {}),
    ...(patch.description !== undefined
      ? { description: clampString(patch.description, LIMITS.BOT_DESC_MAX) }
      : {}),
    ...(patch.avatarEmoji !== undefined
      ? { avatarEmoji: clampString(patch.avatarEmoji, 16) || '🤖' }
      : {}),
    ...(patch.accentColor !== undefined
      ? {
          accentColor: LIMITS.HEX_COLOR_PATTERN.test(patch.accentColor)
            ? patch.accentColor
            : '#0284C7',
        }
      : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.language !== undefined ? { language: patch.language } : {}),
    ...(patch.startNodeId !== undefined ? { startNodeId: patch.startNodeId } : {}),
    ...(patch.nodes !== undefined ? { nodes: patch.nodes.slice(0, LIMITS.MAX_NODES) } : {}),
    ...(patch.commands !== undefined ? { commands: patch.commands.slice(0, LIMITS.MAX_COMMANDS) } : {}),
    ...(patch.triggers !== undefined ? { triggers: patch.triggers.slice(0, LIMITS.MAX_TRIGGERS) } : {}),
    ...(patch.payments !== undefined
      ? {
          payments: {
            ...patch.payments,
            providers: patch.payments.providers.slice(0, LIMITS.MAX_PROVIDERS),
          },
        }
      : {}),
    ...(patch.marketing !== undefined
      ? {
          marketing: {
            ...patch.marketing,
            forceSubChannels: patch.marketing.forceSubChannels.slice(0, LIMITS.MAX_FORCE_SUB_CHANNELS),
            promoCodes: patch.marketing.promoCodes.slice(0, LIMITS.MAX_PROMO_CODES),
          },
        }
      : {}),
    ...(patch.settings !== undefined
      ? {
          settings: {
            ...patch.settings,
            adminIds: patch.settings.adminIds.slice(0, LIMITS.MAX_ADMIN_IDS),
          },
        }
      : {}),
    ...(patch.stats !== undefined ? { stats: patch.stats } : {}),
    updatedAtMs: Date.now(),
  };
  writeDB(db);
}

export function deleteLocalBotCascade(botId: string): void {
  const db = readDB();
  db.bots = db.bots.filter((b) => b.id !== botId);
  db.items = db.items.filter((i) => i.botId !== botId);
  db.orders = db.orders.filter((o) => o.botId !== botId);
  db.broadcasts = db.broadcasts.filter((b) => b.botId !== botId);
  writeDB(db);
}

export function saveLocalCatalogItem(
  botId: string,
  data: {
    id?: string;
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
  },
): CatalogItem {
  const db = readDB();
  const now = Date.now();
  const cleanName = clampString(data.name, LIMITS.ITEM_NAME_MAX) || 'Mahsulot';
  const cleanDesc = clampString(data.description, LIMITS.ITEM_DESC_MAX);
  const cleanCat = clampString(data.category, LIMITS.ITEM_CATEGORY_MAX) || 'Umumiy';
  const cleanEmoji = clampString(data.emoji, 16) || '📦';
  const cleanImageUrl = clampString(data.imageUrl || '', 500);
  const mediaType = data.mediaType === 'movie' ? 'movie' : 'product';
  const movieCode = clampString(data.movieCode || '', 24);
  const videoUrl = clampString(data.videoUrl || '', 500);
  const year = clampNumber(data.year ?? 0, 0, 2100);
  const duration = clampString(data.duration || '', 40);
  const quality = clampString(data.quality || '', 24);
  const rating = clampNumber(data.rating ?? 0, 0, 10);
  const isVip = Boolean(data.isVip);
  const price = clampNumber(data.price, 0, LIMITS.MAX_PRICE);
  const oldPrice = clampNumber(data.oldPrice, 0, LIMITS.MAX_PRICE);

  if (data.id) {
    const idx = db.items.findIndex((i) => i.id === data.id && i.botId === botId);
    if (idx >= 0) {
      db.items[idx] = {
        ...db.items[idx],
        name: cleanName,
        description: cleanDesc,
        category: cleanCat,
        emoji: cleanEmoji,
        imageUrl: cleanImageUrl,
        mediaType,
        movieCode,
        videoUrl,
        year,
        duration,
        quality,
        rating,
        isVip,
        price,
        oldPrice,
        inStock: Boolean(data.inStock),
        updatedAtMs: now,
      };
      writeDB(db);
      return hydrateItem(db.items[idx]);
    }
  }

  const stored: StoredItem = {
    id: data.id || generateSafeId('litm'),
    botId,
    ownerId: getLocalOwnerId(),
    name: cleanName,
    description: cleanDesc,
    category: cleanCat,
    emoji: cleanEmoji,
    imageUrl: cleanImageUrl,
    mediaType,
    movieCode,
    videoUrl,
    year,
    duration,
    quality,
    rating,
    isVip,
    price,
    oldPrice,
    inStock: Boolean(data.inStock),
    salesCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
  db.items.push(stored);
  writeDB(db);
  return hydrateItem(stored);
}

export function deleteLocalCatalogItem(botId: string, itemId: string): void {
  const db = readDB();
  db.items = db.items.filter((i) => !(i.botId === botId && i.id === itemId));
  writeDB(db);
}

export function createLocalOrder(
  bot: BotRecord,
  input: {
    customerName: string;
    customerUsername: string;
    customerPhone: string;
    itemsSummary: string;
    itemCount: number;
    subtotal: number;
    discount: number;
    deliveryFee: number;
    promoCode: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    source: 'simulator' | 'manual';
    note: string;
  },
): BotOrder {
  const db = readDB();
  const now = Date.now();
  const orderId = generateSafeId('lord');
  const orderNumber = `BU-${Math.floor(1000 + Math.random() * 9000)}`;
  const subtotal = clampNumber(input.subtotal, 0, LIMITS.MAX_PRICE);
  const discount = clampNumber(input.discount, 0, subtotal);
  const deliveryFee = clampNumber(input.deliveryFee, 0, 100_000_000);
  const total = Math.max(0, subtotal - discount + deliveryFee);

  const stored: StoredOrder = {
    id: orderId,
    botId: bot.id,
    ownerId: getLocalOwnerId(),
    orderNumber,
    customerName: clampString(input.customerName, LIMITS.ORDER_CUSTOMER_NAME_MAX) || 'Mijoz',
    customerUsername: clampString(input.customerUsername, LIMITS.ORDER_USERNAME_MAX),
    customerPhone: clampString(input.customerPhone, LIMITS.ORDER_PHONE_MAX),
    itemsSummary: clampString(input.itemsSummary, LIMITS.ORDER_SUMMARY_MAX) || 'Buyurtma',
    itemCount: clampNumber(input.itemCount, 1, 500),
    subtotal,
    discount,
    deliveryFee,
    total,
    promoCode: clampString(input.promoCode, 40),
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentStatus,
    status: 'new',
    source: input.source,
    note: clampString(input.note, LIMITS.ORDER_NOTE_MAX),
    dayOffset: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
  db.orders.unshift(stored);

  const bIdx = db.bots.findIndex((b) => b.id === bot.id);
  if (bIdx >= 0) {
    const b = db.bots[bIdx];
    const nextOrders = (b.stats.totalOrders || 0) + 1;
    const nextSubs = Math.max(b.stats.subscribers || 0, nextOrders);
    const nextRevenue = (b.stats.totalRevenue || 0) + (input.paymentStatus === 'paid' ? total : 0);
    b.stats = {
      ...b.stats,
      subscribers: nextSubs,
      activeToday: Math.max(1, (b.stats.activeToday || 0) + 1),
      totalOrders: nextOrders,
      totalRevenue: nextRevenue,
      conversionRate:
        nextSubs > 0 ? Math.min(100, Math.round((nextOrders / nextSubs) * 1000) / 10) : 0,
    };
    b.updatedAtMs = now;
  }

  writeDB(db);
  return hydrateOrder(stored);
}

export function updateLocalOrderStatus(
  botId: string,
  orderId: string,
  status: OrderStatus,
  paymentStatus: PaymentStatus,
): void {
  const db = readDB();
  const idx = db.orders.findIndex((o) => o.botId === botId && o.id === orderId);
  if (idx < 0) return;
  db.orders[idx] = {
    ...db.orders[idx],
    status,
    paymentStatus,
    updatedAtMs: Date.now(),
  };
  writeDB(db);
}

export function createLocalBroadcast(
  bot: BotRecord,
  input: {
    title: string;
    message: string;
    segment: BroadcastSegment;
    buttonText: string;
    buttonUrl: string;
    status: 'sent' | 'scheduled';
  },
): BroadcastRecord {
  const db = readDB();
  const now = Date.now();
  const baseSubs = Math.max(1, bot.stats.subscribers || 1);
  const multiplier = input.segment === 'all' ? 1 : input.segment === 'buyers' ? 0.35 : 0.25;
  const recipientCount = Math.max(1, Math.round(baseSubs * multiplier));
  const stored: StoredBroadcast = {
    id: generateSafeId('lbrd'),
    botId: bot.id,
    ownerId: getLocalOwnerId(),
    title: clampString(input.title, LIMITS.BROADCAST_TITLE_MAX) || 'Rassilka',
    message: clampString(input.message, LIMITS.BROADCAST_MESSAGE_MAX) || 'Xabar',
    segment: input.segment,
    buttonText: clampString(input.buttonText, LIMITS.BROADCAST_BTN_TEXT_MAX),
    buttonUrl: clampString(input.buttonUrl, LIMITS.BROADCAST_BTN_URL_MAX),
    recipientCount,
    deliveredCount: input.status === 'sent' ? recipientCount : 0,
    clickCount: 0,
    status: input.status,
    createdAtMs: now,
  };
  db.broadcasts.unshift(stored);
  writeDB(db);
  return hydrateBroadcast(stored);
}

export function seedLocalDemoAnalytics(bot: BotRecord, items: CatalogItem[]): void {
  const db = readDB();
  const bIdx = db.bots.findIndex((b) => b.id === bot.id);
  if (bIdx < 0 || db.bots[bIdx].stats.demoSeeded) return;

  const now = Date.now();
  const enabledMethods = bot.payments.providers.filter((p) => p.enabled).map((p) => p.id);
  const methods: PaymentMethod[] =
    enabledMethods.length > 0 ? [...enabledMethods, 'cash'] : ['click', 'payme', 'uzum', 'cash'];

  const sampleNames = [
    ['Azizbek Toshmatov', '@azizbek_t', '+998 90 312 44 10'],
    ['Madina Karimova', '@madina_k', '+998 97 445 12 88'],
    ['Javohir Rahimov', '@javohir_r', '+998 99 801 33 21'],
    ['Sevinch Alimova', '@sevinch_a', '+998 91 220 77 09'],
    ['Bekzod Usmonov', '@bekzod_u', '+998 93 514 66 52'],
    ['Dilnoza Saidova', '@dilnoza_s', '+998 94 678 19 40'],
    ['Sardor Mirzayev', '@sardor_m', '+998 90 998 05 11'],
  ];

  const offsets = [6, 5, 4, 3, 2, 1, 0];
  let totalAddedRev = 0;

  sampleNames.forEach(([cname, cuser, cphone], idx) => {
    const item = items[idx % Math.max(1, items.length)];
    const qty = (idx % 2) + 1;
    const unitPrice = item ? Math.max(25000, item.price) : 145000;
    const subtotal = unitPrice * qty;
    const discount = idx % 3 === 0 ? Math.round(subtotal * 0.1) : 0;
    const deliveryFee = bot.payments.deliveryFee || 0;
    const total = subtotal - discount + deliveryFee;
    const method = methods[idx % methods.length];
    const isCompleted = idx < 5;
    const status: OrderStatus = isCompleted ? 'completed' : idx === 5 ? 'confirmed' : 'new';
    const paymentStatus: PaymentStatus = isCompleted || method !== 'cash' ? 'paid' : 'pending';
    if (paymentStatus === 'paid') totalAddedRev += total;

    db.orders.unshift({
      id: generateSafeId('ldemo'),
      botId: bot.id,
      ownerId: getLocalOwnerId(),
      orderNumber: `BU-${2101 + idx}`,
      customerName: cname,
      customerUsername: cuser,
      customerPhone: cphone,
      itemsSummary: item ? `${item.emoji} ${item.name} × ${qty}` : `Standart to‘plam × ${qty}`,
      itemCount: qty,
      subtotal,
      discount,
      deliveryFee,
      total,
      promoCode: discount > 0 ? 'SALOM10' : '',
      paymentMethod: method,
      paymentStatus,
      status,
      source: 'demo',
      note: 'Namuna buyurtma (analitika uchun)',
      dayOffset: offsets[idx],
      createdAtMs: now - offsets[idx] * 86_400_000,
      updatedAtMs: now,
    });
  });

  const b = db.bots[bIdx];
  const nextOrders = (b.stats.totalOrders || 0) + sampleNames.length;
  const nextSubs = Math.max(b.stats.subscribers, 148, nextOrders);
  b.stats = {
    subscribers: nextSubs,
    activeToday: Math.max(b.stats.activeToday, 34),
    totalOrders: nextOrders,
    totalRevenue: (b.stats.totalRevenue || 0) + totalAddedRev,
    conversionRate: Math.min(100, Math.round((nextOrders / nextSubs) * 1000) / 10),
    demoSeeded: true,
  };
  b.updatedAtMs = now;
  writeDB(db);
}
