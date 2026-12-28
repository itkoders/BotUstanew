/**
 * Multi-Provider Universal AI Auto-Reply Engine for Telegram Userbots.
 * Supports: Google Gemini, OpenAI, Anthropic Claude, Groq, OpenRouter,
 * DeepSeek, Mistral, xAI Grok, Together AI, Perplexity, Qwen, and custom
 * OpenAI-compatible HTTPS endpoints.
 *
 * Security:
 * - User-supplied API keys are encrypted server-side (AES-256-GCM) and never returned raw.
 * - Custom base URLs are restricted strictly to public HTTPS hosts (SSRF-safe).
 * - Error strings are scrubbed to prevent leaking API keys.
 */

export type AiProviderId =
  | 'auto'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'deepseek'
  | 'mistral'
  | 'xai'
  | 'together'
  | 'perplexity'
  | 'qwen'
  | 'custom';

export type AiLength = 'short' | 'medium' | 'detailed';
export type AiEmojiLevel = 'none' | 'balanced' | 'rich';
export type AiLanguage = 'uz' | 'ru' | 'en' | 'auto';

export interface AiPersonaConfig {
  enabled: boolean;
  provider: AiProviderId;
  model: string;
  customBaseUrl: string;
  apiKeyMasked: string;
  personaPreset: string;
  assistantName: string;
  tone: string;
  length: AiLength;
  emojiLevel: AiEmojiLevel;
  language: AiLanguage;
  systemPrompt: string;
  forbiddenTopics: string;
  temperature: number;
  rememberContext: boolean;
  fallbackToStatic: boolean;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiProviderSpec {
  id: Exclude<AiProviderId, 'auto'>;
  name: string;
  shortName: string;
  defaultModel: string;
  models: string[];
  baseUrl: string;
  keyHint: string;
  protocol: 'gemini' | 'anthropic' | 'openai';
}

export const AI_PROVIDER_SPECS: Record<Exclude<AiProviderId, 'auto'>, AiProviderSpec> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    defaultModel: 'gemini-helium',
    models: [
      'gemini-helium',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-4-argon',
      'gemini-4-carbon',
    ],
    baseUrl: 'https://generativelanguage.googleapis.com',
    keyHint: 'AIza...',
    protocol: 'gemini',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    shortName: 'OpenAI',
    defaultModel: 'gpt-6-luna',
    models: ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6-astra'],
    baseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-proj-... yoki sk-...',
    protocol: 'openai',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    defaultModel: 'claude-haiku-5-5',
    models: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6', 'claude-fable-5-2'],
    baseUrl: 'https://api.anthropic.com/v1',
    keyHint: 'sk-ant-...',
    protocol: 'anthropic',
  },
  groq: {
    id: 'groq',
    name: 'Groq (Ultra-Tez)',
    shortName: 'Groq',
    defaultModel: 'openai/gpt-oss-20b',
    models: [
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ],
    baseUrl: 'https://api.groq.com/openai/v1',
    keyHint: 'gsk_...',
    protocol: 'openai',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter (100+ model)',
    shortName: 'OpenRouter',
    defaultModel: 'openrouter/free',
    models: [
      'openrouter/free',
      'openai/gpt-6-luna',
      'anthropic/claude-sonnet-5-6',
      'openai/gpt-6.2-sol',
      'deepseek/deepseek-flash',
      'deepseek/deepseek-v4-pro',
      'google/gemini-helium',
    ],
    baseUrl: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-v1-...',
    protocol: 'openai',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    defaultModel: 'deepseek-flash',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
    baseUrl: 'https://api.deepseek.com/v1',
    keyHint: 'sk-...',
    protocol: 'openai',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    defaultModel: 'mistral-small-latest',
    models: ['mistral-small-latest', 'mistral-large-2512', 'codestral-latest'],
    baseUrl: 'https://api.mistral.ai/v1',
    keyHint: 'API kalit...',
    protocol: 'openai',
  },
  xai: {
    id: 'xai',
    name: 'xAI Grok',
    shortName: 'Grok',
    defaultModel: 'grok-4-7',
    models: ['grok-4-7', 'grok-420-reasoning'],
    baseUrl: 'https://api.x.ai/v1',
    keyHint: 'xai-...',
    protocol: 'openai',
  },
  together: {
    id: 'together',
    name: 'Together AI',
    shortName: 'Together',
    defaultModel: 'Qwen/Qwen3.8-Max',
    models: ['Qwen/Qwen3.8-Max', 'deepseek-ai/DeepSeek-V4-Pro', 'meta-llama/Llama-3.3-70B-Instruct'],
    baseUrl: 'https://api.together.xyz/v1',
    keyHint: 'API kalit...',
    protocol: 'openai',
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity Sonar',
    shortName: 'Perplexity',
    defaultModel: 'sonar',
    models: ['sonar', 'sonar-pro', 'sonar-reasoning-pro'],
    baseUrl: 'https://api.perplexity.ai',
    keyHint: 'pplx-...',
    protocol: 'openai',
  },
  qwen: {
    id: 'qwen',
    name: 'Qwen (DashScope)',
    shortName: 'Qwen',
    defaultModel: 'qwen3.8-flash',
    models: ['qwen3.8-flash', 'qwen3.8-max', 'qwen-plus', 'qwen-turbo'],
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    keyHint: 'sk-...',
    protocol: 'openai',
  },
  custom: {
    id: 'custom',
    name: 'Boshqa (OpenAI-mos HTTPS)',
    shortName: 'Custom',
    defaultModel: 'gpt-6-luna',
    models: [],
    baseUrl: '',
    keyHint: 'Istalgan API kalit',
    protocol: 'openai',
  },
};

