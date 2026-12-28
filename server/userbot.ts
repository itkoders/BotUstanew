import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { Api, TelegramClient } from 'telegram';
import { NewMessage, type NewMessageEvent } from 'telegram/events/index.js';
import { computeCheck } from 'telegram/Password.js';
import { StringSession } from 'telegram/sessions/index.js';
import {
  DEFAULT_AI_PERSONA,
  fetchProviderModels,
  generateAiReply,
  isSafeCustomHttpsUrl,
  maskApiKey,
  safeAiPersonaConfig,
  testAiConnection,
  type AiChatTurn,
  type AiPersonaConfig,
} from './aiAutoReply';
import { decryptSecret, encryptSecret } from './cryptoBox';
import { deleteLiveSession, listFullBotsByOwner, listLiveSessionsByKind, saveLiveSession } from './db';
import { isAdminTelegramId } from './admin';
import {
  getUserEntitlements,
  recordPlatformAiUsage,
  resolvePlatformAiForUser,
  type PlanFeatureKey,
  type UserEntitlements,
} from './platformPlans';

const entCache = new Map<string, { atMs: number; ent: UserEntitlements }>();
async function getCachedEntitlements(userId: string): Promise<UserEntitlements> {
  const key = String(userId || '').trim();
  const hit = entCache.get(key);
  const now = Date.now();
  if (hit && now - hit.atMs < 45_000) return hit.ent;
  const ent = await getUserEntitlements(key);
  entCache.set(key, { atMs: now, ent });
  return ent;
}

async function hasUserbotFeature(userId: string, feature: PlanFeatureKey): Promise<{ ok: boolean; ent: UserEntitlements }> {
  if (isAdminTelegramId(userId)) {
    const ent = await getCachedEntitlements(userId);
    return { ok: true, ent };
  }
  const ent = await getCachedEntitlements(userId);
  return { ok: ent.features.includes(feature), ent };
}

export interface UserbotClockConfig {
  firstName: string;
  lastName: string;
  bioBase: string;
  timeZone: string;
  fontId: string;
  placement: 'suffix' | 'prefix' | 'lastname' | 'bio';
  separator: string;
  includeAnalogEmoji: boolean;
  autoBioEnabled: boolean;
  autoBioIncludeDate: boolean;
  countdownLabel: string;
  countdownDate: string;
  alwaysOnline: boolean;
}

export interface UserbotKeywordRule {
  id: string;
  keyword: string;
  reply: string;
  enabled: boolean;
}

export interface UserbotAutoReplyConfig {
  enabled: boolean;
  message: string;
  cooldownMinutes: number;
  ignoreGroups: boolean;
  ignoreBots: boolean;
  onlyOffHours: boolean;
  workStartHour: number;
  workEndHour: number;
  rules: UserbotKeywordRule[];
}

interface PendingLogin {
  ownerSession: string;
  phone: string;
  phoneCodeHash: string;
  client: TelegramClient;
  createdAtMs: number;
  attempts: number;
}

interface ReplyLogEntry {
  id: string;
  senderName: string;
  matchedRule: string;
  repliedAtMs: number;
}

interface ActiveUserbot {
  ownerSession: string;
  phoneMasked: string;
  userId: string;
  username: string;
  accountFirstName: string;
  client: TelegramClient;
  clockActive: boolean;
  clockConfig: UserbotClockConfig;
  autoReplyConfig: UserbotAutoReplyConfig;
  aiConfig: AiPersonaConfig;
  aiApiKey: string;
  aiHistory: Map<string, AiChatTurn[]>;
  aiReplyCount: number;
  aiLastError: string;
  clockTimer: NodeJS.Timeout | null;
  lastClockStamp: string;
  lastClockUpdateAtMs: number;
  clockUpdateCount: number;
  autoReplyCount: number;
  lastError: string;
  cooldowns: Map<string, number>;
  recentReplies: ReplyLogEntry[];
  eventHandler: (event: NewMessageEvent) => Promise<void>;
  startedAtMs: number;
}

const MAX_ACTIVE_USERBOTS = 15;
const PENDING_TTL_MS = 5 * 60 * 1000;
const SEND_CODE_WINDOW_MS = 10 * 60 * 1000;
const SEND_CODE_MAX = 5;
const VERIFY_MAX_ATTEMPTS = 6;

const DIGIT_MAPS: Record<string, readonly string[]> = {
  normal: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  bold: ['𝟎', '𝟏', '𝟐', '𝟑', '𝟒', '𝟓', '𝟔', '𝟕', '𝟖', '𝟗'],
  mono: ['𝟶', '𝟷', '𝟸', '𝟹', '𝟺', '𝟻', '𝟼', '𝟽', '𝟾', '𝟿'],
  sans: ['𝟬', '𝟭', '𝟮', '𝟯', '𝟰', '𝟱', '𝟲', '𝟳', '𝟴', '𝟵'],
  double: ['𝟘', '𝟙', '𝟚', '𝟛', '𝟜', '𝟝', '𝟞', '𝟟', '𝟠', '𝟡'],
  fullwidth: ['０', '１', '２', '３', '４', '５', '６', '７', '８', '９'],
  circled: ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'],
  superscript: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'],
  subscript: ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'],
};

const CLOCK_FULL = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'];
const CLOCK_HALF = ['🕧', '🕜', '🕝', '🕞', '🕟', '🕠', '🕡', '🕢', '🕣', '🕤', '🕥', '🕦'];
const MONTHS_UZ = [
  '', 'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

const DEFAULT_CLOCK: UserbotClockConfig = {
  firstName: 'Ismingiz',
  lastName: '',
  bioBase: '',
  timeZone: 'Asia/Tashkent',
  fontId: 'bold',
  placement: 'suffix',
  separator: ' | ',
  includeAnalogEmoji: true,
  autoBioEnabled: false,
  autoBioIncludeDate: true,
  countdownLabel: '',
  countdownDate: '',
  alwaysOnline: false,
};

const DEFAULT_AUTO_REPLY: UserbotAutoReplyConfig = {
  enabled: false,
  message: 'Assalomu alaykum! Hozir bandman, xabaringizni ko‘rib tez orada javob beraman.',
  cooldownMinutes: 60,
  ignoreGroups: true,
  ignoreBots: true,
  onlyOffHours: false,
  workStartHour: 9,
  workEndHour: 19,
  rules: [],
};

const pendingLogins = new Map<string, PendingLogin>();
const activeUserbots = new Map<string, ActiveUserbot>();
const sendCodeHits = new Map<string, number[]>();

function getTgApiCredentials(): { apiId: number; apiHash: string } | null {
  const rawId = String(process.env.TG_API_ID || '').trim();
  const rawHash = String(process.env.TG_API_HASH || '').trim();
  const apiId = Number(rawId);
  if (!Number.isInteger(apiId) || apiId <= 0 || rawHash.length < 16) {
    return null;
  }
  return { apiId, apiHash: rawHash };
}

function maskPhone(phone: string): string {
  const clean = phone.replace(/[^\d+]/g, '');
  if (clean.length < 7) return '***';
  return `${clean.slice(0, 4)} *** ** ${clean.slice(-2)}`;
}

function sanitizeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Xatolik');
  if (/PHONE_NUMBER_INVALID/i.test(msg)) return 'Telefon raqam noto‘g‘ri formatda (+998901234567).';
  if (/PHONE_CODE_INVALID/i.test(msg)) return 'Kiritilgan SMS/Telegram kod noto‘g‘ri.';
  if (/PHONE_CODE_EXPIRED/i.test(msg)) return 'Tasdiqlash kodi muddati tugadi. Qaytadan kod oling.';
  if (/PASSWORD_HASH_INVALID/i.test(msg)) return '2FA bulutli parol noto‘g‘ri.';
  if (/FLOOD_WAIT_(\d+)/i.test(msg)) {
    const m = msg.match(/FLOOD_WAIT_(\d+)/i);
    return `Telegram cheklovi: ${m ? m[1] : '60'} soniyadan keyin urinib ko‘ring.`;
  }
  if (/SESSION_PASSWORD_NEEDED/i.test(msg)) return '2FA parol talab qilinadi.';
  if (/API_ID_INVALID/i.test(msg)) return 'Serverdagi TG_API_ID yoki TG_API_HASH noto‘g‘ri sozlangan.';
  if (/PHONE_NUMBER_BANNED/i.test(msg)) return 'Bu telefon raqam Telegram tomonidan cheklangan.';
  return msg
    .replace(/\d{6,12}:[A-Za-z0-9_-]{20,}/g, '[REDACTED]')
    .replace(/[a-f0-9]{32}/gi, '[REDACTED]')
    .slice(0, 180);
}

