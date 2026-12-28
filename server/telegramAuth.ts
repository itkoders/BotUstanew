import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { deleteAuthSession, loadAuthSession, saveAuthSession } from './db';

const TOKEN_REGEX = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
const LOGIN_TOKEN_REGEX = /^[A-Za-z0-9_-]{16,64}$/;
const INIT_DATA_MAX_AGE_SEC = 86_400; // 24 hours
const PENDING_LOGIN_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_PENDING_LOGINS = 500;
const MAX_AUTH_SESSIONS = 2000;

export type TelegramAuthMethod = 'webapp' | 'bot_link' | 'phone';

export interface VerifiedTelegramUser {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  phoneMasked?: string;
  photoUrl?: string;
  authMethod: TelegramAuthMethod;
  authenticatedAtMs: number;
}

interface PendingBotLogin {
  token: string;
  code: string;
  ownerSession: string;
  createdAtMs: number;
  user?: VerifiedTelegramUser;
}

const sessionUsers = new Map<string, VerifiedTelegramUser>();
const pendingBotLogins = new Map<string, PendingBotLogin>();

function getOfficialBotToken(): string {
  const tok = String(process.env.BOTUSTA_BOT_TOKEN || '').trim();
  return TOKEN_REGEX.test(tok) ? tok : '';
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanupExpiredLogins() {
  const now = Date.now();
  for (const [k, v] of pendingBotLogins.entries()) {
    if (now - v.createdAtMs > PENDING_LOGIN_TTL_MS) {
      pendingBotLogins.delete(k);
    }
  }
}

export function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string,
  nowUnixSec: number = Math.floor(Date.now() / 1000),
): { ok: true; user: VerifiedTelegramUser } | { ok: false; error: string } {
  const raw = String(initData || '').trim();
  if (!raw || raw.length > 8192) {
    return { ok: false, error: 'Telegram initData bo‘sh yoki juda katta.' };
  }
  if (!botToken || !TOKEN_REGEX.test(botToken)) {
    return { ok: false, error: 'Serverda BOTUSTA_BOT_TOKEN sozlanmagan.' };
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, error: 'initData formati noto‘g‘ri.' };
  }

  const receivedHash = params.get('hash') || '';
  if (!receivedHash || !/^[0-9a-f]{64}$/i.test(receivedHash)) {
    return { ok: false, error: 'Telegram imzosi (hash) topilmadi.' };
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  // Official Telegram WebApp verification:
  // secret_key = HMAC_SHA256("WebAppData", bot_token)
  // hash       = HMAC_SHA256(secret_key, data_check_string)
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (!safeEqualHex(computedHash, receivedHash)) {
    return { ok: false, error: 'Telegram imzosi tasdiqlanmadi.' };
  }

  const authDate = Number(params.get('auth_date') || '0');
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'auth_date noto‘g‘ri.' };
  }
  if (nowUnixSec - authDate > INIT_DATA_MAX_AGE_SEC || authDate - nowUnixSec > 300) {
    return { ok: false, error: 'Telegram sessiyasi eskirgan. Mini Ilovani qaytadan oching.' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'Foydalanuvchi ma’lumoti topilmadi.' };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(userRaw) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Foydalanuvchi JSON noto‘g‘ri.' };
  }

  const idNum = Number(parsed.id);
  if (!Number.isFinite(idNum) || idNum <= 0) {
    return { ok: false, error: 'Telegram ID noto‘g‘ri.' };
  }

  const firstName = String(parsed.first_name || 'Foydalanuvchi').trim().slice(0, 64) || 'Foydalanuvchi';
  const lastName = String(parsed.last_name || '').trim().slice(0, 64) || undefined;
  const username = String(parsed.username || '').trim().replace(/^@/, '').slice(0, 64) || undefined;
  const rawPhoto = String(parsed.photo_url || '').trim();
  let photoUrl: string | undefined;
  if (rawPhoto) {
    try {
      const u = new URL(rawPhoto);
      if (u.protocol === 'https:') photoUrl = u.toString();
    } catch {
      photoUrl = undefined;
    }
  }

  return {
    ok: true,
    user: {
      id: String(Math.floor(idNum)),
      firstName,
      lastName,
      username,
      photoUrl,
      authMethod: 'webapp',
      authenticatedAtMs: Date.now(),
    },
  };
}

