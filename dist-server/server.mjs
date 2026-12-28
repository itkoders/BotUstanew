// server.ts
import crypto7 from "node:crypto";
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express2 from "express";

// server/uploads.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
var UPLOAD_FILENAME_REGEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp|mp4|webm)$/;
var MAX_IMAGE_BYTES = 4 * 1024 * 1024;
var MAX_VIDEO_BYTES = 40 * 1024 * 1024;
var MAX_UPLOADS_PER_WINDOW = 40;
var UPLOAD_WINDOW_MS = 10 * 60 * 1e3;
var uploadHits = /* @__PURE__ */ new Map();
function checkUploadRateLimit(key) {
  const now = Date.now();
  const hits = (uploadHits.get(key) || []).filter((t) => now - t < UPLOAD_WINDOW_MS);
  if (hits.length >= MAX_UPLOADS_PER_WINDOW) return false;
  hits.push(now);
  uploadHits.set(key, hits);
  return true;
}
function detectImageExtension(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) return "jpg";
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf[4] === 13 && buf[5] === 10 && buf[6] === 26 && buf[7] === 10) {
    return "png";
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    return "webp";
  }
  return null;
}
function detectVideoExtension(buf) {
  if (buf.length < 16) return null;
  if (buf.toString("ascii", 4, 8) === "ftyp") return "mp4";
  if (buf[0] === 26 && buf[1] === 69 && buf[2] === 223 && buf[3] === 163) return "webm";
  return null;
}
var MIME_MAP = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm"
};
function registerUploadRoutes(app, rootDir, helpers) {
  const uploadDir = path.resolve(rootDir, "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  app.post(
    "/api/uploads/image",
    express.json({ limit: "6mb" }),
    (req, res) => {
      if (!helpers.verifySameOrigin(req)) {
        res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
        return;
      }
      const clientKey = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "local").split(",")[0].trim();
      if (!checkUploadRateLimit(clientKey)) {
        res.status(429).json({ ok: false, error: "Juda ko\u2018p fayl yuklandi. Birozdan keyin urinib ko\u2018ring." });
        return;
      }
      const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl.trim() : "";
      const match = dataUrl.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        res.status(400).json({ ok: false, error: "Faqat JPG, PNG yoki WEBP rasm yuklash mumkin." });
        return;
      }
      const buf = Buffer.from(match[1].replace(/\s+/g, ""), "base64");
      if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
        res.status(413).json({ ok: false, error: "Rasm hajmi 4 MB dan oshmasligi kerak." });
        return;
      }
      const ext = detectImageExtension(buf);
      if (!ext) {
        res.status(400).json({ ok: false, error: "Rasm fayli buzilgan yoki qo\u2018llab-quvvatlanmaydi." });
        return;
      }
      const filename = `${crypto.randomUUID()}.${ext}`;
      const resolved = path.resolve(uploadDir, filename);
      if (!resolved.startsWith(uploadDir + path.sep)) {
        res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri fayl nomi." });
        return;
      }
      fs.writeFileSync(resolved, buf);
      res.json({ ok: true, url: `/api/uploads/${filename}`, bytes: buf.length });
    }
  );
  app.post(
    "/api/uploads/video",
    express.raw({ type: ["video/mp4", "video/webm", "application/octet-stream"], limit: "40mb" }),
    (req, res) => {
      if (!helpers.verifySameOrigin(req)) {
        res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
        return;
      }
      const clientKey = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "local").split(",")[0].trim();
      if (!checkUploadRateLimit(clientKey)) {
        res.status(429).json({ ok: false, error: "Juda ko\u2018p fayl yuklandi. Birozdan keyin urinib ko\u2018ring." });
        return;
      }
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        res.status(400).json({ ok: false, error: "Video fayl bo\u2018sh yoki noto\u2018g\u2018ri yuborildi." });
        return;
      }
      if (buf.length > MAX_VIDEO_BYTES) {
        res.status(413).json({ ok: false, error: "Video hajmi 40 MB dan oshmasligi kerak." });
        return;
      }
      const ext = detectVideoExtension(buf);
      if (!ext) {
        res.status(400).json({ ok: false, error: "Faqat MP4 yoki WebM video fayl qabul qilinadi." });
        return;
      }
      const filename = `${crypto.randomUUID()}.${ext}`;
      const resolved = path.resolve(uploadDir, filename);
      if (!resolved.startsWith(uploadDir + path.sep)) {
        res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri fayl nomi." });
        return;
      }
      fs.writeFileSync(resolved, buf);
      res.json({ ok: true, url: `/api/uploads/${filename}`, bytes: buf.length });
    }
  );
  app.get("/api/uploads/:filename", (req, res) => {
    const filename = String(req.params.filename || "");
    if (!UPLOAD_FILENAME_REGEX.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(uploadDir, filename);
    if (!resolved.startsWith(uploadDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    const ext = filename.split(".").pop() || "jpg";
    const mime = MIME_MAP[ext] || "application/octet-stream";
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Content-Type", mime);
    res.sendFile(resolved);
  });
}

// server/userbot.ts
import crypto4 from "node:crypto";
import { Api, TelegramClient } from "telegram";
import { NewMessage } from "telegram/events";
import { computeCheck } from "telegram/Password";
import { StringSession } from "telegram/sessions";

// server/aiAutoReply.ts
var AI_PROVIDER_SPECS = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    shortName: "Gemini",
    defaultModel: "gemini-helium",
    models: [
      "gemini-helium",
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-4-neon",
      "gemini-4-argon",
      "gemini-4-carbon"
    ],
    baseUrl: "https://generativelanguage.googleapis.com",
    keyHint: "AIza...",
    protocol: "gemini"
  },
  openai: {
    id: "openai",
    name: "OpenAI (ChatGPT)",
    shortName: "OpenAI",
    defaultModel: "gpt-6-luna",
    models: ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol", "gpt-6.3-astra", "gpt-6-astra"],
    baseUrl: "https://api.openai.com/v1",
    keyHint: "sk-proj-... yoki sk-...",
    protocol: "openai"
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    defaultModel: "claude-haiku-5-5",
    models: ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6", "claude-fable-5-2"],
    baseUrl: "https://api.anthropic.com/v1",
    keyHint: "sk-ant-...",
    protocol: "anthropic"
  },
  groq: {
    id: "groq",
    name: "Groq (Ultra-Tez)",
    shortName: "Groq",
    defaultModel: "openai/gpt-oss-20b",
    models: [
      "openai/gpt-oss-20b",
      "openai/gpt-oss-120b",
      "qwen/qwen3.8-27b",
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant"
    ],
    baseUrl: "https://api.groq.com/openai/v1",
    keyHint: "gsk_...",
    protocol: "openai"
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter (100+ model)",
    shortName: "OpenRouter",
    defaultModel: "openrouter/free",
    models: [
      "openrouter/free",
      "openai/gpt-6-luna",
      "anthropic/claude-sonnet-5-6",
      "openai/gpt-6.2-sol",
      "deepseek/deepseek-flash",
      "deepseek/deepseek-v4-pro",
      "google/gemini-helium"
    ],
    baseUrl: "https://openrouter.ai/api/v1",
    keyHint: "sk-or-v1-...",
    protocol: "openai"
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    defaultModel: "deepseek-flash",
    models: ["deepseek-flash", "deepseek-v4-pro"],
    baseUrl: "https://api.deepseek.com/v1",
    keyHint: "sk-...",
    protocol: "openai"
  },
  mistral: {
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    defaultModel: "mistral-small-latest",
    models: ["mistral-small-latest", "mistral-large-2512", "codestral-latest"],
    baseUrl: "https://api.mistral.ai/v1",
    keyHint: "API kalit...",
    protocol: "openai"
  },
  xai: {
    id: "xai",
    name: "xAI Grok",
    shortName: "Grok",
    defaultModel: "grok-4-7",
    models: ["grok-4-7", "grok-420-reasoning"],
    baseUrl: "https://api.x.ai/v1",
    keyHint: "xai-...",
    protocol: "openai"
  },
  together: {
    id: "together",
    name: "Together AI",
    shortName: "Together",
    defaultModel: "Qwen/Qwen3.8-Max",
    models: ["Qwen/Qwen3.8-Max", "deepseek-ai/DeepSeek-V4-Pro", "meta-llama/Llama-3.3-70B-Instruct"],
    baseUrl: "https://api.together.xyz/v1",
    keyHint: "API kalit...",
    protocol: "openai"
  },
  perplexity: {
    id: "perplexity",
    name: "Perplexity Sonar",
    shortName: "Perplexity",
    defaultModel: "sonar",
    models: ["sonar", "sonar-pro", "sonar-reasoning-pro"],
    baseUrl: "https://api.perplexity.ai",
    keyHint: "pplx-...",
    protocol: "openai"
  },
  qwen: {
    id: "qwen",
    name: "Qwen (DashScope)",
    shortName: "Qwen",
    defaultModel: "qwen3.8-flash",
    models: ["qwen3.8-flash", "qwen3.8-max", "qwen-plus", "qwen-turbo"],
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    keyHint: "sk-...",
    protocol: "openai"
  },
  custom: {
    id: "custom",
    name: "Boshqa (OpenAI-mos HTTPS)",
    shortName: "Custom",
    defaultModel: "gpt-6-luna",
    models: [],
    baseUrl: "",
    keyHint: "Istalgan API kalit",
    protocol: "openai"
  }
};
var DEFAULT_AI_PERSONA = {
  enabled: false,
  provider: "auto",
  model: "",
  customBaseUrl: "",
  apiKeyMasked: "",
  personaPreset: "friendly",
  assistantName: "Yordamchi",
  tone: "Samimiy, hurmatli va yordam beruvchi",
  length: "short",
  emojiLevel: "balanced",
  language: "auto",
  systemPrompt: "Siz profil egasining shaxsiy Telegram yordamchisisiz. Mijoz va do\u2018stlarga aniq, foydali va qisqa javob bering. Agar egasining shaxsiy qarori kerak bo\u2018lsa, xabarni yetkazishingizni ayting.",
  forbiddenTopics: "Parol, karta raqami, shaxsiy sirlar, nojo\u2018ya so\u2018zlar",
  temperature: 0.7,
  rememberContext: true,
  fallbackToStatic: true
};
function maskApiKey(key) {
  const clean = String(key || "").trim();
  if (!clean) return "";
  if (clean.length <= 10) return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}
