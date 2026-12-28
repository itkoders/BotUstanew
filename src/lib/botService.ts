import { FORCE_SUB_TEMPLATE_IDS, VIP_AUTO_TEMPLATE_IDS } from '../data/templates';
import {
  LIMITS,
  type AppTimestamp,
  type BotCategory,
  type BotOrder,
  type BotRecord,
  type BotTemplate,
  type BroadcastRecord,
  type BroadcastSegment,
  type CatalogItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '../types/bot';
import {
  buildDefaultProviders,
  clampNumber,
  clampString,
  generateSafeId,
  sanitizeUsername,
} from './format';

// ---------------------------------------------------------------------------
// Timestamp helper (replaces legacy Firestore Timestamp with zero dependencies)
// ---------------------------------------------------------------------------
export function makeAppTimestamp(ms: number): AppTimestamp {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  return {
    seconds: Math.floor(safeMs / 1000),
    nanoseconds: (safeMs % 1000) * 1_000_000,
    toDate: () => new Date(safeMs),
    toMillis: () => safeMs,
    toJSON: () => ({ seconds: Math.floor(safeMs / 1000), nanoseconds: 0, type: 'sql' }),
  };
}

function hydrateTimestamps<T extends Record<string, unknown>>(raw: T): T {
  const createdMs = Number(raw.createdAtMs || 0);
  const updatedMs = Number(raw.updatedAtMs || createdMs || Date.now());
  return {
    ...raw,
    createdAt: createdMs > 0 ? makeAppTimestamp(createdMs) : makeAppTimestamp(updatedMs),
    updatedAt: makeAppTimestamp(updatedMs),
  };
}

function stripTimestamps<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'createdAt' || k === 'updatedAt') continue;
    out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lightweight in-app reactive subscription bus (instant sync across all panels)
// ---------------------------------------------------------------------------
export type StateChangeScope = 'bots' | 'items' | 'orders' | 'broadcasts';
type StateListener = (scope: StateChangeScope, botId?: string) => void;
const listeners = new Set<StateListener>();

export function subscribeStateChanges(listener: StateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitStateChange(scope: StateChangeScope, botId?: string): void {
  for (const fn of listeners) {
    try {
      fn(scope, botId);
    } catch {
      // Never break sibling subscribers
    }
  }
}

// ---------------------------------------------------------------------------
// HTTP helper talking strictly to Render PostgreSQL/file-backed /api/state/*
// ---------------------------------------------------------------------------
async function apiRequest<T>(
  url: string,
  options?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown },
): Promise<T> {
  const method = options?.method || 'GET';
  const headers: Record<string, string> = {
    'X-Requested-With': 'BotUsta',
  };
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => null)) as ({ ok?: boolean; error?: string } & T) | null;
  if (!res.ok || !data || data.ok === false) {
    const errMsg = data?.error || `Server xatosi (${res.status}). Qayta urinib ko‘ring.`;
    throw new Error(errMsg);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Queries (strictly owner-scoped by server session cookie)
// ---------------------------------------------------------------------------
export async function fetchMyBots(): Promise<BotRecord[]> {
  const res = await apiRequest<{ bots: Record<string, unknown>[] }>('/api/state/bots');
  return (res.bots || []).map((b) => hydrateTimestamps(b) as unknown as BotRecord);
}

export async function fetchBotItems(botId: string): Promise<CatalogItem[]> {
  const res = await apiRequest<{ items: Record<string, unknown>[] }>(
    `/api/state/bots/${encodeURIComponent(botId)}/items`,
  );
  return (res.items || []).map((i) => hydrateTimestamps(i) as unknown as CatalogItem);
}

export async function fetchBotOrders(botId: string): Promise<BotOrder[]> {
  const res = await apiRequest<{ orders: Record<string, unknown>[] }>(
    `/api/state/bots/${encodeURIComponent(botId)}/orders`,
  );
  return (res.orders || []).map((o) => hydrateTimestamps(o) as unknown as BotOrder);
}

export async function fetchBotBroadcasts(botId: string): Promise<BroadcastRecord[]> {
  const res = await apiRequest<{ broadcasts: Record<string, unknown>[] }>(
    `/api/state/bots/${encodeURIComponent(botId)}/broadcasts`,
  );
  return (res.broadcasts || []).map((bc) => hydrateTimestamps(bc) as unknown as BroadcastRecord);
}

// ---------------------------------------------------------------------------
// Bot creation / update / deletion
// ---------------------------------------------------------------------------
export interface InitialForceSubOptions {
  enabled: boolean;
  channels: string[];
}

function sanitizeChannels(channels: string[] | undefined): string[] {
  if (!Array.isArray(channels)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of channels) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/^https?:\/\/(?:t\.me|telegram\.me)\//i, '@')
      .replace(/^@+/, '@');
    if (!cleaned) continue;
    const normalized = /^-?\d{6,16}$/.test(cleaned)
      ? cleaned
      : cleaned.startsWith('@')
        ? cleaned
        : `@${cleaned}`;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
    if (out.length >= LIMITS.MAX_FORCE_SUB_CHANNELS) break;
  }
  return out;
}

