import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolConfig } from 'pg';

export type OrderStatus = 'new' | 'confirmed' | 'shipping' | 'done' | 'cancelled';

export interface StoredBotRecord {
  botId: string;
  ownerSession: string;
  name: string;
  username: string;
  category: string;
  templateId: string;
  accentColor: string;
  currency: string;
  forceSubEnabled: boolean;
  forceSubChannels: string[];
  adminIds: number[];
  updatedAtMs: number;
}

export interface StoredOrderRecord {
  id: string;
  orderNumber: string;
  botId: string;
  botName: string;
  ownerSession: string;
  customerName: string;
  customerUsername: string;
  customerPhone: string;
  itemsSummary: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  currency: string;
  promoCode: string;
  paymentMethod: string;
  status: OrderStatus;
  source: 'telegram' | 'miniapp' | 'api';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StoredSubscriberRecord {
  botId: string;
  telegramUserId: number;
  firstName: string;
  username: string;
  lastSeenAtMs: number;
  messageCount: number;
}

export interface StoredLiveSession {
  sessionKey: string;
  ownerSession: string;
  kind: 'userbot' | 'bot_meta';
  payload: Record<string, unknown>;
  updatedAtMs: number;
}

export interface StoredAppBot {
  id: string;
  ownerKey: string;
  data: Record<string, unknown>;
  updatedAtMs: number;
}

export interface StoredCatalogItem {
  id: string;
  botId: string;
  ownerKey: string;
  data: Record<string, unknown>;
  updatedAtMs: number;
}

export interface StoredBroadcast {
  id: string;
  botId: string;
  ownerKey: string;
  data: Record<string, unknown>;
  createdAtMs: number;
}

export interface StoredAuthSession {
  sid: string;
  userJson: Record<string, unknown>;
  updatedAtMs: number;
}

export interface DbHealthInfo {
  ok: boolean;
  mode: 'postgres' | 'file' | 'memory';
  configured: boolean;
  message: string;
  tables: string[];
  counts: {
    bots: number;
    appBots: number;
    items: number;
    orders: number;
    subscribers: number;
    sessions: number;
  };
}

const VALID_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'new',
  'confirmed',
  'shipping',
  'done',
  'cancelled',
]);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'botusta-store.json');

let pool: Pool | null = null;
let mode: 'postgres' | 'file' | 'memory' = 'file';
let lastDbMessage = 'Lokal fayl bazasi faol (data/botusta-store.json).';

// Local cache & fallback backing store (persisted atomically to disk when PostgreSQL is unavailable)
const memBots = new Map<string, StoredBotRecord>();
const memAppBots = new Map<string, StoredAppBot>();
const memCatalogItems = new Map<string, StoredCatalogItem>();
const memBroadcasts = new Map<string, StoredBroadcast>();
const memOrders = new Map<string, StoredOrderRecord>();
const memSubscribers = new Map<string, StoredSubscriberRecord>();
const memSessions = new Map<string, StoredLiveSession>();
const memAuthSessions = new Map<string, StoredAuthSession>();
const memSettings = new Map<string, unknown>();

let flushTimer: NodeJS.Timeout | null = null;

function scheduleDiskFlush() {
  if (mode === 'postgres') return;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    writeDiskSnapshotSync();
  }, 150);
  flushTimer.unref?.();
}

export function flushDiskSnapshotSync() {
  if (mode === 'postgres') return;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  writeDiskSnapshotSync();
}

function writeDiskSnapshotSync() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const payload = {
      version: 2,
      updatedAtMs: Date.now(),
      bots: Array.from(memBots.values()),
      appBots: Array.from(memAppBots.values()),
      catalogItems: Array.from(memCatalogItems.values()),
      broadcasts: Array.from(memBroadcasts.values()),
      orders: Array.from(memOrders.values()),
      subscribers: Array.from(memSubscribers.values()),
      liveSessions: Array.from(memSessions.values()),
      authSessions: Array.from(memAuthSessions.values()),
      settings: Array.from(memSettings.entries()),
    };
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn('BotUsta file store write warning:', scrubDbError(err));
  }
}

function loadDiskSnapshotSync() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (Array.isArray(parsed.bots)) {
      for (const b of parsed.bots as StoredBotRecord[]) {
        if (b?.botId) memBots.set(b.botId, b);
      }
    }
    if (Array.isArray(parsed.appBots)) {
      for (const b of parsed.appBots as StoredAppBot[]) {
        if (b?.id) memAppBots.set(b.id, b);
      }
    }
    if (Array.isArray(parsed.catalogItems)) {
      for (const i of parsed.catalogItems as StoredCatalogItem[]) {
        if (i?.id) memCatalogItems.set(i.id, i);
      }
    }
    if (Array.isArray(parsed.broadcasts)) {
      for (const bc of parsed.broadcasts as StoredBroadcast[]) {
        if (bc?.id) memBroadcasts.set(bc.id, bc);
      }
    }
    if (Array.isArray(parsed.orders)) {
      for (const o of parsed.orders as StoredOrderRecord[]) {
        if (o?.id) memOrders.set(o.id, o);
      }
    }
    if (Array.isArray(parsed.subscribers)) {
      for (const s of parsed.subscribers as StoredSubscriberRecord[]) {
        if (s?.botId && Number.isFinite(s.telegramUserId)) {
          memSubscribers.set(`${s.botId}:${s.telegramUserId}`, s);
        }
      }
    }
    if (Array.isArray(parsed.liveSessions)) {
      for (const ls of parsed.liveSessions as StoredLiveSession[]) {
        if (ls?.sessionKey) memSessions.set(ls.sessionKey, ls);
      }
    }
    if (Array.isArray(parsed.authSessions)) {
      for (const as of parsed.authSessions as StoredAuthSession[]) {
        if (as?.sid) memAuthSessions.set(as.sid, as);
      }
    }
    if (Array.isArray(parsed.settings)) {
      for (const entry of parsed.settings as [string, unknown][]) {
        if (Array.isArray(entry) && typeof entry[0] === 'string') {
          memSettings.set(entry[0], entry[1]);
        }
      }
    }
    console.log(
      `BotUsta DB: Loaded disk store (${memAppBots.size} bots, ${memCatalogItems.size} items, ${memOrders.size} orders, ${memAuthSessions.size} sessions).`,
    );
  } catch (err) {
    console.warn('BotUsta file store read warning:', scrubDbError(err));
  }
}