function scrubApiSecrets(text) {
  return String(text || "").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[AI_KEY]").replace(/sk-[A-Za-z0-9_-]{16,}/g, "[AI_KEY]").replace(/gsk_[A-Za-z0-9_-]{16,}/g, "[AI_KEY]").replace(/xai-[A-Za-z0-9_-]{16,}/g, "[AI_KEY]").replace(/pplx-[A-Za-z0-9_-]{16,}/g, "[AI_KEY]").slice(0, 220);
}
function detectProviderFromKey(rawKey, hint, customBaseUrl) {
  const key = String(rawKey || "").trim();
  if (hint && hint !== "auto" && hint in AI_PROVIDER_SPECS) {
    return hint;
  }
  if (customBaseUrl && customBaseUrl.trim()) return "custom";
  if (/^AIza[0-9A-Za-z_-]{15,}$/.test(key)) return "gemini";
  if (/^sk-ant-/i.test(key)) return "anthropic";
  if (/^gsk_/i.test(key)) return "groq";
  if (/^sk-or-/i.test(key)) return "openrouter";
  if (/^xai-/i.test(key)) return "xai";
  if (/^pplx-/i.test(key)) return "perplexity";
  if (/^sk-/i.test(key)) return "openai";
  return "openai";
}
function isSafeCustomHttpsUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host === "0.0.0.0" || host === "127.0.0.1" || host === "::1" || host === "169.254.169.254" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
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
function safeAiPersonaConfig(input) {
  const o = input && typeof input === "object" ? input : {};
  const providerRaw = String(o.provider || "auto");
  const provider = providerRaw === "auto" || providerRaw in AI_PROVIDER_SPECS ? providerRaw : "auto";
  const length = o.length === "medium" || o.length === "detailed" ? o.length : "short";
  const rawEmoji = o.emojiLevel ?? o.emoji;
  const emojiLevel = rawEmoji === "none" || rawEmoji === "rich" ? rawEmoji : "balanced";
  const language = o.language === "uz" || o.language === "ru" || o.language === "en" ? o.language : "auto";
  const rawTemp = Number(o.temperature);
  const temperature = Number.isFinite(rawTemp) ? Math.min(1.5, Math.max(0, rawTemp)) : 0.7;
  const customBaseUrl = String(o.customBaseUrl || "").trim().slice(0, 220);
  return {
    enabled: Boolean(o.enabled ?? false),
    provider,
    model: String(o.model || "").trim().slice(0, 80),
    customBaseUrl: customBaseUrl && isSafeCustomHttpsUrl(customBaseUrl) ? customBaseUrl : "",
    apiKeyMasked: String(o.apiKeyMasked || "").trim().slice(0, 32),
    personaPreset: String(o.personaPreset || "friendly").trim().slice(0, 40),
    assistantName: String(o.assistantName || "Yordamchi").trim().slice(0, 48),
    tone: String(o.tone || DEFAULT_AI_PERSONA.tone).trim().slice(0, 120),
    length,
    emojiLevel,
    language,
    systemPrompt: String(o.systemPrompt ?? DEFAULT_AI_PERSONA.systemPrompt).trim().slice(0, 1500),
    forbiddenTopics: String(o.forbiddenTopics ?? DEFAULT_AI_PERSONA.forbiddenTopics).trim().slice(0, 400),
    temperature,
    rememberContext: Boolean(o.rememberContext ?? o.memoryEnabled ?? true),
    fallbackToStatic: Boolean(o.fallbackToStatic ?? true)
  };
}
function buildSystemInstruction(cfg, ownerName, senderName) {
  const lengthRule = cfg.length === "short" ? "Javobni juda qisqa va lo\u2018nda yoz (1\u20132 jumla, Telegram chat uslubida)." : cfg.length === "detailed" ? "Javobni batafsil, aniq va tushunarli punktlar bilan yoz (lekin haddan tashqari uzun qilma)." : "Javobni o\u2018rtacha uzunlikda yoz (2\u20134 jumla).";
  const emojiRule = cfg.emojiLevel === "none" ? "Umuman emoji ishlatma." : cfg.emojiLevel === "rich" ? "Mos va qiziqarli emojilardan faol foydalan." : "Emojilarni me\u2019yorida (1\u20132 ta) ishlat.";
  const langRule = cfg.language === "uz" ? "Faqat o\u2018zbek tilida (lotin alifbosida) javob ber." : cfg.language === "ru" ? "\u041E\u0442\u0432\u0435\u0447\u0430\u0439 \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0430 \u0440\u0443\u0441\u0441\u043A\u043E\u043C \u044F\u0437\u044B\u043A\u0435." : cfg.language === "en" ? "Reply only in English." : "Mijoz/suhbatdosh qaysi tilda yozsa, o\u2018sha tilda javob ber (standart: o\u2018zbekcha lotin).";
  const parts = [
    `Sening isming/roling: ${cfg.assistantName || "Yordamchi"}. Sen ${ownerName || "Profil egasi"} nomidan Telegram shaxsiy xabarlariga javob berasan.`,
    `Hozir senga yozayotgan odam: ${senderName || "Foydalanuvchi"}.`,
    `Muloqot uslubi (fe\u2019l-atvor): ${cfg.tone || "Samimiy va hurmatli"}.`,
    lengthRule,
    emojiRule,
    langRule
  ];
  if (cfg.systemPrompt) {
    parts.push(`Qo\u2018shimcha ko\u2018rsatmalar:
${cfg.systemPrompt}`);
  }
  if (cfg.forbiddenTopics) {
    parts.push(`QAT\u2019IY CHEKLOV \u2014 bu mavzularga javob berma yoki ma\u2019lumot oshkor qilma: ${cfg.forbiddenTopics}.`);
  }
  parts.push("Hech qachon Markdown sarlavha (#) yoki kod blok ishlatma, oddiy Telegram chat xabari sifatida yoz.");
  return parts.join("\n");
}
function resolveEndpointAndModel(cfg, apiKey) {
  const providerId = detectProviderFromKey(apiKey, cfg.provider, cfg.customBaseUrl);
  const spec = AI_PROVIDER_SPECS[providerId];
  const baseUrl = providerId === "custom" ? cfg.customBaseUrl.replace(/\/+$/, "") : spec.baseUrl.replace(/\/+$/, "");
  const model = (cfg.model || spec.defaultModel).trim();
  return { spec, baseUrl, model };
}
function maxTokensForLength(length) {
  if (length === "short") return 180;
  if (length === "detailed") return 650;
  return 340;
}
function isModelUnavailableError(status, message) {
  if (status === 404 || status === 410) return true;
  return /model.*(not.?found|does not exist|deprecated|decommissioned|no longer available|retired|invalid|unknown|unsupported)/i.test(
    message
  );
}
function isGeminiModernSamplingModel(model) {
  return /^gemini-(helium|4|3\.5)/i.test(model);
}
function normalizeCustomBaseUrl(raw) {
  return raw.trim().replace(/\/chat\/completions\/?$/i, "").replace(/\/models\/?$/i, "").replace(/\/+$/, "");
}
var NON_CHAT_MODEL_RE = /(embed|embedding|whisper|tts|audio|speech|realtime|transcribe|image|imagen|veo|lyria|sora|dall-e|moderation|rerank|bge|flux|sdxl|stable-diffusion|aqa|robotics|computer-use|vision-only|deep-research)/i;
var DEPRECATED_GEMINI_RE = /^gemini-(1\.|2\.0|pro$|pro-vision)/i;
async function fetchProviderModels(params) {
  const apiKey = String(params.apiKey || "").trim();
  if (apiKey.length < 8) {
    return { ok: false, error: "Modellarni yuklash uchun avval API kalitni kiriting." };
  }
  const cleanCustom = params.customBaseUrl ? normalizeCustomBaseUrl(params.customBaseUrl) : "";
  const providerId = detectProviderFromKey(apiKey, params.provider, cleanCustom);
  const spec = AI_PROVIDER_SPECS[providerId];
  const baseUrl = providerId === "custom" ? cleanCustom : spec.baseUrl.replace(/\/+$/, "");
  if (!baseUrl || !isSafeCustomHttpsUrl(baseUrl)) {
    return { ok: false, error: "AI server manzili (HTTPS URL) noto\u2018g\u2018ri yoki ruxsat etilmagan." };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1e4);
  try {
    let rawModels = [];
    if (spec.protocol === "gemini") {
      const res = await fetch(`${baseUrl}/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`, {
        method: "GET",
        signal: ctrl.signal
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `Gemini modellarini yuklab bo\u2018lmadi (HTTP ${res.status})`)
        };
      }
      rawModels = (json?.models || []).filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent")).map((m) => String(m.name || "").replace(/^models\//, "").trim()).filter((id) => id && !NON_CHAT_MODEL_RE.test(id) && !DEPRECATED_GEMINI_RE.test(id));
    } else if (spec.protocol === "anthropic") {
      const res = await fetch(`${baseUrl}/models?limit=50`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        signal: ctrl.signal
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `Claude modellarini yuklab bo\u2018lmadi (HTTP ${res.status})`)
        };
      }
      rawModels = (json?.data || []).map((m) => String(m.id || "").trim()).filter((id) => id && !NON_CHAT_MODEL_RE.test(id));
    } else {
      const headers = { Authorization: `Bearer ${apiKey}` };
      if (spec.id === "openrouter") {
        headers["HTTP-Referer"] = process.env.APP_URL || "https://botusta.onrender.com";
        headers["X-Title"] = "BotUsta Auto-Reply";
      }
      const res = await fetch(`${baseUrl}/models`, {
        method: "GET",
        headers,
        signal: ctrl.signal
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        if (spec.models.length > 0 && res.status === 404) {
          return { ok: true, provider: spec.id, models: [...spec.models], live: false };
        }
        return {
          ok: false,
          error: scrubApiSecrets(json?.error?.message || `${spec.shortName} modellarini yuklab bo\u2018lmadi (HTTP ${res.status})`)
        };
      }
      rawModels = (json?.data || []).map((m) => String(m.id || "").trim()).filter((id) => id && !NON_CHAT_MODEL_RE.test(id));
    }
    const deduped = Array.from(/* @__PURE__ */ new Set([...rawModels]));
    const preferred = spec.models.filter((m) => deduped.includes(m));
    const rest = deduped.filter((m) => !preferred.includes(m)).sort();
    const finalModels = (preferred.length > 0 || rest.length > 0 ? [...preferred, ...rest] : [...spec.models]).slice(0, 60);
    return { ok: true, provider: spec.id, models: finalModels, live: rawModels.length > 0 };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || "Modellar ro\u2018yxati xatosi");
    if (/abort/i.test(msg)) {
      return { ok: false, error: `${spec.shortName} javob berishga kechikdi (timeout).` };
    }
    return { ok: false, error: scrubApiSecrets(msg) };
  } finally {
    clearTimeout(timer);
  }
}
async function callSingleModel(params) {
  const { spec, baseUrl, model, apiKey, systemInstruction, history, incomingText, maxTokens, temperature, signal } = params;
  if (spec.protocol === "gemini") {
    const contents = [
      ...history.map((h) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: h.text.slice(0, 600) }]
      })),
      { role: "user", parts: [{ text: incomingText.slice(0, 1e3) }] }
    ];
    const generationConfig = { maxOutputTokens: maxTokens };
    if (!isGeminiModernSamplingModel(model)) {
      generationConfig.temperature = temperature;
    }
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res2 = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig
      })
    });
    const json2 = await res2.json().catch(() => null);
    if (!res2.ok) {
      const errObj = json2?.error;
      const errText = scrubApiSecrets(errObj?.message || `Gemini HTTP ${res2.status}`);
      return {
        ok: false,
        status: res2.status,
        error: errText,
        retryModel: isModelUnavailableError(res2.status, errText)
      };
    }
    const candidates = Array.isArray(json2?.candidates) ? json2.candidates : [];
    const parts = candidates[0]?.content?.parts || [];
    const text2 = parts.map((p) => p.text || "").join("").trim();
    if (!text2) return { ok: false, status: 502, error: "Gemini bo\u2018sh javob qaytardi.", retryModel: false };
    return { ok: true, text: text2.slice(0, 1500) };
  }
  if (spec.protocol === "anthropic") {
    const messages2 = [
      ...history.map((h) => ({
        role: h.role === "assistant" ? "assistant" : "user",
        content: h.text.slice(0, 600)
      })),
      { role: "user", content: incomingText.slice(0, 1e3) }
    ];
    const res2 = await fetch(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      signal,
      body: JSON.stringify({
        model,
        system: systemInstruction,
        max_tokens: maxTokens,
        messages: messages2
      })
    });
    const json2 = await res2.json().catch(() => null);
    if (!res2.ok) {
      const errObj = json2?.error;
      const errText = scrubApiSecrets(errObj?.message || `Claude HTTP ${res2.status}`);
      return {
        ok: false,
        status: res2.status,
        error: errText,
        retryModel: isModelUnavailableError(res2.status, errText)
      };
    }
    const blocks = Array.isArray(json2?.content) ? json2.content : [];
    const text2 = blocks.map((b) => b.text || "").join("").trim();
    if (!text2) return { ok: false, status: 502, error: "Claude bo\u2018sh javob qaytardi.", retryModel: false };
    return { ok: true, text: text2.slice(0, 1500) };
  }
  const messages = [
    { role: "system", content: systemInstruction },
    ...history.map((h) => ({
      role: h.role === "assistant" ? "assistant" : "user",
      content: h.text.slice(0, 600)
    })),
    { role: "user", content: incomingText.slice(0, 1e3) }
  ];
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`
  };
  if (spec.id === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || "https://botusta.onrender.com";
    headers["X-Title"] = "BotUsta Auto-Reply";
  }
  const sendOpenAi = async (useModernTokenParam, omitTemp) => {
    const body = { model, messages };
    if (useModernTokenParam) {
      body.max_completion_tokens = maxTokens;
    } else {
      body.max_tokens = maxTokens;
    }
    if (!omitTemp) {
      body.temperature = temperature;
    }
    const r = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => null);
    return { r, j };
  };
  const preferModern = spec.id === "openai" && /^(gpt-6|o\d)/i.test(model);
  let { r: res, j: json } = await sendOpenAi(preferModern, preferModern);
  if (!res.ok && res.status === 400) {
    const errObj = json?.error;
    const msg = String(errObj?.message || "");
    if (/max_completion_tokens|max_tokens|temperature/i.test(msg)) {
      const retry = await sendOpenAi(!preferModern || /max_completion_tokens/i.test(msg), /temperature/i.test(msg));
      res = retry.r;
      json = retry.j;
    }
  }
  if (!res.ok) {
    const errObj = json?.error;
    const errText = scrubApiSecrets(errObj?.message || `${spec.shortName} HTTP ${res.status}`);
    return {
      ok: false,
      status: res.status,
      error: errText,
      retryModel: isModelUnavailableError(res.status, errText)
    };
  }
  const choices = Array.isArray(json?.choices) ? json.choices : [];
  const text = String(choices[0]?.message?.content || "").trim();
  if (!text) return { ok: false, status: 502, error: `${spec.shortName} bo\u2018sh javob qaytardi.`, retryModel: false };
  return { ok: true, text: text.slice(0, 1500) };
}
async function generateAiReply(params) {
  const apiKey = String(params.apiKey || "").trim();
  if (!apiKey) {
    return { ok: false, error: "AI API kaliti kiritilmagan." };
  }
  const normalizedCfg = {
    ...params.config,
    customBaseUrl: params.config.customBaseUrl ? normalizeCustomBaseUrl(params.config.customBaseUrl) : ""
  };
  const { spec, baseUrl, model: primaryModel } = resolveEndpointAndModel(normalizedCfg, apiKey);
  if (!baseUrl || !isSafeCustomHttpsUrl(baseUrl)) {
    return { ok: false, error: "AI server manzili (HTTPS URL) noto\u2018g\u2018ri yoki ruxsat etilmagan." };
  }
  const systemInstruction = buildSystemInstruction(
    normalizedCfg,
    params.ownerName,
    params.senderName
  );
  const history = (normalizedCfg.rememberContext ? params.history || [] : []).slice(-6);
  const maxTokens = maxTokensForLength(normalizedCfg.length);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18e3);
  const startedAt = Date.now();
  const tried = /* @__PURE__ */ new Set();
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
        signal: ctrl.signal
      });
      if (attempt.ok) {
        return {
          ok: true,
          text: attempt.text,
          provider: spec.id,
          model: candidateModel,
          usedFallback: i > 0,
          latencyMs: Math.max(1, Date.now() - startedAt)
        };
      }
      lastError = attempt.error;
      if (!attempt.retryModel) {
        return { ok: false, error: attempt.error };
      }
      shouldTryLiveDiscovery = true;
    }
    if (shouldTryLiveDiscovery && spec.id !== "perplexity") {
      const liveList = await fetchProviderModels({
        apiKey,
        provider: spec.id,
        customBaseUrl: normalizedCfg.customBaseUrl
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
            signal: ctrl.signal
          });
          if (retry.ok) {
            return {
              ok: true,
              text: retry.text,
              provider: spec.id,
              model: freshCandidate,
              usedFallback: true,
              latencyMs: Math.max(1, Date.now() - startedAt)
            };
          }
          lastError = retry.error;
        }
      }
    }
    return { ok: false, error: lastError };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || "AI ulanish xatosi");
    if (/abort/i.test(msg)) {
      return { ok: false, error: `${spec.shortName} javob berishga kechikdi (timeout).` };
    }
    return { ok: false, error: scrubApiSecrets(msg) };
  } finally {
    clearTimeout(timer);
  }
}
async function testAiConnection(params) {
  const cleanKey = String(params.apiKey || "").trim();
  if (cleanKey.length < 8) {
    return { ok: false, error: "API kalit juda qisqa. To\u2018liq kalitni kiriting." };
  }
  const merged = safeAiPersonaConfig(params.config);
  const detectedProvider = detectProviderFromKey(cleanKey, merged.provider, merged.customBaseUrl);
  const spec = AI_PROVIDER_SPECS[detectedProvider];
  const finalCfg = {
    ...merged,
    provider: detectedProvider,
    model: merged.model || spec.defaultModel,
    apiKeyMasked: maskApiKey(cleanKey)
  };
  const result = await generateAiReply({
    apiKey: cleanKey,
    config: finalCfg,
    ownerName: params.ownerName || "Egasi",
    senderName: "Test Mijoz",
    incomingText: "Salom! Qisqacha o\u2018zingni tanishtir."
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
    latencyMs: result.latencyMs
  };
}

// server/cryptoBox.ts
import crypto2 from "node:crypto";

// server/db.ts
import fs2 from "node:fs";
import path2 from "node:path";
import { Pool } from "pg";
var VALID_ORDER_STATUSES = /* @__PURE__ */ new Set([
  "new",
  "confirmed",
  "shipping",
  "done",
  "cancelled"
]);
var DATA_DIR = path2.resolve(process.cwd(), "data");
var STORE_FILE = path2.join(DATA_DIR, "botusta-store.json");
var pool = null;
var mode = "file";
var lastDbMessage = "Lokal fayl bazasi faol (data/botusta-store.json).";
var memBots = /* @__PURE__ */ new Map();
var memAppBots = /* @__PURE__ */ new Map();
var memCatalogItems = /* @__PURE__ */ new Map();
var memBroadcasts = /* @__PURE__ */ new Map();
var memOrders = /* @__PURE__ */ new Map();
var memSubscribers = /* @__PURE__ */ new Map();
var memSessions = /* @__PURE__ */ new Map();
var memAuthSessions = /* @__PURE__ */ new Map();
var memSettings = /* @__PURE__ */ new Map();
var flushTimer = null;
function scheduleDiskFlush() {
  if (mode === "postgres") return;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    writeDiskSnapshotSync();
  }, 150);
  flushTimer.unref?.();
}
function flushDiskSnapshotSync() {
  if (mode === "postgres") return;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  writeDiskSnapshotSync();
}
function writeDiskSnapshotSync() {
  try {
    if (!fs2.existsSync(DATA_DIR)) {
      fs2.mkdirSync(DATA_DIR, { recursive: true });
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
      settings: Array.from(memSettings.entries())
    };
    const tmpFile = `${STORE_FILE}.tmp`;
    fs2.writeFileSync(tmpFile, JSON.stringify(payload), "utf8");
    fs2.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn("BotUsta file store write warning:", scrubDbError(err));
  }
}
function loadDiskSnapshotSync() {
  try {
    if (!fs2.existsSync(STORE_FILE)) return;
    const raw = fs2.readFileSync(STORE_FILE, "utf8");
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.bots)) {
      for (const b of parsed.bots) {
        if (b?.botId) memBots.set(b.botId, b);
      }
    }
    if (Array.isArray(parsed.appBots)) {
      for (const b of parsed.appBots) {
        if (b?.id) memAppBots.set(b.id, b);
      }
    }
    if (Array.isArray(parsed.catalogItems)) {
      for (const i of parsed.catalogItems) {
        if (i?.id) memCatalogItems.set(i.id, i);
      }
    }
    if (Array.isArray(parsed.broadcasts)) {
      for (const bc of parsed.broadcasts) {
        if (bc?.id) memBroadcasts.set(bc.id, bc);
      }
    }
    if (Array.isArray(parsed.orders)) {
      for (const o of parsed.orders) {
        if (o?.id) memOrders.set(o.id, o);
      }
    }
    if (Array.isArray(parsed.subscribers)) {
      for (const s of parsed.subscribers) {
        if (s?.botId && Number.isFinite(s.telegramUserId)) {
          memSubscribers.set(`${s.botId}:${s.telegramUserId}`, s);
        }
      }
    }
    if (Array.isArray(parsed.liveSessions)) {
      for (const ls of parsed.liveSessions) {
        if (ls?.sessionKey) memSessions.set(ls.sessionKey, ls);
      }
    }
    if (Array.isArray(parsed.authSessions)) {
      for (const as of parsed.authSessions) {
        if (as?.sid) memAuthSessions.set(as.sid, as);
      }
    }
    if (Array.isArray(parsed.settings)) {
      for (const entry of parsed.settings) {
        if (Array.isArray(entry) && typeof entry[0] === "string") {
          memSettings.set(entry[0], entry[1]);
        }
      }
    }
    console.log(
      `BotUsta DB: Loaded disk store (${memAppBots.size} bots, ${memCatalogItems.size} items, ${memOrders.size} orders, ${memAuthSessions.size} sessions).`
    );
  } catch (err) {
    console.warn("BotUsta file store read warning:", scrubDbError(err));
  }
}
function shouldUseSsl(connectionString) {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
    if (parsed.searchParams.get("sslmode") === "disable") return false;
    return true;
  } catch {
    return !/localhost|127\.0\.0\.1/i.test(connectionString);
  }
}
function normalizeOrderStatus(raw) {
  const s = String(raw || "").toLowerCase();
  return VALID_ORDER_STATUSES.has(s) ? s : "new";
}
function getOrderStatusLabel(status) {
  switch (status) {
    case "confirmed":
      return "Tasdiqlangan";
    case "shipping":
      return "Yetkazishda";
    case "done":
      return "Yakunlangan";
    case "cancelled":
      return "Bekor qilingan";
    default:
      return "Yangi";
  }
}
function getOrderStatusEmoji(status) {
  switch (status) {
    case "confirmed":
      return "\u2705";
    case "shipping":
      return "\u{1F69A}";
    case "done":
      return "\u{1F389}";
    case "cancelled":
      return "\u274C";
    default:
      return "\u{1F195}";
  }
}
function scrubDbError(err) {
  const raw = err instanceof Error ? err.message : String(err || "DB xatosi");
  return raw.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "[DATABASE_URL]").replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, "[REDACTED]").slice(0, 180);
}
async function initDatabase() {
  const connectionString = String(process.env.DATABASE_URL || "").trim();
  if (!connectionString) {
    loadDiskSnapshotSync();
    mode = "file";
    pool = null;
    lastDbMessage = "DATABASE_URL sozlanmagan \u2014 lokal fayl bazasi faol (ma\u2019lumotlar restartdan keyin ham saqlanadi).";
    return getDbHealth();
  }
  const tryConnectPool = async (useSsl) => {
    const config = {
      connectionString,
      max: 12,
      idleTimeoutMillis: 3e4,
      connectionTimeoutMillis: 15e3
    };
    if (useSsl) {
      config.ssl = { rejectUnauthorized: false };
    }
    const candidate = new Pool(config);
    candidate.on("error", (err) => {
      console.error("BotUsta DB pool error:", scrubDbError(err));
    });
    try {
      await candidate.query("SELECT 1");
      return candidate;
    } catch (err) {
      await candidate.end().catch(() => {
      });
      throw err;
    }
  };
  try {
    const preferSsl = shouldUseSsl(connectionString);
    let candidate;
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
    mode = "postgres";
    lastDbMessage = "Render PostgreSQL muvaffaqiyatli ulandi.";
    console.log("BotUsta DB: Render PostgreSQL connected and all tables ready.");
  } catch (err) {
    loadDiskSnapshotSync();
    mode = "file";
    pool = null;
    lastDbMessage = `PostgreSQL ulanmadi (${scrubDbError(err)}). Lokal fayl bazasi faol.`;
    console.warn("BotUsta DB warning:", lastDbMessage);
  }
  return getDbHealth();
}
async function getDbHealth() {
  const configured = Boolean(String(process.env.DATABASE_URL || "").trim());
  const tables = [
    "bots",
    "app_bots",
    "catalog_items",
    "bot_broadcasts",
    "bot_orders",
    "bot_subscribers",
    "live_sessions",
    "auth_sessions",
    "app_settings"
  ];
  if (mode === "postgres" && pool) {
    try {
      const [b, ab, ci, o, s, au] = await Promise.all([
        pool.query("SELECT COUNT(*)::text AS cnt FROM bots"),
        pool.query("SELECT COUNT(*)::text AS cnt FROM app_bots"),
        pool.query("SELECT COUNT(*)::text AS cnt FROM catalog_items"),
        pool.query("SELECT COUNT(*)::text AS cnt FROM bot_orders"),
        pool.query("SELECT COUNT(*)::text AS cnt FROM bot_subscribers"),
        pool.query("SELECT COUNT(*)::text AS cnt FROM auth_sessions")
      ]);
      return {
        ok: true,
        mode: "postgres",
        configured,
        message: lastDbMessage,
        tables,
        counts: {
          bots: Number(b.rows[0]?.cnt || 0),
          appBots: Number(ab.rows[0]?.cnt || 0),
          items: Number(ci.rows[0]?.cnt || 0),
          orders: Number(o.rows[0]?.cnt || 0),
          subscribers: Number(s.rows[0]?.cnt || 0),
          sessions: Number(au.rows[0]?.cnt || 0)
        }
      };
    } catch (err) {
      return {
        ok: false,
        mode: "postgres",
        configured,
        message: scrubDbError(err),
        tables,
        counts: {
          bots: memBots.size,
          appBots: memAppBots.size,
          items: memCatalogItems.size,
          orders: memOrders.size,
          subscribers: memSubscribers.size,
          sessions: memAuthSessions.size
        }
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
      sessions: memAuthSessions.size
    }
  };
}
function mapBotRow(row) {
  const channels = Array.isArray(row.force_sub_channels) ? row.force_sub_channels.map((c) => String(c)) : [];
  const adminIds = Array.isArray(row.admin_ids) ? row.admin_ids.map((n) => Number(n)).filter((n) => Number.isFinite(n)) : [];
  return {
    botId: String(row.bot_id || ""),
    ownerSession: String(row.owner_session || ""),
    name: String(row.name || ""),
    username: String(row.username || ""),
    category: String(row.category || ""),
    templateId: String(row.template_id || ""),
    accentColor: String(row.accent_color || "#0284C7"),
    currency: String(row.currency || "UZS"),
    forceSubEnabled: Boolean(row.force_sub_enabled),
    forceSubChannels: channels,
    adminIds,
    updatedAtMs: Number(row.updated_at_ms || 0)
  };
}
function mapOrderRow(row) {
  const src = String(row.source || "telegram");
  return {
    id: String(row.id || ""),
    orderNumber: String(row.order_number || ""),
    botId: String(row.bot_id || ""),
    botName: String(row.bot_name || ""),
    ownerSession: String(row.owner_session || ""),
    customerName: String(row.customer_name || "Mijoz"),
    customerUsername: String(row.customer_username || ""),
    customerPhone: String(row.customer_phone || ""),
    itemsSummary: String(row.items_summary || ""),
    itemCount: Number(row.item_count || 0),
    subtotal: Number(row.subtotal || 0),
    discount: Number(row.discount || 0),
    deliveryFee: Number(row.delivery_fee || 0),
    total: Number(row.total || 0),
    currency: String(row.currency || "UZS"),
    promoCode: String(row.promo_code || ""),
    paymentMethod: String(row.payment_method || "cash"),
    status: normalizeOrderStatus(row.status),
    source: src === "miniapp" || src === "api" ? src : "telegram",
    createdAtMs: Number(row.created_at_ms || 0),
    updatedAtMs: Number(row.updated_at_ms || 0)
  };
}
async function upsertFullBot(record) {
  const clean = {
    id: String(record.id).slice(0, 64),
    ownerKey: String(record.ownerKey || "").slice(0, 128),
    data: record.data && typeof record.data === "object" ? record.data : {},
    updatedAtMs: record.updatedAtMs || Date.now()
  };
  memAppBots.set(clean.id, clean);
  if (mode === "postgres" && pool) {
    await pool.query(
      `INSERT INTO app_bots (id, owner_key, data, updated_at_ms)
       VALUES ($1, $2, $3::jsonb, $4)
       ON CONFLICT (id) DO UPDATE SET
         owner_key = EXCLUDED.owner_key,
         data = EXCLUDED.data,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [clean.id, clean.ownerKey, JSON.stringify(clean.data), clean.updatedAtMs]
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}
async function getFullBot(id) {
  const cleanId = String(id || "").trim();
  if (!cleanId) return null;
  if (mode === "postgres" && pool) {
    const res = await pool.query(
      "SELECT id, owner_key, data, updated_at_ms FROM app_bots WHERE id = $1 LIMIT 1",
      [cleanId]
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      id: String(r.id || ""),
      ownerKey: String(r.owner_key || ""),
      data: r.data && typeof r.data === "object" ? r.data : {},
      updatedAtMs: Number(r.updated_at_ms || 0)
    };
  }
  return memAppBots.get(cleanId) || null;
}
async function listFullBotsByOwner(ownerKey, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = await pool.query(
      "SELECT id, owner_key, data, updated_at_ms FROM app_bots WHERE owner_key = $1 ORDER BY updated_at_ms DESC LIMIT $2",
      [ownerKey, safeLimit]
    );
    return res.rows.map((row) => {
      const r = row;
      return {
        id: String(r.id || ""),
        ownerKey: String(r.owner_key || ""),
        data: r.data && typeof r.data === "object" ? r.data : {},
        updatedAtMs: Number(r.updated_at_ms || 0)
      };
    });
  }
  return Array.from(memAppBots.values()).filter((b) => b.ownerKey === ownerKey).sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, safeLimit);
}
async function deleteFullBotCascade(id, ownerKey) {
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
  if (mode === "postgres" && pool) {
    await pool.query("DELETE FROM catalog_items WHERE bot_id = $1 AND owner_key = $2", [id, ownerKey]);
    await pool.query("DELETE FROM bot_broadcasts WHERE bot_id = $1 AND owner_key = $2", [id, ownerKey]);
    await pool.query("DELETE FROM bot_orders WHERE bot_id = $1 AND owner_session = $2", [id, ownerKey]);
    await pool.query("DELETE FROM bots WHERE bot_id = $1", [id]);
    await pool.query("DELETE FROM app_bots WHERE id = $1 AND owner_key = $2", [id, ownerKey]);
  } else {
    scheduleDiskFlush();
  }
  return true;
}
async function upsertCatalogItemRecord(item) {
  const clean = {
    id: String(item.id).slice(0, 80),
    botId: String(item.botId).slice(0, 64),
    ownerKey: String(item.ownerKey).slice(0, 128),
    data: item.data && typeof item.data === "object" ? item.data : {},
    updatedAtMs: item.updatedAtMs || Date.now()
  };
  memCatalogItems.set(clean.id, clean);
  if (mode === "postgres" && pool) {
    await pool.query(
      `INSERT INTO catalog_items (id, bot_id, owner_key, data, updated_at_ms)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (id) DO UPDATE SET
         data = EXCLUDED.data,
         updated_at_ms = EXCLUDED.updated_at_ms
       WHERE catalog_items.owner_key = EXCLUDED.owner_key`,
      [clean.id, clean.botId, clean.ownerKey, JSON.stringify(clean.data), clean.updatedAtMs]
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}
async function listCatalogItemsByBot(botId, ownerKey, limit = 200) {
  const safeLimit = Math.min(500, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = ownerKey ? await pool.query(
      "SELECT id, bot_id, owner_key, data, updated_at_ms FROM catalog_items WHERE bot_id = $1 AND owner_key = $2 ORDER BY updated_at_ms DESC LIMIT $3",
      [botId, ownerKey, safeLimit]
    ) : await pool.query(
      "SELECT id, bot_id, owner_key, data, updated_at_ms FROM catalog_items WHERE bot_id = $1 ORDER BY updated_at_ms DESC LIMIT $2",
      [botId, safeLimit]
    );
    return res.rows.map((row) => {
      const r = row;
      return {
        id: String(r.id || ""),
        botId: String(r.bot_id || ""),
        ownerKey: String(r.owner_key || ""),
        data: r.data && typeof r.data === "object" ? r.data : {},
        updatedAtMs: Number(r.updated_at_ms || 0)
      };
    });
  }
  return Array.from(memCatalogItems.values()).filter((i) => i.botId === botId && (!ownerKey || i.ownerKey === ownerKey)).sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, safeLimit);
}
async function deleteCatalogItemRecord(itemId, botId, ownerKey) {
  const existing = memCatalogItems.get(itemId);
  if (mode !== "postgres") {
    if (!existing || existing.botId !== botId || existing.ownerKey !== ownerKey) return false;
    memCatalogItems.delete(itemId);
    scheduleDiskFlush();
    return true;
  }
  if (pool) {
    const res = await pool.query(
      "DELETE FROM catalog_items WHERE id = $1 AND bot_id = $2 AND owner_key = $3",
      [itemId, botId, ownerKey]
    );
    memCatalogItems.delete(itemId);
    return (res.rowCount || 0) > 0;
  }
  return false;
}
async function upsertBroadcastRecord(record) {
  const clean = {
    id: String(record.id).slice(0, 80),
    botId: String(record.botId).slice(0, 64),
    ownerKey: String(record.ownerKey).slice(0, 128),
    data: record.data && typeof record.data === "object" ? record.data : {},
    createdAtMs: record.createdAtMs || Date.now()
  };
  memBroadcasts.set(clean.id, clean);
  if (mode === "postgres" && pool) {
    await pool.query(
      `INSERT INTO bot_broadcasts (id, bot_id, owner_key, data, created_at_ms)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [clean.id, clean.botId, clean.ownerKey, JSON.stringify(clean.data), clean.createdAtMs]
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}
async function listBroadcastsByBot(botId, ownerKey, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = await pool.query(
      "SELECT id, bot_id, owner_key, data, created_at_ms FROM bot_broadcasts WHERE bot_id = $1 AND owner_key = $2 ORDER BY created_at_ms DESC LIMIT $3",
      [botId, ownerKey, safeLimit]
    );
    return res.rows.map((row) => {
      const r = row;
      return {
        id: String(r.id || ""),
        botId: String(r.bot_id || ""),
        ownerKey: String(r.owner_key || ""),
        data: r.data && typeof r.data === "object" ? r.data : {},
        createdAtMs: Number(r.created_at_ms || 0)
      };
    });
  }
  return Array.from(memBroadcasts.values()).filter((b) => b.botId === botId && b.ownerKey === ownerKey).sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, safeLimit);
}
async function saveAuthSession(sid, userJson) {
  const cleanSid = String(sid || "").slice(0, 128);
  if (!cleanSid) return;
  const entry = { sid: cleanSid, userJson, updatedAtMs: Date.now() };
  memAuthSessions.set(cleanSid, entry);
  if (mode === "postgres" && pool) {
    await pool.query(
      `INSERT INTO auth_sessions (sid, user_json, updated_at_ms)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (sid) DO UPDATE SET
         user_json = EXCLUDED.user_json,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [entry.sid, JSON.stringify(entry.userJson), entry.updatedAtMs]
    );
  } else {
    scheduleDiskFlush();
  }
}
async function loadAuthSession(sid) {
  const cleanSid = String(sid || "").slice(0, 128);
  if (!cleanSid) return null;
  if (memAuthSessions.has(cleanSid)) {
    return memAuthSessions.get(cleanSid) || null;
  }
  if (mode === "postgres" && pool) {
    const res = await pool.query(
      "SELECT sid, user_json, updated_at_ms FROM auth_sessions WHERE sid = $1 LIMIT 1",
      [cleanSid]
    );
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    const entry = {
      sid: String(r.sid || ""),
      userJson: r.user_json && typeof r.user_json === "object" ? r.user_json : {},
      updatedAtMs: Number(r.updated_at_ms || 0)
    };
    memAuthSessions.set(cleanSid, entry);
    return entry;
  }
  return null;
}
async function deleteAuthSession(sid) {
  const cleanSid = String(sid || "").slice(0, 128);
  if (!cleanSid) return;
  memAuthSessions.delete(cleanSid);
  if (mode === "postgres" && pool) {
    await pool.query("DELETE FROM auth_sessions WHERE sid = $1", [cleanSid]);
  } else {
    scheduleDiskFlush();
  }
}
async function upsertBotRecord(record) {
  const clean = {
    botId: String(record.botId).slice(0, 64),
    ownerSession: String(record.ownerSession || "").slice(0, 128),
    name: String(record.name || "Bot").slice(0, 100),
    username: String(record.username || "").slice(0, 64),
    category: String(record.category || "").slice(0, 60),
    templateId: String(record.templateId || "").slice(0, 64),
    accentColor: /^#[0-9a-fA-F]{6}$/.test(record.accentColor) ? record.accentColor : "#0284C7",
    currency: record.currency === "USD" ? "USD" : "UZS",
    forceSubEnabled: Boolean(record.forceSubEnabled),
    forceSubChannels: Array.isArray(record.forceSubChannels) ? record.forceSubChannels.map((c) => String(c).trim().slice(0, 80)).filter(Boolean).slice(0, 10) : [],
    adminIds: Array.isArray(record.adminIds) ? record.adminIds.filter((n) => Number.isFinite(n)).slice(0, 10) : [],
    updatedAtMs: record.updatedAtMs || Date.now()
  };
  memBots.set(clean.botId, clean);
  if (mode === "postgres" && pool) {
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
        clean.updatedAtMs
      ]
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}
async function listStoredBots(ownerSession, limit = 50) {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = ownerSession ? await pool.query(
      "SELECT * FROM bots WHERE owner_session = $1 ORDER BY updated_at_ms DESC LIMIT $2",
      [ownerSession, safeLimit]
    ) : await pool.query("SELECT * FROM bots ORDER BY updated_at_ms DESC LIMIT $1", [safeLimit]);
    return res.rows.map((r) => mapBotRow(r));
  }
  return Array.from(memBots.values()).filter((b) => !ownerSession ? true : b.ownerSession === ownerSession).sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, safeLimit);
}
async function saveOrderRecord(order) {
  const now = Date.now();
  const clean = {
    id: String(order.id).slice(0, 80),
    orderNumber: String(order.orderNumber).slice(0, 32),
    botId: String(order.botId).slice(0, 64),
    botName: String(order.botName || "Bot").slice(0, 100),
    ownerSession: String(order.ownerSession || "").slice(0, 128),
    customerName: String(order.customerName || "Mijoz").slice(0, 100),
    customerUsername: String(order.customerUsername || "").slice(0, 64),
    customerPhone: String(order.customerPhone || "").slice(0, 32),
    itemsSummary: String(order.itemsSummary || "").slice(0, 600),
    itemCount: Math.max(0, Math.round(Number(order.itemCount) || 0)),
    subtotal: Math.max(0, Number(order.subtotal) || 0),
    discount: Math.max(0, Number(order.discount) || 0),
    deliveryFee: Math.max(0, Number(order.deliveryFee) || 0),
    total: Math.max(0, Number(order.total) || 0),
    currency: order.currency === "USD" ? "USD" : "UZS",
    promoCode: String(order.promoCode || "").slice(0, 32),
    paymentMethod: String(order.paymentMethod || "cash").slice(0, 32),
    status: normalizeOrderStatus(order.status),
    source: order.source === "miniapp" || order.source === "api" ? order.source : "telegram",
    createdAtMs: order.createdAtMs || now,
    updatedAtMs: order.updatedAtMs || now
  };
  memOrders.set(clean.id, clean);
  if (memOrders.size > 1e3) {
    const oldestKey = Array.from(memOrders.values()).sort((a, b) => a.createdAtMs - b.createdAtMs)[0]?.id;
    if (oldestKey) memOrders.delete(oldestKey);
  }
  if (mode === "postgres" && pool) {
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
        clean.updatedAtMs
      ]
    );
  } else {
    scheduleDiskFlush();
  }
  return clean;
}
async function listStoredOrders(filter) {
  const safeLimit = Math.min(200, Math.max(1, Math.round(filter?.limit || 50)));
  if (mode === "postgres" && pool) {
    if (filter?.botId && filter?.ownerSession) {
      const res2 = await pool.query(
        "SELECT * FROM bot_orders WHERE bot_id = $1 AND owner_session = $2 ORDER BY created_at_ms DESC LIMIT $3",
        [filter.botId, filter.ownerSession, safeLimit]
      );
      return res2.rows.map((r) => mapOrderRow(r));
    }
    if (filter?.botId) {
      const res2 = await pool.query(
        "SELECT * FROM bot_orders WHERE bot_id = $1 ORDER BY created_at_ms DESC LIMIT $2",
        [filter.botId, safeLimit]
      );
      return res2.rows.map((r) => mapOrderRow(r));
    }
    if (filter?.ownerSession) {
      const res2 = await pool.query(
        "SELECT * FROM bot_orders WHERE owner_session = $1 ORDER BY created_at_ms DESC LIMIT $2",
        [filter.ownerSession, safeLimit]
      );
      return res2.rows.map((r) => mapOrderRow(r));
    }
    const res = await pool.query(
      "SELECT * FROM bot_orders ORDER BY created_at_ms DESC LIMIT $1",
      [safeLimit]
    );
    return res.rows.map((r) => mapOrderRow(r));
  }
  return Array.from(memOrders.values()).filter((o) => {
    if (filter?.botId && o.botId !== filter.botId) return false;
    if (filter?.ownerSession && o.ownerSession !== filter.ownerSession) return false;
    return true;
  }).sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, safeLimit);
}
async function updateOrderStatus(idOrNumber, status, scope) {
  const cleanStatus = normalizeOrderStatus(status);
  const now = Date.now();
  if (mode === "postgres" && pool) {
    const where = ["(id = $1 OR order_number = $1)"];
    const params = [idOrNumber, cleanStatus, now];
    if (scope?.botId) {
      params.push(scope.botId);
      where.push(`bot_id = $${params.length}`);
    }
    if (scope?.ownerSession) {
      params.push(scope.ownerSession);
      where.push(`owner_session = $${params.length}`);
    }
    const res = await pool.query(
      `UPDATE bot_orders SET status = $2, updated_at_ms = $3 WHERE ${where.join(" AND ")} RETURNING *`,
      params
    );
    if (res.rows.length > 0) {
      const updated = mapOrderRow(res.rows[0]);
      memOrders.set(updated.id, updated);
      return updated;
    }
    return null;
  }
  for (const order of memOrders.values()) {
    if (order.id !== idOrNumber && order.orderNumber !== idOrNumber) continue;
    if (scope?.botId && order.botId !== scope.botId) continue;
    if (scope?.ownerSession && order.ownerSession !== scope.ownerSession) continue;
    const next = { ...order, status: cleanStatus, updatedAtMs: now };
    memOrders.set(next.id, next);
    scheduleDiskFlush();
    return next;
  }
  return null;
}
async function upsertSubscriber(sub) {
  const key = `${sub.botId}:${sub.telegramUserId}`;
  const clean = {
    botId: String(sub.botId).slice(0, 64),
    telegramUserId: Number(sub.telegramUserId),
    firstName: String(sub.firstName || "").slice(0, 80),
    username: String(sub.username || "").slice(0, 64),
    lastSeenAtMs: sub.lastSeenAtMs || Date.now(),
    messageCount: Math.max(1, Math.round(Number(sub.messageCount) || 1))
  };
  if (!Number.isFinite(clean.telegramUserId)) return;
  memSubscribers.set(key, clean);
  if (mode === "postgres" && pool) {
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
        clean.messageCount
      ]
    );
  } else {
    scheduleDiskFlush();
  }
}
async function listSubscribers(botId, limit = 100) {
  const safeLimit = Math.min(500, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = botId ? await pool.query(
      "SELECT bot_id, telegram_user_id, first_name, username, last_seen_at_ms, message_count FROM bot_subscribers WHERE bot_id = $1 ORDER BY last_seen_at_ms DESC LIMIT $2",
      [botId, safeLimit]
    ) : await pool.query(
      "SELECT bot_id, telegram_user_id, first_name, username, last_seen_at_ms, message_count FROM bot_subscribers ORDER BY last_seen_at_ms DESC LIMIT $1",
      [safeLimit]
    );
    return res.rows.map((r) => {
      const row = r;
      return {
        botId: String(row.bot_id || ""),
        telegramUserId: Number(row.telegram_user_id || 0),
        firstName: String(row.first_name || ""),
        username: String(row.username || ""),
        lastSeenAtMs: Number(row.last_seen_at_ms || 0),
        messageCount: Number(row.message_count || 1)
      };
    });
  }
  return Array.from(memSubscribers.values()).filter((s) => !botId ? true : s.botId === botId).sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs).slice(0, safeLimit);
}
async function saveLiveSession(session) {
  const clean = {
    sessionKey: String(session.sessionKey).slice(0, 128),
    ownerSession: String(session.ownerSession || "").slice(0, 128),
    kind: session.kind === "userbot" ? "userbot" : "bot_meta",
    payload: session.payload && typeof session.payload === "object" ? session.payload : {},
    updatedAtMs: session.updatedAtMs || Date.now()
  };
  memSessions.set(clean.sessionKey, clean);
  if (mode === "postgres" && pool) {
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
        clean.updatedAtMs
      ]
    );
  } else {
    scheduleDiskFlush();
  }
}
async function listLiveSessionsByKind(kind, limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Math.round(limit)));
  if (mode === "postgres" && pool) {
    const res = await pool.query(
      "SELECT session_key, owner_session, kind, payload, updated_at_ms FROM live_sessions WHERE kind = $1 ORDER BY updated_at_ms DESC LIMIT $2",
      [kind, safeLimit]
    );
    return res.rows.map((row) => {
      const r = row;
      return {
        sessionKey: String(r.session_key || ""),
        ownerSession: String(r.owner_session || ""),
        kind: r.kind === "userbot" ? "userbot" : "bot_meta",
        payload: r.payload && typeof r.payload === "object" ? r.payload : {},
        updatedAtMs: Number(r.updated_at_ms || 0)
      };
    });
  }
  return Array.from(memSessions.values()).filter((s) => s.kind === kind).sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, safeLimit);
}
async function deleteLiveSession(sessionKey) {
  memSessions.delete(sessionKey);
  if (mode === "postgres" && pool) {
    await pool.query("DELETE FROM live_sessions WHERE session_key = $1", [sessionKey]);
  } else {
    scheduleDiskFlush();
  }
}
async function getAppSetting(key, fallback) {
  const cleanKey = String(key || "").trim().slice(0, 64);
  if (!cleanKey) return fallback;
  if (mode === "postgres" && pool) {
    try {
      const res = await pool.query("SELECT value FROM app_settings WHERE key = $1 LIMIT 1", [cleanKey]);
      if (res.rows.length > 0) {
        const val = res.rows[0].value;
        if (val !== void 0 && val !== null) {
          memSettings.set(cleanKey, val);
          return val;
        }
      }
      return fallback;
    } catch {
    }
  }
  return memSettings.has(cleanKey) ? memSettings.get(cleanKey) : fallback;
}
async function setAppSetting(key, value) {
  const cleanKey = String(key || "").trim().slice(0, 64);
  if (!cleanKey) return value;
  memSettings.set(cleanKey, value);
  if (mode === "postgres" && pool) {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at_ms)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_at_ms = EXCLUDED.updated_at_ms`,
      [cleanKey, JSON.stringify(value), Date.now()]
    );
  } else {
    scheduleDiskFlush();
  }
  return value;
}

// server/cryptoBox.ts
var SETTING_KEY = "botusta_master_key_v1";
var cachedKey = null;
async function getMasterKey() {
  if (cachedKey) return cachedKey;
  const envSecret = String(process.env.SESSION_SECRET || "").trim();
  if (envSecret.length >= 16) {
    cachedKey = crypto2.createHash("sha256").update(envSecret).digest();
    return cachedKey;
  }
  try {
    const stored = await getAppSetting(SETTING_KEY, null);
    if (stored && typeof stored.keyB64 === "string") {
      const buf = Buffer.from(stored.keyB64, "base64");
      if (buf.length === 32) {
        cachedKey = buf;
        return cachedKey;
      }
    }
    const generated = crypto2.randomBytes(32);
    await setAppSetting(SETTING_KEY, { keyB64: generated.toString("base64") });
    cachedKey = generated;
    return cachedKey;
  } catch {
    cachedKey = crypto2.randomBytes(32);
    return cachedKey;
  }
}
async function encryptSecret(plaintext) {
  if (!plaintext) return "";
  const key = await getMasterKey();
  const iv = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}
async function decryptSecret(envelope) {
  if (!envelope || typeof envelope !== "string") return "";
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return "";
  try {
    const key = await getMasterKey();
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const data = Buffer.from(parts[3], "base64");
    const decipher = crypto2.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    return "";
  }
}

// server/platformPlans.ts
var PLAN_FEATURE_CATALOG = [
  {
    key: "live_clock",
    label: "Jonli soat & Avto-Bio",
    description: "Telegram ism/familiya va Bio da real vaqtda yangilanuvchi soat hamda Always Online.",
    category: "bot",
    emoji: "\u{1F552}"
  },
  {
    key: "personal_autoreply",
    label: "Shaxsiy avto-javob",
    description: "Shaxsiy profilga yozganlarga kalit-so\u2018zli, ish vaqtidan tashqari 24/7 javob berish.",
    category: "bot",
    emoji: "\u{1F4AC}"
  },
  {
    key: "platform_ai",
    label: "Admin AI API dan foydalanish",
    description: "Foydalanuvchi o\u2018z API kalitisiz admin panelidagi AI API dan foydalanadi.",
    category: "ai",
    emoji: "\u{1F9E0}"
  },
  {
    key: "ai_autoreply",
    label: "Shaxsiy AI avto-javob",
    description: "O\u2018z API kalitini ulab, AI fe\u2019l-atvorini sozlash va 24/7 javob berish.",
    category: "ai",
    emoji: "\u{1F916}"
  },
  {
    key: "miniapp",
    label: "Telegram Mini Ilova",
    description: "Katalog, savatcha, video/musiqa pleyer va zamonaviy Mini App oynasi.",
    category: "bot",
    emoji: "\u{1F4F1}"
  },
  {
    key: "force_sub",
    label: "Majburiy obuna",
    description: "Botdan foydalanishdan oldin homiy kanallarga obuna tekshirish.",
    category: "growth",
    emoji: "\u{1F4E2}"
  },
  {
    key: "payments",
    label: "To\u2018lov tizimlari",
    description: "Click, Payme, Uzum, Paynet, Telegram Stars va naqd to\u2018lovlar.",
    category: "monetization",
    emoji: "\u{1F4B3}"
  },
  {
    key: "promocodes",
    label: "Promokod va chegirmalar",
    description: "Aksiya kodlari, keshbek va maxsus chegirma kuponlari.",
    category: "monetization",
    emoji: "\u{1F39F}\uFE0F"
  },
  {
    key: "broadcast",
    label: "Obunachilarga rassilka",
    description: "Barcha bot foydalanuvchilariga bir bosishda xabar yuborish.",
    category: "growth",
    emoji: "\u{1F4E8}"
  },
  {
    key: "cinema_hd",
    label: "Kino va Musiqa HD katalog",
    description: "Cheksiz kino kodlari, seriallar, anime va musiqa kutubxonasi.",
    category: "bot",
    emoji: "\u{1F3AC}"
  },
  {
    key: "analytics",
    label: "Kengaytirilgan statistika",
    description: "Kunlik buyurtmalar, tushum grafiklari va eng faol mijozlar tahlili.",
    category: "growth",
    emoji: "\u{1F4CA}"
  },
  {
    key: "custom_branding",
    label: "Shaxsiy brending",
    description: "BotUsta belgisini olib tashlab, o\u2018z logo va nomingizni qo\u2018yish.",
    category: "monetization",
    emoji: "\u2728"
  },
  {
    key: "team_access",
    label: "Jamoa / Ko\u2018p admin",
    description: "Bir nechta administrator va operatorlarni botga biriktirish.",
    category: "bot",
    emoji: "\u{1F465}"
  },
  {
    key: "priority_support",
    label: "24/7 ustuvor yordam",
    description: "Shaxsiy yordamchi va tezkor sozlash ko\u2018magi.",
    category: "growth",
    emoji: "\u{1F6E1}\uFE0F"
  }
];
var VALID_FEATURE_KEYS = new Set(PLAN_FEATURE_CATALOG.map((f) => f.key));
var PLATFORM_PLANS_SETTING_KEY = "platform_plans";
var USER_ASSIGNMENTS_SETTING_KEY = "user_plan_assignments_v1";
var ADMIN_AI_POOL_SETTING_KEY = "admin_ai_pool_v1";
var DAILY_AI_USAGE_SETTING_KEY = "platform_ai_daily_usage_v1";
var DEFAULT_PLATFORM_PLANS = [
  {
    id: "plan-start-free",
    name: "Start",
    emoji: "\u{1F331}",
    badge: "Bepul",
    description: "BotUsta bilan tanishish va birinchi Telegram botni ishga tushirish uchun.",
    price: 0,
    oldPrice: 0,
    currency: "UZS",
    billingPeriod: "free",
    annualDiscountPct: 0,
    maxBots: 1,
    maxSubscribers: 500,
    aiDailyLimit: 0,
    features: ["miniapp"],
    perks: [
      "1 ta faol bot va Mini Ilova",
      "42 ta tayyor shablon bilan tanishish",
      "Standart buyurtmalar paneli",
      "Jonli soat va AI \u2014 pullik tariflarda"
    ],
    highlight: false,
    active: true,
    ctaLabel: "Bepul boshlash",
    ctaUrl: "",
    sortOrder: 1
  },
  {
    id: "plan-pro-studio",
    name: "Pro",
    emoji: "\u26A1",
    badge: "Ommabop",
    description: "Faol do\u2018kon, kino/musiqa kanali va kichik biznes egalari uchun ideal tarif.",
    price: 99e3,
    oldPrice: 149e3,
    currency: "UZS",
    billingPeriod: "monthly",
    annualDiscountPct: 20,
    maxBots: 5,
    maxSubscribers: 15e3,
    aiDailyLimit: 250,
    features: [
      "live_clock",
      "personal_autoreply",
      "platform_ai",
      "ai_autoreply",
      "miniapp",
      "force_sub",
      "payments",
      "promocodes",
      "broadcast",
      "cinema_hd",
      "analytics"
    ],
    perks: [
      "Jonli soat, Avto-Bio & Shaxsiy avto-javob",
      "Admin AI API: kuniga 250 ta javob",
      "5 tagacha faol jonli bot",
      "Majburiy obuna va VIP kanal nazorati",
      "Click, Payme, Uzum, Stars to\u2018lovlari"
    ],
    highlight: true,
    active: true,
    ctaLabel: "Pro tanlash",
    ctaUrl: "",
    sortOrder: 2
  },
  {
    id: "plan-vip-empire",
    name: "VIP Biznes",
    emoji: "\u{1F451}",
    badge: "Maksimal",
    description: "Agentliklar, katta kanallar va cheksiz o\u2018sish uchun to\u2018liq imkoniyatlar.",
    price: 249e3,
    oldPrice: 349e3,
    currency: "UZS",
    billingPeriod: "monthly",
    annualDiscountPct: 25,
    maxBots: 25,
    maxSubscribers: 1e5,
    aiDailyLimit: 2e3,
    features: [
      "live_clock",
      "personal_autoreply",
      "platform_ai",
      "ai_autoreply",
      "miniapp",
      "force_sub",
      "payments",
      "promocodes",
      "broadcast",
      "cinema_hd",
      "analytics",
      "custom_branding",
      "team_access",
      "priority_support"
    ],
    perks: [
      "Barcha 14 ta funksiya to\u2018liq ochiq",
      "Admin AI API: kuniga 2 000 ta javob",
      "25 tagacha faol bot va jamoa ishi",
      "Jonli soat, Avto-javob & Shaxsiy brending",
      "24/7 tezkor admin aloqasi"
    ],
    highlight: false,
    active: true,
    ctaLabel: "VIP ulash",
    ctaUrl: "",
    sortOrder: 3
  }
];
var ADMIN_PLAN_IDEAS = [
  {
    id: "idea-trial-7d",
    title: "7 kunlik AI Sinov tarifi",
    strategy: "Arzon kirish narxi + kuniga 50 ta Admin AI javob mijoz qo\u2018rquvini yo\u2018qotadi va Pro ga o\u2018tishni 2x oshiradi.",
    preset: {
      name: "Sinov 7 kun",
      emoji: "\u{1F9EA}",
      badge: "Sinov",
      description: "Barcha Pro funksiyalar va Admin AI API ni 7 kun sinab ko\u2018ring.",
      price: 19e3,
      oldPrice: 49e3,
      currency: "UZS",
      billingPeriod: "once",
      annualDiscountPct: 0,
      maxBots: 2,
      maxSubscribers: 2e3,
      aiDailyLimit: 50,
      features: ["platform_ai", "ai_autoreply", "miniapp", "force_sub", "payments"],
      perks: [
        "Admin AI API: kuniga 50 ta javob",
        "7 kun barcha Pro funksiyalar ochiq",
        "2 tagacha jonli bot ulash",
        "Tezkor ishga tushirish yordami"
      ],
      highlight: false,
      ctaLabel: "Sinab ko\u2018rish"
    }
  },
  {
    id: "idea-kino-vip",
    title: "Kino & Serial egasi paketi",
    strategy: "Kino kanal adminlari uchun majburiy obuna + HD kino kodi + kuniga 100 ta AI javob.",
    preset: {
      name: "Kino Pro",
      emoji: "\u{1F3AC}",
      badge: "Hit",
      description: "Kino, serial va anime kanallari uchun kodli qidiruv va VIP obuna tizimi.",
      price: 79e3,
      oldPrice: 12e4,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 20,
      maxBots: 3,
      maxSubscribers: 25e3,
      aiDailyLimit: 100,
      features: ["platform_ai", "miniapp", "force_sub", "cinema_hd", "broadcast", "payments"],
      perks: [
        "Cheksiz kino va serial kodlari",
        "Admin AI API: kuniga 100 ta javob",
        "Majburiy obuna (homiy kanallar)",
        "Haftalik obunachilar rassilkasi"
      ],
      highlight: true,
      ctaLabel: "Kino Pro olish"
    }
  },
  {
    id: "idea-ai-only",
    title: "Faqat AI Avto-javob paketi",
    strategy: "O\u2018z Telegram profiliga API kalit topolmaydigan biznesmenlarga tayyor Admin AI API ulangan arzon tarif.",
    preset: {
      name: "AI Yordamchi",
      emoji: "\u{1F9E0}",
      badge: "AI Hit",
      description: "API kalit izlamang \u2014 shaxsiy profilingizga 1 bosishda Admin AI ni ulang.",
      price: 59e3,
      oldPrice: 99e3,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 20,
      maxBots: 1,
      maxSubscribers: 5e3,
      aiDailyLimit: 500,
      features: ["live_clock", "personal_autoreply", "platform_ai", "ai_autoreply", "analytics"],
      perks: [
        "Admin AI API: kuniga 500 ta aqlli javob",
        "Jonli soat & Shaxsiy avto-javob",
        "O\u2018z AI fe\u2019l-atvorini sozlash",
        "24/7 uzluksiz javob berish"
      ],
      highlight: true,
      ctaLabel: "AI ni ulash"
    }
  },
  {
    id: "idea-clock-micro",
    title: "\xABJonli Soat + Avto-Javob\xBB mikro-tarifi",
    strategy: "Arzon narxli mikro-tarif ko\u2018p foydalanuvchini birinchi xaridga undaydi, keyin esa Pro/AI ga o\u2018tkazish oson bo\u2018ladi.",
    preset: {
      name: "Profil Plus",
      emoji: "\u{1F552}",
      badge: "Arzon",
      description: "Telegram profilingizda 24/7 jonli soat, Avto-Bio va kalit-so\u2018zli avto-javob.",
      price: 29e3,
      oldPrice: 49e3,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 20,
      maxBots: 1,
      maxSubscribers: 1e3,
      aiDailyLimit: 0,
      features: ["live_clock", "personal_autoreply", "miniapp"],
      perks: [
        "Ism va Bio da real vaqt jonli soat",
        "Always Online va 18 ta soat shabloni",
        "Shaxsiy kalit-so\u2018zli avto-javob",
        "Mini Ilova yopilsa ham 24/7 ishlaydi"
      ],
      highlight: false,
      ctaLabel: "Profil Plus olish"
    }
  },
  {
    id: "idea-channel-growth",
    title: "Kanal Egasi (Obuna + Rassilka)",
    strategy: "Telegram kanal adminlari eng tez to\u2018lov qiladigan mijozlar: majburiy obuna + rassilka orqali obunachi ko\u2018paytirishadi.",
    preset: {
      name: "Kanal Growth",
      emoji: "\u{1F4E2}",
      badge: "Kanal",
      description: "Kanal adminlari uchun majburiy obuna, rassilka va analitika to\u2018plami.",
      price: 49e3,
      oldPrice: 79e3,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 20,
      maxBots: 2,
      maxSubscribers: 1e4,
      aiDailyLimit: 0,
      features: ["miniapp", "force_sub", "broadcast", "analytics", "cinema_hd"],
      perks: [
        "Majburiy obuna (homiy kanallar)",
        "Obunachilarga cheksiz rassilka",
        "2 tagacha faol jonli bot",
        "Kengaytirilgan obunachi statistikasi"
      ],
      highlight: false,
      ctaLabel: "Kanal Growth ulash"
    }
  },
  {
    id: "idea-bundle-3in1",
    title: "Biznes 3-in-1 to\u2018plam",
    strategy: "Bitta bot o\u2018rniga 3 ta botni (Do\u2018kon + Aloqa + Konkurs) chegirma bilan sotish o\u2018rtacha chekni oshiradi.",
    preset: {
      name: "Biznes 3-in-1",
      emoji: "\u{1F381}",
      badge: "\u221230% tejash",
      description: "Do\u2018kon, Aloqa va Konkurs botlarini bitta qulay paketda boshqaring.",
      price: 159e3,
      oldPrice: 229e3,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 25,
      maxBots: 3,
      maxSubscribers: 3e4,
      aiDailyLimit: 400,
      features: ["platform_ai", "ai_autoreply", "miniapp", "payments", "promocodes", "broadcast", "analytics"],
      perks: [
        "Online Do\u2018kon + Mini Ilova",
        "Admin AI API: kuniga 400 ta javob",
        "Konkurs va promokod tizimi",
        "Barcha to\u2018lov usullari ochiq"
      ],
      highlight: false,
      ctaLabel: "Paketni olish"
    }
  },
  {
    id: "idea-agency-yearly",
    title: "Agentlik / SMM yillik tarifi",
    strategy: "SMM mutaxassislari uchun ko\u2018p bot, shaxsiy brending, jamoa va katta AI kvotasi.",
    preset: {
      name: "Agentlik",
      emoji: "\u{1F3E2}",
      badge: "Jamoa",
      description: "O\u2018nlab mijozlar uchun botlar yaratuvchi studiya va SMM agentliklari uchun.",
      price: 499e3,
      oldPrice: 699e3,
      currency: "UZS",
      billingPeriod: "monthly",
      annualDiscountPct: 30,
      maxBots: 50,
      maxSubscribers: 25e4,
      aiDailyLimit: 5e3,
      features: [
        "platform_ai",
        "ai_autoreply",
        "miniapp",
        "force_sub",
        "payments",
        "promocodes",
        "broadcast",
        "cinema_hd",
        "analytics",
        "custom_branding",
        "team_access",
        "priority_support"
      ],
      perks: [
        "50 tagacha faol mijoz boti",
        "Admin AI API: kuniga 5 000 ta javob",
        "Shaxsiy brending va ko\u2018p admin",
        "24/7 ustuvor VIP yordam"
      ],
      highlight: false,
      ctaLabel: "Agentlik ulash"
    }
  },
  {
    id: "idea-founder-lifetime",
    title: "Umrbod (Lifetime) asoschi tarifi",
    strategy: "Cheklangan joylar bilan bir martalik yuqori narx tezda boshlang\u2018ich kapital yig\u2018adi.",
    preset: {
      name: "Asoschi Lifetime",
      emoji: "\u{1F48E}",
      badge: "Cheklangan",
      description: "Bir marta to\u2018lab barcha yangilanishlar va VIP imkoniyatlarga umrbod ega bo\u2018ling.",
      price: 149e4,
      oldPrice: 299e4,
      currency: "UZS",
      billingPeriod: "once",
      annualDiscountPct: 0,
      maxBots: 15,
      maxSubscribers: 1e5,
      aiDailyLimit: 1e3,
      features: [
        "platform_ai",
        "ai_autoreply",
        "miniapp",
        "force_sub",
        "payments",
        "promocodes",
        "broadcast",
        "cinema_hd",
        "analytics",
        "custom_branding",
        "priority_support"
      ],
      perks: [
        "Bir martalik to\u2018lov \u2014 oylik to\u2018lov yo\u2018q",
        "Admin AI API: kuniga 1 000 ta javob",
        "15 tagacha faol bot",
        "Barcha kelajakdagi shablonlar bepul"
      ],
      highlight: true,
      ctaLabel: "Joyni band qilish"
    }
  }
];
function sanitizePlanUrl(raw) {
  const s = String(raw || "").trim().slice(0, 300);
  if (!s) return "";
  if (/^@[a-zA-Z0-9_]{4,32}$/.test(s)) {
    return `https://t.me/${s.slice(1)}`;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "tg:") {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return "";
  }
  return "";
}
function normalizePlanPerks(raw) {
  const source = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/\r?\n/) : [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of source) {
    const clean = String(item || "").trim().replace(/\s+/g, " ").slice(0, 140);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}
