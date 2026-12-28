import type {
  BotOrder,
  BotRecord,
  BotStatus,
  CatalogItem,
  OrderStatus,
  PaymentMethod,
  PaymentProviderConfig,
  PaymentStatus,
} from '../types/bot';
import { LIMITS } from '../types/bot';

export function formatUZS(amount: number, currency: 'UZS' | 'USD' = 'UZS'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === 'USD') {
    return `$${safe.toLocaleString('en-US')}`;
  }
  const formatted = safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} so‘m`;
}

export function formatCompact(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (safe >= 1_000_000_000) return `${(safe / 1_000_000_000).toFixed(1)} mlrd`;
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)} mln`;
  if (safe >= 10_000) return `${(safe / 1_000).toFixed(1)} ming`;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function generateSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'id';
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function sanitizeUsername(raw: string): string {
  let cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '_');
  if (!/^[a-zA-Z]/.test(cleaned)) {
    cleaned = `bot_${cleaned}`;
  }
  if (cleaned.length < LIMITS.BOT_USERNAME_MIN) {
    cleaned = `${cleaned}_uz_bot`;
  }
  return cleaned.slice(0, LIMITS.BOT_USERNAME_MAX);
}

export function clampString(value: string, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export const BOT_STATUS_META: Record<BotStatus, { label: string; tone: string }> = {
  active: { label: 'Faol', tone: 'text-emerald-600 dark:text-emerald-400' },
  paused: { label: 'Pauzada', tone: 'text-amber-600 dark:text-amber-400' },
  draft: { label: 'Qoralama', tone: 'text-slate-500 dark:text-slate-400' },
};

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: string }> = {
  new: { label: 'Yangi', tone: 'text-[#0284C7] dark:text-sky-400' },
  confirmed: { label: 'Tasdiqlangan', tone: 'text-indigo-600 dark:text-indigo-400' },
  delivering: { label: 'Yetkazilmoqda', tone: 'text-amber-600 dark:text-amber-400' },
  completed: { label: 'Yakunlandi', tone: 'text-emerald-600 dark:text-emerald-400' },
  cancelled: { label: 'Bekor qilindi', tone: 'text-rose-600 dark:text-rose-400' },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; tone: string }> = {
  paid: { label: 'To‘langan', tone: 'text-emerald-600 dark:text-emerald-400' },
  pending: { label: 'Kutilmoqda', tone: 'text-amber-600 dark:text-amber-400' },
  refunded: { label: 'Qaytarilgan', tone: 'text-slate-500 dark:text-slate-400' },
};

export interface PaymentProviderMeta {
  id: PaymentMethod;
  name: string;
  shortDesc: string;
  cards: string;
  defaultCommission: number;
  accent: string;
  docsUrl: string;
}

export const PAYMENT_PROVIDERS_META: Record<PaymentMethod, PaymentProviderMeta> = {
  click: {
    id: 'click',
    name: 'Click Evolution',
    shortDesc: 'O‘zbekistondagi eng tezkor onlayn to‘lov va chek tizimi',
    cards: 'Uzcard · Humo · Click hamyon',
    defaultCommission: 1.0,
    accent: '#00A3FF',
    docsUrl: 'https://docs.click.uz',
  },
  payme: {
    id: 'payme',
    name: 'Payme Business',
    shortDesc: 'Avtomatik kvitansiya, fiskal chek va qaytarish (refund)',
    cards: 'Uzcard · Humo · Visa · Master',
    defaultCommission: 1.2,
    accent: '#00CCCC',
    docsUrl: 'https://developer.help.paycom.uz',
  },
  uzum: {
    id: 'uzum',
    name: 'Uzum Bank',
    shortDesc: 'Uzum Pay va Nasiya orqali bo‘lib to‘lash imkoniyati',
    cards: 'Uzcard · Humo · Uzum Nasiya',
    defaultCommission: 1.1,
    accent: '#7000FF',
    docsUrl: 'https://business.uzumbank.uz',
  },
  stars: {
    id: 'stars',
    name: 'Telegram Stars',
    shortDesc: 'Raqamli mahsulot, kurs va VIP kanallar uchun ichki to‘lov',
    cards: 'Apple Pay · Google Pay · Stars',
    defaultCommission: 0,
    accent: '#F59E0B',
    docsUrl: 'https://core.telegram.org/bots/payments-stars',
  },
  octo: {
    id: 'octo',
    name: 'Octo Bank',
    shortDesc: 'Xalqaro Visa/Mastercard va mahalliy kartalarni qabul qilish',
    cards: 'Visa · Mastercard · Uzcard · Humo',
    defaultCommission: 2.0,
    accent: '#2563EB',
    docsUrl: 'https://docs.octo.uz',
  },
  cryptobot: {
    id: 'cryptobot',
    name: 'CryptoBot (TON)',
    shortDesc: 'USDT, TON va BTC orqali bir zumda xalqaro to‘lovlar',
    cards: 'USDT · TON · BTC',
    defaultCommission: 1.5,
    accent: '#0EA5E9',
    docsUrl: 'https://help.crypt.bot/crypto-pay-api',
  },
  cash: {
    id: 'cash',
    name: 'Naqd / Kuryerga',
    shortDesc: 'Buyurtma qo‘lga tekkanda naqd yoki terminal orqali to‘lash',
    cards: 'Naqd · Terminal',
    defaultCommission: 0,
    accent: '#16A34A',
    docsUrl: '',
  },
};

export function buildDefaultProviders(recommended: PaymentMethod[]): PaymentProviderConfig[] {
  const ordered: Exclude<PaymentMethod, 'cash'>[] = [
    'click',
    'payme',
    'uzum',
    'stars',
    'octo',
    'cryptobot',
  ];
  return ordered.map((id) => ({
    id,
    enabled: recommended.includes(id),
    mode: 'test',
    merchantId: recommended.includes(id) ? `M_${id.toUpperCase()}_1042` : '',
    serviceId: recommended.includes(id) ? `S_${id.toUpperCase()}_88` : '',
    commissionPercent: PAYMENT_PROVIDERS_META[id].defaultCommission,
  }));
}

export const BOT_EMOJIS = [
  '🛍️', '🛒', '📦', '🔥', '⭐', '💳', '📍', '📞', '👨‍💻', '🎁',
  '🍔', '🍕', '🌯', '☕', '🍰', '🥗', '🚚', '⏱️', '✅', '❌',
  '⬅️', '🏠', '📋', '🔍', '💎', '🚀', '🎓', '📚', '🗓️', '⏰',
  '💇', '💅', '🦷', '🚗', '✈️', '🏠', '💼', '🎟️', '🏆', '👥',
  '💐', '👗', '👟', '🏋️', '🔒', '💬', '⚙️', '🌐', '❤️', '🎉',
];