function shouldUseSsl(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
    if (parsed.searchParams.get('sslmode') === 'disable') return false;
    return true;
  } catch {
    return !/localhost|127\.0\.0\.1/i.test(connectionString);
  }
}

export function normalizeOrderStatus(raw: unknown): OrderStatus {
  const s = String(raw || '').toLowerCase() as OrderStatus;
  return VALID_ORDER_STATUSES.has(s) ? s : 'new';
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'confirmed':
      return 'Tasdiqlangan';
    case 'shipping':
      return 'Yetkazishda';
    case 'done':
      return 'Yakunlangan';
    case 'cancelled':
      return 'Bekor qilingan';
    default:
      return 'Yangi';
  }
}

export function getOrderStatusEmoji(status: OrderStatus): string {
  switch (status) {
    case 'confirmed':
      return '✅';
    case 'shipping':
      return '🚚';
    case 'done':
      return '🎉';
    case 'cancelled':
      return '❌';
    default:
      return '🆕';
  }
}

function scrubDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'DB xatosi');
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[DATABASE_URL]')
    .replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, '[REDACTED]')
    .slice(0, 180);
}

export async function initDatabase(): Promise<DbHealthInfo> {
  const connectionString = String(process.env.DATABASE_URL || '').trim();
  if (!connectionString) {
    loadDiskSnapshotSync();
    mode = 'file';
    pool = null;
    lastDbMessage = 'DATABASE_URL sozlanmagan — lokal fayl bazasi faol (ma’lumotlar restartdan keyin ham saqlanadi).';
    return getDbHealth();
  }

  const tryConnectPool = async (useSsl: boolean): Promise<Pool> => {
    const config: PoolConfig = {
      connectionString,
      max: 12,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    };
    if (useSsl) {
      config.ssl = { rejectUnauthorized: false };
    }
    const candidate = new Pool(config);
    candidate.on('error', (err) => {
      console.error('BotUsta DB pool error:', scrubDbError(err));
    });
    try {
      await candidate.query('SELECT 1');
      return candidate;
    } catch (err) {
      await candidate.end().catch(() => {});
      throw err;
    }
  };

  try {
    const preferSsl = shouldUseSsl(connectionString);
    let candidate: Pool;
    try {
      candidate = await tryConnectPool(preferSsl);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (/ssl|tls|certificate|encryption/i.test(msg)) {
        candidate = await tryConnectPool(!preferSsl);
      } else {
        throw firstErr;
      }
    }

    // Parameter-free DDL migrations for Render PostgreSQL
    await candidate.query(`
      CREATE TABLE IF NOT EXISTS bots (
        bot_id TEXT PRIMARY KEY,
        owner_session TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL,
        username TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '',
        template_id TEXT NOT NULL DEFAULT '',
        accent_color TEXT NOT NULL DEFAULT '#0284C7',
        currency TEXT NOT NULL DEFAULT 'UZS',
        force_sub_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        force_sub_channels JSONB NOT NULL DEFAULT '[]'::jsonb,
        admin_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS app_bots (
        id TEXT PRIMARY KEY,
        owner_key TEXT NOT NULL,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_app_bots_owner_updated
      ON app_bots (owner_key, updated_at_ms DESC);
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS catalog_items (
        id TEXT PRIMARY KEY,
        bot_id TEXT NOT NULL,
        owner_key TEXT NOT NULL,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_catalog_items_bot
      ON catalog_items (bot_id, updated_at_ms DESC);
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_catalog_items_owner
      ON catalog_items (owner_key, bot_id);
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS bot_broadcasts (
        id TEXT PRIMARY KEY,
        bot_id TEXT NOT NULL,
        owner_key TEXT NOT NULL,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at_ms BIGINT NOT NULL
      );
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_bot_broadcasts_bot
      ON bot_broadcasts (bot_id, created_at_ms DESC);
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS auth_sessions (
        sid TEXT PRIMARY KEY,
        user_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS bot_orders (
        id TEXT PRIMARY KEY,
        order_number TEXT NOT NULL,
        bot_id TEXT NOT NULL,
        bot_name TEXT NOT NULL DEFAULT '',
        owner_session TEXT NOT NULL DEFAULT '',
        customer_name TEXT NOT NULL DEFAULT 'Mijoz',
        customer_username TEXT NOT NULL DEFAULT '',
        customer_phone TEXT NOT NULL DEFAULT '',
        items_summary TEXT NOT NULL DEFAULT '',
        item_count INTEGER NOT NULL DEFAULT 0,
        subtotal NUMERIC(16, 2) NOT NULL DEFAULT 0,
        discount NUMERIC(16, 2) NOT NULL DEFAULT 0,
        delivery_fee NUMERIC(16, 2) NOT NULL DEFAULT 0,
        total NUMERIC(16, 2) NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'UZS',
        promo_code TEXT NOT NULL DEFAULT '',
        payment_method TEXT NOT NULL DEFAULT 'cash',
        status TEXT NOT NULL DEFAULT 'new',
        source TEXT NOT NULL DEFAULT 'telegram',
        created_at_ms BIGINT NOT NULL,
        updated_at_ms BIGINT NOT NULL
      );
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_bot_orders_bot_created
      ON bot_orders (bot_id, created_at_ms DESC);
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_bot_orders_owner_created
      ON bot_orders (owner_session, created_at_ms DESC);
    `);
    await candidate.query(`
      CREATE INDEX IF NOT EXISTS idx_bot_orders_number
      ON bot_orders (order_number);
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS bot_subscribers (
        bot_id TEXT NOT NULL,
        telegram_user_id BIGINT NOT NULL,
        first_name TEXT NOT NULL DEFAULT '',
        username TEXT NOT NULL DEFAULT '',
        last_seen_at_ms BIGINT NOT NULL,
        message_count INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (bot_id, telegram_user_id)
      );
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS live_sessions (
        session_key TEXT PRIMARY KEY,
        owner_session TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT 'bot_meta',
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);

    await candidate.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at_ms BIGINT NOT NULL
      );
    `);

    pool = candidate;
    mode = 'postgres';
    lastDbMessage = 'Render PostgreSQL muvaffaqiyatli ulandi.';
    console.log('BotUsta DB: Render PostgreSQL connected and all tables ready.');
  } catch (err) {
    loadDiskSnapshotSync();
    mode = 'file';
    pool = null;
    lastDbMessage = `PostgreSQL ulanmadi (${scrubDbError(err)}). Lokal fayl bazasi faol.`;
    console.warn('BotUsta DB warning:', lastDbMessage);
  }

  return getDbHealth();
}

