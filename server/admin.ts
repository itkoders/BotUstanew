import type { Express, Request, Response } from 'express';
import {
  DEFAULT_AI_PERSONA,
  generateAiReply,
  testAiConnection,
  type AiProviderId,
} from './aiAutoReply';
import {
  getAppSetting,
  getDbHealth,
  listStoredBots,
  listStoredOrders,
  listSubscribers,
  normalizeOrderStatus,
  setAppSetting,
  updateOrderStatus,
} from './db';
import {
  ADMIN_PLAN_IDEAS,
  PLAN_FEATURE_CATALOG,
  assignUserPlan,
  clearAdminAiPoolConfig,
  getAdminAiPoolRaw,
  getAdminAiPoolStatus,
  getPlatformPlans,
  getUserEntitlements,
  listUserPlanAssignments,
  normalizePlanInput,
  revokeUserPlan,
  saveAdminAiPoolConfig,
  savePlatformPlans,
} from './platformPlans';
import { decryptSecret } from './cryptoBox';
import { getAuthenticatedTelegramUser } from './telegramAuth';

export {
  ADMIN_PLAN_IDEAS,
  PLAN_FEATURE_CATALOG,
  getPlatformPlans,
  getUserEntitlements,
  type AdminPlanIdea,
  type PlanBillingPeriod,
  type PlanCurrency,
  type PlanFeatureKey,
  type PlatformPlan,
} from './platformPlans';

export interface OfficialForceSubConfig {
  enabled: boolean;
  channels: string[];
  updatedAtMs: number;
}

const FORCE_SUB_SETTING_KEY = 'official_force_sub';

export const OWNER_GROWTH_IDEAS: Array<{ id: string; title: string; body: string }> = [
  {
    id: 'fsub-network',
    title: 'Bitta asosiy kanal + 42 ta shablon',
    body: 'BotUsta rasmiy botiga 1–2 ta asosiy kanalingizni majburiy obuna qilib qo‘ying — har bir yangi foydalanuvchi avtomatik kanalingizga obuna bo‘ladi.',
  },
  {
    id: 'ai-pool-upsell',
    title: 'Admin AI API orqali obuna soting',
    body: 'Ko‘p foydalanuvchilar API kalit olishni bilmaydi. Pro/VIP tariflarda «Admin AI API» ni yoqing — mijozlar 1 bosishda AI avto-javobni ishlatadi!',
  },
  {
    id: 'vip-cinema',
    title: 'Kino & Reklamasiz Musiqa obunasi',
    body: 'Kino va Musiqa shablonlarida bepul qismga majburiy obuna, premyera va yuqori sifatli audio uchun esa oylik VIP tarif soting.',
  },
  {
    id: 'broadcast-weekly',
    title: 'Haftalik foydali xabar (Broadcast)',
    body: 'Haftada 1 marta obunachilarga yangi qo‘shilgan shablon (masalan, Mafia o‘yinlari yoki Reklamasiz Musiqa) haqida qisqa xabar yuboring.',
  },
  {
    id: 'order-speed',
    title: 'Tezkor buyurtma nazorati',
    body: 'Buyurtmalarni darhol Telegram chatdagi tugmalar yoki Admin panel orqali «Tasdiqlangan» holatiga o‘tkazing — bu ishonchni 2 barobar oshiradi.',
  },
  {
    id: 'ref-marathon',
    title: 'Do‘st taklif qilish marafoni',
    body: '«3 ta do‘stingizni BotUsta ga taklif qiling — VIP shablon sozlamasini bepul oling» aksiyasini o‘tkazing.',
  },
];

export function getAdminChatIds(): number[] {
  const raw = String(process.env.ADMIN_CHAT_ID || '').trim();
  if (!raw) return [];
  const ids = raw
    .split(/[,\s]+/)
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isFinite(n) && n !== 0 && Math.abs(n) < 1e16);
  return Array.from(new Set(ids));
}

export function isAdminTelegramId(userId: string | number | null | undefined): boolean {
  const admins = getAdminChatIds();
  if (admins.length === 0) return false;
  const num = Number(String(userId ?? '').trim());
  if (!Number.isFinite(num) || num === 0) return false;
  return admins.includes(num);
}

export function normalizeChannelEntry(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^-100\d{6,16}$/.test(value)) return value;
  const stripped = value
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/^t\.me\//i, '')
    .trim();
  if (!stripped) return '';
  if (stripped.startsWith('+')) {
    return `https://t.me/${stripped}`.slice(0, 100);
  }
  const slug = stripped.replace(/^@+/, '').replace(/\/.*$/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (slug.length < 4 || slug.length > 48) return '';
  return `@${slug}`;
}