function safeClockConfig(input: unknown, fallbackName = 'Ismingiz'): UserbotClockConfig {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const fontId = typeof o.fontId === 'string' && DIGIT_MAPS[o.fontId] ? o.fontId : 'bold';
  const placement =
    o.placement === 'prefix' || o.placement === 'lastname' || o.placement === 'bio'
      ? o.placement
      : 'suffix';
  const timeZone = typeof o.timeZone === 'string' && /^[A-Za-z_]+\/[A-Za-z_]+$/.test(o.timeZone)
    ? o.timeZone
    : 'Asia/Tashkent';
  const countdownDate =
    typeof o.countdownDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.countdownDate)
      ? o.countdownDate
      : '';
  return {
    firstName: String(o.firstName ?? fallbackName).trim().slice(0, 40) || fallbackName,
    lastName: String(o.lastName ?? '').trim().slice(0, 40),
    bioBase: String(o.bioBase ?? '').trim().slice(0, 60),
    timeZone,
    fontId,
    placement,
    separator: String(o.separator ?? ' | ').slice(0, 8),
    includeAnalogEmoji: Boolean(o.includeAnalogEmoji ?? true),
    autoBioEnabled: Boolean(o.autoBioEnabled ?? false),
    autoBioIncludeDate: Boolean(o.autoBioIncludeDate ?? true),
    countdownLabel: String(o.countdownLabel ?? '').trim().slice(0, 28),
    countdownDate,
    alwaysOnline: Boolean(o.alwaysOnline ?? false),
  };
}

function safeAutoReplyConfig(input: unknown): UserbotAutoReplyConfig {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rawRules = Array.isArray(o.rules) ? o.rules.slice(0, 20) : [];
  const rules: UserbotKeywordRule[] = rawRules
    .map((r, idx) => {
      const ro = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
      return {
        id: String(ro.id || `rule-${idx}`).slice(0, 40),
        keyword: String(ro.keyword || '').trim().slice(0, 40),
        reply: String(ro.reply || '').trim().slice(0, 600),
        enabled: Boolean(ro.enabled ?? true),
      };
    })
    .filter((r) => r.keyword.length > 0 && r.reply.length > 0);
  const cooldown = Number(o.cooldownMinutes);
  const workStart = Number(o.workStartHour);
  const workEnd = Number(o.workEndHour);
  return {
    enabled: Boolean(o.enabled ?? false),
    message: String(o.message ?? DEFAULT_AUTO_REPLY.message).trim().slice(0, 800),
    cooldownMinutes: Number.isFinite(cooldown) ? Math.min(1440, Math.max(0, Math.round(cooldown))) : 0,
    ignoreGroups: Boolean(o.ignoreGroups ?? true),
    ignoreBots: Boolean(o.ignoreBots ?? true),
    onlyOffHours: Boolean(o.onlyOffHours ?? false),
    workStartHour: Number.isFinite(workStart) ? Math.min(23, Math.max(0, Math.round(workStart))) : 9,
    workEndHour: Number.isFinite(workEnd) ? Math.min(23, Math.max(0, Math.round(workEnd))) : 19,
    rules,
  };
}

function getZonedNow(timeZone: string) {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    const hour = Number(get('hour') === '24' ? '00' : get('hour'));
    const minute = Number(get('minute'));
    const year = Number(get('year'));
    const month = Number(get('month'));
    const day = Number(get('day'));
    return {
      year,
      month,
      day,
      hour,
      minute,
      hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      stamp: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    };
  } catch {
    const hour = now.getHours();
    const minute = now.getMinutes();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const year = now.getFullYear();
    return {
      year,
      month,
      day,
      hour,
      minute,
      hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      stamp: `${year}-${month}-${day} ${hour}:${minute}`,
    };
  }
}

function stylizeClock(text: string, fontId: string): string {
  const map = DIGIT_MAPS[fontId] || DIGIT_MAPS.normal;
  if (fontId === 'normal') return text;
  return text.replace(/[0-9]/g, (ch) => map[Number(ch)] ?? ch);
}

function buildProfilePayload(cfg: UserbotClockConfig) {
  const now = getZonedNow(cfg.timeZone);
  const styled = stylizeClock(now.hhmm, cfg.fontId);
  const idx = now.hour % 12;
  const emoji = cfg.includeAnalogEmoji ? `${now.minute >= 30 ? CLOCK_HALF[idx] : CLOCK_FULL[idx]} ` : '';
  const token = `${emoji}${styled}`;

  let firstName = cfg.firstName || 'Ismingiz';
  let lastName = cfg.lastName || '';
  if (cfg.placement === 'suffix') {
    firstName = `${firstName}${cfg.separator}${token}`;
  } else if (cfg.placement === 'prefix') {
    firstName = `${token}${cfg.separator}${firstName}`;
  } else if (cfg.placement === 'lastname') {
    lastName = lastName ? `${lastName}${cfg.separator}${token}` : token;
  }

  const bioParts: string[] = [];
  if (cfg.bioBase) bioParts.push(cfg.bioBase);
  if (cfg.placement === 'bio') bioParts.push(`🕒 ${styled}`);
  if (cfg.autoBioEnabled || cfg.placement === 'bio') {
    if (cfg.autoBioIncludeDate) {
      bioParts.push(`${now.day}-${MONTHS_UZ[now.month] || ''}`);
    }
    if (cfg.countdownLabel && cfg.countdownDate) {
      const target = new Date(`${cfg.countdownDate}T00:00:00Z`).getTime();
      const current = Date.UTC(now.year, now.month - 1, now.day);
      if (Number.isFinite(target)) {
        const days = Math.max(0, Math.ceil((target - current) / (1000 * 60 * 60 * 24)));
        bioParts.push(`${cfg.countdownLabel}: ${days} kun`);
      }
    }
  }

  return {
    stamp: now.stamp,
    firstName: firstName.slice(0, 64),
    lastName: lastName.slice(0, 64),
    about: bioParts.join(' · ').slice(0, 70),
    shouldUpdateBio: cfg.autoBioEnabled || cfg.placement === 'bio',
  };
}