export function setAuthenticatedTelegramUser(
  ownerSession: string,
  user: Omit<VerifiedTelegramUser, 'authenticatedAtMs'>,
): VerifiedTelegramUser {
  const full: VerifiedTelegramUser = {
    ...user,
    id: String(user.id || '').slice(0, 32),
    firstName: String(user.firstName || 'Foydalanuvchi').trim().slice(0, 64) || 'Foydalanuvchi',
    lastName: user.lastName ? String(user.lastName).trim().slice(0, 64) : undefined,
    username: user.username ? String(user.username).trim().replace(/^@/, '').slice(0, 64) : undefined,
    phoneMasked: user.phoneMasked ? String(user.phoneMasked).trim().slice(0, 32) : undefined,
    authenticatedAtMs: Date.now(),
  };

  if (sessionUsers.size >= MAX_AUTH_SESSIONS && !sessionUsers.has(ownerSession)) {
    const oldestKey = sessionUsers.keys().next().value;
    if (oldestKey) sessionUsers.delete(oldestKey);
  }
  sessionUsers.set(ownerSession, full);
  void saveAuthSession(ownerSession, full as unknown as Record<string, unknown>).catch(() => {});
  return full;
}

export function getAuthenticatedTelegramUser(ownerSession: string | null): VerifiedTelegramUser | null {
  if (!ownerSession) return null;
  return sessionUsers.get(ownerSession) || null;
}

export async function getAuthenticatedTelegramUserAsync(
  ownerSession: string | null,
): Promise<VerifiedTelegramUser | null> {
  if (!ownerSession) return null;
  const cached = sessionUsers.get(ownerSession);
  if (cached) return cached;
  try {
    const stored = await loadAuthSession(ownerSession);
    if (stored?.userJson && typeof stored.userJson.id === 'string' && stored.userJson.id) {
      const hydrated = stored.userJson as unknown as VerifiedTelegramUser;
      sessionUsers.set(ownerSession, hydrated);
      return hydrated;
    }
  } catch {
    // Ignore DB lookup errors
  }
  return null;
}

export function createBotLoginRequest(ownerSession: string): { token: string; code: string; expiresInSec: number } {
  cleanupExpiredLogins();
  if (pendingBotLogins.size >= MAX_PENDING_LOGINS) {
    const oldestKey = pendingBotLogins.keys().next().value;
    if (oldestKey) pendingBotLogins.delete(oldestKey);
  }
  const token = crypto.randomBytes(18).toString('base64url');
  const code = String(crypto.randomInt(100000, 999999));
  pendingBotLogins.set(token, {
    token,
    code,
    ownerSession,
    createdAtMs: Date.now(),
  });
  return {
    token,
    code,
    expiresInSec: Math.floor(PENDING_LOGIN_TTL_MS / 1000),
  };
}

export function confirmBotLoginToken(
  token: string,
  tgUser: { id: number | string; firstName?: string; lastName?: string; username?: string },
): { ok: true; user: VerifiedTelegramUser; code: string } | { ok: false; error: string } {
  cleanupExpiredLogins();
  const clean = String(token || '').trim();
  if (!LOGIN_TOKEN_REGEX.test(clean)) {
    return { ok: false, error: 'Kirish havolasi noto‘g‘ri.' };
  }
  const entry = pendingBotLogins.get(clean);
  if (!entry) {
    return { ok: false, error: 'Kirish havolasi topilmadi yoki muddati tugagan.' };
  }
  if (entry.user) {
    return { ok: false, error: 'Bu havola allaqachon ishlatilgan.' };
  }
  const user = setAuthenticatedTelegramUser(entry.ownerSession, {
    id: String(tgUser.id),
    firstName: tgUser.firstName || 'Foydalanuvchi',
    lastName: tgUser.lastName,
    username: tgUser.username,
    authMethod: 'bot_link',
  });
  entry.user = user;
  return { ok: true, user, code: entry.code };
}