export async function createBotFromTemplate(
  ownerId: string,
  template: BotTemplate,
  customName: string,
  customUsername: string,
  initialForceSub?: InitialForceSubOptions,
): Promise<BotRecord> {
  const botId = generateSafeId('bot');
  const safeName = clampString(customName || template.name, LIMITS.BOT_NAME_MAX);
  const safeUser = sanitizeUsername(customUsername || template.defaultUsername);
  const shouldForceSub =
    initialForceSub?.enabled ?? FORCE_SUB_TEMPLATE_IDS.has(template.id);
  const cleanChannels = sanitizeChannels(initialForceSub?.channels);
  const now = Date.now();

  const botPayload = {
    id: botId,
    ownerId,
    name: safeName,
    username: safeUser,
    description: clampString(template.description, LIMITS.BOT_DESC_MAX),
    templateId: template.id,
    category: template.category,
    avatarEmoji: template.avatarEmoji,
    accentColor: template.accentColor,
    status: 'active',
    language: 'uz',
    startNodeId: template.startNodeId,
    nodes: template.nodes,
    commands: template.commands,
    triggers: template.triggers,
    payments: {
      currency: 'UZS',
      minOrder: template.defaultMinOrder,
      deliveryFee: template.defaultDeliveryFee,
      freeDeliveryFrom: template.defaultDeliveryFee > 0 ? 150000 : 0,
      autoReceipt: true,
      autoInviteChannel: VIP_AUTO_TEMPLATE_IDS.has(template.id),
      cashEnabled: template.recommendedPayments.includes('cash'),
      providers: buildDefaultProviders(template.recommendedPayments),
    },
    marketing: {
      forceSubEnabled: shouldForceSub,
      forceSubChannels: cleanChannels,
      referralEnabled: template.defaultReferralBonus > 0,
      referralBonus: template.defaultReferralBonus,
      cashbackPercent: template.defaultCashback,
      promoCodes: [
        {
          id: 'promo_start',
          code: 'START10',
          type: 'percent',
          value: 10,
          maxUses: 100,
          usedCount: 0,
          enabled: true,
        },
      ],
    },
    settings: {
      phone: '',
      address: '',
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

  const itemsPayload = template.sampleItems.map((seed, idx) => ({
    id: generateSafeId(`item_${idx}`),
    botId,
    ownerId,
    name: clampString(seed.name, LIMITS.ITEM_NAME_MAX),
    description: clampString(seed.description, LIMITS.ITEM_DESC_MAX),
    category: clampString(seed.category, LIMITS.ITEM_CATEGORY_MAX),
    emoji: seed.emoji,
    imageUrl: seed.imageUrl || '',
    mediaType: seed.mediaType || 'product',
    movieCode: seed.movieCode || '',
    videoUrl: seed.videoUrl || '',
    year: seed.year,
    duration: seed.duration,
    quality: seed.quality,
    rating: seed.rating,
    isVip: Boolean(seed.isVip),
    price: clampNumber(seed.price, 0, LIMITS.MAX_PRICE),
    oldPrice: clampNumber(seed.oldPrice ?? 0, 0, LIMITS.MAX_PRICE),
    inStock: true,
    salesCount: 0,
    createdAtMs: now - (template.sampleItems.length - idx) * 1000,
    updatedAtMs: now,
  }));

  const created = await apiRequest<{ bot: Record<string, unknown> }>('/api/state/bots', {
    method: 'POST',
    body: { bot: botPayload, items: itemsPayload },
  });
  emitStateChange('bots', botId);
  return hydrateTimestamps(created.bot || botPayload) as unknown as BotRecord;
}

export async function createBlankBot(
  ownerId: string,
  name: string,
  username: string,
  emojiOrCategory: string = '🤖',
  initialForceSub?: InitialForceSubOptions,
): Promise<BotRecord> {
  const botId = generateSafeId('bot');
  const safeName = clampString(name || 'Yangi bot', LIMITS.BOT_NAME_MAX);
  const safeUser = sanitizeUsername(username || 'yangi_biznes_bot');
  const avatarEmoji = emojiOrCategory || '🤖';
  const category: BotCategory = 'Maxsus';
  const accentColor = '#0EA5E9';
  const now = Date.now();
  const cleanChannels = sanitizeChannels(initialForceSub?.channels);

  const botPayload = {
    id: botId,
    ownerId,
    name: safeName,
    username: safeUser,
    description: 'BotUsta yordamida noldan tuzilgan maxsus Telegram bot.',
    templateId: 'custom',
    category,
    avatarEmoji,
    accentColor,
    status: 'draft',
    language: 'uz',
    startNodeId: 'welcome',
    nodes: [
      {
        id: 'welcome',
        title: 'Bosh menyu (/start)',
        text: `Assalomu alaykum! ${safeName} botiga xush kelibsiz.\nKerakli bo‘limni tanlang:`,
        keyboardType: 'inline',
        rows: [
          {
            id: 'r1',
            buttons: [
              { id: 'b1', emoji: '🛍', label: 'Katalog', action: 'catalog', target: '' },
              { id: 'b2', emoji: '🛒', label: 'Savatcha', action: 'cart', target: '' },
            ],
          },
          {
            id: 'r2',
            buttons: [
              { id: 'b3', emoji: 'ℹ️', label: 'Biz haqimizda', action: 'node', target: 'about' },
              { id: 'b4', emoji: '📞', label: 'Aloqa', action: 'node', target: 'contact' },
            ],
          },
        ],
      },
      {
        id: 'about',
        title: 'Biz haqimizda',
        text: `${safeName} — sifatli mahsulotlar va tezkor xizmat.`,
        keyboardType: 'inline',
        rows: [
          { id: 'r1', buttons: [{ id: 'b1', emoji: '⬅️', label: 'Bosh menyu', action: 'node', target: 'welcome' }] },
        ],
      },
      {
        id: 'contact',
        title: 'Aloqa',
        text: 'Operator bilan bog‘lanish uchun raqamingizni qoldiring.',
        keyboardType: 'inline',
        rows: [
          { id: 'r1', buttons: [{ id: 'b1', emoji: '📞', label: 'Raqam yuborish', action: 'phone', target: '' }] },
          { id: 'r2', buttons: [{ id: 'b2', emoji: '⬅️', label: 'Bosh menyu', action: 'node', target: 'welcome' }] },
        ],
      },
    ],
    commands: [
      { command: 'start', description: 'Botni ishga tushirish', targetNodeId: 'welcome' },
      { command: 'katalog', description: 'Mahsulotlar katalogi', targetNodeId: 'welcome' },
      { command: 'aloqa', description: 'Bog‘lanish', targetNodeId: 'contact' },
    ],
    triggers: [
      {
        id: 't1',
        keywords: 'salom, assalom, hi',
        response: `Assalomu alaykum! ${safeName} botiga xush kelibsiz.`,
        targetNodeId: 'welcome',
        enabled: true,
      },
    ],
    payments: {
      currency: 'UZS',
      minOrder: 0,
      deliveryFee: 15000,
      freeDeliveryFrom: 200000,
      autoReceipt: true,
      autoInviteChannel: false,
      cashEnabled: true,
      providers: buildDefaultProviders(['click', 'payme', 'uzum']),
    },
    marketing: {
      forceSubEnabled: Boolean(initialForceSub?.enabled),
      forceSubChannels: cleanChannels,
      referralEnabled: false,
      referralBonus: 10000,
      cashbackPercent: 5,
      promoCodes: [],
    },
    settings: {
      phone: '',
      address: '',
      workHours: '09:00 – 21:00',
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

  const created = await apiRequest<{ bot: Record<string, unknown> }>('/api/state/bots', {
    method: 'POST',
    body: { bot: botPayload, items: [] },
  });
  emitStateChange('bots', botId);
  return hydrateTimestamps(created.bot || botPayload) as unknown as BotRecord;
}

export async function updateBotFields(
  botId: string,
  patch: Partial<Omit<BotRecord, 'id' | 'ownerId' | 'createdAt'>>,
): Promise<BotRecord> {
  const cleanPatch = stripTimestamps(patch as Record<string, unknown>);
  const res = await apiRequest<{ bot: Record<string, unknown> }>(
    `/api/state/bots/${encodeURIComponent(botId)}`,
    { method: 'PATCH', body: cleanPatch },
  );
  emitStateChange('bots', botId);
  return hydrateTimestamps(res.bot) as unknown as BotRecord;
}

export async function deleteBotCascade(_ownerId: string, botId: string): Promise<void> {
  await apiRequest(`/api/state/bots/${encodeURIComponent(botId)}`, {
    method: 'DELETE',
  });
  emitStateChange('bots', botId);
}

// ---------------------------------------------------------------------------
// Catalog items & Movies CRUD (persisted straight to PostgreSQL/file DB)
// ---------------------------------------------------------------------------
export interface CatalogItemInput {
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
  salesCount?: number;
}

export async function saveCatalogItem(
  _ownerId: string,
  botId: string,
  input: CatalogItemInput,
): Promise<CatalogItem> {
  const clean = {
    id: input.id,
    name: clampString(input.name || 'Element', LIMITS.ITEM_NAME_MAX),
    description: clampString(input.description || '', LIMITS.ITEM_DESC_MAX),
    category: clampString(input.category || 'Asosiy', LIMITS.ITEM_CATEGORY_MAX),
    emoji: clampString(input.emoji || (input.mediaType === 'movie' ? '🎬' : '📦'), 12),
    imageUrl: input.imageUrl || '',
    mediaType: input.mediaType || 'product',
    movieCode: (input.movieCode || '').trim(),
    videoUrl: input.videoUrl || '',
    year: input.year,
    duration: input.duration,
    quality: input.quality,
    rating: input.rating,
    isVip: Boolean(input.isVip),
    price: clampNumber(input.price, 0, LIMITS.MAX_PRICE),
    oldPrice: clampNumber(input.oldPrice, 0, LIMITS.MAX_PRICE),
    inStock: Boolean(input.inStock),
    salesCount: Math.max(0, Math.round(Number(input.salesCount) || 0)),
  };
  const res = await apiRequest<{ item: Record<string, unknown> }>(
    `/api/state/bots/${encodeURIComponent(botId)}/items`,
    { method: 'POST', body: clean },
  );
  emitStateChange('items', botId);
  return hydrateTimestamps(res.item) as unknown as CatalogItem;
}

export async function deleteCatalogItem(botId: string, itemId: string): Promise<void> {
  await apiRequest(
    `/api/state/bots/${encodeURIComponent(botId)}/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' },
  );
  emitStateChange('items', botId);
}

// ---------------------------------------------------------------------------
// Real Persisted Orders CRUD
// ---------------------------------------------------------------------------
export interface CreateOrderInput {
  customerName: string;
  customerUsername: string;
  customerPhone: string;
  itemsSummary: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total?: number;
  promoCode: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  source: 'simulator' | 'manual' | 'demo';
  note?: string;
}

export async function createOrder(
  _ownerId: string,
  bot: BotRecord,
  input: CreateOrderInput,
): Promise<BotOrder> {
  const orderNumber = `#${1000 + Math.floor(Math.random() * 8999)}`;
  const computedTotal =
    typeof input.total === 'number'
      ? Math.max(0, input.total)
      : Math.max(0, input.subtotal - input.discount + input.deliveryFee);
  const res = await apiRequest<{ order: Record<string, unknown> }>(
    `/api/state/bots/${encodeURIComponent(bot.id)}/orders`,
    {
      method: 'POST',
      body: {
        orderNumber,
        customerName: clampString(input.customerName || 'Mijoz', LIMITS.ORDER_CUSTOMER_NAME_MAX),
        customerUsername: clampString(input.customerUsername || '', LIMITS.ORDER_USERNAME_MAX),
        customerPhone: clampString(input.customerPhone || '', LIMITS.ORDER_PHONE_MAX),
        itemsSummary: clampString(input.itemsSummary || 'Buyurtma', LIMITS.ORDER_SUMMARY_MAX),
        itemCount: Math.max(1, Math.round(input.itemCount)),
        subtotal: Math.max(0, input.subtotal),
        discount: Math.max(0, input.discount),
        deliveryFee: Math.max(0, input.deliveryFee),
        total: computedTotal,
        promoCode: clampString(input.promoCode || '', 32),
        paymentMethod: input.paymentMethod,
        paymentStatus: input.paymentStatus,
        source: input.source,
        note: clampString(input.note || '', LIMITS.ORDER_NOTE_MAX),
        status: 'new',
      },
    },
  );
  emitStateChange('orders', bot.id);
  emitStateChange('bots', bot.id);
  return hydrateTimestamps(res.order) as unknown as BotOrder;
}

export async function updateOrderStatus(
  botId: string,
  orderId: string,
  status: OrderStatus,
  _paymentStatus?: PaymentStatus,
): Promise<BotOrder> {
  const res = await apiRequest<{ order: Record<string, unknown> }>(
    `/api/state/bots/${encodeURIComponent(botId)}/orders/${encodeURIComponent(orderId)}/status`,
    { method: 'PATCH', body: { status } },
  );
  emitStateChange('orders', botId);
  return hydrateTimestamps(res.order) as unknown as BotOrder;
}

// ---------------------------------------------------------------------------
// Broadcasts
// ---------------------------------------------------------------------------
export interface BroadcastInput {
  title: string;
  message: string;
  segment: BroadcastSegment;
  buttonText: string;
  buttonUrl: string;
  status?: 'sent' | 'scheduled';
}

export async function createBroadcast(
  _ownerId: string,
  bot: BotRecord,
  input: BroadcastInput,
): Promise<BroadcastRecord> {
  const baseSubs = Math.max(0, bot.stats.subscribers || 0);
  const recipientCount =
    input.segment === 'buyers'
      ? Math.round(baseSubs * 0.35)
      : input.segment === 'new'
        ? Math.round(baseSubs * 0.25)
        : baseSubs;
  const res = await apiRequest<{ broadcast: Record<string, unknown> }>(
    `/api/state/bots/${encodeURIComponent(bot.id)}/broadcasts`,
    {
      method: 'POST',
      body: {
        title: clampString(input.title || 'Xabar', LIMITS.BROADCAST_TITLE_MAX),
        message: clampString(input.message || '', LIMITS.BROADCAST_MESSAGE_MAX),
        segment: input.segment,
        buttonText: clampString(input.buttonText || '', LIMITS.BROADCAST_BTN_TEXT_MAX),
        buttonUrl: clampString(input.buttonUrl || '', LIMITS.BROADCAST_BTN_URL_MAX),
        recipientCount,
        deliveredCount: recipientCount,
        clickCount: 0,
        status: input.status === 'scheduled' ? 'scheduled' : 'sent',
      },
    },
  );
  emitStateChange('broadcasts', bot.id);
  return hydrateTimestamps(res.broadcast) as unknown as BroadcastRecord;
}

// ---------------------------------------------------------------------------
// Explicit Demo Analytics Seed (ONLY when user clicks "Demo ma’lumot yuklash")
// ---------------------------------------------------------------------------
export async function seedDemoAnalytics(
  _ownerId: string,
  bot: BotRecord,
  items: CatalogItem[],
): Promise<void> {
  if (bot.stats.demoSeeded) return;
  const sampleItems = items.slice(0, 3);
  const customers = [
    { name: 'Azizbek Karimov', user: '@azizbek_k', phone: '+998 90 123 45 67', pay: 'click' as PaymentMethod },
    { name: 'Madina Tursunova', user: '@madina_t', phone: '+998 93 456 78 90', pay: 'payme' as PaymentMethod },
    { name: 'Jasur Aliyev', user: '@jasur_a', phone: '+998 99 777 11 22', pay: 'uzum' as PaymentMethod },
  ];
  for (let i = 0; i < customers.length; i++) {
    const c = customers[i];
    const item = sampleItems[i % Math.max(1, sampleItems.length)];
    const price = item?.price || 45000;
    await createOrder(_ownerId, bot, {
      customerName: c.name,
      customerUsername: c.user,
      customerPhone: c.phone,
      itemsSummary: item ? `${item.emoji} ${item.name} ×1` : 'Test buyurtma ×1',
      itemCount: 1,
      subtotal: price,
      discount: 0,
      deliveryFee: bot.payments.deliveryFee,
      total: price + bot.payments.deliveryFee,
      promoCode: '',
      paymentMethod: c.pay,
      source: 'demo',
    });
  }
  await updateBotFields(bot.id, {
    stats: {
      ...bot.stats,
      subscribers: Math.max(bot.stats.subscribers, 48),
      activeToday: Math.max(bot.stats.activeToday, 12),
      conversionRate: 14.5,
      demoSeeded: true,
    },
  });
  emitStateChange('orders', bot.id);
  emitStateChange('bots', bot.id);
}