function normalizePlanFeatures(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw) {
    const key = String(item || "").trim();
    if (!VALID_FEATURE_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}
function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
function clampPrice(val, currency, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  const max = currency === "USD" ? 1e5 : 1e9;
  return Math.min(max, Math.round(currency === "USD" ? n * 100 : n) / (currency === "USD" ? 100 : 1));
}
function normalizeBillingPeriod(raw) {
  if (raw === "free" || raw === "monthly" || raw === "yearly" || raw === "once") return raw;
  return "monthly";
}
function normalizeCurrency(raw) {
  return raw === "USD" ? "USD" : "UZS";
}
function normalizePlanInput(raw, existing, defaultSortOrder = 1) {
  const now = Date.now();
  const name = String(raw.name ?? existing?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (name.length < 2) {
    return { error: "Tarif nomini kiriting (kamida 2 belgi)." };
  }
  const currency = raw.currency !== void 0 ? normalizeCurrency(raw.currency) : existing?.currency ?? "UZS";
  const billingPeriod = raw.billingPeriod !== void 0 ? normalizeBillingPeriod(raw.billingPeriod) : existing?.billingPeriod ?? "monthly";
  const price = billingPeriod === "free" ? 0 : raw.price !== void 0 ? clampPrice(raw.price, currency, existing?.price ?? 0) : existing?.price ?? 0;
  const rawOldPrice = billingPeriod === "free" ? 0 : raw.oldPrice !== void 0 ? clampPrice(raw.oldPrice, currency, existing?.oldPrice ?? 0) : existing?.oldPrice ?? 0;
  const oldPrice = rawOldPrice > price ? rawOldPrice : 0;
  const emoji = String(raw.emoji ?? existing?.emoji ?? "\u{1F48E}").trim().slice(0, 8) || "\u{1F48E}";
  const badge = String(raw.badge ?? existing?.badge ?? "").trim().slice(0, 28);
  const description = String(raw.description ?? existing?.description ?? "").trim().slice(0, 260);
  const annualDiscountPct = billingPeriod === "monthly" ? clampInt(raw.annualDiscountPct ?? existing?.annualDiscountPct ?? 0, 0, 80, 0) : 0;
  const maxBots = clampInt(raw.maxBots ?? existing?.maxBots ?? 3, 1, 1e3, 3);
  const maxSubscribers = clampInt(raw.maxSubscribers ?? existing?.maxSubscribers ?? 5e3, 10, 1e7, 5e3);
  const features = raw.features !== void 0 ? normalizePlanFeatures(raw.features) : existing?.features ?? ["miniapp", "ai_autoreply"];
  const rawAiLimit = raw.aiDailyLimit !== void 0 ? clampInt(raw.aiDailyLimit, 0, 1e5, 0) : existing?.aiDailyLimit ?? (features.includes("platform_ai") ? 100 : 0);
  const aiDailyLimit = features.includes("platform_ai") ? rawAiLimit : 0;
  const perks = raw.perks !== void 0 ? normalizePlanPerks(raw.perks) : existing?.perks ?? [];
  const highlight = typeof raw.highlight === "boolean" ? raw.highlight : existing?.highlight ?? false;
  const active = typeof raw.active === "boolean" ? raw.active : existing?.active ?? true;
  const ctaLabel = String(raw.ctaLabel ?? existing?.ctaLabel ?? "Tanlash").trim().slice(0, 36) || "Tanlash";
  const ctaUrl = raw.ctaUrl !== void 0 ? sanitizePlanUrl(raw.ctaUrl) : existing?.ctaUrl ?? "";
  const sortOrder = clampInt(raw.sortOrder ?? existing?.sortOrder ?? defaultSortOrder, 0, 9999, defaultSortOrder);
  const id = existing?.id || `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    plan: {
      id,
      name,
      emoji,
      badge,
      description,
      price,
      oldPrice,
      currency,
      billingPeriod,
      annualDiscountPct,
      maxBots,
      maxSubscribers,
      aiDailyLimit,
      features,
      perks,
      highlight,
      active,
      ctaLabel,
      ctaUrl,
      sortOrder,
      createdAtMs: existing?.createdAtMs ?? now,
      updatedAtMs: now
    }
  };
}
function sortPlans(plans) {
  return [...plans].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs);
}
async function getPlatformPlans() {
  const stored = await getAppSetting(PLATFORM_PLANS_SETTING_KEY, null);
  if (stored && typeof stored === "object" && stored.initialized && Array.isArray(stored.plans)) {
    return sortPlans(
      stored.plans.filter((p) => p && typeof p === "object" && typeof p.id === "string" && typeof p.name === "string").map((p, idx) => {
        const legacyFeatures = Array.isArray(p.features) ? p.features : p.price <= 0 ? ["miniapp"] : p.price >= 2e5 ? PLAN_FEATURE_CATALOG.map((f) => f.key) : ["live_clock", "personal_autoreply", "platform_ai", "ai_autoreply", "miniapp", "force_sub", "payments", "promocodes", "broadcast", "analytics"];
        const normalized = normalizePlanInput(
          { ...p, features: legacyFeatures },
          { ...p, features: legacyFeatures },
          idx + 1
        );
        return normalized.plan || { ...p, features: legacyFeatures };
      })
    );
  }
  const now = Date.now();
  const seeded = DEFAULT_PLATFORM_PLANS.map((p) => ({
    ...p,
    createdAtMs: now,
    updatedAtMs: now
  }));
  await setAppSetting(PLATFORM_PLANS_SETTING_KEY, {
    initialized: true,
    plans: seeded,
    updatedAtMs: now
  });
  return seeded;
}
async function savePlatformPlans(plans) {
  const sorted = sortPlans(plans);
  await setAppSetting(PLATFORM_PLANS_SETTING_KEY, {
    initialized: true,
    plans: sorted,
    updatedAtMs: Date.now()
  });
  return sorted;
}
function normalizeTelegramUserId(raw) {
  const cleaned = String(raw || "").trim().replace(/^tg_/i, "");
  if (!/^\d{4,16}$/.test(cleaned)) return "";
  return cleaned;
}
async function listUserPlanAssignments() {
  const stored = await getAppSetting(USER_ASSIGNMENTS_SETTING_KEY, null);
  if (!stored || !Array.isArray(stored.assignments)) return [];
  return stored.assignments.filter(
    (a) => a && typeof a.userId === "string" && typeof a.planId === "string"
  );
}
async function assignUserPlan(input) {
  const userId = normalizeTelegramUserId(input.userId);
  if (!userId) {
    return { ok: false, error: "Telegram foydalanuvchi ID raqami noto\u2018g\u2018ri (masalan: 123456789)." };
  }
  const plans = await getPlatformPlans();
  if (!plans.some((p) => p.id === input.planId)) {
    return { ok: false, error: "Tanlangan tarif topilmadi." };
  }
  const days = clampInt(input.days ?? 30, 0, 3650, 30);
  const now = Date.now();
  const assignment = {
    userId,
    planId: input.planId,
    note: String(input.note || "").trim().slice(0, 140),
    assignedAtMs: now,
    expiresAtMs: days > 0 ? now + days * 24 * 60 * 60 * 1e3 : 0
  };
  const existing = await listUserPlanAssignments();
  const next = [assignment, ...existing.filter((a) => a.userId !== userId)].slice(0, 2e3);
  await setAppSetting(USER_ASSIGNMENTS_SETTING_KEY, {
    assignments: next,
    updatedAtMs: now
  });
  return { ok: true, assignment, assignments: next };
}
async function revokeUserPlan(userIdRaw) {
  const userId = normalizeTelegramUserId(userIdRaw);
  const existing = await listUserPlanAssignments();
  const next = existing.filter((a) => a.userId !== userId);
  await setAppSetting(USER_ASSIGNMENTS_SETTING_KEY, {
    assignments: next,
    updatedAtMs: Date.now()
  });
  return next;
}
function defaultPool() {
  return {
    enabled: false,
    provider: "auto",
    model: DEFAULT_AI_PERSONA.model || "",
    customBaseUrl: "",
    apiKeyEnc: "",
    apiKeyMasked: "",
    defaultDailyQuota: 200,
    totalCalls: 0,
    lastError: "",
    updatedAtMs: 0
  };
}
async function getAdminAiPoolRaw() {
  const stored = await getAppSetting(ADMIN_AI_POOL_SETTING_KEY, null);
  if (!stored || typeof stored !== "object") return defaultPool();
  return {
    enabled: Boolean(stored.enabled),
    provider: stored.provider || "auto",
    model: String(stored.model || "").slice(0, 120),
    customBaseUrl: String(stored.customBaseUrl || "").slice(0, 240),
    apiKeyEnc: String(stored.apiKeyEnc || ""),
    apiKeyMasked: String(stored.apiKeyMasked || "").slice(0, 32),
    defaultDailyQuota: clampInt(stored.defaultDailyQuota ?? 200, 1, 1e5, 200),
    totalCalls: clampInt(stored.totalCalls ?? 0, 0, 1e9, 0),
    lastError: String(stored.lastError || "").slice(0, 200),
    updatedAtMs: Number(stored.updatedAtMs || 0)
  };
}
function toPublicAdminAiPool(cfg) {
  return {
    configured: Boolean(cfg.apiKeyEnc),
    enabled: Boolean(cfg.enabled && cfg.apiKeyEnc),
    provider: cfg.provider,
    model: cfg.model,
    customBaseUrl: cfg.customBaseUrl,
    apiKeyMasked: cfg.apiKeyMasked,
    defaultDailyQuota: cfg.defaultDailyQuota,
    totalCalls: cfg.totalCalls,
    lastError: cfg.lastError,
    updatedAtMs: cfg.updatedAtMs
  };
}
async function getAdminAiPoolStatus() {
  const raw = await getAdminAiPoolRaw();
  return toPublicAdminAiPool(raw);
}
async function saveAdminAiPoolConfig(input) {
  const current = await getAdminAiPoolRaw();
  const cleanCustomUrl = input.customBaseUrl !== void 0 ? String(input.customBaseUrl || "").trim().slice(0, 240) : current.customBaseUrl;
  const incomingKey = input.apiKey !== void 0 ? String(input.apiKey || "").trim() : "";
  const providerCandidate = input.provider || current.provider || "auto";
  if (providerCandidate === "custom" && cleanCustomUrl && !isSafeCustomHttpsUrl(cleanCustomUrl)) {
    return { ok: false, error: "Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi." };
  }
  let apiKeyEnc = current.apiKeyEnc;
  let apiKeyMasked = current.apiKeyMasked;
  let resolvedProvider = providerCandidate;
  if (incomingKey) {
    if (incomingKey.length < 8) {
      return { ok: false, error: "API kalit juda qisqa." };
    }
    apiKeyEnc = await encryptSecret(incomingKey);
    apiKeyMasked = maskApiKey(incomingKey);
    resolvedProvider = detectProviderFromKey(incomingKey, providerCandidate, cleanCustomUrl);
  }
  const next = {
    enabled: input.enabled !== void 0 ? Boolean(input.enabled) && Boolean(apiKeyEnc) : current.enabled && Boolean(apiKeyEnc),
    provider: resolvedProvider,
    model: input.model !== void 0 ? String(input.model || "").trim().slice(0, 120) : current.model,
    customBaseUrl: cleanCustomUrl,
    apiKeyEnc,
    apiKeyMasked,
    defaultDailyQuota: input.defaultDailyQuota !== void 0 ? clampInt(input.defaultDailyQuota, 1, 1e5, current.defaultDailyQuota) : current.defaultDailyQuota,
    totalCalls: current.totalCalls,
    lastError: input.lastError !== void 0 ? String(input.lastError).slice(0, 200) : "",
    updatedAtMs: Date.now()
  };
  await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, next);
  return { ok: true, status: toPublicAdminAiPool(next) };
}
async function clearAdminAiPoolConfig() {
  const fresh = defaultPool();
  fresh.updatedAtMs = Date.now();
  await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, fresh);
  return toPublicAdminAiPool(fresh);
}
function todayKey() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
async function getDailyUsage() {
  const today = todayKey();
  const stored = await getAppSetting(DAILY_AI_USAGE_SETTING_KEY, null);
  if (!stored || stored.dateKey !== today || !stored.counts || typeof stored.counts !== "object") {
    return { dateKey: today, counts: {} };
  }
  return stored;
}
async function getUserEntitlements(ownerKeyOrId) {
  const userId = normalizeTelegramUserId(ownerKeyOrId);
  const [plans, assignments, pool2, usage] = await Promise.all([
    getPlatformPlans(),
    listUserPlanAssignments(),
    getAdminAiPoolRaw(),
    getDailyUsage()
  ]);
  const assignment = userId ? assignments.find((a) => a.userId === userId) : void 0;
  const now = Date.now();
  const isExpired = Boolean(assignment && assignment.expiresAtMs > 0 && assignment.expiresAtMs <= now);
  let resolvedPlan;
  let isDefaultFree = false;
  if (assignment && !isExpired) {
    resolvedPlan = plans.find((p) => p.id === assignment.planId);
  }
  if (!resolvedPlan) {
    isDefaultFree = true;
    resolvedPlan = plans.find((p) => p.active && p.billingPeriod === "free") || plans.find((p) => p.active && p.price === 0) || {
      id: "default-free",
      name: "Start",
      emoji: "\u{1F331}",
      badge: "Bepul",
      description: "",
      price: 0,
      oldPrice: 0,
      currency: "UZS",
      billingPeriod: "free",
      annualDiscountPct: 0,
      maxBots: 1,
      maxSubscribers: 500,
      aiDailyLimit: 0,
      features: ["miniapp"],
      perks: [],
      highlight: false,
      active: true,
      ctaLabel: "",
      ctaUrl: "",
      sortOrder: 0,
      createdAtMs: 0,
      updatedAtMs: 0
    };
  }
  const features = Array.isArray(resolvedPlan.features) ? resolvedPlan.features : [];
  const hasPlatformAi = features.includes("platform_ai");
  const aiDailyLimit = hasPlatformAi ? resolvedPlan.aiDailyLimit > 0 ? resolvedPlan.aiDailyLimit : pool2.defaultDailyQuota : 0;
  const aiUsedToday = userId ? Number(usage.counts[userId] || 0) : 0;
  const aiRemainingToday = Math.max(0, aiDailyLimit - aiUsedToday);
  return {
    userId,
    planId: resolvedPlan.id,
    planName: resolvedPlan.name,
    planEmoji: resolvedPlan.emoji,
    planBadge: resolvedPlan.badge,
    isDefaultFree,
    isExpired,
    expiresAtMs: assignment && !isExpired ? assignment.expiresAtMs : 0,
    maxBots: resolvedPlan.maxBots,
    maxSubscribers: resolvedPlan.maxSubscribers,
    features,
    aiDailyLimit,
    aiUsedToday,
    aiRemainingToday,
    platformAiReady: Boolean(hasPlatformAi && pool2.enabled && pool2.apiKeyEnc && aiRemainingToday > 0),
    platformAiProvider: pool2.provider,
    platformAiModel: pool2.model
  };
}
async function resolvePlatformAiForUser(ownerKeyOrId, options) {
  const pool2 = await getAdminAiPoolRaw();
  if (!pool2.enabled || !pool2.apiKeyEnc) {
    return { ok: false, error: "Admin panelidagi umumiy AI API hali ulanmagan." };
  }
  const entitlements = await getUserEntitlements(ownerKeyOrId);
  if (!options?.isOwnerAdmin && !entitlements.features.includes("platform_ai")) {
    return {
      ok: false,
      error: `Sizning \xAB${entitlements.planName}\xBB tarifingizda Admin AI API funksiyasi yoqilmagan.`
    };
  }
  if (!options?.isOwnerAdmin && entitlements.aiRemainingToday <= 0) {
    return {
      ok: false,
      error: `Bugungi AI kvotangiz tugadi (${entitlements.aiDailyLimit}/${entitlements.aiDailyLimit}). Ertaga yangilanadi.`
    };
  }
  const apiKey = await decryptSecret(pool2.apiKeyEnc);
  if (!apiKey) {
    return { ok: false, error: "Admin AI API kalitini ochishda xatolik \u2014 admin qayta ulashi kerak." };
  }
  return {
    ok: true,
    apiKey,
    provider: pool2.provider,
    model: pool2.model,
    customBaseUrl: pool2.customBaseUrl,
    dailyLimit: options?.isOwnerAdmin ? 999999 : entitlements.aiDailyLimit,
    usedToday: entitlements.aiUsedToday
  };
}
async function recordPlatformAiUsage(ownerKeyOrId, errorMsg = "") {
  const userId = normalizeTelegramUserId(ownerKeyOrId);
  const [pool2, usage] = await Promise.all([getAdminAiPoolRaw(), getDailyUsage()]);
  if (errorMsg) {
    pool2.lastError = String(errorMsg).slice(0, 200);
    await setAppSetting(ADMIN_AI_POOL_SETTING_KEY, pool2);
    return;
  }
  pool2.totalCalls = (pool2.totalCalls || 0) + 1;
  pool2.lastError = "";
  if (userId) {
    usage.counts[userId] = (Number(usage.counts[userId]) || 0) + 1;
  }
  await Promise.all([
    setAppSetting(ADMIN_AI_POOL_SETTING_KEY, pool2),
    setAppSetting(DAILY_AI_USAGE_SETTING_KEY, usage)
  ]);
}

// server/telegramAuth.ts
import crypto3 from "node:crypto";
var TOKEN_REGEX = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
var LOGIN_TOKEN_REGEX = /^[A-Za-z0-9_-]{16,64}$/;
var INIT_DATA_MAX_AGE_SEC = 86400;
var PENDING_LOGIN_TTL_MS = 5 * 60 * 1e3;
var MAX_PENDING_LOGINS = 500;
var MAX_AUTH_SESSIONS = 2e3;
var sessionUsers = /* @__PURE__ */ new Map();
var pendingBotLogins = /* @__PURE__ */ new Map();
function getOfficialBotToken() {
  const tok = String(process.env.BOTUSTA_BOT_TOKEN || "").trim();
  return TOKEN_REGEX.test(tok) ? tok : "";
}
function safeEqualHex(a, b) {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto3.timingSafeEqual(bufA, bufB);
}
function cleanupExpiredLogins() {
  const now = Date.now();
  for (const [k, v] of pendingBotLogins.entries()) {
    if (now - v.createdAtMs > PENDING_LOGIN_TTL_MS) {
      pendingBotLogins.delete(k);
    }
  }
}
function verifyTelegramWebAppInitData(initData, botToken, nowUnixSec = Math.floor(Date.now() / 1e3)) {
  const raw = String(initData || "").trim();
  if (!raw || raw.length > 8192) {
    return { ok: false, error: "Telegram initData bo\u2018sh yoki juda katta." };
  }
  if (!botToken || !TOKEN_REGEX.test(botToken)) {
    return { ok: false, error: "Serverda BOTUSTA_BOT_TOKEN sozlanmagan." };
  }
  let params;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, error: "initData formati noto\u2018g\u2018ri." };
  }
  const receivedHash = params.get("hash") || "";
  if (!receivedHash || !/^[0-9a-f]{64}$/i.test(receivedHash)) {
    return { ok: false, error: "Telegram imzosi (hash) topilmadi." };
  }
  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === "hash") continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join("\n");
  const secretKey = crypto3.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computedHash = crypto3.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  if (!safeEqualHex(computedHash, receivedHash)) {
    return { ok: false, error: "Telegram imzosi tasdiqlanmadi." };
  }
  const authDate = Number(params.get("auth_date") || "0");
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: "auth_date noto\u2018g\u2018ri." };
  }
  if (nowUnixSec - authDate > INIT_DATA_MAX_AGE_SEC || authDate - nowUnixSec > 300) {
    return { ok: false, error: "Telegram sessiyasi eskirgan. Mini Ilovani qaytadan oching." };
  }
  const userRaw = params.get("user");
  if (!userRaw) {
    return { ok: false, error: "Foydalanuvchi ma\u2019lumoti topilmadi." };
  }
  let parsed;
  try {
    parsed = JSON.parse(userRaw);
  } catch {
    return { ok: false, error: "Foydalanuvchi JSON noto\u2018g\u2018ri." };
  }
  const idNum = Number(parsed.id);
  if (!Number.isFinite(idNum) || idNum <= 0) {
    return { ok: false, error: "Telegram ID noto\u2018g\u2018ri." };
  }
  const firstName = String(parsed.first_name || "Foydalanuvchi").trim().slice(0, 64) || "Foydalanuvchi";
  const lastName = String(parsed.last_name || "").trim().slice(0, 64) || void 0;
  const username = String(parsed.username || "").trim().replace(/^@/, "").slice(0, 64) || void 0;
  const rawPhoto = String(parsed.photo_url || "").trim();
  let photoUrl;
  if (rawPhoto) {
    try {
      const u = new URL(rawPhoto);
      if (u.protocol === "https:") photoUrl = u.toString();
    } catch {
      photoUrl = void 0;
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
      authMethod: "webapp",
      authenticatedAtMs: Date.now()
    }
  };
}
function setAuthenticatedTelegramUser(ownerSession, user) {
  const full = {
    ...user,
    id: String(user.id || "").slice(0, 32),
    firstName: String(user.firstName || "Foydalanuvchi").trim().slice(0, 64) || "Foydalanuvchi",
    lastName: user.lastName ? String(user.lastName).trim().slice(0, 64) : void 0,
    username: user.username ? String(user.username).trim().replace(/^@/, "").slice(0, 64) : void 0,
    phoneMasked: user.phoneMasked ? String(user.phoneMasked).trim().slice(0, 32) : void 0,
    authenticatedAtMs: Date.now()
  };
  if (sessionUsers.size >= MAX_AUTH_SESSIONS && !sessionUsers.has(ownerSession)) {
    const oldestKey = sessionUsers.keys().next().value;
    if (oldestKey) sessionUsers.delete(oldestKey);
  }
  sessionUsers.set(ownerSession, full);
  void saveAuthSession(ownerSession, full).catch(() => {
  });
  return full;
}
function getAuthenticatedTelegramUser(ownerSession) {
  if (!ownerSession) return null;
  return sessionUsers.get(ownerSession) || null;
}
async function getAuthenticatedTelegramUserAsync(ownerSession) {
  if (!ownerSession) return null;
  const cached = sessionUsers.get(ownerSession);
  if (cached) return cached;
  try {
    const stored = await loadAuthSession(ownerSession);
    if (stored?.userJson && typeof stored.userJson.id === "string" && stored.userJson.id) {
      const hydrated = stored.userJson;
      sessionUsers.set(ownerSession, hydrated);
      return hydrated;
    }
  } catch {
  }
  return null;
}
function createBotLoginRequest(ownerSession) {
  cleanupExpiredLogins();
  if (pendingBotLogins.size >= MAX_PENDING_LOGINS) {
    const oldestKey = pendingBotLogins.keys().next().value;
    if (oldestKey) pendingBotLogins.delete(oldestKey);
  }
  const token = crypto3.randomBytes(18).toString("base64url");
  const code = String(crypto3.randomInt(1e5, 999999));
  pendingBotLogins.set(token, {
    token,
    code,
    ownerSession,
    createdAtMs: Date.now()
  });
  return {
    token,
    code,
    expiresInSec: Math.floor(PENDING_LOGIN_TTL_MS / 1e3)
  };
}
function confirmBotLoginToken(token, tgUser) {
  cleanupExpiredLogins();
  const clean = String(token || "").trim();
  if (!LOGIN_TOKEN_REGEX.test(clean)) {
    return { ok: false, error: "Kirish havolasi noto\u2018g\u2018ri." };
  }
  const entry = pendingBotLogins.get(clean);
  if (!entry) {
    return { ok: false, error: "Kirish havolasi topilmadi yoki muddati tugagan." };
  }
  if (entry.user) {
    return { ok: false, error: "Bu havola allaqachon ishlatilgan." };
  }
  const user = setAuthenticatedTelegramUser(entry.ownerSession, {
    id: String(tgUser.id),
    firstName: tgUser.firstName || "Foydalanuvchi",
    lastName: tgUser.lastName,
    username: tgUser.username,
    authMethod: "bot_link"
  });
  entry.user = user;
  return { ok: true, user, code: entry.code };
}
function registerTelegramAuthRoutes(app, helpers) {
  setInterval(cleanupExpiredLogins, 6e4).unref();
  const checkAdmin = (user) => Boolean(user && helpers.isAdminTelegramId && helpers.isAdminTelegramId(user.id));
  app.get("/api/auth/telegram/session", async (req, res) => {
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
      botUsername
    });
  });
  app.post("/api/auth/telegram/webapp", (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const initData = String(req.body?.initData || "");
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
      void deleteAuthSession(oldSid).catch(() => {
      });
      helpers.onLogout?.(oldSid);
    }
    const user = setAuthenticatedTelegramUser(sid, verified.user);
    res.json({ ok: true, user, isAdmin: checkAdmin(user) });
  });
  app.post("/api/auth/telegram/code/start", (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const botUsername = helpers.getOfficialBotUsername();
    const configured = Boolean(getOfficialBotToken());
    const created = createBotLoginRequest(sid);
    const deepLink = botUsername ? `https://t.me/${botUsername}?start=login_${created.token}` : "";
    res.json({
      ok: true,
      configured,
      botUsername,
      token: created.token,
      code: created.code,
      deepLink,
      expiresInSec: created.expiresInSec
    });
  });
  app.get("/api/auth/telegram/code/poll/:token", (req, res) => {
    cleanupExpiredLogins();
    const sid = helpers.getSessionFromReq(req);
    const token = String(req.params.token || "").trim();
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
          void deleteAuthSession(sid).catch(() => {
          });
          helpers.onLogout?.(sid);
          activeUser = setAuthenticatedTelegramUser(freshSid, entry.user);
        }
      }
      res.json({
        ok: true,
        confirmed: true,
        expired: false,
        user: activeUser,
        isAdmin: checkAdmin(activeUser)
      });
      return;
    }
    res.json({ ok: true, confirmed: false, expired: false });
  });
  app.post("/api/auth/telegram/logout", (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (sid) {
      sessionUsers.delete(sid);
      void deleteAuthSession(sid).catch(() => {
      });
      for (const [k, v] of pendingBotLogins.entries()) {
        if (v.ownerSession === sid) pendingBotLogins.delete(k);
      }
      helpers.onLogout?.(sid);
    }
    helpers.clearSessionCookie?.(res, req);
    res.json({ ok: true });
  });
}

// server/admin.ts
var FORCE_SUB_SETTING_KEY = "official_force_sub";
var OWNER_GROWTH_IDEAS = [
  {
    id: "fsub-network",
    title: "Bitta asosiy kanal + 42 ta shablon",
    body: "BotUsta rasmiy botiga 1\u20132 ta asosiy kanalingizni majburiy obuna qilib qo\u2018ying \u2014 har bir yangi foydalanuvchi avtomatik kanalingizga obuna bo\u2018ladi."
  },
  {
    id: "ai-pool-upsell",
    title: "Admin AI API orqali obuna soting",
    body: "Ko\u2018p foydalanuvchilar API kalit olishni bilmaydi. Pro/VIP tariflarda \xABAdmin AI API\xBB ni yoqing \u2014 mijozlar 1 bosishda AI avto-javobni ishlatadi!"
  },
  {
    id: "vip-cinema",
    title: "Kino & Reklamasiz Musiqa obunasi",
    body: "Kino va Musiqa shablonlarida bepul qismga majburiy obuna, premyera va yuqori sifatli audio uchun esa oylik VIP tarif soting."
  },
  {
    id: "broadcast-weekly",
    title: "Haftalik foydali xabar (Broadcast)",
    body: "Haftada 1 marta obunachilarga yangi qo\u2018shilgan shablon (masalan, Mafia o\u2018yinlari yoki Reklamasiz Musiqa) haqida qisqa xabar yuboring."
  },
  {
    id: "order-speed",
    title: "Tezkor buyurtma nazorati",
    body: "Buyurtmalarni darhol Telegram chatdagi tugmalar yoki Admin panel orqali \xABTasdiqlangan\xBB holatiga o\u2018tkazing \u2014 bu ishonchni 2 barobar oshiradi."
  },
  {
    id: "ref-marathon",
    title: "Do\u2018st taklif qilish marafoni",
    body: "\xAB3 ta do\u2018stingizni BotUsta ga taklif qiling \u2014 VIP shablon sozlamasini bepul oling\xBB aksiyasini o\u2018tkazing."
  }
];
function getAdminChatIds() {
  const raw = String(process.env.ADMIN_CHAT_ID || "").trim();
  if (!raw) return [];
  const ids = raw.split(/[,\s]+/).map((v) => Number(v.trim())).filter((n) => Number.isFinite(n) && n !== 0 && Math.abs(n) < 1e16);
  return Array.from(new Set(ids));
}
function isAdminTelegramId(userId) {
  const admins = getAdminChatIds();
  if (admins.length === 0) return false;
  const num = Number(String(userId ?? "").trim());
  if (!Number.isFinite(num) || num === 0) return false;
  return admins.includes(num);
}
function normalizeChannelEntry(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (/^-100\d{6,16}$/.test(value)) return value;
  const stripped = value.replace(/^https?:\/\/t\.me\//i, "").replace(/^t\.me\//i, "").trim();
  if (!stripped) return "";
  if (stripped.startsWith("+")) {
    return `https://t.me/${stripped}`.slice(0, 100);
  }
  const slug = stripped.replace(/^@+/, "").replace(/\/.*$/, "").replace(/[^a-zA-Z0-9_]/g, "");
  if (slug.length < 4 || slug.length > 48) return "";
  return `@${slug}`;
}
function normalizeChannelList(raw) {
  const source = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\n]+/) : [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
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
function getEnvForceSubDefaults() {
  return normalizeChannelList(String(process.env.FORCE_SUB_CHANNELS || "").trim());
}
async function getOfficialForceSubConfig() {
  const envChannels = getEnvForceSubDefaults();
  const fallback = {
    enabled: envChannels.length > 0,
    channels: envChannels,
    updatedAtMs: 0
  };
  const stored = await getAppSetting(
    FORCE_SUB_SETTING_KEY,
    null
  );
  if (!stored || typeof stored !== "object") return fallback;
  const channels = normalizeChannelList(stored.channels ?? envChannels);
  return {
    enabled: Boolean(stored.enabled) && channels.length > 0,
    channels,
    updatedAtMs: Number(stored.updatedAtMs || 0)
  };
}
async function setOfficialForceSubConfig(input) {
  const current = await getOfficialForceSubConfig();
  const channels = input.channels !== void 0 ? normalizeChannelList(input.channels) : current.channels;
  const enabled = input.enabled !== void 0 ? Boolean(input.enabled) && channels.length > 0 : current.enabled && channels.length > 0;
  const next = {
    enabled,
    channels,
    updatedAtMs: Date.now()
  };
  await setAppSetting(FORCE_SUB_SETTING_KEY, next);
  return next;
}
function registerAdminRoutes(app, helpers) {
  const requireOwner = (req, res) => {
    const sid = helpers.getSessionFromReq(req);
    const user = getAuthenticatedTelegramUser(sid);
    if (!user) {
      res.status(401).json({ ok: false, error: "Avval Telegram akkauntingizga kiring." });
      return null;
    }
    if (!isAdminTelegramId(user.id)) {
      res.status(403).json({ ok: false, error: "Bu bo\u2018lim faqat BotUsta egasiga (ADMIN_CHAT_ID) ochiq." });
      return null;
    }
    return { id: user.id, firstName: user.firstName };
  };
  app.get("/api/plans", async (_req, res) => {
    try {
      const plans = await getPlatformPlans();
      res.json({
        ok: true,
        plans: plans.filter((p) => p.active),
        featureCatalog: PLAN_FEATURE_CATALOG
      });
    } catch {
      res.status(500).json({ ok: false, error: "Tariflarni yuklashda xatolik." });
    }
  });
  app.get("/api/account/entitlements", async (req, res) => {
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
        featureCatalog: PLAN_FEATURE_CATALOG
      });
    } catch {
      res.status(500).json({ ok: false, error: "Tarif huquqlarini tekshirishda xatolik." });
    }
  });
  app.get("/api/admin/overview", async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const [dbHealth, forceSub, bots, orders, subscribers, plans, aiPool, userAssignments] = await Promise.all([
        getDbHealth(),
        getOfficialForceSubConfig(),
        listStoredBots(void 0, 100),
        listStoredOrders({ limit: 100 }),
        listSubscribers(void 0, 100),
        getPlatformPlans(),
        getAdminAiPoolStatus(),
        listUserPlanAssignments()
      ]);
      const revenueTotal = orders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const pendingOrders = orders.filter((o) => o.status === "new").length;
      const officialSubscribers = subscribers.filter((s) => s.botId === "official").length;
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
          assignedUsers: userAssignments.length
        },
        bots,
        orders,
        subscribers,
        plans,
        planIdeas: ADMIN_PLAN_IDEAS,
        featureCatalog: PLAN_FEATURE_CATALOG,
        aiPool,
        userAssignments,
        ideas: OWNER_GROWTH_IDEAS
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Admin ma\u2019lumotlarini yuklashda xatolik."
      });
    }
  });
  app.get("/api/admin/plans", async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const plans = await getPlatformPlans();
      res.json({ ok: true, plans, planIdeas: ADMIN_PLAN_IDEAS, featureCatalog: PLAN_FEATURE_CATALOG });
    } catch {
      res.status(500).json({ ok: false, error: "Tariflarni yuklashda xatolik." });
    }
  });
  app.post("/api/admin/plans", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const existing = await getPlatformPlans();
      if (existing.length >= 30) {
        res.status(400).json({ ok: false, error: "Eng ko\u2018pi bilan 30 ta tarif yaratish mumkin. Eski tariflarni o\u2018chiring." });
        return;
      }
      const nextSort = existing.reduce((max, p) => Math.max(max, p.sortOrder), 0) + 1;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const { plan, error } = normalizePlanInput(body, void 0, nextSort);
      if (error || !plan) {
        res.status(400).json({ ok: false, error: error || "Tarif ma\u2019lumotlari noto\u2018g\u2018ri." });
        return;
      }
      const updated = await savePlatformPlans([...existing, plan]);
      res.status(201).json({ ok: true, plan, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Tarif yaratishda xatolik."
      });
    }
  });
  app.patch("/api/admin/plans/:id", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Tarif ID kiritilmagan." });
      return;
    }
    try {
      const existing = await getPlatformPlans();
      const target = existing.find((p) => p.id === id);
      if (!target) {
        res.status(404).json({ ok: false, error: "Tarif topilmadi." });
        return;
      }
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const { plan, error } = normalizePlanInput(body, target, target.sortOrder);
      if (error || !plan) {
        res.status(400).json({ ok: false, error: error || "Tarif ma\u2019lumotlari noto\u2018g\u2018ri." });
        return;
      }
      const updated = await savePlatformPlans(existing.map((p) => p.id === id ? plan : p));
      res.json({ ok: true, plan, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Tarifni yangilashda xatolik."
      });
    }
  });
  app.delete("/api/admin/plans/:id", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Tarif ID kiritilmagan." });
      return;
    }
    try {
      const existing = await getPlatformPlans();
      if (!existing.some((p) => p.id === id)) {
        res.status(404).json({ ok: false, error: "Tarif topilmadi." });
        return;
      }
      const updated = await savePlatformPlans(existing.filter((p) => p.id !== id));
      res.json({ ok: true, deletedId: id, plans: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Tarifni o\u2018chirishda xatolik."
      });
    }
  });
  app.get("/api/admin/user-plans", async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const assignments = await listUserPlanAssignments();
      res.json({ ok: true, assignments });
    } catch {
      res.status(500).json({ ok: false, error: "Foydalanuvchi tariflarini yuklashda xatolik." });
    }
  });
  app.post("/api/admin/user-plans", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const result = await assignUserPlan({
        userId: String(req.body?.userId || ""),
        planId: String(req.body?.planId || ""),
        days: req.body?.days !== void 0 ? Number(req.body.days) : 30,
        note: String(req.body?.note || "")
      });
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, assignment: result.assignment, assignments: result.assignments });
    } catch {
      res.status(500).json({ ok: false, error: "Tarif biriktirishda xatolik." });
    }
  });
  app.delete("/api/admin/user-plans/:userId", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const next = await revokeUserPlan(String(req.params.userId || ""));
      res.json({ ok: true, assignments: next });
    } catch {
      res.status(500).json({ ok: false, error: "Tarifni bekor qilishda xatolik." });
    }
  });
  app.get("/api/admin/ai-config", async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const status = await getAdminAiPoolStatus();
      res.json({ ok: true, aiPool: status });
    } catch {
      res.status(500).json({ ok: false, error: "AI sozlamalarini yuklashda xatolik." });
    }
  });
  app.post("/api/admin/ai-config", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const incomingKey = String(body.apiKey || "").trim();
      const provider = String(body.provider || "auto");
      const model = String(body.model || "").trim();
      const customBaseUrl = String(body.customBaseUrl || "").trim();
      const shouldVerify = Boolean(body.verify !== false && incomingKey);
      let resolvedProvider = provider;
      let resolvedModel = model;
      let testReply = "";
      if (shouldVerify) {
        const testRes = await testAiConnection({
          apiKey: incomingKey,
          config: {
            ...DEFAULT_AI_PERSONA,
            enabled: true,
            provider,
            model,
            customBaseUrl
          },
          ownerName: "BotUsta Admin"
        });
        if (!testRes.ok) {
          res.status(400).json({ ok: false, error: testRes.error });
          return;
        }
        resolvedProvider = testRes.provider;
        resolvedModel = testRes.model;
        testReply = testRes.reply || "";
      }
      const saved = await saveAdminAiPoolConfig({
        enabled: typeof body.enabled === "boolean" ? body.enabled : true,
        provider: resolvedProvider,
        model: resolvedModel,
        customBaseUrl,
        apiKey: incomingKey || void 0,
        defaultDailyQuota: body.defaultDailyQuota !== void 0 ? Number(body.defaultDailyQuota) : void 0
      });
      if (!saved.ok) {
        res.status(400).json({ ok: false, error: saved.error });
        return;
      }
      res.json({ ok: true, aiPool: saved.status, testReply });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Admin AI sozlamasini saqlashda xatolik."
      });
    }
  });
  app.post("/api/admin/ai-config/test", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const raw = await getAdminAiPoolRaw();
      const key = String(req.body?.apiKey || "").trim() || (raw.apiKeyEnc ? await decryptSecret(raw.apiKeyEnc) : "");
      if (!key) {
        res.status(400).json({ ok: false, error: "Sinov uchun avval API kalitini kiriting." });
        return;
      }
      const prompt = String(req.body?.message || "Assalomu alaykum, o\u2018zingizni qisqa tanishtiring.").trim().slice(0, 500);
      const reply = await generateAiReply({
        apiKey: key,
        config: {
          ...DEFAULT_AI_PERSONA,
          enabled: true,
          provider: String(req.body?.provider || raw.provider || "auto"),
          model: String(req.body?.model || raw.model || "").trim(),
          customBaseUrl: String(req.body?.customBaseUrl || raw.customBaseUrl || "").trim()
        },
        ownerName: "BotUsta",
        senderName: "Admin",
        incomingText: prompt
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
        latencyMs: reply.latencyMs
      });
    } catch {
      res.status(500).json({ ok: false, error: "AI sinovida xatolik." });
    }
  });
  app.delete("/api/admin/ai-config", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const aiPool = await clearAdminAiPoolConfig();
      res.json({ ok: true, aiPool });
    } catch {
      res.status(500).json({ ok: false, error: "Admin AI kalitini o\u2018chirishda xatolik." });
    }
  });
  app.post("/api/admin/force-sub", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    try {
      const next = await setOfficialForceSubConfig({
        enabled: typeof req.body?.enabled === "boolean" ? req.body.enabled : void 0,
        channels: req.body?.channels
      });
      res.json({ ok: true, forceSub: next });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Saqlashda xatolik."
      });
    }
  });
  app.patch("/api/admin/orders/:id/status", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Buyurtma ID kiritilmagan." });
      return;
    }
    try {
      const updated = await updateOrderStatus(id, normalizeOrderStatus(req.body?.status));
      if (!updated) {
        res.status(404).json({ ok: false, error: "Buyurtma topilmadi." });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Holatni yangilashda xatolik."
      });
    }
  });
  app.post("/api/admin/broadcast", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    if (!requireOwner(req, res)) return;
    const message = String(req.body?.message || "").trim().slice(0, 2e3);
    if (message.length < 2) {
      res.status(400).json({ ok: false, error: "Xabar matnini kiriting (kamida 2 belgi)." });
      return;
    }
    try {
      const result = await helpers.broadcastOfficialMessage(message);
      res.json({ ok: true, result });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Xabar yuborishda xatolik."
      });
    }
  });
}

