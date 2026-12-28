import type { AiPersonaConfig, AiProviderId } from '../data/aiAutoReply';
import type { ClockConfig, PersonalAutoReplyConfig } from '../data/telegramServices';

export interface UserbotReplyLog {
  id: string;
  senderName: string;
  matchedRule: string;
  repliedAtMs: number;
}

export interface UserbotStatusResponse {
  ok: boolean;
  configured: boolean;
  connected: boolean;
  persisted?: boolean;
  pendingPhone?: string;
  phoneMasked?: string;
  accountFirstName?: string;
  username?: string;
  clockActive?: boolean;
  clockConfig?: ClockConfig;
  autoReplyConfig?: PersonalAutoReplyConfig;
  aiConfig?: AiPersonaConfig;
  aiConnected?: boolean;
  aiReplyCount?: number;
  aiLastError?: string;
  lastClockUpdateAtMs?: number;
  clockUpdateCount?: number;
  autoReplyCount?: number;
  recentReplies?: UserbotReplyLog[];
  lastError?: string;
  startedAtMs?: number;
  needPassword?: boolean;
  isCodeViaApp?: boolean;
  provider?: AiProviderId;
  model?: string;
  models?: string[];
  live?: boolean;
  usedFallback?: boolean;
  latencyMs?: number;
  apiKeyMasked?: string;
  testReply?: string;
  reply?: string;
  error?: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'BotUsta',
};

async function reqJson(url: string, init?: RequestInit): Promise<UserbotStatusResponse> {
  const res = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: {
      ...JSON_HEADERS,
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as UserbotStatusResponse;
  if (!res.ok) {
    throw new Error(data.error || `Xatolik (${res.status})`);
  }
  return data;
}

export function fetchUserbotStatus(): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/status');
}

export function sendUserbotCode(phone: string): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/send-code', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export function verifyUserbotCode(
  code: string,
  clockConfig: ClockConfig,
  autoReplyConfig: PersonalAutoReplyConfig,
  aiConfig?: AiPersonaConfig,
): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/verify-code', {
    method: 'POST',
    body: JSON.stringify({ code, clockConfig, autoReplyConfig, aiConfig }),
  });
}

export function verifyUserbotPassword(
  password: string,
  clockConfig: ClockConfig,
  autoReplyConfig: PersonalAutoReplyConfig,
  aiConfig?: AiPersonaConfig,
): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/verify-password', {
    method: 'POST',
    body: JSON.stringify({ password, clockConfig, autoReplyConfig, aiConfig }),
  });
}

export function updateUserbotConfig(payload: {
  clockActive?: boolean;
  clockConfig?: ClockConfig;
  autoReplyConfig?: PersonalAutoReplyConfig;
  aiConfig?: AiPersonaConfig;
}): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/config', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function syncUserbotNow(): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/sync-now', { method: 'POST', body: '{}' });
}

export function disconnectUserbot(logOut = true): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/disconnect', {
    method: 'POST',
    body: JSON.stringify({ logOut }),
  });
}

export function connectUserbotAi(
  apiKey: string,
  aiConfig: AiPersonaConfig,
  usePlatformAi?: boolean,
): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/ai/connect', {
    method: 'POST',
    body: JSON.stringify({ apiKey, aiConfig, usePlatformAi: Boolean(usePlatformAi) }),
  });
}

export function testUserbotAi(
  message: string,
  aiConfig: AiPersonaConfig,
  apiKey?: string,
): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/ai/test', {
    method: 'POST',
    body: JSON.stringify({ message, aiConfig, apiKey: apiKey || undefined }),
  });
}

export function fetchUserbotAiModels(
  aiConfig: AiPersonaConfig,
  apiKey?: string,
): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/ai/models', {
    method: 'POST',
    body: JSON.stringify({ aiConfig, apiKey: apiKey || undefined }),
  });
}

export function disconnectUserbotAi(): Promise<UserbotStatusResponse> {
  return reqJson('/api/userbot/ai/disconnect', {
    method: 'POST',
    body: '{}',
  });
}