async function applyClockUpdate(ub: ActiveUserbot, force = false): Promise<boolean> {
  if (!ub.clockActive && !force) return false;
  const clockCheck = await hasUserbotFeature(ub.userId, 'live_clock');
  if (!clockCheck.ok) {
    ub.clockActive = false;
    ub.lastError = `Jonli soat «${clockCheck.ent.planName}» tarifida yo‘q. Tarifni yangilang.`;
    return false;
  }
  const payload = buildProfilePayload(ub.clockConfig);
  if (!force && payload.stamp === ub.lastClockStamp) return false;
  try {
    await ub.client.invoke(
      new Api.account.UpdateProfile({
        firstName: payload.firstName,
        lastName: payload.lastName,
        ...(payload.shouldUpdateBio ? { about: payload.about } : {}),
      }),
    );
    if (ub.clockConfig.alwaysOnline) {
      await ub.client.invoke(new Api.account.UpdateStatus({ offline: false }));
    }
    ub.lastClockStamp = payload.stamp;
    ub.lastClockUpdateAtMs = Date.now();
    ub.clockUpdateCount += 1;
    ub.lastError = '';
    return true;
  } catch (err) {
    ub.lastError = sanitizeError(err);
    return false;
  }
}

async function cleanupPending(sessionKey: string) {
  const pending = pendingLogins.get(sessionKey);
  if (!pending) return;
  pendingLogins.delete(sessionKey);
  try {
    await pending.client.disconnect();
  } catch {
    // Ignore disconnect errors
  }
}

async function stopActiveUserbot(sessionKey: string, logOut = true) {
  const ub = activeUserbots.get(sessionKey);
  if (!ub) return;
  for (const [k, v] of activeUserbots.entries()) {
    if (v === ub || k === sessionKey) activeUserbots.delete(k);
  }
  if (ub.clockTimer) {
    clearInterval(ub.clockTimer);
    ub.clockTimer = null;
  }
  try {
    ub.client.removeEventHandler(ub.eventHandler, new NewMessage({ incoming: true }));
  } catch {
    // Ignore
  }
  try {
    if (logOut) {
      await ub.client.invoke(new Api.auth.LogOut());
    }
  } catch {
    // Ignore logout errors
  }
  try {
    await ub.client.disconnect();
  } catch {
    // Ignore disconnect errors
  }
}

function isWithinWorkHours(timeZone: string, startHour: number, endHour: number): boolean {
  const { hour } = getZonedNow(timeZone);
  if (startHour <= endHour) {
    return hour >= startHour && hour < endHour;
  }
  return hour >= startHour || hour < endHour;
}

async function activateUserbot(
  ownerSession: string,
  phone: string,
  client: TelegramClient,
  clockConfigInput: unknown,
  autoReplyConfigInput: unknown,
) {
  await stopActiveUserbot(ownerSession, false);
  const me = (await client.getMe()) as Api.User;
  const firstName = String(me.firstName || 'Foydalanuvchi');
  const username = String(me.username || '');
  const userId = String(me.id || '');
  const clockConfig = safeClockConfig(clockConfigInput, firstName);
  const autoReplyConfig = safeAutoReplyConfig(autoReplyConfigInput);

  const initialClockAllowed = (await hasUserbotFeature(userId, 'live_clock')).ok;
  const initialAutoReplyAllowed = (await hasUserbotFeature(userId, 'personal_autoreply')).ok;
  if (!initialAutoReplyAllowed) {
    autoReplyConfig.enabled = false;
  }

  const ub: ActiveUserbot = {
    ownerSession,
    phoneMasked: maskPhone(phone),
    userId,
    username,
    accountFirstName: firstName,
    client,
    clockActive: initialClockAllowed,
    clockConfig,
    autoReplyConfig,
    aiConfig: { ...DEFAULT_AI_PERSONA },
    aiApiKey: '',
    aiHistory: new Map(),
    aiReplyCount: 0,
    aiLastError: '',
    clockTimer: null,
    lastClockStamp: '',
    lastClockUpdateAtMs: 0,
    clockUpdateCount: 0,
    autoReplyCount: 0,
    lastError: '',
    cooldowns: new Map(),
    recentReplies: [],
    startedAtMs: Date.now(),
    eventHandler: async (event: NewMessageEvent) => {
      try {
        if (!ub.autoReplyConfig.enabled && !ub.aiConfig.enabled) return;
        const msg = event.message;
        if (!msg || msg.out) return;
        if (ub.autoReplyConfig.ignoreGroups && !event.isPrivate) return;
        const sender = (await msg.getSender()) as Api.User | Api.Channel | undefined;
        if (!sender) return;
        if ('bot' in sender && ub.autoReplyConfig.ignoreBots && sender.bot) return;
        if ('className' in sender && sender.className === 'Channel') return;
        if (String(sender.id) === ub.userId) return;

        if (ub.autoReplyConfig.onlyOffHours) {
          if (isWithinWorkHours(ub.clockConfig.timeZone, ub.autoReplyConfig.workStartHour, ub.autoReplyConfig.workEndHour)) {
            return;
          }
        }

        const rawText = String(msg.message || '').trim();
        const text = rawText.toLowerCase();
        const matchedRule = ub.autoReplyConfig.rules.find(
          (r) => r.enabled && r.keyword && text.includes(r.keyword.toLowerCase()),
        );

        const senderKey = String(sender.id);
        const senderName =
          'firstName' in sender && sender.firstName
            ? String(sender.firstName).slice(0, 32)
            : 'Foydalanuvchi';
        const nowMs = Date.now();
        const isOwner = isAdminTelegramId(ub.userId);
        const ent = isOwner ? null : await getCachedEntitlements(ub.userId);
        const canPersonalReply = isOwner || Boolean(ent?.features.includes('personal_autoreply'));
        const canOwnAi = isOwner || Boolean(ent?.features.includes('ai_autoreply'));
        const canPlatformAi = isOwner || Boolean(ent?.features.includes('platform_ai'));
        const hasOwnAiKey = Boolean(ub.aiApiKey);
        const aiActive = Boolean(ub.aiConfig.enabled) && (hasOwnAiKey ? canOwnAi : canPlatformAi);
        const staticAllowed = Boolean(ub.autoReplyConfig.enabled) && canPersonalReply;
        if (!staticAllowed && !aiActive) return;
        const cooldownMs = ub.autoReplyConfig.cooldownMinutes * 60 * 1000;
        const lastSent = ub.cooldowns.get(senderKey) || 0;
        const antiLoopMs = 2_000; // Prevents infinite ping-pong with other auto-responders while staying instant

        // Continuous mode (cooldownMinutes === 0) replies to every message with only a 2s anti-loop burst guard.
        if (cooldownMs === 0) {
          if (nowMs - lastSent < antiLoopMs) return;
        } else if (matchedRule) {
          if (nowMs - lastSent < Math.min(cooldownMs, 10 * 1000)) return;
        } else if (aiActive) {
          if (nowMs - lastSent < Math.min(cooldownMs, 6 * 1000)) return;
        } else if (nowMs - lastSent < cooldownMs) {
          return;
        }

        let replyText = '';
        let matchedLabel = 'Asosiy xabar';

        if (matchedRule && staticAllowed) {
          replyText = matchedRule.reply;
          matchedLabel = matchedRule.keyword;
        } else if (aiActive && rawText) {
          let activeApiKey = hasOwnAiKey && canOwnAi ? ub.aiApiKey : '';
          let activeCfg = ub.aiConfig;
          let usingPlatformAi = false;

          if (!activeApiKey && canPlatformAi) {
            const poolRes = await resolvePlatformAiForUser(ub.userId, {
              isOwnerAdmin: isOwner,
            });
            if (poolRes.ok) {
              activeApiKey = poolRes.apiKey;
              activeCfg = {
                ...ub.aiConfig,
                provider: poolRes.provider,
                model: poolRes.model,
                customBaseUrl: poolRes.customBaseUrl,
              };
              usingPlatformAi = true;
            } else {
              ub.aiLastError = poolRes.error;
            }
          }

          if (activeApiKey) {
            const hist = ub.aiHistory.get(senderKey) || [];
            const aiRes = await generateAiReply({
              apiKey: activeApiKey,
              config: activeCfg,
              ownerName: ub.accountFirstName,
              senderName,
              incomingText: rawText,
              history: hist,
            });
            if (aiRes.ok) {
              replyText = aiRes.text;
              matchedLabel = usingPlatformAi
                ? `Admin AI (${aiRes.provider})`
                : `AI (${aiRes.provider})`;
              ub.aiReplyCount += 1;
              ub.aiLastError = '';
              if (usingPlatformAi) {
                void recordPlatformAiUsage(ub.userId);
              }
              const nextHist: AiChatTurn[] = [
                ...hist,
                { role: 'user' as const, text: rawText.slice(0, 500) },
                { role: 'assistant' as const, text: aiRes.text.slice(0, 500) },
              ].slice(-6);
              ub.aiHistory.set(senderKey, nextHist);
              if (ub.aiHistory.size > 400) {
                const oldest = ub.aiHistory.keys().next().value;
                if (oldest) ub.aiHistory.delete(oldest);
              }
            } else {
              ub.aiLastError = aiRes.error;
              if (usingPlatformAi) {
                void recordPlatformAiUsage(ub.userId, aiRes.error);
              }
              if (ub.aiConfig.fallbackToStatic && staticAllowed) {
                replyText = ub.autoReplyConfig.message;
                matchedLabel = 'Asosiy (AI zaxira)';
              }
            }
          } else if (ub.aiConfig.fallbackToStatic && staticAllowed) {
            replyText = ub.autoReplyConfig.message;
            matchedLabel = 'Asosiy (AI zaxira)';
          }
        } else if (staticAllowed) {
          replyText = ub.autoReplyConfig.message;
        }

        if (!replyText) return;

        await msg.reply({ message: replyText });
        ub.cooldowns.set(senderKey, nowMs);
        if (ub.cooldowns.size > 1000) {
          const oldestKey = ub.cooldowns.keys().next().value;
          if (oldestKey) ub.cooldowns.delete(oldestKey);
        }
        ub.autoReplyCount += 1;
        ub.recentReplies.unshift({
          id: crypto.randomUUID().slice(0, 8),
          senderName,
          matchedRule: matchedLabel,
          repliedAtMs: nowMs,
        });
        if (ub.recentReplies.length > 20) ub.recentReplies.length = 20;
      } catch (err) {
        ub.lastError = sanitizeError(err);
      }
    },
  };

  client.addEventHandler(ub.eventHandler, new NewMessage({ incoming: true }));
  // Bind authenticated userbots strictly to permanent Telegram ID (never leave raw browser sid aliases!)
  if (ub.userId) {
    const permanentKey = `tg_${ub.userId}`;
    activeUserbots.delete(ownerSession);
    if (ownerSession !== permanentKey) {
      const prevTemp = activeUserbots.get(ownerSession);
      if (prevTemp && prevTemp.userId === ub.userId) activeUserbots.delete(ownerSession);
    }
    ub.ownerSession = permanentKey;
    activeUserbots.set(permanentKey, ub);
  } else {
    activeUserbots.set(ownerSession, ub);
  }

  // Immediately run first clock sync & keep ticking every 20 seconds (only updates when minute changes)
  void applyClockUpdate(ub, true);
  ub.clockTimer = setInterval(() => {
    void applyClockUpdate(ub, false);
  }, 20_000);

  // Persist encrypted StringSession & configs so service survives Mini App close & server restarts
  await persistActiveUserbot(ub);

  return ub;
}