export const DEFAULT_AI_PERSONA: AiPersonaConfig = {
  enabled: false,
  provider: 'auto',
  model: '',
  customBaseUrl: '',
  apiKeyMasked: '',
  personaPreset: 'friendly',
  assistantName: 'Yordamchi',
  tone: 'Samimiy, hurmatli va yordam beruvchi',
  length: 'short',
  emojiLevel: 'balanced',
  language: 'auto',
  systemPrompt:
    'Siz profil egasining shaxsiy Telegram yordamchisisiz. Mijoz va do‘stlarga aniq, foydali va qisqa javob bering. Agar egasining shaxsiy qarori kerak bo‘lsa, xabarni yetkazishingizni ayting.',
  forbiddenTopics: 'Parol, karta raqami, shaxsiy sirlar, nojo‘ya so‘zlar',
  temperature: 0.7,
  rememberContext: true,
  fallbackToStatic: true,
};

export function maskApiKey(key: string): string {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

export function scrubApiSecrets(text: string): string {
  return String(text || '')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[AI_KEY]')
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, '[AI_KEY]')
    .replace(/gsk_[A-Za-z0-9_-]{16,}/g, '[AI_KEY]')
    .replace(/xai-[A-Za-z0-9_-]{16,}/g, '[AI_KEY]')
    .replace(/pplx-[A-Za-z0-9_-]{16,}/g, '[AI_KEY]')
    .slice(0, 220);
}

export function detectProviderFromKey(
  rawKey: string,
  hint?: AiProviderId,
  customBaseUrl?: string,
): Exclude<AiProviderId, 'auto'> {
  const key = String(rawKey || '').trim();
  if (hint && hint !== 'auto' && hint in AI_PROVIDER_SPECS) {
    return hint;
  }
  if (customBaseUrl && customBaseUrl.trim()) return 'custom';
  if (/^AIza[0-9A-Za-z_-]{15,}$/.test(key)) return 'gemini';
  if (/^sk-ant-/i.test(key)) return 'anthropic';
  if (/^gsk_/i.test(key)) return 'groq';
  if (/^sk-or-/i.test(key)) return 'openrouter';
  if (/^xai-/i.test(key)) return 'xai';
  if (/^pplx-/i.test(key)) return 'perplexity';
  if (/^sk-/i.test(key)) return 'openai';
  return 'openai';
}

export function isSafeCustomHttpsUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  // Block private IPv4 ranges
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^127\./.test(host) || /^169\.254\./.test(host)) {
    return false;
  }
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }
  return true;
}