export function registerTelegramAuthRoutes(
  app: Express,
  helpers: {
    getOrCreateSession: (req: Request, res: Response) => string;
    getSessionFromReq: (req: Request) => string | null;
    rotateSession?: (req: Request, res: Response) => string;
    clearSessionCookie?: (res: Response, req?: Request) => void;
    onLogout?: (oldSid: string) => void;
    verifySameOrigin: (req: Request) => boolean;
    getOfficialBotUsername: () => string;
    isAdminTelegramId?: (id: string | number | null | undefined) => boolean;
    isUserbotConfigured?: () => boolean;
  },
) {
  setInterval(cleanupExpiredLogins, 60_000).unref();

  const checkAdmin = (user: VerifiedTelegramUser | null) =>
    Boolean(user && helpers.isAdminTelegramId && helpers.isAdminTelegramId(user.id));

  app.get('/api/auth/telegram/session', async (req: Request, res: Response) => {
    const sid = helpers.getSessionFromReq(req);
    const user = await getAuthenticatedTelegramUserAsync(sid);
    const botUsername = helpers.getOfficialBotUsername();
    const botLoginConfigured = Boolean(getOfficialBotToken());
    const userbotConfigured = Boolean(helpers.isUserbotConfigured && helpers.isUserbotConfigured());
    res.json({
      ok: true,
      authenticated: Boolean(user),
      user,
      isAdmin: checkAdmin(user),
      botLoginConfigured,
      userbotConfigured,
      authProvidersConfigured: botLoginConfigured || userbotConfigured,
      botUsername,
    });
  });

  app.post('/api/auth/telegram/webapp', (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const initData = String(req.body?.initData || '');
    const botToken = getOfficialBotToken();
    const verified = verifyTelegramWebAppInitData(initData, botToken);
    if (!verified.ok) {
      res.status(401).json({ ok: false, error: verified.error });
      return;
    }
    const oldSid = helpers.getSessionFromReq(req);
    const sid = helpers.rotateSession ? helpers.rotateSession(req, res) : helpers.getOrCreateSession(req, res);
    if (oldSid && oldSid !== sid) {
      sessionUsers.delete(oldSid);
      void deleteAuthSession(oldSid).catch(() => {});
      helpers.onLogout?.(oldSid);
    }
    const user = setAuthenticatedTelegramUser(sid, verified.user);
    res.json({ ok: true, user, isAdmin: checkAdmin(user) });
  });

  app.post('/api/auth/telegram/code/start', (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const botUsername = helpers.getOfficialBotUsername();
    const configured = Boolean(getOfficialBotToken());
    const created = createBotLoginRequest(sid);
    const deepLink = botUsername
      ? `https://t.me/${botUsername}?start=login_${created.token}`
      : '';
    res.json({
      ok: true,
      configured,
      botUsername,
      token: created.token,
      code: created.code,
      deepLink,
      expiresInSec: created.expiresInSec,
    });
  });

  app.get('/api/auth/telegram/code/poll/:token', (req: Request, res: Response) => {
    cleanupExpiredLogins();
    const sid = helpers.getSessionFromReq(req);
    const token = String(req.params.token || '').trim();
    if (!sid || !LOGIN_TOKEN_REGEX.test(token)) {
      res.json({ ok: true, confirmed: false, expired: true });
      return;
    }
    const entry = pendingBotLogins.get(token);
    if (!entry || entry.ownerSession !== sid) {
      res.json({ ok: true, confirmed: false, expired: true });
      return;
    }
    if (entry.user) {
      pendingBotLogins.delete(token);
      let activeUser = entry.user;
      if (helpers.rotateSession) {
        const freshSid = helpers.rotateSession(req, res);
        if (freshSid !== sid) {
          sessionUsers.delete(sid);
          void deleteAuthSession(sid).catch(() => {});
          helpers.onLogout?.(sid);
          activeUser = setAuthenticatedTelegramUser(freshSid, entry.user);
        }
      }
      res.json({
        ok: true,
        confirmed: true,
        expired: false,
        user: activeUser,
        isAdmin: checkAdmin(activeUser),
      });
      return;
    }
    res.json({ ok: true, confirmed: false, expired: false });
  });

  app.post('/api/auth/telegram/logout', (req: Request, res: Response) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (sid) {
      sessionUsers.delete(sid);
      void deleteAuthSession(sid).catch(() => {});
      for (const [k, v] of pendingBotLogins.entries()) {
        if (v.ownerSession === sid) pendingBotLogins.delete(k);
      }
      helpers.onLogout?.(sid);
    }
    helpers.clearSessionCookie?.(res, req);
    res.json({ ok: true });
  });
}