export async function getDbHealth(): Promise<DbHealthInfo> {
  const configured = Boolean(String(process.env.DATABASE_URL || '').trim());
  const tables = [
    'bots',
    'app_bots',
    'catalog_items',
    'bot_broadcasts',
    'bot_orders',
    'bot_subscribers',
    'live_sessions',
    'auth_sessions',
    'app_settings',
  ];
  if (mode === 'postgres' && pool) {
    try {
      const [b, ab, ci, o, s, au] = await Promise.all([
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM bots'),
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM app_bots'),
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM catalog_items'),
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM bot_orders'),
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM bot_subscribers'),
        pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM auth_sessions'),
      ]);
      return {
        ok: true,
        mode: 'postgres',
        configured,
        message: lastDbMessage,
        tables,
        counts: {
          bots: Number(b.rows[0]?.cnt || 0),
          appBots: Number(ab.rows[0]?.cnt || 0),
          items: Number(ci.rows[0]?.cnt || 0),
          orders: Number(o.rows[0]?.cnt || 0),
          subscribers: Number(s.rows[0]?.cnt || 0),
          sessions: Number(au.rows[0]?.cnt || 0),
        },
      };
    } catch (err) {
      return {
        ok: false,
        mode: 'postgres',
        configured,
        message: scrubDbError(err),
        tables,
        counts: {
          bots: memBots.size,
          appBots: memAppBots.size,
          items: memCatalogItems.size,
          orders: memOrders.size,
          subscribers: memSubscribers.size,
          sessions: memAuthSessions.size,
        },
      };
    }
  }
  return {
    ok: true,
    mode,
    configured,
    message: lastDbMessage,
    tables,
    counts: {
      bots: memBots.size,
      appBots: memAppBots.size,
      items: memCatalogItems.size,
      orders: memOrders.size,
      subscribers: memSubscribers.size,
      sessions: memAuthSessions.size,
    },
  };
}

function mapBotRow(row: Record<string, unknown>): StoredBotRecord {
  const channels = Array.isArray(row.force_sub_channels)
    ? row.force_sub_channels.map((c) => String(c))
    : [];
  const adminIds = Array.isArray(row.admin_ids)
    ? row.admin_ids.map((n) => Number(n)).filter((n) => Number.isFinite(n))
    : [];
  return {
    botId: String(row.bot_id || ''),
    ownerSession: String(row.owner_session || ''),
    name: String(row.name || ''),
    username: String(row.username || ''),
    category: String(row.category || ''),
    templateId: String(row.template_id || ''),
    accentColor: String(row.accent_color || '#0284C7'),
    currency: String(row.currency || 'UZS'),
    forceSubEnabled: Boolean(row.force_sub_enabled),
    forceSubChannels: channels,
    adminIds,
    updatedAtMs: Number(row.updated_at_ms || 0),
  };
}