// server/userbot.ts
var entCache = /* @__PURE__ */ new Map();
async function getCachedEntitlements(userId) {
  const key = String(userId || "").trim();
  const hit = entCache.get(key);
  const now = Date.now();
  if (hit && now - hit.atMs < 45e3) return hit.ent;
  const ent = await getUserEntitlements(key);
  entCache.set(key, { atMs: now, ent });
  return ent;
}
async function hasUserbotFeature(userId, feature) {
  if (isAdminTelegramId(userId)) {
    const ent2 = await getCachedEntitlements(userId);
    return { ok: true, ent: ent2 };
  }
  const ent = await getCachedEntitlements(userId);
  return { ok: ent.features.includes(feature), ent };
}
var MAX_ACTIVE_USERBOTS = 15;
var PENDING_TTL_MS = 5 * 60 * 1e3;
var SEND_CODE_WINDOW_MS = 10 * 60 * 1e3;
var SEND_CODE_MAX = 5;
var VERIFY_MAX_ATTEMPTS = 6;
var DIGIT_MAPS = {
  normal: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
  bold: ["\u{1D7CE}", "\u{1D7CF}", "\u{1D7D0}", "\u{1D7D1}", "\u{1D7D2}", "\u{1D7D3}", "\u{1D7D4}", "\u{1D7D5}", "\u{1D7D6}", "\u{1D7D7}"],
  mono: ["\u{1D7F6}", "\u{1D7F7}", "\u{1D7F8}", "\u{1D7F9}", "\u{1D7FA}", "\u{1D7FB}", "\u{1D7FC}", "\u{1D7FD}", "\u{1D7FE}", "\u{1D7FF}"],
  sans: ["\u{1D7EC}", "\u{1D7ED}", "\u{1D7EE}", "\u{1D7EF}", "\u{1D7F0}", "\u{1D7F1}", "\u{1D7F2}", "\u{1D7F3}", "\u{1D7F4}", "\u{1D7F5}"],
  double: ["\u{1D7D8}", "\u{1D7D9}", "\u{1D7DA}", "\u{1D7DB}", "\u{1D7DC}", "\u{1D7DD}", "\u{1D7DE}", "\u{1D7DF}", "\u{1D7E0}", "\u{1D7E1}"],
  fullwidth: ["\uFF10", "\uFF11", "\uFF12", "\uFF13", "\uFF14", "\uFF15", "\uFF16", "\uFF17", "\uFF18", "\uFF19"],
  circled: ["\u24EA", "\u2460", "\u2461", "\u2462", "\u2463", "\u2464", "\u2465", "\u2466", "\u2467", "\u2468"],
  superscript: ["\u2070", "\xB9", "\xB2", "\xB3", "\u2074", "\u2075", "\u2076", "\u2077", "\u2078", "\u2079"],
  subscript: ["\u2080", "\u2081", "\u2082", "\u2083", "\u2084", "\u2085", "\u2086", "\u2087", "\u2088", "\u2089"]
};
var CLOCK_FULL = ["\u{1F55B}", "\u{1F550}", "\u{1F551}", "\u{1F552}", "\u{1F553}", "\u{1F554}", "\u{1F555}", "\u{1F556}", "\u{1F557}", "\u{1F558}", "\u{1F559}", "\u{1F55A}"];
var CLOCK_HALF = ["\u{1F567}", "\u{1F55C}", "\u{1F55D}", "\u{1F55E}", "\u{1F55F}", "\u{1F560}", "\u{1F561}", "\u{1F562}", "\u{1F563}", "\u{1F564}", "\u{1F565}", "\u{1F566}"];
var MONTHS_UZ = [
  "",
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr"
];
var DEFAULT_AUTO_REPLY = {
  enabled: false,
  message: "Assalomu alaykum! Hozir bandman, xabaringizni ko\u2018rib tez orada javob beraman.",
  cooldownMinutes: 60,
  ignoreGroups: true,
  ignoreBots: true,
  onlyOffHours: false,
  workStartHour: 9,
  workEndHour: 19,
  rules: []
};
var pendingLogins = /* @__PURE__ */ new Map();
var activeUserbots = /* @__PURE__ */ new Map();
var sendCodeHits = /* @__PURE__ */ new Map();
function getTgApiCredentials() {
  const rawId = String(process.env.TG_API_ID || "").trim();
  const rawHash = String(process.env.TG_API_HASH || "").trim();
  const apiId = Number(rawId);
  if (!Number.isInteger(apiId) || apiId <= 0 || rawHash.length < 16) {
    return null;
  }
  return { apiId, apiHash: rawHash };
}
function maskPhone(phone) {
  const clean = phone.replace(/[^\d+]/g, "");
  if (clean.length < 7) return "***";
  return `${clean.slice(0, 4)} *** ** ${clean.slice(-2)}`;
}
function sanitizeError(err) {
  const msg = err instanceof Error ? err.message : String(err || "Xatolik");
  if (/PHONE_NUMBER_INVALID/i.test(msg)) return "Telefon raqam noto\u2018g\u2018ri formatda (+998901234567).";
  if (/PHONE_CODE_INVALID/i.test(msg)) return "Kiritilgan SMS/Telegram kod noto\u2018g\u2018ri.";
  if (/PHONE_CODE_EXPIRED/i.test(msg)) return "Tasdiqlash kodi muddati tugadi. Qaytadan kod oling.";
  if (/PASSWORD_HASH_INVALID/i.test(msg)) return "2FA bulutli parol noto\u2018g\u2018ri.";
  if (/FLOOD_WAIT_(\d+)/i.test(msg)) {
    const m = msg.match(/FLOOD_WAIT_(\d+)/i);
    return `Telegram cheklovi: ${m ? m[1] : "60"} soniyadan keyin urinib ko\u2018ring.`;
  }
  if (/SESSION_PASSWORD_NEEDED/i.test(msg)) return "2FA parol talab qilinadi.";
  if (/API_ID_INVALID/i.test(msg)) return "Serverdagi TG_API_ID yoki TG_API_HASH noto\u2018g\u2018ri sozlangan.";
  if (/PHONE_NUMBER_BANNED/i.test(msg)) return "Bu telefon raqam Telegram tomonidan cheklangan.";
  return msg.replace(/\d{6,12}:[A-Za-z0-9_-]{20,}/g, "[REDACTED]").replace(/[a-f0-9]{32}/gi, "[REDACTED]").slice(0, 180);
}
function safeClockConfig(input, fallbackName = "Ismingiz") {
  const o = input && typeof input === "object" ? input : {};
  const fontId = typeof o.fontId === "string" && DIGIT_MAPS[o.fontId] ? o.fontId : "bold";
  const placement = o.placement === "prefix" || o.placement === "lastname" || o.placement === "bio" ? o.placement : "suffix";
  const timeZone = typeof o.timeZone === "string" && /^[A-Za-z_]+\/[A-Za-z_]+$/.test(o.timeZone) ? o.timeZone : "Asia/Tashkent";
  const countdownDate = typeof o.countdownDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.countdownDate) ? o.countdownDate : "";
  return {
    firstName: String(o.firstName ?? fallbackName).trim().slice(0, 40) || fallbackName,
    lastName: String(o.lastName ?? "").trim().slice(0, 40),
    bioBase: String(o.bioBase ?? "").trim().slice(0, 60),
    timeZone,
    fontId,
    placement,
    separator: String(o.separator ?? " | ").slice(0, 8),
    includeAnalogEmoji: Boolean(o.includeAnalogEmoji ?? true),
    autoBioEnabled: Boolean(o.autoBioEnabled ?? false),
    autoBioIncludeDate: Boolean(o.autoBioIncludeDate ?? true),
    countdownLabel: String(o.countdownLabel ?? "").trim().slice(0, 28),
    countdownDate,
    alwaysOnline: Boolean(o.alwaysOnline ?? false)
  };
}
function safeAutoReplyConfig(input) {
  const o = input && typeof input === "object" ? input : {};
  const rawRules = Array.isArray(o.rules) ? o.rules.slice(0, 20) : [];
  const rules = rawRules.map((r, idx) => {
    const ro = r && typeof r === "object" ? r : {};
    return {
      id: String(ro.id || `rule-${idx}`).slice(0, 40),
      keyword: String(ro.keyword || "").trim().slice(0, 40),
      reply: String(ro.reply || "").trim().slice(0, 600),
      enabled: Boolean(ro.enabled ?? true)
    };
  }).filter((r) => r.keyword.length > 0 && r.reply.length > 0);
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
    rules
  };
}
function getZonedNow(timeZone) {
  const now = /* @__PURE__ */ new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    const hour = Number(get("hour") === "24" ? "00" : get("hour"));
    const minute = Number(get("minute"));
    const year = Number(get("year"));
    const month = Number(get("month"));
    const day = Number(get("day"));
    return {
      year,
      month,
      day,
      hour,
      minute,
      hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      stamp: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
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
      hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      stamp: `${year}-${month}-${day} ${hour}:${minute}`
    };
  }
}
function stylizeClock(text, fontId) {
  const map = DIGIT_MAPS[fontId] || DIGIT_MAPS.normal;
  if (fontId === "normal") return text;
  return text.replace(/[0-9]/g, (ch) => map[Number(ch)] ?? ch);
}
function buildProfilePayload(cfg) {
  const now = getZonedNow(cfg.timeZone);
  const styled = stylizeClock(now.hhmm, cfg.fontId);
  const idx = now.hour % 12;
  const emoji = cfg.includeAnalogEmoji ? `${now.minute >= 30 ? CLOCK_HALF[idx] : CLOCK_FULL[idx]} ` : "";
  const token = `${emoji}${styled}`;
  let firstName = cfg.firstName || "Ismingiz";
  let lastName = cfg.lastName || "";
  if (cfg.placement === "suffix") {
    firstName = `${firstName}${cfg.separator}${token}`;
  } else if (cfg.placement === "prefix") {
    firstName = `${token}${cfg.separator}${firstName}`;
  } else if (cfg.placement === "lastname") {
    lastName = lastName ? `${lastName}${cfg.separator}${token}` : token;
  }
  const bioParts = [];
  if (cfg.bioBase) bioParts.push(cfg.bioBase);
  if (cfg.placement === "bio") bioParts.push(`\u{1F552} ${styled}`);
  if (cfg.autoBioEnabled || cfg.placement === "bio") {
    if (cfg.autoBioIncludeDate) {
      bioParts.push(`${now.day}-${MONTHS_UZ[now.month] || ""}`);
    }
    if (cfg.countdownLabel && cfg.countdownDate) {
      const target = (/* @__PURE__ */ new Date(`${cfg.countdownDate}T00:00:00Z`)).getTime();
      const current = Date.UTC(now.year, now.month - 1, now.day);
      if (Number.isFinite(target)) {
        const days = Math.max(0, Math.ceil((target - current) / (1e3 * 60 * 60 * 24)));
        bioParts.push(`${cfg.countdownLabel}: ${days} kun`);
      }
    }
  }
  return {
    stamp: now.stamp,
    firstName: firstName.slice(0, 64),
    lastName: lastName.slice(0, 64),
    about: bioParts.join(" \xB7 ").slice(0, 70),
    shouldUpdateBio: cfg.autoBioEnabled || cfg.placement === "bio"
  };
}
async function applyClockUpdate(ub, force = false) {
  if (!ub.clockActive && !force) return false;
  const clockCheck = await hasUserbotFeature(ub.userId, "live_clock");
  if (!clockCheck.ok) {
    ub.clockActive = false;
    ub.lastError = `Jonli soat \xAB${clockCheck.ent.planName}\xBB tarifida yo\u2018q. Tarifni yangilang.`;
    return false;
  }
  const payload = buildProfilePayload(ub.clockConfig);
  if (!force && payload.stamp === ub.lastClockStamp) return false;
  try {
    await ub.client.invoke(
      new Api.account.UpdateProfile({
        firstName: payload.firstName,
        lastName: payload.lastName,
        ...payload.shouldUpdateBio ? { about: payload.about } : {}
      })
    );
    if (ub.clockConfig.alwaysOnline) {
      await ub.client.invoke(new Api.account.UpdateStatus({ offline: false }));
    }
    ub.lastClockStamp = payload.stamp;
    ub.lastClockUpdateAtMs = Date.now();
    ub.clockUpdateCount += 1;
    ub.lastError = "";
    return true;
  } catch (err) {
    ub.lastError = sanitizeError(err);
    return false;
  }
}
async function cleanupPending(sessionKey) {
  const pending = pendingLogins.get(sessionKey);
  if (!pending) return;
  pendingLogins.delete(sessionKey);
  try {
    await pending.client.disconnect();
  } catch {
  }
}
async function stopActiveUserbot(sessionKey, logOut = true) {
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
  }
  try {
    if (logOut) {
      await ub.client.invoke(new Api.auth.LogOut());
    }
  } catch {
  }
  try {
    await ub.client.disconnect();
  } catch {
  }
}
function isWithinWorkHours(timeZone, startHour, endHour) {
  const { hour } = getZonedNow(timeZone);
  if (startHour <= endHour) {
    return hour >= startHour && hour < endHour;
  }
  return hour >= startHour || hour < endHour;
}
async function activateUserbot(ownerSession, phone, client, clockConfigInput, autoReplyConfigInput) {
  await stopActiveUserbot(ownerSession, false);
  const me = await client.getMe();
  const firstName = String(me.firstName || "Foydalanuvchi");
  const username = String(me.username || "");
  const userId = String(me.id || "");
  const clockConfig = safeClockConfig(clockConfigInput, firstName);
  const autoReplyConfig = safeAutoReplyConfig(autoReplyConfigInput);
  const initialClockAllowed = (await hasUserbotFeature(userId, "live_clock")).ok;
  const initialAutoReplyAllowed = (await hasUserbotFeature(userId, "personal_autoreply")).ok;
  if (!initialAutoReplyAllowed) {
    autoReplyConfig.enabled = false;
  }
  const ub = {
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
    aiApiKey: "",
    aiHistory: /* @__PURE__ */ new Map(),
    aiReplyCount: 0,
    aiLastError: "",
    clockTimer: null,
    lastClockStamp: "",
    lastClockUpdateAtMs: 0,
    clockUpdateCount: 0,
    autoReplyCount: 0,
    lastError: "",
    cooldowns: /* @__PURE__ */ new Map(),
    recentReplies: [],
    startedAtMs: Date.now(),
    eventHandler: async (event) => {
      try {
        if (!ub.autoReplyConfig.enabled && !ub.aiConfig.enabled) return;
        const msg = event.message;
        if (!msg || msg.out) return;
        if (ub.autoReplyConfig.ignoreGroups && !event.isPrivate) return;
        const sender = await msg.getSender();
        if (!sender) return;
        if ("bot" in sender && ub.autoReplyConfig.ignoreBots && sender.bot) return;
        if ("className" in sender && sender.className === "Channel") return;
        if (String(sender.id) === ub.userId) return;
        if (ub.autoReplyConfig.onlyOffHours) {
          if (isWithinWorkHours(ub.clockConfig.timeZone, ub.autoReplyConfig.workStartHour, ub.autoReplyConfig.workEndHour)) {
            return;
          }
        }
        const rawText = String(msg.message || "").trim();
        const text = rawText.toLowerCase();
        const matchedRule = ub.autoReplyConfig.rules.find(
          (r) => r.enabled && r.keyword && text.includes(r.keyword.toLowerCase())
        );
        const senderKey = String(sender.id);
        const senderName = "firstName" in sender && sender.firstName ? String(sender.firstName).slice(0, 32) : "Foydalanuvchi";
        const nowMs = Date.now();
        const isOwner = isAdminTelegramId(ub.userId);
        const ent = isOwner ? null : await getCachedEntitlements(ub.userId);
        const canPersonalReply = isOwner || Boolean(ent?.features.includes("personal_autoreply"));
        const canOwnAi = isOwner || Boolean(ent?.features.includes("ai_autoreply"));
        const canPlatformAi = isOwner || Boolean(ent?.features.includes("platform_ai"));
        const hasOwnAiKey = Boolean(ub.aiApiKey);
        const aiActive = Boolean(ub.aiConfig.enabled) && (hasOwnAiKey ? canOwnAi : canPlatformAi);
        const staticAllowed = Boolean(ub.autoReplyConfig.enabled) && canPersonalReply;
        if (!staticAllowed && !aiActive) return;
        const cooldownMs = ub.autoReplyConfig.cooldownMinutes * 60 * 1e3;
        const lastSent = ub.cooldowns.get(senderKey) || 0;
        const antiLoopMs = 2e3;
        if (cooldownMs === 0) {
          if (nowMs - lastSent < antiLoopMs) return;
        } else if (matchedRule) {
          if (nowMs - lastSent < Math.min(cooldownMs, 10 * 1e3)) return;
        } else if (aiActive) {
          if (nowMs - lastSent < Math.min(cooldownMs, 6 * 1e3)) return;
        } else if (nowMs - lastSent < cooldownMs) {
          return;
        }
        let replyText = "";
        let matchedLabel = "Asosiy xabar";
        if (matchedRule && staticAllowed) {
          replyText = matchedRule.reply;
          matchedLabel = matchedRule.keyword;
        } else if (aiActive && rawText) {
          let activeApiKey = hasOwnAiKey && canOwnAi ? ub.aiApiKey : "";
          let activeCfg = ub.aiConfig;
          let usingPlatformAi = false;
          if (!activeApiKey && canPlatformAi) {
            const poolRes = await resolvePlatformAiForUser(ub.userId, {
              isOwnerAdmin: isOwner
            });
            if (poolRes.ok) {
              activeApiKey = poolRes.apiKey;
              activeCfg = {
                ...ub.aiConfig,
                provider: poolRes.provider,
                model: poolRes.model,
                customBaseUrl: poolRes.customBaseUrl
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
              history: hist
            });
            if (aiRes.ok) {
              replyText = aiRes.text;
              matchedLabel = usingPlatformAi ? `Admin AI (${aiRes.provider})` : `AI (${aiRes.provider})`;
              ub.aiReplyCount += 1;
              ub.aiLastError = "";
              if (usingPlatformAi) {
                void recordPlatformAiUsage(ub.userId);
              }
              const nextHist = [
                ...hist,
                { role: "user", text: rawText.slice(0, 500) },
                { role: "assistant", text: aiRes.text.slice(0, 500) }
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
                matchedLabel = "Asosiy (AI zaxira)";
              }
            }
          } else if (ub.aiConfig.fallbackToStatic && staticAllowed) {
            replyText = ub.autoReplyConfig.message;
            matchedLabel = "Asosiy (AI zaxira)";
          }
        } else if (staticAllowed) {
          replyText = ub.autoReplyConfig.message;
        }
        if (!replyText) return;
        await msg.reply({ message: replyText });
        ub.cooldowns.set(senderKey, nowMs);
        if (ub.cooldowns.size > 1e3) {
          const oldestKey = ub.cooldowns.keys().next().value;
          if (oldestKey) ub.cooldowns.delete(oldestKey);
        }
        ub.autoReplyCount += 1;
        ub.recentReplies.unshift({
          id: crypto4.randomUUID().slice(0, 8),
          senderName,
          matchedRule: matchedLabel,
          repliedAtMs: nowMs
        });
        if (ub.recentReplies.length > 20) ub.recentReplies.length = 20;
      } catch (err) {
        ub.lastError = sanitizeError(err);
      }
    }
  };
  client.addEventHandler(ub.eventHandler, new NewMessage({ incoming: true }));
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
  void applyClockUpdate(ub, true);
  ub.clockTimer = setInterval(() => {
    void applyClockUpdate(ub, false);
  }, 2e4);
  await persistActiveUserbot(ub);
  return ub;
}
async function persistActiveUserbot(ub) {
  try {
    const rawSession = ub.client.session.save();
    if (typeof rawSession !== "string" || !rawSession) return;
    const encSession = await encryptSecret(rawSession);
    const aiApiKeyEnc = ub.aiApiKey ? await encryptSecret(ub.aiApiKey) : "";
    const storageKey = ub.userId ? `tg_${ub.userId}` : ub.ownerSession;
    await saveLiveSession({
      sessionKey: `ub:${storageKey}`,
      ownerSession: storageKey,
      kind: "userbot",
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
        aiConfig: ub.aiConfig
      },
      updatedAtMs: Date.now()
    });
  } catch (err) {
    console.warn("Userbot persist warning:", sanitizeError(err));
  }
}
async function restorePersistedUserbots() {
  const creds = getTgApiCredentials();
  if (!creds) return 0;
  let restored = 0;
  try {
    const rows = await listLiveSessionsByKind("userbot", MAX_ACTIVE_USERBOTS);
    for (const row of rows) {
      const storageKey = row.ownerSession || row.sessionKey.replace(/^ub:/, "");
      if (activeUserbots.has(storageKey)) continue;
      const enc = typeof row.payload?.encSession === "string" ? row.payload.encSession : "";
      if (!enc) continue;
      const plainSession = await decryptSecret(enc);
      if (!plainSession) continue;
      try {
        const client = new TelegramClient(new StringSession(plainSession), creds.apiId, creds.apiHash, {
          connectionRetries: 2
        });
        await client.connect();
        const me = await client.getMe().catch(() => null);
        if (!me) {
          await client.disconnect().catch(() => {
          });
          continue;
        }
        const phoneMasked = String(row.payload?.phoneMasked || "***");
        const ub = await activateUserbot(
          storageKey,
          phoneMasked,
          client,
          row.payload?.clockConfig,
          row.payload?.autoReplyConfig
        );
        if (typeof row.payload?.clockActive === "boolean") {
          ub.clockActive = row.payload.clockActive;
        }
        if (row.payload?.aiConfig) {
          ub.aiConfig = safeAiPersonaConfig(row.payload.aiConfig);
        }
        if (typeof row.payload?.aiApiKeyEnc === "string" && row.payload.aiApiKeyEnc) {
          const decAiKey = await decryptSecret(row.payload.aiApiKeyEnc);
          if (decAiKey) {
            ub.aiApiKey = decAiKey;
            ub.aiConfig.apiKeyMasked = ub.aiConfig.apiKeyMasked || maskApiKey(decAiKey);
          }
        }
        if (ub.userId) {
          activeUserbots.set(`tg_${ub.userId}`, ub);
        }
        restored += 1;
      } catch {
      }
    }
  } catch {
  }
  if (restored > 0) {
    console.log(`BotUsta: Restored ${restored} persisted userbot session(s).`);
  }
  return restored;
}
function clearUserbotSessionAlias(sid) {
  if (!sid) return;
  void cleanupPending(sid);
  for (const key of [sid, `sid_${sid}`]) {
    const candidate = activeUserbots.get(key);
    if (candidate) {
      activeUserbots.delete(key);
    }
  }
}
function findUserbotStrict(ownerKey, fallbackSid) {
  if (ownerKey && ownerKey.startsWith("tg_")) {
    const expectedId = ownerKey.slice(3);
    const ub = activeUserbots.get(ownerKey);
    if (ub && (!ub.userId || ub.userId === expectedId)) {
      return ub;
    }
    return void 0;
  }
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
  return void 0;
}
function findUserbot(ownerKey, fallbackSid) {
  return findUserbotStrict(ownerKey, fallbackSid);
}
function serializeStatus(ownerKey, fallbackSid) {
  const configured = Boolean(getTgApiCredentials());
  const ub = findUserbot(ownerKey, fallbackSid);
  const pending = fallbackSid && pendingLogins.get(fallbackSid) || ownerKey && pendingLogins.get(ownerKey) || void 0;
  if (!ub) {
    return {
      ok: true,
      configured,
      connected: false,
      pendingPhone: pending && Date.now() - pending.createdAtMs < PENDING_TTL_MS ? maskPhone(pending.phone) : ""
    };
  }
  return {
    ok: true,
    configured,
    connected: true,
    persisted: true,
    pendingPhone: "",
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
    startedAtMs: ub.startedAtMs
  };
}
function registerUserbotRoutes(app, helpers) {
  setInterval(() => {
    const now = Date.now();
    for (const [sid, p] of pendingLogins.entries()) {
      if (now - p.createdAtMs > PENDING_TTL_MS) {
        void cleanupPending(sid);
      }
    }
  }, 6e4).unref();
  app.get("/api/userbot/status", (req, res) => {
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    res.json(serializeStatus(ownerKey, sid));
  });
  app.post("/api/userbot/send-code", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const creds = getTgApiCredentials();
    if (!creds) {
      res.status(503).json({
        ok: false,
        error: "Serverda TG_API_ID va TG_API_HASH hali sozlanmagan. Secrets bo\u2018limiga qo\u2018shing."
      });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    if (activeUserbots.size >= MAX_ACTIVE_USERBOTS && !findUserbot(ownerKey, sid)) {
      res.status(429).json({ ok: false, error: "Serverda faol sessiyalar limiti to\u2018lgan. Keyinroq urinib ko\u2018ring." });
      return;
    }
    const phone = String(req.body?.phone || "").replace(/[\s()-]/g, "");
    if (!/^\+\d{9,15}$/.test(phone)) {
      res.status(400).json({ ok: false, error: "Telefon raqamni xalqaro formatda kiriting: +998901234567" });
      return;
    }
    const now = Date.now();
    const hits = (sendCodeHits.get(sid) || []).filter((t) => now - t < SEND_CODE_WINDOW_MS);
    if (hits.length >= SEND_CODE_MAX) {
      res.status(429).json({ ok: false, error: "Juda ko\u2018p urinish. 10 daqiqadan keyin qayta urining." });
      return;
    }
    hits.push(now);
    sendCodeHits.set(sid, hits);
    await cleanupPending(sid);
    try {
      const client = new TelegramClient(new StringSession(""), creds.apiId, creds.apiHash, {
        connectionRetries: 2
      });
      await client.connect();
      const sent = await client.sendCode({ apiId: creds.apiId, apiHash: creds.apiHash }, phone);
      pendingLogins.set(sid, {
        ownerSession: sid,
        phone,
        phoneCodeHash: sent.phoneCodeHash,
        client,
        createdAtMs: Date.now(),
        attempts: 0
      });
      res.json({ ok: true, phoneMasked: maskPhone(phone), isCodeViaApp: Boolean(sent.isCodeViaApp) });
    } catch (err) {
      res.status(400).json({ ok: false, error: sanitizeError(err) });
    }
  });
  app.post("/api/userbot/verify-code", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: "Sessiya topilmadi. Avval kod so\u2018rang." });
      return;
    }
    const pending = pendingLogins.get(sid);
    if (!pending || Date.now() - pending.createdAtMs > PENDING_TTL_MS) {
      await cleanupPending(sid);
      res.status(400).json({ ok: false, error: "Kod muddati tugagan. Qaytadan telefon raqam kiriting." });
      return;
    }
    if (pending.attempts >= VERIFY_MAX_ATTEMPTS) {
      await cleanupPending(sid);
      res.status(429).json({ ok: false, error: "Juda ko\u2018p xato urinish. Qaytadan kod oling." });
      return;
    }
    const code = String(req.body?.code || "").replace(/\D/g, "").slice(0, 8);
    if (code.length < 4) {
      res.status(400).json({ ok: false, error: "Telegram yoki SMS orqali kelgan kodni kiriting." });
      return;
    }
    pending.attempts += 1;
    try {
      await pending.client.invoke(
        new Api.auth.SignIn({
          phoneNumber: pending.phone,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode: code
        })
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
        await deleteLiveSession(`ub:${sid}`).catch(() => {
        });
        await deleteLiveSession(`ub:${authSid}`).catch(() => {
        });
      }
      await persistActiveUserbot(ub);
      helpers.onAuthenticated?.(authSid, {
        id: ub.userId,
        firstName: ub.accountFirstName,
        username: ub.username || void 0,
        phoneMasked: ub.phoneMasked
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
  app.post("/api/userbot/verify-password", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: "Sessiya topilmadi." });
      return;
    }
    const pending = pendingLogins.get(sid);
    if (!pending || Date.now() - pending.createdAtMs > PENDING_TTL_MS) {
      await cleanupPending(sid);
      res.status(400).json({ ok: false, error: "Sessiya muddati tugagan. Qaytadan boshlang." });
      return;
    }
    if (pending.attempts >= VERIFY_MAX_ATTEMPTS) {
      await cleanupPending(sid);
      res.status(429).json({ ok: false, error: "Juda ko\u2018p xato urinish. Qaytadan kod oling." });
      return;
    }
    const password = String(req.body?.password || "");
    if (!password) {
      res.status(400).json({ ok: false, error: "2FA bulutli parolni kiriting." });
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
        await deleteLiveSession(`ub:${sid}`).catch(() => {
        });
        await deleteLiveSession(`ub:${authSid}`).catch(() => {
        });
      }
      await persistActiveUserbot(ub);
      helpers.onAuthenticated?.(authSid, {
        id: ub.userId,
        firstName: ub.accountFirstName,
        username: ub.username || void 0,
        phoneMasked: ub.phoneMasked
      });
      const nextOwnerKey = ub.userId ? `tg_${ub.userId}` : `sid_${authSid}`;
      res.json(serializeStatus(nextOwnerKey, authSid));
    } catch (err) {
      res.status(400).json({ ok: false, error: sanitizeError(err) });
    }
  });
  app.post("/api/userbot/config", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(404).json({ ok: false, error: "Shaxsiy akkaunt hali ulanmagan." });
      return;
    }
    if (req.body?.clockActive === true) {
      const check = await hasUserbotFeature(ub.userId, "live_clock");
      if (!check.ok) {
        res.status(403).json({
          ok: false,
          errorCode: "plan_feature_required",
          feature: "live_clock",
          error: `Jonli soat \xAB${check.ent.planName}\xBB tarifida yo\u2018q. Profil Plus, Pro yoki VIP tarifini ulang.`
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
        const check = await hasUserbotFeature(ub.userId, "personal_autoreply");
        if (!check.ok) {
          res.status(403).json({
            ok: false,
            errorCode: "plan_feature_required",
            feature: "personal_autoreply",
            error: `Shaxsiy avto-javob \xAB${check.ent.planName}\xBB tarifida yo\u2018q. Profil Plus, Pro yoki VIP tarifiga o\u2018ting.`
          });
          return;
        }
      }
      ub.autoReplyConfig = nextAuto;
    }
    if (req.body?.aiConfig) {
      const nextAi = safeAiPersonaConfig(req.body.aiConfig);
      if (nextAi.provider === "custom" && nextAi.customBaseUrl && !isSafeCustomHttpsUrl(nextAi.customBaseUrl)) {
        res.status(400).json({ ok: false, error: "Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi." });
        return;
      }
      const isPlatformMode = ub.aiConfig.apiKeyMasked === "Admin AI API (Tarif)" && !ub.aiApiKey;
      if (nextAi.enabled) {
        const needed = isPlatformMode ? "platform_ai" : "ai_autoreply";
        const check = await hasUserbotFeature(ub.userId, needed);
        if (!check.ok) {
          res.status(403).json({
            ok: false,
            errorCode: "plan_feature_required",
            feature: needed,
            error: `AI avto-javob \xAB${check.ent.planName}\xBB tarifida yo\u2018q. Tarifni yangilang.`
          });
          return;
        }
      }
      ub.aiConfig = {
        ...nextAi,
        apiKeyMasked: isPlatformMode ? "Admin AI API (Tarif)" : ub.aiApiKey ? ub.aiConfig.apiKeyMasked || maskApiKey(ub.aiApiKey) : "",
        enabled: Boolean((ub.aiApiKey || isPlatformMode) && nextAi.enabled)
      };
    }
    if (ub.clockActive) {
      await applyClockUpdate(ub, true);
    }
    await persistActiveUserbot(ub);
    res.json(serializeStatus(ownerKey, sid));
  });
  app.post("/api/userbot/sync-now", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(404).json({ ok: false, error: "Shaxsiy akkaunt ulanmagan." });
      return;
    }
    const check = await hasUserbotFeature(ub.userId, "live_clock");
    if (!check.ok) {
      res.status(403).json({
        ok: false,
        errorCode: "plan_feature_required",
        feature: "live_clock",
        error: `Jonli soat \xAB${check.ent.planName}\xBB tarifida yo\u2018q. Profil Plus, Pro yoki VIP tarifini ulang.`
      });
      return;
    }
    await applyClockUpdate(ub, true);
    res.json(serializeStatus(ownerKey, sid));
  });
  app.post("/api/userbot/disconnect", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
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
      await deleteLiveSession(`ub:${permanentKey}`).catch(() => {
      });
    }
    if (ownerKey && ownerKey.startsWith("sid_")) {
      await deleteLiveSession(`ub:${ownerKey}`).catch(() => {
      });
    }
    res.json(serializeStatus(ownerKey, sid));
  });
  const createBotHits = /* @__PURE__ */ new Map();
  const CREATE_BOT_TOKEN_RE = /\b(\d{6,12}:[A-Za-z0-9_-]{30,50})\b/;
  const waitForBotFatherReply = async (client, afterId, timeoutMs = 12e3) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 700));
      const msgs = await client.getMessages("BotFather", { limit: 4 });
      for (const m of msgs) {
        if (!m.out && typeof m.id === "number" && m.id > afterId && m.message) {
          return { id: m.id, text: String(m.message) };
        }
      }
    }
    return null;
  };
  const getLatestBotFatherMsgId = async (client) => {
    try {
      const msgs = await client.getMessages("BotFather", { limit: 1 });
      return msgs[0] && typeof msgs[0].id === "number" ? msgs[0].id : 0;
    } catch {
      return 0;
    }
  };
  const sendBotFatherCommand = async (client, text, timeoutMs = 12e3) => {
    const beforeId = await getLatestBotFatherMsgId(client);
    await client.sendMessage("BotFather", { message: text });
    return waitForBotFatherReply(client, beforeId, timeoutMs);
  };
  app.post("/api/userbot/create-bot", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (!ub) {
      res.status(401).json({
        ok: false,
        errorCode: "not_connected",
        error: "Avval shaxsiy Telegram akkauntingizni ulang (Telefon + SMS)."
      });
      return;
    }
    const rateKey = ownerKey || sid || "anon";
    const uidForLimit = ub.userId || ownerKey || "";
    if (!isAdminTelegramId(uidForLimit)) {
      const [ent, ownedBots] = await Promise.all([
        getCachedEntitlements(uidForLimit),
        listFullBotsByOwner(`tg_${uidForLimit.replace(/^tg_/, "")}`)
      ]);
      if (ownedBots.length >= ent.maxBots) {
        res.status(403).json({
          ok: false,
          errorCode: "plan_limit_bots",
          error: `Sizning \xAB${ent.planName}\xBB tarifingizda maksimal ${ent.maxBots} ta bot yaratish mumkin. Ko\u2018proq bot uchun tarifni oshiring.`
        });
        return;
      }
    }
    const rawName = String(req.body?.name || "").trim().replace(/\s+/g, " ").slice(0, 64);
    if (rawName.length < 2) {
      res.status(400).json({ ok: false, error: "Bot nomi kamida 2 ta belgidan iborat bo\u2018lishi kerak." });
      return;
    }
    let cleanUser = String(req.body?.username || "").trim().replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
    if (!cleanUser.toLowerCase().endsWith("bot")) {
      cleanUser = `${cleanUser.slice(0, 28)}_bot`;
    }
    cleanUser = cleanUser.slice(0, 32);
    if (cleanUser.length < 5 || !/^[a-zA-Z][a-zA-Z0-9_]{3,30}bot$/i.test(cleanUser)) {
      res.status(400).json({
        ok: false,
        errorCode: "invalid_username",
        error: "Username harf bilan boshlanib, oxiri bot bilan tugashi kerak (masalan: baraka_uz_bot)."
      });
      return;
    }
    const now = Date.now();
    const hits = (createBotHits.get(rateKey) || []).filter((t) => now - t < 10 * 60 * 1e3);
    if (hits.length >= 5) {
      res.status(429).json({
        ok: false,
        errorCode: "rate_limit",
        error: "10 daqiqa ichida juda ko\u2018p bot yaratishga urindingiz. Biroz kuting."
      });
      return;
    }
    hits.push(now);
    createBotHits.set(rateKey, hits);
    const description = String(req.body?.description || "").trim().slice(0, 500);
    const about = String(req.body?.about || "").trim().slice(0, 120);
    try {
      await ub.client.sendMessage("BotFather", { message: "/cancel" }).catch(() => {
      });
      await new Promise((r) => setTimeout(r, 350));
      const step1 = await sendBotFatherCommand(ub.client, "/newbot", 12e3);
      if (!step1) {
        res.status(504).json({ ok: false, error: "Telegram (@BotFather) javob bermadi. Qaytadan urinib ko\u2018ring." });
        return;
      }
      if (/too many bots|20 bots|can't create/i.test(step1.text)) {
        res.status(400).json({
          ok: false,
          errorCode: "limit_reached",
          error: "Telegram bitta akkauntda maksimal 20 ta bot yaratishga ruxsat beradi. Eskilaridan birini o\u2018chiring."
        });
        return;
      }
      const step2 = await sendBotFatherCommand(ub.client, rawName, 12e3);
      if (!step2) {
        await ub.client.sendMessage("BotFather", { message: "/cancel" }).catch(() => {
        });
        res.status(504).json({ ok: false, error: "Bot nomini yuborishda javob kechikdi. Qaytadan urining." });
        return;
      }
      const step3 = await sendBotFatherCommand(ub.client, cleanUser, 14e3);
      if (!step3) {
        await ub.client.sendMessage("BotFather", { message: "/cancel" }).catch(() => {
        });
        res.status(504).json({ ok: false, error: "Username yuborishda javob kechikdi. Qaytadan urining." });
        return;
      }
      const tokenMatch = step3.text.match(CREATE_BOT_TOKEN_RE);
      if (!tokenMatch) {
        await ub.client.sendMessage("BotFather", { message: "/cancel" }).catch(() => {
        });
        if (/already taken|occupied/i.test(step3.text)) {
          res.status(409).json({
            ok: false,
            errorCode: "username_taken",
            error: `@${cleanUser} allaqachon band. \xABBo\u2018sh variant\xBB tugmasini bosib qayta urining.`
          });
          return;
        }
        if (/invalid|must end in/i.test(step3.text)) {
          res.status(400).json({
            ok: false,
            errorCode: "invalid_username",
            error: "Username formati noto\u2018g\u2018ri. Faqat lotin harflari, raqam va _ ishlating, oxiri _bot bo\u2018lsin."
          });
          return;
        }
        if (/too many bots|20 bots|flood|try again/i.test(step3.text)) {
          res.status(429).json({
            ok: false,
            errorCode: "limit_reached",
            error: "Telegram cheklovi: hozircha yangi bot yaratib bo\u2018lmadi. Birozdan so\u2018ng qayta urining."
          });
          return;
        }
        res.status(400).json({
          ok: false,
          errorCode: "botfather_rejected",
          error: "Telegram botni yarata olmadi. Boshqa username bilan qayta urining."
        });
        return;
      }
      const newToken = tokenMatch[1];
      if (description) {
        await fetch(`https://api.telegram.org/bot${newToken}/setMyDescription`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description })
        }).catch(() => {
        });
      }
      if (about) {
        await fetch(`https://api.telegram.org/bot${newToken}/setMyShortDescription`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ short_description: about })
        }).catch(() => {
        });
      }
      res.json({
        ok: true,
        name: rawName,
        username: cleanUser,
        token: newToken
      });
    } catch (err) {
      await ub.client.sendMessage("BotFather", { message: "/cancel" }).catch(() => {
      });
      res.status(500).json({ ok: false, error: sanitizeError(err) });
    }
  });
  app.post("/api/userbot/ai/connect", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getOrCreateSession(req, res);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    const rawApiKey = String(req.body?.apiKey || "").trim();
    const usePlatformAi = Boolean(req.body?.usePlatformAi);
    const incomingAiCfg = safeAiPersonaConfig(req.body?.aiConfig);
    if (incomingAiCfg.provider === "custom" && incomingAiCfg.customBaseUrl && !isSafeCustomHttpsUrl(incomingAiCfg.customBaseUrl)) {
      res.status(400).json({ ok: false, error: "Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi." });
      return;
    }
    if (usePlatformAi && !rawApiKey) {
      const uid = ub?.userId || ownerKey || "";
      const poolRes = await resolvePlatformAiForUser(uid, { isOwnerAdmin: isAdminTelegramId(uid) });
      if (!poolRes.ok) {
        res.status(403).json({ ok: false, error: poolRes.error });
        return;
      }
      const nextAiConfig2 = {
        ...incomingAiCfg,
        enabled: true,
        provider: poolRes.provider,
        model: poolRes.model,
        customBaseUrl: "",
        apiKeyMasked: "Admin AI API (Tarif)"
      };
      if (ub) {
        ub.aiApiKey = "";
        ub.aiConfig = nextAiConfig2;
        ub.aiLastError = "";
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
        apiKeyMasked: "Admin AI API (Tarif)",
        aiConfig: nextAiConfig2,
        ...ub ? serializeStatus(ownerKey, sid) : {}
      });
      return;
    }
    const ownUid = ub?.userId || ownerKey || "";
    const ownAiCheck = await hasUserbotFeature(ownUid, "ai_autoreply");
    if (!ownAiCheck.ok) {
      res.status(403).json({
        ok: false,
        errorCode: "plan_feature_required",
        feature: "ai_autoreply",
        error: `Shaxsiy AI avto-javob \xAB${ownAiCheck.ent.planName}\xBB tarifida yo\u2018q. AI Yordamchi, Pro yoki VIP tarifiga o\u2018ting.`
      });
      return;
    }
    const keyToUse = rawApiKey || ub?.aiApiKey || "";
    if (!keyToUse) {
      res.status(400).json({ ok: false, error: "Iltimos, AI API kalitini kiriting yoki tarifingizdagi Admin AI API ni tanlang." });
      return;
    }
    const testRes = await testAiConnection({
      apiKey: keyToUse,
      config: incomingAiCfg,
      ownerName: ub?.accountFirstName || "Egasi"
    });
    if (!testRes.ok) {
      res.status(400).json({ ok: false, error: testRes.error });
      return;
    }
    const nextAiConfig = {
      ...incomingAiCfg,
      enabled: true,
      provider: testRes.provider,
      model: testRes.model,
      apiKeyMasked: testRes.apiKeyMasked
    };
    if (ub) {
      ub.aiApiKey = keyToUse;
      ub.aiConfig = nextAiConfig;
      ub.aiLastError = "";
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
      ...ub ? serializeStatus(ownerKey, sid) : {}
    });
  });
  app.post("/api/userbot/ai/models", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    const rawApiKey = String(req.body?.apiKey || "").trim() || ub?.aiApiKey || "";
    const aiCfg = safeAiPersonaConfig(req.body?.aiConfig || ub?.aiConfig);
    if (aiCfg.provider === "custom" && aiCfg.customBaseUrl && !isSafeCustomHttpsUrl(aiCfg.customBaseUrl)) {
      res.status(400).json({ ok: false, error: "Faqat xavfsiz ommaviy HTTPS server manzili ruxsat etiladi." });
      return;
    }
    if (!rawApiKey) {
      res.status(400).json({ ok: false, error: "Modellarni yuklash uchun avval API kalitni kiriting." });
      return;
    }
    const listRes = await fetchProviderModels({
      apiKey: rawApiKey,
      provider: aiCfg.provider,
      customBaseUrl: aiCfg.customBaseUrl
    });
    if (!listRes.ok) {
      res.status(400).json({ ok: false, error: listRes.error });
      return;
    }
    res.json({
      ok: true,
      provider: listRes.provider,
      models: listRes.models,
      live: listRes.live
    });
  });
  app.post("/api/userbot/ai/test", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    let rawApiKey = String(req.body?.apiKey || "").trim() || ub?.aiApiKey || "";
    const message = String(req.body?.message || "Assalomu alaykum!").trim().slice(0, 800);
    let aiCfg = safeAiPersonaConfig(req.body?.aiConfig || ub?.aiConfig);
    let usingPlatformAi = false;
    if (!rawApiKey) {
      const uid = ub?.userId || ownerKey || "";
      const poolRes = await resolvePlatformAiForUser(uid, { isOwnerAdmin: isAdminTelegramId(uid) });
      if (!poolRes.ok) {
        res.status(400).json({ ok: false, error: poolRes.error || "Sinov uchun avval AI API kalitini ulang." });
        return;
      }
      rawApiKey = poolRes.apiKey;
      aiCfg = {
        ...aiCfg,
        provider: poolRes.provider,
        model: poolRes.model,
        customBaseUrl: poolRes.customBaseUrl
      };
      usingPlatformAi = true;
    }
    const reply = await generateAiReply({
      apiKey: rawApiKey,
      config: aiCfg,
      ownerName: ub?.accountFirstName || "Profil egasi",
      senderName: "Mijoz",
      incomingText: message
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
      latencyMs: reply.latencyMs
    });
  });
  app.post("/api/userbot/ai/disconnect", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi ruxsat etilmagan." });
      return;
    }
    const sid = helpers.getSessionFromReq(req);
    const ownerKey = helpers.getOwnerKey?.(req) || null;
    const ub = findUserbot(ownerKey, sid);
    if (ub) {
      ub.aiApiKey = "";
      ub.aiConfig = { ...ub.aiConfig, enabled: false, apiKeyMasked: "" };
      ub.aiHistory.clear();
      ub.aiLastError = "";
      await persistActiveUserbot(ub);
    }
    res.json(serializeStatus(ownerKey, sid));
  });
}