export function safeAiPersonaConfig(input: unknown): AiPersonaConfig {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const providerRaw = String(o.provider || 'auto');
  const provider: AiProviderId =
    providerRaw === 'auto' || providerRaw in AI_PROVIDER_SPECS
      ? (providerRaw as AiProviderId)
      : 'auto';
  const length: AiLength =
    o.length === 'medium' || o.length === 'detailed' ? o.length : 'short';
  const rawEmoji = o.emojiLevel ?? o.emoji;
  const emojiLevel: AiEmojiLevel =
    rawEmoji === 'none' || rawEmoji === 'rich' ? rawEmoji : 'balanced';
  const language: AiLanguage =
    o.language === 'uz' || o.language === 'ru' || o.language === 'en' ? o.language : 'auto';
  const rawTemp = Number(o.temperature);
  const temperature = Number.isFinite(rawTemp) ? Math.min(1.5, Math.max(0, rawTemp)) : 0.7;
  const customBaseUrl = String(o.customBaseUrl || '').trim().slice(0, 220);

  return {
    enabled: Boolean(o.enabled ?? false),
    provider,
    model: String(o.model || '').trim().slice(0, 80),
    customBaseUrl: customBaseUrl && isSafeCustomHttpsUrl(customBaseUrl) ? customBaseUrl : '',
    apiKeyMasked: String(o.apiKeyMasked || '').trim().slice(0, 32),
    personaPreset: String(o.personaPreset || 'friendly').trim().slice(0, 40),
    assistantName: String(o.assistantName || 'Yordamchi').trim().slice(0, 48),
    tone: String(o.tone || DEFAULT_AI_PERSONA.tone).trim().slice(0, 120),
    length,
    emojiLevel,
    language,
    systemPrompt: String(o.systemPrompt ?? DEFAULT_AI_PERSONA.systemPrompt).trim().slice(0, 1500),
    forbiddenTopics: String(o.forbiddenTopics ?? DEFAULT_AI_PERSONA.forbiddenTopics).trim().slice(0, 400),
    temperature,
    rememberContext: Boolean(o.rememberContext ?? o.memoryEnabled ?? true),
    fallbackToStatic: Boolean(o.fallbackToStatic ?? true),
  };
}

export function buildSystemInstruction(
  cfg: AiPersonaConfig,
  ownerName: string,
  senderName: string,
): string {
  const lengthRule =
    cfg.length === 'short'
      ? 'Javobni juda qisqa va lo‘nda yoz (1–2 jumla, Telegram chat uslubida).'
      : cfg.length === 'detailed'
        ? 'Javobni batafsil, aniq va tushunarli punktlar bilan yoz (lekin haddan tashqari uzun qilma).'
        : 'Javobni o‘rtacha uzunlikda yoz (2–4 jumla).';
  const emojiRule =
    cfg.emojiLevel === 'none'
      ? 'Umuman emoji ishlatma.'
      : cfg.emojiLevel === 'rich'
        ? 'Mos va qiziqarli emojilardan faol foydalan.'
        : 'Emojilarni me’yorida (1–2 ta) ishlat.';
  const langRule =
    cfg.language === 'uz'
      ? 'Faqat o‘zbek tilida (lotin alifbosida) javob ber.'
      : cfg.language === 'ru'
        ? 'Отвечай только на русском языке.'
        : cfg.language === 'en'
          ? 'Reply only in English.'
          : 'Mijoz/suhbatdosh qaysi tilda yozsa, o‘sha tilda javob ber (standart: o‘zbekcha lotin).';

  const parts = [
    `Sening isming/roling: ${cfg.assistantName || 'Yordamchi'}. Sen ${ownerName || 'Profil egasi'} nomidan Telegram shaxsiy xabarlariga javob berasan.`,
    `Hozir senga yozayotgan odam: ${senderName || 'Foydalanuvchi'}.`,
    `Muloqot uslubi (fe’l-atvor): ${cfg.tone || 'Samimiy va hurmatli'}.`,
    lengthRule,
    emojiRule,
    langRule,
  ];
  if (cfg.systemPrompt) {
    parts.push(`Qo‘shimcha ko‘rsatmalar:\n${cfg.systemPrompt}`);
  }
  if (cfg.forbiddenTopics) {
    parts.push(`QAT’IY CHEKLOV — bu mavzularga javob berma yoki ma’lumot oshkor qilma: ${cfg.forbiddenTopics}.`);
  }
  parts.push('Hech qachon Markdown sarlavha (#) yoki kod blok ishlatma, oddiy Telegram chat xabari sifatida yoz.');
  return parts.join('\n');
}