export function formatOrderDate(order: BotOrder): string {
  const now = new Date();
  if (order.dayOffset > 0) {
    const d = new Date(now.getTime() - order.dayOffset * 86_400_000);
    return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: 'short' });
  }
  if (order.createdAt && typeof order.createdAt.toDate === 'function') {
    const d = order.createdAt.toDate();
    return d.toLocaleString('uz-UZ', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Hozirgina';
}

export function exportOrdersCSV(botName: string, orders: BotOrder[]): void {
  const header = [
    'Buyurtma №',
    'Mijoz',
    'Username',
    'Telefon',
    'Tarkibi',
    'Soni',
    'Jami',
    'Chegirma',
    'To‘lov usuli',
    'To‘lov holati',
    'Holat',
    'Sana',
  ];
  const escapeCell = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const rows = orders.map((o) => [
    o.orderNumber,
    o.customerName,
    o.customerUsername,
    o.customerPhone,
    o.itemsSummary,
    o.itemCount,
    o.total,
    o.discount,
    PAYMENT_PROVIDERS_META[o.paymentMethod]?.name ?? o.paymentMethod,
    PAYMENT_STATUS_META[o.paymentStatus]?.label ?? o.paymentStatus,
    ORDER_STATUS_META[o.status]?.label ?? o.status,
    formatOrderDate(o),
  ]);
  const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeUsername(botName)}_hisobot.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function generateRequirementsTxt(): string {
  return `aiogram==3.13.1
python-dotenv==1.0.1
`;
}

export function generateEnvExample(bot: BotRecord): string {
  const safeUser = sanitizeUsername(bot.username);
  return `# ${bot.name} (@${safeUser}) — BotUsta muhit o'zgaruvchilari
# Ushbu faylni ".env" nomi bilan nusxalab, haqiqiy qiymatlarni kiriting.
# DIQQAT: ".env" faylini GitHub yoki ochiq joyga yuklamang!

BOT_TOKEN=1234567890:ABCDEF_BU_YERGA_BOTFATHER_TOKENI
ADMIN_IDS=${bot.settings.adminIds.join(',')}
VIP_CHANNEL_LINK=https://t.me/+VIP_Kirish_Havolasi
`;
}

export function generateAiogramCode(bot: BotRecord, items: CatalogItem[]): string {
  const buttonMap: Record<string, { text: string; action: string; target: string }> = {};
  let btnCounter = 0;

  const nodes = bot.nodes.map((n) => ({
    id: n.id,
    title: n.title,
    text: n.text,
    keyboard_type: n.keyboardType,
    rows: n.rows.map((r) =>
      r.buttons.map((b) => {
        const key = `b${btnCounter++}`;
        const label = `${b.emoji ? b.emoji + ' ' : ''}${b.label}`.trim() || 'Tugma';
        const entry = { text: label, action: b.action, target: b.target };
        buttonMap[key] = entry;
        return { id: key, ...entry };
      }),
    ),
  }));

  const enabledProviders: Array<{ id: PaymentMethod; name: string }> = bot.payments.providers
    .filter((p) => p.enabled)
    .map((p) => ({ id: p.id, name: PAYMENT_PROVIDERS_META[p.id]?.name || p.id }));
  if (bot.payments.cashEnabled) {
    enabledProviders.push({ id: 'cash', name: PAYMENT_PROVIDERS_META.cash.name });
  }
  if (enabledProviders.length === 0) {
    enabledProviders.push({ id: 'click', name: 'Click Evolution' });
    enabledProviders.push({ id: 'cash', name: 'Naqd / Kuryerga' });
  }

  const isCinema =
    bot.templateId === 'kino-bot' ||
    bot.templateId === 'anime-bot' ||
    bot.templateId === 'drama-bot' ||
    items.some((i) => i.mediaType === 'movie' || Boolean(i.movieCode));
  const isMusic = !isCinema && bot.templateId === 'musiqa-bot';

  const configObj = {
    name: bot.name,
    username: sanitizeUsername(bot.username),
    template_id: bot.templateId || '',
    bot_mode: isCinema ? 'cinema' : isMusic ? 'music' : 'shop',
    currency: bot.payments.currency,
    start_node: bot.startNodeId,
    delivery_fee: bot.payments.deliveryFee,
    free_delivery_from: bot.payments.freeDeliveryFrom,
    min_order: bot.payments.minOrder,
    auto_receipt: bot.payments.autoReceipt,
    auto_invite_channel: bot.payments.autoInviteChannel,
    cashback_percent: bot.marketing.cashbackPercent,
    referral_bonus: bot.marketing.referralEnabled ? bot.marketing.referralBonus : 0,
    force_sub_enabled: bot.marketing.forceSubEnabled,
    force_sub_channels: bot.marketing.forceSubChannels,
    admin_ids: bot.settings.adminIds
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0),
    providers: enabledProviders,
    promo_codes: bot.marketing.promoCodes
      .filter((p) => p.enabled)
      .map((p) => ({
        code: p.code.toUpperCase(),
        type: p.type,
        value: p.value,
      })),
    commands: bot.commands
      .filter((c) => c.command.trim().length > 0)
      .map((c) => ({
        command: c.command.replace(/^\/+/, '').toLowerCase(),
        description: c.description || 'Buyruq',
        target_node: c.targetNodeId || bot.startNodeId,
      })),
    triggers: bot.triggers
      .filter((t) => t.enabled)
      .map((t) => ({
        keywords: t.keywords,
        response: t.response,
        target_node: t.targetNodeId || '',
      })),
    catalog: items
      .filter((i) => i.inStock)
      .slice(0, 100)
      .map((i, idx) => ({
        idx,
        name: i.name,
        description: i.description || '',
        emoji: i.emoji || '📦',
        price: i.price,
        category: i.category || 'Umumiy',
        media_type: i.mediaType || (i.movieCode ? 'movie' : 'product'),
        movie_code: (i.movieCode || '').trim().toUpperCase(),
        video_url: (i.videoUrl || '').trim(),
        image_url: (i.imageUrl || '').trim(),
        year: i.year || 2025,
        duration: i.duration || '',
        quality: i.quality || '1080p',
        rating: i.rating || 0,
        is_vip: Boolean(i.isVip),
      })),
    nodes,
    buttons: buttonMap,
  };

  // Safe double-JSON encoding guarantees zero Python triple-quote SyntaxErrors
  const safeJsonLiteral = JSON.stringify(JSON.stringify(configObj));

  return `# -*- coding: utf-8 -*-
# ${bot.name} (@${sanitizeUsername(bot.username)}) — BotUsta orqali eksport qilingan (${isCinema ? 'Kino/Serial/Anime Rejimi' : isMusic ? 'Musiqa Rejimi' : 'Do‘kon Rejimi'})
# O'rnatish: pip install -r requirements.txt
# Ishga tushirish: BOT_TOKEN="123456:ABC..." python ${sanitizeUsername(bot.username)}.py

import asyncio
import json
import os
import random
from pathlib import Path
from typing import Dict, List, Optional

from aiogram import Bot, Dispatcher, F, types
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart
from aiogram.types import BotCommand
from aiogram.utils.keyboard import InlineKeyboardBuilder, ReplyKeyboardBuilder

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

BOT_TOKEN = os.environ["BOT_TOKEN"]
VIP_CHANNEL_LINK = os.environ.get("VIP_CHANNEL_LINK", "https://t.me/+VIP_Kirish_Havolasi")

CONFIG = json.loads(${safeJsonLiteral})
BOT_MODE: str = CONFIG.get("bot_mode", "shop")
NODES: Dict[str, dict] = {n["id"]: n for n in CONFIG["nodes"]}
BUTTONS: Dict[str, dict] = CONFIG["buttons"]
ALL_ITEMS: List[dict] = CONFIG["catalog"]
COMMANDS: Dict[str, str] = {c["command"]: c["target_node"] for c in CONFIG["commands"]}
EXTRA_ADMINS = [
    int(x.strip()) for x in os.environ.get("ADMIN_IDS", "").split(",") if x.strip().isdigit()
]
ADMIN_IDS = sorted(set(CONFIG["admin_ids"] + EXTRA_ADMINS))

DATA_DIR = Path(__file__).parent
MEDIA_DB_PATH = DATA_DIR / "media_db.json"
USER_DB_PATH = DATA_DIR / "user_data.json"

USER_CARTS: Dict[int, Dict[int, int]] = {}
USER_PHONES: Dict[int, str] = {}
USER_PROMOS: Dict[int, str] = {}
dp = Dispatcher()


def load_json(path: Path, default):
    try:
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        pass
    return default


def save_json(path: Path, data) -> None:
    try:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


def get_initial_movies() -> List[dict]:
    result = []
    for it in ALL_ITEMS:
        if it.get("media_type") == "movie" or it.get("movie_code"):
            result.append({
                "code": (it.get("movie_code") or f"{101 + len(result)}").upper(),
                "name": it["name"],
                "description": it.get("description", ""),
                "category": it.get("category", "Film"),
                "year": it.get("year", 2025),
                "duration": it.get("duration", ""),
                "quality": it.get("quality", "1080p"),
                "rating": it.get("rating", 0),
                "is_vip": bool(it.get("is_vip", False)),
                "video_url": it.get("video_url", ""),
                "image_url": it.get("image_url", ""),
                "file_id": "",
            })
    return result


def get_initial_tracks() -> List[dict]:
    result = []
    for it in ALL_ITEMS:
        if it.get("price", 0) == 0:
            result.append({
                "id": f"t{len(result) + 1}",
                "name": it["name"],
                "artist": it.get("category", "Musiqa"),
                "description": it.get("description", ""),
                "category": it.get("category", "Umumiy"),
                "emoji": it.get("emoji", "🎵"),
                "audio_url": it.get("video_url", ""),
                "file_id": "",
            })
    return result


MEDIA_DB = load_json(MEDIA_DB_PATH, {"movies": get_initial_movies(), "tracks": get_initial_tracks()})
USER_DB: Dict[str, dict] = load_json(USER_DB_PATH, {"favorites": {}, "subscribers": []})

# Keep paid VIP tariffs separate from free movies/songs so cart never shows 0 so'm
SHOP_CATALOG: List[dict] = (
    [it for it in ALL_ITEMS if it.get("price", 0) > 0]
    if BOT_MODE in ("cinema", "music")
    else ALL_ITEMS
)


def is_admin(user_id: int) -> bool:
    return (not ADMIN_IDS) or (user_id in ADMIN_IDS)


def track_subscriber(user_id: int) -> None:
    subs = USER_DB.setdefault("subscribers", [])
    if user_id not in subs:
        subs.append(user_id)
        save_json(USER_DB_PATH, USER_DB)


def get_favs(user_id: int) -> List[str]:
    return USER_DB.setdefault("favorites", {}).setdefault(str(user_id), [])


def toggle_fav(user_id: int, item_key: str) -> bool:
    favs = get_favs(user_id)
    if item_key in favs:
        favs.remove(item_key)
        save_json(USER_DB_PATH, USER_DB)
        return False
    favs.append(item_key)
    save_json(USER_DB_PATH, USER_DB)
    return True


def fmt_money(amount: int) -> str:
    if CONFIG["currency"] == "USD":
        return f"\${amount:,}"
    return f"{amount:,} so‘m".replace(",", " ")


def interpolate(text: str, user: Optional[types.User]) -> str:
    first_name = (user.first_name if user and user.first_name else "Do‘st")
    return (
        text.replace("{ism}", first_name)
        .replace("{balans}", fmt_money(0))
        .replace("{username}", f"@{CONFIG['username']}")
    )


async def safe_send(message: types.Message, text: str, reply_markup=None):
    try:
        return await message.answer(text, reply_markup=reply_markup, parse_mode="Markdown")
    except TelegramBadRequest:
        return await message.answer(text, reply_markup=reply_markup)


def is_http_url(url: str) -> bool:
    return bool(url) and (url.startswith("https://") or url.startswith("http://"))


def build_markup(node: dict):
    if node.get("keyboard_type") == "reply":
        kb = ReplyKeyboardBuilder()
        for row in node.get("rows", []):
            btns = []
            for b in row:
                if b["action"] == "phone":
                    btns.append(types.KeyboardButton(text=b["text"], request_contact=True))
                elif b["action"] == "location":
                    btns.append(types.KeyboardButton(text=b["text"], request_location=True))
                else:
                    btns.append(types.KeyboardButton(text=b["text"]))
            if btns:
                kb.row(*btns)
        return kb.as_markup(resize_keyboard=True)

    kb = InlineKeyboardBuilder()
    for row in node.get("rows", []):
        btns = []
        for b in row:
            target = b.get("target", "")
            if b["action"] == "url" and is_http_url(target):
                btns.append(types.InlineKeyboardButton(text=b["text"], url=target))
            else:
                btns.append(types.InlineKeyboardButton(text=b["text"], callback_data=f"act:{b['id']}"))
        if btns:
            kb.row(*btns)
    return kb.as_markup()


def build_force_sub_markup():
    kb = InlineKeyboardBuilder()
    for ch in CONFIG.get("force_sub_channels", []):
        clean = ch.lstrip("@")
        url = ch if ch.startswith("http") else f"https://t.me/{clean}"
        kb.row(types.InlineKeyboardButton(text=f"📢 {ch}", url=url))
    kb.row(types.InlineKeyboardButton(text="✅ Obunani tekshirish", callback_data="sub:check"))
    return kb.as_markup()


async def is_subscribed(bot: Bot, user_id: int) -> bool:
    if not CONFIG.get("force_sub_enabled"):
        return True
    channels = CONFIG.get("force_sub_channels", [])
    if not channels:
        return True
    for ch in channels:
        if not ch.startswith("@"):
            continue
        try:
            member = await bot.get_chat_member(ch, user_id)
            if member.status in ("left", "kicked"):
                return False
        except Exception:
            continue
    return True


# ==================== KINO / SERIAL / ANIME HELPERS ====================
def movie_caption(m: dict) -> str:
    meta_parts = [m.get("category", "Film"), str(m.get("year", 2025)), m.get("quality", "1080p")]
    if m.get("duration"):
        meta_parts.append(m["duration"])
    if m.get("rating"):
        meta_parts.append(f"⭐ {m['rating']}")
    vip_line = "\\n\\n👑 *VIP kontent* — reklamasiz 4K ko‘rish uchun /vip" if m.get("is_vip") else "\\n\\n✅ Bepul tomosha"
    desc = f"\\n\\n{m['description']}" if m.get("description") else ""
    return f"🎬 *{m['name']}* (\`#{m['code']}\`)\\n{' · '.join(meta_parts)}{desc}{vip_line}"


def build_movie_markup(user_id: int, m: dict):
    kb = InlineKeyboardBuilder()
    url = m.get("video_url", "")
    if is_http_url(url):
        kb.row(types.InlineKeyboardButton(text="▶️ Tomosha qilish", url=url))
    fav_key = f"m:{m['code']}"
    is_fav = fav_key in get_favs(user_id)
    kb.row(
        types.InlineKeyboardButton(
            text="💔 Saqlangandan olish" if is_fav else "❤️ Saqlash",
            callback_data=f"fav:{fav_key}",
        ),
        types.InlineKeyboardButton(text="🎲 Tasodifiy", callback_data="mv:random"),
    )
    kb.row(
        types.InlineKeyboardButton(text="🔎 Barcha kodlar", callback_data="mv:list"),
        types.InlineKeyboardButton(text="🏠 Menyu", callback_data="nav:start"),
    )
    return kb.as_markup()


async def send_movie(message: types.Message, user_id: int, m: dict):
    caption = movie_caption(m)
    markup = build_movie_markup(user_id, m)
    file_id = m.get("file_id", "")
    video_url = m.get("video_url", "")
    image_url = m.get("image_url", "")

    if file_id:
        try:
            await message.answer_video(video=file_id, caption=caption, parse_mode="Markdown", reply_markup=markup)
            return
        except Exception:
            pass
    if is_http_url(video_url) and any(video_url.lower().endswith(ext) for ext in (".mp4", ".webm", ".mov")):
        try:
            await message.answer_video(video=video_url, caption=caption, parse_mode="Markdown", reply_markup=markup)
            return
        except Exception:
            pass
    if is_http_url(image_url):
        try:
            await message.answer_photo(photo=image_url, caption=caption, parse_mode="Markdown", reply_markup=markup)
            return
        except Exception:
            pass
    await safe_send(message, caption, reply_markup=markup)


async def send_movie_list(message: types.Message, header: str = ""):
    movies = MEDIA_DB.get("movies", [])
    if not movies:
        await safe_send(message, "Hozircha bazada kino yo‘q. Admin video yuborib qo‘shishi mumkin!")
        return
    kb = InlineKeyboardBuilder()
    lines = [header or f"🎬 *Faol kino kodlari ({len(movies)} ta):*", ""]
    for m in movies[:20]:
        badge = " 👑" if m.get("is_vip") else ""
        lines.append(f"• \`#{m['code']}\` — {m['name']} ({m.get('quality', 'HD')}){badge}")
        kb.row(types.InlineKeyboardButton(
            text=f"▶️ #{m['code']} · {m['name'][:28]}",
            callback_data=f"mv:open:{m['code']}",
        ))
    kb.row(
        types.InlineKeyboardButton(text="🎲 Tasodifiy film", callback_data="mv:random"),
        types.InlineKeyboardButton(text="🏠 Menyu", callback_data="nav:start"),
    )
    await safe_send(message, "\\n".join(lines), reply_markup=kb.as_markup())


# ==================== MUSIQA HELPERS ====================
def build_track_markup(user_id: int, t: dict):
    kb = InlineKeyboardBuilder()
    fav_key = f"t:{t['id']}"
    is_fav = fav_key in get_favs(user_id)
    kb.row(
        types.InlineKeyboardButton(
            text="💔 Sevimlidan olish" if is_fav else "❤️ Sevimli",
            callback_data=f"fav:{fav_key}",
        ),
        types.InlineKeyboardButton(text="📝 Matn", callback_data=f"tr:lyrics:{t['id']}"),
    )
    kb.row(
        types.InlineKeyboardButton(text="🎲 Tasodifiy", callback_data="tr:random"),
        types.InlineKeyboardButton(text="⏭ Keyingi", callback_data=f"tr:next:{t['id']}"),
    )
    kb.row(types.InlineKeyboardButton(text="🏠 Asosiy menyu", callback_data="nav:start"))
    return kb.as_markup()


async def send_track(message: types.Message, user_id: int, t: dict):
    caption = (
        f"{t.get('emoji', '🎵')} *{t['name']}*\\n"
        f"🎼 {t.get('category', 'Musiqa')} · 0% Reklama · 320kbps\\n"
        f"{t.get('description', '')}"
    )
    markup = build_track_markup(user_id, t)
    if t.get("file_id"):
        try:
            await message.answer_audio(
                audio=t["file_id"],
                title=t["name"],
                performer=t.get("artist", CONFIG["name"]),
                caption=caption,
                parse_mode="Markdown",
                reply_markup=markup,
            )
            return
        except Exception:
            pass
    audio_url = t.get("audio_url", "")
    if is_http_url(audio_url):
        try:
            await message.answer_audio(
                audio=audio_url,
                title=t["name"],
                performer=t.get("artist", CONFIG["name"]),
                caption=caption,
                parse_mode="Markdown",
                reply_markup=markup,
            )
            return
        except Exception:
            pass
    await safe_send(message, caption + "\\n\\n_Admin MP3 faylni botga yuborsa, jonli audio shu yerda ochiladi!_", reply_markup=markup)


async def send_track_list(message: types.Message, tracks: Optional[List[dict]] = None, title: str = ""):
    items = tracks if tracks is not None else MEDIA_DB.get("tracks", [])
    if not items:
        await safe_send(message, "Hozircha trek topilmadi. Admin MP3 faylni botga yuborib qo‘shishi mumkin!")
        return
    kb = InlineKeyboardBuilder()
    lines = [title or f"🎧 *Toza Musiqa ro‘yxati ({len(items)} ta):*", ""]
    for i, t in enumerate(items[:15], 1):
        lines.append(f"{i}. {t.get('emoji', '🎵')} *{t['name']}* ({t.get('category', 'Musiqa')})")
        kb.row(types.InlineKeyboardButton(
            text=f"▶️ {t['name'][:34]}",
            callback_data=f"tr:open:{t['id']}",
        ))
    kb.row(
        types.InlineKeyboardButton(text="🎲 Tasodifiy", callback_data="tr:random"),
        types.InlineKeyboardButton(text="🏠 Menyu", callback_data="nav:start"),
    )
    await safe_send(message, "\\n".join(lines), reply_markup=kb.as_markup())


# ==================== SHOP / VIP CART HELPERS ====================
def calc_cart(user_id: int):
    cart = USER_CARTS.get(user_id, {})
    entries = []
    subtotal = 0
    count = 0
    for idx, qty in cart.items():
        if qty > 0 and 0 <= idx < len(SHOP_CATALOG):
            item = SHOP_CATALOG[idx]
            entries.append((item, qty))
            subtotal += item["price"] * qty
            count += qty
    free_from = CONFIG.get("free_delivery_from", 0)
    delivery = 0 if subtotal == 0 or (free_from > 0 and subtotal >= free_from) else CONFIG.get("delivery_fee", 0)
    discount = 0
    promo_code = USER_PROMOS.get(user_id, "")
    if promo_code and subtotal > 0:
        for p in CONFIG.get("promo_codes", []):
            if p["code"] == promo_code:
                discount = round(subtotal * p["value"] / 100) if p["type"] == "percent" else p["value"]
                discount = min(subtotal, discount)
                break
    total = max(0, subtotal - discount + delivery)
    return entries, count, subtotal, discount, delivery, promo_code, total


def build_catalog_markup(user_id: int):
    cart = USER_CARTS.get(user_id, {})
    kb = InlineKeyboardBuilder()
    for idx, item in enumerate(SHOP_CATALOG[:15]):
        qty = cart.get(idx, 0)
        price_label = fmt_money(item["price"])
        if qty > 0:
            kb.row(
                types.InlineKeyboardButton(text="➖", callback_data=f"cat:sub:{idx}"),
                types.InlineKeyboardButton(text=f"{item['emoji']} {item['name']} ({qty} ta)", callback_data=f"cat:add:{idx}"),
                types.InlineKeyboardButton(text="➕", callback_data=f"cat:add:{idx}"),
            )
        else:
            kb.row(types.InlineKeyboardButton(text=f"{item['emoji']} {item['name']} — {price_label}", callback_data=f"cat:add:{idx}"))
    _, count, _, _, _, _, total = calc_cart(user_id)
    if count > 0:
        kb.row(types.InlineKeyboardButton(text=f"🛒 Savatcha ({count}) · {fmt_money(total)}", callback_data="cat:cart"))
    kb.row(types.InlineKeyboardButton(text="🏠 Asosiy menyu", callback_data="nav:start"))
    return kb.as_markup()


def build_cart_text_and_markup(user_id: int):
    entries, count, subtotal, discount, delivery, promo_code, total = calc_cart(user_id)
    kb = InlineKeyboardBuilder()
    if count == 0:
        kb.row(types.InlineKeyboardButton(text="🛍️ Katalogga o‘tish", callback_data="cat:list"))
        kb.row(types.InlineKeyboardButton(text="🏠 Asosiy menyu", callback_data="nav:start"))
        return "🛒 Savatchangiz hozircha bo‘sh.", kb.as_markup()
    lines = ["🛒 *Sizning savatchangiz:*", ""]
    for item, qty in entries:
        lines.append(f"• {item['emoji']} {item['name']} × {qty} = {fmt_money(item['price'] * qty)}")
    lines.append("")
    if discount > 0:
        lines.append(f"🎁 Chegirma ({promo_code}): -{fmt_money(discount)}")
    if delivery > 0:
        lines.append(f"🚚 Yetkazib berish: {fmt_money(delivery)}")
    lines.append(f"💰 *Jami: {fmt_money(total)}*")
    kb.row(types.InlineKeyboardButton(text="💳 Buyurtmani rasmiylashtirish", callback_data="pay:menu"))
    kb.row(
        types.InlineKeyboardButton(text="🗑️ Tozalash", callback_data="cat:clear"),
        types.InlineKeyboardButton(text="🛍️ Davom etish", callback_data="cat:list"),
    )
    return "\\n".join(lines), kb.as_markup()


async def send_node(message: types.Message, node_id: str, user: Optional[types.User] = None):
    node = NODES.get(node_id) or NODES.get(CONFIG["start_node"]) or (CONFIG["nodes"][0] if CONFIG["nodes"] else None)
    if not node:
        return
    await safe_send(message, interpolate(node["text"], user or message.from_user), reply_markup=build_markup(node))


async def handle_action(message: types.Message, user: types.User, action: str, target: str):
    if action == "node":
        await send_node(message, target, user)
    elif action == "catalog":
        if BOT_MODE == "cinema":
            await send_movie_list(message)
        elif BOT_MODE == "music":
            await send_track_list(message)
        else:
            if not SHOP_CATALOG:
                await safe_send(message, "Hozircha katalogda faol mahsulot yo‘q.")
                return
            await safe_send(message, "🛍️ *Katalog* — mahsulotni tanlab savatchaga qo‘shing:", reply_markup=build_catalog_markup(user.id))
    elif action == "cart":
        text, markup = build_cart_text_and_markup(user.id)
        await safe_send(message, text, reply_markup=markup)
    elif action == "checkout":
        entries, count, _, _, _, _, total = calc_cart(user.id)
        if count == 0:
            await safe_send(message, "To‘lov uchun avval tarif/mahsulot tanlang.", reply_markup=build_catalog_markup(user.id))
            return
        kb = InlineKeyboardBuilder()
        for p in CONFIG["providers"]:
            kb.row(types.InlineKeyboardButton(text=f"💳 {p['name']}", callback_data=f"pay:do:{p['id']}"))
        kb.row(types.InlineKeyboardButton(text="⬅️ Savatcha", callback_data="cat:cart"))
        await safe_send(message, f"💳 *To‘lov usulini tanlang*\\nJami summa: *{fmt_money(total)}*", reply_markup=kb.as_markup())
    elif action == "url":
        kb = InlineKeyboardBuilder()
        if is_http_url(target):
            kb.row(types.InlineKeyboardButton(text="🔗 Havolani ochish", url=target))
        await safe_send(message, f"🔗 Havola: {target}", reply_markup=kb.as_markup())
    elif action == "phone":
        kb = ReplyKeyboardBuilder()
        kb.row(types.KeyboardButton(text="📱 Telefon raqamni yuborish", request_contact=True))
        await safe_send(message, "📞 Telefon raqamingizni pastdagi tugma orqali yuboring:", reply_markup=kb.as_markup(resize_keyboard=True, one_time_keyboard=True))
    elif action == "location":
        kb = ReplyKeyboardBuilder()
        kb.row(types.KeyboardButton(text="📍 Joylashuvni yuborish", request_location=True))
        await safe_send(message, "📍 Manzilingizni pastdagi tugma orqali yuboring:", reply_markup=kb.as_markup(resize_keyboard=True, one_time_keyboard=True))
    elif action == "message":
        await safe_send(message, interpolate(target or "Rahmat!", user))


@dp.message(CommandStart())
async def cmd_start(message: types.Message, bot: Bot):
    track_subscriber(message.from_user.id)
    if not await is_subscribed(bot, message.from_user.id):
        await safe_send(
            message,
            f"Assalomu alaykum, {message.from_user.first_name or 'Do‘st'}! 👋\\n\\nBotdan foydalanish uchun quyidagi kanallarga obuna bo‘ling:",
            reply_markup=build_force_sub_markup(),
        )
        return
    await send_node(message, CONFIG["start_node"], message.from_user)


# ==================== ADMIN MEDIA UPLOAD HANDLERS ====================
@dp.message(F.video)
async def on_admin_video(message: types.Message):
    if BOT_MODE != "cinema" or not is_admin(message.from_user.id):
        return
    cap = (message.caption or "").strip()
    parts = [p.strip() for p in cap.split("|")]
    code = parts[0].lstrip("#").upper() if parts and parts[0] else str(101 + len(MEDIA_DB.get("movies", [])))
    name = parts[1] if len(parts) > 1 and parts[1] else f"Film #{code}"
    year = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 2025
    quality = parts[3] if len(parts) > 3 and parts[3] else "1080p"
    category = parts[4] if len(parts) > 4 and parts[4] else "Film"
    desc = parts[5] if len(parts) > 5 else ""
    movies = MEDIA_DB.setdefault("movies", [])
    movies = [m for m in movies if m["code"].upper() != code]
    entry = {
        "code": code,
        "name": name,
        "description": desc,
        "category": category,
        "year": year,
        "duration": "",
        "quality": quality,
        "rating": 0,
        "is_vip": False,
        "video_url": "",
        "image_url": "",
        "file_id": message.video.file_id,
    }
    movies.insert(0, entry)
    MEDIA_DB["movies"] = movies
    save_json(MEDIA_DB_PATH, MEDIA_DB)
    await safe_send(
        message,
        f"✅ *Film saqlandi!*\\n🔑 Kod: \`#{code}\`\\n🎬 Nomi: *{name}* ({year}, {quality})\\n\\nEndi foydalanuvchilar \`{code}\` yozib darhol tomosha qilishadi!",
    )


@dp.message(F.audio)
async def on_admin_audio(message: types.Message):
    if BOT_MODE != "music" or not is_admin(message.from_user.id):
        return
    title = message.audio.title or message.audio.file_name or f"Trek {len(MEDIA_DB.get('tracks', [])) + 1}"
    artist = message.audio.performer or (message.caption or "Musiqa")
    tid = f"t{len(MEDIA_DB.get('tracks', [])) + 1}_{random.randint(10, 99)}"
    entry = {
        "id": tid,
        "name": title,
        "artist": artist,
        "description": f"{artist} · 0% Reklama · Telegram audio",
        "category": "Yangi",
        "emoji": "🎵",
        "audio_url": "",
        "file_id": message.audio.file_id,
    }
    MEDIA_DB.setdefault("tracks", []).insert(0, entry)
    save_json(MEDIA_DB_PATH, MEDIA_DB)
    await safe_send(
        message,
        f"✅ *Qo‘shiq qo‘shildi!*\\n🎵 *{title}* — {artist}\\n\\nFoydalanuvchilar \`{title.split()[0]}\` deb yozib darhol tinglashlari mumkin!",
    )


@dp.callback_query(F.data == "sub:check")
async def on_sub_check(callback: types.CallbackQuery, bot: Bot):
    if await is_subscribed(bot, callback.from_user.id):
        await callback.answer("Obuna tasdiqlandi! ✅")
        await send_node(callback.message, CONFIG["start_node"], callback.from_user)
    else:
        await callback.answer("Avval barcha kanallarga obuna bo‘ling!", show_alert=True)


@dp.callback_query(F.data == "nav:start")
async def on_nav_start(callback: types.CallbackQuery):
    await send_node(callback.message, CONFIG["start_node"], callback.from_user)
    await callback.answer()


@dp.callback_query(F.data.startswith("fav:"))
async def on_fav_toggle(callback: types.CallbackQuery):
    fav_key = callback.data.split(":", 1)[1]
    added = toggle_fav(callback.from_user.id, fav_key)
    await callback.answer("Saqlanganlarga qo‘shildi ❤️" if added else "Saqlangandan o‘chirildi")
    try:
        if fav_key.startswith("m:"):
            code = fav_key[2:]
            m = next((x for x in MEDIA_DB.get("movies", []) if x["code"].upper() == code.upper()), None)
            if m:
                await callback.message.edit_reply_markup(reply_markup=build_movie_markup(callback.from_user.id, m))
        elif fav_key.startswith("t:"):
            tid = fav_key[2:]
            t = next((x for x in MEDIA_DB.get("tracks", []) if x["id"] == tid), None)
            if t:
                await callback.message.edit_reply_markup(reply_markup=build_track_markup(callback.from_user.id, t))
    except TelegramBadRequest:
        pass


@dp.callback_query(F.data == "mv:list")
async def on_mv_list(callback: types.CallbackQuery):
    await send_movie_list(callback.message)
    await callback.answer()


@dp.callback_query(F.data == "mv:random")
async def on_mv_random(callback: types.CallbackQuery):
    movies = MEDIA_DB.get("movies", [])
    if movies:
        await send_movie(callback.message, callback.from_user.id, random.choice(movies))
    await callback.answer()


@dp.callback_query(F.data.startswith("mv:open:"))
async def on_mv_open(callback: types.CallbackQuery):
    code = callback.data.split(":", 2)[2].upper()
    m = next((x for x in MEDIA_DB.get("movies", []) if x["code"].upper() == code), None)
    if m:
        await send_movie(callback.message, callback.from_user.id, m)
    await callback.answer()


@dp.callback_query(F.data == "tr:random")
async def on_tr_random(callback: types.CallbackQuery):
    tracks = MEDIA_DB.get("tracks", [])
    if tracks:
        await send_track(callback.message, callback.from_user.id, random.choice(tracks))
    await callback.answer()


@dp.callback_query(F.data.startswith("tr:open:"))
async def on_tr_open(callback: types.CallbackQuery):
    tid = callback.data.split(":", 2)[2]
    t = next((x for x in MEDIA_DB.get("tracks", []) if x["id"] == tid), None)
    if t:
        await send_track(callback.message, callback.from_user.id, t)
    await callback.answer()


@dp.callback_query(F.data.startswith("tr:next:"))
async def on_tr_next(callback: types.CallbackQuery):
    tid = callback.data.split(":", 2)[2]
    tracks = MEDIA_DB.get("tracks", [])
    if tracks:
        idx = next((i for i, x in enumerate(tracks) if x["id"] == tid), -1)
        nxt = tracks[(idx + 1) % len(tracks)]
        await send_track(callback.message, callback.from_user.id, nxt)
    await callback.answer()


@dp.callback_query(F.data.startswith("tr:lyrics:"))
async def on_tr_lyrics(callback: types.CallbackQuery):
    tid = callback.data.split(":", 2)[2]
    t = next((x for x in MEDIA_DB.get("tracks", []) if x["id"] == tid), None)
    name = t["name"] if t else "Qo‘shiq"
    await safe_send(callback.message, f"📝 *{name}* — matni:\\n\\n_Matnni admin \`music_db.json\` orqali yoki Genius API ulab avtomatik chiqarishi mumkin._")
    await callback.answer()


@dp.callback_query(F.data.startswith("act:"))
async def on_action_cb(callback: types.CallbackQuery):
    btn_id = callback.data.split(":", 1)[1]
    btn = BUTTONS.get(btn_id)
    if btn:
        await handle_action(callback.message, callback.from_user, btn["action"], btn.get("target", ""))
    await callback.answer()


@dp.callback_query(F.data == "cat:list")
async def on_cat_list(callback: types.CallbackQuery):
    await handle_action(callback.message, callback.from_user, "catalog", "all")
    await callback.answer()


@dp.callback_query(F.data == "cat:cart")
async def on_cat_cart(callback: types.CallbackQuery):
    await handle_action(callback.message, callback.from_user, "cart", "open")
    await callback.answer()


@dp.callback_query(F.data == "cat:clear")
async def on_cat_clear(callback: types.CallbackQuery):
    USER_CARTS[callback.from_user.id] = {}
    USER_PROMOS.pop(callback.from_user.id, None)
    await callback.answer("Savatcha tozalandi")
    await safe_send(callback.message, "🛒 Savatcha tozalandi.", reply_markup=build_catalog_markup(callback.from_user.id))


@dp.callback_query(F.data.startswith("cat:add:"))
async def on_cat_add(callback: types.CallbackQuery):
    idx = int(callback.data.split(":")[2])
    cart = USER_CARTS.setdefault(callback.from_user.id, {})
    cart[idx] = cart.get(idx, 0) + 1
    await callback.answer("Savatchaga qo‘shildi ✅")
    try:
        await callback.message.edit_reply_markup(reply_markup=build_catalog_markup(callback.from_user.id))
    except TelegramBadRequest:
        pass


@dp.callback_query(F.data.startswith("cat:sub:"))
async def on_cat_sub(callback: types.CallbackQuery):
    idx = int(callback.data.split(":")[2])
    cart = USER_CARTS.setdefault(callback.from_user.id, {})
    if cart.get(idx, 0) > 1:
        cart[idx] -= 1
    else:
        cart.pop(idx, None)
    await callback.answer("Yangilandi")
    try:
        await callback.message.edit_reply_markup(reply_markup=build_catalog_markup(callback.from_user.id))
    except TelegramBadRequest:
        pass


@dp.callback_query(F.data == "pay:menu")
async def on_pay_menu(callback: types.CallbackQuery):
    await handle_action(callback.message, callback.from_user, "checkout", "pay")
    await callback.answer()


@dp.callback_query(F.data.startswith("pay:do:"))
async def on_pay_do(callback: types.CallbackQuery, bot: Bot):
    provider_id = callback.data.split(":", 2)[2]
    provider = next((p for p in CONFIG["providers"] if p["id"] == provider_id), {"name": provider_id})
    entries, count, _, discount, delivery, promo_code, total = calc_cart(callback.from_user.id)
    if count == 0:
        await callback.answer("Savatcha bo‘sh!", show_alert=True)
        return
    order_num = f"BU-{random.randint(1000, 9999)}"
    items_text = "\\n".join([f"• {it['emoji']} {it['name']} × {q}" for it, q in entries])
    receipt = "\\n🧾 Elektron chek tayyor." if CONFIG.get("auto_receipt") else ""
    invite = f"\\n🔗 Yopiq kanal: {VIP_CHANNEL_LINK}" if CONFIG.get("auto_invite_channel") and provider_id != "cash" else ""
    promo_line = f"\\n🎁 Promokod ({promo_code}): -{fmt_money(discount)}" if discount > 0 else ""
    summary = (
        f"✅ *Buyurtma qabul qilindi!* ({order_num})\\n\\n"
        f"{items_text}{promo_line}\\n"
        f"🚚 Yetkazish: {'Bepul' if delivery == 0 else fmt_money(delivery)}\\n"
        f"💳 To‘lov: {provider['name']}\\n"
        f"💰 *Jami: {fmt_money(total)}*{receipt}{invite}"
    )
    USER_CARTS[callback.from_user.id] = {}
    USER_PROMOS.pop(callback.from_user.id, None)
    await safe_send(callback.message, summary)
    for admin_id in ADMIN_IDS:
        try:
            phone = USER_PHONES.get(callback.from_user.id, "kiritilmagan")
            await bot.send_message(admin_id, f"🆕 Yangi buyurtma {order_num}\\nMijoz: {callback.from_user.full_name} ({phone})\\nSumma: {fmt_money(total)}\\nUsul: {provider['name']}")
        except Exception:
            pass
    await callback.answer("Buyurtma yuborildi ✅")


@dp.message(F.contact)
async def on_contact(message: types.Message):
    USER_PHONES[message.from_user.id] = message.contact.phone_number
    await safe_send(message, f"✅ Telefon raqamingiz saqlandi: {message.contact.phone_number}")
    await send_node(message, CONFIG["start_node"], message.from_user)


@dp.message(F.location)
async def on_location(message: types.Message):
    await safe_send(message, "✅ Joylashuvingiz qabul qilindi! Kuryerimiz tez orada bog‘lanadi.")
    await send_node(message, CONFIG["start_node"], message.from_user)


@dp.message(F.text)
async def on_text(message: types.Message, bot: Bot):
    track_subscriber(message.from_user.id)
    raw = (message.text or "").strip()
    if not raw:
        return
    if not await is_subscribed(bot, message.from_user.id):
        await safe_send(message, "Avval kanallarga obuna bo‘ling:", reply_markup=build_force_sub_markup())
        return

    low = raw.lower()
    upper = raw.upper()

    # 1. Admin utility commands
    if low == "/stats" and is_admin(message.from_user.id):
        await safe_send(
            message,
            f"📊 *Statistika:*\\n👥 Obunachilar: {len(USER_DB.get('subscribers', []))}\\n🎬 Kinolar: {len(MEDIA_DB.get('movies', []))}\\n🎵 Treklar: {len(MEDIA_DB.get('tracks', []))}",
        )
        return
    if low == "/addkino" and BOT_MODE == "cinema" and is_admin(message.from_user.id):
        await safe_send(
            message,
            "🎥 *Yangi kino qo‘shish:*\\nVideoni shu botga yuboring va izohiga (caption) quyidagicha yozing:\\n\`105 | Film nomi | 2025 | 1080p | Fantastika | Qisqa tavsif\`",
        )
        return
    if low.startswith("/delkino ") and BOT_MODE == "cinema" and is_admin(message.from_user.id):
        target_code = raw.split(None, 1)[1].lstrip("#").upper()
        before = len(MEDIA_DB.get("movies", []))
        MEDIA_DB["movies"] = [m for m in MEDIA_DB.get("movies", []) if m["code"].upper() != target_code]
        save_json(MEDIA_DB_PATH, MEDIA_DB)
        await safe_send(message, f"🗑️ #{target_code} o‘chirildi." if len(MEDIA_DB["movies"]) < before else f"❌ #{target_code} topilmadi.")
        return

    # 2. Check promo code directly typed in chat
    if any(p["code"] == upper for p in CONFIG.get("promo_codes", [])):
        USER_PROMOS[message.from_user.id] = upper
        await safe_send(message, f"🎁 *{upper}* promokodi saqlandi! Savatchada chegirma avtomatik hisoblanadi.")
        return

    # 3. Cinema direct commands & code lookup
    if BOT_MODE == "cinema":
        if low in ("/kodlar", "kodlar", "filmlar", "barcha kodlar"):
            await send_movie_list(message)
            return
        if low in ("/random", "tasodifiy", "random"):
            movies = MEDIA_DB.get("movies", [])
            if movies:
                await send_movie(message, message.from_user.id, random.choice(movies))
            return
        if low in ("/saqlangan", "saqlangan"):
            favs = set(get_favs(message.from_user.id))
            saved = [m for m in MEDIA_DB.get("movies", []) if f"m:{m['code']}" in favs]
            if not saved:
                await safe_send(message, "❤️ Saqlangan filmlar hozircha bo‘sh.")
            else:
                await send_movie_list(message, f"❤️ *Saqlangan filmlaringiz ({len(saved)} ta):*")
            return
        code_q = upper.lstrip("#").replace("KOD ", "").strip()
        movie_match = next((m for m in MEDIA_DB.get("movies", []) if m["code"].upper() == code_q), None)
        if movie_match:
            await send_movie(message, message.from_user.id, movie_match)
            return

    # 4. Music direct commands & search
    if BOT_MODE == "music":
        if low in ("/top", "top", "chart"):
            await send_track_list(message, title="🔥 *TOP Musiqa Chart:*")
            return
        if low in ("/random", "tasodifiy", "random"):
            tracks = MEDIA_DB.get("tracks", [])
            if tracks:
                await send_track(message, message.from_user.id, random.choice(tracks))
            return
        if low in ("/sevimli", "sevimli", "sevimlilar"):
            favs = set(get_favs(message.from_user.id))
            saved = [t for t in MEDIA_DB.get("tracks", []) if f"t:{t['id']}" in favs]
            if not saved:
                await safe_send(message, "❤️ Sevimli qo‘shiqlar ro‘yxatingiz bo‘sh.")
            else:
                await send_track_list(message, saved, f"❤️ *Sevimli treklaringiz ({len(saved)} ta):*")
            return

    # 5. Check slash commands
    if raw.startswith("/"):
        cmd = raw[1:].split()[0].split("@")[0].lower()
        if cmd == "vip" and SHOP_CATALOG:
            await safe_send(message, "👑 *VIP obuna tariflari:*", reply_markup=build_catalog_markup(message.from_user.id))
            return
        if cmd in COMMANDS:
            await send_node(message, COMMANDS[cmd], message.from_user)
            return

    # 6. Match Reply Keyboard button labels
    for btn in BUTTONS.values():
        if btn["text"] == raw:
            await handle_action(message, message.from_user, btn["action"], btn.get("target", ""))
            return

    # 7. Title / genre smart search for Cinema & Music
    if BOT_MODE == "cinema" and len(low) >= 3:
        hits = [
            m for m in MEDIA_DB.get("movies", [])
            if low in m["name"].lower() or low in m.get("category", "").lower() or low in m.get("description", "").lower()
        ]
        if hits:
            kb = InlineKeyboardBuilder()
            for m in hits[:10]:
                kb.row(types.InlineKeyboardButton(text=f"▶️ #{m['code']} · {m['name'][:28]}", callback_data=f"mv:open:{m['code']}"))
            await safe_send(message, f"🔎 *«{raw}»* bo‘yicha {len(hits)} ta film topildi:", reply_markup=kb.as_markup())
            return

    if BOT_MODE == "music" and len(low) >= 2:
        hits = [
            t for t in MEDIA_DB.get("tracks", [])
            if low in t["name"].lower() or low in t.get("category", "").lower() or low in t.get("artist", "").lower() or low in t.get("description", "").lower()
        ]
        if hits:
            await send_track_list(message, hits, f"🔎 *«{raw}»* bo‘yicha {len(hits)} ta trek topildi:")
            return

    # 8. Match keyword auto-reply triggers
    for trig in CONFIG["triggers"]:
        keys = [k.strip().lower() for k in trig["keywords"].split(",") if k.strip()]
        if any(k in low for k in keys):
            await safe_send(message, interpolate(trig["response"], message.from_user))
            if trig.get("target_node"):
                await send_node(message, trig["target_node"], message.from_user)
            return

    # 9. Helpful fallback
    kb = InlineKeyboardBuilder()
    kb.row(types.InlineKeyboardButton(text="🏠 Asosiy menyu", callback_data="nav:start"))
    if BOT_MODE == "cinema":
        kb.row(types.InlineKeyboardButton(text="🔎 Barcha kodlar", callback_data="mv:list"))
        await safe_send(message, f"«{raw}» bo‘yicha film topilmadi. Kino kodini (masalan: 101) yoki nomini yozing:", reply_markup=kb.as_markup())
    elif BOT_MODE == "music":
        kb.row(types.InlineKeyboardButton(text="🎲 Tasodifiy trek", callback_data="tr:random"))
        await safe_send(message, f"«{raw}» bo‘yicha qo‘shiq topilmadi. Ijrochi yoki janr nomini yozing:", reply_markup=kb.as_markup())
    else:
        await safe_send(message, "Xabaringiz qabul qilindi. Menyudan kerakli bo‘limni tanlang:", reply_markup=kb.as_markup())


async def main():
    bot = Bot(token=BOT_TOKEN)
    if CONFIG["commands"]:
        try:
            await bot.set_my_commands([
                BotCommand(command=c["command"][:32], description=c["description"][:256])
                for c in CONFIG["commands"][:20]
            ])
        except Exception:
            pass
    print(f"@{CONFIG['username']} ({BOT_MODE}) ishga tushdi!")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
