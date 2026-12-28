import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  deleteCatalogItemRecord,
  deleteFullBotCascade,
  getFullBot,
  listBroadcastsByBot,
  listCatalogItemsByBot,
  listFullBotsByOwner,
  listStoredOrders,
  normalizeOrderStatus,
  saveOrderRecord,
  updateOrderStatus,
  upsertBotRecord,
  upsertBroadcastRecord,
  upsertCatalogItemRecord,
  upsertFullBot,
  type StoredOrderRecord,
} from './db';
import { isAdminTelegramId, getUserEntitlements } from './admin';
import { getAuthenticatedTelegramUser } from './telegramAuth';

const ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

function mapDbStatusToUiStatus(status: string): 'new' | 'confirmed' | 'delivering' | 'completed' | 'cancelled' {
  switch (status) {
    case 'confirmed':
      return 'confirmed';
    case 'shipping':
    case 'delivering':
      return 'delivering';
    case 'done':
    case 'completed':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'new';
  }
}

function mapUiStatusToDbStatus(status: string): 'new' | 'confirmed' | 'shipping' | 'done' | 'cancelled' {
  switch (status) {
    case 'confirmed':
      return 'confirmed';
    case 'delivering':
    case 'shipping':
      return 'shipping';
    case 'completed':
    case 'done':
      return 'done';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'new';
  }
}

function sanitizeUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  if (s.startsWith('/api/uploads/')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

function sanitizeCatalogItemPayload(botId: string, ownerKey: string, input: Record<string, unknown>, existingId?: string) {
  const now = Date.now();
  const id = existingId && ID_RE.test(existingId) ? existingId : `item_${crypto.randomBytes(6).toString('hex')}`;
  const mediaType = input.mediaType === 'movie' ? 'movie' : 'product';
  return {
    id,
    botId,
    ownerId: ownerKey,
    name: String(input.name || 'Element').trim().slice(0, 120) || 'Element',
    description: String(input.description || '').trim().slice(0, 400),
    category: String(input.category || (mediaType === 'movie' ? 'Kino' : 'Asosiy')).trim().slice(0, 60),
    emoji: String(input.emoji || (mediaType === 'movie' ? '🎬' : '📦')).trim().slice(0, 12),
    imageUrl: sanitizeUrl(input.imageUrl),
    mediaType,
    movieCode: String(input.movieCode || '').trim().slice(0, 32),
    videoUrl: sanitizeUrl(input.videoUrl),
    year: Number.isFinite(Number(input.year)) && Number(input.year) > 1900 ? Math.round(Number(input.year)) : undefined,
    duration: String(input.duration || '').trim().slice(0, 32) || undefined,
    quality: String(input.quality || '').trim().slice(0, 24) || undefined,
    rating: Number.isFinite(Number(input.rating)) ? Math.min(10, Math.max(0, Number(input.rating))) : undefined,
    isVip: Boolean(input.isVip),
    price: Math.max(0, Math.min(1_000_000_000, Math.round(Number(input.price) || 0))),
    oldPrice: Math.max(0, Math.min(1_000_000_000, Math.round(Number(input.oldPrice) || 0))),
    inStock: input.inStock === undefined ? true : Boolean(input.inStock),
    salesCount: Math.max(0, Math.round(Number(input.salesCount) || 0)),
    createdAtMs: Number(input.createdAtMs) || now,
    updatedAtMs: now,
  };
}

function dbOrderToUiOrder(o: StoredOrderRecord, ownerKey: string) {
  const uiStatus = mapDbStatusToUiStatus(o.status);
  const daysAgo = Math.max(0, Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 86_400_000));
  return {
    id: o.id,
    botId: o.botId,
    ownerId: ownerKey,
    orderNumber: o.orderNumber,
    customerName: o.customerName,
    customerUsername: o.customerUsername,
    customerPhone: o.customerPhone,
    itemsSummary: o.itemsSummary,
    itemCount: o.itemCount,
    subtotal: o.subtotal,
    discount: o.discount,
    deliveryFee: o.deliveryFee,
    total: o.total,
    promoCode: o.promoCode,
    paymentMethod: o.paymentMethod,
    paymentStatus: uiStatus === 'completed' ? 'paid' : uiStatus === 'cancelled' ? 'refunded' : 'pending',
    status: uiStatus,
    source: o.source === 'miniapp' ? 'simulator' : 'manual',
    note: '',
    dayOffset: Math.min(6, daysAgo),
    createdAtMs: o.createdAtMs,
    updatedAtMs: o.updatedAtMs,
  };
}