function resolveEndpointAndModel(
  cfg: AiPersonaConfig,
  apiKey: string,
): { spec: AiProviderSpec; baseUrl: string; model: string } {
  const providerId = detectProviderFromKey(apiKey, cfg.provider, cfg.customBaseUrl);
  const spec = AI_PROVIDER_SPECS[providerId];
  const baseUrl =
    providerId === 'custom'
      ? cfg.customBaseUrl.replace(/\/+$/, '')
      : spec.baseUrl.replace(/\/+$/, '');
  const model = (cfg.model || spec.defaultModel).trim();
  return { spec, baseUrl, model };
}

function maxTokensForLength(length: AiLength): number {
  if (length === 'short') return 180;
  if (length === 'detailed') return 650;
  return 340;
}

function isModelUnavailableError(status: number, message: string): boolean {
  if (status === 404 || status === 410) return true;
  return /model.*(not.?found|does not exist|deprecated|decommissioned|no longer available|retired|invalid|unknown|unsupported)/i.test(
    message,
  );
}

function isGeminiModernSamplingModel(model: string): boolean {
  return /^gemini-(helium|4|3\.5)/i.test(model);
}

function normalizeCustomBaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/chat\/completions\/?$/i, '')
    .replace(/\/models\/?$/i, '')
    .replace(/\/+$/, '');
}

const NON_CHAT_MODEL_RE =
  /(embed|embedding|whisper|tts|audio|speech|realtime|transcribe|image|imagen|veo|lyria|sora|dall-e|moderation|rerank|bge|flux|sdxl|stable-diffusion|aqa|robotics|computer-use|vision-only|deep-research)/i;
const DEPRECATED_GEMINI_RE = /^gemini-(1\.|2\.0|pro$|pro-vision)/i;

export async function fetchProviderModels(params: {
  apiKey: string;
  provider?: AiProviderId;
  customBaseUrl?: string;
}): Promise<
  | { ok: true; provider: Exclude<AiProviderId, 'auto'>; models: string[]; live: boolean }
  | { ok: false; error: string }