export function normalizeChannelList(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,\n]+/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    const clean = normalizeChannelEntry(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

export function getEnvForceSubDefaults(): string[] {
  return normalizeChannelList(String(process.env.FORCE_SUB_CHANNELS || '').trim());
}

export async function getOfficialForceSubConfig(): Promise<OfficialForceSubConfig> {
  const envChannels = getEnvForceSubDefaults();
  const fallback: OfficialForceSubConfig = {
    enabled: envChannels.length > 0,
    channels: envChannels,
    updatedAtMs: 0,
  };
  const stored = await getAppSetting<Partial<OfficialForceSubConfig> | null>(
    FORCE_SUB_SETTING_KEY,
    null,
  );
  if (!stored || typeof stored !== 'object') return fallback;
  const channels = normalizeChannelList(stored.channels ?? envChannels);
  return {
    enabled: Boolean(stored.enabled) && channels.length > 0,
    channels,
    updatedAtMs: Number(stored.updatedAtMs || 0),
  };
}

export async function setOfficialForceSubConfig(input: {
  enabled?: boolean;
  channels?: unknown;
}): Promise<OfficialForceSubConfig> {
  const current = await getOfficialForceSubConfig();
  const channels =
    input.channels !== undefined ? normalizeChannelList(input.channels) : current.channels;
  const enabled =
    input.enabled !== undefined
      ? Boolean(input.enabled) && channels.length > 0
      : current.enabled && channels.length > 0;
  const next: OfficialForceSubConfig = {
    enabled,
    channels,
    updatedAtMs: Date.now(),
  };
  await setAppSetting(FORCE_SUB_SETTING_KEY, next);
  return next;
}

export function registerAdminRoutes(
  app: Express,
  helpers: {
    getSessionFromReq: (req: Request) => string | null;
    verifySameOrigin: (req: Request) => boolean;
    getOfficialStatus: () => {
      configured: boolean;
      running: boolean;
      mode: string;
      username: string;
    };
    getActiveBotsCount: () => number;
    broadcastOfficialMessage: (text: string) => Promise<{ total: number; sent: number; failed: number }>;
  },
) {
  const requireOwner = (req: Request, res: Response): { id: string; firstName: string } | null => {
    const sid = helpers.getSessionFromReq(req);
    const user = getAuthenticatedTelegramUser(sid);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Avval Telegram akkauntingizga kiring.' });
      return null;
    }
    if (!isAdminTelegramId(user.id)) {
      res.status(403).json({ ok: false, error: 'Bu bo‘lim faqat BotUsta egasiga (ADMIN_CHAT_ID) ochiq.' });
      return null;
    }
    return { id: user.id, firstName: user.firstName };
  };

  // Public read-only endpoint for active platform plans + feature catalog
  app.get('/api/plans', async (_req: Request, res: Response) => {
    try {
      const plans = await getPlatformPlans();
      res.json({
        ok: true,
        plans: plans.filter((p) => p.active),
        featureCatalog: PLAN_FEATURE_CATALOG,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Tariflarni yuklashda xatolik.' });
    }
  });

  // Current user's real active plan & feature entitlements (including Admin AI quota)
  app.get('/api/account/entitlements', async (req: Request, res: Response) => {
    try {
      const sid = helpers.getSessionFromReq(req);
      const user = getAuthenticatedTelegramUser(sid);
      const entitlements = await getUserEntitlements(user?.id || null);
      const isOwner = Boolean(user && isAdminTelegramId(user.id));
      res.json({
        ok: true,
        signedIn: Boolean(user),
        isOwner,
        entitlements,
        featureCatalog: PLAN_FEATURE_CATALOG,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Tarif huquqlarini tekshirishda xatolik.' });
    }
  });

  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    if (!requireOwner(req, res)) return;
    try {
      const [dbHealth, forceSub, bots, orders, subscribers, plans, aiPool, userAssignments] = await Promise.all([
        getDbHealth(),
        getOfficialForceSubConfig(),
        listStoredBots(undefined, 100),
        listStoredOrders({ limit: 100 }),
        listSubscribers(undefined, 100),
        getPlatformPlans(),
        getAdminAiPoolStatus(),
        listUserPlanAssignments(),
      ]);
      const revenueTotal = orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const pendingOrders = orders.filter((o) => o.status === 'new').length;
      const officialSubscribers = subscribers.filter((s) => s.botId === 'official').length;

      res.json({
        ok: true,
        dbHealth,
        officialBot: helpers.getOfficialStatus(),
        adminIdsCount: getAdminChatIds().length,
        forceSub,
        stats: {
          activeLiveBots: helpers.getActiveBotsCount(),
          storedBots: dbHealth.counts.bots,
          totalOrders: dbHealth.counts.orders,
          pendingOrders,
          totalSubscribers: dbHealth.counts.subscribers,
          officialSubscribers,
          revenueTotal,
          activePlans: plans.filter((p) => p.active).length,
          assignedUsers: userAssignments.length,
        },
        bots,
        orders,
        subscribers,
        plans,
        planIdeas: ADMIN_PLAN_IDEAS,
        featureCatalog: PLAN_FEATURE_CATALOG,
        aiPool,
        userAssignments,
        ideas: OWNER_GROWTH_IDEAS,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Admin ma’lumotlarini yuklashda xatolik.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Plans CRUD
  // -------------------------------------------------------------------------
  app.get('/api/admin/plans', async (req: Request, res: Response) => {
    if (!requireOwner(req, res)) return;
    try {
      const plans = await getPlatformPlans();
      res.json({ ok: true, plans, planIdeas: ADMIN_PLAN_IDEAS, featureCatalog: PLAN_FEATURE_CATALOG });
    } catch {
      res.status(500).json({ ok: false, error: 'Tariflarni yuklashda xatolik.' });
    }
  });

  app.post('/api/admin/plans', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const existing = await getPlatformPlans();
      if (existing.length >= 30) {
        res.status(400).json({ ok: false, error: 'Eng ko‘pi bilan 30 ta tarif yaratish mumkin. Eski tariflarni o‘chiring.' });
        return;
      }
      const nextSort = existing.reduce((max, p) => Math.max(max, p.sortOrder), 0) + 1;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const { plan, error } = normalizePlanInput(body, undefined, nextSort);
      if (error || !plan) {
        res.status(400).json({ ok: false, error: error || 'Tarif ma’lumotlari noto‘g‘ri.' });
        return;
      }
      const updated = await savePlatformPlans([...existing, plan]);
      res.status(201).json({ ok: true, plan, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Tarif yaratishda xatolik.',
      });
    }
  });

  app.patch('/api/admin/plans/:id', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Tarif ID kiritilmagan.' });
      return;
    }
    try {
      const existing = await getPlatformPlans();
      const target = existing.find((p) => p.id === id);
      if (!target) {
        res.status(404).json({ ok: false, error: 'Tarif topilmadi.' });
        return;
      }
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const { plan, error } = normalizePlanInput(body, target, target.sortOrder);
      if (error || !plan) {
        res.status(400).json({ ok: false, error: error || 'Tarif ma’lumotlari noto‘g‘ri.' });
        return;
      }
      const updated = await savePlatformPlans(existing.map((p) => (p.id === id ? plan : p)));
      res.json({ ok: true, plan, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Tarifni yangilashda xatolik.',
      });
    }
  });

  app.delete('/api/admin/plans/:id', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Tarif ID kiritilmagan.' });
      return;
    }
    try {
      const existing = await getPlatformPlans();
      if (!existing.some((p) => p.id === id)) {
        res.status(404).json({ ok: false, error: 'Tarif topilmadi.' });
        return;
      }
      const updated = await savePlatformPlans(existing.filter((p) => p.id !== id));
      res.json({ ok: true, deletedId: id, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Tarifni o‘chirishda xatolik.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // User Plan Assignments (Assign / Extend / Revoke)
  // -------------------------------------------------------------------------
  app.get('/api/admin/user-plans', async (req: Request, res: Response) => {
    if (!requireOwner(req, res)) return;
    try {
      const assignments = await listUserPlanAssignments();
      res.json({ ok: true, assignments });
    } catch {
      res.status(500).json({ ok: false, error: 'Foydalanuvchi tariflarini yuklashda xatolik.' });
    }
  });

  app.post('/api/admin/user-plans', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const result = await assignUserPlan({
        userId: String(req.body?.userId || ''),
        planId: String(req.body?.planId || ''),
        days: req.body?.days !== undefined ? Number(req.body.days) : 30,
        note: String(req.body?.note || ''),
      });
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, assignment: result.assignment, assignments: result.assignments });
    } catch {
      res.status(500).json({ ok: false, error: 'Tarif biriktirishda xatolik.' });
    }
  });

  app.delete('/api/admin/user-plans/:userId', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const next = await revokeUserPlan(String(req.params.userId || ''));
      res.json({ ok: true, assignments: next });
    } catch {
      res.status(500).json({ ok: false, error: 'Tarifni bekor qilishda xatolik.' });
    }
  });

  // -------------------------------------------------------------------------
  // Encrypted Admin AI API Pool (Shared for users whose plan includes platform_ai)
  // -------------------------------------------------------------------------
  app.get('/api/admin/ai-config', async (req: Request, res: Response) => {
    if (!requireOwner(req, res)) return;
    try {
      const status = await getAdminAiPoolStatus();
      res.json({ ok: true, aiPool: status });
    } catch {
      res.status(500).json({ ok: false, error: 'AI sozlamalarini yuklashda xatolik.' });
    }
  });

  app.post('/api/admin/ai-config', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const incomingKey = String(body.apiKey || '').trim();
      const provider = (String(body.provider || 'auto') as AiProviderId);
      const model = String(body.model || '').trim();
      const customBaseUrl = String(body.customBaseUrl || '').trim();
      const shouldVerify = Boolean(body.verify !== false && incomingKey);

      let resolvedProvider: AiProviderId = provider;
      let resolvedModel = model;
      let testReply = '';

      if (shouldVerify) {
        const testRes = await testAiConnection({
          apiKey: incomingKey,
          config: {
            ...DEFAULT_AI_PERSONA,
            enabled: true,
            provider,
            model,
            customBaseUrl,
          },
          ownerName: 'BotUsta Admin',
        });
        if (!testRes.ok) {
          res.status(400).json({ ok: false, error: testRes.error });
          return;
        }
        resolvedProvider = testRes.provider;
        resolvedModel = testRes.model;
        testReply = testRes.reply || '';
      }

      const saved = await saveAdminAiPoolConfig({
        enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
        provider: resolvedProvider,
        model: resolvedModel,
        customBaseUrl,
        apiKey: incomingKey || undefined,
        defaultDailyQuota: body.defaultDailyQuota !== undefined ? Number(body.defaultDailyQuota) : undefined,
      });
      if (!saved.ok) {
        res.status(400).json({ ok: false, error: saved.error });
        return;
      }
      res.json({ ok: true, aiPool: saved.status, testReply });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Admin AI sozlamasini saqlashda xatolik.',
      });
    }
  });

  app.post('/api/admin/ai-config/test', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const raw = await getAdminAiPoolRaw();
      const key = String(req.body?.apiKey || '').trim() || (raw.apiKeyEnc ? await decryptSecret(raw.apiKeyEnc) : '');
      if (!key) {
        res.status(400).json({ ok: false, error: 'Sinov uchun avval API kalitini kiriting.' });
        return;
      }
      const prompt = String(req.body?.message || 'Assalomu alaykum, o‘zingizni qisqa tanishtiring.').trim().slice(0, 500);
      const reply = await generateAiReply({
        apiKey: key,
        config: {
          ...DEFAULT_AI_PERSONA,
          enabled: true,
          provider: (String(req.body?.provider || raw.provider || 'auto') as AiProviderId),
          model: String(req.body?.model || raw.model || '').trim(),
          customBaseUrl: String(req.body?.customBaseUrl || raw.customBaseUrl || '').trim(),
        },
        ownerName: 'BotUsta',
        senderName: 'Admin',
        incomingText: prompt,
      });
      if (!reply.ok) {
        res.status(400).json({ ok: false, error: reply.error });
        return;
      }
      res.json({
        ok: true,
        reply: reply.text,
        provider: reply.provider,
        model: reply.model,
        latencyMs: reply.latencyMs,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'AI sinovida xatolik.' });
    }
  });

  app.delete('/api/admin/ai-config', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const aiPool = await clearAdminAiPoolConfig();
      res.json({ ok: true, aiPool });
    } catch {
      res.status(500).json({ ok: false, error: 'Admin AI kalitini o‘chirishda xatolik.' });
    }
  });

  // -------------------------------------------------------------------------
  // Force-Sub, Orders, Broadcast
  // -------------------------------------------------------------------------
  app.post('/api/admin/force-sub', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const next = await setOfficialForceSubConfig({
        enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
        channels: req.body?.channels,
      });
      res.json({ ok: true, forceSub: next });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Saqlashda xatolik.',
      });
    }
  });

  app.patch('/api/admin/orders/:id/status', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Buyurtma ID kiritilmagan.' });
      return;
    }
    try {
      const updated = await updateOrderStatus(id, normalizeOrderStatus(req.body?.status));
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Buyurtma topilmadi.' });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Holatni yangilashda xatolik.',
      });
    }
  });

  app.post('/api/admin/broadcast', async (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi rad etildi.' });
      return;
    }
    if (!requireOwner(req, res)) return;
    const message = String(req.body?.message || '').trim().slice(0, 2000);
    if (message.length < 2) {
      res.status(400).json({ ok: false, error: 'Xabar matnini kiriting (kamida 2 belgi).' });
      return;
    }
    try {
      const result = await helpers.broadcastOfficialMessage(message);
      res.json({ ok: true, result });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Xabar yuborishda xatolik.',
      });
    }
  });
}