export function registerStateRoutes(
  app: Express,
  helpers: {
    getOrCreateSession: (req: Request, res: Response) => string;
    getSessionFromReq: (req: Request) => string | null;
    verifySameOrigin: (req: Request) => boolean;
    onBotOrCatalogChanged?: (botId: string, ownerKey: string) => Promise<void> | void;
    onOrderCreated?: (order: StoredOrderRecord, botId: string) => Promise<void> | void;
    onBotDeleted?: (botId: string) => Promise<void> | void;
  },
) {
  /**
   * Resolves strict per-user isolation key.
   * Authenticated Telegram users get `tg_<id>` (persistent across devices & sessions).
   * Unauthenticated preview users get `sid_<cookie_session>` (isolated to their browser).
   */
  const resolveOwnerKey = (req: Request, res?: Response): string => {
    const sid = res ? helpers.getOrCreateSession(req, res) : helpers.getSessionFromReq(req);
    const tgUser = getAuthenticatedTelegramUser(sid);
    if (tgUser && tgUser.id) {
      return `tg_${tgUser.id}`;
    }
    return sid ? `sid_${sid}` : '';
  };

  // List all bots belonging strictly to the caller
  app.get('/api/state/bots', async (req: Request, res: Response) => {
    const ownerKey = resolveOwnerKey(req, res);
    if (!ownerKey) {
      res.json({ ok: true, ownerKey: '', bots: [] });
      return;
    }
    try {
      const records = await listFullBotsByOwner(ownerKey, 100);
      const bots = records.map((r) => ({ ...r.data, id: r.id, ownerId: r.ownerKey, updatedAtMs: r.updatedAtMs }));
      res.json({ ok: true, ownerKey, bots });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Server xatosi' });
    }
  });

  // Create a new bot (plus optional initial catalog/movie items)
  app.post('/api/state/bots', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: 'Sessiya topilmadi.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawBot = (body.bot && typeof body.bot === 'object' ? body.bot : body) as Record<string, unknown>;
    const requestedId = String(rawBot.id || '').trim();
    const botId = requestedId && ID_RE.test(requestedId) ? requestedId : `bot_${crypto.randomBytes(6).toString('hex')}`;

    // Never allow overwriting another user's bot
    const existing = await getFullBot(botId);
    if (existing && existing.ownerKey !== ownerKey) {
      res.status(403).json({ ok: false, error: 'Bu bot boshqa foydalanuvchiga tegishli.' });
      return;
    }

    // Enforce maxBots limit when creating a new bot
    if (!existing && !isAdminTelegramId(ownerKey.replace(/^tg_/, ''))) {
      const [ent, ownedBots] = await Promise.all([
        getUserEntitlements(ownerKey),
        listFullBotsByOwner(ownerKey),
      ]);
      if (ownedBots.length >= ent.maxBots) {
        res.status(403).json({
          ok: false,
          errorCode: 'plan_limit_bots',
          error: `Sizning «${ent.planName}» tarifingizda maksimal ${ent.maxBots} ta bot yaratish mumkin. Ko‘proq bot uchun tarifni oshiring.`,
        });
        return;
      }
    }

    const now = Date.now();
    const fullBotData: Record<string, unknown> = {
      ...rawBot,
      id: botId,
      ownerId: ownerKey,
      name: String(rawBot.name || 'Yangi bot').trim().slice(0, 80),
      username: String(rawBot.username || 'yangi_bot').trim().replace(/^@/, '').slice(0, 64),
      createdAtMs: Number(rawBot.createdAtMs) || now,
      updatedAtMs: now,
    };

    try {
      await upsertFullBot({ id: botId, ownerKey, data: fullBotData, updatedAtMs: now });

      const marketing = (fullBotData.marketing && typeof fullBotData.marketing === 'object'
        ? fullBotData.marketing
        : {}) as Record<string, unknown>;
      const payments = (fullBotData.payments && typeof fullBotData.payments === 'object'
        ? fullBotData.payments
        : {}) as Record<string, unknown>;
      const settings = (fullBotData.settings && typeof fullBotData.settings === 'object'
        ? fullBotData.settings
        : {}) as Record<string, unknown>;

      await upsertBotRecord({
        botId,
        ownerSession: ownerKey,
        name: String(fullBotData.name || 'Bot'),
        username: String(fullBotData.username || ''),
        category: String(fullBotData.category || ''),
        templateId: String(fullBotData.templateId || ''),
        accentColor: String(fullBotData.accentColor || '#0284C7'),
        currency: payments.currency === 'USD' ? 'USD' : 'UZS',
        forceSubEnabled: Boolean(marketing.forceSubEnabled),
        forceSubChannels: Array.isArray(marketing.forceSubChannels)
          ? marketing.forceSubChannels.map((c) => String(c))
          : [],
        adminIds: Array.isArray(settings.adminIds)
          ? settings.adminIds.map((n) => Number(n)).filter((n) => Number.isFinite(n))
          : [],
        updatedAtMs: now,
      });

      const seedItems = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
      const savedItems = [];
      for (const rawItem of seedItems) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const cleanItem = sanitizeCatalogItemPayload(
          botId,
          ownerKey,
          rawItem as Record<string, unknown>,
          String((rawItem as Record<string, unknown>).id || '') || undefined,
        );
        await upsertCatalogItemRecord({
          id: cleanItem.id,
          botId,
          ownerKey,
          data: cleanItem,
          updatedAtMs: now,
        });
        savedItems.push(cleanItem);
      }

      res.json({ ok: true, bot: fullBotData, items: savedItems });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Saqlashda xatolik' });
    }
  });

  // Update an existing bot (strict owner check)
  app.patch('/api/state/bots/:botId', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }

    const existing = await getFullBot(botId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi.' });
      return;
    }
    if (existing.ownerKey !== ownerKey) {
      res.status(403).json({ ok: false, error: 'Bu botga ruxsatingiz yo‘q.' });
      return;
    }

    const patch = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const now = Date.now();
    const merged: Record<string, unknown> = {
      ...existing.data,
      ...patch,
      id: botId,
      ownerId: ownerKey,
      updatedAtMs: now,
    };

    const prevMarketing = (existing.data.marketing && typeof existing.data.marketing === 'object'
      ? existing.data.marketing
      : {}) as Record<string, unknown>;
    const nextMarketing = (merged.marketing && typeof merged.marketing === 'object'
      ? merged.marketing
      : {}) as Record<string, unknown>;
    const enablingForceSub = Boolean(nextMarketing.forceSubEnabled) && !Boolean(prevMarketing.forceSubEnabled);
    if (enablingForceSub && !isAdminTelegramId(ownerKey.replace(/^tg_/, ''))) {
      const ent = await getUserEntitlements(ownerKey);
      if (!ent.features.includes('force_sub')) {
        res.status(403).json({
          ok: false,
          errorCode: 'plan_feature_required',
          feature: 'force_sub',
          error: `Majburiy obuna «${ent.planName}» tarifingizda yo‘q. Pro yoki Kanal Growth tarifini ulang.`,
        });
        return;
      }
    }

    try {
      await upsertFullBot({ id: botId, ownerKey, data: merged, updatedAtMs: now });

      const marketing = (merged.marketing && typeof merged.marketing === 'object'
        ? merged.marketing
        : {}) as Record<string, unknown>;
      const payments = (merged.payments && typeof merged.payments === 'object'
        ? merged.payments
        : {}) as Record<string, unknown>;
      const settings = (merged.settings && typeof merged.settings === 'object'
        ? merged.settings
        : {}) as Record<string, unknown>;

      await upsertBotRecord({
        botId,
        ownerSession: ownerKey,
        name: String(merged.name || 'Bot'),
        username: String(merged.username || ''),
        category: String(merged.category || ''),
        templateId: String(merged.templateId || ''),
        accentColor: String(merged.accentColor || '#0284C7'),
        currency: payments.currency === 'USD' ? 'USD' : 'UZS',
        forceSubEnabled: Boolean(marketing.forceSubEnabled),
        forceSubChannels: Array.isArray(marketing.forceSubChannels)
          ? marketing.forceSubChannels.map((c) => String(c))
          : [],
        adminIds: Array.isArray(settings.adminIds)
          ? settings.adminIds.map((n) => Number(n)).filter((n) => Number.isFinite(n))
          : [],
        updatedAtMs: now,
      });

      await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
      res.json({ ok: true, bot: merged });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Yangilashda xatolik' });
    }
  });

  // Delete a bot and all its items/orders/broadcasts
  app.delete('/api/state/bots/:botId', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const deleted = await deleteFullBotCascade(botId, ownerKey);
    if (!deleted) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi yoki ruxsat yo‘q.' });
      return;
    }
    await helpers.onBotDeleted?.(botId);
    res.json({ ok: true });
  });

  // List catalog items / movies for a bot
  app.get('/api/state/bots/:botId/items', async (req: Request, res: Response) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi.' });
      return;
    }
    const rows = await listCatalogItemsByBot(botId, ownerKey, 300);
    res.json({
      ok: true,
      items: rows.map((r) => ({ ...r.data, id: r.id, botId: r.botId, ownerId: r.ownerKey })),
    });
  });

  // Create or update a catalog item / movie
  app.post('/api/state/bots/:botId/items', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi yoki ruxsat yo‘q.' });
      return;
    }

    const input = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const existingId = typeof input.id === 'string' && ID_RE.test(input.id) ? input.id : undefined;
    const clean = sanitizeCatalogItemPayload(botId, ownerKey, input, existingId);

    try {
      await upsertCatalogItemRecord({
        id: clean.id,
        botId,
        ownerKey,
        data: clean,
        updatedAtMs: clean.updatedAtMs,
      });
      await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
      res.json({ ok: true, item: clean });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Element saqlanmadi' });
    }
  });

  // Delete a catalog item / movie
  app.delete('/api/state/bots/:botId/items/:itemId', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    const itemId = String(req.params.itemId || '').trim();
    if (!ownerKey || !ID_RE.test(botId) || !ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const ok = await deleteCatalogItemRecord(itemId, botId, ownerKey);
    if (!ok) {
      res.status(404).json({ ok: false, error: 'Element topilmadi yoki ruxsat yo‘q.' });
      return;
    }
    await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
    res.json({ ok: true });
  });

  // List orders for a bot
  app.get('/api/state/bots/:botId/orders', async (req: Request, res: Response) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi.' });
      return;
    }
    const rows = await listStoredOrders({ botId, ownerSession: ownerKey, limit: 150 });
    res.json({ ok: true, orders: rows.map((r) => dbOrderToUiOrder(r, ownerKey)) });
  });

  // Create a real persisted order and update bot stats
  app.post('/api/state/bots/:botId/orders', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi yoki ruxsat yo‘q.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const itemsSummary = String(body.itemsSummary || '').trim().slice(0, 600);
    if (!itemsSummary) {
      res.status(400).json({ ok: false, error: 'Buyurtma tarkibi bo‘sh.' });
      return;
    }

    const now = Date.now();
    const payments = (bot.data.payments && typeof bot.data.payments === 'object'
      ? bot.data.payments
      : {}) as Record<string, unknown>;
    const order: StoredOrderRecord = {
      id: `ord_${crypto.randomBytes(6).toString('hex')}`,
      orderNumber: String(body.orderNumber || `#${crypto.randomInt(1000, 9999)}`).slice(0, 32),
      botId,
      botName: String(bot.data.name || 'Bot').slice(0, 100),
      ownerSession: ownerKey,
      customerName: String(body.customerName || 'Mijoz').slice(0, 100),
      customerUsername: String(body.customerUsername || '').slice(0, 64),
      customerPhone: String(body.customerPhone || '').slice(0, 32),
      itemsSummary,
      itemCount: Math.max(1, Math.round(Number(body.itemCount) || 1)),
      subtotal: Math.max(0, Number(body.subtotal) || Number(body.total) || 0),
      discount: Math.max(0, Number(body.discount) || 0),
      deliveryFee: Math.max(0, Number(body.deliveryFee) || 0),
      total: Math.max(0, Number(body.total) || 0),
      currency: payments.currency === 'USD' ? 'USD' : 'UZS',
      promoCode: String(body.promoCode || '').slice(0, 32),
      paymentMethod: String(body.paymentMethod || 'cash').slice(0, 32),
      status: mapUiStatusToDbStatus(String(body.status || 'new')),
      source: body.source === 'manual' ? 'api' : 'miniapp',
      createdAtMs: now,
      updatedAtMs: now,
    };

    try {
      const saved = await saveOrderRecord(order);
      const prevStats = (bot.data.stats && typeof bot.data.stats === 'object'
        ? bot.data.stats
        : {}) as Record<string, unknown>;
      const nextStats = {
        ...prevStats,
        totalOrders: Number(prevStats.totalOrders || 0) + 1,
        totalRevenue: Number(prevStats.totalRevenue || 0) + saved.total,
        activeToday: Math.max(1, Number(prevStats.activeToday || 0)),
      };
      await upsertFullBot({
        id: botId,
        ownerKey,
        data: { ...bot.data, stats: nextStats, updatedAtMs: now },
        updatedAtMs: now,
      });
      await helpers.onOrderCreated?.(saved, botId);
      res.json({ ok: true, order: dbOrderToUiOrder(saved, ownerKey), stats: nextStats });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Buyurtma saqlanmadi' });
    }
  });

  // Update order status
  app.patch('/api/state/bots/:botId/orders/:orderId/status', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    const orderId = String(req.params.orderId || '').trim();
    if (!ownerKey || !ID_RE.test(botId) || !orderId) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const dbStatus = normalizeOrderStatus(mapUiStatusToDbStatus(String(req.body?.status || 'new')));
    const updated = await updateOrderStatus(orderId, dbStatus, { botId, ownerSession: ownerKey });
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Buyurtma topilmadi.' });
      return;
    }
    res.json({ ok: true, order: dbOrderToUiOrder(updated, ownerKey) });
  });

  // Broadcasts list & create
  app.get('/api/state/bots/:botId/broadcasts', async (req: Request, res: Response) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi.' });
      return;
    }
    const rows = await listBroadcastsByBot(botId, ownerKey, 100);
    res.json({ ok: true, broadcasts: rows.map((r) => ({ ...r.data, id: r.id, botId: r.botId, ownerId: r.ownerKey })) });
  });

  app.post('/api/state/bots/:botId/broadcasts', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || '').trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: 'Noto‘g‘ri so‘rov.' });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: 'Bot topilmadi.' });
      return;
    }
    if (!isAdminTelegramId(ownerKey.replace(/^tg_/, ''))) {
      const ent = await getUserEntitlements(ownerKey);
      if (!ent.features.includes('broadcast')) {
        res.status(403).json({
          ok: false,
          errorCode: 'plan_feature_required',
          feature: 'broadcast',
          error: `Rassilka «${ent.planName}» tarifingizda yo‘q. Pro yoki Kanal Growth tarifiga o‘ting.`,
        });
        return;
      }
    }
    const input = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const now = Date.now();
    const id = `bc_${crypto.randomBytes(6).toString('hex')}`;
    const record = {
      id,
      botId,
      ownerId: ownerKey,
      title: String(input.title || 'Xabar').trim().slice(0, 120),
      message: String(input.message || '').trim().slice(0, 2000),
      segment: input.segment === 'buyers' || input.segment === 'new' ? input.segment : 'all',
      buttonText: String(input.buttonText || '').trim().slice(0, 64),
      buttonUrl: sanitizeUrl(input.buttonUrl),
      recipientCount: Math.max(0, Math.round(Number(input.recipientCount) || 0)),
      deliveredCount: Math.max(0, Math.round(Number(input.deliveredCount) || 0)),
      clickCount: Math.max(0, Math.round(Number(input.clickCount) || 0)),
      status: input.status === 'scheduled' ? 'scheduled' : 'sent',
      createdAtMs: now,
    };
    await upsertBroadcastRecord({ id, botId, ownerKey, data: record, createdAtMs: now });
    res.json({ ok: true, broadcast: record });
  });
}