async function persistActiveUserbot(ub: ActiveUserbot) {
  try {
    const rawSession = (ub.client.session as StringSession).save();
    if (typeof rawSession !== 'string' || !rawSession) return;
    const encSession = await encryptSecret(rawSession);
    const aiApiKeyEnc = ub.aiApiKey ? await encryptSecret(ub.aiApiKey) : '';
    const storageKey = ub.userId ? `tg_${ub.userId}` : ub.ownerSession;
    await saveLiveSession({
      sessionKey: `ub:${storageKey}`,
      ownerSession: storageKey,
      kind: 'userbot',
      payload: {
        encSession,
        aiApiKeyEnc,
        phoneMasked: ub.phoneMasked,
        userId: ub.userId,
        username: ub.username,
        accountFirstName: ub.accountFirstName,
        clockActive: ub.clockActive,
        clockConfig: ub.clockConfig,
        autoReplyConfig: ub.autoReplyConfig,
        aiConfig: ub.aiConfig,
      },
      updatedAtMs: Date.now(),
    });
  } catch (err) {
    console.warn('Userbot persist warning:', sanitizeError(err));
  }
}

export async function restorePersistedUserbots(): Promise<number> {
  const creds = getTgApiCredentials();
  if (!creds) return 0;
  let restored = 0;
  try {
    const rows = await listLiveSessionsByKind('userbot', MAX_ACTIVE_USERBOTS);
    for (const row of rows) {
      const storageKey = row.ownerSession || row.sessionKey.replace(/^ub:/, '');
      if (activeUserbots.has(storageKey)) continue;
      const enc = typeof row.payload?.encSession === 'string' ? row.payload.encSession : '';
      if (!enc) continue;
      const plainSession = await decryptSecret(enc);
      if (!plainSession) continue;
      try {
        const client = new TelegramClient(new StringSession(plainSession), creds.apiId, creds.apiHash, {
          connectionRetries: 2,
        });
        await client.connect();
        const me = (await client.getMe().catch(() => null)) as Api.User | null;
        if (!me) {
          await client.disconnect().catch(() => {});
          continue;
        }
        const phoneMasked = String(row.payload?.phoneMasked || '***');
        const ub = await activateUserbot(
          storageKey,
          phoneMasked,
          client,
          row.payload?.clockConfig,
          row.payload?.autoReplyConfig,
        );
        if (typeof row.payload?.clockActive === 'boolean') {
          ub.clockActive = row.payload.clockActive;
        }
        if (row.payload?.aiConfig) {
          ub.aiConfig = safeAiPersonaConfig(row.payload.aiConfig);
        }
        if (typeof row.payload?.aiApiKeyEnc === 'string' && row.payload.aiApiKeyEnc) {
          const decAiKey = await decryptSecret(row.payload.aiApiKeyEnc);
          if (decAiKey) {
            ub.aiApiKey = decAiKey;
            ub.aiConfig.apiKeyMasked = ub.aiConfig.apiKeyMasked || maskApiKey(decAiKey);
          }
        }
        // Index by permanent Telegram ID as well so reopening on any browser finds it instantly
        if (ub.userId) {
          activeUserbots.set(`tg_${ub.userId}`, ub);
        }
        restored += 1;
      } catch {
        // Skip invalid/expired sessions without breaking server boot
      }
    }
  } catch {
    // Ignore DB errors on boot
  }
  if (restored > 0) {
    console.log(`BotUsta: Restored ${restored} persisted userbot session(s).`);
  }
  return restored;
}

