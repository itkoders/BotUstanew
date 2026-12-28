import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { registerUploadRoutes } from './server/uploads';
import { clearUserbotSessionAlias, registerUserbotRoutes, restorePersistedUserbots } from './server/userbot';
import { decryptSecret, encryptSecret } from './server/cryptoBox';
import { registerStateRoutes } from './server/stateRoutes';
import {
  deleteLiveSession,
  flushDiskSnapshotSync,
  getDbHealth,
  getFullBot,
  initDatabase,
  listCatalogItemsByBot,
  listLiveSessionsByKind,
  listStoredBots,
  listStoredOrders,
  normalizeOrderStatus,
  saveLiveSession,
  saveOrderRecord,
  updateOrderStatus,
  upsertBotRecord,
  upsertFullBot,
  upsertSubscriber,
  type StoredOrderRecord,
} from './server/db';
import {
  broadcastOfficialMessage,
  getOfficialBotStatus,
  getOfficialBotUsername,
  handleOrderStatusCallback,
  registerOfficialBotWebhook,
  sendOrderToTelegramChat,
  startOfficialBot,
} from './server/botustaOfficial';
import { isAdminTelegramId, registerAdminRoutes } from './server/admin';
import { getUserEntitlements, type PlanFeatureKey } from './server/platformPlans';
import {
  getAuthenticatedTelegramUser,
  getAuthenticatedTelegramUserAsync,
  registerTelegramAuthRoutes,
  setAuthenticatedTelegramUser,
} from './server/telegramAuth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'botusta_sid';
const TOKEN_REGEX = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
const BOT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_ACTIVE_BOTS = 20;
const MAX_CALLBACK_ITEMS = 500;

interface BotButtonInput {
  id: string;
  emoji: string;
  label: string;
  action: 'node' | 'catalog' | 'cart' | 'checkout' | 'url' | 'phone' | 'location' | 'message';
  target: string;
}

interface BotNodeInput {
  id: string;
  title: string;
  text: string;
  keyboardType: 'inline' | 'reply';
  rows: Array<{ id: string; buttons: BotButtonInput[] }>;
}

interface BotCommandInput {
  command: string;
  description: string;
  targetNodeId: string;
}

interface BotTriggerInput {
  id: string;
  keywords: string;
  response: string;
  targetNodeId: string;
  enabled: boolean;
}

interface CatalogItemInput {
  id: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  imageUrl?: string;
  price: number;
  oldPrice: number;
  inStock: boolean;
  mediaType?: 'product' | 'movie';
  movieCode?: string;
  videoUrl?: string;
  year?: number;
  duration?: string;
  quality?: string;
  rating?: number;
  isVip?: boolean;
}

interface PromoCodeInput {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxUses: number;
  usedCount: number;
  enabled: boolean;
}

interface LiveBotConfig {
  name: string;
  username: string;
  description: string;
  avatarEmoji: string;
  accentColor: string;
  category: string;
  templateId: string;
  coverImage?: string;
  startNodeId: string;
  nodes: BotNodeInput[];
  commands: BotCommandInput[];
  triggers: BotTriggerInput[];
  items: CatalogItemInput[];
  currency: 'UZS' | 'USD';
  deliveryFee: number;
  freeDeliveryFrom: number;
  minOrder: number;
  autoReceipt: boolean;
  autoInviteChannel: boolean;
  cashEnabled: boolean;
  providers: Array<{ id: string; name: string; enabled: boolean }>;
  forceSubEnabled: boolean;
  forceSubChannels: string[];
  cashbackPercent: number;
  referralBonus: number;
  promoCodes: PromoCodeInput[];
  adminIds: number[];
  vipChannelLink?: string;
}

interface LiveOrderRecord {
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

interface TelegramUserInfo {
  id: number;
  username: string;
  first_name: string;
  can_join_groups?: boolean;
}

interface SubscriberProfile {
  id: number;
  firstName: string;
  username: string;
  lastSeenAtMs: number;
  messageCount: number;
}

interface ActiveBotRuntime {
  botId: string;
  ownerSession: string;
  token: string;
  tgBot: TelegramUserInfo;
  mode: 'polling' | 'webhook';
  webhookSecret: string;
  paused: boolean;
  maintenanceMessage: string;
  menuButtonText: string;
  config: LiveBotConfig;
  buttonMap: Map<string, { text: string; action: BotButtonInput['action']; target: string }>;
  carts: Map<number, Map<number, number>>;
  phones: Map<number, string>;
  promos: Map<number, string>;
  subscribers: Set<number>;
  subscriberProfiles: Map<number, SubscriberProfile>;
  orders: LiveOrderRecord[];
  startedAtMs: number;
  lastUpdateAtMs: number;
  lastError: string;
  updateCount: number;
  pollingOffset: number;
  pollingActive: boolean;
  abortController: AbortController | null;
}

const activeBots = new Map<string, ActiveBotRuntime>();
const validSessions = new Set<string>();

function scrubSecrets(raw: string): string {
  return raw.replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, '[REDACTED]');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getPublicAppUrl(): string {
  return String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '')
    .trim()
    .replace(/\/+$/, '');
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeCoverImageUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^\/api\/uploads\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/.test(trimmed)) return trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) return trimmed;
  if (/^\/assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString().slice(0, 500);
  } catch {
    return '';
  }
  return '';
}

function sanitizeVideoUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^\/api\/uploads\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(mp4|webm)$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString().slice(0, 500);
  } catch {
    return '';
  }
  return '';
}

function parseCookies(header?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function buildCookieHeader(value: string, maxAgeSec: number, req?: Request): string {
  const isHttps =
    !req ||
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').includes('https') ||
    process.env.NODE_ENV === 'production';
  const attrs = [
    `${SESSION_COOKIE}=${value}`,
    'Path=/',
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
    `Max-Age=${maxAgeSec}`,
  ].filter(Boolean);
  return attrs.join('; ');
}

function setSessionCookie(res: Response, sid: string, req?: Request): void {
  res.append('Set-Cookie', buildCookieHeader(sid, 31536000, req));
}

function clearSessionCookie(res: Response, req?: Request): void {
  res.append('Set-Cookie', buildCookieHeader('', 0, req));
}

function rotateSession(req: Request, res: Response): string {
  const cookies = parseCookies(req.headers.cookie);
  const oldSid = cookies[SESSION_COOKIE];
  if (oldSid && /^[a-f0-9]{64}$/.test(oldSid)) {
    validSessions.delete(oldSid);
  }
  const newSid = crypto.randomBytes(32).toString('hex');
  validSessions.add(newSid);
  setSessionCookie(res, newSid, req);
  return newSid;
}

function getOrCreateSession(req: Request, res: Response): string {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[SESSION_COOKIE];
  if (existing && /^[a-f0-9]{64}$/.test(existing)) {
    validSessions.add(existing);
    return existing;
  }
  const sid = crypto.randomBytes(32).toString('hex');
  validSessions.add(sid);
  setSessionCookie(res, sid, req);
  return sid;
}

function getSessionFromReq(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[SESSION_COOKIE];
  if (existing && /^[a-f0-9]{64}$/.test(existing)) {
    validSessions.add(existing);
    return existing;
  }
  return null;
}

function verifySameOrigin(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'BotUsta') return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host || '';
    return parsed.host === host;
  } catch {
    return false;
  }
}

async function enforcePlanForBotConfig(
  req: Request,
  res: Response,
  config: LiveBotConfig,
  options: { countBotCreation?: boolean; currentBotId?: string } = {},
): Promise<boolean> {
  const sid = getSessionFromReq(req);
  const telegramUser = sid ? getAuthenticatedTelegramUser(sid) : null;
  const userId = telegramUser?.id ? String(telegramUser.id) : '';
  if (!sid || !userId) {
    res.status(401).json({ ok: false, code: 'TELEGRAM_AUTH_REQUIRED', error: 'Tarif huquqlarini tekshirish uchun Telegram akkauntingizga kiring.' });
    return false;
  }

  const ent = await getUserEntitlements(userId);
  const required: PlanFeatureKey[] = [];
  if (config.forceSubEnabled || config.forceSubChannels.length > 0) required.push('force_sub');
  if (config.providers.length > 0) required.push('payments');
  if (config.promoCodes.length > 0) required.push('promocodes');
  if (config.items.some((item) => item.mediaType === 'movie' || Boolean(item.videoUrl))) required.push('cinema_hd');

  const missing = [...new Set(required)].filter((feature) => !ent.features.includes(feature));
  if (missing.length) {
    res.status(403).json({
      ok: false,
      code: 'PLAN_FEATURE_REQUIRED',
      plan: ent.planName,
      requiredFeatures: missing,
      error: `Bu imkoniyat ${ent.planName} tarifida mavjud emas. Tarifni yangilang.`,
    });
    return false;
  }

  if (options.countBotCreation) {
    const owned = await listStoredBots(sid, 100);
    const activeCount = owned.filter((bot) => bot.botId !== options.currentBotId).length;
    if (activeCount >= ent.maxBots) {
      res.status(403).json({
        ok: false,
        code: 'PLAN_BOT_LIMIT',
        plan: ent.planName,
        limit: ent.maxBots,
        error: `${ent.planName} tarifida ko‘pi bilan ${ent.maxBots} ta bot yaratish mumkin.`,
      });
      return false;
    }
  }
  return true;
}