// server/stateRoutes.ts
import crypto5 from "node:crypto";
var ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
function mapDbStatusToUiStatus(status) {
  switch (status) {
    case "confirmed":
      return "confirmed";
    case "shipping":
    case "delivering":
      return "delivering";
    case "done":
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    default:
      return "new";
  }
}
function mapUiStatusToDbStatus(status) {
  switch (status) {
    case "confirmed":
      return "confirmed";
    case "delivering":
    case "shipping":
      return "shipping";
    case "completed":
    case "done":
      return "done";
    case "cancelled":
      return "cancelled";
    default:
      return "new";
  }
}
function sanitizeUrl(raw) {
  const s = String(raw || "").trim().slice(0, 500);
  if (!s) return "";
  if (s.startsWith("/api/uploads/")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    return "";
  }
  return "";
}
function sanitizeCatalogItemPayload(botId, ownerKey, input, existingId) {
  const now = Date.now();
  const id = existingId && ID_RE.test(existingId) ? existingId : `item_${crypto5.randomBytes(6).toString("hex")}`;
  const mediaType = input.mediaType === "movie" ? "movie" : "product";
  return {
    id,
    botId,
    ownerId: ownerKey,
    name: String(input.name || "Element").trim().slice(0, 120) || "Element",
    description: String(input.description || "").trim().slice(0, 400),
    category: String(input.category || (mediaType === "movie" ? "Kino" : "Asosiy")).trim().slice(0, 60),
    emoji: String(input.emoji || (mediaType === "movie" ? "\u{1F3AC}" : "\u{1F4E6}")).trim().slice(0, 12),
    imageUrl: sanitizeUrl(input.imageUrl),
    mediaType,
    movieCode: String(input.movieCode || "").trim().slice(0, 32),
    videoUrl: sanitizeUrl(input.videoUrl),
    year: Number.isFinite(Number(input.year)) && Number(input.year) > 1900 ? Math.round(Number(input.year)) : void 0,
    duration: String(input.duration || "").trim().slice(0, 32) || void 0,
    quality: String(input.quality || "").trim().slice(0, 24) || void 0,
    rating: Number.isFinite(Number(input.rating)) ? Math.min(10, Math.max(0, Number(input.rating))) : void 0,
    isVip: Boolean(input.isVip),
    price: Math.max(0, Math.min(1e9, Math.round(Number(input.price) || 0))),
    oldPrice: Math.max(0, Math.min(1e9, Math.round(Number(input.oldPrice) || 0))),
    inStock: input.inStock === void 0 ? true : Boolean(input.inStock),
    salesCount: Math.max(0, Math.round(Number(input.salesCount) || 0)),
    createdAtMs: Number(input.createdAtMs) || now,
    updatedAtMs: now
  };
}
function dbOrderToUiOrder(o, ownerKey) {
  const uiStatus = mapDbStatusToUiStatus(o.status);
  const daysAgo = Math.max(0, Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 864e5));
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
    paymentStatus: uiStatus === "completed" ? "paid" : uiStatus === "cancelled" ? "refunded" : "pending",
    status: uiStatus,
    source: o.source === "miniapp" ? "simulator" : "manual",
    note: "",
    dayOffset: Math.min(6, daysAgo),
    createdAtMs: o.createdAtMs,
    updatedAtMs: o.updatedAtMs
  };
}
function registerStateRoutes(app, helpers) {
  const resolveOwnerKey = (req, res) => {
    const sid = res ? helpers.getOrCreateSession(req, res) : helpers.getSessionFromReq(req);
    const tgUser = getAuthenticatedTelegramUser(sid);
    if (tgUser && tgUser.id) {
      return `tg_${tgUser.id}`;
    }
    return sid ? `sid_${sid}` : "";
  };
  app.get("/api/state/bots", async (req, res) => {
    const ownerKey = resolveOwnerKey(req, res);
    if (!ownerKey) {
      res.json({ ok: true, ownerKey: "", bots: [] });
      return;
    }
    try {
      const records = await listFullBotsByOwner(ownerKey, 100);
      const bots = records.map((r) => ({ ...r.data, id: r.id, ownerId: r.ownerKey, updatedAtMs: r.updatedAtMs }));
      res.json({ ok: true, ownerKey, bots });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Server xatosi" });
    }
  });
  app.post("/api/state/bots", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    if (!ownerKey) {
      res.status(401).json({ ok: false, error: "Sessiya topilmadi." });
      return;
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const rawBot = body.bot && typeof body.bot === "object" ? body.bot : body;
    const requestedId = String(rawBot.id || "").trim();
    const botId = requestedId && ID_RE.test(requestedId) ? requestedId : `bot_${crypto5.randomBytes(6).toString("hex")}`;
    const existing = await getFullBot(botId);
    if (existing && existing.ownerKey !== ownerKey) {
      res.status(403).json({ ok: false, error: "Bu bot boshqa foydalanuvchiga tegishli." });
      return;
    }
    if (!existing && !isAdminTelegramId(ownerKey.replace(/^tg_/, ""))) {
      const [ent, ownedBots] = await Promise.all([
        getUserEntitlements(ownerKey),
        listFullBotsByOwner(ownerKey)
      ]);
      if (ownedBots.length >= ent.maxBots) {
        res.status(403).json({
          ok: false,
          errorCode: "plan_limit_bots",
          error: `Sizning \xAB${ent.planName}\xBB tarifingizda maksimal ${ent.maxBots} ta bot yaratish mumkin. Ko\u2018proq bot uchun tarifni oshiring.`
        });
        return;
      }
    }
    const now = Date.now();
    const fullBotData = {
      ...rawBot,
      id: botId,
      ownerId: ownerKey,
      name: String(rawBot.name || "Yangi bot").trim().slice(0, 80),
      username: String(rawBot.username || "yangi_bot").trim().replace(/^@/, "").slice(0, 64),
      createdAtMs: Number(rawBot.createdAtMs) || now,
      updatedAtMs: now
    };
    try {
      await upsertFullBot({ id: botId, ownerKey, data: fullBotData, updatedAtMs: now });
      const marketing = fullBotData.marketing && typeof fullBotData.marketing === "object" ? fullBotData.marketing : {};
      const payments = fullBotData.payments && typeof fullBotData.payments === "object" ? fullBotData.payments : {};
      const settings = fullBotData.settings && typeof fullBotData.settings === "object" ? fullBotData.settings : {};
      await upsertBotRecord({
        botId,
        ownerSession: ownerKey,
        name: String(fullBotData.name || "Bot"),
        username: String(fullBotData.username || ""),
        category: String(fullBotData.category || ""),
        templateId: String(fullBotData.templateId || ""),
        accentColor: String(fullBotData.accentColor || "#0284C7"),
        currency: payments.currency === "USD" ? "USD" : "UZS",
        forceSubEnabled: Boolean(marketing.forceSubEnabled),
        forceSubChannels: Array.isArray(marketing.forceSubChannels) ? marketing.forceSubChannels.map((c) => String(c)) : [],
        adminIds: Array.isArray(settings.adminIds) ? settings.adminIds.map((n) => Number(n)).filter((n) => Number.isFinite(n)) : [],
        updatedAtMs: now
      });
      const seedItems = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
      const savedItems = [];
      for (const rawItem of seedItems) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const cleanItem = sanitizeCatalogItemPayload(
          botId,
          ownerKey,
          rawItem,
          String(rawItem.id || "") || void 0
        );
        await upsertCatalogItemRecord({
          id: cleanItem.id,
          botId,
          ownerKey,
          data: cleanItem,
          updatedAtMs: now
        });
        savedItems.push(cleanItem);
      }
      res.json({ ok: true, bot: fullBotData, items: savedItems });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Saqlashda xatolik" });
    }
  });
  app.patch("/api/state/bots/:botId", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const existing = await getFullBot(botId);
    if (!existing) {
      res.status(404).json({ ok: false, error: "Bot topilmadi." });
      return;
    }
    if (existing.ownerKey !== ownerKey) {
      res.status(403).json({ ok: false, error: "Bu botga ruxsatingiz yo\u2018q." });
      return;
    }
    const patch = req.body && typeof req.body === "object" ? req.body : {};
    const now = Date.now();
    const merged = {
      ...existing.data,
      ...patch,
      id: botId,
      ownerId: ownerKey,
      updatedAtMs: now
    };
    const prevMarketing = existing.data.marketing && typeof existing.data.marketing === "object" ? existing.data.marketing : {};
    const nextMarketing = merged.marketing && typeof merged.marketing === "object" ? merged.marketing : {};
    const enablingForceSub = Boolean(nextMarketing.forceSubEnabled) && !Boolean(prevMarketing.forceSubEnabled);
    if (enablingForceSub && !isAdminTelegramId(ownerKey.replace(/^tg_/, ""))) {
      const ent = await getUserEntitlements(ownerKey);
      if (!ent.features.includes("force_sub")) {
        res.status(403).json({
          ok: false,
          errorCode: "plan_feature_required",
          feature: "force_sub",
          error: `Majburiy obuna \xAB${ent.planName}\xBB tarifingizda yo\u2018q. Pro yoki Kanal Growth tarifini ulang.`
        });
        return;
      }
    }
    try {
      await upsertFullBot({ id: botId, ownerKey, data: merged, updatedAtMs: now });
      const marketing = merged.marketing && typeof merged.marketing === "object" ? merged.marketing : {};
      const payments = merged.payments && typeof merged.payments === "object" ? merged.payments : {};
      const settings = merged.settings && typeof merged.settings === "object" ? merged.settings : {};
      await upsertBotRecord({
        botId,
        ownerSession: ownerKey,
        name: String(merged.name || "Bot"),
        username: String(merged.username || ""),
        category: String(merged.category || ""),
        templateId: String(merged.templateId || ""),
        accentColor: String(merged.accentColor || "#0284C7"),
        currency: payments.currency === "USD" ? "USD" : "UZS",
        forceSubEnabled: Boolean(marketing.forceSubEnabled),
        forceSubChannels: Array.isArray(marketing.forceSubChannels) ? marketing.forceSubChannels.map((c) => String(c)) : [],
        adminIds: Array.isArray(settings.adminIds) ? settings.adminIds.map((n) => Number(n)).filter((n) => Number.isFinite(n)) : [],
        updatedAtMs: now
      });
      await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
      res.json({ ok: true, bot: merged });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Yangilashda xatolik" });
    }
  });
  app.delete("/api/state/bots/:botId", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const deleted = await deleteFullBotCascade(botId, ownerKey);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "Bot topilmadi yoki ruxsat yo\u2018q." });
      return;
    }
    await helpers.onBotDeleted?.(botId);
    res.json({ ok: true });
  });
  app.get("/api/state/bots/:botId/items", async (req, res) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi." });
      return;
    }
    const rows = await listCatalogItemsByBot(botId, ownerKey, 300);
    res.json({
      ok: true,
      items: rows.map((r) => ({ ...r.data, id: r.id, botId: r.botId, ownerId: r.ownerKey }))
    });
  });
  app.post("/api/state/bots/:botId/items", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi yoki ruxsat yo\u2018q." });
      return;
    }
    const input = req.body && typeof req.body === "object" ? req.body : {};
    const existingId = typeof input.id === "string" && ID_RE.test(input.id) ? input.id : void 0;
    const clean = sanitizeCatalogItemPayload(botId, ownerKey, input, existingId);
    try {
      await upsertCatalogItemRecord({
        id: clean.id,
        botId,
        ownerKey,
        data: clean,
        updatedAtMs: clean.updatedAtMs
      });
      await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
      res.json({ ok: true, item: clean });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Element saqlanmadi" });
    }
  });
  app.delete("/api/state/bots/:botId/items/:itemId", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    const itemId = String(req.params.itemId || "").trim();
    if (!ownerKey || !ID_RE.test(botId) || !ID_RE.test(itemId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const ok = await deleteCatalogItemRecord(itemId, botId, ownerKey);
    if (!ok) {
      res.status(404).json({ ok: false, error: "Element topilmadi yoki ruxsat yo\u2018q." });
      return;
    }
    await helpers.onBotOrCatalogChanged?.(botId, ownerKey);
    res.json({ ok: true });
  });
  app.get("/api/state/bots/:botId/orders", async (req, res) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi." });
      return;
    }
    const rows = await listStoredOrders({ botId, ownerSession: ownerKey, limit: 150 });
    res.json({ ok: true, orders: rows.map((r) => dbOrderToUiOrder(r, ownerKey)) });
  });
  app.post("/api/state/bots/:botId/orders", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi yoki ruxsat yo\u2018q." });
      return;
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const itemsSummary = String(body.itemsSummary || "").trim().slice(0, 600);
    if (!itemsSummary) {
      res.status(400).json({ ok: false, error: "Buyurtma tarkibi bo\u2018sh." });
      return;
    }
    const now = Date.now();
    const payments = bot.data.payments && typeof bot.data.payments === "object" ? bot.data.payments : {};
    const order = {
      id: `ord_${crypto5.randomBytes(6).toString("hex")}`,
      orderNumber: String(body.orderNumber || `#${crypto5.randomInt(1e3, 9999)}`).slice(0, 32),
      botId,
      botName: String(bot.data.name || "Bot").slice(0, 100),
      ownerSession: ownerKey,
      customerName: String(body.customerName || "Mijoz").slice(0, 100),
      customerUsername: String(body.customerUsername || "").slice(0, 64),
      customerPhone: String(body.customerPhone || "").slice(0, 32),
      itemsSummary,
      itemCount: Math.max(1, Math.round(Number(body.itemCount) || 1)),
      subtotal: Math.max(0, Number(body.subtotal) || Number(body.total) || 0),
      discount: Math.max(0, Number(body.discount) || 0),
      deliveryFee: Math.max(0, Number(body.deliveryFee) || 0),
      total: Math.max(0, Number(body.total) || 0),
      currency: payments.currency === "USD" ? "USD" : "UZS",
      promoCode: String(body.promoCode || "").slice(0, 32),
      paymentMethod: String(body.paymentMethod || "cash").slice(0, 32),
      status: mapUiStatusToDbStatus(String(body.status || "new")),
      source: body.source === "manual" ? "api" : "miniapp",
      createdAtMs: now,
      updatedAtMs: now
    };
    try {
      const saved = await saveOrderRecord(order);
      const prevStats = bot.data.stats && typeof bot.data.stats === "object" ? bot.data.stats : {};
      const nextStats = {
        ...prevStats,
        totalOrders: Number(prevStats.totalOrders || 0) + 1,
        totalRevenue: Number(prevStats.totalRevenue || 0) + saved.total,
        activeToday: Math.max(1, Number(prevStats.activeToday || 0))
      };
      await upsertFullBot({
        id: botId,
        ownerKey,
        data: { ...bot.data, stats: nextStats, updatedAtMs: now },
        updatedAtMs: now
      });
      await helpers.onOrderCreated?.(saved, botId);
      res.json({ ok: true, order: dbOrderToUiOrder(saved, ownerKey), stats: nextStats });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Buyurtma saqlanmadi" });
    }
  });
  app.patch("/api/state/bots/:botId/orders/:orderId/status", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    const orderId = String(req.params.orderId || "").trim();
    if (!ownerKey || !ID_RE.test(botId) || !orderId) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const dbStatus = normalizeOrderStatus(mapUiStatusToDbStatus(String(req.body?.status || "new")));
    const updated = await updateOrderStatus(orderId, dbStatus, { botId, ownerSession: ownerKey });
    if (!updated) {
      res.status(404).json({ ok: false, error: "Buyurtma topilmadi." });
      return;
    }
    res.json({ ok: true, order: dbOrderToUiOrder(updated, ownerKey) });
  });
  app.get("/api/state/bots/:botId/broadcasts", async (req, res) => {
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi." });
      return;
    }
    const rows = await listBroadcastsByBot(botId, ownerKey, 100);
    res.json({ ok: true, broadcasts: rows.map((r) => ({ ...r.data, id: r.id, botId: r.botId, ownerId: r.ownerKey })) });
  });
  app.post("/api/state/bots/:botId/broadcasts", async (req, res) => {
    if (!helpers.verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const ownerKey = resolveOwnerKey(req, res);
    const botId = String(req.params.botId || "").trim();
    if (!ownerKey || !ID_RE.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri so\u2018rov." });
      return;
    }
    const bot = await getFullBot(botId);
    if (!bot || bot.ownerKey !== ownerKey) {
      res.status(404).json({ ok: false, error: "Bot topilmadi." });
      return;
    }
    if (!isAdminTelegramId(ownerKey.replace(/^tg_/, ""))) {
      const ent = await getUserEntitlements(ownerKey);
      if (!ent.features.includes("broadcast")) {
        res.status(403).json({
          ok: false,
          errorCode: "plan_feature_required",
          feature: "broadcast",
          error: `Rassilka \xAB${ent.planName}\xBB tarifingizda yo\u2018q. Pro yoki Kanal Growth tarifiga o\u2018ting.`
        });
        return;
      }
    }
    const input = req.body && typeof req.body === "object" ? req.body : {};
    const now = Date.now();
    const id = `bc_${crypto5.randomBytes(6).toString("hex")}`;
    const record = {
      id,
      botId,
      ownerId: ownerKey,
      title: String(input.title || "Xabar").trim().slice(0, 120),
      message: String(input.message || "").trim().slice(0, 2e3),
      segment: input.segment === "buyers" || input.segment === "new" ? input.segment : "all",
      buttonText: String(input.buttonText || "").trim().slice(0, 64),
      buttonUrl: sanitizeUrl(input.buttonUrl),
      recipientCount: Math.max(0, Math.round(Number(input.recipientCount) || 0)),
      deliveredCount: Math.max(0, Math.round(Number(input.deliveredCount) || 0)),
      clickCount: Math.max(0, Math.round(Number(input.clickCount) || 0)),
      status: input.status === "scheduled" ? "scheduled" : "sent",
      createdAtMs: now
    };
    await upsertBroadcastRecord({ id, botId, ownerKey, data: record, createdAtMs: now });
    res.json({ ok: true, broadcast: record });
  });
}