export function clearUserbotSessionAlias(sid: string): void {
  if (!sid) return;
  void cleanupPending(sid);
  // Only remove unowned browser-session aliases; NEVER stop a permanent tg_${userId} background service on web logout.
  for (const key of [sid, `sid_${sid}`]) {
    const candidate = activeUserbots.get(key);
    if (candidate) {
      activeUserbots.delete(key);
    }
  }
}

export function findUserbotStrict(ownerKey: string | null, fallbackSid?: string | null): ActiveUserbot | undefined {
  // Strictly isolated lookup: authenticated Telegram accounts ONLY match their own tg_<userId> entry!
  if (ownerKey && ownerKey.startsWith('tg_')) {
    const expectedId = ownerKey.slice(3);
    const ub = activeUserbots.get(ownerKey);
    if (ub && (!ub.userId || ub.userId === expectedId)) {
      return ub;
    }
    return undefined;
  }
  // Unauthenticated browser sessions may ONLY access unowned temporary entries (never another user's tg_<id> userbot).
  if (ownerKey) {
    const ub = activeUserbots.get(ownerKey);
    if (ub && !ub.userId && ub.ownerSession === ownerKey) return ub;
  }
  if (fallbackSid) {
    for (const k of [fallbackSid, `sid_${fallbackSid}`]) {
      const ub = activeUserbots.get(k);
      if (ub && !ub.userId && (ub.ownerSession === fallbackSid || ub.ownerSession === `sid_${fallbackSid}`)) {
        return ub;
      }
    }
  }
  return undefined;
}

function findUserbot(ownerKey: string | null, fallbackSid?: string | null): ActiveUserbot | undefined {
  return findUserbotStrict(ownerKey, fallbackSid);
}

function serializeStatus(ownerKey: string | null, fallbackSid?: string | null) {
  const configured = Boolean(getTgApiCredentials());
  const ub = findUserbot(ownerKey, fallbackSid);
  const pending = (fallbackSid && pendingLogins.get(fallbackSid)) || (ownerKey && pendingLogins.get(ownerKey)) || undefined;
  if (!ub) {
    return {
      ok: true,
      configured,
      connected: false,
      pendingPhone:
        pending && Date.now() - pending.createdAtMs < PENDING_TTL_MS
          ? maskPhone(pending.phone)
          : '',
    };
  }
  return {
    ok: true,
    configured,
    connected: true,
    persisted: true,
    pendingPhone: '',
    phoneMasked: ub.phoneMasked,
    accountFirstName: ub.accountFirstName,
    username: ub.username,
    clockActive: ub.clockActive,
    clockConfig: ub.clockConfig,
    autoReplyConfig: ub.autoReplyConfig,
    aiConfig: ub.aiConfig,
    aiConnected: Boolean(ub.aiApiKey),
    aiReplyCount: ub.aiReplyCount,
    aiLastError: ub.aiLastError,
    lastClockUpdateAtMs: ub.lastClockUpdateAtMs,
    clockUpdateCount: ub.clockUpdateCount,
    autoReplyCount: ub.autoReplyCount,
    recentReplies: ub.recentReplies.slice(0, 10),
    lastError: ub.lastError,
    startedAtMs: ub.startedAtMs,
  };
}