function mapOrderRow(row: Record<string, unknown>): StoredOrderRecord {
  const src = String(row.source || 'telegram');
  return {
    id: String(row.id || ''),
    orderNumber: String(row.order_number || ''),
    botId: String(row.bot_id || ''),
    botName: String(row.bot_name || ''),
    ownerSession: String(row.owner_session || ''),
    customerName: String(row.customer_name || 'Mijoz'),
    customerUsername: String(row.customer_username || ''),
    customerPhone: String(row.customer_phone || ''),
    itemsSummary: String(row.items_summary || ''),
    itemCount: Number(row.item_count || 0),
    subtotal: Number(row.subtotal || 0),
    discount: Number(row.discount || 0),
    deliveryFee: Number(row.delivery_fee || 0),
    total: Number(row.total || 0),
    currency: String(row.currency || 'UZS'),
    promoCode: String(row.promo_code || ''),
    paymentMethod: String(row.payment_method || 'cash'),
    status: normalizeOrderStatus(row.status),
    source: src === 'miniapp' || src === 'api' ? src : 'telegram',
    createdAtMs: Number(row.created_at_ms || 0),
    updatedAtMs: Number(row.updated_at_ms || 0),
  };
}

// ---------------------------------------------------------------------------
// Full App Bot Records (`app_bots`)
// ---------------------------------------------------------------------------
export async function upsertFullBot(record: StoredAppBot): Promise<StoredAppBot> {
  const clean: StoredAppBot = {
    id: String(record.id).slice(0, 64),
    ownerKey: String(record.ownerKey || '').slice(0, 128),
    data: record.data && typeof record.data === 'object' ? record.data : {},
    updatedAtMs: record.updatedAtMs || Date.now(),
  };
  memAppBots.set(clean.id, clean);
  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO app_bots (id, owner_key, data, updated_at_ms)
       VALUES ($1, $2, $3::jsonb, $4)
       ON CONFLICT (id) DO UPDATE SET
         owner_key = EXCLUDED.owner_key,
         data = EXCLUDED.data,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [clean.id, clean.ownerKey, JSON.stringify(clean.data), clean.updatedAtMs],
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}

export async function getFullBot(id: string): Promise<StoredAppBot | null> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT id, owner_key, data, updated_at_ms FROM app_bots WHERE id = $1 LIMIT 1',
      [cleanId],
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0] as Record<string, unknown>;
    return {
      id: String(r.id || ''),
      ownerKey: String(r.owner_key || ''),
      data: (r.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>,
      updatedAtMs: Number(r.updated_at_ms || 0),
    };
  }
  return memAppBots.get(cleanId) || null;
}

export async function listFullBotsByOwner(ownerKey: string, limit = 100): Promise<StoredAppBot[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT id, owner_key, data, updated_at_ms FROM app_bots WHERE owner_key = $1 ORDER BY updated_at_ms DESC LIMIT $2',
      [ownerKey, safeLimit],
    );
    return res.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id || ''),
        ownerKey: String(r.owner_key || ''),
        data: (r.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>,
        updatedAtMs: Number(r.updated_at_ms || 0),
      };
    });
  }
  return Array.from(memAppBots.values())
    .filter((b) => b.ownerKey === ownerKey)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, safeLimit);
}

export async function deleteFullBotCascade(id: string, ownerKey: string): Promise<boolean> {
  const existing = await getFullBot(id);
  if (!existing || existing.ownerKey !== ownerKey) return false;

  memAppBots.delete(id);
  memBots.delete(id);
  for (const [k, item] of memCatalogItems.entries()) {
    if (item.botId === id && item.ownerKey === ownerKey) memCatalogItems.delete(k);
  }
  for (const [k, bc] of memBroadcasts.entries()) {
    if (bc.botId === id && bc.ownerKey === ownerKey) memBroadcasts.delete(k);
  }
  for (const [k, ord] of memOrders.entries()) {
    if (ord.botId === id && ord.ownerSession === ownerKey) memOrders.delete(k);
  }

  if (mode === 'postgres' && pool) {
    await pool.query('DELETE FROM catalog_items WHERE bot_id = $1 AND owner_key = $2', [id, ownerKey]);
    await pool.query('DELETE FROM bot_broadcasts WHERE bot_id = $1 AND owner_key = $2', [id, ownerKey]);
    await pool.query('DELETE FROM bot_orders WHERE bot_id = $1 AND owner_session = $2', [id, ownerKey]);
    await pool.query('DELETE FROM bots WHERE bot_id = $1', [id]);
    await pool.query('DELETE FROM app_bots WHERE id = $1 AND owner_key = $2', [id, ownerKey]);
  } else {
    scheduleDiskFlush();
  }
  return true;
}

