import { resolveProductImage } from '../data/productPhotos';
import { getTemplateById } from '../data/templates';
import { PAYMENT_PROVIDERS_META } from './format';
import type { BotRecord, CatalogItem } from '../types/bot';

export interface LiveBotStatus {
  connected: boolean;
  botId: string;
  mode?: 'polling' | 'webhook';
  paused?: boolean;
  maintenanceMessage?: string;
  menuButtonText?: string;
  telegramUsername?: string;
  telegramName?: string;
  telegramId?: number;
  subscriberCount?: number;
  orderCount?: number;
  updateCount?: number;
  startedAtMs?: number;
  lastUpdateAtMs?: number;
  lastError?: string;
}

export interface LiveSubscriberProfile {
  id: number;
  firstName: string;
  username: string;
  lastSeenAtMs: number;
  messageCount: number;
}

export interface LiveBotDiagnostics {
  botInfo: { id: number; first_name: string; username: string; can_join_groups?: boolean } | null;
  webhook: {
    url: string;
    pendingUpdateCount: number;
    lastErrorMessage: string;
    maxConnections: number;
  };
  commands: Array<{ command: string; description: string }>;
  subscribers: LiveSubscriberProfile[];
  recentOrders: LiveTelegramOrder[];
}

export interface LiveTelegramOrder {
  id: string;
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
  paymentMethod: string;
  createdAtMs: number;
}

const BUNDLED_IMAGE_URLS = import.meta.glob('../assets/images/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

function resolveBundledImageUrl(url?: string): string {
  if (!url) return '';
  const prefix = '/src/assets/images/';
  if (!url.startsWith(prefix)) return url;
  const filename = url.slice(prefix.length);
  if (!/^[a-zA-Z0-9_.-]+$/.test(filename) || !['.jpg', '.jpeg', '.png', '.webp'].some((ext) => filename.toLowerCase().endsWith(ext))) return '';
  return BUNDLED_IMAGE_URLS[`../assets/images/${filename}`] || '';
}

function resolveCoverImageUrl(templateId?: string): string {
  if (!templateId) return '';
  const cover = resolveBundledImageUrl(getTemplateById(templateId)?.coverImage || '');
  if (!cover) return '';
  if (/^https:\/\//i.test(cover) || /^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(cover) || /^\/assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(cover)) {
    return cover;
  }
  return '';
}

export function buildLiveBotPayload(bot: BotRecord, items: CatalogItem[]) {
  return {
    name: bot.name,
    username: bot.username,
    description: bot.description,
    avatarEmoji: bot.avatarEmoji,
    accentColor: bot.accentColor,
    category: bot.category,
    templateId: bot.templateId || '',
    coverImage: resolveCoverImageUrl(bot.templateId),
    startNodeId: bot.startNodeId,
    nodes: bot.nodes,
    commands: bot.commands,
    triggers: bot.triggers,
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      description: i.description,
      category: i.category,
      emoji: i.emoji,
      imageUrl: resolveBundledImageUrl(resolveProductImage(i, bot.templateId, bot.category)),
      price: i.price,
      oldPrice: i.oldPrice,
      inStock: i.inStock,
      mediaType: i.mediaType,
      movieCode: i.movieCode,
      videoUrl: i.videoUrl,
      year: i.year,
      duration: i.duration,
      quality: i.quality,
      rating: i.rating,
      isVip: i.isVip,
    })),
    currency: bot.payments.currency,
    deliveryFee: bot.payments.deliveryFee,
    freeDeliveryFrom: bot.payments.freeDeliveryFrom,
    minOrder: bot.payments.minOrder,
    autoReceipt: bot.payments.autoReceipt,
    autoInviteChannel: bot.payments.autoInviteChannel,
    cashEnabled: bot.payments.cashEnabled,
    providers: bot.payments.providers.map((p) => ({
      id: p.id,
      name: PAYMENT_PROVIDERS_META[p.id]?.name || p.id,
      enabled: p.enabled,
    })),
    forceSubEnabled: bot.marketing.forceSubEnabled,
    forceSubChannels: bot.marketing.forceSubChannels,
    cashbackPercent: bot.marketing.cashbackPercent,
    referralBonus: bot.marketing.referralEnabled ? bot.marketing.referralBonus : 0,
    promoCodes: bot.marketing.promoCodes,
    adminIds: bot.settings.adminIds
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0),
  };
}

const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'BotUsta',
};

export async function inspectLiveToken(
  token: string,
): Promise<{ ok: boolean; bot?: { id: number; first_name: string; username: string }; error?: string }> {
  const res = await fetch('/api/telegram/inspect', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ token: token.trim() }),
  });
  return res.json();
}

