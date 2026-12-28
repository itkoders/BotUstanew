import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  getDbHealth,
  getOrderStatusEmoji,
  getOrderStatusLabel,
  listStoredBots,
  listStoredOrders,
  listSubscribers,
  normalizeOrderStatus,
  updateOrderStatus,
  upsertSubscriber,
  type OrderStatus,
  type StoredOrderRecord,
} from './db';
import {
  getAdminChatIds,
  getOfficialForceSubConfig,
  isAdminTelegramId,
  normalizeChannelEntry,
  OWNER_GROWTH_IDEAS,
  setOfficialForceSubConfig,
} from './admin';
import { confirmBotLoginToken } from './telegramAuth';

const TOKEN_REGEX = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;

function scrub(raw: string): string {
  return String(raw || '').replace(/\d{6,12}:[A-Za-z0-9_-]{25,}/g, '[REDACTED]');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function escapeMd(raw: string): string {
  return String(raw || '').replace(/([_*`\[])/g, '\\$1');
}

function isSafeHttpsUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatMoney(amount: number, currency: string): string {
  const num = Number(amount) || 0;
  if (currency === 'USD') return `$${num.toLocaleString('en-US')}`;
  return `${Math.round(num).toLocaleString('uz-UZ')} so‘m`;
}

function getAppUrl(): string {
  return String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
}

function getOfficialToken(): string {
  const tok = String(process.env.BOTUSTA_BOT_TOKEN || '').trim();
  return TOKEN_REGEX.test(tok) ? tok : '';
}

async function officialTgCall(
  token: string,
  method: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ ok: boolean; result?: unknown; description?: string; error_code?: number }> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const json = (await res.json().catch(() => ({ ok: false, description: 'Invalid JSON' }))) as {
    ok: boolean;
    result?: unknown;
    description?: string;
    error_code?: number;
  };
  return json;
}

async function officialTgCallWithRetry(
  token: string,
  method: string,
  body?: Record<string, unknown>,
  attempts = 5,
): Promise<{ ok: boolean; result?: unknown; description?: string; error_code?: number }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await officialTgCall(token, method, body);
    } catch (err) {
      lastError = err;
      if (attempt + 1 < attempts) {
        const delayMs = Math.min(1000 * (2 ** attempt), 10000);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Telegram API bilan aloqa o‘rnatilmadi.');
}

export function buildOrderCardText(order: StoredOrderRecord): string {
  const stEmoji = getOrderStatusEmoji(order.status);
  const stLabel = getOrderStatusLabel(order.status);
  const srcLabel =
    order.source === 'miniapp'
      ? 'Mini Ilova'
      : order.source === 'api'
        ? 'BotUsta API'
        : 'Telegram Bot';
  const lines = [
    `${stEmoji} *Buyurtma ${order.orderNumber}* — _${stLabel}_`,
    `🤖 Bot: *${order.botName || order.botId}* (${srcLabel})`,
    `👤 Mijoz: ${order.customerName}${order.customerUsername ? ` (${order.customerUsername})` : ''}`,
    `📞 Telefon: ${order.customerPhone || 'ko‘rsatilmagan'}`,
    `📦 Tarkibi: ${order.itemsSummary || '—'}`,
  ];
  if (order.discount > 0 && order.promoCode) {
    lines.push(`🎁 Promokod (${order.promoCode}): -${formatMoney(order.discount, order.currency)}`);
  }
  lines.push(`💳 To‘lov: ${order.paymentMethod.toUpperCase()}`);
  lines.push(`💰 *Jami: ${formatMoney(order.total, order.currency)}*`);
  return lines.join('\n');
}

export function buildOrderActionMarkup(order: StoredOrderRecord) {
  const ref = order.orderNumber.slice(0, 24);
  if (order.status === 'done' || order.status === 'cancelled') {
    return {
      inline_keyboard: [
        [
          {
            text: order.status === 'done' ? '🎉 Yakunlangan' : '❌ Bekor qilingan',
            callback_data: `ord:info:${ref}`,
          },
        ],
      ],
    };
  }
  return {
    inline_keyboard: [
      [
        { text: '✅ Tasdiqlash', callback_data: `ord:confirmed:${ref}` },
        { text: '🚚 Yetkazishda', callback_data: `ord:shipping:${ref}` },
      ],
      [
        { text: '🎉 Yakunlash', callback_data: `ord:done:${ref}` },
        { text: '❌ Bekor qilish', callback_data: `ord:cancelled:${ref}` },
      ],
    ],
  };
}

export async function sendOrderToTelegramChat(
  order: StoredOrderRecord,
  options?: {
    botToken?: string;
    chatIds?: number[];
  },
): Promise<{ sent: number; failed: number }> {
  const officialTok = getOfficialToken();
  const primaryTok = options?.botToken && TOKEN_REGEX.test(options.botToken) ? options.botToken : '';
  const token = primaryTok || officialTok;
  if (!token) return { sent: 0, failed: 0 };

  const targetSet = new Set<number>();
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
      const payload = { chat_id: chatId, text, parse_mode: 'Markdown', reply_markup };
      let res = await officialTgCall(token, 'sendMessage', payload);
      if (!res.ok) {
        const plain = { chat_id: chatId, text: text.replace(/[*_]/g, ''), reply_markup };
        res = await officialTgCall(token, 'sendMessage', plain);
      }
      if (!res.ok && primaryTok && officialTok && officialTok !== primaryTok) {
        res = await officialTgCall(officialTok, 'sendMessage', payload);
      }
      if (res.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}

export async function handleOrderStatusCallback(params: {
  token: string;
  callbackId: string;
  chatId: number;
  messageId: number;
  fromUserId: number;
  data: string;
  allowedAdminIds: number[];
  botIdScope?: string;
}): Promise<boolean> {
  if (!params.data.startsWith('ord:')) return false;
  const parts = params.data.split(':');
  const action = parts[1] || '';
  const orderRef = parts.slice(2).join(':').trim();

  if (action === 'info') {
    await officialTgCall(params.token, 'answerCallbackQuery', {
      callback_query_id: params.callbackId,
      text: 'Bu buyurtma allaqachon yakunlangan.',
    });
    return true;
  }

  const allowedSet = new Set<number>([...params.allowedAdminIds, ...getAdminChatIds()]);
  if (allowedSet.size > 0 && !allowedSet.has(params.fromUserId)) {
    await officialTgCall(params.token, 'answerCallbackQuery', {
      callback_query_id: params.callbackId,
      text: 'Faqat bot egasi/admin holatni o‘zgartira oladi.',
      show_alert: true,
    });
    return true;
  }

  const nextStatus = normalizeOrderStatus(action) as OrderStatus;
  const updated = await updateOrderStatus(orderRef, nextStatus, {
    botId: params.botIdScope,
  });

  if (!updated) {
    await officialTgCall(params.token, 'answerCallbackQuery', {
      callback_query_id: params.callbackId,
      text: `Buyurtma (${orderRef}) bazadan topilmadi.`,
      show_alert: true,
    });
    return true;
  }

  const text = buildOrderCardText(updated);
  const reply_markup = buildOrderActionMarkup(updated);
  const editRes = await officialTgCall(params.token, 'editMessageText', {
    chat_id: params.chatId,
    message_id: params.messageId,
    text,
    parse_mode: 'Markdown',
    reply_markup,
  });
  if (!editRes.ok) {
    await officialTgCall(params.token, 'editMessageText', {
      chat_id: params.chatId,
      message_id: params.messageId,
      text: text.replace(/[*_]/g, ''),
      reply_markup,
    });
  }

  await officialTgCall(params.token, 'answerCallbackQuery', {
    callback_query_id: params.callbackId,
    text: `${getOrderStatusEmoji(updated.status)} ${getOrderStatusLabel(updated.status)}!`,
  });
  return true;
}

function buildMiniAppMarkup(extraRows: Array<Array<Record<string, unknown>>> = []) {
  const appUrl = getAppUrl();
  const rows: Array<Array<Record<string, unknown>>> = [];
  if (isSafeHttpsUrl(appUrl)) {
    rows.push([{ text: '🚀 BotUsta Mini Ilovani ochish', web_app: { url: appUrl } }]);
  }
  return { inline_keyboard: [...rows, ...extraRows] };
}

export function buildReplyKeyboard(_userId?: number) {
  // Remove the old persistent reply-keyboard panel; navigation stays in inline buttons and Mini App.
  return { remove_keyboard: true };
}

function buildMainMenuMarkup(userId?: number) {
  const extra: Array<Array<Record<string, unknown>>> = [
    [
      { text: '🤖 @BotFather siz yaratish', callback_data: 'bu:create' },
    ],
    [
      { text: '📦 42+ Shablon', callback_data: 'bu:shablon' },
      { text: '💡 G‘oya generator', callback_data: 'bu:goya_next:0' },
    ],
    [
      { text: '🕒 Jonli soat', callback_data: 'bu:soat' },
      { text: '💬 Avto-javob', callback_data: 'bu:avto' },
    ],
    [
      { text: '📢 Majburiy obuna', callback_data: 'bu:obuna' },
      { text: '🛍 Buyurtmalar', callback_data: 'bu:orders' },
    ],
    [
      { text: '✅ Ishga tushirish rejasi', callback_data: 'bu:checklist' },
    ],
  ];
  if (isAdminTelegramId(userId)) {
    extra.push([{ text: '👑 Admin Panel (Egasi)', callback_data: 'adm:home' }]);
  }
  return buildMiniAppMarkup(extra);
}

function buildOfficialForceSubMarkup(missingChannels: string[]) {
  const inline_keyboard: Array<Array<Record<string, unknown>>> = [];
  for (const ch of missingChannels) {
    const clean = ch.trim();
    if (!clean) continue;
    const url = isSafeHttpsUrl(clean)
      ? clean
      : `https://t.me/${clean.replace(/^@+/, '')}`;
    const label = /^-100\d+$/.test(clean) ? `📢 Yopiq kanal (${clean.slice(-4)})` : `📢 ${clean}`;
    inline_keyboard.push([{ text: label, url }]);
  }
  inline_keyboard.push([{ text: '✅ Obunani tekshirish', callback_data: 'bu:check_sub' }]);
  return { inline_keyboard };
}

async function getMissingOfficialSubChannels(
  token: string,
  userId: number,
): Promise<string[]> {
  if (isAdminTelegramId(userId)) return [];
  const cfg = await getOfficialForceSubConfig();
  if (!cfg.enabled || cfg.channels.length === 0) return [];
  const missing: string[] = [];
  for (const ch of cfg.channels) {
    const normalized = ch.trim();
    if (!normalized) continue;
    const isCheckable = normalized.startsWith('@') || /^-100\d+$/.test(normalized);
    if (!isCheckable) continue;
    try {
      const res = await officialTgCall(token, 'getChatMember', {
        chat_id: normalized,
        user_id: userId,
      });
      if (res.ok && res.result && typeof res.result === 'object') {
        const status = (res.result as { status?: string }).status;
        if (status === 'left' || status === 'kicked') {
          missing.push(normalized);
        }
      }
    } catch {
      // Skip unreachable channel so users are not permanently locked out if bot lacks admin yet
    }
  }
  return missing;
}

function buildAdminMenuMarkup(forceSubEnabled: boolean) {
  return buildMiniAppMarkup([
    [
      { text: '📊 Jonli statistika', callback_data: 'adm:stats' },
      { text: '🛍 Buyurtmalar', callback_data: 'adm:orders' },
    ],
    [
      { text: forceSubEnabled ? '📢 Majburiy: YOQIQ ✅' : '📢 Majburiy: O‘CHIQ', callback_data: 'adm:fsub' },
      { text: forceSubEnabled ? '⏸ O‘chirish' : '▶️ Yoqish', callback_data: 'adm:fsub_toggle' },
    ],
    [
      { text: '💡 Egasi g‘oyalari', callback_data: 'adm:ideas' },
      { text: '🏠 Asosiy menyu', callback_data: 'bu:home' },
    ],
  ]);
}

async function buildAdminPanelSummary(): Promise<{ text: string; enabled: boolean }> {
  const [dbHealth, fsub, bots, orders, subs] = await Promise.all([
    getDbHealth(),
    getOfficialForceSubConfig(),
    listStoredBots(undefined, 50),
    listStoredOrders({ limit: 50 }),
    listSubscribers('official', 500),
  ]);
  const newOrders = orders.filter((o) => o.status === 'new').length;
  const revenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const channelText = fsub.channels.length > 0 ? fsub.channels.map(escapeMd).join(', ') : 'Kiritilmagan';
  const text =
    `👑 *BotUsta Egasi — Admin Panel*\n\n` +
    `🗄 Baza: *${dbHealth.mode === 'postgres' ? 'Render PostgreSQL ✅' : 'Vaqtinchalik xotira'}*\n` +
    `🤖 Saqlangan botlar: *${bots.length}*\n` +
    `👥 Rasmiy bot obunachilari: *${subs.length}*\n` +
    `🛍 Jami buyurtmalar: *${dbHealth.counts.orders}* (Yangi: *${newOrders}*)\n` +
    `💰 Umumiy summa: *${formatMoney(revenue, 'UZS')}*\n` +
    `📢 Majburiy obuna: *${fsub.enabled ? 'YOQIQ ✅' : 'O‘CHIQ'}*\n` +
    `📎 Kanallar: ${channelText}\n\n` +
    `⚡️ *Tezkor buyruqlar:*\n` +
    `• \`/addch @kanal\` — majburiy kanal qo‘shish\n` +
    `• \`/delch @kanal\` — kanalni olib tashlash`;
  return { text, enabled: fsub.enabled };
}

export async function broadcastOfficialMessage(
  rawText: string,
): Promise<{ total: number; sent: number; failed: number }> {
  const token = getOfficialToken();
  const clean = String(rawText || '').trim().slice(0, 2000);
  if (!token || !clean) return { total: 0, sent: 0, failed: 0 };
  const subs = await listSubscribers('official', 500);
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    if (!Number.isFinite(s.telegramUserId) || s.telegramUserId === 0) continue;
    try {
      const res = await officialTgCall(token, 'sendMessage', {
        chat_id: s.telegramUserId,
        text: clean,
        reply_markup: buildMiniAppMarkup(),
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
      { text: '🛒 Savdo & Do‘kon', callback_data: 'cat:savdo' },
      { text: '🎬 Kino & Anime', callback_data: 'cat:kino' },
    ],
    [
      { text: '🎮 O‘yin & Donat', callback_data: 'cat:oyin' },
      { text: '🏆 Konkurs & Pul', callback_data: 'cat:konkurs' },
    ],
    [
      { text: '🚕 Xizmat & Kafe', callback_data: 'cat:xizmat' },
      { text: '🎓 Ta’lim & Test', callback_data: 'cat:talim' },
    ],
    [{ text: '🏠 Asosiy menyu', callback_data: 'bu:home' }],
  ]);
}

const TEMPLATE_CAT_REPLIES: Record<string, string> = {
  savdo:
    '🛒 *Savdo & Do‘kon shablonlari*\n\n' +
    '• Onlayn Do‘kon — rasm, savatcha, promokod, Click/Payme/Uzum\n' +
    '• Kiyim Brendi — o‘lcham tanlash, keshbek, yetkazib berish\n' +
    '• Gul Do‘koni — buketlar katalogi va tabrik matni\n' +
    '• Mebel Zakaz & Avto Salon — ariza qabul qilish + admin chatga tugmali xabar\n\n' +
    '💡 *Maslahat:* `SALOM10` promokodi va 300 000 so‘mdan bepul yetkazish o‘rtacha chekni 25–30% ga oshiradi!',
  kino:
    '🎬 *Kino, Anime & Drama shablonlari*\n\n' +
    '• Kino Bot — kod orqali film qidirish (101, 205...), HD/4K posterlar va VIP kanal\n' +
    '• Anime Bot — epizodlar, janr filtri va sevimlilar ro‘yxati\n' +
    '• Drama Bot — seriallar to‘plami va avtomatik majburiy obuna\n\n' +
    '💡 *Maslahat:* Bepul kinolarga majburiy obuna qo‘yib kanalni o‘stiring, yangi premyeralarni VIP obunaga ulang!',
  oyin:
    '🎮 *O‘yin & Donat shablonlari*\n\n' +
    '• Donat Shop — tezkor ID bo‘yicha donat buyurtmalari\n' +
    '• Free Fire Almaz — paketlar, narxlar va avtomatik chek\n' +
    '• PUBG UC — tezkor to‘ldirish va admin tasdiqlash tugmalari\n' +
    '• Mafia Bot — Klasik, Don & Komissar, Tungi Bo‘ri, Tezkor 5-daq raund, turnir va reyting!\n' +
    '• Reklamasiz Musiqa Bot — toza pleylist, top chart va uyqu taymeri',
  konkurs:
    '🏆 *Konkurs, Giveaway & Daromad shablonlari*\n\n' +
    '• Star Konkurs & Giveaway — homiy kanallarga majburiy obuna + g‘olib tanlash\n' +
    '• Pul Ishla & Konkurs Referal — do‘st taklif qilib bonus to‘plash\n' +
    '• Open Budget Bot — ovoz to‘plash va top reyting jadvali\n\n' +
    '💡 *Maslahat:* Har bir referalga kichik bonus berib, 3 kunda kanalingizni minglab obunachi bilan to‘ldirasiz!',
  xizmat:
    '🚕 *Xizmat, Kafe & Navbat shablonlari*\n\n' +
    '• Restoran & Kafe Menu — jonli savatcha va tez buyurtma\n' +
    '• Taxi Bot — marshrut tanlash va haydovchi chatiga buyurtma\n' +
    '• Sartarosh Navbat, Go‘zallik Saloni & Stomatologiya — sana/soat bron qilish\n' +
    '• Aloqa Boti — mijoz savollarini bir joyda qabul qilish',
  talim:
    '🎓 *Ta’lim & Test shablonlari*\n\n' +
    '• Onlayn Kurs — darslar katalogi, to‘lov va yopiq guruhga kirish\n' +
    '• O‘quv Markazi — kursga yozilish va filial tanlash\n' +
    '• Viktorina & Milliy Sertifikat Bot — jonli test, ball va natija tahlili',
};

export const OFFICIAL_IDEAS: string[] = [
  '🚀 *G‘oya #1: Kino bot + Majburiy obuna + VIP*\nHar bir film kodiga 2 ta homiy kanal obunasi qo‘ying. Premyera kinolarni esa oyiga 25 000 so‘mlik VIP obunaga ulang.',
  '🛒 *G‘oya #2: Instagram do‘konni botga ko‘chirish*\nDirect da qo‘lda javob bergandan ko‘ra, barcha mahsulotlarni rasm va narxi bilan Mini Ilovaga joylang — buyurtmalar tugmali chek bo‘lib chatga keladi.',
  '🕒 *G‘oya #3: Jonli soat + Avto-Javob dueti*\nIsm yoniga soat va Bio ga chegirma matni qo‘ying. Siz band bo‘lganingizda Avto-Javob mijozni darhol bot katalogiga yo‘naltiradi.',
  '🎁 *G‘oya #4: Referal konkurs bilan tez o‘sish*\n«3 ta do‘stingizni taklif qiling — 15 000 so‘m bonus yoki promokod oling» tizimi reklamasiz yangi mijoz olib keladi.',
  '✂️ *G‘oya #5: Sartarosh / Salon uchun navbat boti*\nMijozlar telefon qilmasdan o‘zlari qulay soatni bron qiladi. Kechki band soatlar soni keskin kamayadi.',
  '🍔 *G‘oya #6: Bepul yetkazish chegarasi*\nBuyurtmani 300 000 so‘mdan bepul yetkazish qilib qo‘ying — mijozlar qo‘shimcha mahsulot qo‘shib o‘rtacha chekni 25–30% oshiradi.',
  '🎮 *G‘oya #7: PUBG UC / Almaz avto-zakaz*\nMijoz o‘yin ID sini va paketni Mini Ilovada tanlaydi, sizga Telegram chatga Tayyor/Yakunlash tugmali buyurtma tushadi.',
  '📚 *G‘oya #8: Test boti orqali kurs sotish*\nBepul 10 ta sinov testini bering, oxirida esa «To‘liq kursga 10% chegirma: SALOM10» deb taklif qiling.',
  '🔔 *G‘oya #9: Tashlab ketilgan savatcha*\nBot foydalanuvchilariga haftada 1 marta foydali aksiya yoki yangi kelgan mahsulot haqida qisqa xabar yuboring.',
  '📢 *G‘oya #10: Bitta akkaunt — 3 ta bot tarmog‘i*\nAsosiy do‘kon boti + yordamchi aloqa boti + konkurs botini ochib, hammasiga bitta kanalingizni majburiy obuna qiling!',
];

export function pickIdeaByIndex(idx: number): { index: number; text: string } {
  const safe = ((Math.floor(Number(idx) || 0) % OFFICIAL_IDEAS.length) + OFFICIAL_IDEAS.length) % OFFICIAL_IDEAS.length;
  return { index: safe, text: OFFICIAL_IDEAS[safe] };
}

const SECTION_REPLIES: Record<string, string> = {
  create:
    '🤖 *@BotFather ga kirmasdan bot yaratish (YANGI)*\n\n' +
    'Endi `@BotFather` ga kirib buyruq yozib yurish shart emas!\n' +
    '1. Mini Ilovada *+ Yangi bot* yoki shablon ustida *Yaratish* ni bosing.\n' +
    '2. **@BotFather siz** bo‘limini tanlang.\n' +
    '3. Telegram akkauntingizni 1 marta ulagan bo‘lsangiz — *Avtomatik yaratish* tugmasini bosing.\n' +
    '4. 3–6 soniyada yangi bot, tavsif, bio va token avtomatik yaratilib, darhol ishga tushadi!\n\n' +
    '💡 Agar tokeningiz tayyor bo‘lsa, *Token bilan* bo‘limiga joylab ham ulashingiz mumkin.',
  soat:
    '🕒 *Shaxsiy profilga Jonli Soat (1 qadam)*\n\n' +
    'Mini Ilovada *Xizmat → Jonli soat & Profil* bo‘limiga kiring:\n' +
    '1. 18+ tayyor soat shablonlaridan birini tanlang.\n' +
    '2. Telefon raqamingiz va kelgan SMS/Telegram kodni kiriting.\n' +
    '3. Soat va Avto-Bio har daqiqa avtomatik yangilanadi!\n\n' +
    '⚡️ Shriftlar: Qalin, Mono, Future, Keng, Doira, Yuqori va boshqalar.',
  avto:
    '💬 *Shaxsiy profilga Avto-Javob*\n\n' +
    'Siz band, safarda yoki uxlayotganingizda DM ga yozganlarga avtomatik chiroyli javob beradi:\n' +
    '• Kalit so‘zli aqlli javoblar (*narx, manzil, dostavka, kurs*).\n' +
    '• Ish vaqtidan tashqari rejim (masalan: 19:00–09:00).\n' +
    '• Spamdan himoya (har bir mijozga 15 daq – 24 soat oraliq).\n' +
    '• 12+ tayyor professional avto-javob shablonlari va g‘oyalar!',
  shablon:
    '📦 *42+ Tayyor Professional Bot Shablonlari*\n\n' +
    'Har bir shablon o‘zining jonli **Mini Ilovasi**, tayyor katalogi, buyurtma tizimi va **Majburiy obuna** sozlamasi bilan keladi!\n\n' +
    'Yangi: **Reklamasiz Musiqa Bot** va yangilangan **Mafia O‘yinlar Boti**!\n\n' +
    'Quyidagi bo‘limlardan birini tanlang:',
  obuna:
    '📢 *Majburiy obuna (Force-Subscribe)*\n\n' +
    'Shablondan bot yaratish paytidayoq yoki bot ichida *Obuna / Marketing* bo‘limidan yoqing:\n' +
    '1. Botingizni kanalingizga *Admin* qilib qo‘shing.\n' +
    '2. `@kanal_username` yoki yopiq kanal `-100...` ID sini kiriting.\n' +
    '3. Bot har bir foydalanuvchini *real vaqtda* tekshiradi va faqat obuna bo‘lmagan kanallarni tugma qilib ko‘rsatadi!',
  checklist:
    '✅ *Botni 5 daqiqada ishga tushirish cheklisti*\n\n' +
    '1️⃣ Mos shablonni tanlang va Mini Ilovasini ko‘rib chiqing.\n' +
    '2️⃣ Bot nomi, `@username` va **Majburiy obuna** kanalini kiriting.\n' +
    '3️⃣ **@BotFather siz** 1 bosishda bot yaratib ulang.\n' +
    '4️⃣ Katalogga 3–5 ta rasm, narx va `SALOM10` promokod qo‘shing.\n' +
    '5️⃣ Telegram kanalingizda havolani e’lon qiling — buyurtmalar shu chatda keladi!',
  help:
    'ℹ️ *BotUsta Yordam & Buyruqlar*\n\n' +
    '/start — Asosiy menyu va Mini Ilova\n' +
    '/yaratish — @BotFather siz bot yaratish\n' +
    '/shablonlar — 41+ tayyor bot shablonlari\n' +
    '/soat — Jonli soat va Avto-Bio\n' +
    '/avtojavob — Shaxsiy profilga Avto-Javob\n' +
    '/majburiy — Majburiy obuna sozlash\n' +
    '/goyalar — G‘oyalar generatori\n' +
    '/checklist — Ishga tushirish rejasi\n' +
    '/buyurtmalar — Oxirgi buyurtmalar (admin)\n' +
    '/admin — BotUsta egasi paneli (ADMIN_CHAT_ID)\n' +
    '/help — Ushbu qo‘llanma',
};

export function getSmartOfficialReply(rawText: string): {
  text: string;
  markupKey: 'main' | 'categories' | 'idea' | 'none';
} | null {
  const low = rawText.toLowerCase();
  if (/bot\s*yarat|yaratish|botfather|newbot|token/.test(low)) {
    return { text: SECTION_REPLIES.create, markupKey: 'main' };
  }
  if (/salom|assalom|privet|hello|hi\b/.test(low)) {
    return {
      text:
        'Va alaykum assalom! 👋 *BotUsta* rasmiy botiga xush kelibsiz.\n\n' +
        '• **@BotFather siz** 1 bosishda bot yaratish\n' +
        '• **41+ shablon** (har biri o‘z Mini Ilovasi bilan)\n' +
        '• **Majburiy obuna**, **Jonli soat** va **Avto-javob**\n\n' +
        'Pastdagi menyudan kerakli bo‘limni tanlang!',
      markupKey: 'main',
    };
  }
  if (/cheklist|checklist|reja|qadam|boshlash/.test(low)) {
    return { text: SECTION_REPLIES.checklist, markupKey: 'main' };
  }
  if (/soat|vaqt|bio|online|onlayn/.test(low)) {
    return { text: SECTION_REPLIES.soat, markupKey: 'main' };
  }
  if (/avto|javob|band|offline/.test(low)) {
    return { text: SECTION_REPLIES.avto, markupKey: 'main' };
  }
  if (/kino|anime|drama|serial/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.kino, markupKey: 'categories' };
  }
  if (/almaz|pubg|uc|donat|mafia|o['‘`]?yin/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.oyin, markupKey: 'categories' };
  }
  if (/konkurs|giveaway|stars|open\s*budget|pul\s*ishla/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.konkurs, markupKey: 'categories' };
  }
  if (/do['‘`]?kon|savdo|kiyim|gul|mebel|market/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.savdo, markupKey: 'categories' };
  }
  if (/taxi|kafe|restoran|menu|sartarosh|salon|stomatolog/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.xizmat, markupKey: 'categories' };
  }
  if (/kurs|o['‘`]?quv|test|sertifikat|viktorina/.test(low)) {
    return { text: TEMPLATE_CAT_REPLIES.talim, markupKey: 'categories' };
  }
  if (/shablon|bot|mini\s*app|mini\s*ilova/.test(low)) {
    return { text: SECTION_REPLIES.shablon, markupKey: 'categories' };
  }
  if (/obuna|kanal|majburiy|force/.test(low)) {
    return { text: SECTION_REPLIES.obuna, markupKey: 'main' };
  }
  if (/g['‘`]?oya|idea|maslahat|daromad|sotuv/.test(low)) {
    const idea = pickIdeaByIndex(Math.floor(Math.random() * OFFICIAL_IDEAS.length));
    return { text: idea.text, markupKey: 'idea' };
  }
  if (/buyurtma|zakaz|order|narx|to['‘`]?lov/.test(low)) {
    return {
      text:
        '🛍 *Buyurtmalar va Narxlar*\n\n' +
        'BotUsta da shablonlardan bot yaratib, *katalog, rasm, narx, promokod va buyurtmalarni* bepul boshqarasiz. ' +
        'Mijozlar bergan buyurtmalar shu yerning o‘zida — Telegram chatingizga *Tasdiqlash / Yetkazishda / Yakunlash* tugmalari bilan keladi!\n\n' +
        'Admin bo‘lsangiz `/buyurtmalar` buyrug‘ini yuboring.',
      markupKey: 'main',
    };
  }
  if (/yordam|help|qanday|ulash|render|xato|muammo/.test(low)) {
    return { text: SECTION_REPLIES.help, markupKey: 'main' };
  }
  return null;
}

async function sendOrEditMenu(
  token: string,
  chatId: number,
  messageId: number | null,
  text: string,
  reply_markup: Record<string, unknown>,
) {
  if (messageId) {
    const edited = await officialTgCall(token, 'editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'Markdown',
      reply_markup,
    });
    if (edited.ok) return;
  }
  await officialTgCall(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'Markdown',
    reply_markup,
  });
}

async function sendOrdersList(token: string, chatId: number, fromUserId: number) {
  const admins = getAdminChatIds();
  if (admins.length > 0 && !admins.includes(fromUserId)) {
    await officialTgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: '🔒 Oxirgi buyurtmalarni faqat admin (`ADMIN_CHAT_ID`) ko‘ra oladi.',
      parse_mode: 'Markdown',
    });
    return;
  }

  const [orders, dbHealth] = await Promise.all([
    listStoredOrders({ limit: 8 }),
    getDbHealth(),
  ]);

  if (orders.length === 0) {
    await officialTgCall(token, 'sendMessage', {
      chat_id: chatId,
      text:
        `📭 *Hozircha buyurtmalar yo‘q.*\n\n` +
        `Baza holati: *${dbHealth.mode === 'postgres' ? 'Render PostgreSQL ✅' : 'Vaqtinchalik xotira'}*\n` +
        `Shablondan yaratilgan botlardan buyurtma kelishi bilan bu yerda tugmali xabar bo‘lib tushadi!`,
      parse_mode: 'Markdown',
      reply_markup: buildMainMenuMarkup(),
    });
    return;
  }

  const summary = orders
    .map((o) => {
      const em = getOrderStatusEmoji(o.status);
      const st = getOrderStatusLabel(o.status);
      return `${em} *${o.orderNumber}* · ${o.botName || o.botId}\n   ${o.customerName} — *${formatMoney(o.total, o.currency)}* (${st})`;
    })
    .join('\n\n');

  await officialTgCall(token, 'sendMessage', {
    chat_id: chatId,
    text: `🛍 *Oxirgi ${orders.length} ta buyurtma:*\n\n${summary}`,
    parse_mode: 'Markdown',
    reply_markup: buildMiniAppMarkup([[{ text: '🏠 Asosiy menyu', callback_data: 'bu:home' }]]),
  });
}

let officialRunning = false;
let officialAbort: AbortController | null = null;
let officialUsername = '';
let officialMode: 'off' | 'webhook' | 'polling' = 'off';
let officialWebhookSecret = '';
let officialOffset = 0;
let officialStarting = false;
let officialRetryTimer: ReturnType<typeof setTimeout> | null = null;

export function getOfficialBotUsername(): string {
  return officialUsername;
}

export function getOfficialBotStatus() {
  return {
    configured: Boolean(getOfficialToken()),
    running: officialRunning,
    mode: officialMode,
    username: officialUsername,
  };
}

async function processOfficialUpdate(token: string, update: Record<string, unknown>) {
  try {
    const cb = update.callback_query as
      | {
          id: string;
          from: { id: number; first_name?: string };
          message?: { message_id: number; chat: { id: number } };
          data?: string;
        }
      | undefined;

    if (cb && cb.message) {
      const data = cb.data || '';
      const chatId = cb.message.chat.id;
      const msgId = cb.message.message_id;

      if (data.startsWith('ord:')) {
        await handleOrderStatusCallback({
          token,
          callbackId: cb.id,
          chatId,
          messageId: msgId,
          fromUserId: cb.from.id,
          data,
          allowedAdminIds: getAdminChatIds(),
        });
        return;
      }

      if (data === 'bu:check_sub') {
        const missing = await getMissingOfficialSubChannels(token, cb.from.id);
        if (missing.length > 0) {
          await officialTgCall(token, 'answerCallbackQuery', {
            callback_query_id: cb.id,
            text: `Hali obuna bo‘lmadingiz: ${missing.slice(0, 2).join(', ')}`,
            show_alert: true,
          });
          await officialTgCall(token, 'editMessageReplyMarkup', {
            chat_id: chatId,
            message_id: msgId,
            reply_markup: buildOfficialForceSubMarkup(missing),
          }).catch(() => {});
          return;
        }
        await officialTgCall(token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: 'Obuna tasdiqlandi! Xush kelibsiz ✅',
        });
        await sendOrEditMenu(
          token,
          chatId,
          msgId,
          `✅ *Obuna tasdiqlandi!*\n\nEndi BotUsta ning barcha imkoniyatlaridan foydalanishingiz mumkin:`,
          buildMainMenuMarkup(cb.from.id),
        );
        return;
      }

      if (data.startsWith('adm:')) {
        if (!isAdminTelegramId(cb.from.id)) {
          await officialTgCall(token, 'answerCallbackQuery', {
            callback_query_id: cb.id,
            text: 'Bu panel faqat BotUsta egasiga ochiq.',
            show_alert: true,
          });
          return;
        }
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        if (data === 'adm:orders') {
          await sendOrdersList(token, chatId, cb.from.id);
          return;
        }
        if (data === 'adm:fsub_toggle') {
          const curr = await getOfficialForceSubConfig();
          if (!curr.enabled && curr.channels.length === 0) {
            await sendOrEditMenu(
              token,
              chatId,
              msgId,
              '⚠️ Avval kanal qo‘shing: `/addch @kanal_username`\nKeyin majburiy obunani yoqishingiz mumkin.',
              buildAdminMenuMarkup(false),
            );
            return;
          }
          await setOfficialForceSubConfig({ enabled: !curr.enabled });
          const panel = await buildAdminPanelSummary();
          await sendOrEditMenu(token, chatId, msgId, panel.text, buildAdminMenuMarkup(panel.enabled));
          return;
        }
        if (data === 'adm:fsub') {
          const fsub = await getOfficialForceSubConfig();
          const list = fsub.channels.length > 0
            ? fsub.channels.map((c, i) => `${i + 1}. \`${c}\``).join('\n')
            : 'Hozircha kanal qo‘shilmagan.';
          await sendOrEditMenu(
            token,
            chatId,
            msgId,
            `📢 *Rasmiy bot majburiy obunasi*\n\nHolati: *${fsub.enabled ? 'YOQIQ ✅' : 'O‘CHIQ'}*\n\n${list}\n\n` +
              `➕ Qo‘shish: \`/addch @kanal\`\n➖ O‘chirish: \`/delch @kanal\``,
            buildAdminMenuMarkup(fsub.enabled),
          );
          return;
        }
        if (data === 'adm:ideas') {
          const ideasText = OWNER_GROWTH_IDEAS.map((i, idx) => `${idx + 1}. *${i.title}*\n   ${i.body}`).join('\n\n');
          await sendOrEditMenu(
            token,
            chatId,
            msgId,
            `💡 *BotUsta Egasi uchun g‘oyalar:*\n\n${ideasText}`,
            buildAdminMenuMarkup((await getOfficialForceSubConfig()).enabled),
          );
          return;
        }
        const panel = await buildAdminPanelSummary();
        await sendOrEditMenu(token, chatId, msgId, panel.text, buildAdminMenuMarkup(panel.enabled));
        return;
      }

      if (data === 'bu:orders') {
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        await sendOrdersList(token, chatId, cb.from.id);
        return;
      }

      if (data === 'bu:home') {
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        await sendOrEditMenu(
          token,
          chatId,
          msgId,
          `🤖 *BotUsta — Telegram Bot & Mini App Konstruktor*\n\n` +
            `• *42+* tayyor shablon (har biri o‘z Mini Ilovasi bilan)\n` +
            `• *@BotFather siz* 1 bosishda bot yaratish\n` +
            `• Jonli soat, avto-javob, majburiy obuna va chatda buyurtmalar!`,
          buildMainMenuMarkup(cb.from.id),
        );
        return;
      }

      if (data === 'bu:shablon') {
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        await sendOrEditMenu(token, chatId, msgId, SECTION_REPLIES.shablon, buildTemplateCategoriesMarkup());
        return;
      }

      if (data.startsWith('cat:')) {
        const catKey = data.slice(4);
        const catReply = TEMPLATE_CAT_REPLIES[catKey];
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        if (catReply) {
          await sendOrEditMenu(token, chatId, msgId, catReply, buildTemplateCategoriesMarkup());
        }
        return;
      }

      if (data.startsWith('bu:goya_next:')) {
        const nextIdx = Number(data.slice('bu:goya_next:'.length)) || 0;
        const idea = pickIdeaByIndex(nextIdx);
        await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
        await sendOrEditMenu(
          token,
          chatId,
          msgId,
          idea.text,
          buildMiniAppMarkup([
            [
              { text: `💡 Yana g‘oya (${idea.index + 1}/${OFFICIAL_IDEAS.length})`, callback_data: `bu:goya_next:${idea.index + 1}` },
            ],
            [
              { text: '🤖 Bot yaratish', callback_data: 'bu:create' },
              { text: '🏠 Menyu', callback_data: 'bu:home' },
            ],
          ]),
        );
        return;
      }

      const sectionKey = data.startsWith('bu:') ? data.slice(3) : '';
      const reply = SECTION_REPLIES[sectionKey];
      await officialTgCall(token, 'answerCallbackQuery', { callback_query_id: cb.id });
      if (reply) {
        await sendOrEditMenu(
          token,
          chatId,
          msgId,
          reply,
          buildMiniAppMarkup([
            [
              { text: '📦 Shablonlar', callback_data: 'bu:shablon' },
              { text: '🏠 Menyu', callback_data: 'bu:home' },
            ],
          ]),
        );
      }
      return;
    }

    const msg = update.message as
      | {
          chat: { id: number };
          from?: { id: number; first_name?: string; last_name?: string; username?: string };
          text?: string;
        }
      | undefined;
    if (!msg || !msg.from || !msg.text) return;

    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const safeFirst = escapeMd(msg.from.first_name || 'Do‘st');
    const raw = msg.text.trim();
    const cmdParts = raw.split(/\s+/);
    const cmd = raw.startsWith('/') ? cmdParts[0].slice(1).split('@')[0].toLowerCase() : '';
    const startArg = cmd === 'start' && cmdParts[1] ? cmdParts[1].trim() : '';

    void upsertSubscriber({
      botId: 'official',
      telegramUserId: userId,
      firstName: msg.from.first_name || 'Do‘st',
      username: msg.from.username ? `@${msg.from.username}` : '',
      lastSeenAtMs: Date.now(),
      messageCount: 1,
    }).catch(() => {});

    // Always allow verified 1-tap login deep-link first
    if (cmd === 'start' && startArg.startsWith('login_')) {
      const loginToken = startArg.slice('login_'.length).trim();
      const confirmed = confirmBotLoginToken(loginToken, {
        id: userId,
        firstName: msg.from.first_name,
        lastName: msg.from.last_name,
        username: msg.from.username,
      });
      if (confirmed.ok) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text:
            `✅ *Kirish tasdiqlandi!*\n\n` +
            `Salom, *${escapeMd(confirmed.user.firstName)}*! BotUsta ilovasiga qaytishingiz mumkin — Telegram akkauntingiz xavfsiz ulandi.\n` +
            `Tasdiqlash kodi: \`${confirmed.code}\``,
          parse_mode: 'Markdown',
          reply_markup: buildReplyKeyboard(userId),
        });
      } else {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: `⚠️ *Kirish tasdiqlanmadi:* ${escapeMd('error' in confirmed ? confirmed.error : 'Noma’lum xatolik')}\n\nBotUsta ilovasida qaytadan «Telegram orqali kirish» tugmasini bosing.`,
          parse_mode: 'Markdown',
        });
      }
      return;
    }

    // Owner-only Admin commands (ADMIN_CHAT_ID)
    if (cmd === 'admin' || raw === '👑 Admin Panel') {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: '🔒 Admin panel faqat BotUsta egasiga (`ADMIN_CHAT_ID`) ochiq.',
          parse_mode: 'Markdown',
        });
        return;
      }
      const panel = await buildAdminPanelSummary();
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: panel.text,
        parse_mode: 'Markdown',
        reply_markup: buildAdminMenuMarkup(panel.enabled),
      });
      return;
    }

    if (cmd === 'addch') {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: '🔒 Faqat BotUsta egasi majburiy kanal qo‘sha oladi.',
        });
        return;
      }
      const ch = normalizeChannelEntry(cmdParts[1] || '');
      if (!ch) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: 'Foydalanish: `/addch @kanal_username` yoki `/addch -1001234567890`',
          parse_mode: 'Markdown',
        });
        return;
      }
      const curr = await getOfficialForceSubConfig();
      const updated = await setOfficialForceSubConfig({
        enabled: true,
        channels: [...curr.channels, ch],
      });
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: `✅ Kanal qo‘shildi: \`${ch}\`\nJami kanallar: ${updated.channels.map((c) => `\`${c}\``).join(', ')}\n\nEslatma: botni shu kanalga *Admin* qilib qo‘shing!`,
        parse_mode: 'Markdown',
        reply_markup: buildAdminMenuMarkup(updated.enabled),
      });
      return;
    }

    if (cmd === 'delch') {
      if (!isAdminTelegramId(userId)) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: '🔒 Faqat BotUsta egasi majburiy kanalni o‘chira oladi.',
        });
        return;
      }
      const target = normalizeChannelEntry(cmdParts[1] || '').toLowerCase();
      if (!target) {
        await officialTgCall(token, 'sendMessage', {
          chat_id: chatId,
          text: 'Foydalanish: `/delch @kanal_username`',
          parse_mode: 'Markdown',
        });
        return;
      }
      const curr = await getOfficialForceSubConfig();
      const remaining = curr.channels.filter((c) => c.toLowerCase() !== target);
      const updated = await setOfficialForceSubConfig({
        enabled: remaining.length > 0 ? curr.enabled : false,
        channels: remaining,
      });
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: remaining.length > 0
          ? `🗑 Kanal o‘chirildi. Qolganlari: ${updated.channels.map((c) => `\`${c}\``).join(', ')}`
          : '🗑 Kanal o‘chirildi. Ro‘yxat bo‘sh — majburiy obuna o‘chirildi.',
        parse_mode: 'Markdown',
        reply_markup: buildAdminMenuMarkup(updated.enabled),
      });
      return;
    }

    // Real Force-Subscribe gate for non-admin users of BotUsta official bot
    const missingSub = await getMissingOfficialSubChannels(token, userId);
    if (missingSub.length > 0) {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text:
          `Assalomu alaykum, *${safeFirst}*! 👋\n\n` +
          `BotUsta dan foydalanish uchun quyidagi ${missingSub.length === 1 ? 'kanalga' : 'kanallarga'} obuna bo‘ling va «✅ Obunani tekshirish» tugmasini bosing:`,
        parse_mode: 'Markdown',
        reply_markup: buildOfficialForceSubMarkup(missingSub),
      });
      return;
    }

    if (cmd === 'start') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text:
          `Assalomu alaykum, *${safeFirst}*! 👋\n\n` +
          `🤖 *BotUsta* rasmiy botiga xush kelibsiz!\n\n` +
          `• 🚀 *@BotFather ga kirmasdan* 1 bosishda bot yaratish\n` +
          `• 📦 *42+* tayyor bot shablonlari (Reklamasiz Musiqa & Mafia o‘yinlari bilan!)\n` +
          `• 🕒 Shaxsiy profilga *Jonli Soat + Avto-Bio*\n` +
          `• 💬 *Avto-Javob* va kalit so‘zli aqlli qoidalar\n` +
          `• 📢 Real *Majburiy obuna* (kanal tekshiruvi)\n` +
          `• 🛍 Barcha buyurtmalar *shu chatda* tugmalar bilan!`,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(userId),
      });
      // Remove the old reply keyboard, then immediately delete the helper message.
      const clearKeyboard = await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: '‎',
        reply_markup: { remove_keyboard: true },
      });
      const clearMessageId = clearKeyboard.result && typeof clearKeyboard.result === 'object'
        ? (clearKeyboard.result as { message_id?: number }).message_id
        : undefined;
      if (clearKeyboard.ok && clearMessageId) {
        await officialTgCall(token, 'deleteMessage', {
          chat_id: chatId,
          message_id: clearMessageId,
        });
      }
      return;
    }

    if (cmd === 'yaratish') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.create,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }
    if (cmd === 'checklist') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.checklist,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }
    if (cmd === 'soat') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.soat,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }
    if (cmd === 'avtojavob') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.avto,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }
    if (cmd === 'shablonlar') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.shablon,
        parse_mode: 'Markdown',
        reply_markup: buildTemplateCategoriesMarkup(),
      });
      return;
    }
    if (cmd === 'goyalar') {
      const idea = pickIdeaByIndex(0);
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: idea.text,
        parse_mode: 'Markdown',
        reply_markup: buildMiniAppMarkup([
          [
            { text: `💡 Yana g‘oya (1/${OFFICIAL_IDEAS.length})`, callback_data: 'bu:goya_next:1' },
          ],
          [
            { text: '🤖 Bot yaratish', callback_data: 'bu:create' },
            { text: '🏠 Menyu', callback_data: 'bu:home' },
          ],
        ]),
      });
      return;
    }
    if (cmd === 'majburiy') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.obuna,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }
    if (cmd === 'buyurtmalar') {
      await sendOrdersList(token, chatId, userId);
      return;
    }
    if (cmd === 'help') {
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: SECTION_REPLIES.help,
        parse_mode: 'Markdown',
        reply_markup: buildMainMenuMarkup(),
      });
      return;
    }

    const smart = getSmartOfficialReply(raw);
    if (smart) {
      const markup =
        smart.markupKey === 'categories'
          ? buildTemplateCategoriesMarkup()
          : smart.markupKey === 'idea'
            ? buildMiniAppMarkup([
                [
                  { text: '💡 Yana g‘oya', callback_data: `bu:goya_next:${Math.floor(Math.random() * OFFICIAL_IDEAS.length)}` },
                ],
                [
                  { text: '🤖 Bot yaratish', callback_data: 'bu:create' },
                  { text: '🏠 Menyu', callback_data: 'bu:home' },
                ],
              ])
            : buildMainMenuMarkup();
      await officialTgCall(token, 'sendMessage', {
        chat_id: chatId,
        text: smart.text,
        parse_mode: 'Markdown',
        reply_markup: markup,
      });
      return;
    }

    await officialTgCall(token, 'sendMessage', {
      chat_id: chatId,
      text:
        `Xabaringiz qabul qilindi, *${safeFirst}*! 😊\n\n` +
        `Kerakli bo‘limni tanlang yoki \`bot yaratish\`, \`shablon\`, \`kino\`, \`donat\`, \`soat\`, \`avtojavob\`, \`majburiy obuna\`, \`g‘oya\`, \`cheklist\` deb yozing:`,
      parse_mode: 'Markdown',
      reply_markup: buildMainMenuMarkup(),
    });
  } catch (err) {
    console.error('BotUsta official bot update error:', scrub(err instanceof Error ? err.message : 'err'));
  }
}