// ---------------------------------------------------------------------------
// Catalog Items & Movies (`catalog_items`)
// ---------------------------------------------------------------------------
export async function upsertCatalogItemRecord(item: StoredCatalogItem): Promise<StoredCatalogItem> {
  const clean: StoredCatalogItem = {
    id: String(item.id).slice(0, 80),
    botId: String(item.botId).slice(0, 64),
    ownerKey: String(item.ownerKey).slice(0, 128),
    data: item.data && typeof item.data === 'object' ? item.data : {},
    updatedAtMs: item.updatedAtMs || Date.now(),
  };
  memCatalogItems.set(clean.id, clean);
  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO catalog_items (id, bot_id, owner_key, data, updated_at_ms)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (id) DO UPDATE SET
         data = EXCLUDED.data,
         updated_at_ms = EXCLUDED.updated_at_ms
       WHERE catalog_items.owner_key = EXCLUDED.owner_key`,
      [clean.id, clean.botId, clean.ownerKey, JSON.stringify(clean.data), clean.updatedAtMs],
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}

export async function listCatalogItemsByBot(
  botId: string,
  ownerKey?: string,
  limit = 200,
): Promise<StoredCatalogItem[]> {
  const safeLimit = Math.min(500, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = ownerKey
      ? await pool.query(
          'SELECT id, bot_id, owner_key, data, updated_at_ms FROM catalog_items WHERE bot_id = $1 AND owner_key = $2 ORDER BY updated_at_ms DESC LIMIT $3',
          [botId, ownerKey, safeLimit],
        )
      : await pool.query(
          'SELECT id, bot_id, owner_key, data, updated_at_ms FROM catalog_items WHERE bot_id = $1 ORDER BY updated_at_ms DESC LIMIT $2',
          [botId, safeLimit],
        );
    return res.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id || ''),
        botId: String(r.bot_id || ''),
        ownerKey: String(r.owner_key || ''),
        data: (r.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>,
        updatedAtMs: Number(r.updated_at_ms || 0),
      };
    });
  }
  return Array.from(memCatalogItems.values())
    .filter((i) => i.botId === botId && (!ownerKey || i.ownerKey === ownerKey))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, safeLimit);
}

export async function deleteCatalogItemRecord(
  itemId: string,
  botId: string,
  ownerKey: string,
): Promise<boolean> {
  const existing = memCatalogItems.get(itemId);
  if (mode !== 'postgres') {
    if (!existing || existing.botId !== botId || existing.ownerKey !== ownerKey) return false;
    memCatalogItems.delete(itemId);
    scheduleDiskFlush();
    return true;
  }
  if (pool) {
    const res = await pool.query(
      'DELETE FROM catalog_items WHERE id = $1 AND bot_id = $2 AND owner_key = $3',
      [itemId, botId, ownerKey],
    );
    memCatalogItems.delete(itemId);
    return (res.rowCount || 0) > 0;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Broadcasts (`bot_broadcasts`)
// ---------------------------------------------------------------------------
export async function upsertBroadcastRecord(record: StoredBroadcast): Promise<StoredBroadcast> {
  const clean: StoredBroadcast = {
    id: String(record.id).slice(0, 80),
    botId: String(record.botId).slice(0, 64),
    ownerKey: String(record.ownerKey).slice(0, 128),
    data: record.data && typeof record.data === 'object' ? record.data : {},
    createdAtMs: record.createdAtMs || Date.now(),
  };
  memBroadcasts.set(clean.id, clean);
  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO bot_broadcasts (id, bot_id, owner_key, data, created_at_ms)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [clean.id, clean.botId, clean.ownerKey, JSON.stringify(clean.data), clean.createdAtMs],
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}

export async function listBroadcastsByBot(
  botId: string,
  ownerKey: string,
  limit = 100,
): Promise<StoredBroadcast[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT id, bot_id, owner_key, data, created_at_ms FROM bot_broadcasts WHERE bot_id = $1 AND owner_key = $2 ORDER BY created_at_ms DESC LIMIT $3',
      [botId, ownerKey, safeLimit],
    );
    return res.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id || ''),
        botId: String(r.bot_id || ''),
        ownerKey: String(r.owner_key || ''),
        data: (r.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>,
        createdAtMs: Number(r.created_at_ms || 0),
      };
    });
  }
  return Array.from(memBroadcasts.values())
    .filter((b) => b.botId === botId && b.ownerKey === ownerKey)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, safeLimit);
}

// ---------------------------------------------------------------------------
// Persistent Telegram Auth Sessions (`auth_sessions`)
// ---------------------------------------------------------------------------
export async function saveAuthSession(sid: string, userJson: Record<string, unknown>): Promise<void> {
  const cleanSid = String(sid || '').slice(0, 128);
  if (!cleanSid) return;
  const entry: StoredAuthSession = { sid: cleanSid, userJson, updatedAtMs: Date.now() };
  memAuthSessions.set(cleanSid, entry);
  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO auth_sessions (sid, user_json, updated_at_ms)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (sid) DO UPDATE SET
         user_json = EXCLUDED.user_json,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [entry.sid, JSON.stringify(entry.userJson), entry.updatedAtMs],
    );
  } else {
    scheduleDiskFlush();
  }
}

export async function loadAuthSession(sid: string): Promise<StoredAuthSession | null> {
  const cleanSid = String(sid || '').slice(0, 128);
  if (!cleanSid) return null;
  if (memAuthSessions.has(cleanSid)) {
    return memAuthSessions.get(cleanSid) || null;
  }
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT sid, user_json, updated_at_ms FROM auth_sessions WHERE sid = $1 LIMIT 1',
      [cleanSid],
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0] as Record<string, unknown>;
    const entry: StoredAuthSession = {
      sid: String(r.sid || ''),
      userJson: (r.user_json && typeof r.user_json === 'object' ? r.user_json : {}) as Record<string, unknown>,
      updatedAtMs: Number(r.updated_at_ms || 0),
    };
    memAuthSessions.set(cleanSid, entry);
    return entry;
  }
  return null;
}

export async function deleteAuthSession(sid: string): Promise<void> {
  const cleanSid = String(sid || '').slice(0, 128);
  if (!cleanSid) return;
  memAuthSessions.delete(cleanSid);
  if (mode === 'postgres' && pool) {
    await pool.query('DELETE FROM auth_sessions WHERE sid = $1', [cleanSid]);
  } else {
    scheduleDiskFlush();
  }
}

// ---------------------------------------------------------------------------
// Legacy / Summary Bots (`bots`)
// ---------------------------------------------------------------------------
export async function upsertBotRecord(record: StoredBotRecord): Promise<StoredBotRecord> {
  const clean: StoredBotRecord = {
    botId: String(record.botId).slice(0, 64),
    ownerSession: String(record.ownerSession || '').slice(0, 128),
    name: String(record.name || 'Bot').slice(0, 100),
    username: String(record.username || '').slice(0, 64),
    category: String(record.category || '').slice(0, 60),
    templateId: String(record.templateId || '').slice(0, 64),
    accentColor: /^#[0-9a-fA-F]{6}$/.test(record.accentColor) ? record.accentColor : '#0284C7',
    currency: record.currency === 'USD' ? 'USD' : 'UZS',
    forceSubEnabled: Boolean(record.forceSubEnabled),
    forceSubChannels: Array.isArray(record.forceSubChannels)
      ? record.forceSubChannels.map((c) => String(c).trim().slice(0, 80)).filter(Boolean).slice(0, 10)
      : [],
    adminIds: Array.isArray(record.adminIds)
      ? record.adminIds.filter((n) => Number.isFinite(n)).slice(0, 10)
      : [],
    updatedAtMs: record.updatedAtMs || Date.now(),
  };

  memBots.set(clean.botId, clean);

  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO bots (
        bot_id, owner_session, name, username, category, template_id,
        accent_color, currency, force_sub_enabled, force_sub_channels, admin_ids, updated_at_ms
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12)
      ON CONFLICT (bot_id) DO UPDATE SET
        owner_session = EXCLUDED.owner_session,
        name = EXCLUDED.name,
        username = EXCLUDED.username,
        category = EXCLUDED.category,
        template_id = EXCLUDED.template_id,
        accent_color = EXCLUDED.accent_color,
        currency = EXCLUDED.currency,
        force_sub_enabled = EXCLUDED.force_sub_enabled,
        force_sub_channels = EXCLUDED.force_sub_channels,
        admin_ids = EXCLUDED.admin_ids,
        updated_at_ms = EXCLUDED.updated_at_ms`,
      [
        clean.botId,
        clean.ownerSession,
        clean.name,
        clean.username,
        clean.category,
        clean.templateId,
        clean.accentColor,
        clean.currency,
        clean.forceSubEnabled,
        JSON.stringify(clean.forceSubChannels),
        JSON.stringify(clean.adminIds),
        clean.updatedAtMs,
      ],
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}