// server/botustaOfficial.ts
import crypto6 from "node:crypto";
var TOKEN_REGEX2 = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
function scrub(raw) {
  return String(raw || "").replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, "[REDACTED]");
}
function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto6.timingSafeEqual(bufA, bufB);
}
function escapeMd(raw) {
  return String(raw || "").replace(/([_*`\[])/g, "\\$1");
}
function isSafeHttpsUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
function formatMoney(amount, currency) {
  const num = Number(amount) || 0;
  if (currency === "USD") return `$${num.toLocaleString("en-US")}`;
  return `${Math.round(num).toLocaleString("uz-UZ")} so\u2018m`;
}
function getAppUrl() {
  return String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
}
function getOfficialToken() {
  const tok = String(process.env.BOTUSTA_BOT_TOKEN || "").trim();
  return TOKEN_REGEX2.test(tok) ? tok : "";
}
async function officialTgCall(token, method, body, signal) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : void 0,
    signal
  });
  const json = await res.json().catch(() => ({ ok: false, description: "Invalid JSON" }));
  return json;
}
async function officialTgCallWithRetry(token, method, body, attempts = 5) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await officialTgCall(token, method, body);
    } catch (err) {
      lastError = err;
      if (attempt + 1 < attempts) {
        const delayMs = Math.min(1e3 * 2 ** attempt, 1e4);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Telegram API bilan aloqa o\u2018rnatilmadi.");
}
function buildOrderCardText(order) {
  const stEmoji = getOrderStatusEmoji(order.status);
  const stLabel = getOrderStatusLabel(order.status);
  const srcLabel = order.source === "miniapp" ? "Mini Ilova" : order.source === "api" ? "BotUsta API" : "Telegram Bot";
  const lines = [
    `${stEmoji} *Buyurtma ${order.orderNumber}* \u2014 _${stLabel}_`,
    `\u{1F916} Bot: *${order.botName || order.botId}* (${srcLabel})`,
    `\u{1F464} Mijoz: ${order.customerName}${order.customerUsername ? ` (${order.customerUsername})` : ""}`,
    `\u{1F4DE} Telefon: ${order.customerPhone || "ko\u2018rsatilmagan"}`,
    `\u{1F4E6} Tarkibi: ${order.itemsSummary || "\u2014"}`
  ];
  if (order.discount > 0 && order.promoCode) {
    lines.push(`\u{1F381} Promokod (${order.promoCode}): -${formatMoney(order.discount, order.currency)}`);
  }
  lines.push(`\u{1F4B3} To\u2018lov: ${order.paymentMethod.toUpperCase()}`);
  lines.push(`\u{1F4B0} *Jami: ${formatMoney(order.total, order.currency)}*`);
  return lines.join("\n");
}
function buildOrderActionMarkup(order) {
  const ref = order.orderNumber.slice(0, 24);
  if (order.status === "done" || order.status === "cancelled") {
    return {
      inline_keyboard: [
        [
          {
            text: order.status === "done" ? "\u{1F389} Yakunlangan" : "\u274C Bekor qilingan",
            callback_data: `ord:info:${ref}`
          }
        ]
      ]
    };
  }
  return {
    inline_keyboard: [
      [
        { text: "\u2705 Tasdiqlash", callback_data: `ord:confirmed:${ref}` },
        { text: "\u{1F69A} Yetkazishda", callback_data: `ord:shipping:${ref}` }
      ],
      [
        { text: "\u{1F389} Yakunlash", callback_data: `ord:done:${ref}` },
        { text: "\u274C Bekor qilish", callback_data: `ord:cancelled:${ref}` }
      ]
    ]
  };
}
async function sendOrderToTelegramChat(order, options) {
  const officialTok = getOfficialToken();
  const primaryTok = options?.botToken && TOKEN_REGEX2.test(options.botToken) ? options.botToken : "";
  const token = primaryTok || officialTok;
  if (!token) return { sent: 0, failed: 0 };
  const targetSet = /* @__PURE__ */ new Set();
  for (const id of options?.chatIds || []) {
    if (Number.isFinite(id) && id !== 0) targetSet.add(id);
  }
  for (const id of getAdminChatIds()) {
    targetSet.add(id);
  }
  if (targetSet.size === 0) return { sent: 0, failed: 0 };
  const text = buildOrderCardText(order);
  const reply_markup = buildOrderActionMarkup(order);
  let sent = 0;
  let failed = 0;
  for (const chatId of targetSet) {
    try {
      const payload = { chat_id: chatId, text, parse_mode: "Markdown", reply_markup };
      let res = await officialTgCall(token, "sendMessage", payload);
      if (!res.ok) {
        const plain = { chat_id: chatId, text: text.replace(/[*_]/g, ""), reply_markup };
        res = await officialTgCall(token, "sendMessage", plain);
      }
      if (!res.ok && primaryTok && officialTok && officialTok !== primaryTok) {
        res = await officialTgCall(officialTok, "sendMessage", payload);
      }
      if (res.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}
async function handleOrderStatusCallback(params) {
  if (!params.data.startsWith("ord:")) return false;
  const parts = params.data.split(":");
  const action = parts[1] || "";
  const orderRef = parts.slice(2).join(":").trim();
  if (action === "info") {
    await officialTgCall(params.token, "answerCallbackQuery", {
      callback_query_id: params.callbackId,
      text: "Bu buyurtma allaqachon yakunlangan."
    });
    return true;
  }
  const allowedSet = /* @__PURE__ */ new Set([...params.allowedAdminIds, ...getAdminChatIds()]);
  if (allowedSet.size > 0 && !allowedSet.has(params.fromUserId)) {
    await officialTgCall(params.token, "answerCallbackQuery", {
      callback_query_id: params.callbackId,
      text: "Faqat bot egasi/admin holatni o\u2018zgartira oladi.",
      show_alert: true
    });
    return true;
  }
  const nextStatus = normalizeOrderStatus(action);
  const updated = await updateOrderStatus(orderRef, nextStatus, {
    botId: params.botIdScope
  });
  if (!updated) {
    await officialTgCall(params.token, "answerCallbackQuery", {
      callback_query_id: params.callbackId,
      text: `Buyurtma (${orderRef}) bazadan topilmadi.`,
      show_alert: true
    });
    return true;
  }
  const text = buildOrderCardText(updated);
  const reply_markup = buildOrderActionMarkup(updated);
  const editRes = await officialTgCall(params.token, "editMessageText", {
    chat_id: params.chatId,
    message_id: params.messageId,
    text,
    parse_mode: "Markdown",
    reply_markup
  });
  if (!editRes.ok) {
    await officialTgCall(params.token, "editMessageText", {
      chat_id: params.chatId,
      message_id: params.messageId,
      text: text.replace(/[*_]/g, ""),
      reply_markup
    });
  }
  await officialTgCall(params.token, "answerCallbackQuery", {
    callback_query_id: params.callbackId,
    text: `${getOrderStatusEmoji(updated.status)} ${getOrderStatusLabel(updated.status)}!`
  });
  return true;
}
function buildMiniAppMarkup(extraRows = []) {
  const appUrl = getAppUrl();
  const rows = [];
  if (isSafeHttpsUrl(appUrl)) {
    rows.push([{ text: "\u{1F680} BotUsta Mini Ilovani ochish", web_app: { url: appUrl } }]);
  }
  return { inline_keyboard: [...rows, ...extraRows] };
}
function buildReplyKeyboard(_userId) {
  return { remove_keyboard: true };
}
function buildMainMenuMarkup(userId) {
  const extra = [
    [
      { text: "\u{1F916} @BotFather siz yaratish", callback_data: "bu:create" }
    ],
    [
      { text: "\u{1F4E6} 42+ Shablon", callback_data: "bu:shablon" },
      { text: "\u{1F4A1} G\u2018oya generator", callback_data: "bu:goya_next:0" }
    ],
    [
      { text: "\u{1F552} Jonli soat", callback_data: "bu:soat" },
      { text: "\u{1F4AC} Avto-javob", callback_data: "bu:avto" }
    ],
    [
      { text: "\u{1F4E2} Majburiy obuna", callback_data: "bu:obuna" },
      { text: "\u{1F6CD} Buyurtmalar", callback_data: "bu:orders" }
    ],
    [
      { text: "\u2705 Ishga tushirish rejasi", callback_data: "bu:checklist" }
    ]
  ];
  if (isAdminTelegramId(userId)) {
    extra.push([{ text: "\u{1F451} Admin Panel (Egasi)", callback_data: "adm:home" }]);
  }
  return buildMiniAppMarkup(extra);
}
function buildOfficialForceSubMarkup(missingChannels) {
  const inline_keyboard = [];
  for (const ch of missingChannels) {
    const clean = ch.trim();
    if (!clean) continue;
    const url = isSafeHttpsUrl(clean) ? clean : `https://t.me/${clean.replace(/^@+/, "")}`;
    const label = /^-100\d+$/.test(clean) ? `\u{1F4E2} Yopiq kanal (${clean.slice(-4)})` : `\u{1F4E2} ${clean}`;
    inline_keyboard.push([{ text: label, url }]);
  }
  inline_keyboard.push([{ text: "\u2705 Obunani tekshirish", callback_data: "bu:check_sub" }]);
  return { inline_keyboard };
}
async function getMissingOfficialSubChannels(token, userId) {
  if (isAdminTelegramId(userId)) return [];
  const cfg = await getOfficialForceSubConfig();
  if (!cfg.enabled || cfg.channels.length === 0) return [];
  const missing = [];
  for (const ch of cfg.channels) {
    const normalized = ch.trim();
    if (!normalized) continue;
    const isCheckable = normalized.startsWith("@") || /^-100\d+$/.test(normalized);
    if (!isCheckable) continue;
    try {
      const res = await officialTgCall(token, "getChatMember", {
        chat_id: normalized,
        user_id: userId
      });
      if (res.ok && res.result && typeof res.result === "object") {
        const status = res.result.status;
        if (status === "left" || status === "kicked") {
          missing.push(normalized);
        }
      }
    } catch {
    }
  }
  return missing;
}
function buildAdminMenuMarkup(forceSubEnabled) {
  return buildMiniAppMarkup([
    [
      { text: "\u{1F4CA} Jonli statistika", callback_data: "adm:stats" },
      { text: "\u{1F6CD} Buyurtmalar", callback_data: "adm:orders" }
    ],
    [
      { text: forceSubEnabled ? "\u{1F4E2} Majburiy: YOQIQ \u2705" : "\u{1F4E2} Majburiy: O\u2018CHIQ", callback_data: "adm:fsub" },
      { text: forceSubEnabled ? "\u23F8 O\u2018chirish" : "\u25B6\uFE0F Yoqish", callback_data: "adm:fsub_toggle" }
    ],
    [
      { text: "\u{1F4A1} Egasi g\u2018oyalari", callback_data: "adm:ideas" },
      { text: "\u{1F3E0} Asosiy menyu", callback_data: "bu:home" }
    ]
  ]);
}
async function buildAdminPanelSummary() {
  const [dbHealth, fsub, bots, orders, subs] = await Promise.all([
    getDbHealth(),
    getOfficialForceSubConfig(),
    listStoredBots(void 0, 50),
    listStoredOrders({ limit: 50 }),
    listSubscribers("official", 500)
  ]);
  const newOrders = orders.filter((o) => o.status === "new").length;
  const revenue = orders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const channelText = fsub.channels.length > 0 ? fsub.channels.map(escapeMd).join(", ") : "Kiritilmagan";
  const text = `\u{1F451} *BotUsta Egasi \u2014 Admin Panel*

\u{1F5C4} Baza: *${dbHealth.mode === "postgres" ? "Render PostgreSQL \u2705" : "Vaqtinchalik xotira"}*
\u{1F916} Saqlangan botlar: *${bots.length}*
\u{1F465} Rasmiy bot obunachilari: *${subs.length}*
\u{1F6CD} Jami buyurtmalar: *${dbHealth.counts.orders}* (Yangi: *${newOrders}*)
\u{1F4B0} Umumiy summa: *${formatMoney(revenue, "UZS")}*
\u{1F4E2} Majburiy obuna: *${fsub.enabled ? "YOQIQ \u2705" : "O\u2018CHIQ"}*
\u{1F4CE} Kanallar: ${channelText}

\u26A1\uFE0F *Tezkor buyruqlar:*
\u2022 \`/addch @kanal\` \u2014 majburiy kanal qo\u2018shish
\u2022 \`/delch @kanal\` \u2014 kanalni olib tashlash`;
  return { text, enabled: fsub.enabled };
}
async function broadcastOfficialMessage(rawText) {
  const token = getOfficialToken();
  const clean = String(rawText || "").trim().slice(0, 2e3);
  if (!token || !clean) return { total: 0, sent: 0, failed: 0 };
  const subs = await listSubscribers("official", 500);
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    if (!Number.isFinite(s.telegramUserId) || s.telegramUserId === 0) continue;
    try {
      const res = await officialTgCall(token, "sendMessage", {
        chat_id: s.telegramUserId,
        text: clean,
        reply_markup: buildMiniAppMarkup()
      });
      if (res.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { total: subs.length, sent, failed };
}
function buildTemplateCategoriesMarkup() {
  return buildMiniAppMarkup([
    [
      { text: "\u{1F6D2} Savdo & Do\u2018kon", callback_data: "cat:savdo" },
      { text: "\u{1F3AC} Kino & Anime", callback_data: "cat:kino" }
    ],
    [
      { text: "\u{1F3AE} O\u2018yin & Donat", callback_data: "cat:oyin" },
      { text: "\u{1F3C6} Konkurs & Pul", callback_data: "cat:konkurs" }
    ],
    [
      { text: "\u{1F695} Xizmat & Kafe", callback_data: "cat:xizmat" },
      { text: "\u{1F393} Ta\u2019lim & Test", callback_data: "cat:talim" }
    ],
    [{ text: "\u{1F3E0} Asosiy menyu", callback_data: "bu:home" }]
  ]);
}
var TEMPLATE_CAT_REPLIES = {
  savdo: "\u{1F6D2} *Savdo & Do\u2018kon shablonlari*\n\n\u2022 Onlayn Do\u2018kon \u2014 rasm, savatcha, promokod, Click/Payme/Uzum\n\u2022 Kiyim Brendi \u2014 o\u2018lcham tanlash, keshbek, yetkazib berish\n\u2022 Gul Do\u2018koni \u2014 buketlar katalogi va tabrik matni\n\u2022 Mebel Zakaz & Avto Salon \u2014 ariza qabul qilish + admin chatga tugmali xabar\n\n\u{1F4A1} *Maslahat:* `SALOM10` promokodi va 300 000 so\u2018mdan bepul yetkazish o\u2018rtacha chekni 25\u201330% ga oshiradi!",
  kino: "\u{1F3AC} *Kino, Anime & Drama shablonlari*\n\n\u2022 Kino Bot \u2014 kod orqali film qidirish (101, 205...), HD/4K posterlar va VIP kanal\n\u2022 Anime Bot \u2014 epizodlar, janr filtri va sevimlilar ro\u2018yxati\n\u2022 Drama Bot \u2014 seriallar to\u2018plami va avtomatik majburiy obuna\n\n\u{1F4A1} *Maslahat:* Bepul kinolarga majburiy obuna qo\u2018yib kanalni o\u2018stiring, yangi premyeralarni VIP obunaga ulang!",
  oyin: "\u{1F3AE} *O\u2018yin & Donat shablonlari*\n\n\u2022 Donat Shop \u2014 tezkor ID bo\u2018yicha donat buyurtmalari\n\u2022 Free Fire Almaz \u2014 paketlar, narxlar va avtomatik chek\n\u2022 PUBG UC \u2014 tezkor to\u2018ldirish va admin tasdiqlash tugmalari\n\u2022 Mafia Bot \u2014 Klasik, Don & Komissar, Tungi Bo\u2018ri, Tezkor 5-daq raund, turnir va reyting!\n\u2022 Reklamasiz Musiqa Bot \u2014 toza pleylist, top chart va uyqu taymeri",
  konkurs: "\u{1F3C6} *Konkurs, Giveaway & Daromad shablonlari*\n\n\u2022 Star Konkurs & Giveaway \u2014 homiy kanallarga majburiy obuna + g\u2018olib tanlash\n\u2022 Pul Ishla & Konkurs Referal \u2014 do\u2018st taklif qilib bonus to\u2018plash\n\u2022 Open Budget Bot \u2014 ovoz to\u2018plash va top reyting jadvali\n\n\u{1F4A1} *Maslahat:* Har bir referalga kichik bonus berib, 3 kunda kanalingizni minglab obunachi bilan to\u2018ldirasiz!",
  xizmat: "\u{1F695} *Xizmat, Kafe & Navbat shablonlari*\n\n\u2022 Restoran & Kafe Menu \u2014 jonli savatcha va tez buyurtma\n\u2022 Taxi Bot \u2014 marshrut tanlash va haydovchi chatiga buyurtma\n\u2022 Sartarosh Navbat, Go\u2018zallik Saloni & Stomatologiya \u2014 sana/soat bron qilish\n\u2022 Aloqa Boti \u2014 mijoz savollarini bir joyda qabul qilish",
  talim: "\u{1F393} *Ta\u2019lim & Test shablonlari*\n\n\u2022 Onlayn Kurs \u2014 darslar katalogi, to\u2018lov va yopiq guruhga kirish\n\u2022 O\u2018quv Markazi \u2014 kursga yozilish va filial tanlash\n\u2022 Viktorina & Milliy Sertifikat Bot \u2014 jonli test, ball va natija tahlili"
};
var OFFICIAL_IDEAS = [
  "\u{1F680} *G\u2018oya #1: Kino bot + Majburiy obuna + VIP*\nHar bir film kodiga 2 ta homiy kanal obunasi qo\u2018ying. Premyera kinolarni esa oyiga 25 000 so\u2018mlik VIP obunaga ulang.",
  "\u{1F6D2} *G\u2018oya #2: Instagram do\u2018konni botga ko\u2018chirish*\nDirect da qo\u2018lda javob bergandan ko\u2018ra, barcha mahsulotlarni rasm va narxi bilan Mini Ilovaga joylang \u2014 buyurtmalar tugmali chek bo\u2018lib chatga keladi.",
  "\u{1F552} *G\u2018oya #3: Jonli soat + Avto-Javob dueti*\nIsm yoniga soat va Bio ga chegirma matni qo\u2018ying. Siz band bo\u2018lganingizda Avto-Javob mijozni darhol bot katalogiga yo\u2018naltiradi.",
  "\u{1F381} *G\u2018oya #4: Referal konkurs bilan tez o\u2018sish*\n\xAB3 ta do\u2018stingizni taklif qiling \u2014 15 000 so\u2018m bonus yoki promokod oling\xBB tizimi reklamasiz yangi mijoz olib keladi.",
  "\u2702\uFE0F *G\u2018oya #5: Sartarosh / Salon uchun navbat boti*\nMijozlar telefon qilmasdan o\u2018zlari qulay soatni bron qiladi. Kechki band soatlar soni keskin kamayadi.",
  "\u{1F354} *G\u2018oya #6: Bepul yetkazish chegarasi*\nBuyurtmani 300 000 so\u2018mdan bepul yetkazish qilib qo\u2018ying \u2014 mijozlar qo\u2018shimcha mahsulot qo\u2018shib o\u2018rtacha chekni 25\u201330% oshiradi.",
  "\u{1F3AE} *G\u2018oya #7: PUBG UC / Almaz avto-zakaz*\nMijoz o\u2018yin ID sini va paketni Mini Ilovada tanlaydi, sizga Telegram chatga Tayyor/Yakunlash tugmali buyurtma tushadi.",
  "\u{1F4DA} *G\u2018oya #8: Test boti orqali kurs sotish*\nBepul 10 ta sinov testini bering, oxirida esa \xABTo\u2018liq kursga 10% chegirma: SALOM10\xBB deb taklif qiling.",
  "\u{1F514} *G\u2018oya #9: Tashlab ketilgan savatcha*\nBot foydalanuvchilariga haftada 1 marta foydali aksiya yoki yangi kelgan mahsulot haqida qisqa xabar yuboring.",
  "\u{1F4E2} *G\u2018oya #10: Bitta akkaunt \u2014 3 ta bot tarmog\u2018i*\nAsosiy do\u2018kon boti + yordamchi aloqa boti + konkurs botini ochib, hammasiga bitta kanalingizni majburiy obuna qiling!"
];
function pickIdeaByIndex(idx) {
  const safe = (Math.floor(Number(idx) || 0) % OFFICIAL_IDEAS.length + OFFICIAL_IDEAS.length) % OFFICIAL_IDEAS.length;
  return { index: safe, text: OFFICIAL_IDEAS[safe] };
}
var SECTION_REPLIES = {
  create: "\u{1F916} *@BotFather ga kirmasdan bot yaratish (YANGI)*\n\nEndi `@BotFather` ga kirib buyruq yozib yurish shart emas!\n1. Mini Ilovada *+ Yangi bot* yoki shablon ustida *Yaratish* ni bosing.\n2. **@BotFather siz** bo\u2018limini tanlang.\n3. Telegram akkauntingizni 1 marta ulagan bo\u2018lsangiz \u2014 *Avtomatik yaratish* tugmasini bosing.\n4. 3\u20136 soniyada yangi bot, tavsif, bio va token avtomatik yaratilib, darhol ishga tushadi!\n\n\u{1F4A1} Agar tokeningiz tayyor bo\u2018lsa, *Token bilan* bo\u2018limiga joylab ham ulashingiz mumkin.",
  soat: "\u{1F552} *Shaxsiy profilga Jonli Soat (1 qadam)*\n\nMini Ilovada *Xizmat \u2192 Jonli soat & Profil* bo\u2018limiga kiring:\n1. 18+ tayyor soat shablonlaridan birini tanlang.\n2. Telefon raqamingiz va kelgan SMS/Telegram kodni kiriting.\n3. Soat va Avto-Bio har daqiqa avtomatik yangilanadi!\n\n\u26A1\uFE0F Shriftlar: Qalin, Mono, Future, Keng, Doira, Yuqori va boshqalar.",
  avto: "\u{1F4AC} *Shaxsiy profilga Avto-Javob*\n\nSiz band, safarda yoki uxlayotganingizda DM ga yozganlarga avtomatik chiroyli javob beradi:\n\u2022 Kalit so\u2018zli aqlli javoblar (*narx, manzil, dostavka, kurs*).\n\u2022 Ish vaqtidan tashqari rejim (masalan: 19:00\u201309:00).\n\u2022 Spamdan himoya (har bir mijozga 15 daq \u2013 24 soat oraliq).\n\u2022 12+ tayyor professional avto-javob shablonlari va g\u2018oyalar!",
  shablon: "\u{1F4E6} *42+ Tayyor Professional Bot Shablonlari*\n\nHar bir shablon o\u2018zining jonli **Mini Ilovasi**, tayyor katalogi, buyurtma tizimi va **Majburiy obuna** sozlamasi bilan keladi!\n\nYangi: **Reklamasiz Musiqa Bot** va yangilangan **Mafia O\u2018yinlar Boti**!\n\nQuyidagi bo\u2018limlardan birini tanlang:",
  obuna: "\u{1F4E2} *Majburiy obuna (Force-Subscribe)*\n\nShablondan bot yaratish paytidayoq yoki bot ichida *Obuna / Marketing* bo\u2018limidan yoqing:\n1. Botingizni kanalingizga *Admin* qilib qo\u2018shing.\n2. `@kanal_username` yoki yopiq kanal `-100...` ID sini kiriting.\n3. Bot har bir foydalanuvchini *real vaqtda* tekshiradi va faqat obuna bo\u2018lmagan kanallarni tugma qilib ko\u2018rsatadi!",
  checklist: "\u2705 *Botni 5 daqiqada ishga tushirish cheklisti*\n\n1\uFE0F\u20E3 Mos shablonni tanlang va Mini Ilovasini ko\u2018rib chiqing.\n2\uFE0F\u20E3 Bot nomi, `@username` va **Majburiy obuna** kanalini kiriting.\n3\uFE0F\u20E3 **@BotFather siz** 1 bosishda bot yaratib ulang.\n4\uFE0F\u20E3 Katalogga 3\u20135 ta rasm, narx va `SALOM10` promokod qo\u2018shing.\n5\uFE0F\u20E3 Telegram kanalingizda havolani e\u2019lon qiling \u2014 buyurtmalar shu chatda keladi!",
  help: "\u2139\uFE0F *BotUsta Yordam & Buyruqlar*\n\n/start \u2014 Asosiy menyu va Mini Ilova\n/yaratish \u2014 @BotFather siz bot yaratish\n/shablonlar \u2014 41+ tayyor bot shablonlari\n/soat \u2014 Jonli soat va Avto-Bio\n/avtojavob \u2014 Shaxsiy profilga Avto-Javob\n/majburiy \u2014 Majburiy obuna sozlash\n/goyalar \u2014 G\u2018oyalar generatori\n/checklist \u2014 Ishga tushirish rejasi\n/buyurtmalar \u2014 Oxirgi buyurtmalar (admin)\n/admin \u2014 BotUsta egasi paneli (ADMIN_CHAT_ID)\n/help \u2014 Ushbu qo\u2018llanma"
};
function getSmartOfficialReply(rawText) {
  const low = rawText.toLowerCase();
  if (/bot\s*yarat|yaratish|botfather|newbot|token/.test(low)) {
    return { text: SECTION_REPLIES.create, markupKey: "main" };
  }
  if (/salom|assalom|privet|hello|hi\b/.test(low)) {
    return {
      text: "Va alaykum assalom! \u{1F44B} *BotUsta* rasmiy botiga xush kelibsiz.\n\n\u2022 **@BotFather siz** 1 bosishda bot yaratish\n\u2022 **41+ shablon** (har biri o\u2018z Mini Ilovasi bilan)\n\u2022 **Majburiy obuna**, **Jonli soat** va **Avto-javob**\n\nPastdagi menyudan kerakli bo\u2018limni tanlang!",
      markupKey: "main"
    };
  }
  if (/cheklist|checklist|reja|qadam|boshlash/.test(low)) {
    return { text: SECTION_REPLIES.checklist, markupKey: "main" };
  }
  if (/soat|vaqt|bio|online|onlayn/.test(low)) {
    return { text: SECTION_REPLIES.soat, markupKey: "main" };
  }
  if (/avto|javob|band|offline/.test(low)) {
    return { text: SECTION_REPLIES.avto, markupKey: "main" };
  }
  if (/kino|anime|drama|serial/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.kino, markupKey: "categories" };
  }
  if (/almaz|pubg|uc|donat|mafia|o['‘`]?yin/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.oyin, markupKey: "categories" };
  }
  if (/konkurs|giveaway|stars|open\s*budget|pul\s*ishla/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.konkurs, markupKey: "categories" };
  }
  if (/do['‘`]?kon|savdo|kiyim|gul|mebel|market/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.savdo, markupKey: "categories" };
  }
  if (/taxi|kafe|restoran|menu|sartarosh|salon|stomatolog/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.xizmat, markupKey: "categories" };
  }
  if (/kurs|o['‘`]?quv|test|sertifikat|viktorina/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.talim, markupKey: "categories" };
  }
  if (/shablon|bot|mini\s*app|mini\s*ilova/.test(low)) {
    return { text: SECTION_REPLIES.shablon, markupKey: "categories" };
  }
  if (/obuna|kanal|majburiy|force/.test(low)) {
    return { text: SECTION_REPLIES.obuna, markupKey: "main" };
  }
  if (/g['‘`]?oya|idea|maslahat|daromad|sotuv/.test(low)) {
    const idea = pickIdeaByIndex(Math.floor(Math.random() * OFFICIAL_IDEAS.length));
    return { text: idea.text, markupKey: "idea" };
  }
  if (/buyurtma|zakaz|order|narx|to['‘`]?lov/.test(low)) {
    return {
      text: "\u{1F6CD} *Buyurtmalar va Narxlar*\n\nBotUsta da shablonlardan bot yaratib, *katalog, rasm, narx, promokod va buyurtmalarni* bepul boshqarasiz. Mijozlar bergan buyurtmalar shu yerning o\u2018zida \u2014 Telegram chatingizga *Tasdiqlash / Yetkazishda / Yakunlash* tugmalari bilan keladi!\n\nAdmin bo\u2018lsangiz `/buyurtmalar` buyrug\u2018ini yuboring.",
      markupKey: "main"
    };
  }
  if (/yordam|help|qanday|ulash|render|xato|muammo/.test(low)) {
    return { text: SECTION_REPLIES.help, markupKey: "main" };
  }
  return null;
}
async function sendOrEditMenu(token, chatId, messageId, text, reply_markup) {
  if (messageId) {
    const edited = await officialTgCall(token, "editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "Markdown",
      reply_markup
    });
    if (edited.ok) return;
  }
  await officialTgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "Markdown",
    reply_markup
  });
}
async function sendOrdersList(token, chatId, fromUserId) {
  const admins = getAdminChatIds();
  if (admins.length > 0 && !admins.includes(fromUserId)) {
    await officialTgCall(token, "sendMessage", {
      chat_id: chatId,
      text: "\u{1F512} Oxirgi buyurtmalarni faqat admin (`ADMIN_CHAT_ID`) ko\u2018ra oladi.",
      parse_mode: "Markdown"
    });
    return;
  }
  const [orders, dbHealth] = await Promise.all([
    listStoredOrders({ limit: 8 }),
    getDbHealth()
  ]);
  if (orders.length === 0) {
    await officialTgCall(token, "sendMessage", {
      chat_id: chatId,
      text: `\u{1F4ED} *Hozircha buyurtmalar yo\u2018q.*

Baza holati: *${dbHealth.mode === "postgres" ? "Render PostgreSQL \u2705" : "Vaqtinchalik xotira"}*
Shablondan yaratilgan botlardan buyurtma kelishi bilan bu yerda tugmali xabar bo\u2018lib tushadi!`,
      parse_mode: "Markdown",
      reply_markup: buildMainMenuMarkup()
    });
    return;
  }
  const summary = orders.map((o) => {
    const em = getOrderStatusEmoji(o.status);
    const st = getOrderStatusLabel(o.status);
    return `${em} *${o.orderNumber}* \xB7 ${o.botName || o.botId}
   ${o.customerName} \u2014 *${formatMoney(o.total, o.currency)}* (${st})`;
  }).join("\n\n");
  await officialTgCall(token, "sendMessage", {
    chat_id: chatId,
    text: `\u{1F6CD} *Oxirgi ${orders.length} ta buyurtma:*

${summary}`,
    parse_mode: "Markdown",
    reply_markup: buildMiniAppMarkup([[{ text: "\u{1F3E0} Asosiy menyu", callback_data: "bu:home" }]])
  });
}
var officialRunning = false;
var officialAbort = null;
var officialUsername = "";
var officialMode = "off";
var officialWebhookSecret = "";
var officialOffset = 0;
var officialStarting = false;
var officialRetryTimer = null;
function getOfficialBotUsername() {
  return officialUsername;
}
function getOfficialBotStatus() {
  return {
    configured: Boolean(getOfficialToken()),
    running: officialRunning,
    mode: officialMode,
    username: officialUsername
  };
}
async function processOfficialUpdate(token, update) {
  try {
    const cb = update.callback_query;
    if (cb && cb.message) {
      const data = cb.data || "";
      const chatId2 = cb.message.chat.id;
      const msgId = cb.message.message_id;
      if (data.startsWith("ord:")) {
        await handleOrderStatusCallback({
          token,
          callbackId: cb.id,
          chatId: chatId2,
          messageId: msgId,
          fromUserId: cb.from.id,
          data,
          allowedAdminIds: getAdminChatIds()
        });
        return;
      }
      if (data === "bu:check_sub") {
        const missing = await getMissingOfficialSubChannels(token, cb.from.id);
        if (missing.length > 0) {
          await officialTgCall(token, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `Hali obuna bo\u2018lmadingiz: ${missing.slice(0, 2).join(", ")}`,
            show_alert: true
          });
          await officialTgCall(token, "editMessageReplyMarkup", {
            chat_id: chatId2,
            message_id: msgId,
            reply_markup: buildOfficialForceSubMarkup(missing)
          }).catch(() => {
          });
          return;
        }
        await officialTgCall(token, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: "Obuna tasdiqlandi! Xush kelibsiz \u2705"
        });
        await sendOrEditMenu(
          token,
          chatId2,
          msgId,
          `\u2705 *Obuna tasdiqlandi!*

Endi BotUsta ning barcha imkoniyatlaridan foydalanishingiz mumkin:`,
          buildMainMenuMarkup(cb.from.id)
        );
        return;
      }
      if (data.startsWith("adm:")) {
        if (!isAdminTelegramId(cb.from.id)) {
          await officialTgCall(token, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: "Bu panel faqat BotUsta egasiga ochiq.",
            show_alert: true
          });
          return;
        }
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        if (data === "adm:orders") {
          await sendOrdersList(token, chatId2, cb.from.id);
          return;
        }
        if (data === "adm:fsub_toggle") {
          const curr = await getOfficialForceSubConfig();
          if (!curr.enabled && curr.channels.length === 0) {
            await sendOrEditMenu(
              token,
              chatId2,
              msgId,
              "\u26A0\uFE0F Avval kanal qo\u2018shing: `/addch @kanal_username`\nKeyin majburiy obunani yoqishingiz mumkin.",
              buildAdminMenuMarkup(false)
            );
            return;
          }
          await setOfficialForceSubConfig({ enabled: !curr.enabled });
          const panel2 = await buildAdminPanelSummary();
          await sendOrEditMenu(token, chatId2, msgId, panel2.text, buildAdminMenuMarkup(panel2.enabled));
          return;
        }
        if (data === "adm:fsub") {
          const fsub = await getOfficialForceSubConfig();
          const list = fsub.channels.length > 0 ? fsub.channels.map((c, i) => `${i + 1}. \`${c}\``).join("\n") : "Hozircha kanal qo\u2018shilmagan.";
          await sendOrEditMenu(
            token,
            chatId2,
            msgId,
            `\u{1F4E2} *Rasmiy bot majburiy obunasi*

Holati: *${fsub.enabled ? "YOQIQ \u2705" : "O\u2018CHIQ"}*

${list}

\u2795 Qo\u2018shish: \`/addch @kanal\`
\u2796 O\u2018chirish: \`/delch @kanal\``,
            buildAdminMenuMarkup(fsub.enabled)
          );
          return;
        }
        if (data === "adm:ideas") {
          const ideasText = OWNER_GROWTH_IDEAS.map((i, idx) => `${idx + 1}. *${i.title}*
   ${i.body}`).join("\n\n");
          await sendOrEditMenu(
            token,
            chatId2,
            msgId,
            `\u{1F4A1} *BotUsta Egasi uchun g\u2018oyalar:*

${ideasText}`,
            buildAdminMenuMarkup((await getOfficialForceSubConfig()).enabled)
          );
          return;
        }
        const panel = await buildAdminPanelSummary();
        await sendOrEditMenu(token, chatId2, msgId, panel.text, buildAdminMenuMarkup(panel.enabled));
        return;
      }
      if (data === "bu:orders") {
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        await sendOrdersList(token, chatId2, cb.from.id);
        return;
      }
      if (data === "bu:home") {
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        await sendOrEditMenu(
          token,
          chatId2,
          msgId,
          `\u{1F916} *BotUsta \u2014 Telegram Bot & Mini App Konstruktor*

\u2022 *42+* tayyor shablon (har biri o\u2018z Mini Ilovasi bilan)
\u2022 *@BotFather siz* 1 bosishda bot yaratish
\u2022 Jonli soat, avto-javob, majburiy obuna va chatda buyurtmalar!`,
          buildMainMenuMarkup(cb.from.id)
        );
        return;
      }
      if (data === "bu:shablon") {
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        await sendOrEditMenu(token, chatId2, msgId, SECTION_REPLIES.shablon, buildTemplateCategoriesMarkup());
        return;
      }
      if (data.startsWith("cat:")) {
        const catKey = data.slice(4);
        const catReply = TEMPLATE_CAT_REPLIES[catKey];
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        if (catReply) {
          await sendOrEditMenu(token, chatId2, msgId, catReply, buildTemplateCategoriesMarkup());
        }
        return;
      }
      if (data.startsWith("bu:goya_next:")) {
        const nextIdx = Number(data.slice("bu:goya_next:".length)) || 0;
        const idea = pickIdeaByIndex(nextIdx);
        await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
        await sendOrEditMenu(
          token,
          chatId2,
          msgId,
          idea.text,
          buildMiniAppMarkup([
            [
              { text: `\u{1F4A1} Yana g\u2018oya (${idea.index + 1}/${OFFICIAL_IDEAS.length})`, callback_data: `bu:goya_next:${idea.index + 1}` }
            ],
            [
              { text: "\u{1F916} Bot yaratish", callback_data: "bu:create" },
              { text: "\u{1F3E0} Menyu", callback_data: "bu:home" }
            ]
          ])
        );
        return;
      }
      const sectionKey = data.startsWith("bu:") ? data.slice(3) : "";
      const reply = SECTION_REPLIES[sectionKey];
      await officialTgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
      if (reply) {
        await sendOrEditMenu(
          token,
          chatId2,
          msgId,
          reply,
          buildMiniAppMarkup([
            [
              { text: "\u{1F4E6} Shablonlar", callback_data: "bu:shablon" },
              { text: "\u{1F3E0} Menyu", callback_data: "bu:home" }
            ]
          ])
        );
      }
      return;
    }
    const msg = update.message;
    if (!msg || !msg.from || !msg.text) return;
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const safeFirst = escapeMd(msg.from.first_name || "Do\u2018st");
    const raw = msg.text.trim();
    const cmdParts = raw.split(/\s+/);
    const cmd = raw.startsWith("/") ? cmdParts[0].slice(1).split("@")[0].toLowerCase() : "";
    const startArg = cmd === "start" && cmdParts[1] ? cmdParts[1].trim() : "";
    void upsertSubscriber({
      botId: "official",
      telegramUserId: userId,
      firstName: msg.from.first_name || "Do\u2018st",
      username: msg.from.username ? `@${msg.from.username}` : "",
      lastSeenAtMs: Date.now(),
      messageCount: 1
    }).catch(() => {
    });
    if (cmd === "start" && startArg.startsWith("login_")) {
      const loginToken = startArg.slice("login_".length).trim();
      const confirmed = confirmBotLoginToken(loginToken, {
        id: userId,
        firstName: msg.from.first_name,
        lastName: msg.from.last_name,
        username: msg.from.username
      });
      if (confirmed.ok) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: `\u2705 *Kirish tasdiqlandi!*

Salom, *${escapeMd(confirmed.user.firstName)}*! BotUsta ilovasiga qaytishingiz mumkin \u2014 Telegram akkauntingiz xavfsiz ulandi.
Tasdiqlash kodi: \`${confirmed.code}\``,
          parse_mode: "Markdown",
          reply_markup: buildReplyKeyboard(userId)
        });
      } else {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: `\u26A0\uFE0F *Kirish tasdiqlanmadi:* ${escapeMd("error" in confirmed ? confirmed.error : "Noma\u2019lum xatolik")}

BotUsta ilovasida qaytadan \xABTelegram orqali kirish\xBB tugmasini bosing.`,
          parse_mode: "Markdown"
        });
      }
      return;
    }
    if (cmd === "admin" || raw === "\u{1F451} Admin Panel") {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "\u{1F512} Admin panel faqat BotUsta egasiga (`ADMIN_CHAT_ID`) ochiq.",
          parse_mode: "Markdown"
        });
        return;
      }
      const panel = await buildAdminPanelSummary();
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: panel.text,
        parse_mode: "Markdown",
        reply_markup: buildAdminMenuMarkup(panel.enabled)
      });
      return;
    }
    if (cmd === "addch") {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "\u{1F512} Faqat BotUsta egasi majburiy kanal qo\u2018sha oladi."
        });
        return;
      }
      const ch = normalizeChannelEntry(cmdParts[1] || "");
      if (!ch) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "Foydalanish: `/addch @kanal_username` yoki `/addch -1001234567890`",
          parse_mode: "Markdown"
        });
        return;
      }
      const curr = await getOfficialForceSubConfig();
      const updated = await setOfficialForceSubConfig({
        enabled: true,
        channels: [...curr.channels, ch]
      });
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: `\u2705 Kanal qo\u2018shildi: \`${ch}\`
Jami kanallar: ${updated.channels.map((c) => `\`${c}\``).join(", ")}

Eslatma: botni shu kanalga *Admin* qilib qo\u2018shing!`,
        parse_mode: "Markdown",
        reply_markup: buildAdminMenuMarkup(updated.enabled)
      });
      return;
    }
    if (cmd === "delch") {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "\u{1F512} Faqat BotUsta egasi majburiy kanalni o\u2018chira oladi."
        });
        return;
      }
      const target = normalizeChannelEntry(cmdParts[1] || "").toLowerCase();
      if (!target) {
        await officialTgCall(token, "sendMessage", {
          chat_id: chatId,
          text: "Foydalanish: `/delch @kanal_username`",
          parse_mode: "Markdown"
        });
        return;
      }
      const curr = await getOfficialForceSubConfig();
      const remaining = curr.channels.filter((c) => c.toLowerCase() !== target);
      const updated = await setOfficialForceSubConfig({
        enabled: remaining.length > 0 ? curr.enabled : false,
        channels: remaining
      });
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: remaining.length > 0 ? `\u{1F5D1} Kanal o\u2018chirildi. Qolganlari: ${updated.channels.map((c) => `\`${c}\``).join(", ")}` : "\u{1F5D1} Kanal o\u2018chirildi. Ro\u2018yxat bo\u2018sh \u2014 majburiy obuna o\u2018chirildi.",
        parse_mode: "Markdown",
        reply_markup: buildAdminMenuMarkup(updated.enabled)
      });
      return;
    }
    const missingSub = await getMissingOfficialSubChannels(token, userId);
    if (missingSub.length > 0) {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: `Assalomu alaykum, *${safeFirst}*! \u{1F44B}

BotUsta dan foydalanish uchun quyidagi ${missingSub.length === 1 ? "kanalga" : "kanallarga"} obuna bo\u2018ling va \xAB\u2705 Obunani tekshirish\xBB tugmasini bosing:`,
        parse_mode: "Markdown",
        reply_markup: buildOfficialForceSubMarkup(missingSub)
      });
      return;
    }
    if (cmd === "start") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: `Assalomu alaykum, *${safeFirst}*! \u{1F44B}

\u{1F916} *BotUsta* rasmiy botiga xush kelibsiz!

\u2022 \u{1F680} *@BotFather ga kirmasdan* 1 bosishda bot yaratish
\u2022 \u{1F4E6} *42+* tayyor bot shablonlari (Reklamasiz Musiqa & Mafia o\u2018yinlari bilan!)
\u2022 \u{1F552} Shaxsiy profilga *Jonli Soat + Avto-Bio*
\u2022 \u{1F4AC} *Avto-Javob* va kalit so\u2018zli aqlli qoidalar
\u2022 \u{1F4E2} Real *Majburiy obuna* (kanal tekshiruvi)
\u2022 \u{1F6CD} Barcha buyurtmalar *shu chatda* tugmalar bilan!`,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup(userId)
      });
      const clearKeyboard = await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: "\u200E",
        reply_markup: { remove_keyboard: true }
      });
      const clearMessageId = clearKeyboard.result && typeof clearKeyboard.result === "object" ? clearKeyboard.result.message_id : void 0;
      if (clearKeyboard.ok && clearMessageId) {
        await officialTgCall(token, "deleteMessage", {
          chat_id: chatId,
          message_id: clearMessageId
        });
      }
      return;
    }
    if (cmd === "yaratish") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.create,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    if (cmd === "checklist") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.checklist,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    if (cmd === "soat") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.soat,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    if (cmd === "avtojavob") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.avto,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    if (cmd === "shablonlar") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.shablon,
        parse_mode: "Markdown",
        reply_markup: buildTemplateCategoriesMarkup()
      });
      return;
    }
    if (cmd === "goyalar") {
      const idea = pickIdeaByIndex(0);
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: idea.text,
        parse_mode: "Markdown",
        reply_markup: buildMiniAppMarkup([
          [
            { text: `\u{1F4A1} Yana g\u2018oya (1/${OFFICIAL_IDEAS.length})`, callback_data: "bu:goya_next:1" }
          ],
          [
            { text: "\u{1F916} Bot yaratish", callback_data: "bu:create" },
            { text: "\u{1F3E0} Menyu", callback_data: "bu:home" }
          ]
        ])
      });
      return;
    }
    if (cmd === "majburiy") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.obuna,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    if (cmd === "buyurtmalar") {
      await sendOrdersList(token, chatId, userId);
      return;
    }
    if (cmd === "help") {
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: SECTION_REPLIES.help,
        parse_mode: "Markdown",
        reply_markup: buildMainMenuMarkup()
      });
      return;
    }
    const smart = getSmartOfficialReply(raw);
    if (smart) {
      const markup = smart.markupKey === "categories" ? buildTemplateCategoriesMarkup() : smart.markupKey === "idea" ? buildMiniAppMarkup([
        [
          { text: "\u{1F4A1} Yana g\u2018oya", callback_data: `bu:goya_next:${Math.floor(Math.random() * OFFICIAL_IDEAS.length)}` }
        ],
        [
          { text: "\u{1F916} Bot yaratish", callback_data: "bu:create" },
          { text: "\u{1F3E0} Menyu", callback_data: "bu:home" }
        ]
      ]) : buildMainMenuMarkup();
      await officialTgCall(token, "sendMessage", {
        chat_id: chatId,
        text: smart.text,
        parse_mode: "Markdown",
        reply_markup: markup
      });
      return;
    }
    await officialTgCall(token, "sendMessage", {
      chat_id: chatId,
      text: `Xabaringiz qabul qilindi, *${safeFirst}*! \u{1F60A}