> {
  const apiKey = String(params.apiKey || '').trim();
  if (apiKey.length < 8) {
    return { ok: false, error: 'Modellarni yuklash uchun avval API kalitni kiriting.' };
  }
  const cleanCustom = params.customBaseUrl ? normalizeCustomBaseUrl(params.customBaseUrl) : '';
  const providerId = detectProviderFromKey(apiKey, params.provider, cleanCustom);
  const spec = AI_PROVIDER_SPECS[providerId];
  const baseUrl = providerId === 'custom' ? cleanCustom : spec.baseUrl.replace(/\/+$/, '');
  if (!baseUrl || !isSafeCustomHttpsUrl(baseUrl)) {
    return { ok: false, error: 'AI server manzili (HTTPS URL) noto‘g‘ri yoki ruxsat etilmagan.' };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    let rawModels: string[] = [];

    if (spec.protocol === 'gemini') {
      const res = await fetch(`${baseUrl}/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`, {
        method: 'GET',
        signal: ctrl.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `Gemini modellarini yuklab bo‘lmadi (HTTP ${res.status})`),
        };
      }
      rawModels = (json?.models || [])
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, '').trim())
        .filter((id) => id && !NON_CHAT_MODEL_RE.test(id) && !DEPRECATED_GEMINI_RE.test(id));
    } else if (spec.protocol === 'anthropic') {
      const res = await fetch(`${baseUrl}/models?limit=50`, {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: ctrl.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        data?: Array<{ id?: string }>;
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `Claude modellarini yuklab bo‘lmadi (HTTP ${res.status})`),
        };
      }
      rawModels = (json?.data || [])
        .map((m) => String(m.id || '').trim())
        .filter((id) => id && !NON_CHAT_MODEL_RE.test(id));
    } else {
      const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
      if (spec.id === 'openrouter') {
        headers['HTTP-Referer'] = process.env.APP_URL || 'https://botusta.onrender.com';
        headers['X-Title'] = 'BotUsta Auto-Reply';
      }
      const res = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers,
        signal: ctrl.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        data?: Array<{ id?: string }>;
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        if (spec.models.length > 0 && res.status === 404) {
          return { ok: true, provider: spec.id, models: [...spec.models], live: false };
        }
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `${spec.shortName} modellarini yuklab bo‘lmadi (HTTP ${res.status})`),
        };
      }
      rawModels = (json?.data || [])
        .map((m) => String(m.id || '').trim())
        .filter((id) => id && !NON_CHAT_MODEL_RE.test(id));
    }

    const deduped = Array.from(new Set([...rawModels]));
    // Prefer curated recommended models first if present in live list
    const preferred = spec.models.filter((m) => deduped.includes(m));
    const rest = deduped.filter((m) => !preferred.includes(m)).sort();
    const finalModels = (preferred.length > 0 || rest.length > 0 ? [...preferred, ...rest] : [...spec.models]).slice(0, 60);

    return { ok: true, provider: spec.id, models: finalModels, live: rawModels.length > 0 };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || 'Modellar ro‘yxati xatosi');
    if (/abort/i.test(msg)) {
      return { ok: false, error: `${spec.shortName} javob berishga kechikdi (timeout).` };
    }
    return { ok: false, error: scrubApiSecrets(msg) };
  } finally {
    clearTimeout(timer);
  }
}

async function callSingleModel(params: {
  spec: AiProviderSpec;
  baseUrl: string;
  model: string;
  apiKey: string;
  systemInstruction: string;
  history: AiChatTurn[];
  incomingText: string;
  maxTokens: number;
  temperature: number;
  signal: AbortSignal;
}): Promise<
  | { ok: true; text: string }
  | { ok: false; status: number; error: string; retryModel: boolean }