export async function listStoredBots(ownerSession?: string, limit = 50): Promise<StoredBotRecord[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = ownerSession
      ? await pool.query(
          'SELECT * FROM bots WHERE owner_session = $1 ORDER BY updated_at_ms DESC LIMIT $2',
          [ownerSession, safeLimit],
        )
      : await pool.query('SELECT * FROM bots ORDER BY updated_at_ms DESC LIMIT $1', [safeLimit]);
    return res.rows.map((r) => mapBotRow(r as Record<string, unknown>));
  }
  return Array.from(memBots.values())
    .filter((b) => (!ownerSession ? true : b.ownerSession === ownerSession))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, safeLimit);
}

export async function getStoredBot(botId: string): Promise<StoredBotRecord | null> {
  if (mode === 'postgres' && pool) {
    const res = await pool.query('SELECT * FROM bots WHERE bot_id = $1 LIMIT 1', [botId]);
    if (res.rows.length === 0) return null;
    return mapBotRow(res.rows[0] as Record<string, unknown>);
  }
  return memBots.get(botId) || null;
}

// ---------------------------------------------------------------------------
// Orders (`bot_orders`)
// ---------------------------------------------------------------------------
export async function saveOrderRecord(order: StoredOrderRecord): Promise<StoredOrderRecord> {
  const now = Date.now();
  const clean: StoredOrderRecord = {
    id: String(order.id).slice(0, 80),
    orderNumber: String(order.orderNumber).slice(0, 32),
    botId: String(order.botId).slice(0, 64),
    botName: String(order.botName || 'Bot').slice(0, 100),
    ownerSession: String(order.ownerSession || '').slice(0, 128),
    customerName: String(order.customerName || 'Mijoz').slice(0, 100),
    customerUsername: String(order.customerUsername || '').slice(0, 64),
    customerPhone: String(order.customerPhone || '').slice(0, 32),
    itemsSummary: String(order.itemsSummary || '').slice(0, 600),
    itemCount: Math.max(0, Math.round(Number(order.itemCount) || 0)),
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    discount: Math.max(0, Number(order.discount) || 0),
    deliveryFee: Math.max(0, Number(order.deliveryFee) || 0),
    total: Math.max(0, Number(order.total) || 0),
    currency: order.currency === 'USD' ? 'USD' : 'UZS',
    promoCode: String(order.promoCode || '').slice(0, 32),
    paymentMethod: String(order.paymentMethod || 'cash').slice(0, 32),
    status: normalizeOrderStatus(order.status),
    source: order.source === 'miniapp' || order.source === 'api' ? order.source : 'telegram',
    createdAtMs: order.createdAtMs || now,
    updatedAtMs: order.updatedAtMs || now,
  };

  memOrders.set(clean.id, clean);
  if (memOrders.size > 1000) {
    const oldestKey = Array.from(memOrders.values())
      .sort((a, b) => a.createdAtMs - b.createdAtMs)[0]?.id;
    if (oldestKey) memOrders.delete(oldestKey);
  }

  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO bot_orders (
        id, order_number, bot_id, bot_name, owner_session,
        customer_name, customer_username, customer_phone,
        items_summary, item_count, subtotal, discount, delivery_fee, total,
        currency, promo_code, payment_method, status, source, created_at_ms, updated_at_ms
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        updated_at_ms = EXCLUDED.updated_at_ms`,
      [
        clean.id,
        clean.orderNumber,
        clean.botId,
        clean.botName,
        clean.ownerSession,
        clean.customerName,
        clean.customerUsername,
        clean.customerPhone,
        clean.itemsSummary,
        clean.itemCount,
        clean.subtotal,
        clean.discount,
        clean.deliveryFee,
        clean.total,
        clean.currency,
        clean.promoCode,
        clean.paymentMethod,
        clean.status,
        clean.source,
        clean.createdAtMs,
        clean.updatedAtMs,
      ],
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}

export async function listStoredOrders(filter?: {
  botId?: string;
  ownerSession?: string;
  limit?: number;
}): Promise<StoredOrderRecord[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.round(filter?.limit || 50)));
  if (mode === 'postgres' && pool) {
    if (filter?.botId && filter?.ownerSession) {
      const res = await pool.query(
        'SELECT * FROM bot_orders WHERE bot_id = $1 AND owner_session = $2 ORDER BY created_at_ms DESC LIMIT $3',
        [filter.botId, filter.ownerSession, safeLimit],
      );
      return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
    }
    if (filter?.botId) {
      const res = await pool.query(
        'SELECT * FROM bot_orders WHERE bot_id = $1 ORDER BY created_at_ms DESC LIMIT $2',
        [filter.botId, safeLimit],
      );
      return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
    }
    if (filter?.ownerSession) {
      const res = await pool.query(
        'SELECT * FROM bot_orders WHERE owner_session = $1 ORDER BY created_at_ms DESC LIMIT $2',
        [filter.ownerSession, safeLimit],
      );
      return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
    }
    const res = await pool.query(
      'SELECT * FROM bot_orders ORDER BY created_at_ms DESC LIMIT $1',
      [safeLimit],
    );
    return res.rows.map((r) => mapOrderRow(r as Record<string, unknown>));
  }

  return Array.from(memOrders.values())
    .filter((o) => {
      if (filter?.botId && o.botId !== filter.botId) return false;
      if (filter?.ownerSession && o.ownerSession !== filter.ownerSession) return false;
      return true;
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, safeLimit);
}

export async function updateOrderStatus(
  idOrNumber: string,
  status: OrderStatus,
  scope?: { botId?: string; ownerSession?: string },
): Promise<StoredOrderRecord | null> {
  const cleanStatus = normalizeOrderStatus(status);
  const now = Date.now();

  if (mode === 'postgres' && pool) {
    const where: string[] = ['(id = $1 OR order_number = $1)'];
    const params: unknown[] = [idOrNumber, cleanStatus, now];
    if (scope?.botId) {
      params.push(scope.botId);
      where.push(`bot_id = $${params.length}`);
    }
    if (scope?.ownerSession) {
      params.push(scope.ownerSession);
      where.push(`owner_session = $${params.length}`);
    }
    const res = await pool.query(
      `UPDATE bot_orders SET status = $2, updated_at_ms = $3 WHERE ${where.join(' AND ')} RETURNING *`,
      params,
    );
    if (res.rows.length > 0) {
      const updated = mapOrderRow(res.rows[0] as Record<string, unknown>);
      memOrders.set(updated.id, updated);
      return updated;
    }
    return null;
  }

  for (const order of memOrders.values()) {
    if (order.id !== idOrNumber && order.orderNumber !== idOrNumber) continue;
    if (scope?.botId && order.botId !== scope.botId) continue;
    if (scope?.ownerSession && order.ownerSession !== scope.ownerSession) continue;
    const next: StoredOrderRecord = { ...order, status: cleanStatus, updatedAtMs: now };
    memOrders.set(next.id, next);
    scheduleDiskFlush();
    return next;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Subscribers (`bot_subscribers`)
// ---------------------------------------------------------------------------
export async function upsertSubscriber(sub: StoredSubscriberRecord): Promise<void> {
  const key = `${sub.botId}:${sub.telegramUserId}`;
  const clean: StoredSubscriberRecord = {
    botId: String(sub.botId).slice(0, 64),
    telegramUserId: Number(sub.telegramUserId),
    firstName: String(sub.firstName || '').slice(0, 80),
    username: String(sub.username || '').slice(0, 64),
    lastSeenAtMs: sub.lastSeenAtMs || Date.now(),
    messageCount: Math.max(1, Math.round(Number(sub.messageCount) || 1)),
  };
  if (!Number.isFinite(clean.telegramUserId)) return;
  memSubscribers.set(key, clean);

  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO bot_subscribers (
        bot_id, telegram_user_id, first_name, username, last_seen_at_ms, message_count
      ) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (bot_id, telegram_user_id) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        username = CASE WHEN EXCLUDED.username <> '' THEN EXCLUDED.username ELSE bot_subscribers.username END,
        last_seen_at_ms = EXCLUDED.last_seen_at_ms,
        message_count = bot_subscribers.message_count + 1`,
      [
        clean.botId,
        clean.telegramUserId,
        clean.firstName,
        clean.username,
        clean.lastSeenAtMs,
        clean.messageCount,
      ],
    );
  } else {
    scheduleDiskFlush();
  }
}