export function registerOfficialBotWebhook(app: Express) {
  app.post('/api/official/webhook', async (req: Request, res: Response) => {
    const token = getOfficialToken();
    if (!token || officialMode !== 'webhook') {
      res.status(404).json({ ok: false });
      return;
    }
    const header = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (!header || !officialWebhookSecret || !safeEqual(header, officialWebhookSecret)) {
      res.status(403).json({ ok: false });
      return;
    }
    res.json({ ok: true });
    if (req.body && typeof req.body === 'object') {
      void processOfficialUpdate(token, req.body as Record<string, unknown>);
    }
  });

  app.get('/api/official/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(getOfficialToken()),
      running: officialRunning,
      mode: officialMode,
      username: officialUsername,
      adminChatConfigured: getAdminChatIds().length > 0,
    });
  });
}

export async function startOfficialBot(): Promise<void> {
  if (officialStarting || officialRunning) return;
  const token = getOfficialToken();
  if (!token) {
    officialRunning = false;
    officialMode = 'off';
    return;
  }

  officialStarting = true;
  let initStage = 'getMe';
  try {
    const me = await officialTgCallWithRetry(token, 'getMe');
    if (!me.ok || !me.result || typeof me.result !== 'object') {
      console.warn('BotUsta official bot: token rejected by Telegram.');
      return;
    }
    officialUsername = String((me.result as { username?: string }).username || '');

    initStage = 'setMyCommands';
    await officialTgCallWithRetry(token, 'setMyCommands', {
      commands: [
        { command: 'start', description: 'Asosiy menyu va Mini Ilova' },
        { command: 'yaratish', description: '@BotFather siz bot yaratish' },
        { command: 'shablonlar', description: '42+ tayyor bot shablonlari' },
        { command: 'soat', description: 'Jonli soat va Avto-Bio' },
        { command: 'avtojavob', description: 'Shaxsiy profilga Avto-Javob' },
        { command: 'majburiy', description: 'Majburiy obuna sozlash' },
        { command: 'goyalar', description: 'G‘oyalar generatori' },
        { command: 'checklist', description: 'Ishga tushirish rejasi' },
        { command: 'buyurtmalar', description: 'Oxirgi buyurtmalar (admin)' },
        { command: 'admin', description: 'Egasi paneli (ADMIN_CHAT_ID)' },
        { command: 'help', description: 'Yordam va qo‘llanma' },
      ],
    });

    const appUrl = getAppUrl();
    if (isSafeHttpsUrl(appUrl)) {
      initStage = 'setChatMenuButton';
      await officialTgCallWithRetry(token, 'setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'BotUsta',
          web_app: { url: appUrl },
        },
      }).catch((err) => {
        console.warn('BotUsta official bot menu button warning:', scrub(err instanceof Error ? err.message : 'Telegram API error'));
      });

      officialWebhookSecret = crypto.randomBytes(24).toString('hex');
      initStage = 'setWebhook';
      const whRes = await officialTgCallWithRetry(token, 'setWebhook', {
        url: `${appUrl}/api/official/webhook`,
        secret_token: officialWebhookSecret,
        allowed_updates: ['message', 'callback_query'],
      });
      if (whRes.ok) {
        officialMode = 'webhook';
        officialRunning = true;
        console.log(`BotUsta official bot (@${officialUsername}) started via webhook.`);
        return;
      }
    }

    // Fallback to reliable long polling
    initStage = 'deleteWebhook';
    await officialTgCallWithRetry(token, 'deleteWebhook', { drop_pending_updates: false });
    officialMode = 'polling';
    officialRunning = true;
    officialAbort = new AbortController();
    console.log(`BotUsta official bot (@${officialUsername}) started via polling.`);

    const loop = async () => {
      while (officialRunning && officialAbort && !officialAbort.signal.aborted) {
        try {
          const res = await officialTgCall(
            token,
            'getUpdates',
            {
              offset: officialOffset,
              timeout: 25,
              allowed_updates: ['message', 'callback_query'],
            },
            officialAbort.signal,
          );
          if (!res.ok) {
            if (res.error_code === 401 || res.error_code === 409) {
              console.warn('BotUsta official bot polling stopped:', scrub(res.description || 'error'));
              officialRunning = false;
              break;
            }
            await new Promise((r) => setTimeout(r, 3000));
            continue;
          }
          const updates = Array.isArray(res.result) ? res.result : [];
          for (const u of updates) {
            const obj = u as Record<string, unknown>;
            const uid = Number(obj.update_id);
            if (Number.isFinite(uid)) officialOffset = Math.max(officialOffset, uid + 1);
            await processOfficialUpdate(token, obj);
          }
        } catch (err) {
          if (officialAbort?.signal.aborted) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    };
    void loop();
  } catch (err) {
    officialRunning = false;
    officialMode = 'off';
    console.warn(`BotUsta official bot init error at ${initStage}:`, scrub(err instanceof Error ? err.message : 'err'));
    if (!officialRetryTimer) {
      officialRetryTimer = setTimeout(() => {
        officialRetryTimer = null;
        void startOfficialBot();
      }, 30000);
      console.warn('BotUsta official bot will retry initialization in 30 seconds.');
    }
  } finally {
    officialStarting = false;
  }
}