export function registerUserbotRoutes(
  app: Express,
  helpers: {
    getOrCreateSession: (req: Request, res: Response) => string;
    getSessionFromReq: (req: Request) => string | null;
    rotateSession?: (req: Request, res: Response) => string;
    getOwnerKey?: (req: Request) => string | null;
    verifySameOrigin: (req: Request) => boolean;
    onAuthenticated?: (
      sid: string,
      user: { id: string; firstName: string; username?: string; phoneMasked?: string },
    ) => void;
  },
) {
  // Periodic cleanup for expired pending logins
  setInterval(() => {
    const now = Date.now();
    for (const [sid, p] of pendingLogins.entries()) {
      if (now - p.createdAtMs > PENDING_TTL_MS) {
        void cleanupPending(sid);
      }
    }
  }, 60_000).unref();

  app.get('/api/userbot/status', (req, res) => {
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    res.json(serializeStatus(ownerKey, sid));
  });

  app.post('/api/userbot/send-code', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const creds = getTgApiCredentials();
    if (!creds) {
      res.status(503).json({
        ok: false,
        error: 'Serverda TG_API_ID va TG_API_HASH hali sozlanmagan. Secrets bo‘limiga qo‘shing.',
      });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    if (activeUserbots.size >= MAX_ACTIVE_USERBOTS && !findUserbot(ownerKey, sid)) {
      res.status(429).json({ ok: false, error: 'Serverda faol sessiyalar limiti to‘lgan. Keyinroq urinib ko‘ring.' });
      return;
    }

    const phone = String(req.body?.phone || '').replace(/[\s()-]/g, '');
    if (!/^\+\d{9,15}$/.test(phone)) {
      res.status(400).json({ ok: false, error: 'Telefon raqamni xalqaro formatda kiriting: +998901234567' });
      return;
    }

    const now = Date.now();
    const hits = (sendCodeHits.get(sid) || []).filter((t) => now - t < SEND_CODE_WINDOW_MS);
    if (hits.length >= SEND_CODE_MAX) {
      res.status(429).json({ ok: false, error: 'Juda ko‘p urinish. 10 daqiqadan keyin qayta urining.' });
      return;
    }
    hits.push(now);
    sendCodeHits.set(sid, hits);

    await cleanupPending(sid);
    try {
      const client = new TelegramClient(new StringSession(''), creds.apiId, creds.apiHash, {
        connectionRetries: 2,
      });
      await client.connect();
      const sent = await client.sendCode({ apiId: creds.apiId, apiHash: creds.apiHash }, phone);
      pendingLogins.set(sid, {
        ownerSession: sid,
        phone,
        phoneCodeHash: sent.phoneCodeHash,
        client,
        createdAtMs: Date.now(),
        attempts: 0,
      });
      res.json({ ok: true, phoneMasked: maskPhone(phone), isCodeViaApp: Boolean(sent.isCodeViaApp) });
    } catch (err) {
      res.status(400).json({ ok: false, error: sanitizeError(err) });
    }
  });

  app.post('/api/userbot/verify-code', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: 'Sessiya topilmadi. Avval kod so‘rang.' });
      return;
    }
    const pending = pendingLogins.get(sid);
    if (!pending || Date.now() - pending.createdAtMs > PENDING_TTL_MS) {
      await cleanupPending(sid);
      res.status(400).json({ ok: false, error: 'Kod muddati tugagan. Qaytadan telefon raqam kiriting.' });
      return;
    }
    if (pending.attempts >= VERIFY_MAX_ATTEMPTS) {
      await cleanupPending(sid);
      res.status(429).json({ ok: false, error: 'Juda ko‘p xato urinish. Qaytadan kod oling.' });
      return;
    }
    const code = String(req.body?.code || '').replace(/\D/g, '').slice(0, 8);
    if (code.length < 4) {
      res.status(400).json({ ok: false, error: 'Telegram yoki SMS orqali kelgan kodni kiriting.' });
      return;
    }
    pending.attempts += 1;

    try {
      await pending.client.invoke(
        new Api.auth.SignIn({
          phoneNumber: pending.phone,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode: code,
        }),
      );
      pendingLogins.delete(sid);
      const authSid = helpers.rotateSession ? helpers.rotateSession(req, res) : sid;
      const ub = await activateUserbot(authSid, pending.phone, pending.client, req.body?.clockConfig, req.body?.autoReplyConfig);
      if (req.body?.aiConfig) {
        ub.aiConfig = { ...safeAiPersonaConfig(req.body.aiConfig), apiKeyMasked: ub.aiConfig.apiKeyMasked };
      }
      if (ub.userId) {
        activeUserbots.delete(sid);
        activeUserbots.delete(authSid);
        activeUserbots.set(`tg_${ub.userId}`, ub);
        await deleteLiveSession(`ub:${sid}`).catch(() => {});
        await deleteLiveSession(`ub:${authSid}`).catch(() => {});
      }
      await persistActiveUserbot(ub);
      helpers.onAuthenticated?.(authSid, {
        id: ub.userId,
        firstName: ub.accountFirstName,
        username: ub.username || undefined,
        phoneMasked: ub.phoneMasked,
      });
      const nextOwnerKey = ub.userId ? `tg_${ub.userId}` : `sid_${authSid}`;
      res.json(serializeStatus(nextOwnerKey, authSid));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/SESSION_PASSWORD_NEEDED/i.test(msg)) {
        res.json({ ok: true, needPassword: true });
        return;
      }
      res.status(400).json({ ok: false, error: sanitizeError(err) });
    }
  });

  app.post('/api/userbot/verify-password', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: 'Sessiya topilmadi.' });
      return;
    }
    const pending = pendingLogins.get(sid);
    if (!pending || Date.now() - pending.createdAtMs > PENDING_TTL_MS) {
      await cleanupPending(sid);
      res.status(400).json({ ok: false, error: 'Sessiya muddati tugagan. Qaytadan boshlang.' });
      return;
    }
    if (pending.attempts >= VERIFY_MAX_ATTEMPTS) {
      await cleanupPending(sid);
      res.status(429).json({ ok: false, error: 'Juda ko‘p xato urinish. Qaytadan kod oling.' });
      return;
    }
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ ok: false, error: '2FA bulutli parolni kiriting.' });
      return;
    }
    pending.attempts += 1;

    try {
      const pwdInfo = await pending.client.invoke(new Api.account.GetPassword());
      const pwdCheck = await computeCheck(pwdInfo, password);
      await pending.client.invoke(new Api.auth.CheckPassword({ password: pwdCheck }));
      pendingLogins.delete(sid);
      const authSid = helpers.rotateSession ? helpers.rotateSession(req, res) : sid;
      const ub = await activateUserbot(authSid, pending.phone, pending.client, req.body?.clockConfig, req.body?.autoReplyConfig);
      if (req.body?.aiConfig) {
        ub.aiConfig = { ...safeAiPersonaConfig(req.body.aiConfig), apiKeyMasked: ub.aiConfig.apiKeyMasked };
      }
      if (ub.userId) {
        activeUserbots.delete(sid);
        activeUserbots.delete(authSid);
        activeUserbots.set(`tg_${ub.userId}`, ub);
        await deleteLiveSession(`ub:${sid}`).catch(() => {});
        await deleteLiveSession(`ub:${authSid}`).catch(() => {});
      }
      await persistActiveUserbot(ub);
      helpers.onAuthenticated?.(authSid, {
        id: ub.userId,
        firstName: ub.accountFirstName,
        username: ub.username || undefined,
        phoneMasked: ub.phoneMasked,
      });
      const nextOwnerKey = ub.userId ? `tg_${ub.userId}` : `sid_${authSid}`;
      res.json(serializeStatus(nextOwnerKey, authSid));
    } catch (err) {
      res.status(400).json({ ok: false, error: sanitizeError(err) });
    }
  });

  app.post('/api/userbot/config', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(404).json({ ok: false, error: 'Shaxsiy akkaunt hali ulanmagan.' });
      return;
    }
    if (req.body?.clockActive === true) {
      const check = await hasUserbotFeature(ub.userId, 'live_clock');
      if (!check.ok) {
        res.status(403).json({
          ok: false,
          errorCode: 'plan_feature_required',
          feature: 'live_clock',
          error: `Jonli soat «${check.ent.planName}» tarifida yo‘q. Profil Plus, Pro yoki VIP tarifini ulang.`,
        });
        return;
      }
      ub.clockActive = true;
    } else if (req.body?.clockActive === false) {
      ub.clockActive = false;
    }
    if (req.body?.clockConfig) {
      ub.clockConfig = safeClockConfig(req.body.clockConfig, ub.accountFirstName);
    }
    if (req.body?.autoReplyConfig) {
      const nextAuto = safeAutoReplyConfig(req.body.autoReplyConfig);
      if (nextAuto.enabled) {
        const check = await hasUserbotFeature(ub.userId, 'personal_autoreply');
        if (!check.ok) {
          res.status(403).json({
            ok: false,
            errorCode: 'plan_feature_required',
            feature: 'personal_autoreply',
            error: `Shaxsiy avto-javob «${check.ent.planName}» tarifida yo‘q. Profil Plus, Pro yoki VIP tarifiga o‘ting.`,
          });
          return;
        }
      }
      ub.autoReplyConfig = nextAuto;
    }
    if (req.body?.aiConfig) {
      const nextAi = safeAiPersonaConfig(req.body.aiConfig);
      if (nextAi.provider === 'custom' && nextAi.customBaseUrl && !isSafeCustomHttpsUrl(nextAi.customBaseUrl)) {
        res.status(400).json({ ok: false, error: 'Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi.' });
        return;
      }
      const isPlatformMode = ub.aiConfig.apiKeyMasked === 'Admin AI API (Tarif)' && !ub.aiApiKey;
      if (nextAi.enabled) {
        const needed: PlanFeatureKey = isPlatformMode ? 'platform_ai' : 'ai_autoreply';
        const check = await hasUserbotFeature(ub.userId, needed);
        if (!check.ok) {
          res.status(403).json({
            ok: false,
            errorCode: 'plan_feature_required',
            feature: needed,
            error: `AI avto-javob «${check.ent.planName}» tarifida yo‘q. Tarifni yangilang.`,
          });
          return;
        }
      }
      ub.aiConfig = {
        ...nextAi,
        apiKeyMasked: isPlatformMode
          ? 'Admin AI API (Tarif)'
          : ub.aiApiKey
            ? ub.aiConfig.apiKeyMasked || maskApiKey(ub.aiApiKey)
            : '',
        enabled: Boolean((ub.aiApiKey || isPlatformMode) && nextAi.enabled),
      };
    }
    if (ub.clockActive) {
      await applyClockUpdate(ub, true);
    }
    await persistActiveUserbot(ub);
    res.json(serializeStatus(ownerKey, sid));
  });

  app.post('/api/userbot/sync-now', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(404).json({ ok: false, error: 'Shaxsiy akkaunt ulanmagan.' });
      return;
    }
    const check = await hasUserbotFeature(ub.userId, 'live_clock');
    if (!check.ok) {
      res.status(403).json({
        ok: false,
        errorCode: 'plan_feature_required',
        feature: 'live_clock',
        error: `Jonli soat «${check.ent.planName}» tarifida yo‘q. Profil Plus, Pro yoki VIP tarifini ulang.`,
      });
      return;
    }
    await applyClockUpdate(ub, true);
    res.json(serializeStatus(ownerKey, sid));
  });

  app.post('/api/userbot/disconnect', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (sid) {
      await cleanupPending(sid);
    }
    if (ownerKey && ownerKey !== sid) {
      await cleanupPending(ownerKey);
    }
    if (ub) {
      const permanentKey = ub.userId ? `tg_${ub.userId}` : ub.ownerSession;
      await stopActiveUserbot(permanentKey, req.body?.logOut !== false);
      await deleteLiveSession(`ub:${permanentKey}`).catch(() => {});
    }
    if (ownerKey && ownerKey.startsWith('sid_')) {
      await deleteLiveSession(`ub:${ownerKey}`).catch(() => {});
    }
    res.json(serializeStatus(ownerKey, sid));
  });

  // Rate limit map for automatic bot creation without opening @BotFather
  const createBotHits = new Map<string, number[]>();
  const CREATE_BOT_TOKEN_RE = /\b(\d{6,12}:[A-Za-z0-9_-]{30,50})\b/;

  const waitForBotFatherReply = async (
    client: TelegramClient,
    afterId: number,
    timeoutMs = 12_000,
  ): Promise<{ id: number; text: string } | null> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 700));
      const msgs = await client.getMessages('BotFather', { limit: 4 });
      for (const m of msgs) {
        if (!m.out && typeof m.id === 'number' && m.id > afterId && m.message) {
          return { id: m.id, text: String(m.message) };
        }
      }
    }
    return null;
  };

  const getLatestBotFatherMsgId = async (client: TelegramClient): Promise<number> => {
    try {
      const msgs = await client.getMessages('BotFather', { limit: 1 });
      return msgs[0] && typeof msgs[0].id === 'number' ? msgs[0].id : 0;
    } catch {
      return 0;
    }
  };

  const sendBotFatherCommand = async (
    client: TelegramClient,
    text: string,
    timeoutMs = 12_000,
  ): Promise<{ id: number; text: string } | null> => {
    const beforeId = await getLatestBotFatherMsgId(client);
    await client.sendMessage('BotFather', { message: text });
    return waitForBotFatherReply(client, beforeId, timeoutMs);
  };

  app.post('/api/userbot/create-bot', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(401).json({
        ok: false,
        errorCode: 'not_connected',
        error: 'Avval shaxsiy Telegram akkauntingizni ulang (Telefon + SMS).',
      });
      return;
    }
    const rateKey = ownerKey || sid || 'anon';
    const uidForLimit = ub.userId || ownerKey || '';
    if (!isAdminTelegramId(uidForLimit)) {
      const [ent, ownedBots] = await Promise.all([
        getCachedEntitlements(uidForLimit),
        listFullBotsByOwner(`tg_${uidForLimit.replace(/^tg_/, '')}`),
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

    const rawName = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 64);
    if (rawName.length < 2) {
      res.status(400).json({ ok: false, error: 'Bot nomi kamida 2 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }

    let cleanUser = String(req.body?.username || '')
      .trim()
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleanUser.toLowerCase().endsWith('bot')) {
      cleanUser = `${cleanUser.slice(0, 28)}_bot`;
    }
    cleanUser = cleanUser.slice(0, 32);
    if (cleanUser.length < 5 || !/^[a-zA-Z][a-zA-Z0-9_]{3,30}bot$/i.test(cleanUser)) {
      res.status(400).json({
        ok: false,
        errorCode: 'invalid_username',
        error: 'Username harf bilan boshlanib, oxiri bot bilan tugashi kerak (masalan: baraka_uz_bot).',
      });
      return;
    }

    const now = Date.now();
    const hits = (createBotHits.get(rateKey) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (hits.length >= 5) {
      res.status(429).json({
        ok: false,
        errorCode: 'rate_limit',
        error: '10 daqiqa ichida juda ko‘p bot yaratishga urindingiz. Biroz kuting.',
      });
      return;
    }
    hits.push(now);
    createBotHits.set(rateKey, hits);

    const description = String(req.body?.description || '').trim().slice(0, 500);
    const about = String(req.body?.about || '').trim().slice(0, 120);

    try {
      // Clear any stale conversation with @BotFather first
      await ub.client.sendMessage('BotFather', { message: '/cancel' }).catch(() => {});
      await new Promise((r) => setTimeout(r, 350));

      const step1 = await sendBotFatherCommand(ub.client, '/newbot', 12_000);
      if (!step1) {
        res.status(504).json({ ok: false, error: 'Telegram (@BotFather) javob bermadi. Qaytadan urinib ko‘ring.' });
        return;
      }
      if (/too many bots|20 bots|can't create/i.test(step1.text)) {
        res.status(400).json({
          ok: false,
          errorCode: 'limit_reached',
          error: 'Telegram bitta akkauntda maksimal 20 ta bot yaratishga ruxsat beradi. Eskilaridan birini o‘chiring.',
        });
        return;
      }

      const step2 = await sendBotFatherCommand(ub.client, rawName, 12_000);
      if (!step2) {
        await ub.client.sendMessage('BotFather', { message: '/cancel' }).catch(() => {});
        res.status(504).json({ ok: false, error: 'Bot nomini yuborishda javob kechikdi. Qaytadan urining.' });
        return;
      }

      const step3 = await sendBotFatherCommand(ub.client, cleanUser, 14_000);
      if (!step3) {
        await ub.client.sendMessage('BotFather', { message: '/cancel' }).catch(() => {});
        res.status(504).json({ ok: false, error: 'Username yuborishda javob kechikdi. Qaytadan urining.' });
        return;
      }

      const tokenMatch = step3.text.match(CREATE_BOT_TOKEN_RE);
      if (!tokenMatch) {
        await ub.client.sendMessage('BotFather', { message: '/cancel' }).catch(() => {});
        if (/already taken|occupied/i.test(step3.text)) {
          res.status(409).json({
            ok: false,
            errorCode: 'username_taken',
            error: `@${cleanUser} allaqachon band. «Bo‘sh variant» tugmasini bosib qayta urining.`,
          });
          return;
        }
        if (/invalid|must end in/i.test(step3.text)) {
          res.status(400).json({
            ok: false,
            errorCode: 'invalid_username',
            error: 'Username formati noto‘g‘ri. Faqat lotin harflari, raqam va _ ishlating, oxiri _bot bo‘lsin.',
          });
          return;
        }
        if (/too many bots|20 bots|flood|try again/i.test(step3.text)) {
          res.status(429).json({
            ok: false,
            errorCode: 'limit_reached',
            error: 'Telegram cheklovi: hozircha yangi bot yaratib bo‘lmadi. Birozdan so‘ng qayta urining.',
          });
          return;
        }
        res.status(400).json({
          ok: false,
          errorCode: 'botfather_rejected',
          error: 'Telegram botni yarata olmadi. Boshqa username bilan qayta urining.',
        });
        return;
      }

      const newToken = tokenMatch[1];

      // Best-effort polish: set description and short bio via official Bot API
      if (description) {
        await fetch(`https://api.telegram.org/bot${newToken}/setMyDescription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description }),
        }).catch(() => {});
      }
      if (about) {
        await fetch(`https://api.telegram.org/bot${newToken}/setMyShortDescription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ short_description: about }),
        }).catch(() => {});
      }

      res.json({
        ok: true,
        name: rawName,
        username: cleanUser,
        token: newToken,
      });
    } catch (err) {
      await ub.client.sendMessage('BotFather', { message: '/cancel' }).catch(() => {});
      res.status(500).json({ ok: false, error: sanitizeError(err) });
    }
  });

  // -------------------------------------------------------------------------
  // Universal Multi-Provider AI Auto-Reply routes (BYOK — encrypted server-side)
  // -------------------------------------------------------------------------
  app.post('/api/userbot/ai/connect', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);

    const rawApiKey = String(req.body?.apiKey || '').trim();
    const usePlatformAi = Boolean(req.body?.usePlatformAi);
    const incomingAiCfg = safeAiPersonaConfig(req.body?.aiConfig);
    if (incomingAiCfg.provider === 'custom' && incomingAiCfg.customBaseUrl && !isSafeCustomHttpsUrl(incomingAiCfg.customBaseUrl)) {
      res.status(400).json({ ok: false, error: 'Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi.' });
      return;
    }

    // Platform AI mode: uses encrypted Admin AI Pool strictly for entitled plans (never stores key on userbot)
    if (usePlatformAi && !rawApiKey) {
      const uid = ub?.userId || ownerKey || '';
      const poolRes = await resolvePlatformAiForUser(uid, { isOwnerAdmin: isAdminTelegramId(uid) });
      if (!poolRes.ok) {
        res.status(403).json({ ok: false, error: poolRes.error });
        return;
      }
      const nextAiConfig: AiPersonaConfig = {
        ...incomingAiCfg,
        enabled: true,
        provider: poolRes.provider,
        model: poolRes.model,
        customBaseUrl: '',
        apiKeyMasked: 'Admin AI API (Tarif)',
      };
      if (ub) {
        ub.aiApiKey = ''; // Clear own key so runtime uses Admin AI Pool
        ub.aiConfig = nextAiConfig;
        ub.aiLastError = '';
        ub.aiHistory.clear();
        await persistActiveUserbot(ub);
      }
      res.json({
        ok: true,
        connected: Boolean(ub),
        aiConnected: true,
        usingPlatformAi: true,
        provider: poolRes.provider,
        model: poolRes.model,
        apiKeyMasked: 'Admin AI API (Tarif)',
        aiConfig: nextAiConfig,
        ...(ub ? serializeStatus(ownerKey, sid) : {}),
      });
      return;
    }

    // Own API key mode requires `ai_autoreply` feature in user's plan (bypassed for owner)
    const ownUid = ub?.userId || ownerKey || '';
    const ownAiCheck = await hasUserbotFeature(ownUid, 'ai_autoreply');
    if (!ownAiCheck.ok) {
      res.status(403).json({
        ok: false,
        errorCode: 'plan_feature_required',
        feature: 'ai_autoreply',
        error: `Shaxsiy AI avto-javob «${ownAiCheck.ent.planName}» tarifida yo‘q. AI Yordamchi, Pro yoki VIP tarifiga o‘ting.`,
      });
      return;
    }

    // If user leaves apiKey empty while already connected, just update persona config
    const keyToUse = rawApiKey || ub?.aiApiKey || '';
    if (!keyToUse) {
      res.status(400).json({ ok: false, error: 'Iltimos, AI API kalitini kiriting yoki tarifingizdagi Admin AI API ni tanlang.' });
      return;
    }

    const testRes = await testAiConnection({
      apiKey: keyToUse,
      config: incomingAiCfg,
      ownerName: ub?.accountFirstName || 'Egasi',
    });
    if (!testRes.ok) {
      res.status(400).json({ ok: false, error: testRes.error });
      return;
    }

    const nextAiConfig: AiPersonaConfig = {
      ...incomingAiCfg,
      enabled: true,
      provider: testRes.provider,
      model: testRes.model,
      apiKeyMasked: testRes.apiKeyMasked,
    };

    if (ub) {
      ub.aiApiKey = keyToUse;
      ub.aiConfig = nextAiConfig;
      ub.aiLastError = '';
      ub.aiHistory.clear();
      await persistActiveUserbot(ub);
    }

    res.json({
      ok: true,
      connected: Boolean(ub),
      aiConnected: true,
      provider: testRes.provider,
      model: testRes.model,
      usedFallback: testRes.usedFallback,
      latencyMs: testRes.latencyMs,
      apiKeyMasked: testRes.apiKeyMasked,
      testReply: testRes.reply,
      aiConfig: nextAiConfig,
      ...(ub ? serializeStatus(ownerKey, sid) : {}),
    });
  });

  app.post('/api/userbot/ai/models', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    const rawApiKey = String(req.body?.apiKey || '').trim() || ub?.aiApiKey || '';
    const aiCfg = safeAiPersonaConfig(req.body?.aiConfig || ub?.aiConfig);
    if (aiCfg.provider === 'custom' && aiCfg.customBaseUrl && !isSafeCustomHttpsUrl(aiCfg.customBaseUrl)) {
      res.status(400).json({ ok: false, error: 'Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi.' });
      return;
    }
    if (!rawApiKey) {
      res.status(400).json({ ok: false, error: 'Modellarni yuklash uchun avval API kalitni kiriting.' });
      return;
    }
    const listRes = await fetchProviderModels({
      apiKey: rawApiKey,
      provider: aiCfg.provider,
      customBaseUrl: aiCfg.customBaseUrl,
    });
    if (!listRes.ok) {
      res.status(400).json({ ok: false, error: listRes.error });
      return;
    }
    res.json({
      ok: true,
      provider: listRes.provider,
      models: listRes.models,
      live: listRes.live,
    });
  });

  app.post('/api/userbot/ai/test', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);

    let rawApiKey = String(req.body?.apiKey || '').trim() || ub?.aiApiKey || '';
    const message = String(req.body?.message || 'Assalomu alaykum!').trim().slice(0, 800);
    let aiCfg = safeAiPersonaConfig(req.body?.aiConfig || ub?.aiConfig);
    let usingPlatformAi = false;

    if (!rawApiKey) {
      const uid = ub?.userId || ownerKey || '';
      const poolRes = await resolvePlatformAiForUser(uid, { isOwnerAdmin: isAdminTelegramId(uid) });
      if (!poolRes.ok) {
        res.status(400).json({ ok: false, error: poolRes.error || 'Sinov uchun avval AI API kalitini ulang.' });
        return;
      }
      rawApiKey = poolRes.apiKey;
      aiCfg = {
        ...aiCfg,
        provider: poolRes.provider,
        model: poolRes.model,
        customBaseUrl: poolRes.customBaseUrl,
      };
      usingPlatformAi = true;
    }

    const reply = await generateAiReply({
      apiKey: rawApiKey,
      config: aiCfg,
      ownerName: ub?.accountFirstName || 'Profil egasi',
      senderName: 'Mijoz',
      incomingText: message,
    });
    if (!reply.ok) {
      if (usingPlatformAi) void recordPlatformAiUsage(ub?.userId || ownerKey, reply.error);
      res.status(400).json({ ok: false, error: reply.error });
      return;
    }
    if (usingPlatformAi) void recordPlatformAiUsage(ub?.userId || ownerKey);
    res.json({
      ok: true,
      reply: reply.text,
      provider: reply.provider,
      model: reply.model,
      usedFallback: reply.usedFallback,
      latencyMs: reply.latencyMs,
    });
  });

  app.post('/api/userbot/ai/disconnect', async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'So‘rov manbasi ruxsat etilmagan.' });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (ub) {
      ub.aiApiKey = '';
      ub.aiConfig = { ...ub.aiConfig, enabled: false, apiKeyMasked: '' };
      ub.aiHistory.clear();
      ub.aiLastError = '';
      await persistActiveUserbot(ub);
    }
    res.json(serializeStatus(ownerKey, sid));
  });
}