export async function listSubscribers(
  botId?: string,
  limit = 100,
): Promise<StoredSubscriberRecord[]> {
  const safeLimit = Math.min(500, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = botId
      ? await pool.query(
          'SELECT bot_id, telegram_user_id, first_name, username, last_seen_at_ms, message_count FROM bot_subscribers WHERE bot_id = $1 ORDER BY last_seen_at_ms DESC LIMIT $2',
          [botId, safeLimit],
        )
      : await pool.query(
          'SELECT bot_id, telegram_user_id, first_name, username, last_seen_at_ms, message_count FROM bot_subscribers ORDER BY last_seen_at_ms DESC LIMIT $1',
          [safeLimit],
        );
    return res.rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        botId: String(row.bot_id || ''),
        telegramUserId: Number(row.telegram_user_id || 0),
        firstName: String(row.first_name || ''),
        username: String(row.username || ''),
        lastSeenAtMs: Number(row.last_seen_at_ms || 0),
        messageCount: Number(row.message_count || 1),
      };
    });
  }
  return Array.from(memSubscribers.values())
    .filter((s) => (!botId ? true : s.botId === botId))
    .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs)
    .slice(0, safeLimit);
}

// ---------------------------------------------------------------------------
// Encrypted Live Sessions (`live_sessions`) for auto-restoring bots & userbots
// ---------------------------------------------------------------------------
export async function saveLiveSession(session: StoredLiveSession): Promise<void> {
  const clean: StoredLiveSession = {
    sessionKey: String(session.sessionKey).slice(0, 128),
    ownerSession: String(session.ownerSession || '').slice(0, 128),
    kind: session.kind === 'userbot' ? 'userbot' : 'bot_meta',
    payload: session.payload && typeof session.payload === 'object' ? session.payload : {},
    updatedAtMs: session.updatedAtMs || Date.now(),
  };
  memSessions.set(clean.sessionKey, clean);

  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO live_sessions (session_key, owner_session, kind, payload, updated_at_ms)
       VALUES ($1,$2,$3,$4::jsonb,$5)
       ON CONFLICT (session_key) DO UPDATE SET
         owner_session = EXCLUDED.owner_session,
         kind = EXCLUDED.kind,
         payload = EXCLUDED.payload,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [
        clean.sessionKey,
        clean.ownerSession,
        clean.kind,
        JSON.stringify(clean.payload),
        clean.updatedAtMs,
      ],
    );
  } else {
    scheduleDiskFlush();
  }
}