function fmtMoney(amount: number, currency: 'UZS' | 'USD'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === 'USD') {
    return `$${safe.toLocaleString('en-US')}`;
  }
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so‘m`;
}

function interpolateText(text: string, config: LiveBotConfig, firstName?: string): string {
  const safeName = (firstName || 'Do‘st').slice(0, 64);
  return text
    .replace(/\{ism\}/gi, safeName)
    .replace(/\{balans\}/gi, fmtMoney(0, config.currency))
    .replace(/\{sana\}/gi, new Date().toLocaleDateString('uz-UZ'))
    .replace(/\{username\}/gi, `@${config.username}`);
}

function sanitizeConfig(raw: unknown): LiveBotConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const nodesRaw = Array.isArray(obj.nodes) ? obj.nodes.slice(0, 25) : [];
  const nodes: BotNodeInput[] = nodesRaw
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n) => ({
      id: String(n.id || 'start').slice(0, 64),
      title: String(n.title || 'Ekran').slice(0, 100),
      text: String(n.text || 'Assalomu alaykum!').slice(0, 3500),
      keyboardType: n.keyboardType === 'reply' ? 'reply' : 'inline',
      rows: Array.isArray(n.rows)
        ? n.rows.slice(0, 12).map((r) => {
            const ro = r as Record<string, unknown>;
            return {
              id: String(ro?.id || 'r').slice(0, 64),
              buttons: Array.isArray(ro?.buttons)
                ? ro.buttons.slice(0, 4).map((b) => {
                    const bo = b as Record<string, unknown>;
                    const actionRaw = String(bo?.action || 'node');
                    const allowedActions = [
                      'node',
                      'catalog',
                      'cart',
                      'checkout',
                      'url',
                      'phone',
                      'location',
                      'message',
                    ];
                    return {
                      id: String(bo?.id || 'b').slice(0, 64),
                      emoji: String(bo?.emoji || '').slice(0, 12),
                      label: String(bo?.label || 'Tugma').slice(0, 64),
                      action: (allowedActions.includes(actionRaw)
                        ? actionRaw
                        : 'node') as BotButtonInput['action'],
                      target: String(bo?.target || '').slice(0, 500),
                    };
                  })
                : [],
            };
          })
        : [],
    }));

  if (nodes.length === 0) return null;

  const commands: BotCommandInput[] = Array.isArray(obj.commands)
    ? obj.commands.slice(0, 15).map((c) => {
        const co = c as Record<string, unknown>;
        return {
          command: String(co?.command || '')
            .replace(/^\/+/, '')
            .replace(/[^a-zA-Z0-9_]/g, '')
            .toLowerCase()
            .slice(0, 32),
          description: String(co?.description || 'Buyruq').slice(0, 200),
          targetNodeId: String(co?.targetNodeId || nodes[0].id).slice(0, 64),
        };
      }).filter((c) => c.command.length > 0)
    : [];

  const triggers: BotTriggerInput[] = Array.isArray(obj.triggers)
    ? obj.triggers.slice(0, 25).map((t) => {
        const to = t as Record<string, unknown>;
        return {
          id: String(to?.id || 't').slice(0, 64),
          keywords: String(to?.keywords || '').slice(0, 200),
          response: String(to?.response || '').slice(0, 2000),
          targetNodeId: String(to?.targetNodeId || '').slice(0, 64),
          enabled: Boolean(to?.enabled),
        };
      })
    : [];

  const items: CatalogItemInput[] = Array.isArray(obj.items)
    ? obj.items
        .slice(0, 50)
        .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
        .map((i) => ({
          id: String(i.id || 'item').slice(0, 64),
          name: String(i.name || 'Mahsulot').slice(0, 120),
          description: String(i.description || '').slice(0, 400),
          category: String(i.category || 'Umumiy').slice(0, 60),
          emoji: String(i.emoji || '📦').slice(0, 12),
          imageUrl: sanitizeCoverImageUrl(typeof i.imageUrl === 'string' ? i.imageUrl : ''),
          price: Math.max(0, Math.round(Number(i.price) || 0)),
          oldPrice: Math.max(0, Math.round(Number(i.oldPrice) || 0)),
          inStock: i.inStock !== false,
          mediaType: i.mediaType === 'movie' ? 'movie' : 'product',
          movieCode: typeof i.movieCode === 'string' ? i.movieCode.trim().slice(0, 16) : '',
          videoUrl: sanitizeVideoUrl(typeof i.videoUrl === 'string' ? i.videoUrl : ''),
          year: Number.isFinite(Number(i.year)) && Number(i.year) >= 1900 && Number(i.year) <= 2100 ? Math.round(Number(i.year)) : undefined,
          duration: typeof i.duration === 'string' ? i.duration.trim().slice(0, 24) : '',
          quality: typeof i.quality === 'string' ? i.quality.trim().slice(0, 16) : '',
          rating: Number.isFinite(Number(i.rating)) && Number(i.rating) >= 0 && Number(i.rating) <= 10 ? Number(Number(i.rating).toFixed(1)) : undefined,
          isVip: Boolean(i.isVip),
        }))
    : [];

  const providers = Array.isArray(obj.providers)
    ? obj.providers
        .slice(0, 8)
        .map((p) => {
          const po = p as Record<string, unknown>;
          return {
            id: String(po?.id || 'click').slice(0, 24),
            name: String(po?.name || 'Click Evolution').slice(0, 40),
            enabled: Boolean(po?.enabled),
          };
        })
        .filter((p) => p.enabled)
    : [];

  const promoCodes: PromoCodeInput[] = Array.isArray(obj.promoCodes)
    ? obj.promoCodes.slice(0, 20).map((p) => {
        const po = p as Record<string, unknown>;
        return {
          id: String(po?.id || 'pr').slice(0, 64),
          code: String(po?.code || '').trim().toUpperCase().slice(0, 24),
          type: po?.type === 'fixed' ? 'fixed' : 'percent',
          value: Math.max(1, Math.round(Number(po?.value) || 10)),
          maxUses: Math.max(0, Math.round(Number(po?.maxUses) || 0)),
          usedCount: Math.max(0, Math.round(Number(po?.usedCount) || 0)),
          enabled: Boolean(po?.enabled),
        };
      })
    : [];

  const forceSubChannels = Array.isArray(obj.forceSubChannels)
    ? obj.forceSubChannels
        .slice(0, 5)
        .map((ch) => String(ch || '').trim().slice(0, 80))
        .filter(Boolean)
    : [];

  const adminIds = Array.isArray(obj.adminIds)
    ? obj.adminIds
        .slice(0, 10)
        .map((id) => Number(String(id).trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    : [];

  const startNodeId = String(obj.startNodeId || nodes[0].id).slice(0, 64);

  const rawAccent = String(obj.accentColor || '#0284C7').trim();
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : '#0284C7';

  return {
    name: String(obj.name || 'BotUsta Bot').slice(0, 64),
    username: String(obj.username || 'botusta_bot').replace(/^@+/, '').slice(0, 64),
    description: String(obj.description || '').slice(0, 400),
    avatarEmoji: String(obj.avatarEmoji || '🤖').slice(0, 12),
    accentColor: safeAccent,
    category: String(obj.category || 'Biznes').slice(0, 48),
    templateId: String(obj.templateId || '').slice(0, 64),
    coverImage: sanitizeCoverImageUrl(typeof obj.coverImage === 'string' ? obj.coverImage : ''),
    startNodeId: nodes.some((n) => n.id === startNodeId) ? startNodeId : nodes[0].id,
    nodes,
    commands,
    triggers,
    items,
    currency: obj.currency === 'USD' ? 'USD' : 'UZS',
    deliveryFee: Math.max(0, Math.round(Number(obj.deliveryFee) || 0)),
    freeDeliveryFrom: Math.max(0, Math.round(Number(obj.freeDeliveryFrom) || 0)),
    minOrder: Math.max(0, Math.round(Number(obj.minOrder) || 0)),
    autoReceipt: Boolean(obj.autoReceipt),
    autoInviteChannel: Boolean(obj.autoInviteChannel),
    cashEnabled: obj.cashEnabled !== false,
    providers,
    forceSubEnabled: Boolean(obj.forceSubEnabled),
    forceSubChannels,
    cashbackPercent: Math.max(0, Math.min(100, Number(obj.cashbackPercent) || 0)),
    referralBonus: Math.max(0, Math.round(Number(obj.referralBonus) || 0)),
    promoCodes,
    adminIds,
    vipChannelLink: isSafeHttpUrl(String(obj.vipChannelLink || ''))
      ? String(obj.vipChannelLink).trim()
      : undefined,
  };
}

function rebuildButtonMap(config: LiveBotConfig) {
  const map = new Map<string, { text: string; action: BotButtonInput['action']; target: string }>();
  let idx = 0;
  for (const node of config.nodes) {
    for (const row of node.rows) {
      for (const b of row.buttons) {
        if (idx >= MAX_CALLBACK_ITEMS) break;
        const text = `${b.emoji ? `${b.emoji} ` : ''}${b.label}`.trim() || 'Tugma';
        map.set(`b${idx}`, { text, action: b.action, target: b.target });
        idx++;
      }
    }
  }
  return map;
}

async function tgCall(
  token: string,
  method: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ ok: boolean; result?: unknown; description?: string; error_code?: number }> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const data = (await res.json()) as {
    ok: boolean;
    result?: unknown;
    description?: string;
    error_code?: number;
  };
  return data;
}

async function syncTelegramProfile(runtime: ActiveBotRuntime): Promise<void> {
  const { token, config } = runtime;
  // Best-effort profile sync — never fails connection if Telegram rate-limits rename
  const tasks: Array<Promise<unknown>> = [];
  if (config.commands.length > 0) {
    tasks.push(
      tgCall(token, 'setMyCommands', {
        commands: config.commands.slice(0, 15).map((c) => ({
          command: c.command,
          description: c.description || 'Buyruq',
        })),
      }),
    );
  }
  if (config.name.trim().length >= 1) {
    tasks.push(tgCall(token, 'setMyName', { name: config.name.trim().slice(0, 64) }));
  }
  if (config.description.trim().length > 0) {
    tasks.push(
      tgCall(token, 'setMyShortDescription', {
        short_description: config.description.trim().slice(0, 120),
      }),
    );
    tasks.push(
      tgCall(token, 'setMyDescription', {
        description: config.description.trim().slice(0, 512),
      }),
    );
  }
  const rawAppUrl = getPublicAppUrl();
  if (rawAppUrl.startsWith('https://') && BOT_ID_REGEX.test(runtime.botId)) {
    tasks.push(
      tgCall(token, 'setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'Mini Ilova',
          web_app: {
            url: `${rawAppUrl}/miniapp/${runtime.botId}`,
          },
        },
      }),
    );
  }
  await Promise.allSettled(tasks);
}

function buildMarkupForNode(runtime: ActiveBotRuntime, node: BotNodeInput) {
  if (node.keyboardType === 'reply') {
    const keyboard = node.rows
      .map((row) =>
        row.buttons.map((b) => {
          const text = `${b.emoji ? `${b.emoji} ` : ''}${b.label}`.trim() || 'Tugma';
          if (b.action === 'phone') return { text, request_contact: true };
          if (b.action === 'location') return { text, request_location: true };
          return { text };
        }),
      )
      .filter((r) => r.length > 0);
    return keyboard.length > 0 ? { keyboard, resize_keyboard: true } : undefined;
  }

  // Inline keyboard with compact ASCII callback_data mapped via buttonMap
  const inline_keyboard: Array<Array<Record<string, unknown>>> = [];
  for (const row of node.rows) {
    const outRow: Array<Record<string, unknown>> = [];
    for (const b of row.buttons) {
      const text = `${b.emoji ? `${b.emoji} ` : ''}${b.label}`.trim() || 'Tugma';
      if (b.action === 'url' && isSafeHttpUrl(b.target)) {
        outRow.push({ text, url: b.target.trim() });
      } else {
        // Find matching key in buttonMap
        let foundKey = '';
        for (const [k, v] of runtime.buttonMap.entries()) {
          if (v.text === text && v.action === b.action && v.target === b.target) {
            foundKey = k;
            break;
          }
        }
        outRow.push({
          text,
          callback_data: foundKey ? `act:${foundKey}` : `nav:${node.id.slice(0, 30)}`,
        });
      }
    }
    if (outRow.length > 0) inline_keyboard.push(outRow);
  }
  return inline_keyboard.length > 0 ? { inline_keyboard } : undefined;
}

function buildForceSubMarkup(config: LiveBotConfig, channelsOverride?: string[]) {
  const inline_keyboard: Array<Array<Record<string, unknown>>> = [];
  const list = channelsOverride && channelsOverride.length > 0 ? channelsOverride : config.forceSubChannels;
  for (const ch of list) {
    const url = isSafeHttpUrl(ch) ? ch : `https://t.me/${ch.replace(/^@+/, '')}`;
    inline_keyboard.push([{ text: `📢 ${ch}`, url }]);
  }
  inline_keyboard.push([{ text: '✅ Obunani tekshirish', callback_data: 'sub:check' }]);
  return { inline_keyboard };
}

async function getMissingForceSubChannels(
  runtime: ActiveBotRuntime,
  userId: number,
): Promise<string[]> {
  if (!runtime.config.forceSubEnabled || runtime.config.forceSubChannels.length === 0) {
    return [];
  }
  const missing: string[] = [];
  for (const ch of runtime.config.forceSubChannels) {
    const normalized = ch.trim();
    if (!normalized) continue;
    const chatId = normalized.startsWith('@') || /^-100\d+$/.test(normalized)
      ? normalized
      : normalized.replace(/^https?:\/\/t\.me\//i, '').startsWith('+')
        ? ''
        : `@${normalized.replace(/^https?:\/\/t\.me\//i, '').replace(/\/.*$/, '')}`;
    if (!chatId) continue;
    try {
      const res = await tgCall(runtime.token, 'getChatMember', {
        chat_id: chatId,
        user_id: userId,
      });
      if (res.ok && res.result && typeof res.result === 'object') {
        const status = (res.result as { status?: string }).status;
        if (status === 'left' || status === 'kicked') missing.push(normalized);
      }
    } catch {
      // Skip channel if bot isn't admin there yet so owner can still test
    }
  }
  return missing;
}

async function checkSubscribed(runtime: ActiveBotRuntime, userId: number): Promise<boolean> {
  const missing = await getMissingForceSubChannels(runtime, userId);
  return missing.length === 0;
}

async function safeSendMessage(
  runtime: ActiveBotRuntime,
  chatId: number,
  text: string,
  replyMarkup?: Record<string, unknown>,
) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text: text.slice(0, 4000),
    parse_mode: 'Markdown',
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  const res = await tgCall(runtime.token, 'sendMessage', payload);
  if (!res.ok) {
    // Fallback without Markdown if template contains stray symbols
    delete payload.parse_mode;
    return tgCall(runtime.token, 'sendMessage', payload);
  }
  return res;
}

function getStockItems(config: LiveBotConfig): CatalogItemInput[] {
  return config.items.filter((i) => i.inStock);
}

function calcCart(runtime: ActiveBotRuntime, userId: number) {
  const items = getStockItems(runtime.config);
  const cart = runtime.carts.get(userId);
  const entries: Array<{ idx: number; item: CatalogItemInput; qty: number }> = [];
  let subtotal = 0;
  let count = 0;
  if (cart) {
    for (const [idx, qty] of cart.entries()) {
      if (qty > 0 && idx >= 0 && idx < items.length) {
        const item = items[idx];
        entries.push({ idx, item, qty });
        subtotal += item.price * qty;
        count += qty;
      }
    }
  }
  const freeFrom = runtime.config.freeDeliveryFrom;
  const deliveryFee =
    subtotal === 0 || (freeFrom > 0 && subtotal >= freeFrom)
      ? 0
      : runtime.config.deliveryFee;
  const promoCode = runtime.promos.get(userId) || '';
  let discount = 0;
  if (promoCode && subtotal > 0) {
    const found = runtime.config.promoCodes.find(
      (p) => p.enabled && p.code.toUpperCase() === promoCode,
    );
    if (found) {
      discount =
        found.type === 'percent'
          ? Math.round((subtotal * found.value) / 100)
          : found.value;
      discount = Math.min(subtotal, discount);
    }
  }
  const total = Math.max(0, subtotal - discount + deliveryFee);
  return { entries, count, subtotal, discount, deliveryFee, promoCode, total };
}

function buildCatalogMarkup(runtime: ActiveBotRuntime, userId: number) {
  const items = getStockItems(runtime.config).slice(0, 15);
  const cart = runtime.carts.get(userId);
  const inline_keyboard: Array<Array<Record<string, unknown>>> = [];
  items.forEach((item, idx) => {
    const qty = cart?.get(idx) || 0;
    const price = fmtMoney(item.price, runtime.config.currency);
    if (qty > 0) {
      inline_keyboard.push([
        { text: '➖', callback_data: `cat:sub:${idx}` },
        { text: `${item.emoji} ${item.name} (${qty})`, callback_data: `cat:add:${idx}` },
        { text: '➕', callback_data: `cat:add:${idx}` },
      ]);
    } else {
      inline_keyboard.push([
        { text: `${item.emoji} ${item.name} — ${price}`, callback_data: `cat:add:${idx}` },
      ]);
    }
  });
  const { count, total } = calcCart(runtime, userId);
  if (count > 0) {
    inline_keyboard.push([
      {
        text: `🛒 Savatcha (${count}) · ${fmtMoney(total, runtime.config.currency)}`,
        callback_data: 'cat:cart',
      },
    ]);
  }
  inline_keyboard.push([{ text: '🏠 Asosiy menyu', callback_data: 'nav:start' }]);
  return { inline_keyboard };
}

function buildCartMessage(runtime: ActiveBotRuntime, userId: number) {
  const { entries, count, discount, deliveryFee, promoCode, total } = calcCart(runtime, userId);
  if (count === 0) {
    return {
      text: '🛒 Savatchangiz hozircha bo‘sh.',
      markup: {
        inline_keyboard: [
          [{ text: '🛍️ Katalogga o‘tish', callback_data: 'cat:list' }],
          [{ text: '🏠 Asosiy menyu', callback_data: 'nav:start' }],
        ],
      },
    };
  }
  const lines = ['🛒 *Sizning savatchangiz:*', ''];
  for (const { item, qty } of entries) {
    lines.push(
      `• ${item.emoji} ${item.name} × ${qty} = ${fmtMoney(item.price * qty, runtime.config.currency)}`,
    );
  }
  lines.push('');
  if (discount > 0) {
    lines.push(`🎁 Chegirma (${promoCode}): -${fmtMoney(discount, runtime.config.currency)}`);
  }
  lines.push(
    `🚚 Yetkazish: ${deliveryFee === 0 ? 'Bepul' : fmtMoney(deliveryFee, runtime.config.currency)}`,
  );
  lines.push(`💰 *Jami: ${fmtMoney(total, runtime.config.currency)}*`);
  return {
    text: lines.join('\n'),
    markup: {
      inline_keyboard: [
        [{ text: '💳 Buyurtmani rasmiylashtirish', callback_data: 'pay:menu' }],
        [
          { text: '🗑️ Tozalash', callback_data: 'cat:clear' },
          { text: '🛍️ Davom etish', callback_data: 'cat:list' },
        ],
      ],
    },
  };
}