> {
  const { spec, baseUrl, model, apiKey, systemInstruction, history, incomingText, maxTokens, temperature, signal } =
    params;

  if (spec.protocol === 'gemini') {
    const contents = [
      ...history.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text.slice(0, 600) }],
      })),
      { role: 'user', parts: [{ text: incomingText.slice(0, 1000) }] },
    ];
    const generationConfig: Record<string, unknown> = { maxOutputTokens: maxTokens };
    if (!isGeminiModernSamplingModel(model)) {
      generationConfig.temperature = temperature;
    }
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig,
      }),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const errObj = json?.error as { message?: string } | undefined;
      const errText = scrubApiSecrets(errObj?.message || `Gemini HTTP ${res.status}`);
      return {
        ok: false,
        status: res.status,
        error: errText,
        retryModel: isModelUnavailableError(res.status, errText),
      };
    }
    const candidates = Array.isArray(json?.candidates) ? (json.candidates as Array<Record<string, unknown>>) : [];
    const parts = ((candidates[0]?.content as { parts?: Array<{ text?: string }> } | undefined)?.parts) || [];
    const text = parts.map((p) => p.text || '').join('').trim();
    if (!text) return { ok: false, status: 502, error: 'Gemini bo‘sh javob qaytardi.', retryModel: false };
    return { ok: true, text: text.slice(0, 1500) };
  }

  if (spec.protocol === 'anthropic') {
    const messages = [
      ...history.map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: h.text.slice(0, 600),
      })),
      { role: 'user', content: incomingText.slice(0, 1000) },
    ];
    const res = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      signal,
      body: JSON.stringify({
        model,
        system: systemInstruction,
        max_tokens: maxTokens,
        messages,
      }),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const errObj = json?.error as { message?: string } | undefined;
      const errText = scrubApiSecrets(errObj?.message || `Claude HTTP ${res.status}`);
      return {
        ok: false,
        status: res.status,
        error: errText,
        retryModel: isModelUnavailableError(res.status, errText),
      };
    }
    const blocks = Array.isArray(json?.content) ? (json.content as Array<{ text?: string }>) : [];
    const text = blocks.map((b) => b.text || '').join('').trim();
    if (!text) return { ok: false, status: 502, error: 'Claude bo‘sh javob qaytardi.', retryModel: false };
    return { ok: true, text: text.slice(0, 1500) };
  }

  // OpenAI-compatible protocol (OpenAI, Groq, OpenRouter, DeepSeek, Mistral, xAI, Together, Perplexity, Qwen, Custom)
  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.map((h) => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: h.text.slice(0, 600),
    })),
    { role: 'user', content: incomingText.slice(0, 1000) },
  ];
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (spec.id === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://botusta.onrender.com';
    headers['X-Title'] = 'BotUsta Auto-Reply';
  }

  const sendOpenAi = async (useModernTokenParam: boolean, omitTemp: boolean) => {
    const body: Record<string, unknown> = { model, messages };
    if (useModernTokenParam) {
      body.max_completion_tokens = maxTokens;
    } else {
      body.max_tokens = maxTokens;
    }
    if (!omitTemp) {
      body.temperature = temperature;
    }
    const r = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify(body),
    });
    const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    return { r, j };
  };

  const preferModern = spec.id === 'openai' && /^(gpt-6|o\d)/i.test(model);
  let { r: res, j: json } = await sendOpenAi(preferModern, preferModern);

  if (!res.ok && res.status === 400) {
    const errObj = json?.error as { message?: string } | undefined;
    const msg = String(errObj?.message || '');
    if (/max_completion_tokens|max_tokens|temperature/i.test(msg)) {
      const retry = await sendOpenAi(!preferModern || /max_completion_tokens/i.test(msg), /temperature/i.test(msg));
      res = retry.r;
      json = retry.j;
    }
  }

  if (!res.ok) {
    const errObj = json?.error as { message?: string } | undefined;
    const errText = scrubApiSecrets(errObj?.message || `${spec.shortName} HTTP ${res.status}`);
    return {
      ok: false,
      status: res.status,
      error: errText,
      retryModel: isModelUnavailableError(res.status, errText),
    };
  }
  const choices = Array.isArray(json?.choices) ? (json.choices as Array<{ message?: { content?: string } }>) : [];
  const text = String(choices[0]?.message?.content || '').trim();
  if (!text) return { ok: false, status: 502, error: `${spec.shortName} bo‘sh javob qaytardi.`, retryModel: false };
  return { ok: true, text: text.slice(0, 1500) };
}

export async function generateAiReply(params: {
  apiKey: string;
  config: AiPersonaConfig;
  ownerName: string;
  senderName: string;
  incomingText: string;
  history?: AiChatTurn[];
}): Promise<
  | {
      ok: true;
      text: string;
      provider: Exclude<AiProviderId, 'auto'>;
      model: string;
      usedFallback: boolean;
      latencyMs: number;
    }
  | { ok: false; error: string }