export async function getLiveSession(sessionKey: string): Promise<StoredLiveSession | null> {
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT session_key, owner_session, kind, payload, updated_at_ms FROM live_sessions WHERE session_key = $1 LIMIT 1',
      [sessionKey],
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0] as Record<string, unknown>;
    return {
      sessionKey: String(r.session_key || ''),
      ownerSession: String(r.owner_session || ''),
      kind: r.kind === 'userbot' ? 'userbot' : 'bot_meta',
      payload: (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>,
      updatedAtMs: Number(r.updated_at_ms || 0),
    };
  }
  return memSessions.get(sessionKey) || null;
}

export async function listLiveSessionsByKind(
  kind: 'userbot' | 'bot_meta',
  limit = 100,
): Promise<StoredLiveSession[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === 'postgres' && pool) {
    const res = await pool.query(
      'SELECT session_key, owner_session, kind, payload, updated_at_ms FROM live_sessions WHERE kind = $1 ORDER BY updated_at_ms DESC LIMIT $2',
      [kind, safeLimit],
    );
    return res.rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        sessionKey: String(r.session_key || ''),
        ownerSession: String(r.owner_session || ''),
        kind: r.kind === 'userbot' ? 'userbot' : 'bot_meta',
        payload: (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>,
        updatedAtMs: Number(r.updated_at_ms || 0),
      };
    });
  }
  return Array.from(memSessions.values())
    .filter((s) => s.kind === kind)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, safeLimit);
}

export async function deleteLiveSession(sessionKey: string): Promise<void> {
  memSessions.delete(sessionKey);
  if (mode === 'postgres' && pool) {
    await pool.query('DELETE FROM live_sessions WHERE session_key = $1', [sessionKey]);
  } else {
    scheduleDiskFlush();
  }
}

// ---------------------------------------------------------------------------
// App Settings (`app_settings`)
// ---------------------------------------------------------------------------
export async function getAppSetting<T>(key: string, fallback: T): Promise<T> {
  const cleanKey = String(key || '').trim().slice(0, 64);
  if (!cleanKey) return fallback;
  if (mode === 'postgres' && pool) {
    try {
      const res = await pool.query('SELECT value FROM app_settings WHERE key = $1 LIMIT 1', [cleanKey]);
      if (res.rows.length > 0) {
        const val = (res.rows[0] as { value?: unknown }).value;
        if (val !== undefined && val !== null) {
          memSettings.set(cleanKey, val);
          return val as T;
        }
      }
      return fallback;
    } catch {
      // Fallback to local copy
    }
  }
  return memSettings.has(cleanKey) ? (memSettings.get(cleanKey) as T) : fallback;
}

export async function setAppSetting<T>(key: string, value: T): Promise<T> {
  const cleanKey = String(key || '').trim().slice(0, 64);
  if (!cleanKey) return value;
  memSettings.set(cleanKey, value);
  if (mode === 'postgres' && pool) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at_ms)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [cleanKey, JSON.stringify(value), Date.now()],
    );
  } else {
    scheduleDiskFlush();
  }
  return value;
}