async function sendNode(
  runtime: ActiveBotRuntime,
  chatId: number,
  nodeId: string,
  firstName?: string,
) {
  const node =
    runtime.config.nodes.find((n) => n.id === nodeId) ||
    runtime.config.nodes.find((n) => n.id === runtime.config.startNodeId) ||
    runtime.config.nodes[0];
  if (!node) return;
  const text = interpolateText(node.text, runtime.config, firstName);
  const markup = buildMarkupForNode(runtime, node);
  await safeSendMessage(runtime, chatId, text, markup);
}

async function executeAction(
  runtime: ActiveBotRuntime,
  chatId: number,
  userId: number,
  firstName: string,
  action: BotButtonInput['action'],
  target: string,
) {
  if (action === 'node') {
    await sendNode(runtime, chatId, target, firstName);
    return;
  }
  if (action === 'catalog') {
    if (getStockItems(runtime.config).length === 0) {
      await safeSendMessage(runtime, chatId, 'Hozircha katalogda faol mahsulot yo‘q.');
      return;
    }
    await safeSendMessage(
      runtime,
      chatId,
      '🛍️ *Katalog* — mahsulotni bosib savatchaga qo‘shing:',
      buildCatalogMarkup(runtime, userId),
    );
    return;
  }
  if (action === 'cart') {
    const cartMsg = buildCartMessage(runtime, userId);
    await safeSendMessage(runtime, chatId, cartMsg.text, cartMsg.markup);
    return;
  }
  if (action === 'checkout') {
    const { count, total } = calcCart(runtime, userId);
    if (count === 0) {
      await safeSendMessage(
        runtime,
        chatId,
        'To‘lov uchun avval katalogdan mahsulot tanlang.',
        buildCatalogMarkup(runtime, userId),
      );
      return;
    }
    const providers = [...runtime.config.providers];
    if (runtime.config.cashEnabled) {
      providers.push({ id: 'cash', name: 'Naqd / Kuryerga', enabled: true });
    }
    if (providers.length === 0) {
      providers.push({ id: 'click', name: 'Click Evolution', enabled: true });
      providers.push({ id: 'cash', name: 'Naqd / Kuryerga', enabled: true });
    }
    const inline_keyboard = providers.map((p) => [
      { text: `${p.id === 'cash' ? '💵' : p.id === 'stars' ? '⭐' : '💳'} ${p.name}`, callback_data: `pay:do:${p.id}` },
    ]);
    inline_keyboard.push([{ text: '⬅️ Savatchaga qaytish', callback_data: 'cat:cart' }]);
    await safeSendMessage(
      runtime,
      chatId,
      `💳 *To‘lov usulini tanlang*\nJami summa: *${fmtMoney(total, runtime.config.currency)}*`,
      { inline_keyboard },
    );
    return;
  }
  if (action === 'url') {
    if (isSafeHttpUrl(target)) {
      await safeSendMessage(runtime, chatId, `🔗 Havolani ochish uchun tugmani bosing:`, {
        inline_keyboard: [[{ text: '🔗 Ochish', url: target.trim() }]],
      });
    } else {
      await safeSendMessage(runtime, chatId, `🔗 Havola: ${target}`);
    }
    return;
  }
  if (action === 'phone') {
    await safeSendMessage(runtime, chatId, '📞 Telefon raqamingizni pastdagi tugma orqali yuboring:', {
      keyboard: [[{ text: '📱 Telefon raqamni yuborish', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    });
    return;
  }
  if (action === 'location') {
    await safeSendMessage(runtime, chatId, '📍 Manzilingizni pastdagi tugma orqali yuboring:', {
      keyboard: [[{ text: '📍 Joylashuvni yuborish', request_location: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    });
    return;
  }
  await safeSendMessage(
    runtime,
    chatId,
    interpolateText(target || 'Rahmat!', runtime.config, firstName),
  );
}

async function processUpdate(runtime: ActiveBotRuntime, update: Record<string, unknown>) {
  runtime.updateCount += 1;
  runtime.lastUpdateAtMs = Date.now();

  try {
    // 1. Callback query (Inline buttons)
    const cb = update.callback_query as
      | {
          id: string;
          data?: string;
          from: { id: number; first_name?: string; last_name?: string; username?: string };
          message?: { message_id: number; chat: { id: number } };
        }
      | undefined;

    if (cb && cb.message) {
      const chatId = cb.message.chat.id;
      const userId = cb.from.id;
      const firstName = cb.from.first_name || 'Do‘st';
      const data = cb.data || '';
      runtime.subscribers.add(chatId);
      const prevSub = runtime.subscriberProfiles.get(chatId);
      runtime.subscriberProfiles.set(chatId, {
        id: chatId,
        firstName: firstName.slice(0, 64),
        username: cb.from.username ? `@${cb.from.username}` : prevSub?.username || '',
        lastSeenAtMs: Date.now(),
        messageCount: (prevSub?.messageCount || 0) + 1,
      });

      if (runtime.paused && !runtime.config.adminIds.includes(userId)) {
        await tgCall(runtime.token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: runtime.maintenanceMessage.slice(0, 190) || 'Bot vaqtincha texnik tanaffusda.',
          show_alert: true,
        });
        return;
      }

      if (data.startsWith('ord:')) {
        await handleOrderStatusCallback({
          token: runtime.token,
          callbackId: cb.id,
          chatId,
          messageId: cb.message.message_id,
          fromUserId: userId,
          data,
          allowedAdminIds: runtime.config.adminIds,
          botIdScope: runtime.botId,
        });
        return;
      }

      if (data === 'sub:check') {
        const missing = await getMissingForceSubChannels(runtime, userId);
        if (missing.length === 0) {
          await tgCall(runtime.token, 'answerCallbackQuery', {
            callback_query_id: cb.id,
            text: 'Obuna tasdiqlandi! Xush kelibsiz ✅',
          });
          await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
        } else {
          await tgCall(runtime.token, 'answerCallbackQuery', {
            callback_query_id: cb.id,
            text: `Hali obuna bo‘lmadingiz: ${missing.slice(0, 2).join(', ')}`,
            show_alert: true,
          });
          await tgCall(runtime.token, 'editMessageReplyMarkup', {
            chat_id: chatId,
            message_id: cb.message.message_id,
            reply_markup: buildForceSubMarkup(runtime.config, missing),
          }).catch(() => {});
        }
        return;
      }

      if (data === 'nav:start') {
        await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data.startsWith('nav:')) {
        await sendNode(runtime, chatId, data.slice(4), firstName);
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data.startsWith('act:')) {
        const btn = runtime.buttonMap.get(data.slice(4));
        if (btn) {
          await executeAction(runtime, chatId, userId, firstName, btn.action, btn.target);
        }
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data === 'cat:list') {
        await executeAction(runtime, chatId, userId, firstName, 'catalog', 'all');
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data === 'cat:cart') {
        await executeAction(runtime, chatId, userId, firstName, 'cart', 'open');
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data === 'cat:clear') {
        runtime.carts.delete(userId);
        runtime.promos.delete(userId);
        await tgCall(runtime.token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: 'Savatcha tozalandi',
        });
        await safeSendMessage(
          runtime,
          chatId,
          '🛒 Savatcha tozalandi.',
          buildCatalogMarkup(runtime, userId),
        );
        return;
      }

      if (data.startsWith('cat:add:') || data.startsWith('cat:sub:')) {
        const isAdd = data.startsWith('cat:add:');
        const idx = Number(data.split(':')[2]);
        if (Number.isInteger(idx) && idx >= 0) {
          let cart = runtime.carts.get(userId);
          if (!cart) {
            cart = new Map();
            runtime.carts.set(userId, cart);
          }
          const curr = cart.get(idx) || 0;
          if (isAdd) {
            cart.set(idx, Math.min(99, curr + 1));
          } else if (curr > 1) {
            cart.set(idx, curr - 1);
          } else {
            cart.delete(idx);
          }
          await tgCall(runtime.token, 'editMessageReplyMarkup', {
            chat_id: chatId,
            message_id: cb.message.message_id,
            reply_markup: buildCatalogMarkup(runtime, userId),
          });
        }
        await tgCall(runtime.token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: isAdd ? 'Savatchaga qo‘shildi ✅' : 'Yangilandi',
        });
        return;
      }

      if (data === 'pay:menu') {
        await executeAction(runtime, chatId, userId, firstName, 'checkout', 'pay');
        await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
        return;
      }

      if (data.startsWith('pay:do:')) {
        const providerId = data.slice(7);
        const provider =
          runtime.config.providers.find((p) => p.id === providerId)?.name ||
          (providerId === 'cash' ? 'Naqd / Kuryerga' : providerId.toUpperCase());
        const { entries, count, subtotal, discount, deliveryFee, promoCode, total } = calcCart(
          runtime,
          userId,
        );
        if (count === 0) {
          await tgCall(runtime.token, 'answerCallbackQuery', {
            callback_query_id: cb.id,
            text: 'Savatcha bo‘sh!',
            show_alert: true,
          });
          return;
        }
        const orderNumber = `BU-${crypto.randomInt(1000, 9999)}`;
        const itemsSummary = entries
          .map((e) => `${e.item.emoji} ${e.item.name} × ${e.qty}`)
          .join(', ');
        const fullName = [cb.from.first_name, cb.from.last_name].filter(Boolean).join(' ') || 'Mijoz';
        const phone = runtime.phones.get(userId) || '';

        const orderId = `tg_${crypto.randomBytes(6).toString('hex')}`;
        const nowMs = Date.now();
        runtime.orders.unshift({
          id: orderId,
          orderNumber,
          customerName: fullName,
          customerUsername: cb.from.username ? `@${cb.from.username}` : '',
          customerPhone: phone,
          itemsSummary,
          itemCount: count,
          subtotal,
          discount,
          deliveryFee,
          total,
          promoCode,
          paymentMethod: providerId,
          createdAtMs: nowMs,
        });
        if (runtime.orders.length > 100) runtime.orders.pop();

        const storedOrder: StoredOrderRecord = {
          id: orderId,
          orderNumber,
          botId: runtime.botId,
          botName: runtime.config.name,
          ownerSession: runtime.ownerSession,
          customerName: fullName,
          customerUsername: cb.from.username ? `@${cb.from.username}` : '',
          customerPhone: phone,
          itemsSummary,
          itemCount: count,
          subtotal,
          discount,
          deliveryFee,
          total,
          currency: runtime.config.currency,
          promoCode,
          paymentMethod: providerId,
          status: 'new',
          source: 'telegram',
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
        };
        void saveOrderRecord(storedOrder).catch(() => {});

        runtime.carts.delete(userId);
        runtime.promos.delete(userId);

        const promoLine =
          discount > 0
            ? `\n🎁 Chegirma (${promoCode}): -${fmtMoney(discount, runtime.config.currency)}`
            : '';
        const receiptLine = runtime.config.autoReceipt ? '\n🧾 Elektron chek tayyor.' : '';
        const inviteLine =
          runtime.config.autoInviteChannel && providerId !== 'cash'
            ? `\n🔗 Yopiq kanal havolasi: ${runtime.config.vipChannelLink || 'Admin tomonidan yuboriladi'}`
            : '';
        const summary =
          `✅ *Buyurtma qabul qilindi!* (${orderNumber})\n\n` +
          `${entries.map((e) => `• ${e.item.emoji} ${e.item.name} × ${e.qty}`).join('\n')}${promoLine}\n` +
          `🚚 Yetkazish: ${deliveryFee === 0 ? 'Bepul' : fmtMoney(deliveryFee, runtime.config.currency)}\n` +
          `💳 To‘lov: ${provider}\n` +
          `💰 *Jami: ${fmtMoney(total, runtime.config.currency)}*${receiptLine}${inviteLine}`;

        await safeSendMessage(runtime, chatId, summary, {
          inline_keyboard: [[{ text: '🏠 Asosiy menyu', callback_data: 'nav:start' }]],
        });

        void sendOrderToTelegramChat(storedOrder, {
          botToken: runtime.token,
          chatIds: runtime.config.adminIds,
        }).catch(() => {});

        await tgCall(runtime.token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: 'Buyurtma qabul qilindi ✅',
        });
        return;
      }

      await tgCall(runtime.token, 'answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    // 2. Incoming Message
    const msg = update.message as
      | {
          chat: { id: number; type: string };
          from?: { id: number; first_name?: string; username?: string };
          text?: string;
          contact?: { phone_number: string };
          location?: { latitude: number; longitude: number };
        }
      | undefined;

    if (!msg || !msg.from) return;
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const firstName = msg.from.first_name || 'Do‘st';
    runtime.subscribers.add(chatId);
    const prevMsgSub = runtime.subscriberProfiles.get(chatId);
    const subProfile: SubscriberProfile = {
      id: chatId,
      firstName: firstName.slice(0, 64),
      username: msg.from.username ? `@${msg.from.username}` : prevMsgSub?.username || '',
      lastSeenAtMs: Date.now(),
      messageCount: (prevMsgSub?.messageCount || 0) + 1,
    };
    runtime.subscriberProfiles.set(chatId, subProfile);
    void upsertSubscriber({
      botId: runtime.botId,
      telegramUserId: chatId,
      firstName: subProfile.firstName,
      username: subProfile.username,
      lastSeenAtMs: subProfile.lastSeenAtMs,
      messageCount: subProfile.messageCount,
    }).catch(() => {});

    if (runtime.paused && !runtime.config.adminIds.includes(userId)) {
      await safeSendMessage(
        runtime,
        chatId,
        runtime.maintenanceMessage || '🛠 Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!',
      );
      return;
    }

    if (msg.contact) {
      runtime.phones.set(userId, msg.contact.phone_number);
      await safeSendMessage(
        runtime,
        chatId,
        `✅ Telefon raqamingiz saqlandi: \`${msg.contact.phone_number}\``,
      );
      await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
      return;
    }

    if (msg.location) {
      await safeSendMessage(
        runtime,
        chatId,
        '✅ Joylashuvingiz qabul qilindi! Tez orada bog‘lanamiz.',
      );
      await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
      return;
    }

    const raw = (msg.text || '').trim();
    if (!raw) return;

    if (raw.toLowerCase().startsWith('/start')) {
      const missing = await getMissingForceSubChannels(runtime, userId);
      if (missing.length > 0) {
        await safeSendMessage(
          runtime,
          chatId,
          `Assalomu alaykum, ${firstName}! 👋\n\nBotdan foydalanish uchun quyidagi kanallarga obuna bo‘ling:`,
          buildForceSubMarkup(runtime.config, missing),
        );
        return;
      }
      await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
      return;
    }

    const missingChannels = await getMissingForceSubChannels(runtime, userId);
    if (missingChannels.length > 0) {
      await safeSendMessage(
        runtime,
        chatId,
        'Avval quyidagi kanallarga obuna bo‘ling:',
        buildForceSubMarkup(runtime.config, missingChannels),
      );
      return;
    }

    // Check movie code lookup (e.g. user sends "101")
    const movieQuery = raw.replace(/^#/, '').trim().toLowerCase();
    const matchedMovie = runtime.config.items.find(
      (i) =>
        i.inStock &&
        (i.mediaType === 'movie' || Boolean(i.movieCode)) &&
        i.movieCode &&
        i.movieCode.trim().toLowerCase() === movieQuery,
    );
    if (matchedMovie) {
      const metaParts = [
        matchedMovie.category,
        matchedMovie.year ? String(matchedMovie.year) : '',
        matchedMovie.duration || '',
        matchedMovie.quality || '',
      ].filter(Boolean);
      const caption =
        `🎬 *${matchedMovie.name}* (${matchedMovie.isVip ? '👑 VIP' : 'Bepul'})\n` +
        `🔢 Kod: \`${matchedMovie.movieCode}\`${matchedMovie.rating ? ` · ⭐ ${matchedMovie.rating}` : ''}\n` +
        (metaParts.length > 0 ? `📂 ${metaParts.join(' · ')}\n` : '') +
        (matchedMovie.description ? `\n${matchedMovie.description}\n` : '');
      const rawAppUrl = getPublicAppUrl();
      const watchUrl =
        matchedMovie.videoUrl && matchedMovie.videoUrl.startsWith('https://')
          ? matchedMovie.videoUrl
          : matchedMovie.videoUrl && matchedMovie.videoUrl.startsWith('/api/uploads/') && rawAppUrl.startsWith('https://')
          ? `${rawAppUrl}${matchedMovie.videoUrl}`
          : rawAppUrl.startsWith('https://')
          ? `${rawAppUrl}/miniapp/${runtime.botId}`
          : '';
      const replyMarkup = watchUrl
        ? { inline_keyboard: [[{ text: '▶️ Tomosha qilish', url: watchUrl }]] }
        : { inline_keyboard: [[{ text: '🏠 Asosiy menyu', callback_data: 'nav:start' }]] };
      const photoUrl =
        matchedMovie.imageUrl && matchedMovie.imageUrl.startsWith('https://')
          ? matchedMovie.imageUrl
          : matchedMovie.imageUrl && matchedMovie.imageUrl.startsWith('/api/uploads/') && rawAppUrl.startsWith('https://')
          ? `${rawAppUrl}${matchedMovie.imageUrl}`
          : '';
      if (photoUrl) {
        const photoRes = await tgCall(runtime.token, 'sendPhoto', {
          chat_id: chatId,
          photo: photoUrl,
          caption: caption.slice(0, 1000),
          parse_mode: 'Markdown',
          reply_markup: replyMarkup,
        });
        if (photoRes.ok) return;
      }
      await safeSendMessage(runtime, chatId, caption, replyMarkup);
      return;
    }

    // Check promo code typed directly
    const upper = raw.toUpperCase();
    if (runtime.config.promoCodes.some((p) => p.enabled && p.code.toUpperCase() === upper)) {
      runtime.promos.set(userId, upper);
      await safeSendMessage(
        runtime,
        chatId,
        `🎁 *${upper}* promokodi faollashtirildi! Savatchada chegirma avtomatik qo‘llanadi.`,
      );
      return;
    }

    // Check slash commands
    if (raw.startsWith('/')) {
      const cmdName = raw.slice(1).split(' ')[0].split('@')[0].toLowerCase();
      const cmd = runtime.config.commands.find((c) => c.command === cmdName);
      if (cmd) {
        await sendNode(runtime, chatId, cmd.targetNodeId, firstName);
        return;
      }
    }

    // Check Reply Keyboard button text match
    for (const btn of runtime.buttonMap.values()) {
      if (btn.text === raw) {
        await executeAction(runtime, chatId, userId, firstName, btn.action, btn.target);
        return;
      }
    }

    // Check keyword triggers
    const low = raw.toLowerCase();
    for (const trig of runtime.config.triggers) {
      if (!trig.enabled) continue;
      const keys = trig.keywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (keys.some((k) => low.includes(k))) {
        await safeSendMessage(
          runtime,
          chatId,
          interpolateText(trig.response, runtime.config, firstName),
        );
        if (trig.targetNodeId) {
          await sendNode(runtime, chatId, trig.targetNodeId, firstName);
        }
        return;
      }
    }

    // Helpful fallback
    await safeSendMessage(
      runtime,
      chatId,
      'Xabaringiz qabul qilindi. Menyudan kerakli bo‘limni tanlang:',
      { inline_keyboard: [[{ text: '🏠 Asosiy menyu', callback_data: 'nav:start' }]] },
    );
  } catch (err) {
    runtime.lastError = scrubSecrets(err instanceof Error ? err.message : 'Xatolik');
  }
}

function stopPolling(runtime: ActiveBotRuntime) {
  runtime.pollingActive = false;
  if (runtime.abortController) {
    runtime.abortController.abort();
    runtime.abortController = null;
  }
}

function startPollingLoop(runtime: ActiveBotRuntime) {
  stopPolling(runtime);
  runtime.pollingActive = true;
  const controller = new AbortController();
  runtime.abortController = controller;

  const loop = async () => {
    while (runtime.pollingActive && activeBots.get(runtime.botId) === runtime) {
      try {
        const res = await tgCall(
          runtime.token,
          'getUpdates',
          {
            offset: runtime.pollingOffset,
            timeout: 25,
            allowed_updates: ['message', 'callback_query'],
          },
          controller.signal,
        );
        if (!res.ok) {
          runtime.lastError = scrubSecrets(res.description || 'getUpdates xatoligi');
          if (res.error_code === 401 || res.error_code === 409) {
            runtime.pollingActive = false;
            break;
          }
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        runtime.lastError = '';
        const updates = Array.isArray(res.result) ? res.result : [];
        for (const u of updates) {
          const updateObj = u as Record<string, unknown>;
          const uid = Number(updateObj.update_id);
          if (Number.isFinite(uid)) runtime.pollingOffset = Math.max(runtime.pollingOffset, uid + 1);
          await processUpdate(runtime, updateObj);
        }
      } catch (err) {
        if (controller.signal.aborted) break;
        runtime.lastError = scrubSecrets(err instanceof Error ? err.message : 'Tarmoq xatoligi');
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  };

  void loop();
}

function publicStatus(runtime: ActiveBotRuntime) {
  return {
    connected: true,
    botId: runtime.botId,
    mode: runtime.mode,
    paused: runtime.paused,
    maintenanceMessage: runtime.maintenanceMessage,
    menuButtonText: runtime.menuButtonText,
    telegramUsername: runtime.tgBot.username,
    telegramName: runtime.tgBot.first_name,
    telegramId: runtime.tgBot.id,
    subscriberCount: runtime.subscribers.size,
    orderCount: runtime.orders.length,
    updateCount: runtime.updateCount,
    startedAtMs: runtime.startedAtMs,
    lastUpdateAtMs: runtime.lastUpdateAtMs,
    lastError: runtime.lastError,
  };
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  const globalJsonParser = express.json({ limit: '512kb' });
  app.use('/api', (req, res, next) => {
    // Never cache personalized auth, userbot, bot state, or admin API responses in shared proxies/WebViews
    const isPublicMediaGet = req.method === 'GET' && req.path.startsWith('/uploads/');
    if (!isPublicMediaGet) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('Vary', 'Cookie');
    }
    next();
  });
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/uploads/')) return next();
    return globalJsonParser(req, res, next);
  });

  // Ensure session cookie on health check or connect
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeBots: activeBots.size });
  });

  // Inspect a BotFather token (getMe) without storing or connecting yet
  app.post('/api/telegram/inspect', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const token = String(req.body?.token || '').trim();
    if (!TOKEN_REGEX.test(token)) {
      res.status(400).json({
        ok: false,
        error: 'Token formati noto‘g‘ri. Masalan: 1234567890:ABCdef...',
      });
      return;
    }
    try {
      const me = await tgCall(token, 'getMe');
      if (!me.ok || !me.result || typeof me.result !== 'object') {
        res.status(400).json({
          ok: false,
          error: scrubSecrets(me.description || 'Token Telegram tomonidan tasdiqlanmadi.'),
        });
        return;
      }
      const tgBot = me.result as TelegramUserInfo;
      res.json({
        ok: true,
        bot: {
          id: tgBot.id,
          first_name: tgBot.first_name,
          username: tgBot.username,
        },
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : 'Telegram API bilan aloqa uzildi.'),
      });
    }
  });

  // Connect & start a REAL live Telegram bot
  app.post('/api/telegram/connect', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || '').trim();
    const token = String(req.body?.token || '').trim();
    const requestedMode = req.body?.mode === 'webhook' ? 'webhook' : 'polling';
    const config = sanitizeConfig(req.body?.config);

    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: 'Bot ID noto‘g‘ri.' });
      return;
    }
    if (!TOKEN_REGEX.test(token)) {
      res.status(400).json({
        ok: false,
        error: 'BotFather token formati noto‘g‘ri. Masalan: 1234567890:ABCdef...',
      });
      return;
    }
    if (!config) {
      res.status(400).json({ ok: false, error: 'Bot konfiguratsiyasi to‘liq emas.' });
      return;
    }
    if (!(await enforcePlanForBotConfig(req, res, config, { countBotCreation: true, currentBotId: botId }))) return;

    const existing = activeBots.get(botId);
    if (existing && !safeEqual(existing.ownerSession, sid)) {
      res.status(403).json({ ok: false, error: 'Ushbu bot boshqa sessiyaga ulangan.' });
      return;
    }
    if (!existing && activeBots.size >= MAX_ACTIVE_BOTS) {
      res.status(429).json({
        ok: false,
        error: 'Bir vaqtda ishlaydigan botlar chegarasiga yetildi.',
      });
      return;
    }

    try {
      const me = await tgCall(token, 'getMe');
      if (!me.ok || !me.result || typeof me.result !== 'object') {
        res.status(400).json({
          ok: false,
          error: scrubSecrets(me.description || 'Token Telegram tomonidan tasdiqlanmadi.'),
        });
        return;
      }

      const tgBot = me.result as TelegramUserInfo;
      if (existing) {
        stopPolling(existing);
      }

      const webhookSecret = crypto.randomBytes(24).toString('hex');
      const runtime: ActiveBotRuntime = {
        botId,
        ownerSession: sid,
        token,
        tgBot,
        mode: requestedMode,
        webhookSecret,
        paused: existing?.paused || false,
        maintenanceMessage:
          existing?.maintenanceMessage ||
          '🛠 Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!',
        menuButtonText: existing?.menuButtonText || 'Mini Ilova',
        config: { ...config, username: tgBot.username || config.username },
        buttonMap: rebuildButtonMap(config),
        carts: existing?.carts || new Map(),
        phones: existing?.phones || new Map(),
        promos: existing?.promos || new Map(),
        subscribers: existing?.subscribers || new Set(),
        subscriberProfiles: existing?.subscriberProfiles || new Map(),
        orders: existing?.orders || [],
        startedAtMs: Date.now(),
        lastUpdateAtMs: existing?.lastUpdateAtMs || 0,
        lastError: '',
        updateCount: existing?.updateCount || 0,
        pollingOffset: existing?.pollingOffset || 0,
        pollingActive: false,
        abortController: null,
      };

      activeBots.set(botId, runtime);
      void upsertBotRecord({
        botId,
        ownerSession: sid,
        name: runtime.config.name,
        username: runtime.config.username,
        category: runtime.config.category,
        templateId: runtime.config.templateId,
        accentColor: runtime.config.accentColor,
        currency: runtime.config.currency,
        forceSubEnabled: runtime.config.forceSubEnabled,
        forceSubChannels: runtime.config.forceSubChannels,
        adminIds: runtime.config.adminIds,
        updatedAtMs: Date.now(),
      }).catch(() => {});
      await syncTelegramProfile(runtime);

      const appUrl = getPublicAppUrl();
      if (requestedMode === 'webhook' && appUrl.startsWith('https://')) {
        const whUrl = `${appUrl}/api/telegram/webhook/${botId}`;
        const whRes = await tgCall(token, 'setWebhook', {
          url: whUrl,
          secret_token: webhookSecret,
          allowed_updates: ['message', 'callback_query'],
        });
        if (!whRes.ok) {
          // Automatically fall back to reliable long-polling
          runtime.mode = 'polling';
          await tgCall(token, 'deleteWebhook', { drop_pending_updates: false });
          startPollingLoop(runtime);
        }
      } else {
        runtime.mode = 'polling';
        await tgCall(token, 'deleteWebhook', { drop_pending_updates: false });
        startPollingLoop(runtime);
      }

      // Persist encrypted token & runtime config so live bot survives restarts & Mini App close
      try {
        const encToken = await encryptSecret(token);
        await saveLiveSession({
          sessionKey: `bot:${botId}`,
          ownerSession: sid,
          kind: 'bot_meta',
          payload: {
            botId,
            ownerSession: sid,
            encToken,
            mode: runtime.mode,
            paused: runtime.paused,
            maintenanceMessage: runtime.maintenanceMessage,
            menuButtonText: runtime.menuButtonText,
            config: runtime.config,
          },
          updatedAtMs: Date.now(),
        });
      } catch {
        // Ignore session persist failure
      }

      res.json({ ok: true, status: publicStatus(runtime) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : 'Telegram API bilan aloqa uzildi.'),
      });
    }
  });

  // Sync updated flow/catalog/settings to an already-connected live bot
  app.post('/api/telegram/sync', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    const config = sanitizeConfig(req.body?.config);
    if (!config) {
      res.status(400).json({ ok: false, error: 'Konfiguratsiya noto‘g‘ri.' });
      return;
    }
    if (!(await enforcePlanForBotConfig(req, res, config, { currentBotId: botId }))) return;
    runtime.config = { ...config, username: runtime.tgBot.username || config.username };
    runtime.buttonMap = rebuildButtonMap(runtime.config);
    await syncTelegramProfile(runtime);
    res.json({ ok: true, status: publicStatus(runtime) });
  });

  // Status check (never leaks token)
  app.get('/api/telegram/status/:botId', (req: Request, res: Response) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.json({ ok: true, status: { connected: false, botId } });
      return;
    }
    res.json({ ok: true, status: publicStatus(runtime) });
  });

  // Fetch real orders received from Telegram
  app.get('/api/telegram/orders/:botId', (req: Request, res: Response) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.json({ ok: true, orders: [], subscriberCount: 0 });
      return;
    }
    res.json({
      ok: true,
      orders: runtime.orders,
      subscriberCount: runtime.subscribers.size,
    });
  });

  // Send a test message to an admin/owner Telegram chat ID
  app.post('/api/telegram/test-message', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const chatId = Number(String(req.body?.chatId || '').trim());
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    if (!Number.isFinite(chatId)) {
      res.status(400).json({ ok: false, error: 'Telegram chat ID raqam bo‘lishi kerak.' });
      return;
    }
    const out = await safeSendMessage(
      runtime,
      chatId,
      `✅ *${runtime.config.name}* muvaffaqiyatli ulandi!\n\nBarcha tugmalar, katalog, savatcha va buyruqlar faol. Boshlash uchun /start yuboring.`,
    );
    if (!out.ok) {
      res.status(400).json({
        ok: false,
        error: scrubSecrets(out.description || 'Xabar yuborilmadi. Avval botga /start bosing.'),
      });
      return;
    }
    res.json({ ok: true });
  });

  // Real broadcast to live bot subscribers
  app.post('/api/telegram/broadcast', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    const telegramUser = getAuthenticatedTelegramUser(sid);
    if (!telegramUser?.id) {
      res.status(401).json({ ok: false, code: 'TELEGRAM_AUTH_REQUIRED', error: 'Rassilka uchun Telegram akkauntingizga kiring.' });
      return;
    }
    const ent = await getUserEntitlements(String(telegramUser.id));
    if (!ent.features.includes('broadcast')) {
      res.status(403).json({ ok: false, code: 'PLAN_FEATURE_REQUIRED', plan: ent.planName, error: `Rassilka ${ent.planName} tarifida mavjud emas. Tarifni yangilang.` });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    const buttonText = String(req.body?.buttonText || '').trim().slice(0, 64);
    const buttonUrl = String(req.body?.buttonUrl || '').trim().slice(0, 300);

    if (!message) {
      res.status(400).json({ ok: false, error: 'Xabar matnini kiriting.' });
      return;
    }

    const bodyText = title ? `*${title}*\n\n${message}` : message;
    const replyMarkup =
      buttonText && isSafeHttpUrl(buttonUrl)
        ? { inline_keyboard: [[{ text: buttonText, url: buttonUrl }]] }
        : undefined;

    let sent = 0;
    const targets = Array.from(runtime.subscribers).slice(0, 200);
    for (const chatId of targets) {
      try {
        const r = await safeSendMessage(runtime, chatId, bodyText, replyMarkup);
        if (r.ok) sent++;
      } catch {
        // Ignore blocked users
      }
    }
    res.json({ ok: true, sent, total: targets.length });
  });

  // Disconnect & wipe token from memory
  app.post('/api/telegram/disconnect', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.json({ ok: true });
      return;
    }
    stopPolling(runtime);
    try {
      await tgCall(runtime.token, 'deleteWebhook', { drop_pending_updates: false });
    } catch {
      // Ignore cleanup errors
    }
    activeBots.delete(botId);
    void deleteLiveSession(`bot:${botId}`).catch(() => {});
    res.json({ ok: true });
  });

  // 100% Bot Control: Live full diagnostics (getMe, getWebhookInfo, commands, subscribers)
  app.get('/api/telegram/control/inspect-live/:botId', async (req: Request, res: Response) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    try {
      const [meRes, whRes, cmdRes] = await Promise.all([
        tgCall(runtime.token, 'getMe'),
        tgCall(runtime.token, 'getWebhookInfo'),
        tgCall(runtime.token, 'getMyCommands'),
      ]);
      const wh = (whRes.ok && whRes.result && typeof whRes.result === 'object'
        ? whRes.result
        : {}) as Record<string, unknown>;
      const subscribers = Array.from(runtime.subscriberProfiles.values())
        .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs)
        .slice(0, 100);
      res.json({
        ok: true,
        status: publicStatus(runtime),
        diagnostics: {
          botInfo: meRes.ok ? meRes.result : null,
          webhook: {
            url: typeof wh.url === 'string' && wh.url ? 'Faol (himoyalangan)' : '',
            pendingUpdateCount: Number(wh.pending_update_count) || 0,
            lastErrorMessage: typeof wh.last_error_message === 'string' ? scrubSecrets(wh.last_error_message) : '',
            maxConnections: Number(wh.max_connections) || 0,
          },
          commands: cmdRes.ok && Array.isArray(cmdRes.result) ? cmdRes.result : [],
          subscribers,
          recentOrders: runtime.orders.slice(0, 30),
        },
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : 'Telegram diagnostika xatoligi.'),
      });
    }
  });

  // 100% Bot Control: Pause / Resume with custom maintenance notice
  app.post('/api/telegram/control/pause', (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    runtime.paused = Boolean(req.body?.paused);
    if (typeof req.body?.maintenanceMessage === 'string') {
      runtime.maintenanceMessage = req.body.maintenanceMessage.trim().slice(0, 500) ||
        '🛠 Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!';
    }
    res.json({ ok: true, status: publicStatus(runtime) });
  });

  // 100% Bot Control: Directly update Telegram bot profile, description, commands & menu button
  app.post('/api/telegram/control/profile', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 64) : '';
    const shortDesc = typeof req.body?.shortDescription === 'string' ? req.body.shortDescription.trim().slice(0, 120) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 512) : '';
    const menuButtonText = typeof req.body?.menuButtonText === 'string' ? req.body.menuButtonText.trim().slice(0, 32) : '';
    const rawCmds = Array.isArray(req.body?.commands) ? req.body.commands.slice(0, 15) : null;

    const results: Record<string, { ok: boolean; error?: string }> = {};
    if (name) {
      const r = await tgCall(runtime.token, 'setMyName', { name });
      results.name = { ok: r.ok, error: r.ok ? undefined : scrubSecrets(r.description || 'Xato') };
      if (r.ok) runtime.config.name = name;
    }
    if (typeof req.body?.shortDescription === 'string') {
      const r = await tgCall(runtime.token, 'setMyShortDescription', { short_description: shortDesc });
      results.shortDescription = { ok: r.ok, error: r.ok ? undefined : scrubSecrets(r.description || 'Xato') };
    }
    if (typeof req.body?.description === 'string') {
      const r = await tgCall(runtime.token, 'setMyDescription', { description });
      results.description = { ok: r.ok, error: r.ok ? undefined : scrubSecrets(r.description || 'Xato') };
      if (r.ok) runtime.config.description = description.slice(0, 400);
    }
    if (rawCmds) {
      const cleanCmds = rawCmds
        .map((c: unknown) => {
          const co = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
          return {
            command: String(co.command || '').replace(/^\/+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 32),
            description: String(co.description || 'Buyruq').trim().slice(0, 200),
          };
        })
        .filter((c: { command: string; description: string }) => c.command.length > 0);
      const r = await tgCall(runtime.token, 'setMyCommands', { commands: cleanCmds });
      results.commands = { ok: r.ok, error: r.ok ? undefined : scrubSecrets(r.description || 'Xato') };
    }
    if (menuButtonText) {
      const rawAppUrl = getPublicAppUrl();
      if (rawAppUrl.startsWith('https://') && BOT_ID_REGEX.test(runtime.botId)) {
        const r = await tgCall(runtime.token, 'setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: menuButtonText,
            web_app: { url: `${rawAppUrl}/miniapp/${runtime.botId}` },
          },
        });
        results.menuButton = { ok: r.ok, error: r.ok ? undefined : scrubSecrets(r.description || 'Xato') };
        if (r.ok) runtime.menuButtonText = menuButtonText;
      } else {
        runtime.menuButtonText = menuButtonText;
        results.menuButton = { ok: true };
      }
    }

    res.json({ ok: true, results, status: publicStatus(runtime) });
  });

  // 100% Bot Control: Send direct message to a specific subscriber
  app.post('/api/telegram/control/send-direct', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const chatId = Number(String(req.body?.chatId || '').trim());
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    const buttonText = String(req.body?.buttonText || '').trim().slice(0, 64);
    const buttonUrl = String(req.body?.buttonUrl || '').trim().slice(0, 300);

    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    if (!Number.isFinite(chatId) || !message) {
      res.status(400).json({ ok: false, error: 'Chat ID va xabar matnini kiriting.' });
      return;
    }
    const replyMarkup =
      buttonText && isSafeHttpUrl(buttonUrl)
        ? { inline_keyboard: [[{ text: buttonText, url: buttonUrl }]] }
        : undefined;
    const out = await safeSendMessage(runtime, chatId, message, replyMarkup);
    if (!out.ok) {
      res.status(400).json({ ok: false, error: scrubSecrets(out.description || 'Xabar yuborilmadi.') });
      return;
    }
    res.json({ ok: true });
  });

  // 100% Bot Control: Switch polling / webhook mode live or reset pending updates
  app.post('/api/telegram/control/mode', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const nextMode = req.body?.mode === 'webhook' ? 'webhook' : 'polling';
    const dropPending = Boolean(req.body?.dropPending);
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    try {
      stopPolling(runtime);
      const appUrl = getPublicAppUrl();
      if (nextMode === 'webhook' && appUrl.startsWith('https://')) {
        const whRes = await tgCall(runtime.token, 'setWebhook', {
          url: `${appUrl}/api/telegram/webhook/${runtime.botId}`,
          secret_token: runtime.webhookSecret,
          allowed_updates: ['message', 'callback_query'],
          drop_pending_updates: dropPending,
        });
        if (!whRes.ok) {
          runtime.mode = 'polling';
          await tgCall(runtime.token, 'deleteWebhook', { drop_pending_updates: dropPending });
          startPollingLoop(runtime);
          res.status(400).json({ ok: false, error: scrubSecrets(whRes.description || 'Webhook ulanmadi, pollingga qaytildi.'), status: publicStatus(runtime) });
          return;
        }
        runtime.mode = 'webhook';
      } else {
        runtime.mode = 'polling';
        await tgCall(runtime.token, 'deleteWebhook', { drop_pending_updates: dropPending });
        startPollingLoop(runtime);
      }
      res.json({ ok: true, status: publicStatus(runtime) });
    } catch (err) {
      res.status(502).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'Rejim almashmadi.') });
    }
  });

  // 100% Bot Control: Clear in-memory carts/orders/error log
  app.post('/api/telegram/control/reset-data', (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || '').trim();
    const target = String(req.body?.target || 'errors');
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: 'Bot hozircha ulanmagan.' });
      return;
    }
    if (target === 'carts' || target === 'all') runtime.carts.clear();
    if (target === 'orders' || target === 'all') runtime.orders.length = 0;
    if (target === 'errors' || target === 'all') runtime.lastError = '';
    res.json({ ok: true, status: publicStatus(runtime) });
  });

  // Real Telegram Webhook endpoint (verifies secret token header)
  app.post('/api/telegram/webhook/:botId', async (req: Request, res: Response) => {
    const botId = String(req.params.botId || '').trim();
    const runtime = activeBots.get(botId);
    if (!runtime || runtime.mode !== 'webhook') {
      res.status(404).end();
      return;
    }
    const secretHeader = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (!secretHeader || !safeEqual(secretHeader, runtime.webhookSecret)) {
      res.status(401).end();
      return;
    }
    res.status(200).json({ ok: true });
    if (req.body && typeof req.body === 'object') {
      void processUpdate(runtime, req.body as Record<string, unknown>);
    }
  });

  // Safe standalone Telegram Mini App HTML page for connected live bots
  app.get('/miniapp/:botId', (req: Request, res: Response) => {
    const botId = String(req.params.botId || '').trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(404).type('html').send('<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Topilmadi</title></head><body style="margin:0;background:#06090F;color:#E2E8F0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">Mini Ilova topilmadi</h1><p style="font-size:13px;color:#94A3B8;margin:0">Havola noto‘g‘ri yoki bot hozircha ulanmagan.</p></div></body></html>');
      return;
    }
    const runtime = activeBots.get(botId);
    if (!runtime) {
      res.status(404).type('html').send('<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bot ulanmagan</title></head><body style="margin:0;background:#06090F;color:#E2E8F0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">Mini Ilova faol emas</h1><p style="font-size:13px;color:#94A3B8;margin:0">Ushbu bot hozir Telegramga ulanmagan. BotUsta panelidan ulang.</p></div></body></html>');
      return;
    }

    const publicPayload = {
      botId: runtime.botId,
      name: runtime.config.name,
      username: runtime.tgBot.username || runtime.config.username,
      description: runtime.config.description,
      avatarEmoji: runtime.config.avatarEmoji || '🤖',
      accentColor: runtime.config.accentColor || '#0284C7',
      category: runtime.config.category || 'Biznes',
      templateId: runtime.config.templateId || '',
      coverImage: sanitizeCoverImageUrl(runtime.config.coverImage),
      currency: runtime.config.currency,
      deliveryFee: runtime.config.deliveryFee,
      freeDeliveryFrom: runtime.config.freeDeliveryFrom,
      cashEnabled: runtime.config.cashEnabled,
      cashbackPercent: runtime.config.cashbackPercent,
      providers: runtime.config.providers.filter((p) => p.enabled).map((p) => ({ id: p.id, name: p.name })),
      promoCodes: runtime.config.promoCodes
        .filter((p) => p.enabled && (p.maxUses === 0 || p.usedCount < p.maxUses))
        .map((p) => ({ code: p.code, type: p.type, value: p.value })),
      items: runtime.config.items.filter((i) => i.inStock).map((i) => ({
        id: i.id,
        name: i.name,
        description: i.description,
        category: i.category,
        emoji: i.emoji,
        imageUrl: sanitizeCoverImageUrl(i.imageUrl),
        price: i.price,
        oldPrice: i.oldPrice,
        mediaType: i.mediaType || 'product',
        movieCode: i.movieCode || '',
        videoUrl: sanitizeVideoUrl(i.videoUrl),
        year: i.year,
        duration: i.duration || '',
        quality: i.quality || '',
        rating: i.rating,
        isVip: Boolean(i.isVip),
      })),
    };

    const safeJson = JSON.stringify(publicPayload)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

    const html = `<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>Telegram Mini Ilova</title>
  <script src="https://telegram.org/js/telegram-web-app.js"></script>
  <style>
    :root { --bg:#06090F; --card:#0C1422; --line:rgba(255,255,255,0.09); --text:#F1F5F9; --muted:#94A3B8; --accent:#0284C7; --accent2:#38BDF8; --ok:#34D399; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--text); min-height:100vh; padding-bottom:136px; }
    .hdr { position:sticky; top:0; z-index:10; background:rgba(11,18,32,0.92); backdrop-filter:blur(14px); border-bottom:1px solid var(--line); padding:11px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .hdr-l { display:flex; align-items:center; gap:10px; min-width:0; }
    .av { width:36px; height:36px; border-radius:12px; display:flex; align-items:center; justify-content:center; font-size:18px; color:#fff; flex-shrink:0; }
    .title { font-size:14px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .sub { font-size:11px; color:var(--accent2); font-family:ui-monospace,monospace; }
    .wrap { padding:14px; display:flex; flex-direction:column; gap:12px; max-width:560px; margin:0 auto; }
    .hero { position:relative; border-radius:18px; overflow:hidden; border:1px solid rgba(255,255,255,0.12); min-height:132px; display:flex; flex-direction:column; justify-content:flex-end; background:linear-gradient(135deg,#0A1324,#0F213B,#071422); }
    .hero img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.86; }
    .hero-ov { position:absolute; inset:0; background:linear-gradient(to top,#06090F 12%,rgba(6,9,15,0.52) 60%,rgba(6,9,15,0.16)); }
    .hero-in { position:relative; padding:14px; display:flex; align-items:flex-end; justify-content:space-between; gap:10px; }
    .badge { display:inline-block; padding:3px 8px; border-radius:8px; background:rgba(255,255,255,0.14); border:1px solid rgba(255,255,255,0.18); font-size:10px; font-family:ui-monospace,monospace; color:#BAE6FD; margin-bottom:5px; }
    .cb { flex-shrink:0; padding:7px 10px; border-radius:12px; background:rgba(16,185,129,0.22); border:1px solid rgba(52,211,153,0.35); text-align:center; }
    .cb-v { font-size:12px; font-weight:700; font-family:ui-monospace,monospace; color:#A7F3D0; }
    .cb-l { font-size:9px; color:#D1FAE5; }
    .inp { width:100%; padding:10px 12px; border-radius:12px; border:1px solid var(--line); background:var(--card); color:var(--text); font-size:13px; outline:none; }
    .cats { display:flex; gap:6px; overflow-x:auto; padding-bottom:2px; }
    .chip { border:1px solid var(--line); background:var(--card); color:#CBD5E1; padding:7px 12px; border-radius:11px; font-size:12px; white-space:nowrap; cursor:pointer; }
    .chip.on { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
    .grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; }
    .card-top { display:flex; align-items:center; justify-content:space-between; gap:6px; }
    .em-box { width:38px; height:38px; border-radius:11px; background:rgba(255,255,255,0.06); display:flex; align-items:center; justify-content:center; font-size:20px; }
    .disc { padding:2px 6px; border-radius:6px; background:rgba(244,63,94,0.16); color:#FDA4AF; font-size:10px; font-weight:700; font-family:ui-monospace,monospace; }
    .nm { font-size:13px; font-weight:600; margin-top:7px; line-height:1.3; }
    .ds { font-size:11px; color:var(--muted); margin-top:4px; line-height:1.35; }
    .pr { font-family:ui-monospace,monospace; font-size:13px; font-weight:700; color:var(--accent2); }
    .old { font-family:ui-monospace,monospace; font-size:10px; color:#64748B; text-decoration:line-through; }
    .btn { width:100%; border:0; border-radius:11px; padding:8px 10px; background:rgba(255,255,255,0.08); color:var(--text); font-size:12px; font-weight:600; cursor:pointer; }
    .btn-pri { background:linear-gradient(135deg,#0284C7,#0EA5E9); color:#fff; }
    .qty { display:flex; align-items:center; justify-content:space-between; background:rgba(56,189,248,0.12); border-radius:11px; padding:4px; }
    .qb { width:26px; height:26px; border:0; border-radius:8px; background:#0F1C30; color:#fff; font-weight:700; cursor:pointer; }
    .bar { position:fixed; left:0; right:0; bottom:56px; padding:8px 14px; background:rgba(11,18,32,0.92); backdrop-filter:blur(12px); border-top:1px solid var(--line); }
    .bar-btn { width:100%; max-width:560px; margin:0 auto; display:flex; align-items:center; justify-content:space-between; padding:12px 15px; border:0; border-radius:14px; background:linear-gradient(135deg,#0284C7,#0EA5E9); color:#fff; font-size:13px; font-weight:700; cursor:pointer; }
    .nav { position:fixed; left:0; right:0; bottom:0; height:56px; display:grid; grid-template-columns:repeat(3,1fr); background:rgba(11,18,32,0.96); backdrop-filter:blur(14px); border-top:1px solid var(--line); z-index:20; }
    .ntab { background:transparent; border:0; color:#94A3B8; font-size:11px; font-weight:600; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; }
    .ntab.on { color:var(--accent2); }
    .sheet { position:fixed; inset:0; background:rgba(2,6,14,0.74); display:none; align-items:flex-end; justify-content:center; z-index:30; }
    .sheet.open { display:flex; }
    .sheet-in { width:100%; max-width:560px; max-height:85vh; overflow-y:auto; background:#0B1220; border-top:1px solid var(--line); border-radius:22px 22px 0 0; padding:16px; display:flex; flex-direction:column; gap:10px; }
    .row { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:13px; }
    .pay-row { display:flex; flex-wrap:wrap; gap:6px; }
    .prog { width:100%; height:6px; border-radius:999px; background:rgba(255,255,255,0.1); overflow:hidden; }
    .prog-in { height:100%; background:#10B981; border-radius:999px; }
    .ok-box { background:rgba(16,185,129,0.12); border:1px solid rgba(52,211,153,0.35); border-radius:14px; padding:12px; font-size:12.5px; color:#A7F3D0; display:none; }
  </style>
</head>
<body>
  <header class="hdr">
    <div class="hdr-l">
      <div class="av" id="hdr-av"></div>
      <div style="min-width:0">
        <div class="title" id="hdr-name"></div>
        <div class="sub" id="hdr-user"></div>
      </div>
    </div>
  </header>
  <main class="wrap">
    <div id="ok-box" class="ok-box"></div>
    <section class="hero" id="hero">
      <img id="hero-img" alt="" style="display:none" />
      <div class="hero-ov"></div>
      <div class="hero-in">
        <div style="min-width:0">
          <span class="badge" id="hero-cat"></span>
          <div id="hero-title" style="font-size:17px;font-weight:700;line-height:1.2"></div>
          <div id="desc" style="font-size:11.5px;color:#CBD5E1;margin-top:4px;line-height:1.35"></div>
        </div>
        <div class="cb" id="hero-cb" style="display:none">
          <div class="cb-v" id="hero-cb-v"></div>
          <div class="cb-l">keshbek</div>
        </div>
      </div>
    </section>
    <input id="search" class="inp" type="text" placeholder="Katalogdan qidirish..." />
    <div id="cats" class="cats"></div>
    <div id="grid" class="grid"></div>
  </main>
  <div id="bar" class="bar" style="display:none">
    <button id="bar-btn" class="bar-btn" type="button">
      <span id="bar-lbl"></span>
      <span id="bar-sum" style="font-family:ui-monospace,monospace"></span>
    </button>
  </div>
  <nav class="nav">
    <button id="tab-home" class="ntab on" type="button">Asosiy</button>
    <button id="tab-cat" class="ntab" type="button">Katalog</button>
    <button id="tab-cart" class="ntab" type="button">Savatcha</button>
  </nav>
  <div id="sheet" class="sheet">
    <div class="sheet-in">
      <div class="row">
        <strong style="font-size:15px">Buyurtmani rasmiylashtirish</strong>
        <button id="close-sheet" type="button" class="chip">Yopish</button>
      </div>
      <div id="free-wrap" style="display:none">
        <div id="free-txt" style="font-size:11px;color:#94A3B8;margin-bottom:4px"></div>
        <div class="prog"><div id="free-bar" class="prog-in" style="width:0%"></div></div>
      </div>
      <div id="cart-lines" style="display:flex;flex-direction:column;gap:8px"></div>
      <div style="display:flex;gap:6px">
        <input id="promo" class="inp" type="text" placeholder="Promokod (ixtiyoriy)" />
        <button id="apply-promo" type="button" class="chip">Qo‘llash</button>
      </div>
      <div id="promo-msg" style="font-size:11px;color:#38BDF8"></div>
      <input id="phone" class="inp" type="tel" placeholder="+998 90 123 45 67" />
      <div id="pays" class="pay-row"></div>
      <div id="totals" style="border-top:1px solid var(--line);padding-top:8px;display:flex;flex-direction:column;gap:4px;font-size:13px"></div>
      <button id="submit-btn" type="button" class="btn btn-pri" style="padding:12px;font-size:13px">Buyurtmani tasdiqlash</button>
    </div>
  </div>
  <script id="app-data" type="application/json">${safeJson}</script>
  <script>
  (function(){
    var tg = window.Telegram && window.Telegram.WebApp;
    if (tg) { try { tg.ready(); tg.expand(); tg.setHeaderColor && tg.setHeaderColor('#06090F'); tg.setBackgroundColor && tg.setBackgroundColor('#06090F'); } catch(e){} }
    var data = JSON.parse(document.getElementById('app-data').textContent || '{}');
    document.title = (data.name || 'BotUsta') + ' — Telegram Mini App';
    var av = document.getElementById('hdr-av');
    av.textContent = data.avatarEmoji || '🤖';
    av.style.background = data.accentColor || '#0284C7';
    document.getElementById('hdr-name').textContent = data.name || 'Mini Ilova';
    document.getElementById('hdr-user').textContent = '@' + (data.username || 'bot') + ' · Mini App';
    document.getElementById('hero-cat').textContent = data.category || 'Mini Ilova';
    document.getElementById('hero-title').textContent = data.name || 'Mini Ilova';
    document.getElementById('desc').textContent = data.description || '';
    if (data.coverImage && (data.coverImage.indexOf('https://') === 0 || data.coverImage.indexOf('/src/assets/images/') === 0 || data.coverImage.indexOf('/assets/') === 0)) {
      var img = document.getElementById('hero-img');
      img.setAttribute('src', data.coverImage);
      img.style.display = 'block';
    }
    if (Number(data.cashbackPercent) > 0) {
      document.getElementById('hero-cb').style.display = 'block';
      document.getElementById('hero-cb-v').textContent = '+' + Math.round(data.cashbackPercent) + '%';
    }

    var currency = data.currency === 'USD' ? 'USD' : 'UZS';
    function fmt(n){
      var v = Math.max(0, Math.round(Number(n) || 0));
      return currency === 'USD' ? '$' + v.toLocaleString('en-US') : v.toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g,' ') + ' so‘m';
    }

    var state = { cat:'Barchasi', q:'', cart:{}, promo:null, pay:(data.providers && data.providers[0] ? data.providers[0].id : 'cash') };
    var pays = (data.providers || []).slice();
    if (data.cashEnabled) pays.push({ id:'cash', name:'Naqd pul' });
    if (pays.length === 0) pays.push({ id:'cash', name:'Naqd pul' });
    state.pay = pays[0].id;

    var catSet = ['Barchasi'];
    (data.items || []).forEach(function(it){ if (it.category && catSet.indexOf(it.category) === -1) catSet.push(it.category); });

    function calc(){
      var sub=0, cnt=0;
      Object.keys(state.cart).forEach(function(id){
        var q = state.cart[id] || 0;
        if (q <= 0) return;
        var it = (data.items || []).find(function(x){ return x.id === id; });
        if (it) { sub += (it.price || 0) * q; cnt += q; }
      });
      var disc = state.promo ? (state.promo.type === 'percent' ? Math.round(sub * state.promo.value / 100) : Math.min(state.promo.value, sub)) : 0;
      var del = sub === 0 ? 0 : (data.freeDeliveryFrom > 0 && sub >= data.freeDeliveryFrom ? 0 : (data.deliveryFee || 0));
      var cb = Number(data.cashbackPercent) > 0 ? Math.round(Math.max(0, sub - disc) * data.cashbackPercent / 100) : 0;
      return { sub:sub, cnt:cnt, disc:disc, del:del, cb:cb, total:Math.max(0, sub - disc + del) };
    }

    function renderCats(){
      var box = document.getElementById('cats');
      box.textContent = '';
      catSet.forEach(function(c){
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (state.cat === c ? ' on' : '');
        b.textContent = c;
        b.onclick = function(){ state.cat = c; renderCats(); renderGrid(); };
        box.appendChild(b);
      });
    }

    function renderBar(){
      var c = calc();
      var bar = document.getElementById('bar');
      var tCart = document.getElementById('tab-cart');
      tCart.textContent = c.cnt > 0 ? 'Savatcha (' + c.cnt + ')' : 'Savatcha';
      if (c.cnt === 0) { bar.style.display = 'none'; return; }
      bar.style.display = 'block';
      document.getElementById('bar-lbl').textContent = 'Savatcha (' + c.cnt + ')';
      document.getElementById('bar-sum').textContent = fmt(c.total);
    }

    function renderGrid(){
      var grid = document.getElementById('grid');
      grid.textContent = '';
      var q = state.q.toLowerCase();
      var list = (data.items || []).filter(function(it){
        if (state.cat !== 'Barchasi' && it.category !== state.cat) return false;
        if (!q) return true;
        return (it.name + ' ' + it.description).toLowerCase().indexOf(q) !== -1;
      });
      list.forEach(function(it){
        var card = document.createElement('div');
        card.className = 'card';
        var top = document.createElement('div');
        var rowTop = document.createElement('div'); rowTop.className = 'card-top';
        var hasImg = it.imageUrl && (it.imageUrl.indexOf('https://') === 0 || it.imageUrl.indexOf('/api/uploads/') === 0 || it.imageUrl.indexOf('/src/assets/images/') === 0 || it.imageUrl.indexOf('/assets/') === 0);
        if (hasImg) {
          var imgWrap = document.createElement('div');
          imgWrap.style.cssText = 'position:relative;width:100%;aspect-ratio:4/3;border-radius:11px;overflow:hidden;background:#0F1C30;margin-bottom:6px';
          var pImg = document.createElement('img');
          pImg.setAttribute('src', it.imageUrl);
          pImg.setAttribute('alt', it.name);
          pImg.setAttribute('referrerpolicy', 'no-referrer');
          pImg.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
          pImg.onerror = function(){
            this.style.display = 'none';
            var fb = document.createElement('div');
            fb.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:28px;background:#0F1C30';
            fb.textContent = it.emoji || '📦';
            imgWrap.insertBefore(fb, imgWrap.firstChild);
          };
          imgWrap.appendChild(pImg);
          if (it.oldPrice > it.price && it.price > 0) {
            var pPct = Math.round((it.oldPrice - it.price) * 100 / it.oldPrice);
            var pDisc = document.createElement('span'); pDisc.className = 'disc'; pDisc.textContent = '-' + pPct + '%';
            pDisc.style.cssText = 'position:absolute;top:6px;right:6px;background:rgba(225,29,72,0.92);color:#fff';
            imgWrap.appendChild(pDisc);
          }
          top.appendChild(imgWrap);
        } else {
          var em = document.createElement('div'); em.className = 'em-box'; em.textContent = it.emoji || '📦';
          rowTop.appendChild(em);
          if (it.oldPrice > it.price && it.price > 0) {
            var pct = Math.round((it.oldPrice - it.price) * 100 / it.oldPrice);
            var disc = document.createElement('span'); disc.className = 'disc'; disc.textContent = '-' + pct + '%';
            rowTop.appendChild(disc);
          }
          top.appendChild(rowTop);
        }
        var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.name;
        var ds = document.createElement('div'); ds.className = 'ds'; ds.textContent = it.description || '';
        top.appendChild(nm); top.appendChild(ds);
        var bot = document.createElement('div');
        bot.style.display = 'flex'; bot.style.flexDirection = 'column'; bot.style.gap = '6px';
        if (it.oldPrice > it.price && it.price > 0) {
          var old = document.createElement('div'); old.className = 'old'; old.textContent = fmt(it.oldPrice);
          bot.appendChild(old);
        }
        var pr = document.createElement('div'); pr.className = 'pr';
        if (it.mediaType === 'movie' || it.movieCode) {
          pr.textContent = (it.movieCode ? '#' + it.movieCode + ' · ' : '') + (it.quality || 'HD') + (it.isVip ? ' · VIP' : ' · Bepul');
        } else {
          pr.textContent = it.price > 0 ? fmt(it.price) : 'Bepul';
        }
        bot.appendChild(pr);
        var isMovie = it.mediaType === 'movie' || Boolean(it.movieCode);
        if (isMovie && it.videoUrl && (it.videoUrl.indexOf('https://') === 0 || it.videoUrl.indexOf('/api/uploads/') === 0)) {
          var watchA = document.createElement('a');
          watchA.className = 'btn btn-pri';
          watchA.style.cssText = 'text-align:center;text-decoration:none;display:block';
          watchA.setAttribute('href', it.videoUrl);
          watchA.setAttribute('target', '_blank');
          watchA.setAttribute('rel', 'noopener noreferrer');
          watchA.textContent = '▶ Tomosha qilish';
          bot.appendChild(watchA);
        }
        var qty = state.cart[it.id] || 0;
        if (isMovie) {
          // Movies open directly instead of adding to shopping cart
        } else if (qty === 0) {
          var add = document.createElement('button');
          add.type = 'button'; add.className = 'btn'; add.textContent = '+ Tanlash';
          add.onclick = function(){ state.cart[it.id] = 1; renderGrid(); renderBar(); };
          bot.appendChild(add);
        } else {
          var box = document.createElement('div'); box.className = 'qty';
          var m = document.createElement('button'); m.type='button'; m.className='qb'; m.textContent='-';
          m.onclick = function(){ state.cart[it.id] = Math.max(0, qty - 1); renderGrid(); renderBar(); };
          var n = document.createElement('span'); n.style.fontFamily='ui-monospace,monospace'; n.style.fontWeight='700'; n.textContent = String(qty);
          var p = document.createElement('button'); p.type='button'; p.className='qb'; p.textContent='+';
          p.onclick = function(){ state.cart[it.id] = qty + 1; renderGrid(); renderBar(); };
          box.appendChild(m); box.appendChild(n); box.appendChild(p);
          bot.appendChild(box);
        }
        card.appendChild(top); card.appendChild(bot);
        grid.appendChild(card);
      });
    }

    function renderSheet(){
      var lines = document.getElementById('cart-lines');
      lines.textContent = '';
      Object.keys(state.cart).forEach(function(id){
        var q = state.cart[id] || 0;
        if (q <= 0) return;
        var it = (data.items || []).find(function(x){ return x.id === id; });
        if (!it) return;
        var r = document.createElement('div'); r.className = 'row';
        var l = document.createElement('span'); l.textContent = (it.emoji || '') + ' ' + it.name + ' ×' + q;
        var p = document.createElement('span'); p.style.fontFamily='ui-monospace,monospace'; p.textContent = fmt((it.price || 0) * q);
        r.appendChild(l); r.appendChild(p); lines.appendChild(r);
      });
      var payBox = document.getElementById('pays'); payBox.textContent = '';
      pays.forEach(function(pm){
        var b = document.createElement('button'); b.type='button';
        b.className = 'chip' + (state.pay === pm.id ? ' on' : '');
        b.textContent = pm.name;
        b.onclick = function(){ state.pay = pm.id; renderSheet(); };
        payBox.appendChild(b);
      });
      var c = calc();
      var freeWrap = document.getElementById('free-wrap');
      if (data.freeDeliveryFrom > 0) {
        freeWrap.style.display = 'block';
        var pct = Math.min(100, Math.round(c.sub * 100 / data.freeDeliveryFrom));
        document.getElementById('free-bar').style.width = pct + '%';
        document.getElementById('free-txt').textContent = c.sub >= data.freeDeliveryFrom
          ? 'Bepul yetkazib berish faollashdi!'
          : 'Bepul yetkazish uchun yana ' + fmt(data.freeDeliveryFrom - c.sub) + ' qo‘shing';
      } else {
        freeWrap.style.display = 'none';
      }
      var tot = document.getElementById('totals'); tot.textContent = '';
      function addLine(k, v, bold, col){
        var r = document.createElement('div'); r.className='row';
        var a = document.createElement('span'); a.textContent = k;
        var b = document.createElement('span'); b.style.fontFamily='ui-monospace,monospace'; b.textContent = v;
        if (bold) { a.style.fontWeight='700'; b.style.fontWeight='700'; }
        if (col) b.style.color = col;
        r.appendChild(a); r.appendChild(b); tot.appendChild(r);
      }
      addLine('Oraliq summa', fmt(c.sub));
      if (c.disc > 0) addLine('Chegirma', '-' + fmt(c.disc), false, '#34D399');
      addLine('Yetkazish', c.del === 0 ? 'Bepul' : fmt(c.del));
      if (c.cb > 0) addLine('Keshbek bonusi', '+' + fmt(c.cb), false, '#34D399');
      addLine('Jami', fmt(c.total), true, '#38BDF8');
    }

    function setTab(id){
      ['tab-home','tab-cat','tab-cart'].forEach(function(k){
        document.getElementById(k).classList.toggle('on', k === id);
      });
      if (id === 'tab-home') { document.getElementById('hero').style.display = 'flex'; window.scrollTo(0, 0); }
      if (id === 'tab-cat') { document.getElementById('hero').style.display = 'none'; document.getElementById('search').focus(); }
      if (id === 'tab-cart') { renderSheet(); document.getElementById('sheet').classList.add('open'); }
    }

    document.getElementById('tab-home').onclick = function(){ setTab('tab-home'); };
    document.getElementById('tab-cat').onclick = function(){ setTab('tab-cat'); };
    document.getElementById('tab-cart').onclick = function(){ setTab('tab-cart'); };
    document.getElementById('search').oninput = function(e){ state.q = e.target.value || ''; renderGrid(); };
    document.getElementById('bar-btn').onclick = function(){ renderSheet(); document.getElementById('sheet').classList.add('open'); };
    document.getElementById('close-sheet').onclick = function(){ document.getElementById('sheet').classList.remove('open'); };
    document.getElementById('apply-promo').onclick = function(){
      var code = (document.getElementById('promo').value || '').trim().toUpperCase();
      var found = (data.promoCodes || []).find(function(p){ return p.code === code; });
      var msg = document.getElementById('promo-msg');
      if (!found) { state.promo = null; msg.textContent = 'Promokod topilmadi'; }
      else { state.promo = found; msg.textContent = found.code + ' qo‘llandi!'; }
      renderSheet(); renderBar();
    };
    document.getElementById('submit-btn').onclick = function(){
      var btn = document.getElementById('submit-btn');
      var items = Object.keys(state.cart).filter(function(id){ return state.cart[id] > 0; }).map(function(id){ return { id:id, qty:state.cart[id] }; });
      if (items.length === 0) return;
      btn.disabled = true; btn.textContent = 'Yuborilmoqda...';
      var tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
      fetch('/api/miniapp/' + encodeURIComponent(data.botId) + '/order', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({
          items:items,
          phone:(document.getElementById('phone').value || '').trim(),
          promoCode:state.promo ? state.promo.code : '',
          paymentMethod:state.pay,
          customerName:tgUser ? (tgUser.first_name || 'Mini Ilova') : 'Mini Ilova Mijoz',
          customerUsername:tgUser && tgUser.username ? '@' + tgUser.username : ''
        })
      }).then(function(r){ return r.json(); }).then(function(out){
        btn.disabled = false; btn.textContent = 'Buyurtmani tasdiqlash';
        if (out && out.ok) {
          state.cart = {}; state.promo = null;
          document.getElementById('sheet').classList.remove('open');
          renderGrid(); renderBar();
          var ok = document.getElementById('ok-box');
          ok.textContent = 'Buyurtmangiz qabul qilindi: ' + out.orderNumber + ' (' + fmt(out.total) + ')';
          ok.style.display = 'block';
          if (tg && tg.HapticFeedback) { try { tg.HapticFeedback.notificationOccurred('success'); } catch(e){} }
        }
      }).catch(function(){ btn.disabled = false; btn.textContent = 'Buyurtmani tasdiqlash'; });
    };

    renderCats(); renderGrid(); renderBar();
  })();
  </script>
</body>
</html>`;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).type('html').send(html);
  });

  // Safe order submission endpoint for standalone Telegram Mini App
  app.post('/api/miniapp/:botId/order', async (req: Request, res: Response) => {
    const botId = String(req.params.botId || '').trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri bot ID.' });
      return;
    }
    const runtime = activeBots.get(botId);
    if (!runtime) {
      res.status(404).json({ ok: false, error: 'Bot hozircha faol emas.' });
      return;
    }
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    const lines: string[] = [];
    let subtotal = 0;
    let itemCount = 0;
    for (const entry of rawItems) {
      const id = String((entry as { id?: unknown })?.id || '');
      const qty = Math.max(0, Math.min(99, Math.round(Number((entry as { qty?: unknown })?.qty) || 0)));
      if (!id || qty <= 0) continue;
      const item = runtime.config.items.find((i) => i.id === id && i.inStock);
      if (!item) continue;
      lines.push(`${item.emoji} ${item.name} ×${qty}`);
      subtotal += item.price * qty;
      itemCount += qty;
    }
    if (itemCount === 0) {
      res.status(400).json({ ok: false, error: 'Savatcha bo‘sh.' });
      return;
    }

    const promoInput = String(req.body?.promoCode || '').trim().toUpperCase().slice(0, 24);
    let discount = 0;
    let appliedPromo = '';
    if (promoInput) {
      const promo = runtime.config.promoCodes.find(
        (p) => p.enabled && p.code === promoInput && (p.maxUses === 0 || p.usedCount < p.maxUses),
      );
      if (promo) {
        discount =
          promo.type === 'percent'
            ? Math.round((subtotal * promo.value) / 100)
            : Math.min(promo.value, subtotal);
        appliedPromo = promo.code;
      }
    }
    const deliveryFee =
      runtime.config.freeDeliveryFrom > 0 && subtotal >= runtime.config.freeDeliveryFrom
        ? 0
        : runtime.config.deliveryFee;
    const total = Math.max(0, subtotal - discount + deliveryFee);

    const allowedMethods = ['click', 'payme', 'uzum', 'stars', 'octo', 'cryptobot', 'cash'];
    const rawPay = String(req.body?.paymentMethod || 'cash');
    const paymentMethod = allowedMethods.includes(rawPay) ? rawPay : 'cash';

    const orderNumber = `MA-${1000 + runtime.orders.length + 1}`;
    const order: LiveOrderRecord = {
      id: `ma_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      orderNumber,
      customerName: String(req.body?.customerName || 'Mini Ilova Mijoz').slice(0, 80),
      customerUsername: String(req.body?.customerUsername || '').slice(0, 64),
      customerPhone: String(req.body?.phone || '').slice(0, 32),
      itemsSummary: lines.join(', ').slice(0, 500),
      itemCount,
      subtotal,
      discount,
      deliveryFee,
      total,
      promoCode: appliedPromo,
      paymentMethod,
      createdAtMs: Date.now(),
    };
    runtime.orders.unshift(order);
    if (runtime.orders.length > 200) runtime.orders.length = 200;

    const storedOrder: StoredOrderRecord = {
      id: order.id,
      orderNumber,
      botId,
      botName: runtime.config.name,
      ownerSession: runtime.ownerSession,
      customerName: order.customerName,
      customerUsername: order.customerUsername,
      customerPhone: order.customerPhone,
      itemsSummary: order.itemsSummary,
      itemCount,
      subtotal,
      discount,
      deliveryFee,
      total,
      currency: runtime.config.currency,
      promoCode: appliedPromo,
      paymentMethod,
      status: 'new',
      source: 'miniapp',
      createdAtMs: order.createdAtMs,
      updatedAtMs: order.createdAtMs,
    };
    void saveOrderRecord(storedOrder).catch(() => {});
    void (async () => {
      try {
        const fullBot = await getFullBot(botId);
        if (fullBot) {
          const prevStats = (fullBot.data.stats && typeof fullBot.data.stats === 'object'
            ? fullBot.data.stats
            : {}) as Record<string, unknown>;
          await upsertFullBot({
            id: botId,
            ownerKey: fullBot.ownerKey,
            data: {
              ...fullBot.data,
              stats: {
                ...prevStats,
                totalOrders: Number(prevStats.totalOrders || 0) + 1,
                totalRevenue: Number(prevStats.totalRevenue || 0) + storedOrder.total,
              },
              updatedAtMs: Date.now(),
            },
            updatedAtMs: Date.now(),
          });
        }
      } catch {
        // Ignore stats update error
      }
    })();
    void sendOrderToTelegramChat(storedOrder, {
      botToken: runtime.token,
      chatIds: runtime.config.adminIds,
    }).catch(() => {});

    res.json({ ok: true, orderNumber, total });
  });

  // Render PostgreSQL health & Bot/Order persistence API
  app.get('/api/db/health', async (_req: Request, res: Response) => {
    try {
      const health = await getDbHealth();
      res.json(health);
    } catch (err) {
      res.status(500).json({ ok: false, mode: 'memory', message: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  app.get('/api/bots', async (req: Request, res: Response) => {
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.json({ ok: true, bots: [] });
      return;
    }
    try {
      const bots = await listStoredBots(sid, 100);
      res.json({ ok: true, bots });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  app.post('/api/bots/sync', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || '').trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri bot ID.' });
      return;
    }
    try {
      const saved = await upsertBotRecord({
        botId,
        ownerSession: sid,
        name: String(req.body?.name || 'Bot').slice(0, 100),
        username: String(req.body?.username || '').slice(0, 64),
        category: String(req.body?.category || '').slice(0, 60),
        templateId: String(req.body?.templateId || '').slice(0, 64),
        accentColor: String(req.body?.accentColor || '#0284C7'),
        currency: req.body?.currency === 'USD' ? 'USD' : 'UZS',
        forceSubEnabled: Boolean(req.body?.forceSubEnabled),
        forceSubChannels: Array.isArray(req.body?.forceSubChannels) ? req.body.forceSubChannels : [],
        adminIds: Array.isArray(req.body?.adminIds) ? req.body.adminIds.map((n: unknown) => Number(n)) : [],
        updatedAtMs: Date.now(),
      });
      res.json({ ok: true, bot: saved });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  app.get('/api/orders', async (req: Request, res: Response) => {
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.json({ ok: true, orders: [] });
      return;
    }
    const botId = String(req.query?.botId || '').trim();
    if (botId && !BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri bot ID.' });
      return;
    }
    try {
      const orders = await listStoredOrders({
        ownerSession: sid,
        botId: botId || undefined,
        limit: 100,
      });
      res.json({ ok: true, orders });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  app.post('/api/orders', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || '').trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri bot ID.' });
      return;
    }
    const itemsSummary = String(req.body?.itemsSummary || '').trim().slice(0, 600);
    if (!itemsSummary) {
      res.status(400).json({ ok: false, error: 'Buyurtma tarkibi bo‘sh.' });
      return;
    }
    const nowMs = Date.now();
    const orderNumber = String(req.body?.orderNumber || `BU-${crypto.randomInt(1000, 9999)}`).slice(0, 32);
    const runtime = activeBots.get(botId);
    const storedOrder: StoredOrderRecord = {
      id: `api_${crypto.randomBytes(6).toString('hex')}`,
      orderNumber,
      botId,
      botName: String(req.body?.botName || runtime?.config.name || 'Bot').slice(0, 100),
      ownerSession: runtime?.ownerSession || sid,
      customerName: String(req.body?.customerName || 'Mijoz').slice(0, 100),
      customerUsername: String(req.body?.customerUsername || '').slice(0, 64),
      customerPhone: String(req.body?.customerPhone || '').slice(0, 32),
      itemsSummary,
      itemCount: Math.max(1, Math.round(Number(req.body?.itemCount) || 1)),
      subtotal: Math.max(0, Number(req.body?.subtotal) || Number(req.body?.total) || 0),
      discount: Math.max(0, Number(req.body?.discount) || 0),
      deliveryFee: Math.max(0, Number(req.body?.deliveryFee) || 0),
      total: Math.max(0, Number(req.body?.total) || 0),
      currency: req.body?.currency === 'USD' ? 'USD' : 'UZS',
      promoCode: String(req.body?.promoCode || '').slice(0, 32),
      paymentMethod: String(req.body?.paymentMethod || 'cash').slice(0, 32),
      status: 'new',
      source: 'api',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    try {
      const saved = await saveOrderRecord(storedOrder);
      const notify = await sendOrderToTelegramChat(saved, {
        botToken: runtime?.token,
        chatIds: runtime?.config.adminIds || [],
      });
      res.json({ ok: true, order: saved, notifiedChats: notify.sent });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  app.patch('/api/orders/:id/status', async (req: Request, res: Response) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: 'Sessiya topilmadi.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const status = normalizeOrderStatus(req.body?.status);
    try {
      const updated = await updateOrderStatus(id, status, { ownerSession: sid });
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Buyurtma topilmadi.' });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : 'DB error') });
    }
  });

  // BotUsta official Telegram bot webhook & status (/api/official/*)
  registerOfficialBotWebhook(app);

  // Verified Telegram Account sign-in routes (/api/auth/telegram/*)
  const isUserbotConfigured = () => {
    const apiId = Number(process.env.TG_API_ID || 0);
    const apiHash = String(process.env.TG_API_HASH || '').trim();
    return Number.isFinite(apiId) && apiId > 0 && apiHash.length >= 16;
  };
  registerTelegramAuthRoutes(app, {
    getOrCreateSession,
    getSessionFromReq,
    rotateSession,
    clearSessionCookie,
    onLogout: (oldSid) => {
      validSessions.delete(oldSid);
      clearUserbotSessionAlias(oldSid);
    },
    verifySameOrigin,
    getOfficialBotUsername,
    isAdminTelegramId,
    isUserbotConfigured,
  });

  // Owner-only BotUsta Admin routes (/api/admin/*) — fail-closed unless ADMIN_CHAT_ID matches verified session
  registerAdminRoutes(app, {
    getSessionFromReq,
    verifySameOrigin,
    getOfficialStatus: getOfficialBotStatus,
    getActiveBotsCount: () => activeBots.size,
    broadcastOfficialMessage,
  });

  // Pre-hydrate persisted Telegram auth session before protected routes so ownerKey
  // matches permanent tg_${userId} immediately even after a Render restart or cold wake-up.
  app.use(['/api/userbot', '/api/state', '/api/admin'], async (req, _res, next) => {
    try {
      const sid = getSessionFromReq(req);
      if (sid && !getAuthenticatedTelegramUser(sid)) {
        await getAuthenticatedTelegramUserAsync(sid);
      }
    } catch {
      // Non-fatal
    }
    next();
  });

  // Safe uploaded product photos & movie videos (/api/uploads/*) — anchored to process.cwd()
  registerUploadRoutes(app, process.cwd(), { verifySameOrigin });

  // Personal Telegram Profile (Phone + SMS) live Clock, AI Auto-Reply & Bot creation routes
  registerUserbotRoutes(app, {
    getOrCreateSession,
    getSessionFromReq,
    rotateSession,
    getOwnerKey: (req) => {
      const sid = getSessionFromReq(req);
      const tgUser = getAuthenticatedTelegramUser(sid);
      if (tgUser?.id) return `tg_${tgUser.id}`;
      return sid ? `sid_${sid}` : null;
    },
    verifySameOrigin,
    onAuthenticated: (sid, user) => {
      setAuthenticatedTelegramUser(sid, {
        ...user,
        authMethod: 'phone',
      });
    },
  });

  // Owner-scoped persistent state API (/api/state/*) — replaces Firebase Firestore
  registerStateRoutes(app, {
    getOrCreateSession,
    getSessionFromReq,
    verifySameOrigin,
    onBotOrCatalogChanged: async (botId, ownerKey) => {
      const runtime = activeBots.get(botId);
      if (!runtime) return;
      try {
        const [fullBot, dbItems] = await Promise.all([
          getFullBot(botId),
          listCatalogItemsByBot(botId, ownerKey, 200),
        ]);
        if (fullBot) {
          const rawConfig = {
            ...fullBot.data,
            items: dbItems.map((i) => ({ ...i.data, id: i.id })),
          };
          const nextCfg = sanitizeConfig(rawConfig);
          if (nextCfg) {
            runtime.config = { ...nextCfg, username: runtime.tgBot.username || nextCfg.username };
            runtime.buttonMap = rebuildButtonMap(runtime.config);
            const encToken = await encryptSecret(runtime.token);
            await saveLiveSession({
              sessionKey: `bot:${botId}`,
              ownerSession: runtime.ownerSession,
              kind: 'bot_meta',
              payload: {
                botId,
                ownerSession: runtime.ownerSession,
                encToken,
                mode: runtime.mode,
                paused: runtime.paused,
                maintenanceMessage: runtime.maintenanceMessage,
                menuButtonText: runtime.menuButtonText,
                config: runtime.config,
              },
              updatedAtMs: Date.now(),
            });
          }
        }
      } catch {
        // Ignore live bot resync error
      }
    },
    onOrderCreated: async (order, botId) => {
      const runtime = activeBots.get(botId);
      await sendOrderToTelegramChat(order, {
        botToken: runtime?.token,
        chatIds: runtime?.config.adminIds || [],
      }).catch(() => {});
    },
    onBotDeleted: async (botId) => {
      const runtime = activeBots.get(botId);
      if (runtime) {
        stopPolling(runtime);
        activeBots.delete(botId);
      }
      await deleteLiveSession(`bot:${botId}`).catch(() => {});
    },
  });

  // Restore persisted active polling bots on server boot
  const restorePersistedLiveBots = async () => {
    try {
      const sessions = await listLiveSessionsByKind('bot_meta', MAX_ACTIVE_BOTS);
      let restored = 0;
      for (const s of sessions) {
        const botId = String(s.payload?.botId || '').trim();
        if (!botId || !BOT_ID_REGEX.test(botId) || activeBots.has(botId)) continue;
        const encToken = typeof s.payload?.encToken === 'string' ? s.payload.encToken : '';
        if (!encToken) continue;
        const token = await decryptSecret(encToken);
        if (!TOKEN_REGEX.test(token)) continue;
        const config = sanitizeConfig(s.payload?.config);
        if (!config) continue;
        try {
          const me = await tgCall(token, 'getMe');
          if (!me.ok || !me.result || typeof me.result !== 'object') continue;
          const tgBot = me.result as TelegramUserInfo;
          const runtime: ActiveBotRuntime = {
            botId,
            ownerSession: String(s.payload?.ownerSession || s.ownerSession || ''),
            token,
            tgBot,
            mode: 'polling',
            webhookSecret: crypto.randomBytes(24).toString('hex'),
            paused: Boolean(s.payload?.paused),
            maintenanceMessage: String(
              s.payload?.maintenanceMessage ||
                '🛠 Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!',
            ),
            menuButtonText: String(s.payload?.menuButtonText || 'Mini Ilova'),
            config: { ...config, username: tgBot.username || config.username },
            buttonMap: rebuildButtonMap(config),
            carts: new Map(),
            phones: new Map(),
            promos: new Map(),
            subscribers: new Set(),
            subscriberProfiles: new Map(),
            orders: [],
            startedAtMs: Date.now(),
            lastUpdateAtMs: 0,
            lastError: '',
            updateCount: 0,
            pollingOffset: 0,
            pollingActive: false,
            abortController: null,
          };
          activeBots.set(botId, runtime);
          await tgCall(token, 'deleteWebhook', { drop_pending_updates: false }).catch(() => {});
          startPollingLoop(runtime);
          restored += 1;
        } catch {
          // Skip dead/revoked tokens cleanly
        }
      }
      if (restored > 0) {
        console.log(`BotUsta: Restored ${restored} persisted live Telegram bot(s).`);
      }
    } catch {
      // Ignore boot restore errors
    }
  };

  // Initialize Render PostgreSQL (or persistent file store) and restore active services
  await initDatabase();
  void startOfficialBot();
  void restorePersistedLiveBots();
  void restorePersistedUserbots();

  // Vite dev middleware or static dist serving (supports both tsx server.ts and dist-server/server.mjs)
  const isProd = process.env.NODE_ENV === 'production';
  const distCandidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(__dirname, '..', 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  const distDir = distCandidates.find((p) => fs.existsSync(path.join(p, 'index.html'))) || distCandidates[0];

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'API manzili topilmadi.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Always return clean JSON errors for /api/* (e.g., malformed JSON or 413 payload errors)
  app.use((err: { status?: number; type?: string; message?: string }, req: Request, res: Response, next: (e?: unknown) => void) => {
    if (!req.path.startsWith('/api/')) return next(err);
    const status = err?.status || (err?.type === 'entity.too.large' ? 413 : 400);
    const msg =
      status === 413
        ? 'Yuborilgan fayl hajmi juda katta.'
        : status === 400
          ? 'So‘rov ma’lumoti noto‘g‘ri formatda.'
          : 'Serverda vaqtinchalik xatolik yuz berdi.';
    res.status(status).json({ ok: false, error: msg });
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`BotUsta server listening on http://0.0.0.0:${PORT}`);
  });

  const handleShutdown = () => {
    try {
      flushDiskSnapshotSync();
    } catch {
      // Ignore flush error on exit
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  };
  process.once('SIGTERM', handleShutdown);
  process.once('SIGINT', handleShutdown);
}

void createApp();