> {
  const apiKey = String(params.apiKey || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'AI API kaliti kiritilmagan.' };
  }
  const normalizedCfg: AiPersonaConfig = {
    ...params.config,
    customBaseUrl: params.config.customBaseUrl ? normalizeCustomBaseUrl(params.config.customBaseUrl) : '',
  };
  const { spec, baseUrl, model: primaryModel } = resolveEndpointAndModel(normalizedCfg, apiKey);
  if (!baseUrl || !isSafeCustomHttpsUrl(baseUrl)) {
    return { ok: false, error: 'AI server manzili (HTTPS URL) noto‘g‘ri yoki ruxsat etilmagan.' };
  }

  const systemInstruction = buildSystemInstruction(
    normalizedCfg,
    params.ownerName,
    params.senderName,
  );
  const history = (normalizedCfg.rememberContext ? params.history || [] : []).slice(-6);
  const maxTokens = maxTokensForLength(normalizedCfg.length);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18_000);
  const startedAt = Date.now();

  const tried = new Set<string>();
  const candidates = [primaryModel, ...spec.models].filter((m) => {
    const clean = m.trim();
    if (!clean || tried.has(clean)) return false;
    tried.add(clean);
    return true;
  });

  try {
    let lastError = `${spec.shortName} javob qaytarmadi.`;
    let shouldTryLiveDiscovery = false;

    for (let i = 0; i < Math.min(candidates.length, 4); i += 1) {
      const candidateModel = candidates[i];
      const attempt = await callSingleModel({
        spec,
        baseUrl,
        model: candidateModel,
        apiKey,
        systemInstruction,
        history,
        incomingText: params.incomingText,
        maxTokens,
        temperature: normalizedCfg.temperature,
        signal: ctrl.signal,
      });
      if (attempt.ok) {
        return {
          ok: true,
          text: attempt.text,
          provider: spec.id,
          model: candidateModel,
          usedFallback: i > 0,
          latencyMs: Math.max(1, Date.now() - startedAt),
        };
      }
      lastError = attempt.error;
      if (!attempt.retryModel) {
        return { ok: false, error: attempt.error };
      }
      shouldTryLiveDiscovery = true;
    }

    // Last-resort automatic discovery: query provider's live /models endpoint and try the newest chat model
    if (shouldTryLiveDiscovery && spec.id !== 'perplexity') {
      const liveList = await fetchProviderModels({
        apiKey,
        provider: spec.id,
        customBaseUrl: normalizedCfg.customBaseUrl,
      });
      if (liveList.ok) {
        const freshCandidate = liveList.models.find((m) => !tried.has(m));
        if (freshCandidate) {
          const retry = await callSingleModel({
            spec,
            baseUrl,
            model: freshCandidate,
            apiKey,
            systemInstruction,
            history,
            incomingText: params.incomingText,
            maxTokens,
            temperature: normalizedCfg.temperature,
            signal: ctrl.signal,
          });
          if (retry.ok) {
            return {
              ok: true,
              text: retry.text,
              provider: spec.id,
              model: freshCandidate,
              usedFallback: true,
              latencyMs: Math.max(1, Date.now() - startedAt),
            };
          }
          lastError = retry.error;
        }
      }
    }

    return { ok: false, error: lastError };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || 'AI ulanish xatosi');
    if (/abort/i.test(msg)) {
      return { ok: false, error: `${spec.shortName} javob berishga kechikdi (timeout).` };
    }
    return { ok: false, error: scrubApiSecrets(msg) };
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(params: {
  apiKey: string;
  config: Partial<AiPersonaConfig>;
  ownerName?: string;
}): Promise<
  | {
      ok: true;
      provider: Exclude<AiProviderId, 'auto'>;
      model: string;
      reply: string;
      apiKeyMasked: string;
      usedFallback: boolean;
      latencyMs: number;
    }
  | { ok: false; error: string }
> {
  const cleanKey = String(params.apiKey || '').trim();
  if (cleanKey.length < 8) {
    return { ok: false, error: 'API kalit juda qisqa. To‘liq kalitni kiriting.' };
  }
  const merged = safeAiPersonaConfig(params.config);
  const detectedProvider = detectProviderFromKey(cleanKey, merged.provider, merged.customBaseUrl);
  const spec = AI_PROVIDER_SPECS[detectedProvider];
  const finalCfg: AiPersonaConfig = {
    ...merged,
    provider: detectedProvider,
    model: merged.model || spec.defaultModel,
    apiKeyMasked: maskApiKey(cleanKey),
  };

  const result = await generateAiReply({
    apiKey: cleanKey,
    config: finalCfg,
    ownerName: params.ownerName || 'Egasi',
    senderName: 'Test Mijoz',
    incomingText: 'Salom! Qisqacha o‘zingni tanishtir.',
  });
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    provider: result.provider,
    model: result.model,
    reply: result.text,
    apiKeyMasked: finalCfg.apiKeyMasked,
    usedFallback: result.usedFallback,
    latencyMs: result.latencyMs,
  };
}