export async function connectLiveBot(
  bot: BotRecord,
  items: CatalogItem[],
  token: string,
  mode: 'polling' | 'webhook' = 'polling',
): Promise<{ ok: boolean; status?: LiveBotStatus; error?: string }> {
  const res = await fetch('/api/telegram/connect', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      botId: bot.id,
      token: token.trim(),
      mode,
      config: buildLiveBotPayload(bot, items),
    }),
  });
  return res.json();
}

export async function syncLiveBot(
  bot: BotRecord,
  items: CatalogItem[],
): Promise<{ ok: boolean; status?: LiveBotStatus; error?: string }> {
  const res = await fetch('/api/telegram/sync', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({
      botId: bot.id,
      config: buildLiveBotPayload(bot, items),
    }),
  });
  return res.json();
}

export async function fetchLiveBotStatus(botId: string): Promise<LiveBotStatus> {
  try {
    const res = await fetch(`/api/telegram/status/${encodeURIComponent(botId)}`, {
      credentials: 'include',
      headers: { 'X-Requested-With': 'BotUsta' },
    });
    const data = (await res.json()) as { ok?: boolean; status?: LiveBotStatus };
    return data.status || { connected: false, botId };
  } catch {
    return { connected: false, botId };
  }
}

export async function fetchLiveTelegramOrders(
  botId: string,
): Promise<{ orders: LiveTelegramOrder[]; subscriberCount: number }> {
  try {
    const res = await fetch(`/api/telegram/orders/${encodeURIComponent(botId)}`, {
      credentials: 'include',
      headers: { 'X-Requested-With': 'BotUsta' },
    });
    const data = (await res.json()) as {
      orders?: LiveTelegramOrder[];
      subscriberCount?: number;
    };
    return {
      orders: Array.isArray(data.orders) ? data.orders : [],
      subscriberCount: Number(data.subscriberCount) || 0,
    };
  } catch {
    return { orders: [], subscriberCount: 0 };
  }
}

export async function sendLiveTestMessage(
  botId: string,
  chatId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/telegram/test-message', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, chatId: chatId.trim() }),
  });
  return res.json();
}

export async function sendLiveBroadcast(
  botId: string,
  payload: { title: string; message: string; buttonText: string; buttonUrl: string },
): Promise<{ ok: boolean; sent?: number; total?: number; error?: string }> {
  const res = await fetch('/api/telegram/broadcast', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, ...payload }),
  });
  return res.json();
}

export async function disconnectLiveBot(botId: string): Promise<void> {
  await fetch('/api/telegram/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId }),
  });
}

export async function fetchLiveDiagnostics(
  botId: string,
): Promise<{ ok: boolean; status?: LiveBotStatus; diagnostics?: LiveBotDiagnostics; error?: string }> {
  try {
    const res = await fetch(`/api/telegram/control/inspect-live/${encodeURIComponent(botId)}`, {
      credentials: 'include',
      headers: { 'X-Requested-With': 'BotUsta' },
    });
    return res.json();
  } catch {
    return { ok: false, error: 'Server bilan aloqa uzildi.' };
  }
}

export async function pauseLiveBot(
  botId: string,
  paused: boolean,
  maintenanceMessage: string,
): Promise<{ ok: boolean; status?: LiveBotStatus; error?: string }> {
  const res = await fetch('/api/telegram/control/pause', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, paused, maintenanceMessage }),
  });
  return res.json();
}

export async function updateLiveBotProfile(
  botId: string,
  payload: {
    name?: string;
    shortDescription?: string;
    description?: string;
    menuButtonText?: string;
    commands?: Array<{ command: string; description: string }>;
  },
): Promise<{
  ok: boolean;
  results?: Record<string, { ok: boolean; error?: string }>;
  status?: LiveBotStatus;
  error?: string;
}> {
  const res = await fetch('/api/telegram/control/profile', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, ...payload }),
  });
  return res.json();
}

export async function sendLiveDirectMessage(
  botId: string,
  payload: { chatId: number; message: string; buttonText?: string; buttonUrl?: string },
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/telegram/control/send-direct', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, ...payload }),
  });
  return res.json();
}

export async function switchLiveBotMode(
  botId: string,
  mode: 'polling' | 'webhook',
  dropPending = false,
): Promise<{ ok: boolean; status?: LiveBotStatus; error?: string }> {
  const res = await fetch('/api/telegram/control/mode', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, mode, dropPending }),
  });
  return res.json();
}

export async function resetLiveBotData(
  botId: string,
  target: 'carts' | 'orders' | 'errors' | 'all',
): Promise<{ ok: boolean; status?: LiveBotStatus; error?: string }> {
  const res = await fetch('/api/telegram/control/reset-data', {
    method: 'POST',
    credentials: 'include',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ botId, target }),
  });
  return res.json();
}