Kerakli bo\u2018limni tanlang yoki \`bot yaratish\`, \`shablon\`, \`kino\`, \`donat\`, \`soat\`, \`avtojavob\`, \`majburiy obuna\`, \`g\u2018oya\`, \`cheklist\` deb yozing:`,
      parse_mode: "Markdown",
      reply_markup: buildMainMenuMarkup()
    });
  } catch (err) {
    console.error("BotUsta official bot update error:", scrub(err instanceof Error ? err.message : "err"));
  }
}
function registerOfficialBotWebhook(app) {
  app.post("/api/official/webhook", async (req, res) => {
    const token = getOfficialToken();
    if (!token || officialMode !== "webhook") {
      res.status(404).json({ ok: false });
      return;
    }
    const header = String(req.headers["x-telegram-bot-api-secret-token"] || "");
    if (!header || !officialWebhookSecret || !safeEqual(header, officialWebhookSecret)) {
      res.status(403).json({ ok: false });
      return;
    }
    res.json({ ok: true });
    if (req.body && typeof req.body === "object") {
      void processOfficialUpdate(token, req.body);
    }
  });
  app.get("/api/official/status", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(getOfficialToken()),
      running: officialRunning,
      mode: officialMode,
      username: officialUsername,
      adminChatConfigured: getAdminChatIds().length > 0
    });
  });
}
async function startOfficialBot() {
  if (officialStarting || officialRunning) return;
  const token = getOfficialToken();
  if (!token) {
    officialRunning = false;
    officialMode = "off";
    return;
  }
  officialStarting = true;
  let initStage = "getMe";
  try {
    const me = await officialTgCallWithRetry(token, "getMe");
    if (!me.ok || !me.result || typeof me.result !== "object") {
      console.warn("BotUsta official bot: token rejected by Telegram.");
      return;
    }
    officialUsername = String(me.result.username || "");
    initStage = "setMyCommands";
    await officialTgCallWithRetry(token, "setMyCommands", {
      commands: [
        { command: "start", description: "Asosiy menyu va Mini Ilova" },
        { command: "yaratish", description: "@BotFather siz bot yaratish" },
        { command: "shablonlar", description: "42+ tayyor bot shablonlari" },
        { command: "soat", description: "Jonli soat va Avto-Bio" },
        { command: "avtojavob", description: "Shaxsiy profilga Avto-Javob" },
        { command: "majburiy", description: "Majburiy obuna sozlash" },
        { command: "goyalar", description: "G\u2018oyalar generatori" },
        { command: "checklist", description: "Ishga tushirish rejasi" },
        { command: "buyurtmalar", description: "Oxirgi buyurtmalar (admin)" },
        { command: "admin", description: "Egasi paneli (ADMIN_CHAT_ID)" },
        { command: "help", description: "Yordam va qo\u2018llanma" }
      ]
    });
    const appUrl = getAppUrl();
    if (isSafeHttpsUrl(appUrl)) {
      initStage = "setChatMenuButton";
      await officialTgCallWithRetry(token, "setChatMenuButton", {
        menu_button: {
          type: "web_app",
          text: "BotUsta",
          web_app: { url: appUrl }
        }
      }).catch((err) => {
        console.warn("BotUsta official bot menu button warning:", scrub(err instanceof Error ? err.message : "Telegram API error"));
      });
      officialWebhookSecret = crypto6.randomBytes(24).toString("hex");
      initStage = "setWebhook";
      const whRes = await officialTgCallWithRetry(token, "setWebhook", {
        url: `${appUrl}/api/official/webhook`,
        secret_token: officialWebhookSecret,
        allowed_updates: ["message", "callback_query"]
      });
      if (whRes.ok) {
        officialMode = "webhook";
        officialRunning = true;
        console.log(`BotUsta official bot (@${officialUsername}) started via webhook.`);
        return;
      }
    }
    initStage = "deleteWebhook";
    await officialTgCallWithRetry(token, "deleteWebhook", { drop_pending_updates: false });
    officialMode = "polling";
    officialRunning = true;
    officialAbort = new AbortController();
    console.log(`BotUsta official bot (@${officialUsername}) started via polling.`);
    const loop = async () => {
      while (officialRunning && officialAbort && !officialAbort.signal.aborted) {
        try {
          const res = await officialTgCall(
            token,
            "getUpdates",
            {
              offset: officialOffset,
              timeout: 25,
              allowed_updates: ["message", "callback_query"]
            },
            officialAbort.signal
          );
          if (!res.ok) {
            if (res.error_code === 401 || res.error_code === 409) {
              console.warn("BotUsta official bot polling stopped:", scrub(res.description || "error"));
              officialRunning = false;
              break;
            }
            await new Promise((r) => setTimeout(r, 3e3));
            continue;
          }
          const updates = Array.isArray(res.result) ? res.result : [];
          for (const u of updates) {
            const obj = u;
            const uid = Number(obj.update_id);
            if (Number.isFinite(uid)) officialOffset = Math.max(officialOffset, uid + 1);
            await processOfficialUpdate(token, obj);
          }
        } catch (err) {
          if (officialAbort?.signal.aborted) break;
          await new Promise((r) => setTimeout(r, 3e3));
        }
      }
    };
    void loop();
  } catch (err) {
    officialRunning = false;
    officialMode = "off";
    console.warn(`BotUsta official bot init error at ${initStage}:`, scrub(err instanceof Error ? err.message : "err"));
    if (!officialRetryTimer) {
      officialRetryTimer = setTimeout(() => {
        officialRetryTimer = null;
        void startOfficialBot();
      }, 3e4);
      console.warn("BotUsta official bot will retry initialization in 30 seconds.");
    }
  } finally {
    officialStarting = false;
  }
}

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var SESSION_COOKIE = "botusta_sid";
var TOKEN_REGEX3 = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
var BOT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
var MAX_ACTIVE_BOTS = 20;
var MAX_CALLBACK_ITEMS = 500;
var activeBots = /* @__PURE__ */ new Map();
var validSessions = /* @__PURE__ */ new Set();
function scrubSecrets(raw) {
  return raw.replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, "[REDACTED]");
}
function safeEqual2(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto7.timingSafeEqual(bufA, bufB);
}
function getPublicAppUrl() {
  return String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
}
function isSafeHttpUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function sanitizeCoverImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (/^\/api\/uploads\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/.test(trimmed)) return trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) return trimmed;
  if (/^\/assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return parsed.toString().slice(0, 500);
  } catch {
    return "";
  }
  return "";
}
function sanitizeVideoUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (/^\/api\/uploads\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(mp4|webm)$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return parsed.toString().slice(0, 500);
  } catch {
    return "";
  }
  return "";
}
function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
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
function buildCookieHeader(value, maxAgeSec, req) {
  const isHttps = !req || req.secure || String(req.headers["x-forwarded-proto"] || "").includes("https") || process.env.NODE_ENV === "production";
  const attrs = [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    isHttps ? "Secure" : "",
    isHttps ? "SameSite=None" : "SameSite=Lax",
    isHttps ? "Partitioned" : "",
    `Max-Age=${maxAgeSec}`
  ].filter(Boolean);
  return attrs.join("; ");
}
function setSessionCookie(res, sid, req) {
  res.append("Set-Cookie", buildCookieHeader(sid, 31536e3, req));
}
function clearSessionCookie(res, req) {
  res.append("Set-Cookie", buildCookieHeader("", 0, req));
}
function rotateSession(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const oldSid = cookies[SESSION_COOKIE];
  if (oldSid && /^[a-f0-9]{64}$/.test(oldSid)) {
    validSessions.delete(oldSid);
  }
  const newSid = crypto7.randomBytes(32).toString("hex");
  validSessions.add(newSid);
  setSessionCookie(res, newSid, req);
  return newSid;
}
function getOrCreateSession(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[SESSION_COOKIE];
  if (existing && /^[a-f0-9]{64}$/.test(existing)) {
    validSessions.add(existing);
    return existing;
  }
  const sid = crypto7.randomBytes(32).toString("hex");
  validSessions.add(sid);
  setSessionCookie(res, sid, req);
  return sid;
}
function getSessionFromReq(req) {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[SESSION_COOKIE];
  if (existing && /^[a-f0-9]{64}$/.test(existing)) {
    validSessions.add(existing);
    return existing;
  }
  return null;
}
function verifySameOrigin(req) {
  if (req.headers["x-requested-with"] === "BotUsta") return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = req.headers["x-forwarded-host"]?.split(",")[0]?.trim() || req.headers.host || "";
    return parsed.host === host;
  } catch {
    return false;
  }
}
function fmtMoney(amount, currency) {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === "USD") {
    return `$${safe.toLocaleString("en-US")}`;
  }
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so\u2018m`;
}
function interpolateText(text, config, firstName) {
  const safeName = (firstName || "Do\u2018st").slice(0, 64);
  return text.replace(/\{ism\}/gi, safeName).replace(/\{balans\}/gi, fmtMoney(0, config.currency)).replace(/\{sana\}/gi, (/* @__PURE__ */ new Date()).toLocaleDateString("uz-UZ")).replace(/\{username\}/gi, `@${config.username}`);
}
function sanitizeConfig(raw) {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  const nodesRaw = Array.isArray(obj.nodes) ? obj.nodes.slice(0, 25) : [];
  const nodes = nodesRaw.filter((n) => Boolean(n && typeof n === "object")).map((n) => ({
    id: String(n.id || "start").slice(0, 64),
    title: String(n.title || "Ekran").slice(0, 100),
    text: String(n.text || "Assalomu alaykum!").slice(0, 3500),
    keyboardType: n.keyboardType === "reply" ? "reply" : "inline",
    rows: Array.isArray(n.rows) ? n.rows.slice(0, 12).map((r) => {
      const ro = r;
      return {
        id: String(ro?.id || "r").slice(0, 64),
        buttons: Array.isArray(ro?.buttons) ? ro.buttons.slice(0, 4).map((b) => {
          const bo = b;
          const actionRaw = String(bo?.action || "node");
          const allowedActions = [
            "node",
            "catalog",
            "cart",
            "checkout",
            "url",
            "phone",
            "location",
            "message"
          ];
          return {
            id: String(bo?.id || "b").slice(0, 64),
            emoji: String(bo?.emoji || "").slice(0, 12),
            label: String(bo?.label || "Tugma").slice(0, 64),
            action: allowedActions.includes(actionRaw) ? actionRaw : "node",
            target: String(bo?.target || "").slice(0, 500)
          };
        }) : []
      };
    }) : []
  }));
  if (nodes.length === 0) return null;
  const commands = Array.isArray(obj.commands) ? obj.commands.slice(0, 15).map((c) => {
    const co = c;
    return {
      command: String(co?.command || "").replace(/^\/+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 32),
      description: String(co?.description || "Buyruq").slice(0, 200),
      targetNodeId: String(co?.targetNodeId || nodes[0].id).slice(0, 64)
    };
  }).filter((c) => c.command.length > 0) : [];
  const triggers = Array.isArray(obj.triggers) ? obj.triggers.slice(0, 25).map((t) => {
    const to = t;
    return {
      id: String(to?.id || "t").slice(0, 64),
      keywords: String(to?.keywords || "").slice(0, 200),
      response: String(to?.response || "").slice(0, 2e3),
      targetNodeId: String(to?.targetNodeId || "").slice(0, 64),
      enabled: Boolean(to?.enabled)
    };
  }) : [];
  const items = Array.isArray(obj.items) ? obj.items.slice(0, 50).filter((i) => Boolean(i && typeof i === "object")).map((i) => ({
    id: String(i.id || "item").slice(0, 64),
    name: String(i.name || "Mahsulot").slice(0, 120),
    description: String(i.description || "").slice(0, 400),
    category: String(i.category || "Umumiy").slice(0, 60),
    emoji: String(i.emoji || "\u{1F4E6}").slice(0, 12),
    imageUrl: sanitizeCoverImageUrl(typeof i.imageUrl === "string" ? i.imageUrl : ""),
    price: Math.max(0, Math.round(Number(i.price) || 0)),
    oldPrice: Math.max(0, Math.round(Number(i.oldPrice) || 0)),
    inStock: i.inStock !== false,
    mediaType: i.mediaType === "movie" ? "movie" : "product",
    movieCode: typeof i.movieCode === "string" ? i.movieCode.trim().slice(0, 16) : "",
    videoUrl: sanitizeVideoUrl(typeof i.videoUrl === "string" ? i.videoUrl : ""),
    year: Number.isFinite(Number(i.year)) && Number(i.year) >= 1900 && Number(i.year) <= 2100 ? Math.round(Number(i.year)) : void 0,
    duration: typeof i.duration === "string" ? i.duration.trim().slice(0, 24) : "",
    quality: typeof i.quality === "string" ? i.quality.trim().slice(0, 16) : "",
    rating: Number.isFinite(Number(i.rating)) && Number(i.rating) >= 0 && Number(i.rating) <= 10 ? Number(Number(i.rating).toFixed(1)) : void 0,
    isVip: Boolean(i.isVip)
  })) : [];
  const providers = Array.isArray(obj.providers) ? obj.providers.slice(0, 8).map((p) => {
    const po = p;
    return {
      id: String(po?.id || "click").slice(0, 24),
      name: String(po?.name || "Click Evolution").slice(0, 40),
      enabled: Boolean(po?.enabled)
    };
  }).filter((p) => p.enabled) : [];
  const promoCodes = Array.isArray(obj.promoCodes) ? obj.promoCodes.slice(0, 20).map((p) => {
    const po = p;
    return {
      id: String(po?.id || "pr").slice(0, 64),
      code: String(po?.code || "").trim().toUpperCase().slice(0, 24),
      type: po?.type === "fixed" ? "fixed" : "percent",
      value: Math.max(1, Math.round(Number(po?.value) || 10)),
      maxUses: Math.max(0, Math.round(Number(po?.maxUses) || 0)),
      usedCount: Math.max(0, Math.round(Number(po?.usedCount) || 0)),
      enabled: Boolean(po?.enabled)
    };
  }) : [];
  const forceSubChannels = Array.isArray(obj.forceSubChannels) ? obj.forceSubChannels.slice(0, 5).map((ch) => String(ch || "").trim().slice(0, 80)).filter(Boolean) : [];
  const adminIds = Array.isArray(obj.adminIds) ? obj.adminIds.slice(0, 10).map((id) => Number(String(id).trim())).filter((n) => Number.isFinite(n) && n > 0) : [];
  const startNodeId = String(obj.startNodeId || nodes[0].id).slice(0, 64);
  const rawAccent = String(obj.accentColor || "#0284C7").trim();
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : "#0284C7";
  return {
    name: String(obj.name || "BotUsta Bot").slice(0, 64),
    username: String(obj.username || "botusta_bot").replace(/^@+/, "").slice(0, 64),
    description: String(obj.description || "").slice(0, 400),
    avatarEmoji: String(obj.avatarEmoji || "\u{1F916}").slice(0, 12),
    accentColor: safeAccent,
    category: String(obj.category || "Biznes").slice(0, 48),
    templateId: String(obj.templateId || "").slice(0, 64),
    coverImage: sanitizeCoverImageUrl(typeof obj.coverImage === "string" ? obj.coverImage : ""),
    startNodeId: nodes.some((n) => n.id === startNodeId) ? startNodeId : nodes[0].id,
    nodes,
    commands,
    triggers,
    items,
    currency: obj.currency === "USD" ? "USD" : "UZS",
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
    vipChannelLink: isSafeHttpUrl(String(obj.vipChannelLink || "")) ? String(obj.vipChannelLink).trim() : void 0
  };
}
function rebuildButtonMap(config) {
  const map = /* @__PURE__ */ new Map();
  let idx = 0;
  for (const node of config.nodes) {
    for (const row of node.rows) {
      for (const b of row.buttons) {
        if (idx >= MAX_CALLBACK_ITEMS) break;
        const text = `${b.emoji ? `${b.emoji} ` : ""}${b.label}`.trim() || "Tugma";
        map.set(`b${idx}`, { text, action: b.action, target: b.target });
        idx++;
      }
    }
  }
  return map;
}
async function tgCall(token, method, body, signal) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : void 0,
    signal
  });
  const data = await res.json();
  return data;
}
async function syncTelegramProfile(runtime) {
  const { token, config } = runtime;
  const tasks = [];
  if (config.commands.length > 0) {
    tasks.push(
      tgCall(token, "setMyCommands", {
        commands: config.commands.slice(0, 15).map((c) => ({
          command: c.command,
          description: c.description || "Buyruq"
        }))
      })
    );
  }
  if (config.name.trim().length >= 1) {
    tasks.push(tgCall(token, "setMyName", { name: config.name.trim().slice(0, 64) }));
  }
  if (config.description.trim().length > 0) {
    tasks.push(
      tgCall(token, "setMyShortDescription", {
        short_description: config.description.trim().slice(0, 120)
      })
    );
    tasks.push(
      tgCall(token, "setMyDescription", {
        description: config.description.trim().slice(0, 512)
      })
    );
  }
  const rawAppUrl = getPublicAppUrl();
  if (rawAppUrl.startsWith("https://") && BOT_ID_REGEX.test(runtime.botId)) {
    tasks.push(
      tgCall(token, "setChatMenuButton", {
        menu_button: {
          type: "web_app",
          text: "Mini Ilova",
          web_app: {
            url: `${rawAppUrl}/miniapp/${runtime.botId}`
          }
        }
      })
    );
  }
  await Promise.allSettled(tasks);
}
function buildMarkupForNode(runtime, node) {
  if (node.keyboardType === "reply") {
    const keyboard = node.rows.map(
      (row) => row.buttons.map((b) => {
        const text = `${b.emoji ? `${b.emoji} ` : ""}${b.label}`.trim() || "Tugma";
        if (b.action === "phone") return { text, request_contact: true };
        if (b.action === "location") return { text, request_location: true };
        return { text };
      })
    ).filter((r) => r.length > 0);
    return keyboard.length > 0 ? { keyboard, resize_keyboard: true } : void 0;
  }
  const inline_keyboard = [];
  for (const row of node.rows) {
    const outRow = [];
    for (const b of row.buttons) {
      const text = `${b.emoji ? `${b.emoji} ` : ""}${b.label}`.trim() || "Tugma";
      if (b.action === "url" && isSafeHttpUrl(b.target)) {
        outRow.push({ text, url: b.target.trim() });
      } else {
        let foundKey = "";
        for (const [k, v] of runtime.buttonMap.entries()) {
          if (v.text === text && v.action === b.action && v.target === b.target) {
            foundKey = k;
            break;
          }
        }
        outRow.push({
          text,
          callback_data: foundKey ? `act:${foundKey}` : `nav:${node.id.slice(0, 30)}`
        });
      }
    }
    if (outRow.length > 0) inline_keyboard.push(outRow);
  }
  return inline_keyboard.length > 0 ? { inline_keyboard } : void 0;
}
function buildForceSubMarkup(config, channelsOverride) {
  const inline_keyboard = [];
  const list = channelsOverride && channelsOverride.length > 0 ? channelsOverride : config.forceSubChannels;
  for (const ch of list) {
    const url = isSafeHttpUrl(ch) ? ch : `https://t.me/${ch.replace(/^@+/, "")}`;
    inline_keyboard.push([{ text: `\u{1F4E2} ${ch}`, url }]);
  }
  inline_keyboard.push([{ text: "\u2705 Obunani tekshirish", callback_data: "sub:check" }]);
  return { inline_keyboard };
}
async function getMissingForceSubChannels(runtime, userId) {
  if (!runtime.config.forceSubEnabled || runtime.config.forceSubChannels.length === 0) {
    return [];
  }
  const missing = [];
  for (const ch of runtime.config.forceSubChannels) {
    const normalized = ch.trim();
    if (!normalized) continue;
    const chatId = normalized.startsWith("@") || /^-100\d+$/.test(normalized) ? normalized : normalized.replace(/^https?:\/\/t\.me\//i, "").startsWith("+") ? "" : `@${normalized.replace(/^https?:\/\/t\.me\//i, "").replace(/\/.*$/, "")}`;
    if (!chatId) continue;
    try {
      const res = await tgCall(runtime.token, "getChatMember", {
        chat_id: chatId,
        user_id: userId
      });
      if (res.ok && res.result && typeof res.result === "object") {
        const status = res.result.status;
        if (status === "left" || status === "kicked") missing.push(normalized);
      }
    } catch {
    }
  }
  return missing;
}
async function safeSendMessage(runtime, chatId, text, replyMarkup) {
  const payload = {
    chat_id: chatId,
    text: text.slice(0, 4e3),
    parse_mode: "Markdown"
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  const res = await tgCall(runtime.token, "sendMessage", payload);
  if (!res.ok) {
    delete payload.parse_mode;
    return tgCall(runtime.token, "sendMessage", payload);
  }
  return res;
}
function getStockItems(config) {
  return config.items.filter((i) => i.inStock);
}
function calcCart(runtime, userId) {
  const items = getStockItems(runtime.config);
  const cart = runtime.carts.get(userId);
  const entries = [];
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
  const deliveryFee = subtotal === 0 || freeFrom > 0 && subtotal >= freeFrom ? 0 : runtime.config.deliveryFee;
  const promoCode = runtime.promos.get(userId) || "";
  let discount = 0;
  if (promoCode && subtotal > 0) {
    const found = runtime.config.promoCodes.find(
      (p) => p.enabled && p.code.toUpperCase() === promoCode
    );
    if (found) {
      discount = found.type === "percent" ? Math.round(subtotal * found.value / 100) : found.value;
      discount = Math.min(subtotal, discount);
    }
  }
  const total = Math.max(0, subtotal - discount + deliveryFee);
  return { entries, count, subtotal, discount, deliveryFee, promoCode, total };
}
function buildCatalogMarkup(runtime, userId) {
  const items = getStockItems(runtime.config).slice(0, 15);
  const cart = runtime.carts.get(userId);
  const inline_keyboard = [];
  items.forEach((item, idx) => {
    const qty = cart?.get(idx) || 0;
    const price = fmtMoney(item.price, runtime.config.currency);
    if (qty > 0) {
      inline_keyboard.push([
        { text: "\u2796", callback_data: `cat:sub:${idx}` },
        { text: `${item.emoji} ${item.name} (${qty})`, callback_data: `cat:add:${idx}` },
        { text: "\u2795", callback_data: `cat:add:${idx}` }
      ]);
    } else {
      inline_keyboard.push([
        { text: `${item.emoji} ${item.name} \u2014 ${price}`, callback_data: `cat:add:${idx}` }
      ]);
    }
  });
  const { count, total } = calcCart(runtime, userId);
  if (count > 0) {
    inline_keyboard.push([
      {
        text: `\u{1F6D2} Savatcha (${count}) \xB7 ${fmtMoney(total, runtime.config.currency)}`,
        callback_data: "cat:cart"
      }
    ]);
  }
  inline_keyboard.push([{ text: "\u{1F3E0} Asosiy menyu", callback_data: "nav:start" }]);
  return { inline_keyboard };
}
function buildCartMessage(runtime, userId) {
  const { entries, count, discount, deliveryFee, promoCode, total } = calcCart(runtime, userId);
  if (count === 0) {
    return {
      text: "\u{1F6D2} Savatchangiz hozircha bo\u2018sh.",
      markup: {
        inline_keyboard: [
          [{ text: "\u{1F6CD}\uFE0F Katalogga o\u2018tish", callback_data: "cat:list" }],
          [{ text: "\u{1F3E0} Asosiy menyu", callback_data: "nav:start" }]
        ]
      }
    };
  }
  const lines = ["\u{1F6D2} *Sizning savatchangiz:*", ""];
  for (const { item, qty } of entries) {
    lines.push(
      `\u2022 ${item.emoji} ${item.name} \xD7 ${qty} = ${fmtMoney(item.price * qty, runtime.config.currency)}`
    );
  }
  lines.push("");
  if (discount > 0) {
    lines.push(`\u{1F381} Chegirma (${promoCode}): -${fmtMoney(discount, runtime.config.currency)}`);
  }
  lines.push(
    `\u{1F69A} Yetkazish: ${deliveryFee === 0 ? "Bepul" : fmtMoney(deliveryFee, runtime.config.currency)}`
  );
  lines.push(`\u{1F4B0} *Jami: ${fmtMoney(total, runtime.config.currency)}*`);
  return {
    text: lines.join("\n"),
    markup: {
      inline_keyboard: [
        [{ text: "\u{1F4B3} Buyurtmani rasmiylashtirish", callback_data: "pay:menu" }],
        [
          { text: "\u{1F5D1}\uFE0F Tozalash", callback_data: "cat:clear" },
          { text: "\u{1F6CD}\uFE0F Davom etish", callback_data: "cat:list" }
        ]
      ]
    }
  };
}
async function sendNode(runtime, chatId, nodeId, firstName) {
  const node = runtime.config.nodes.find((n) => n.id === nodeId) || runtime.config.nodes.find((n) => n.id === runtime.config.startNodeId) || runtime.config.nodes[0];
  if (!node) return;
  const text = interpolateText(node.text, runtime.config, firstName);
  const markup = buildMarkupForNode(runtime, node);
  await safeSendMessage(runtime, chatId, text, markup);
}
async function executeAction(runtime, chatId, userId, firstName, action, target) {
  if (action === "node") {
    await sendNode(runtime, chatId, target, firstName);
    return;
  }
  if (action === "catalog") {
    if (getStockItems(runtime.config).length === 0) {
      await safeSendMessage(runtime, chatId, "Hozircha katalogda faol mahsulot yo\u2018q.");
      return;
    }
    await safeSendMessage(
      runtime,
      chatId,
      "\u{1F6CD}\uFE0F *Katalog* \u2014 mahsulotni bosib savatchaga qo\u2018shing:",
      buildCatalogMarkup(runtime, userId)
    );
    return;
  }
  if (action === "cart") {
    const cartMsg = buildCartMessage(runtime, userId);
    await safeSendMessage(runtime, chatId, cartMsg.text, cartMsg.markup);
    return;
  }
  if (action === "checkout") {
    const { count, total } = calcCart(runtime, userId);
    if (count === 0) {
      await safeSendMessage(
        runtime,
        chatId,
        "To\u2018lov uchun avval katalogdan mahsulot tanlang.",
        buildCatalogMarkup(runtime, userId)
      );
      return;
    }
    const providers = [...runtime.config.providers];
    if (runtime.config.cashEnabled) {
      providers.push({ id: "cash", name: "Naqd / Kuryerga", enabled: true });
    }
    if (providers.length === 0) {
      providers.push({ id: "click", name: "Click Evolution", enabled: true });
      providers.push({ id: "cash", name: "Naqd / Kuryerga", enabled: true });
    }
    const inline_keyboard = providers.map((p) => [
      { text: `${p.id === "cash" ? "\u{1F4B5}" : p.id === "stars" ? "\u2B50" : "\u{1F4B3}"} ${p.name}`, callback_data: `pay:do:${p.id}` }
    ]);
    inline_keyboard.push([{ text: "\u2B05\uFE0F Savatchaga qaytish", callback_data: "cat:cart" }]);
    await safeSendMessage(
      runtime,
      chatId,
      `\u{1F4B3} *To\u2018lov usulini tanlang*
Jami summa: *${fmtMoney(total, runtime.config.currency)}*`,
      { inline_keyboard }
    );
    return;
  }
  if (action === "url") {
    if (isSafeHttpUrl(target)) {
      await safeSendMessage(runtime, chatId, `\u{1F517} Havolani ochish uchun tugmani bosing:`, {
        inline_keyboard: [[{ text: "\u{1F517} Ochish", url: target.trim() }]]
      });
    } else {
      await safeSendMessage(runtime, chatId, `\u{1F517} Havola: ${target}`);
    }
    return;
  }
  if (action === "phone") {
    await safeSendMessage(runtime, chatId, "\u{1F4DE} Telefon raqamingizni pastdagi tugma orqali yuboring:", {
      keyboard: [[{ text: "\u{1F4F1} Telefon raqamni yuborish", request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true
    });
    return;
  }
  if (action === "location") {
    await safeSendMessage(runtime, chatId, "\u{1F4CD} Manzilingizni pastdagi tugma orqali yuboring:", {
      keyboard: [[{ text: "\u{1F4CD} Joylashuvni yuborish", request_location: true }]],
      resize_keyboard: true,
      one_time_keyboard: true
    });
    return;
  }
  await safeSendMessage(
    runtime,
    chatId,
    interpolateText(target || "Rahmat!", runtime.config, firstName)
  );
}
async function processUpdate(runtime, update) {
  runtime.updateCount += 1;
  runtime.lastUpdateAtMs = Date.now();
  try {
    const cb = update.callback_query;
    if (cb && cb.message) {
      const chatId2 = cb.message.chat.id;
      const userId2 = cb.from.id;
      const firstName2 = cb.from.first_name || "Do\u2018st";
      const data = cb.data || "";
      runtime.subscribers.add(chatId2);
      const prevSub = runtime.subscriberProfiles.get(chatId2);
      runtime.subscriberProfiles.set(chatId2, {
        id: chatId2,
        firstName: firstName2.slice(0, 64),
        username: cb.from.username ? `@${cb.from.username}` : prevSub?.username || "",
        lastSeenAtMs: Date.now(),
        messageCount: (prevSub?.messageCount || 0) + 1
      });
      if (runtime.paused && !runtime.config.adminIds.includes(userId2)) {
        await tgCall(runtime.token, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: runtime.maintenanceMessage.slice(0, 190) || "Bot vaqtincha texnik tanaffusda.",
          show_alert: true
        });
        return;
      }
      if (data.startsWith("ord:")) {
        await handleOrderStatusCallback({
          token: runtime.token,
          callbackId: cb.id,
          chatId: chatId2,
          messageId: cb.message.message_id,
          fromUserId: userId2,
          data,
          allowedAdminIds: runtime.config.adminIds,
          botIdScope: runtime.botId
        });
        return;
      }
      if (data === "sub:check") {
        const missing = await getMissingForceSubChannels(runtime, userId2);
        if (missing.length === 0) {
          await tgCall(runtime.token, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: "Obuna tasdiqlandi! Xush kelibsiz \u2705"
          });
          await sendNode(runtime, chatId2, runtime.config.startNodeId, firstName2);
        } else {
          await tgCall(runtime.token, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: `Hali obuna bo\u2018lmadingiz: ${missing.slice(0, 2).join(", ")}`,
            show_alert: true
          });
          await tgCall(runtime.token, "editMessageReplyMarkup", {
            chat_id: chatId2,
            message_id: cb.message.message_id,
            reply_markup: buildForceSubMarkup(runtime.config, missing)
          }).catch(() => {
          });
        }
        return;
      }
      if (data === "nav:start") {
        await sendNode(runtime, chatId2, runtime.config.startNodeId, firstName2);
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data.startsWith("nav:")) {
        await sendNode(runtime, chatId2, data.slice(4), firstName2);
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data.startsWith("act:")) {
        const btn = runtime.buttonMap.get(data.slice(4));
        if (btn) {
          await executeAction(runtime, chatId2, userId2, firstName2, btn.action, btn.target);
        }
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data === "cat:list") {
        await executeAction(runtime, chatId2, userId2, firstName2, "catalog", "all");
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data === "cat:cart") {
        await executeAction(runtime, chatId2, userId2, firstName2, "cart", "open");
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data === "cat:clear") {
        runtime.carts.delete(userId2);
        runtime.promos.delete(userId2);
        await tgCall(runtime.token, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: "Savatcha tozalandi"
        });
        await safeSendMessage(
          runtime,
          chatId2,
          "\u{1F6D2} Savatcha tozalandi.",
          buildCatalogMarkup(runtime, userId2)
        );
        return;
      }
      if (data.startsWith("cat:add:") || data.startsWith("cat:sub:")) {
        const isAdd = data.startsWith("cat:add:");
        const idx = Number(data.split(":")[2]);
        if (Number.isInteger(idx) && idx >= 0) {
          let cart = runtime.carts.get(userId2);
          if (!cart) {
            cart = /* @__PURE__ */ new Map();
            runtime.carts.set(userId2, cart);
          }
          const curr = cart.get(idx) || 0;
          if (isAdd) {
            cart.set(idx, Math.min(99, curr + 1));
          } else if (curr > 1) {
            cart.set(idx, curr - 1);
          } else {
            cart.delete(idx);
          }
          await tgCall(runtime.token, "editMessageReplyMarkup", {
            chat_id: chatId2,
            message_id: cb.message.message_id,
            reply_markup: buildCatalogMarkup(runtime, userId2)
          });
        }
        await tgCall(runtime.token, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: isAdd ? "Savatchaga qo\u2018shildi \u2705" : "Yangilandi"
        });
        return;
      }
      if (data === "pay:menu") {
        await executeAction(runtime, chatId2, userId2, firstName2, "checkout", "pay");
        await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
        return;
      }
      if (data.startsWith("pay:do:")) {
        const providerId = data.slice(7);
        const provider = runtime.config.providers.find((p) => p.id === providerId)?.name || (providerId === "cash" ? "Naqd / Kuryerga" : providerId.toUpperCase());
        const { entries, count, subtotal, discount, deliveryFee, promoCode, total } = calcCart(
          runtime,
          userId2
        );
        if (count === 0) {
          await tgCall(runtime.token, "answerCallbackQuery", {
            callback_query_id: cb.id,
            text: "Savatcha bo\u2018sh!",
            show_alert: true
          });
          return;
        }
        const orderNumber = `BU-${crypto7.randomInt(1e3, 9999)}`;
        const itemsSummary = entries.map((e) => `${e.item.emoji} ${e.item.name} \xD7 ${e.qty}`).join(", ");
        const fullName = [cb.from.first_name, cb.from.last_name].filter(Boolean).join(" ") || "Mijoz";
        const phone = runtime.phones.get(userId2) || "";
        const orderId = `tg_${crypto7.randomBytes(6).toString("hex")}`;
        const nowMs = Date.now();
        runtime.orders.unshift({
          id: orderId,
          orderNumber,
          customerName: fullName,
          customerUsername: cb.from.username ? `@${cb.from.username}` : "",
          customerPhone: phone,
          itemsSummary,
          itemCount: count,
          subtotal,
          discount,
          deliveryFee,
          total,
          promoCode,
          paymentMethod: providerId,
          createdAtMs: nowMs
        });
        if (runtime.orders.length > 100) runtime.orders.pop();
        const storedOrder = {
          id: orderId,
          orderNumber,
          botId: runtime.botId,
          botName: runtime.config.name,
          ownerSession: runtime.ownerSession,
          customerName: fullName,
          customerUsername: cb.from.username ? `@${cb.from.username}` : "",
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
          status: "new",
          source: "telegram",
          createdAtMs: nowMs,
          updatedAtMs: nowMs
        };
        void saveOrderRecord(storedOrder).catch(() => {
        });
        runtime.carts.delete(userId2);
        runtime.promos.delete(userId2);
        const promoLine = discount > 0 ? `
\u{1F381} Chegirma (${promoCode}): -${fmtMoney(discount, runtime.config.currency)}` : "";
        const receiptLine = runtime.config.autoReceipt ? "\n\u{1F9FE} Elektron chek tayyor." : "";
        const inviteLine = runtime.config.autoInviteChannel && providerId !== "cash" ? `
\u{1F517} Yopiq kanal havolasi: ${runtime.config.vipChannelLink || "Admin tomonidan yuboriladi"}` : "";
        const summary = `\u2705 *Buyurtma qabul qilindi!* (${orderNumber})

${entries.map((e) => `\u2022 ${e.item.emoji} ${e.item.name} \xD7 ${e.qty}`).join("\n")}${promoLine}
\u{1F69A} Yetkazish: ${deliveryFee === 0 ? "Bepul" : fmtMoney(deliveryFee, runtime.config.currency)}
\u{1F4B3} To\u2018lov: ${provider}
\u{1F4B0} *Jami: ${fmtMoney(total, runtime.config.currency)}*${receiptLine}${inviteLine}`;
        await safeSendMessage(runtime, chatId2, summary, {
          inline_keyboard: [[{ text: "\u{1F3E0} Asosiy menyu", callback_data: "nav:start" }]]
        });
        void sendOrderToTelegramChat(storedOrder, {
          botToken: runtime.token,
          chatIds: runtime.config.adminIds
        }).catch(() => {
        });
        await tgCall(runtime.token, "answerCallbackQuery", {
          callback_query_id: cb.id,
          text: "Buyurtma qabul qilindi \u2705"
        });
        return;
      }
      await tgCall(runtime.token, "answerCallbackQuery", { callback_query_id: cb.id });
      return;
    }
    const msg = update.message;
    if (!msg || !msg.from) return;
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const firstName = msg.from.first_name || "Do\u2018st";
    runtime.subscribers.add(chatId);
    const prevMsgSub = runtime.subscriberProfiles.get(chatId);
    const subProfile = {
      id: chatId,
      firstName: firstName.slice(0, 64),
      username: msg.from.username ? `@${msg.from.username}` : prevMsgSub?.username || "",
      lastSeenAtMs: Date.now(),
      messageCount: (prevMsgSub?.messageCount || 0) + 1
    };
    runtime.subscriberProfiles.set(chatId, subProfile);
    void upsertSubscriber({
      botId: runtime.botId,
      telegramUserId: chatId,
      firstName: subProfile.firstName,
      username: subProfile.username,
      lastSeenAtMs: subProfile.lastSeenAtMs,
      messageCount: subProfile.messageCount
    }).catch(() => {
    });
    if (runtime.paused && !runtime.config.adminIds.includes(userId)) {
      await safeSendMessage(
        runtime,
        chatId,
        runtime.maintenanceMessage || "\u{1F6E0} Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!"
      );
      return;
    }
    if (msg.contact) {
      runtime.phones.set(userId, msg.contact.phone_number);
      await safeSendMessage(
        runtime,
        chatId,
        `\u2705 Telefon raqamingiz saqlandi: \`${msg.contact.phone_number}\``
      );
      await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
      return;
    }
    if (msg.location) {
      await safeSendMessage(
        runtime,
        chatId,
        "\u2705 Joylashuvingiz qabul qilindi! Tez orada bog\u2018lanamiz."
      );
      await sendNode(runtime, chatId, runtime.config.startNodeId, firstName);
      return;
    }
    const raw = (msg.text || "").trim();
    if (!raw) return;
    if (raw.toLowerCase().startsWith("/start")) {
      const missing = await getMissingForceSubChannels(runtime, userId);
      if (missing.length > 0) {
        await safeSendMessage(
          runtime,
          chatId,
          `Assalomu alaykum, ${firstName}! \u{1F44B}

Botdan foydalanish uchun quyidagi kanallarga obuna bo\u2018ling:`,
          buildForceSubMarkup(runtime.config, missing)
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
        "Avval quyidagi kanallarga obuna bo\u2018ling:",
        buildForceSubMarkup(runtime.config, missingChannels)
      );
      return;
    }
    const movieQuery = raw.replace(/^#/, "").trim().toLowerCase();
    const matchedMovie = runtime.config.items.find(
      (i) => i.inStock && (i.mediaType === "movie" || Boolean(i.movieCode)) && i.movieCode && i.movieCode.trim().toLowerCase() === movieQuery
    );
    if (matchedMovie) {
      const metaParts = [
        matchedMovie.category,
        matchedMovie.year ? String(matchedMovie.year) : "",
        matchedMovie.duration || "",
        matchedMovie.quality || ""
      ].filter(Boolean);
      const caption = `\u{1F3AC} *${matchedMovie.name}* (${matchedMovie.isVip ? "\u{1F451} VIP" : "Bepul"})
\u{1F522} Kod: \`${matchedMovie.movieCode}\`${matchedMovie.rating ? ` \xB7 \u2B50 ${matchedMovie.rating}` : ""}
` + (metaParts.length > 0 ? `\u{1F4C2} ${metaParts.join(" \xB7 ")}
` : "") + (matchedMovie.description ? `
${matchedMovie.description}
` : "");
      const rawAppUrl = getPublicAppUrl();
      const watchUrl = matchedMovie.videoUrl && matchedMovie.videoUrl.startsWith("https://") ? matchedMovie.videoUrl : matchedMovie.videoUrl && matchedMovie.videoUrl.startsWith("/api/uploads/") && rawAppUrl.startsWith("https://") ? `${rawAppUrl}${matchedMovie.videoUrl}` : rawAppUrl.startsWith("https://") ? `${rawAppUrl}/miniapp/${runtime.botId}` : "";
      const replyMarkup = watchUrl ? { inline_keyboard: [[{ text: "\u25B6\uFE0F Tomosha qilish", url: watchUrl }]] } : { inline_keyboard: [[{ text: "\u{1F3E0} Asosiy menyu", callback_data: "nav:start" }]] };
      const photoUrl = matchedMovie.imageUrl && matchedMovie.imageUrl.startsWith("https://") ? matchedMovie.imageUrl : matchedMovie.imageUrl && matchedMovie.imageUrl.startsWith("/api/uploads/") && rawAppUrl.startsWith("https://") ? `${rawAppUrl}${matchedMovie.imageUrl}` : "";
      if (photoUrl) {
        const photoRes = await tgCall(runtime.token, "sendPhoto", {
          chat_id: chatId,
          photo: photoUrl,
          caption: caption.slice(0, 1e3),
          parse_mode: "Markdown",
          reply_markup: replyMarkup
        });
        if (photoRes.ok) return;
      }
      await safeSendMessage(runtime, chatId, caption, replyMarkup);
      return;
    }
    const upper = raw.toUpperCase();
    if (runtime.config.promoCodes.some((p) => p.enabled && p.code.toUpperCase() === upper)) {
      runtime.promos.set(userId, upper);
      await safeSendMessage(
        runtime,
        chatId,
        `\u{1F381} *${upper}* promokodi faollashtirildi! Savatchada chegirma avtomatik qo\u2018llanadi.`
      );
      return;
    }
    if (raw.startsWith("/")) {
      const cmdName = raw.slice(1).split(" ")[0].split("@")[0].toLowerCase();
      const cmd = runtime.config.commands.find((c) => c.command === cmdName);
      if (cmd) {
        await sendNode(runtime, chatId, cmd.targetNodeId, firstName);
        return;
      }
    }
    for (const btn of runtime.buttonMap.values()) {
      if (btn.text === raw) {
        await executeAction(runtime, chatId, userId, firstName, btn.action, btn.target);
        return;
      }
    }
    const low = raw.toLowerCase();
    for (const trig of runtime.config.triggers) {
      if (!trig.enabled) continue;
      const keys = trig.keywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
      if (keys.some((k) => low.includes(k))) {
        await safeSendMessage(
          runtime,
          chatId,
          interpolateText(trig.response, runtime.config, firstName)
        );
        if (trig.targetNodeId) {
          await sendNode(runtime, chatId, trig.targetNodeId, firstName);
        }
        return;
      }
    }
    await safeSendMessage(
      runtime,
      chatId,
      "Xabaringiz qabul qilindi. Menyudan kerakli bo\u2018limni tanlang:",
      { inline_keyboard: [[{ text: "\u{1F3E0} Asosiy menyu", callback_data: "nav:start" }]] }
    );
  } catch (err) {
    runtime.lastError = scrubSecrets(err instanceof Error ? err.message : "Xatolik");
  }
}
function stopPolling(runtime) {
  runtime.pollingActive = false;
  if (runtime.abortController) {
    runtime.abortController.abort();
    runtime.abortController = null;
  }
}
function startPollingLoop(runtime) {
  stopPolling(runtime);
  runtime.pollingActive = true;
  const controller = new AbortController();
  runtime.abortController = controller;
  const loop = async () => {
    while (runtime.pollingActive && activeBots.get(runtime.botId) === runtime) {
      try {
        const res = await tgCall(
          runtime.token,
          "getUpdates",
          {
            offset: runtime.pollingOffset,
            timeout: 25,
            allowed_updates: ["message", "callback_query"]
          },
          controller.signal
        );
        if (!res.ok) {
          runtime.lastError = scrubSecrets(res.description || "getUpdates xatoligi");
          if (res.error_code === 401 || res.error_code === 409) {
            runtime.pollingActive = false;
            break;
          }
          await new Promise((r) => setTimeout(r, 3e3));
          continue;
        }
        runtime.lastError = "";
        const updates = Array.isArray(res.result) ? res.result : [];
        for (const u of updates) {
          const updateObj = u;
          const uid = Number(updateObj.update_id);
          if (Number.isFinite(uid)) runtime.pollingOffset = Math.max(runtime.pollingOffset, uid + 1);
          await processUpdate(runtime, updateObj);
        }
      } catch (err) {
        if (controller.signal.aborted) break;
        runtime.lastError = scrubSecrets(err instanceof Error ? err.message : "Tarmoq xatoligi");
        await new Promise((r) => setTimeout(r, 3e3));
      }
    }
  };
  void loop();
}
function publicStatus(runtime) {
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
    lastError: runtime.lastError
  };
}
async function createApp() {
  const app = express2();
  app.set("trust proxy", 1);
  const globalJsonParser = express2.json({ limit: "512kb" });
  app.use("/api", (req, res, next) => {
    const isPublicMediaGet = req.method === "GET" && req.path.startsWith("/uploads/");
    if (!isPublicMediaGet) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.setHeader("Vary", "Cookie");
    }
    next();
  });
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/uploads/")) return next();
    return globalJsonParser(req, res, next);
  });
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, activeBots: activeBots.size });
  });
  app.post("/api/telegram/inspect", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const token = String(req.body?.token || "").trim();
    if (!TOKEN_REGEX3.test(token)) {
      res.status(400).json({
        ok: false,
        error: "Token formati noto\u2018g\u2018ri. Masalan: 1234567890:ABCdef..."
      });
      return;
    }
    try {
      const me = await tgCall(token, "getMe");
      if (!me.ok || !me.result || typeof me.result !== "object") {
        res.status(400).json({
          ok: false,
          error: scrubSecrets(me.description || "Token Telegram tomonidan tasdiqlanmadi.")
        });
        return;
      }
      const tgBot = me.result;
      res.json({
        ok: true,
        bot: {
          id: tgBot.id,
          first_name: tgBot.first_name,
          username: tgBot.username
        }
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : "Telegram API bilan aloqa uzildi.")
      });
    }
  });
  app.post("/api/telegram/connect", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || "").trim();
    const token = String(req.body?.token || "").trim();
    const requestedMode = req.body?.mode === "webhook" ? "webhook" : "polling";
    const config = sanitizeConfig(req.body?.config);
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: "Bot ID noto\u2018g\u2018ri." });
      return;
    }
    if (!TOKEN_REGEX3.test(token)) {
      res.status(400).json({
        ok: false,
        error: "BotFather token formati noto\u2018g\u2018ri. Masalan: 1234567890:ABCdef..."
      });
      return;
    }
    if (!config) {
      res.status(400).json({ ok: false, error: "Bot konfiguratsiyasi to\u2018liq emas." });
      return;
    }
    const existing = activeBots.get(botId);
    if (existing && !safeEqual2(existing.ownerSession, sid)) {
      res.status(403).json({ ok: false, error: "Ushbu bot boshqa sessiyaga ulangan." });
      return;
    }
    if (!existing && activeBots.size >= MAX_ACTIVE_BOTS) {
      res.status(429).json({
        ok: false,
        error: "Bir vaqtda ishlaydigan botlar chegarasiga yetildi."
      });
      return;
    }
    try {
      const me = await tgCall(token, "getMe");
      if (!me.ok || !me.result || typeof me.result !== "object") {
        res.status(400).json({
          ok: false,
          error: scrubSecrets(me.description || "Token Telegram tomonidan tasdiqlanmadi.")
        });
        return;
      }
      const tgBot = me.result;
      if (existing) {
        stopPolling(existing);
      }
      const webhookSecret = crypto7.randomBytes(24).toString("hex");
      const runtime = {
        botId,
        ownerSession: sid,
        token,
        tgBot,
        mode: requestedMode,
        webhookSecret,
        paused: existing?.paused || false,
        maintenanceMessage: existing?.maintenanceMessage || "\u{1F6E0} Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!",
        menuButtonText: existing?.menuButtonText || "Mini Ilova",
        config: { ...config, username: tgBot.username || config.username },
        buttonMap: rebuildButtonMap(config),
        carts: existing?.carts || /* @__PURE__ */ new Map(),
        phones: existing?.phones || /* @__PURE__ */ new Map(),
        promos: existing?.promos || /* @__PURE__ */ new Map(),
        subscribers: existing?.subscribers || /* @__PURE__ */ new Set(),
        subscriberProfiles: existing?.subscriberProfiles || /* @__PURE__ */ new Map(),
        orders: existing?.orders || [],
        startedAtMs: Date.now(),
        lastUpdateAtMs: existing?.lastUpdateAtMs || 0,
        lastError: "",
        updateCount: existing?.updateCount || 0,
        pollingOffset: existing?.pollingOffset || 0,
        pollingActive: false,
        abortController: null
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
        updatedAtMs: Date.now()
      }).catch(() => {
      });
      await syncTelegramProfile(runtime);
      const appUrl = getPublicAppUrl();
      if (requestedMode === "webhook" && appUrl.startsWith("https://")) {
        const whUrl = `${appUrl}/api/telegram/webhook/${botId}`;
        const whRes = await tgCall(token, "setWebhook", {
          url: whUrl,
          secret_token: webhookSecret,
          allowed_updates: ["message", "callback_query"]
        });
        if (!whRes.ok) {
          runtime.mode = "polling";
          await tgCall(token, "deleteWebhook", { drop_pending_updates: false });
          startPollingLoop(runtime);
        }
      } else {
        runtime.mode = "polling";
        await tgCall(token, "deleteWebhook", { drop_pending_updates: false });
        startPollingLoop(runtime);
      }
      try {
        const encToken = await encryptSecret(token);
        await saveLiveSession({
          sessionKey: `bot:${botId}`,
          ownerSession: sid,
          kind: "bot_meta",
          payload: {
            botId,
            ownerSession: sid,
            encToken,
            mode: runtime.mode,
            paused: runtime.paused,
            maintenanceMessage: runtime.maintenanceMessage,
            menuButtonText: runtime.menuButtonText,
            config: runtime.config
          },
          updatedAtMs: Date.now()
        });
      } catch {
      }
      res.json({ ok: true, status: publicStatus(runtime) });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : "Telegram API bilan aloqa uzildi.")
      });
    }
  });
  app.post("/api/telegram/sync", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    const config = sanitizeConfig(req.body?.config);
    if (!config) {
      res.status(400).json({ ok: false, error: "Konfiguratsiya noto\u2018g\u2018ri." });
      return;
    }
    runtime.config = { ...config, username: runtime.tgBot.username || config.username };
    runtime.buttonMap = rebuildButtonMap(runtime.config);
    await syncTelegramProfile(runtime);
    res.json({ ok: true, status: publicStatus(runtime) });
  });
  app.get("/api/telegram/status/:botId", (req, res) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.json({ ok: true, status: { connected: false, botId } });
      return;
    }
    res.json({ ok: true, status: publicStatus(runtime) });
  });
  app.get("/api/telegram/orders/:botId", (req, res) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.json({ ok: true, orders: [], subscriberCount: 0 });
      return;
    }
    res.json({
      ok: true,
      orders: runtime.orders,
      subscriberCount: runtime.subscribers.size
    });
  });
  app.post("/api/telegram/test-message", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const chatId = Number(String(req.body?.chatId || "").trim());
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    if (!Number.isFinite(chatId)) {
      res.status(400).json({ ok: false, error: "Telegram chat ID raqam bo\u2018lishi kerak." });
      return;
    }
    const out = await safeSendMessage(
      runtime,
      chatId,
      `\u2705 *${runtime.config.name}* muvaffaqiyatli ulandi!

Barcha tugmalar, katalog, savatcha va buyruqlar faol. Boshlash uchun /start yuboring.`
    );
    if (!out.ok) {
      res.status(400).json({
        ok: false,
        error: scrubSecrets(out.description || "Xabar yuborilmadi. Avval botga /start bosing.")
      });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/telegram/broadcast", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    const title = String(req.body?.title || "").trim().slice(0, 120);
    const message = String(req.body?.message || "").trim().slice(0, 2e3);
    const buttonText = String(req.body?.buttonText || "").trim().slice(0, 64);
    const buttonUrl = String(req.body?.buttonUrl || "").trim().slice(0, 300);
    if (!message) {
      res.status(400).json({ ok: false, error: "Xabar matnini kiriting." });
      return;
    }
    const bodyText = title ? `*${title}*

${message}` : message;
    const replyMarkup = buttonText && isSafeHttpUrl(buttonUrl) ? { inline_keyboard: [[{ text: buttonText, url: buttonUrl }]] } : void 0;
    let sent = 0;
    const targets = Array.from(runtime.subscribers).slice(0, 200);
    for (const chatId of targets) {
      try {
        const r = await safeSendMessage(runtime, chatId, bodyText, replyMarkup);
        if (r.ok) sent++;
      } catch {
      }
    }
    res.json({ ok: true, sent, total: targets.length });
  });
  app.post("/api/telegram/disconnect", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.json({ ok: true });
      return;
    }
    stopPolling(runtime);
    try {
      await tgCall(runtime.token, "deleteWebhook", { drop_pending_updates: false });
    } catch {
    }
    activeBots.delete(botId);
    void deleteLiveSession(`bot:${botId}`).catch(() => {
    });
    res.json({ ok: true });
  });
  app.get("/api/telegram/control/inspect-live/:botId", async (req, res) => {
    const sid = getSessionFromReq(req);
    const botId = String(req.params.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    try {
      const [meRes, whRes, cmdRes] = await Promise.all([
        tgCall(runtime.token, "getMe"),
        tgCall(runtime.token, "getWebhookInfo"),
        tgCall(runtime.token, "getMyCommands")
      ]);
      const wh = whRes.ok && whRes.result && typeof whRes.result === "object" ? whRes.result : {};
      const subscribers = Array.from(runtime.subscriberProfiles.values()).sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs).slice(0, 100);
      res.json({
        ok: true,
        status: publicStatus(runtime),
        diagnostics: {
          botInfo: meRes.ok ? meRes.result : null,
          webhook: {
            url: typeof wh.url === "string" && wh.url ? "Faol (himoyalangan)" : "",
            pendingUpdateCount: Number(wh.pending_update_count) || 0,
            lastErrorMessage: typeof wh.last_error_message === "string" ? scrubSecrets(wh.last_error_message) : "",
            maxConnections: Number(wh.max_connections) || 0
          },
          commands: cmdRes.ok && Array.isArray(cmdRes.result) ? cmdRes.result : [],
          subscribers,
          recentOrders: runtime.orders.slice(0, 30)
        }
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: scrubSecrets(err instanceof Error ? err.message : "Telegram diagnostika xatoligi.")
      });
    }
  });
  app.post("/api/telegram/control/pause", (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    runtime.paused = Boolean(req.body?.paused);
    if (typeof req.body?.maintenanceMessage === "string") {
      runtime.maintenanceMessage = req.body.maintenanceMessage.trim().slice(0, 500) || "\u{1F6E0} Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!";
    }
    res.json({ ok: true, status: publicStatus(runtime) });
  });
  app.post("/api/telegram/control/profile", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 64) : "";
    const shortDesc = typeof req.body?.shortDescription === "string" ? req.body.shortDescription.trim().slice(0, 120) : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 512) : "";
    const menuButtonText = typeof req.body?.menuButtonText === "string" ? req.body.menuButtonText.trim().slice(0, 32) : "";
    const rawCmds = Array.isArray(req.body?.commands) ? req.body.commands.slice(0, 15) : null;
    const results = {};
    if (name) {
      const r = await tgCall(runtime.token, "setMyName", { name });
      results.name = { ok: r.ok, error: r.ok ? void 0 : scrubSecrets(r.description || "Xato") };
      if (r.ok) runtime.config.name = name;
    }
    if (typeof req.body?.shortDescription === "string") {
      const r = await tgCall(runtime.token, "setMyShortDescription", { short_description: shortDesc });
      results.shortDescription = { ok: r.ok, error: r.ok ? void 0 : scrubSecrets(r.description || "Xato") };
    }
    if (typeof req.body?.description === "string") {
      const r = await tgCall(runtime.token, "setMyDescription", { description });
      results.description = { ok: r.ok, error: r.ok ? void 0 : scrubSecrets(r.description || "Xato") };
      if (r.ok) runtime.config.description = description.slice(0, 400);
    }
    if (rawCmds) {
      const cleanCmds = rawCmds.map((c) => {
        const co = c && typeof c === "object" ? c : {};
        return {
          command: String(co.command || "").replace(/^\/+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 32),
          description: String(co.description || "Buyruq").trim().slice(0, 200)
        };
      }).filter((c) => c.command.length > 0);
      const r = await tgCall(runtime.token, "setMyCommands", { commands: cleanCmds });
      results.commands = { ok: r.ok, error: r.ok ? void 0 : scrubSecrets(r.description || "Xato") };
    }
    if (menuButtonText) {
      const rawAppUrl = getPublicAppUrl();
      if (rawAppUrl.startsWith("https://") && BOT_ID_REGEX.test(runtime.botId)) {
        const r = await tgCall(runtime.token, "setChatMenuButton", {
          menu_button: {
            type: "web_app",
            text: menuButtonText,
            web_app: { url: `${rawAppUrl}/miniapp/${runtime.botId}` }
          }
        });
        results.menuButton = { ok: r.ok, error: r.ok ? void 0 : scrubSecrets(r.description || "Xato") };
        if (r.ok) runtime.menuButtonText = menuButtonText;
      } else {
        runtime.menuButtonText = menuButtonText;
        results.menuButton = { ok: true };
      }
    }
    res.json({ ok: true, results, status: publicStatus(runtime) });
  });
  app.post("/api/telegram/control/send-direct", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const chatId = Number(String(req.body?.chatId || "").trim());
    const message = String(req.body?.message || "").trim().slice(0, 2e3);
    const buttonText = String(req.body?.buttonText || "").trim().slice(0, 64);
    const buttonUrl = String(req.body?.buttonUrl || "").trim().slice(0, 300);
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    if (!Number.isFinite(chatId) || !message) {
      res.status(400).json({ ok: false, error: "Chat ID va xabar matnini kiriting." });
      return;
    }
    const replyMarkup = buttonText && isSafeHttpUrl(buttonUrl) ? { inline_keyboard: [[{ text: buttonText, url: buttonUrl }]] } : void 0;
    const out = await safeSendMessage(runtime, chatId, message, replyMarkup);
    if (!out.ok) {
      res.status(400).json({ ok: false, error: scrubSecrets(out.description || "Xabar yuborilmadi.") });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/telegram/control/mode", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const nextMode = req.body?.mode === "webhook" ? "webhook" : "polling";
    const dropPending = Boolean(req.body?.dropPending);
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    try {
      stopPolling(runtime);
      const appUrl = getPublicAppUrl();
      if (nextMode === "webhook" && appUrl.startsWith("https://")) {
        const whRes = await tgCall(runtime.token, "setWebhook", {
          url: `${appUrl}/api/telegram/webhook/${runtime.botId}`,
          secret_token: runtime.webhookSecret,
          allowed_updates: ["message", "callback_query"],
          drop_pending_updates: dropPending
        });
        if (!whRes.ok) {
          runtime.mode = "polling";
          await tgCall(runtime.token, "deleteWebhook", { drop_pending_updates: dropPending });
          startPollingLoop(runtime);
          res.status(400).json({ ok: false, error: scrubSecrets(whRes.description || "Webhook ulanmadi, pollingga qaytildi."), status: publicStatus(runtime) });
          return;
        }
        runtime.mode = "webhook";
      } else {
        runtime.mode = "polling";
        await tgCall(runtime.token, "deleteWebhook", { drop_pending_updates: dropPending });
        startPollingLoop(runtime);
      }
      res.json({ ok: true, status: publicStatus(runtime) });
    } catch (err) {
      res.status(502).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "Rejim almashmadi.") });
    }
  });
  app.post("/api/telegram/control/reset-data", (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    const botId = String(req.body?.botId || "").trim();
    const target = String(req.body?.target || "errors");
    const runtime = activeBots.get(botId);
    if (!runtime || !sid || !safeEqual2(runtime.ownerSession, sid)) {
      res.status(404).json({ ok: false, error: "Bot hozircha ulanmagan." });
      return;
    }
    if (target === "carts" || target === "all") runtime.carts.clear();
    if (target === "orders" || target === "all") runtime.orders.length = 0;
    if (target === "errors" || target === "all") runtime.lastError = "";
    res.json({ ok: true, status: publicStatus(runtime) });
  });
  app.post("/api/telegram/webhook/:botId", async (req, res) => {
    const botId = String(req.params.botId || "").trim();
    const runtime = activeBots.get(botId);
    if (!runtime || runtime.mode !== "webhook") {
      res.status(404).end();
      return;
    }
    const secretHeader = String(req.headers["x-telegram-bot-api-secret-token"] || "");
    if (!secretHeader || !safeEqual2(secretHeader, runtime.webhookSecret)) {
      res.status(401).end();
      return;
    }
    res.status(200).json({ ok: true });
    if (req.body && typeof req.body === "object") {
      void processUpdate(runtime, req.body);
    }
  });
  app.get("/miniapp/:botId", (req, res) => {
    const botId = String(req.params.botId || "").trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(404).type("html").send('<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Topilmadi</title></head><body style="margin:0;background:#06090F;color:#E2E8F0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">Mini Ilova topilmadi</h1><p style="font-size:13px;color:#94A3B8;margin:0">Havola noto\u2018g\u2018ri yoki bot hozircha ulanmagan.</p></div></body></html>');
      return;
    }
    const runtime = activeBots.get(botId);
    if (!runtime) {
      res.status(404).type("html").send('<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bot ulanmagan</title></head><body style="margin:0;background:#06090F;color:#E2E8F0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center"><div><h1 style="font-size:20px;margin:0 0 8px">Mini Ilova faol emas</h1><p style="font-size:13px;color:#94A3B8;margin:0">Ushbu bot hozir Telegramga ulanmagan. BotUsta panelidan ulang.</p></div></body></html>');
      return;
    }
    const publicPayload = {
      botId: runtime.botId,
      name: runtime.config.name,
      username: runtime.tgBot.username || runtime.config.username,
      description: runtime.config.description,
      avatarEmoji: runtime.config.avatarEmoji || "\u{1F916}",
      accentColor: runtime.config.accentColor || "#0284C7",
      category: runtime.config.category || "Biznes",
      templateId: runtime.config.templateId || "",
      coverImage: sanitizeCoverImageUrl(runtime.config.coverImage),
      currency: runtime.config.currency,
      deliveryFee: runtime.config.deliveryFee,
      freeDeliveryFrom: runtime.config.freeDeliveryFrom,
      cashEnabled: runtime.config.cashEnabled,
      cashbackPercent: runtime.config.cashbackPercent,
      providers: runtime.config.providers.filter((p) => p.enabled).map((p) => ({ id: p.id, name: p.name })),
      promoCodes: runtime.config.promoCodes.filter((p) => p.enabled && (p.maxUses === 0 || p.usedCount < p.maxUses)).map((p) => ({ code: p.code, type: p.type, value: p.value })),
      items: runtime.config.items.filter((i) => i.inStock).map((i) => ({
        id: i.id,
        name: i.name,
        description: i.description,
        category: i.category,
        emoji: i.emoji,
        imageUrl: sanitizeCoverImageUrl(i.imageUrl),
        price: i.price,
        oldPrice: i.oldPrice,
        mediaType: i.mediaType || "product",
        movieCode: i.movieCode || "",
        videoUrl: sanitizeVideoUrl(i.videoUrl),
        year: i.year,
        duration: i.duration || "",
        quality: i.quality || "",
        rating: i.rating,
        isVip: Boolean(i.isVip)
      }))
    };
    const safeJson = JSON.stringify(publicPayload).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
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
        <button id="apply-promo" type="button" class="chip">Qo\u2018llash</button>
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
    document.title = (data.name || 'BotUsta') + ' \u2014 Telegram Mini App';
    var av = document.getElementById('hdr-av');
    av.textContent = data.avatarEmoji || '\u{1F916}';
    av.style.background = data.accentColor || '#0284C7';
    document.getElementById('hdr-name').textContent = data.name || 'Mini Ilova';
    document.getElementById('hdr-user').textContent = '@' + (data.username || 'bot') + ' \xB7 Mini App';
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
      return currency === 'USD' ? '$' + v.toLocaleString('en-US') : v.toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g,' ') + ' so\u2018m';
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
            fb.textContent = it.emoji || '\u{1F4E6}';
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
          var em = document.createElement('div'); em.className = 'em-box'; em.textContent = it.emoji || '\u{1F4E6}';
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
          pr.textContent = (it.movieCode ? '#' + it.movieCode + ' \xB7 ' : '') + (it.quality || 'HD') + (it.isVip ? ' \xB7 VIP' : ' \xB7 Bepul');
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
          watchA.textContent = '\u25B6 Tomosha qilish';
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
        var l = document.createElement('span'); l.textContent = (it.emoji || '') + ' ' + it.name + ' \xD7' + q;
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
          : 'Bepul yetkazish uchun yana ' + fmt(data.freeDeliveryFrom - c.sub) + ' qo\u2018shing';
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
      else { state.promo = found; msg.textContent = found.code + ' qo\u2018llandi!'; }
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
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).type("html").send(html);
  });
  app.post("/api/miniapp/:botId/order", async (req, res) => {
    const botId = String(req.params.botId || "").trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri bot ID." });
      return;
    }
    const runtime = activeBots.get(botId);
    if (!runtime) {
      res.status(404).json({ ok: false, error: "Bot hozircha faol emas." });
      return;
    }
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    const lines = [];
    let subtotal = 0;
    let itemCount = 0;
    for (const entry of rawItems) {
      const id = String(entry?.id || "");
      const qty = Math.max(0, Math.min(99, Math.round(Number(entry?.qty) || 0)));
      if (!id || qty <= 0) continue;
      const item = runtime.config.items.find((i) => i.id === id && i.inStock);
      if (!item) continue;
      lines.push(`${item.emoji} ${item.name} \xD7${qty}`);
      subtotal += item.price * qty;
      itemCount += qty;
    }
    if (itemCount === 0) {
      res.status(400).json({ ok: false, error: "Savatcha bo\u2018sh." });
      return;
    }
    const promoInput = String(req.body?.promoCode || "").trim().toUpperCase().slice(0, 24);
    let discount = 0;
    let appliedPromo = "";
    if (promoInput) {
      const promo = runtime.config.promoCodes.find(
        (p) => p.enabled && p.code === promoInput && (p.maxUses === 0 || p.usedCount < p.maxUses)
      );
      if (promo) {
        discount = promo.type === "percent" ? Math.round(subtotal * promo.value / 100) : Math.min(promo.value, subtotal);
        appliedPromo = promo.code;
      }
    }
    const deliveryFee = runtime.config.freeDeliveryFrom > 0 && subtotal >= runtime.config.freeDeliveryFrom ? 0 : runtime.config.deliveryFee;
    const total = Math.max(0, subtotal - discount + deliveryFee);
    const allowedMethods = ["click", "payme", "uzum", "stars", "octo", "cryptobot", "cash"];
    const rawPay = String(req.body?.paymentMethod || "cash");
    const paymentMethod = allowedMethods.includes(rawPay) ? rawPay : "cash";
    const orderNumber = `MA-${1e3 + runtime.orders.length + 1}`;
    const order = {
      id: `ma_${Date.now()}_${Math.floor(Math.random() * 1e3)}`,
      orderNumber,
      customerName: String(req.body?.customerName || "Mini Ilova Mijoz").slice(0, 80),
      customerUsername: String(req.body?.customerUsername || "").slice(0, 64),
      customerPhone: String(req.body?.phone || "").slice(0, 32),
      itemsSummary: lines.join(", ").slice(0, 500),
      itemCount,
      subtotal,
      discount,
      deliveryFee,
      total,
      promoCode: appliedPromo,
      paymentMethod,
      createdAtMs: Date.now()
    };
    runtime.orders.unshift(order);
    if (runtime.orders.length > 200) runtime.orders.length = 200;
    const storedOrder = {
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
      status: "new",
      source: "miniapp",
      createdAtMs: order.createdAtMs,
      updatedAtMs: order.createdAtMs
    };
    void saveOrderRecord(storedOrder).catch(() => {
    });
    void (async () => {
      try {
        const fullBot = await getFullBot(botId);
        if (fullBot) {
          const prevStats = fullBot.data.stats && typeof fullBot.data.stats === "object" ? fullBot.data.stats : {};
          await upsertFullBot({
            id: botId,
            ownerKey: fullBot.ownerKey,
            data: {
              ...fullBot.data,
              stats: {
                ...prevStats,
                totalOrders: Number(prevStats.totalOrders || 0) + 1,
                totalRevenue: Number(prevStats.totalRevenue || 0) + storedOrder.total
              },
              updatedAtMs: Date.now()
            },
            updatedAtMs: Date.now()
          });
        }
      } catch {
      }
    })();
    void sendOrderToTelegramChat(storedOrder, {
      botToken: runtime.token,
      chatIds: runtime.config.adminIds
    }).catch(() => {
    });
    res.json({ ok: true, orderNumber, total });
  });
  app.get("/api/db/health", async (_req, res) => {
    try {
      const health = await getDbHealth();
      res.json(health);
    } catch (err) {
      res.status(500).json({ ok: false, mode: "memory", message: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  app.get("/api/bots", async (req, res) => {
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.json({ ok: true, bots: [] });
      return;
    }
    try {
      const bots = await listStoredBots(sid, 100);
      res.json({ ok: true, bots });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  app.post("/api/bots/sync", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || "").trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri bot ID." });
      return;
    }
    try {
      const saved = await upsertBotRecord({
        botId,
        ownerSession: sid,
        name: String(req.body?.name || "Bot").slice(0, 100),
        username: String(req.body?.username || "").slice(0, 64),
        category: String(req.body?.category || "").slice(0, 60),
        templateId: String(req.body?.templateId || "").slice(0, 64),
        accentColor: String(req.body?.accentColor || "#0284C7"),
        currency: req.body?.currency === "USD" ? "USD" : "UZS",
        forceSubEnabled: Boolean(req.body?.forceSubEnabled),
        forceSubChannels: Array.isArray(req.body?.forceSubChannels) ? req.body.forceSubChannels : [],
        adminIds: Array.isArray(req.body?.adminIds) ? req.body.adminIds.map((n) => Number(n)) : [],
        updatedAtMs: Date.now()
      });
      res.json({ ok: true, bot: saved });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  app.get("/api/orders", async (req, res) => {
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.json({ ok: true, orders: [] });
      return;
    }
    const botId = String(req.query?.botId || "").trim();
    if (botId && !BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri bot ID." });
      return;
    }
    try {
      const orders = await listStoredOrders({
        ownerSession: sid,
        botId: botId || void 0,
        limit: 100
      });
      res.json({ ok: true, orders });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  app.post("/api/orders", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getOrCreateSession(req, res);
    const botId = String(req.body?.botId || "").trim();
    if (!BOT_ID_REGEX.test(botId)) {
      res.status(400).json({ ok: false, error: "Noto\u2018g\u2018ri bot ID." });
      return;
    }
    const itemsSummary = String(req.body?.itemsSummary || "").trim().slice(0, 600);
    if (!itemsSummary) {
      res.status(400).json({ ok: false, error: "Buyurtma tarkibi bo\u2018sh." });
      return;
    }
    const nowMs = Date.now();
    const orderNumber = String(req.body?.orderNumber || `BU-${crypto7.randomInt(1e3, 9999)}`).slice(0, 32);
    const runtime = activeBots.get(botId);
    const storedOrder = {
      id: `api_${crypto7.randomBytes(6).toString("hex")}`,
      orderNumber,
      botId,
      botName: String(req.body?.botName || runtime?.config.name || "Bot").slice(0, 100),
      ownerSession: runtime?.ownerSession || sid,
      customerName: String(req.body?.customerName || "Mijoz").slice(0, 100),
      customerUsername: String(req.body?.customerUsername || "").slice(0, 64),
      customerPhone: String(req.body?.customerPhone || "").slice(0, 32),
      itemsSummary,
      itemCount: Math.max(1, Math.round(Number(req.body?.itemCount) || 1)),
      subtotal: Math.max(0, Number(req.body?.subtotal) || Number(req.body?.total) || 0),
      discount: Math.max(0, Number(req.body?.discount) || 0),
      deliveryFee: Math.max(0, Number(req.body?.deliveryFee) || 0),
      total: Math.max(0, Number(req.body?.total) || 0),
      currency: req.body?.currency === "USD" ? "USD" : "UZS",
      promoCode: String(req.body?.promoCode || "").slice(0, 32),
      paymentMethod: String(req.body?.paymentMethod || "cash").slice(0, 32),
      status: "new",
      source: "api",
      createdAtMs: nowMs,
      updatedAtMs: nowMs
    };
    try {
      const saved = await saveOrderRecord(storedOrder);
      const notify = await sendOrderToTelegramChat(saved, {
        botToken: runtime?.token,
        chatIds: runtime?.config.adminIds || []
      });
      res.json({ ok: true, order: saved, notifiedChats: notify.sent });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  app.patch("/api/orders/:id/status", async (req, res) => {
    if (!verifySameOrigin(req)) {
      res.status(403).json({ ok: false, error: "So\u2018rov manbasi rad etildi." });
      return;
    }
    const sid = getSessionFromReq(req);
    if (!sid) {
      res.status(401).json({ ok: false, error: "Sessiya topilmadi." });
      return;
    }
    const id = String(req.params.id || "").trim();
    const status = normalizeOrderStatus(req.body?.status);
    try {
      const updated = await updateOrderStatus(id, status, { ownerSession: sid });
      if (!updated) {
        res.status(404).json({ ok: false, error: "Buyurtma topilmadi." });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (err) {
      res.status(500).json({ ok: false, error: scrubSecrets(err instanceof Error ? err.message : "DB error") });
    }
  });
  registerOfficialBotWebhook(app);
  const isUserbotConfigured = () => {
    const apiId = Number(process.env.TG_API_ID || 0);
    const apiHash = String(process.env.TG_API_HASH || "").trim();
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
    isUserbotConfigured
  });
  registerAdminRoutes(app, {
    getSessionFromReq,
    verifySameOrigin,
    getOfficialStatus: getOfficialBotStatus,
    getActiveBotsCount: () => activeBots.size,
    broadcastOfficialMessage
  });
  app.use(["/api/userbot", "/api/state", "/api/admin"], async (req, _res, next) => {
    try {
      const sid = getSessionFromReq(req);
      if (sid && !getAuthenticatedTelegramUser(sid)) {
        await getAuthenticatedTelegramUserAsync(sid);
      }
    } catch {
    }
    next();
  });
  registerUploadRoutes(app, process.cwd(), { verifySameOrigin });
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
        authMethod: "phone"
      });
    }
  });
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
          listCatalogItemsByBot(botId, ownerKey, 200)
        ]);
        if (fullBot) {
          const rawConfig = {
            ...fullBot.data,
            items: dbItems.map((i) => ({ ...i.data, id: i.id }))
          };
          const nextCfg = sanitizeConfig(rawConfig);
          if (nextCfg) {
            runtime.config = { ...nextCfg, username: runtime.tgBot.username || nextCfg.username };
            runtime.buttonMap = rebuildButtonMap(runtime.config);
            const encToken = await encryptSecret(runtime.token);
            await saveLiveSession({
              sessionKey: `bot:${botId}`,
              ownerSession: runtime.ownerSession,
              kind: "bot_meta",
              payload: {
                botId,
                ownerSession: runtime.ownerSession,
                encToken,
                mode: runtime.mode,
                paused: runtime.paused,
                maintenanceMessage: runtime.maintenanceMessage,
                menuButtonText: runtime.menuButtonText,
                config: runtime.config
              },
              updatedAtMs: Date.now()
            });
          }
        }
      } catch {
      }
    },
    onOrderCreated: async (order, botId) => {
      const runtime = activeBots.get(botId);
      await sendOrderToTelegramChat(order, {
        botToken: runtime?.token,
        chatIds: runtime?.config.adminIds || []
      }).catch(() => {
      });
    },
    onBotDeleted: async (botId) => {
      const runtime = activeBots.get(botId);
      if (runtime) {
        stopPolling(runtime);
        activeBots.delete(botId);
      }
      await deleteLiveSession(`bot:${botId}`).catch(() => {
      });
    }
  });
  const restorePersistedLiveBots = async () => {
    try {
      const sessions = await listLiveSessionsByKind("bot_meta", MAX_ACTIVE_BOTS);
      let restored = 0;
      for (const s of sessions) {
        const botId = String(s.payload?.botId || "").trim();
        if (!botId || !BOT_ID_REGEX.test(botId) || activeBots.has(botId)) continue;
        const encToken = typeof s.payload?.encToken === "string" ? s.payload.encToken : "";
        if (!encToken) continue;
        const token = await decryptSecret(encToken);
        if (!TOKEN_REGEX3.test(token)) continue;
        const config = sanitizeConfig(s.payload?.config);
        if (!config) continue;
        try {
          const me = await tgCall(token, "getMe");
          if (!me.ok || !me.result || typeof me.result !== "object") continue;
          const tgBot = me.result;
          const runtime = {
            botId,
            ownerSession: String(s.payload?.ownerSession || s.ownerSession || ""),
            token,
            tgBot,
            mode: "polling",
            webhookSecret: crypto7.randomBytes(24).toString("hex"),
            paused: Boolean(s.payload?.paused),
            maintenanceMessage: String(
              s.payload?.maintenanceMessage || "\u{1F6E0} Bot hozir texnik tanaffusda. Tez orada qayta ishga tushadi!"
            ),
            menuButtonText: String(s.payload?.menuButtonText || "Mini Ilova"),
            config: { ...config, username: tgBot.username || config.username },
            buttonMap: rebuildButtonMap(config),
            carts: /* @__PURE__ */ new Map(),
            phones: /* @__PURE__ */ new Map(),
            promos: /* @__PURE__ */ new Map(),
            subscribers: /* @__PURE__ */ new Set(),
            subscriberProfiles: /* @__PURE__ */ new Map(),
            orders: [],
            startedAtMs: Date.now(),
            lastUpdateAtMs: 0,
            lastError: "",
            updateCount: 0,
            pollingOffset: 0,
            pollingActive: false,
            abortController: null
          };
          activeBots.set(botId, runtime);
          await tgCall(token, "deleteWebhook", { drop_pending_updates: false }).catch(() => {
          });
          startPollingLoop(runtime);
          restored += 1;
        } catch {
        }
      }
      if (restored > 0) {
        console.log(`BotUsta: Restored ${restored} persisted live Telegram bot(s).`);
      }
    } catch {
    }
  };
  await initDatabase();
  void startOfficialBot();
  void restorePersistedLiveBots();
  void restorePersistedUserbots();
  const isProd = process.env.NODE_ENV === "production";
  const distCandidates = [
    path3.resolve(__dirname, "dist"),
    path3.resolve(__dirname, "..", "dist"),
    path3.resolve(process.cwd(), "dist")
  ];
  const distDir = distCandidates.find((p) => fs3.existsSync(path3.join(p, "index.html"))) || distCandidates[0];
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else if (fs3.existsSync(distDir)) {
    app.use(express2.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ ok: false, error: "API manzili topilmadi." });
        return;
      }
      res.sendFile(path3.join(distDir, "index.html"));
    });
  }
  app.use((err, req, res, next) => {
    if (!req.path.startsWith("/api/")) return next(err);
    const status = err?.status || (err?.type === "entity.too.large" ? 413 : 400);
    const msg = status === 413 ? "Yuborilgan fayl hajmi juda katta." : status === 400 ? "So\u2018rov ma\u2019lumoti noto\u2018g\u2018ri formatda." : "Serverda vaqtinchalik xatolik yuz berdi.";
    res.status(status).json({ ok: false, error: msg });
  });
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`BotUsta server listening on http://0.0.0.0:${PORT}`);
  });
  const handleShutdown = () => {
    try {
      flushDiskSnapshotSync();
    } catch {
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  };
  process.once("SIGTERM", handleShutdown);
  process.once("SIGINT", handleShutdown);
}
void createApp();
