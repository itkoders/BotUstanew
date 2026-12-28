export type ServiceCategory =
  | 'Barchasi'
  | 'Bot Nazorati'
  | 'Profil & Soat'
  | 'Sotuv & Rasm'
  | 'Avtomatlashtirish'
  | 'Kanal & Guruh'
  | 'Xavfsizlik'
  | 'Premium & Biznes'
  | 'Mini App & To‘lov'
  | 'Statistika';

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Barchasi',
  'Bot Nazorati',
  'Profil & Soat',
  'Sotuv & Rasm',
  'Avtomatlashtirish',
  'Kanal & Guruh',
  'Xavfsizlik',
  'Premium & Biznes',
  'Mini App & To‘lov',
  'Statistika',
];

export type ClockFontId =
  | 'normal'
  | 'bold'
  | 'mono'
  | 'sans'
  | 'double'
  | 'fullwidth'
  | 'circled'
  | 'superscript'
  | 'subscript';

export type ClockPlacement = 'suffix' | 'prefix' | 'lastname' | 'bio';

export interface ClockFontPreset {
  id: ClockFontId;
  label: string;
  sample: string;
  digits: readonly string[];
}

export const CLOCK_FONT_PRESETS: ClockFontPreset[] = [
  {
    id: 'normal',
    label: 'Oddiy',
    sample: '14:25',
    digits: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  },
  {
    id: 'bold',
    label: 'Qalin',
    sample: '𝟏𝟒:𝟐𝟓',
    digits: ['𝟎', '𝟏', '𝟐', '𝟑', '𝟒', '𝟓', '𝟔', '𝟕', '𝟖', '𝟗'],
  },
  {
    id: 'mono',
    label: 'Mono',
    sample: '𝟷𝟺:𝟸𝟻',
    digits: ['𝟶', '𝟷', '𝟸', '𝟹', '𝟺', '𝟻', '𝟼', '𝟽', '𝟾', '𝟿'],
  },
  {
    id: 'sans',
    label: 'Sans',
    sample: '𝟭𝟰:𝟮𝟱',
    digits: ['𝟬', '𝟭', '𝟮', '𝟯', '𝟰', '𝟱', '𝟲', '𝟳', '𝟴', '𝟵'],
  },
  {
    id: 'double',
    label: 'Future',
    sample: '𝟙𝟜:𝟚𝟝',
    digits: ['𝟘', '𝟙', '𝟚', '𝟛', '𝟜', '𝟝', '𝟞', '𝟟', '𝟠', '𝟡'],
  },
  {
    id: 'fullwidth',
    label: 'Keng',
    sample: '１４:２５',
    digits: ['０', '１', '２', '３', '４', '５', '６', '７', '８', '９'],
  },
  {
    id: 'circled',
    label: 'Doira',
    sample: '①④:②⑤',
    digits: ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'],
  },
  {
    id: 'superscript',
    label: 'Yuqori',
    sample: '¹⁴:²⁵',
    digits: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'],
  },
  {
    id: 'subscript',
    label: 'Pastki',
    sample: '₁₄:₂₅',
    digits: ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'],
  },
];

export const CLOCK_TIMEZONES = [
  { id: 'Asia/Tashkent', label: 'Toshkent (UTC+5)' },
  { id: 'Asia/Samarkand', label: 'Samarqand (UTC+5)' },
  { id: 'Asia/Almaty', label: 'Olmaota (UTC+5)' },
  { id: 'Asia/Dubai', label: 'Dubay (UTC+4)' },
  { id: 'Europe/Moscow', label: 'Moskva (UTC+3)' },
  { id: 'Europe/Istanbul', label: 'Istanbul (UTC+3)' },
  { id: 'Europe/London', label: 'London (UTC+0)' },
  { id: 'America/New_York', label: 'Nyu-York (UTC-5)' },
] as const;

export const CLOCK_SEPARATORS = [
  { id: ' | ', label: '|' },
  { id: ' • ', label: '•' },
  { id: ' — ', label: '—' },
  { id: ' 🕒 ', label: '🕒' },
  { id: ' ⚡️ ', label: '⚡️' },
  { id: ' ✨ ', label: '✨' },
  { id: ' 🌙 ', label: '🌙' },
  { id: ' 💎 ', label: '💎' },
  { id: ' ', label: 'Bo‘sh' },
] as const;

const CLOCK_FULL_EMOJI = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'];
const CLOCK_HALF_EMOJI = ['🕧', '🕜', '🕝', '🕞', '🕟', '🕠', '🕡', '🕢', '🕣', '🕤', '🕥', '🕦'];

export function getAnalogClockEmoji(hour24: number, minute: number): string {
  const idx = hour24 % 12;
  return minute >= 30 ? CLOCK_HALF_EMOJI[idx] : CLOCK_FULL_EMOJI[idx];
}

export function stylizeDigits(text: string, fontId: ClockFontId): string {
  const preset = CLOCK_FONT_PRESETS.find((f) => f.id === fontId) || CLOCK_FONT_PRESETS[0];
  if (preset.id === 'normal') return text;
  return text.replace(/[0-9]/g, (ch) => preset.digits[Number(ch)] ?? ch);
}

export function getZonedParts(date: Date, timeZone: string): {
  hour: number;
  minute: number;
  second: number;
  hhmm: string;
  hhmmss: string;
  dateLabel: string;
  weekday: string;
} {
  try {
    const tf = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = tf.formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    const mm = get('minute');
    const ss = get('second');

    const df = new Intl.DateTimeFormat('uz-UZ', {
      timeZone,
      day: 'numeric',
      month: 'long',
    });
    const wf = new Intl.DateTimeFormat('uz-UZ', {
      timeZone,
      weekday: 'long',
    });

    return {
      hour: Number(hh),
      minute: Number(mm),
      second: Number(ss),
      hhmm: `${hh}:${mm}`,
      hhmmss: `${hh}:${mm}:${ss}`,
      dateLabel: df.format(date),
      weekday: wf.format(date),
    };
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return {
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      hhmm: `${hh}:${mm}`,
      hhmmss: `${hh}:${mm}:${ss}`,
      dateLabel: date.toLocaleDateString('uz-UZ'),
      weekday: '',
    };
  }
}

export interface ClockConfig {
  firstName: string;
  lastName: string;
  bioBase: string;
  timeZone: string;
  fontId: ClockFontId;
  placement: ClockPlacement;
  separator: string;
  includeAnalogEmoji: boolean;
  includeSecondsPreview: boolean;
  autoBioEnabled: boolean;
  autoBioIncludeDate: boolean;
  countdownLabel: string;
  countdownDate: string; // YYYY-MM-DD
  alwaysOnline: boolean;
}

export const DEFAULT_CLOCK_CONFIG: ClockConfig = {
  firstName: 'Azizbek',
  lastName: '',
  bioBase: 'BotUsta · Telegram bot',
  timeZone: 'Asia/Tashkent',
  fontId: 'bold',
  placement: 'suffix',
  separator: ' | ',
  includeAnalogEmoji: true,
  includeSecondsPreview: false,
  autoBioEnabled: true,
  autoBioIncludeDate: true,
  countdownLabel: 'Yangi yilgacha',
  countdownDate: '2027-01-01',
  alwaysOnline: false,
};

export interface BioIdeaPreset {
  id: string;
  label: string;
  emoji: string;
  text: string;
  category: string;
}

export const BIO_IDEA_PRESETS: BioIdeaPreset[] = [
  {
    id: 'bio-botusta',
    label: 'Bot & Mini App',
    emoji: '🤖',
    text: 'BotUsta · Telegram bot',
    category: 'Biznes',
  },
  {
    id: 'bio-seller',
    label: 'Sotuvchi',
    emoji: '🛍️',
    text: 'Buyurtma: @shop_bot · 24/7',
    category: 'Savdo',
  },
  {
    id: 'bio-cinema',
    label: 'Kino admin',
    emoji: '🎬',
    text: 'HD kinolar: @kino_bot',
    category: 'Media',
  },
  {
    id: 'bio-smm',
    label: 'SMM & Reklama',
    emoji: '📈',
    text: 'SMM · Reklama hamkorlik',
    category: 'Marketing',
  },
  {
    id: 'bio-dev',
    label: 'Dasturchi',
    emoji: '💻',
    text: 'Bot & WebApp yarataman',
    category: 'IT',
  },
  {
    id: 'bio-worktime',
    label: 'Ish vaqti',
    emoji: '🕘',
    text: 'Ish: 09:00–20:00 · DM ochiq',
    category: 'Biznes',
  },
  {
    id: 'bio-fast',
    label: 'Tezkor aloqa',
    emoji: '⚡',
    text: 'Shoshilinch: qo‘ng‘iroq',
    category: 'Minimal',
  },
  {
    id: 'bio-clean',
    label: 'Minimal',
    emoji: '✨',
    text: 'Oddiy. Aniq. Ishonchli.',
    category: 'Minimal',
  },
];

export interface AutoReplyKeywordRule {
  id: string;
  keyword: string;
  reply: string;
  enabled: boolean;
}

export interface PersonalAutoReplyConfig {
  enabled: boolean;
  message: string;
  cooldownMinutes: number;
  ignoreGroups: boolean;
  ignoreBots: boolean;
  onlyOffHours: boolean;
  workStartHour: number;
  workEndHour: number;
  rules: AutoReplyKeywordRule[];
}

export const DEFAULT_AUTO_REPLY_CONFIG: PersonalAutoReplyConfig = {
  enabled: true,
  message: 'Assalomu alaykum! Hozir bandman, xabaringizni ko‘rishim bilan javob beraman. Shoshilinch bo‘lsa qo‘ng‘iroq qiling.',
  cooldownMinutes: 0,
  ignoreGroups: true,
  ignoreBots: true,
  onlyOffHours: false,
  workStartHour: 9,
  workEndHour: 19,
  rules: [
    {
      id: 'kw-narx',
      keyword: 'narx',
      reply: 'Assalomu alaykum! Barcha narxlar va katalogimizni ko‘rish uchun botimizga kiring yoki qaysi mahsulot kerakligini yozing.',
      enabled: true,
    },
    {
      id: 'kw-manzil',
      keyword: 'manzil',
      reply: 'Ish vaqtimiz: 09:00–20:00. Manzil va geolokatsiyani bo‘shashim bilan yuboraman.',
      enabled: true,
    },
  ],
};

export interface AutoReplyPreset {
  id: string;
  emoji: string;
  label: string;
  desc: string;
  patch: Partial<PersonalAutoReplyConfig>;
}

export const AUTO_REPLY_PRESETS: AutoReplyPreset[] = [
  {
    id: 'ar-busy',
    emoji: '🤝',
    label: 'Band / Majlisda',
    desc: 'Uchrashuv vaqti uchun xushmuomala javob',
    patch: {
      message: 'Assalomu alaykum! Hozir majlisdaman. Xabaringizni yozib qoldiring, 30–40 daqiqada javob beraman.',
      cooldownMinutes: 60,
      onlyOffHours: false,
    },
  },
  {
    id: 'ar-sales',
    emoji: '🛍️',
    label: 'Savdo menejeri',
    desc: 'Mijozni darhol katalog va botga yo‘naltiradi',
    patch: {
      message: 'Assalomu alaykum! Xush kelibsiz 😊 Tezkor buyurtma va narxlar uchun @sizning_bot ga kiring yoki qaysi mahsulot kerakligini yozing.',
      cooldownMinutes: 30,
      onlyOffHours: false,
      rules: [
        { id: 's-narx', keyword: 'narx', reply: 'Barcha dolzarb narxlar @sizning_bot Mini Ilovasida bor! Savolingiz bo‘lsa yozing.', enabled: true },
        { id: 's-yetkaz', keyword: 'yetkaz', reply: 'Shahar bo‘ylab 1–3 soatda, viloyatlarga 24 soatda yetkazib beramiz!', enabled: true },
      ],
    },
  },
  {
    id: 'ar-offhours',
    emoji: '🌙',
    label: 'Ish vaqtidan tashqari',
    desc: 'Faqat 19:00 dan 09:00 gacha avtomatik ishlaydi',
    patch: {
      message: 'Assalomu alaykum! Hozir ish vaqti tugagan (09:00–19:00). Xabaringiz qabul qilindi, ertaga ertalab birinchi bo‘lib javob beraman.',
      cooldownMinutes: 180,
      onlyOffHours: true,
      workStartHour: 9,
      workEndHour: 19,
    },
  },
  {
    id: 'ar-dev',
    emoji: '💻',
    label: 'Dasturchi / Freelancer',
    desc: 'Loyiha buyurtmalarini tartibli qabul qiladi',
    patch: {
      message: 'Salom! Hozir kod yozish jarayonidaman. Loyiha haqida qisqacha (turi, muddati, byudjet) yozib qoldiring — kechroq batafsil javob beraman.',
      cooldownMinutes: 120,
      onlyOffHours: false,
    },
  },
  {
    id: 'ar-travel',
    emoji: '✈️',
    label: 'Safar / Dam olishda',
    desc: 'Tatil paytida shoshilinch raqam qoldiradi',
    patch: {
      message: 'Assalomu alaykum! Hozir safardaman, Telegramga kamroq kiryapman. Shoshilinch masala bo‘lsa telefon orqali bog‘laning.',
      cooldownMinutes: 360,
      onlyOffHours: false,
    },
  },
  {
    id: 'ar-support',
    emoji: '🎧',
    label: 'Texnik yordam',
    desc: 'Mijozdan buyurtma raqamini so‘rab vaqt tejaydi',
    patch: {
      message: 'Assalomu alaykum! Tezroq yordam berishim uchun buyurtma raqami yoki skrinshot yuboring — tez orada ulanaman.',
      cooldownMinutes: 30,
      onlyOffHours: false,
    },
  },
  {
    id: 'ar-teacher',
    emoji: '📚',
    label: 'O‘qituvchi / Mentor',
    desc: 'Dars vaqti va kurs savollarini tartibli qabul qiladi',
    patch: {
      message: 'Assalomu alaykum! Hozir darsdaman. Kurs yoki dars jadvali haqidagi savolingizni yozib qoldiring, tanaffusda javob beraman.',
      cooldownMinutes: 60,
      onlyOffHours: false,
      rules: [
        { id: 't-kurs', keyword: 'kurs', reply: 'Yangi guruhlarga qabul ochiq! Qaysi daraja yoki yo‘nalish qiziqtiryapti?', enabled: true },
        { id: 't-narx', keyword: 'narx', reply: 'Kurs to‘lovi va chegirmalar ro‘yxatini bo‘shashim bilan yuboraman.', enabled: true },
      ],
    },
  },
  {
    id: 'ar-night',
    emoji: '😴',
    label: 'Tunda / Uyqu rejimi',
    desc: '23:00–08:00 oralig‘ida yumshoq javob beradi',
    patch: {
      message: 'Assalomu alaykum! Hozir dam olish vaqti 🌙 Xabaringizni oldim, ertalab 08:00 dan keyin albatta javob qaytaraman.',
      cooldownMinutes: 360,
      onlyOffHours: true,
      workStartHour: 8,
      workEndHour: 23,
    },
  },
  {
    id: 'ar-sport',
    emoji: '🏋️',
    label: 'Mashg‘ulot / Zalda',
    desc: '1 soatlik bandlik uchun qisqa xushmuomala xabar',
    patch: {
      message: 'Salom! Hozir mashg‘ulotdaman, 1 soat ichida javob beraman 💪 Shoshilinch bo‘lsa qo‘ng‘iroq qiling.',
      cooldownMinutes: 60,
      onlyOffHours: false,
    },
  },
  {
    id: 'ar-smm',
    emoji: '📣',
    label: 'Reklama & Hamkorlik',
    desc: 'Kanal/bloger uchun tayyor reklama yo‘riqnomasi',
    patch: {
      message: 'Assalomu alaykum! Reklama va hamkorlik bo‘yicha yozganingiz uchun rahmat. Loyiha havolasi va kerakli sanani yuboring!',
      cooldownMinutes: 60,
      onlyOffHours: false,
      rules: [
        { id: 'r-reklama', keyword: 'reklama', reply: 'Reklama narxlari va statistika bo‘yicha hozircha "Rejalashtirilgan post" formatida ishlaymiz — havolangizni qoldiring.', enabled: true },
        { id: 'r-hamkor', keyword: 'hamkor', reply: 'Hamkorlik taklifingizni qisqacha yozib qoldiring, albatta ko‘rib chiqamiz!', enabled: true },
      ],
    },
  },
  {
    id: 'ar-cinema',
    emoji: '🎬',
    label: 'Kino / Kontent admin',
    desc: 'Kino so‘raganlarni darhol botga yo‘naltiradi',
    patch: {
      message: 'Salom! Barcha HD kinolar va seriallar @sizning_kino_bot da kod orqali bepul topiladi 🎬 VIP bo‘lim uchun yozib qoldiring.',
      cooldownMinutes: 30,
      onlyOffHours: false,
      rules: [
        { id: 'c-kino', keyword: 'kino', reply: 'Kino kodini @sizning_kino_bot ga yuboring — darhol topib beradi!', enabled: true },
        { id: 'c-vip', keyword: 'vip', reply: 'VIP kanalga obuna bo‘lish uchun shu yerga "VIP" deb qoldiring, admin javob beradi.', enabled: true },
      ],
    },
  },
  {
    id: 'ar-seller-vip',
    emoji: '💎',
    label: 'VIP Do‘kon egasi',
    desc: 'Yangi mijozlarni kutib olib, buyurtmani tezlashtiradi',
    patch: {
      message: 'Assalomu alaykum! Xush kelibsiz 💎 Bugun barcha buyurtmalarga tezkor yetkazish mavjud. Mahsulot nomini yozing yoki katalog botimizga kiring!',
      cooldownMinutes: 30,
      onlyOffHours: false,
      rules: [
        { id: 'v-buyurtma', keyword: 'buyurtma', reply: 'Buyurtma berish uchun mahsulot nomi, soni va telefon raqamingizni qoldiring ✅', enabled: true },
        { id: 'v-dostavka', keyword: 'dostavka', reply: 'Toshkent bo‘ylab 1–3 soatda, viloyatlarga 24 soat ichida yetkazib beramiz!', enabled: true },
      ],
    },
  },
  {
    id: 'ar-taxi',
    emoji: '🚕',
    label: 'Taksi & Kuryer',
    desc: 'Manzil va telefonni avtomatik qabul qiladi',
    patch: {
      message: 'Assalomu alaykum! Qayerdan qayerga borasiz? Lokatsiya va telefon raqamingizni qoldiring — eng yaqin haydovchi darhol bog‘lanadi 🚕',
      cooldownMinutes: 0,
      onlyOffHours: false,
      rules: [
        { id: 'tx-narx', keyword: 'narx', reply: 'Narx masofaga qarab hisoblanadi — qayerdan qayerga ekanini yozing, darhol aytamiz!', enabled: true },
        { id: 'tx-lok', keyword: 'lokatsiya', reply: 'Telegram orqali joriy lokatsiyangizni tashlang — mashina 5–10 daqiqada yetib boradi.', enabled: true },
      ],
    },
  },
  {
    id: 'ar-barber',
    emoji: '💇',
    label: 'Salon / Sartaroshxona',
    desc: 'Navbatga yozish va narxlarni avtomatik yuboradi',
    patch: {
      message: 'Salom! Navbatga yozilish uchun xizmat turi, qaysi kun va soat qulayligini yozing — tezda tasdiqlaymiz ✂️',
      cooldownMinutes: 15,
      onlyOffHours: false,
      rules: [
        { id: 'br-navbat', keyword: 'navbat', reply: 'Bo‘sh vaqtlarimiz har kuni 10:00–21:00. Qaysi soatga yozilmoqchisiz?', enabled: true },
        { id: 'br-narx', keyword: 'narx', reply: 'Barcha xizmatlar narxnomasi va ustalar profilini botimizdan ko‘rishingiz mumkin!', enabled: true },
      ],
    },
  },
  {
    id: 'ar-auto-service',
    emoji: '🔧',
    label: 'Avto-servis & Usta',
    desc: 'Mashina rusumi va muammosini oldindan yig‘adi',
    patch: {
      message: 'Assalomu alaykum! Mashina rusumi, yili va qaysi xizmat kerakligini yozing — usta ko‘rib darhol javob beradi 🔧',
      cooldownMinutes: 15,
      onlyOffHours: false,
      rules: [
        { id: 'as-diag', keyword: 'diagnostika', reply: 'Kompyuter diagnostikasi har kuni 09:00–19:00 ishlaydi. Kelishdan oldin vaqt band qiling!', enabled: true },
        { id: 'as-zapchast', keyword: 'zapchast', reply: 'Qaysi qism kerakligini va mashina VIN/modelini yozing — ombordan tekshirib beramiz.', enabled: true },
      ],
    },
  },
  {
    id: 'ar-edu-course',
    emoji: '🎓',
    label: 'Kurs / Repetitor',
    desc: 'O‘quvchilarni dars jadvali va to‘lovga yo‘naltiradi',
    patch: {
      message: 'Assalomu alaykum! Kursga yozilish uchun ismingiz, darajangiz va telefon raqamingizni yozib qoldiring 🎓',
      cooldownMinutes: 20,
      onlyOffHours: false,
      rules: [
        { id: 'ed-bepul', keyword: 'sinov', reply: 'Ha, birinchi tanishuv darsimiz bepul! Qaysi kun kelish qulay?', enabled: true },
        { id: 'ed-narx', keyword: 'narx', reply: 'Guruh va individual darslar narxlarini qisqacha yuboramiz — qaysi yo‘nalish qiziqtiryapti?', enabled: true },
      ],
    },
  },
];

export interface AutoReplyIdea {
  id: string;
  emoji: string;
  title: string;
  tip: string;
  keyword: string;
  reply: string;
}

export const AUTO_REPLY_IDEAS: AutoReplyIdea[] = [
  {
    id: 'idea-katalog',
    emoji: '🛍️',
    title: 'Katalog havolasi',
    tip: 'Har «katalog» yoki «narx» degan xabarda avtomatik bot linkini bering.',
    keyword: 'katalog',
    reply: 'Barcha mahsulotlar va rasmli narxlar @sizning_bot Mini Ilovasida! Qaysi mahsulot yoqqanini yozing.',
  },
  {
    id: 'idea-dostavka',
    emoji: '🚚',
    title: 'Yetkazib berish vaqti',
    tip: 'Eng ko‘p beriladigan savolga darhol javob berib, vaqt tejang.',
    keyword: 'dostavka',
    reply: 'Shahar ichida 1–3 soatda, viloyatlarga BTS/EMU orqali 1–2 kunda yetkazib beramiz.',
  },
  {
    id: 'idea-tolov',
    emoji: '💳',
    title: 'To‘lov usullari',
    tip: 'Click, Payme, Uzum va naqd to‘lov borligini avtomatik bildiring.',
    keyword: 'tolov',
    reply: 'Click, Payme, Uzum, karta yoki naqd to‘lov qabul qilamiz. Chekni yuborsangiz darhol tasdiqlaymiz.',
  },
  {
    id: 'idea-lokatsiya',
    emoji: '📍',
    title: 'Manzil & ish vaqti',
    tip: 'Mijoz kelishdan oldin ish soatlarini bilsin.',
    keyword: 'manzil',
    reply: 'Ish vaqtimiz: har kuni 09:00–20:00. Aniq manzil va xaritani bo‘shashim bilan yuboraman.',
  },
  {
    id: 'idea-chegirma',
    emoji: '🎁',
    title: 'Promokod taklifi',
    tip: 'Yangi mijozni birinchi xaridga undaydigan kichik bonus.',
    keyword: 'chegirma',
    reply: 'Birinchi buyurtmaga START promokodi orqali chegirma mavjud! Qaysi mahsulotni tanladingiz?',
  },
  {
    id: 'idea-vip',
    emoji: '👑',
    title: 'VIP / Obuna yo‘riqnomasi',
    tip: 'Kino va kurs adminlari uchun tezkor obuna yo‘naltirish.',
    keyword: 'vip',
    reply: 'VIP bo‘limda reklamasiz yangi kontentlar va eksklyuziv materiallar bor. To‘lov tafsilotini yuboraman.',
  },
  {
    id: 'idea-nasiya',
    emoji: '💳',
    title: 'Nasiya / bo‘lib to‘lash',
    tip: '3/6/12 oylik bo‘lib to‘lash so‘ragan mijozga darhol shartlarni yuboradi.',
    keyword: 'nasiya',
    reply: 'Ha, 3, 6 va 12 oylik qulay nasiya mavjud! Qaysi mahsulot va necha oyga qiziqyapsiz?',
  },
  {
    id: 'idea-manzil',
    emoji: '📍',
    title: 'Manzil va ish vaqti',
    tip: 'Do‘kon/ofis qayerda deb so‘raganda xarita va telefonni yuboradi.',
    keyword: 'manzil',
    reply: 'Biz har kuni 09:00–20:00 ishlaymiz. Aniq manzil va xarita havolasi botimizning «Aloqa» bo‘limida!',
  },
  {
    id: 'idea-kafolat',
    emoji: '🛡️',
    title: 'Kafolat va almashtirish',
    tip: 'Mijoz ishonchini oshirish uchun kafolat shartlarini avtomatik tushuntiradi.',
    keyword: 'kafolat',
    reply: 'Barcha mahsulotlarga rasmiy kafolat beriladi. Agar muammo chiqsa, 14 kun ichida tekshirib almashtirib beramiz.',
  },
  {
    id: 'idea-chek',
    emoji: '🧾',
    title: 'To‘lov cheki qabuli',
    tip: '«to‘ladim» yoki «chek» yozgan mijozni tezroq tasdiqlashga yo‘naltiradi.',
    keyword: 'chek',
    reply: 'Rahmat! Chek rasmini va buyurtma raqamingizni shu yerga qoldiring — tez orada tekshirib tasdiqlaymiz.',
  },
  {
    id: 'idea-band',
    emoji: '📅',
    title: 'Vaqt / qabul band qilish',
    tip: 'Salon, klinika yoki usta uchun kerakli kun va soatni avtomatik so‘raydi.',
    keyword: 'yozil',
    reply: 'Albatta! Qaysi xizmat kerak, ismingiz va qaysi kun/soat qulayligini yozib qoldiring.',
  },
  {
    id: 'idea-uzluksiz-chat',
    emoji: '⚡',
    title: 'Salomga tezkor davomli javob',
    tip: 'Uzluksiz rejimda mijoz birinchi salom yozishi bilan suhbatni boshlab yuboradi.',
    keyword: 'salom',
    reply: 'Assalomu alaykum! Xush kelibsiz — qaysi savol yoki buyurtma bo‘yicha yordam bera olaman?',
  },
  {
    id: 'idea-size',
    emoji: '👕',
    title: 'O‘lcham va rang maslahati',
    tip: 'Kiyim va poyabzal do‘konlarida eng ko‘p beriladigan razmer savoliga javob.',
    keyword: 'razmer',
    reply: 'Bo‘yingiz va vazningizni (yoki oyoq uzunligini) yozing — eng mos razmerni aniq tanlab beramiz!',
  },
  {
    id: 'idea-tarif',
    emoji: '💎',
    title: 'Tariflar ro‘yxati',
    tip: 'Bot yoki xizmat obuna narxlarini so‘raganda darhol taqdim etadi.',
    keyword: 'tarif',
    reply: 'Start (Bepul), Profil Plus, Pro va VIP tariflarimiz mavjud. Qaysi imkoniyatlar kerakligini yozing — eng mosini tavsiya qilamiz!',
  },
  {
    id: 'idea-video-review',
    emoji: '🎥',
    title: 'Real video va rasmlar',
    tip: 'Mijoz mahsulotni jonli ko‘rmoqchi bo‘lganda ishonchli javob.',
    keyword: 'rasm',
    reply: 'Albatta! Hozir real rasm va qisqa videosini yuboramiz. Qaysi model yoki rang qiziqtiryapti?',
  },
  {
    id: 'idea-urgent',
    emoji: '🚨',
    title: 'Shoshilinch aloqa',
    tip: 'Tezkor yordam kerak bo‘lgan mijozga bevosita qo‘ng‘iroq raqamini ko‘rsatadi.',
    keyword: 'shoshilinch',
    reply: 'Shoshilinch masala bo‘lsa telefon raqamingizni qoldiring yoki «qo‘ng‘iroq» deb yozing — birinchi bo‘lib bog‘lanamiz!',
  },
  {
    id: 'idea-referal',
    emoji: '🤝',
    title: 'Do‘st taklif bonusi',
    tip: 'Mavjud mijozlarni yangi mijoz olib kelishga rag‘batlantiradi.',
    keyword: 'bonus',
    reply: 'Do‘stingizni taklif qilsangiz, ikkalangizga ham keyingi buyurtmada maxsus chegirma beramiz 🎁',
  },
  {
    id: 'idea-wholesale',
    emoji: '📦',
    title: 'Optom / ulgurji narxlar',
    tip: 'Katta hajmda sotib oluvchilarni alohida VIP menejerga yo‘naltiradi.',
    keyword: 'optom',
    reply: 'Ulgurji (optom) xaridlar uchun maxsus arzon narxlar mavjud! Nechta dona kerakligini yozing.',
  },
];

export interface ClockTemplatePreset {
  id: string;
  emoji: string;
  name: string;
  tag: string;
  category: 'Biznes' | 'Minimal' | 'Zamonaviy' | 'Xalqaro' | 'Savdo';
  config: Partial<ClockConfig>;
  recommendedAutoReplyId?: string;
}

export const CLOCK_TEMPLATES: ClockTemplatePreset[] = [
  {
    id: 'tpl-biz-ceo',
    emoji: '💼',
    name: 'Biznes Direktor',
    tag: 'Qalin · Bio sana',
    category: 'Biznes',
    config: { fontId: 'bold', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Founder · Hamkorlik uchun yozing', timeZone: 'Asia/Tashkent' },
    recommendedAutoReplyId: 'ar-busy',
  },
  {
    id: 'tpl-minimal-pro',
    emoji: '🫧',
    name: 'Minimalist Pro',
    tag: 'Yuqori raqam',
    category: 'Minimal',
    config: { fontId: 'superscript', placement: 'suffix', separator: ' ', includeAnalogEmoji: false, autoBioEnabled: false, bioBase: 'Toshkent' },
  },
  {
    id: 'tpl-future-tech',
    emoji: '💎',
    name: 'Future Tech',
    tag: 'Ikki chiziqli',
    category: 'Zamonaviy',
    config: { fontId: 'double', placement: 'suffix', separator: ' 💎 ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Digital · BotUsta', alwaysOnline: true },
  },
  {
    id: 'tpl-dev-live',
    emoji: '👨‍💻',
    name: 'Dasturchi Live',
    tag: 'Mono terminal',
    category: 'Zamonaviy',
    config: { fontId: 'mono', placement: 'suffix', separator: ' • ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Full-Stack · Code 24/7' },
    recommendedAutoReplyId: 'ar-dev',
  },
  {
    id: 'tpl-sales-24',
    emoji: '🛍️',
    name: 'Sotuvchi 24/7',
    tag: 'Sans · Avto-javob',
    category: 'Savdo',
    config: { fontId: 'sans', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: false, bioBase: 'Buyurtma: 09:00–22:00 · @bot' },
    recommendedAutoReplyId: 'ar-sales',
  },
  {
    id: 'tpl-night-vip',
    emoji: '🌙',
    name: 'Tungi Rejim',
    tag: 'Oy emoji',
    category: 'Zamonaviy',
    config: { fontId: 'sans', placement: 'suffix', separator: ' 🌙 ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Tungi onlayn · Tinchlik' },
    recommendedAutoReplyId: 'ar-offhours',
  },
  {
    id: 'tpl-flash-energy',
    emoji: '⚡️',
    name: 'Tezkor Energiya',
    tag: 'Chaqmoq uslubi',
    category: 'Zamonaviy',
    config: { fontId: 'bold', placement: 'prefix', separator: ' ⚡️ ', includeAnalogEmoji: false, autoBioEnabled: false, alwaysOnline: true },
  },
  {
    id: 'tpl-fullwidth-lux',
    emoji: '✨',
    name: 'Keng Shrift VIP',
    tag: 'Fullwidth',
    category: 'Minimal',
    config: { fontId: 'fullwidth', placement: 'suffix', separator: ' ✨ ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'VIP xizmat & konsalting' },
  },
  {
    id: 'tpl-circled-fun',
    emoji: '🔵',
    name: 'Doirali Raqam',
    tag: 'Kreaktiv',
    category: 'Zamonaviy',
    config: { fontId: 'circled', placement: 'suffix', separator: ' • ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: false, bioBase: 'Kreativ dizayn & SMM' },
  },
  {
    id: 'tpl-subscript-clean',
    emoji: '🌿',
    name: 'Sokin Pastki',
    tag: 'Ultra minimal',
    category: 'Minimal',
    config: { fontId: 'subscript', placement: 'suffix', separator: ' ', includeAnalogEmoji: false, autoBioEnabled: false, bioBase: 'Kam gap — ko‘p ish' },
  },
  {
    id: 'tpl-lastname-only',
    emoji: '🪪',
    name: 'Familiya Soat',
    tag: 'Toza ism',
    category: 'Biznes',
    config: { fontId: 'bold', placement: 'lastname', separator: ' ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Rasmiy akkaunt' },
  },
  {
    id: 'tpl-bio-only',
    emoji: '📌',
    name: 'Faqat Bio da',
    tag: 'Rasmiy profil',
    category: 'Minimal',
    config: { fontId: 'sans', placement: 'bio', separator: ' | ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'Toshkent' },
  },
  {
    id: 'tpl-dubai-time',
    emoji: '🏜️',
    name: 'Dubay Vaqti',
    tag: 'UTC+4',
    category: 'Xalqaro',
    config: { fontId: 'sans', placement: 'suffix', separator: ' • ', includeAnalogEmoji: true, timeZone: 'Asia/Dubai', bioBase: 'Dubai Live · Biznes' },
    recommendedAutoReplyId: 'ar-travel',
  },
  {
    id: 'tpl-moscow-time',
    emoji: '🧭',
    name: 'Moskva Vaqti',
    tag: 'UTC+3',
    category: 'Xalqaro',
    config: { fontId: 'bold', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true, timeZone: 'Europe/Moscow', bioBase: 'Moskva vaqti bo‘yicha aloqada' },
  },
  {
    id: 'tpl-istanbul-time',
    emoji: '🌉',
    name: 'Istanbul Vibe',
    tag: 'UTC+3',
    category: 'Xalqaro',
    config: { fontId: 'mono', placement: 'suffix', separator: ' ✨ ', includeAnalogEmoji: false, timeZone: 'Europe/Istanbul', bioBase: 'Istanbul · Kargo & Import' },
    recommendedAutoReplyId: 'ar-sales',
  },
  {
    id: 'tpl-london-time',
    emoji: '🌍',
    name: 'London Global',
    tag: 'UTC+0',
    category: 'Xalqaro',
    config: { fontId: 'normal', placement: 'suffix', separator: ' — ', includeAnalogEmoji: true, timeZone: 'Europe/London', bioBase: 'UK Time · Global projects' },
  },
  {
    id: 'tpl-countdown-goal',
    emoji: '🎯',
    name: 'Maqsad Sanagichi',
    tag: 'Countdown Bio',
    category: 'Biznes',
    config: { fontId: 'sans', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: false, bioBase: 'Focus mode', countdownLabel: 'Yangi yilgacha', countdownDate: '2027-01-01' },
  },
  {
    id: 'tpl-support-lead',
    emoji: '🎧',
    name: 'Yordam Menejer',
    tag: 'Tezkor aloqa',
    category: 'Savdo',
    config: { fontId: 'normal', placement: 'suffix', separator: ' 🕒 ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: false, bioBase: 'Yordam xizmati · Tez javob', alwaysOnline: true },
    recommendedAutoReplyId: 'ar-support',
  },
];

export function formatCountdownDays(targetDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;
  const target = new Date(`${targetDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const diff = target.getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function renderClockPreview(cfg: ClockConfig, now: Date) {
  const parts = getZonedParts(now, cfg.timeZone);
  const rawTime = cfg.includeSecondsPreview ? parts.hhmmss : parts.hhmm;
  const styled = stylizeDigits(rawTime, cfg.fontId);
  const clockEmoji = cfg.includeAnalogEmoji ? `${getAnalogClockEmoji(parts.hour, parts.minute)} ` : '';
  const clockToken = `${clockEmoji}${styled}`;
  const cleanName = cfg.firstName.trim() || 'Ismingiz';
  const cleanLast = cfg.lastName.trim();

  let displayFirst = cleanName;
  let displayLast = cleanLast;

  if (cfg.placement === 'suffix') {
    displayFirst = `${cleanName}${cfg.separator}${clockToken}`;
  } else if (cfg.placement === 'prefix') {
    displayFirst = `${clockToken}${cfg.separator}${cleanName}`;
  } else if (cfg.placement === 'lastname') {
    displayLast = cleanLast ? `${cleanLast}${cfg.separator}${clockToken}` : clockToken;
  }

  // Smart Telegram Bio fit (max 70 chars — never slices words in half)
  const smartTrim = (text: string, maxLen: number): string => {
    const clean = text.trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastBreak = Math.max(cut.lastIndexOf(' · '), cut.lastIndexOf(' '), cut.lastIndexOf('-'));
    return (lastBreak > 20 ? cut.slice(0, lastBreak) : cut).trim();
  };

  const baseBio = cfg.bioBase.trim();
  const timePart = cfg.placement === 'bio' ? `🕒 ${styled}` : '';
  const datePart = (cfg.placement === 'bio' || cfg.autoBioEnabled) && cfg.autoBioIncludeDate ? parts.dateLabel : '';
  const rawCountdownDays =
    (cfg.placement === 'bio' || cfg.autoBioEnabled) && cfg.countdownLabel.trim() && cfg.countdownDate
      ? formatCountdownDays(cfg.countdownDate)
      : null;
  const cdFull = rawCountdownDays !== null ? `${cfg.countdownLabel.trim()}: ${rawCountdownDays} kun` : '';
  const cdShort = rawCountdownDays !== null ? `${cfg.countdownLabel.trim()}: ${rawCountdownDays}k` : '';

  const candidates = [
    [baseBio, timePart, datePart, cdFull].filter(Boolean).join(' · '),
    [baseBio, timePart, datePart, cdShort].filter(Boolean).join(' · '),
    [baseBio, timePart, cdFull].filter(Boolean).join(' · '),
    [baseBio, timePart, datePart].filter(Boolean).join(' · '),
    [baseBio, timePart].filter(Boolean).join(' · '),
  ];

  let bioText = candidates.find((c) => c.length <= 70) || smartTrim(candidates[0] || baseBio, 70);
  const bioOverflowed = candidates[0].length > 70;

  return {
    displayFirst: displayFirst.slice(0, 64),
    displayLast: displayLast.slice(0, 64),
    bioText,
    bioOverflowed,
    rawTime: parts.hhmmss,
    dateLabel: parts.dateLabel,
    weekday: parts.weekday,
    clockToken,
  };
}

// Safely escape any JS string into a Python double-quoted string literal (prevents injection)
export function pyStr(value: string): string {
  return JSON.stringify(String(value ?? ''))
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildClockScript(cfg: ClockConfig): string {
  const preset = CLOCK_FONT_PRESETS.find((f) => f.id === cfg.fontId) || CLOCK_FONT_PRESETS[0];
  const digitsPy = `[${preset.digits.map((d) => pyStr(d)).join(', ')}]`;
  const tz = CLOCK_TIMEZONES.some((t) => t.id === cfg.timeZone) ? cfg.timeZone : 'Asia/Tashkent';

  return `"""
BotUsta — Shaxsiy Telegram profil uchun real ishlaydigan SOAT + AVTO-BIO skripti
O'rnatish: pip install telethon python-dotenv tzdata
Ishga tushirish: python botusta_soat.py

MUHIM: API_ID va API_HASH ni my.telegram.org saytidan olib, .env faylga yozing.
Hech qachon API_HASH yoki .session faylni birovga bermang!
"""
import asyncio
import os
from datetime import datetime, date
from zoneinfo import ZoneInfo
from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.tl.functions.account import UpdateProfileRequest, UpdateStatusRequest
from telethon.errors import FloodWaitError

load_dotenv()

API_ID = int(os.environ["TG_API_ID"])
API_HASH = os.environ["TG_API_HASH"]
SESSION_NAME = os.getenv("TG_SESSION_NAME", "botusta_soat")

TIME_ZONE = ${pyStr(tz)}
BASE_FIRST_NAME = ${pyStr(cfg.firstName.trim() || 'Ismingiz')}
BASE_LAST_NAME = ${pyStr(cfg.lastName.trim())}
BIO_BASE = ${pyStr(cfg.bioBase.trim())}
PLACEMENT = ${pyStr(cfg.placement)}  # suffix | prefix | lastname | bio
SEPARATOR = ${pyStr(cfg.separator)}
USE_ANALOG_EMOJI = ${cfg.includeAnalogEmoji ? 'True' : 'False'}
AUTO_BIO = ${cfg.autoBioEnabled ? 'True' : 'False'}
BIO_INCLUDE_DATE = ${cfg.autoBioIncludeDate ? 'True' : 'False'}
COUNTDOWN_LABEL = ${pyStr(cfg.countdownLabel.trim())}
COUNTDOWN_DATE = ${pyStr(cfg.countdownDate.trim())}
ALWAYS_ONLINE = ${cfg.alwaysOnline ? 'True' : 'False'}

DIGITS = ${digitsPy}
CLOCK_FULL = ["🕛", "🕐", "🕑", "🕒", "🕓", "🕔", "🕕", "🕖", "🕗", "🕘", "🕙", "🕚"]
CLOCK_HALF = ["🕧", "🕜", "🕝", "🕞", "🕟", "🕠", "🕡", "🕢", "🕣", "🕤", "🕥", "🕦"]
MONTHS_UZ = [
    "", "yanvar", "fevral", "mart", "aprel", "may", "iyun",
    "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
]

def stylize(text: str) -> str:
    return "".join(DIGITS[int(ch)] if ch.isdigit() else ch for ch in text)

def build_profile(now: datetime):
    hhmm = now.strftime("%H:%M")
    styled = stylize(hhmm)
    emoji = ""
    if USE_ANALOG_EMOJI:
        idx = now.hour % 12
        emoji = (CLOCK_HALF[idx] if now.minute >= 30 else CLOCK_FULL[idx]) + " "
    token = f"{emoji}{styled}"

    first = BASE_FIRST_NAME
    last = BASE_LAST_NAME
    if PLACEMENT == "suffix":
        first = f"{BASE_FIRST_NAME}{SEPARATOR}{token}"[:64]
    elif PLACEMENT == "prefix":
        first = f"{token}{SEPARATOR}{BASE_FIRST_NAME}"[:64]
    elif PLACEMENT == "lastname":
        last = (f"{BASE_LAST_NAME}{SEPARATOR}{token}" if BASE_LAST_NAME else token)[:64]

    bio_parts = []
    if BIO_BASE:
        bio_parts.append(BIO_BASE)
    if PLACEMENT == "bio":
        bio_parts.append(f"🕒 {styled}")
    if AUTO_BIO or PLACEMENT == "bio":
        if BIO_INCLUDE_DATE:
            bio_parts.append(f"{now.day}-{MONTHS_UZ[now.month]}")
        if COUNTDOWN_LABEL and COUNTDOWN_DATE:
            try:
                y, m, d = [int(x) for x in COUNTDOWN_DATE.split("-")]
                days_left = max(0, (date(y, m, d) - now.date()).days)
                bio_parts.append(f"{COUNTDOWN_LABEL}: {days_left} kun")
            except ValueError:
                pass
    bio = " · ".join(bio_parts)[:70]
    return first, last, bio

async def main():
    client = TelegramClient(SESSION_NAME, API_ID, API_HASH)
    await client.start()
    print("BotUsta jonli soat ishga tushdi! To'xtatish: Ctrl+C")
    last_stamp = ""

    while True:
        try:
            now = datetime.now(ZoneInfo(TIME_ZONE))
            stamp = now.strftime("%Y-%m-%d %H:%M")
            if stamp != last_stamp:
                first, last, bio = build_profile(now)
                kwargs = {"first_name": first, "last_name": last}
                if AUTO_BIO or PLACEMENT == "bio":
                    kwargs["about"] = bio
                await client(UpdateProfileRequest(**kwargs))
                if ALWAYS_ONLINE:
                    await client(UpdateStatusRequest(offline=False))
                last_stamp = stamp
                print(f"[{now.strftime('%H:%M:%S')}] Yangilandi: {first} | {last}")
            # Keyingi daqiqa boshigacha kutish (FloodWait dan himoya)
            sleep_sec = max(2, 60 - now.second)
            await asyncio.sleep(sleep_sec)
        except FloodWaitError as e:
            print(f"FloodWait: {e.seconds} soniya kutilmoqda...")
            await asyncio.sleep(e.seconds + 2)
        except Exception as exc:
            print("Xatolik:", exc)
            await asyncio.sleep(10)

if __name__ == "__main__":
    asyncio.run(main())
`;
}

export function buildPersonalSuiteScript(
  cfg: ClockConfig,
  autoReply: PersonalAutoReplyConfig,
): string {
  const preset = CLOCK_FONT_PRESETS.find((f) => f.id === cfg.fontId) || CLOCK_FONT_PRESETS[0];
  const digitsPy = `[${preset.digits.map((d) => pyStr(d)).join(', ')}]`;
  const tz = CLOCK_TIMEZONES.some((t) => t.id === cfg.timeZone) ? cfg.timeZone : 'Asia/Tashkent';
  const rulesPy = `[${autoReply.rules
    .filter((r) => r.enabled && r.keyword.trim() && r.reply.trim())
    .map((r) => `(${pyStr(r.keyword.trim().toLowerCase())}, ${pyStr(r.reply.trim())})`)
    .join(', ')}]`;

  return `"""
BotUsta — TO'LIQ SHAXSIY PROFIL TO'PLAMI (Jonli Soat + Avto-Bio + Avto-Javob)
O'rnatish: pip install telethon python-dotenv tzdata
Ishga tushirish: python botusta_profil_suite.py

Birinchi marta ishga tushirganingizda telefon raqam va kelgan SMS/Telegram kodni
so'raydi. Shundan so'ng 24/7 avtomatik ishlaydi!
"""
import asyncio
import os
import time
from datetime import datetime, date
from zoneinfo import ZoneInfo
from dotenv import load_dotenv
from telethon import TelegramClient, events
from telethon.tl.functions.account import UpdateProfileRequest, UpdateStatusRequest
from telethon.errors import FloodWaitError

load_dotenv()

API_ID = int(os.environ["TG_API_ID"])
API_HASH = os.environ["TG_API_HASH"]
SESSION_NAME = os.getenv("TG_SESSION_NAME", "botusta_profil_suite")

TIME_ZONE = ${pyStr(tz)}
BASE_FIRST_NAME = ${pyStr(cfg.firstName.trim() || 'Ismingiz')}
BASE_LAST_NAME = ${pyStr(cfg.lastName.trim())}
BIO_BASE = ${pyStr(cfg.bioBase.trim())}
PLACEMENT = ${pyStr(cfg.placement)}
SEPARATOR = ${pyStr(cfg.separator)}
USE_ANALOG_EMOJI = ${cfg.includeAnalogEmoji ? 'True' : 'False'}
AUTO_BIO = ${cfg.autoBioEnabled ? 'True' : 'False'}
BIO_INCLUDE_DATE = ${cfg.autoBioIncludeDate ? 'True' : 'False'}
COUNTDOWN_LABEL = ${pyStr(cfg.countdownLabel.trim())}
COUNTDOWN_DATE = ${pyStr(cfg.countdownDate.trim())}
ALWAYS_ONLINE = ${cfg.alwaysOnline ? 'True' : 'False'}

AUTO_REPLY_ENABLED = ${autoReply.enabled ? 'True' : 'False'}
AUTO_REPLY_MESSAGE = ${pyStr(autoReply.message.trim())}
COOLDOWN_SEC = ${Math.max(0, Math.round(autoReply.cooldownMinutes * 60))}  # 0 = uzluksiz (har bir xabarga)
IGNORE_BOTS = ${autoReply.ignoreBots ? 'True' : 'False'}
ONLY_OFF_HOURS = ${autoReply.onlyOffHours ? 'True' : 'False'}
WORK_START = ${Math.min(23, Math.max(0, Math.round(autoReply.workStartHour)))}
WORK_END = ${Math.min(23, Math.max(0, Math.round(autoReply.workEndHour)))}
KEYWORD_RULES = ${rulesPy}

DIGITS = ${digitsPy}
CLOCK_FULL = ["🕛", "🕐", "🕑", "🕒", "🕓", "🕔", "🕕", "🕖", "🕗", "🕘", "🕙", "🕚"]
CLOCK_HALF = ["🕧", "🕜", "🕝", "🕞", "🕟", "🕠", "🕡", "🕢", "🕣", "🕤", "🕥", "🕦"]
MONTHS_UZ = [
    "", "yanvar", "fevral", "mart", "aprel", "may", "iyun",
    "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
]

last_replied = {}

def stylize(text: str) -> str:
    return "".join(DIGITS[int(ch)] if ch.isdigit() else ch for ch in text)

def is_work_hours(hour: int) -> bool:
    if WORK_START <= WORK_END:
        return WORK_START <= hour < WORK_END
    return hour >= WORK_START or hour < WORK_END

def build_profile(now: datetime):
    hhmm = now.strftime("%H:%M")
    styled = stylize(hhmm)
    emoji = ""
    if USE_ANALOG_EMOJI:
        idx = now.hour % 12
        emoji = (CLOCK_HALF[idx] if now.minute >= 30 else CLOCK_FULL[idx]) + " "
    token = f"{emoji}{styled}"
    first, last = BASE_FIRST_NAME, BASE_LAST_NAME
    if PLACEMENT == "suffix":
        first = f"{BASE_FIRST_NAME}{SEPARATOR}{token}"[:64]
    elif PLACEMENT == "prefix":
        first = f"{token}{SEPARATOR}{BASE_FIRST_NAME}"[:64]
    elif PLACEMENT == "lastname":
        last = (f"{BASE_LAST_NAME}{SEPARATOR}{token}" if BASE_LAST_NAME else token)[:64]

    bio_parts = []
    if BIO_BASE:
        bio_parts.append(BIO_BASE)
    if PLACEMENT == "bio":
        bio_parts.append(f"🕒 {styled}")
    if AUTO_BIO or PLACEMENT == "bio":
        if BIO_INCLUDE_DATE:
            bio_parts.append(f"{now.day}-{MONTHS_UZ[now.month]}")
        if COUNTDOWN_LABEL and COUNTDOWN_DATE:
            try:
                y, m, d = [int(x) for x in COUNTDOWN_DATE.split("-")]
                bio_parts.append(f"{COUNTDOWN_LABEL}: {max(0, (date(y, m, d) - now.date()).days)} kun")
            except ValueError:
                pass
    return first, last, " · ".join(bio_parts)[:70]

async def clock_loop(client: TelegramClient):
    last_stamp = ""
    while True:
        try:
            now = datetime.now(ZoneInfo(TIME_ZONE))
            stamp = now.strftime("%Y-%m-%d %H:%M")
            if stamp != last_stamp:
                first, last, bio = build_profile(now)
                kwargs = {"first_name": first, "last_name": last}
                if AUTO_BIO or PLACEMENT == "bio":
                    kwargs["about"] = bio
                await client(UpdateProfileRequest(**kwargs))
                if ALWAYS_ONLINE:
                    await client(UpdateStatusRequest(offline=False))
                last_stamp = stamp
                print(f"[{now.strftime('%H:%M')}] Profil yangilandi: {first}")
            await asyncio.sleep(max(2, 60 - now.second))
        except FloodWaitError as e:
            await asyncio.sleep(e.seconds + 2)
        except Exception as exc:
            print("Soat xatosi:", exc)
            await asyncio.sleep(10)

async def main():
    client = TelegramClient(SESSION_NAME, API_ID, API_HASH)

    @client.on(events.NewMessage(incoming=True))
    async def on_dm(event):
        if not AUTO_REPLY_ENABLED or not event.is_private:
            return
        sender = await event.get_sender()
        if not sender or (IGNORE_BOTS and getattr(sender, "bot", False)):
            return
        now_local = datetime.now(ZoneInfo(TIME_ZONE))
        if ONLY_OFF_HOURS and is_work_hours(now_local.hour):
            return
        text = (event.raw_text or "").lower()
        matched_reply = None
        for kw, rep in KEYWORD_RULES:
            if kw in text:
                matched_reply = rep
                break
        now_ts = time.time()
        prev = last_replied.get(sender.id, 0)
        if COOLDOWN_SEC == 0:
            if now_ts - prev < 2:  # 2 soniya: cheksiz bot-loopdan himoya
                return
        elif not matched_reply and now_ts - prev < COOLDOWN_SEC:
            return
        elif matched_reply and now_ts - prev < min(COOLDOWN_SEC, 10):
            return
        reply_text = matched_reply or AUTO_REPLY_MESSAGE
        if reply_text:
            await event.reply(reply_text)
            last_replied[sender.id] = now_ts

    await client.start()
    print("BotUsta Jonli Soat + Avto-Javob faol! To'xtatish: Ctrl+C")
    await clock_loop(client)

if __name__ == "__main__":
    asyncio.run(main())
`;
}

export const ENV_EXAMPLE_CONTENT = `# my.telegram.org saytidan olingan kalitlaringiz:
TG_API_ID=12345678
TG_API_HASH=bu_yerga_api_hash_yozing
TG_SESSION_NAME=botusta_soat
`;

export interface TelegramServiceItem {
  id: string;
  emoji: string;
  title: string;
  shortDesc: string;
  category: Exclude<ServiceCategory, 'Barchasi'>;
  badge: 'Skript' | 'Sozlama' | 'Bot' | 'Qo‘llanma';
  popular?: boolean;
  isClockBuilder?: boolean;
  defaultInputLabel?: string;
  defaultInputValue?: string;
  steps: string[];
  ideas: string[];
  buildScript?: (customValue: string) => string;
  scriptFilename?: string;
}

export const TELEGRAM_SERVICES: TelegramServiceItem[] = [
  {
    id: 'name-clock',
    emoji: '🕒',
    title: 'Ism yoniga jonli soat',
    shortDesc: 'Har daqiqada real vaqtga mos avtomatik yangilanadigan ism, emoji soat va sana.',
    category: 'Profil & Soat',
    badge: 'Skript',
    popular: true,
    isClockBuilder: true,
    steps: [
      'Yuqoridagi konstruktorda ism, shrift va vaqt zonasini tanlang.',
      'my.telegram.org saytidan TG_API_ID va TG_API_HASH oling.',
      'Yuklab olingan Python skriptni kompyuter yoki VPS da ishga tushiring.',
    ],
    ideas: [
      'Ism yoniga kichik soat qo‘ysangiz, xabar yuborganda darhol ajralib turasiz.',
      'Mijozlar bilan ishlaydigan akkauntlarda shahar vaqtini (Toshkent) ko‘rsatish ishonchni oshiradi.',
    ],
  },
  {
    id: 'auto-bio',
    emoji: '✍️',
    title: 'Avto-Bio va sanagich (Countdown)',
    shortDesc: 'Bio matnida sana, maqsad kunlari yoki tug‘ilgan kungacha qolgan kunlarni avtomatik yangilash.',
    category: 'Profil & Soat',
    badge: 'Skript',
    popular: true,
    isClockBuilder: true,
    steps: [
      'Avto-Bio bo‘limida asosiy matn va maqsad sanasini kiriting.',
      'Bio uzunligi Telegram limiti (70 belgi) ichida avtomatik kesiladi.',
      'Soat skripti bilan birga 24/7 ishlaydi.',
    ],
    ideas: [
      'Ramazon, Yangi yil yoki kurs boshlanishiga qolgan kunlarni ko‘rsating.',
      'Biznes profil uchun: "Buyurtma: 09:00–22:00 · Qolgan chegirma: 5 kun".',
    ],
  },
  {
    id: 'always-online',
    emoji: '🟢',
    title: 'Always Online (Doimiy onlayn)',
    shortDesc: 'Xizmat ko‘rsatish yoki savdo akkauntini faol holatda ushlab turuvchi xavfsiz skript.',
    category: 'Profil & Soat',
    badge: 'Skript',
    steps: [
      'Faqat o‘zingizga tegishli akkauntda va me’yoriy interval bilan ishlating.',
      'Har 3 daqiqada Telegram statusini yangilaydi.',
    ],
    ideas: [
      'Ish vaqti tugagach avtomatik to‘xtatib, Offline avto-javobni yoqish mumkin.',
    ],
    scriptFilename: 'botusta_online.py',
    buildScript: () => `"""BotUsta — Always Online skripti (pip install telethon python-dotenv)"""
import asyncio, os
from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.tl.functions.account import UpdateStatusRequest

load_dotenv()
client = TelegramClient("botusta_online", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])

async def main():
    await client.start()
    print("Always Online faol (har 3 daqiqada yangilanadi).")
    while True:
        try:
            await client(UpdateStatusRequest(offline=False))
        except Exception as e:
            print("Xatolik:", e)
        await asyncio.sleep(180)

asyncio.run(main())
`,
  },
  {
    id: 'auto-reply',
    emoji: '💬',
    title: 'Shaxsiy Avto-Javob (Offline)',
    shortDesc: 'Siz band yoki uxlayotgan paytingizda kelgan shaxsiy xabarlarga chiroyli avto-javob yuboradi.',
    category: 'Avtomatlashtirish',
    badge: 'Skript',
    popular: true,
    defaultInputLabel: 'Avto-javob matni',
    defaultInputValue: 'Assalomu alaykum! Hozir bandman, tez orada javob beraman. Shoshilinch bo‘lsa qo‘ng‘iroq qiling.',
    steps: [
      'Pastdagi maydonga o‘zingizning avto-javob matningizni yozing.',
      'Har bir foydalanuvchiga 6 soat ichida faqat 1 marta javob qaytaradi (spam qilmaydi).',
      'Guruh va botlarga javob bermaydi — faqat shaxsiy chatlarga.',
    ],
    ideas: [
      'Savdo akkauntida avto-javob ichiga narxlar/katalog botingiz havolasini qo‘shing.',
      'Tungi rejim (23:00–08:00) uchun alohida yumshoq xabar yozing.',
    ],
    scriptFilename: 'botusta_autoreply.py',
    buildScript: (msg) => `"""BotUsta — Xavfsiz Avto-Javob (pip install telethon python-dotenv)"""
import asyncio, os, time
from dotenv import load_dotenv
from telethon import TelegramClient, events

load_dotenv()
REPLY_TEXT = ${pyStr(msg || 'Assalomu alaykum! Hozir bandman, tez orada javob beraman.')}
COOLDOWN_SEC = 6 * 3600
replied = {}

client = TelegramClient("botusta_autoreply", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])

@client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
async def handler(event):
    sender = await event.get_sender()
    if getattr(sender, "bot", False):
        return
    now = time.time()
    if now - replied.get(event.sender_id, 0) < COOLDOWN_SEC:
        return
    replied[event.sender_id] = now
    await event.reply(REPLY_TEXT)

async def main():
    await client.start()
    print("Avto-javob ishga tushdi!")
    await client.run_until_disconnected()

asyncio.run(main())
`,
  },
  {
    id: 'anti-delete',
    emoji: '🕵️',
    title: 'O‘chirilgan xabarni saqlash (Saved log)',
    shortDesc: 'Oxirgi xabarlarning matnli nusxasini faqat o‘zingizning Saved Messages bo‘limingizda ushlab turish.',
    category: 'Xavfsizlik',
    badge: 'Skript',
    popular: true,
    steps: [
      'Faqat shaxsiy foydalanish uchun: oxirgi 2000 ta xabar xotirada saqlanadi.',
      'Kimdir xabarini o‘chirsa, matni "Saved Messages" ga yuboriladi.',
    ],
    ideas: [
      'Muhim ish kelishuvlari yoki buyurtma manzillarini yo‘qotmaslik uchun qulay.',
    ],
    scriptFilename: 'botusta_antidelete.py',
    buildScript: () => `"""BotUsta — Anti-Delete Saved Messages Logger (pip install telethon python-dotenv)"""
import asyncio, os
from collections import OrderedDict
from dotenv import load_dotenv
from telethon import TelegramClient, events

load_dotenv()
client = TelegramClient("botusta_antidelete", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])
CACHE = OrderedDict()

@client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
async def on_new(event):
    if event.raw_text:
        CACHE[event.id] = (event.chat_id, event.raw_text[:2000])
        if len(CACHE) > 2000:
            CACHE.popitem(last=False)

@client.on(events.MessageDeleted)
async def on_del(event):
    for mid in event.deleted_ids:
        item = CACHE.pop(mid, None)
        if item:
            chat_id, txt = item
            await client.send_message("me", f"🗑 O'chirilgan xabar (chat {chat_id}):\\n\\n{txt}")

async def main():
    await client.start()
    print("Anti-Delete ishga tushdi!")
    await client.run_until_disconnected()

asyncio.run(main())
`,
  },
  {
    id: 'avatar-clock',
    emoji: '🖼️',
    title: 'Dinamik avatar (Soatli rasm)',
    shortDesc: 'Profil rasmingizni har daqiqada hozirgi vaqt tushirilgan minimalistik rasmga almashtirish.',
    category: 'Profil & Soat',
    badge: 'Skript',
    steps: [
      'Pillow kutubxonasini o‘rnating: pip install pillow telethon python-dotenv',
      'Har daqiqada qora Obsidian fonda neon soat chizib, profilga qo‘yadi.',
    ],
    ideas: [
      'Qora fon + oq/moviy soat Telegram profilida o‘ta zamonaviy ko‘rinadi.',
    ],
    scriptFilename: 'botusta_avatar_clock.py',
    buildScript: () => `"""BotUsta — Avatar Clock (pip install telethon pillow python-dotenv tzdata)"""
import asyncio, os
from datetime import datetime
from zoneinfo import ZoneInfo
from PIL import Image, ImageDraw, ImageFont
from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.tl.functions.photos import UploadProfilePhotoRequest, DeletePhotosRequest

load_dotenv()
TZ = "Asia/Tashkent"

def make_clock_image(hhmm: str, path="clock.png"):
    img = Image.new("RGB", (640, 640), (6, 9, 15))
    draw = ImageDraw.Draw(img)
    draw.ellipse((48, 48, 592, 592), outline=(56, 189, 248), width=8)
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 140)
    except Exception:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), hhmm, font=font)
    x = (640 - (bbox[2] - bbox[0])) // 2
    y = (640 - (bbox[3] - bbox[1])) // 2 - 12
    draw.text((x, y), hhmm, fill=(241, 245, 249), font=font)
    img.save(path)
    return path

async def main():
    client = TelegramClient("botusta_avatar", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])
    await client.start()
    last = ""
    while True:
        now = datetime.now(ZoneInfo(TZ))
        stamp = now.strftime("%H:%M")
        if stamp != last:
            path = make_clock_image(stamp)
            old = await client.get_profile_photos("me", limit=1)
            await client(UploadProfilePhotoRequest(file=await client.upload_file(path)))
            if old:
                await client(DeletePhotosRequest(id=old))
            last = stamp
        await asyncio.sleep(max(2, 60 - now.second))

asyncio.run(main())
`,
  },
  {
    id: 'welcome-group',
    emoji: '👋',
    title: 'Guruhda xush kelibsiz xabari',
    shortDesc: 'Yangi qo‘shilgan a’zolarni ism bilan kutib olib, qoidalarni va foydali tugmalarni ko‘rsatish.',
    category: 'Kanal & Guruh',
    badge: 'Bot',
    popular: true,
    defaultInputLabel: 'Xush kelibsiz matni',
    defaultInputValue: 'Xush kelibsiz! Guruh qoidalari bilan tanishing va savolingizni bemalol yozing.',
    steps: [
      'Botni guruhingizga administrator qilib qo‘shing.',
      'BotUsta Shablonlaridan tayyor bot yarating yoki aiogram kodidan foydalaning.',
    ],
    ideas: [
      'Xush kelibsiz xabarida "Katalog" va "Admin" inline tugmalarini qoldiring.',
    ],
    scriptFilename: 'botusta_welcome.py',
    buildScript: (txt) => `"""BotUsta — Guruh Welcome Bot (pip install aiogram)"""
import asyncio, os
from aiogram import Bot, Dispatcher
from aiogram.types import Message
from aiogram.filters import ChatMemberUpdatedFilter, JOIN_TRANSITION
from aiogram.types import ChatMemberUpdated

WELCOME = ${pyStr(txt || 'Xush kelibsiz! Guruh qoidalari bilan tanishing.')}
bot = Bot(os.environ["BOT_TOKEN"])
dp = Dispatcher()

@dp.chat_member(ChatMemberUpdatedFilter(JOIN_TRANSITION))
async def on_join(event: ChatMemberUpdated):
    name = event.new_chat_member.user.first_name
    await bot.send_message(event.chat.id, f"👋 {name}, {WELCOME}")

async def main():
    await dp.start_polling(bot)

asyncio.run(main())
`,
  },
  {
    id: 'anti-spam',
    emoji: '🛡️',
    title: 'Anti-Spam & Havola filtri',
    shortDesc: 'Guruhlarda ruxsatsiz reklama havolalarini avtomatik o‘chirish va tozalikni saqlash.',
    category: 'Kanal & Guruh',
    badge: 'Bot',
    steps: [
      'Botga guruhda "Xabarlarni o‘chirish" ruxsatini bering.',
      'Adminlar yuborgan havolalar avtomatik o‘tkazib yuboriladi.',
    ],
    ideas: [
      'Taqiqlangan so‘zlar ro‘yxatini qo‘shib, reklama spamini 95% ga kamaytiring.',
    ],
    scriptFilename: 'botusta_antispam.py',
    buildScript: () => `"""BotUsta — Anti-Spam Link Filter (pip install aiogram)"""
import asyncio, os, re
from aiogram import Bot, Dispatcher
from aiogram.types import Message

LINK_RE = re.compile(r"(https?://|t\\.me/|@\\w+bot)", re.I)
bot = Bot(os.environ["BOT_TOKEN"])
dp = Dispatcher()

@dp.message()
async def guard(message: Message):
    if message.chat.type not in ("group", "supergroup"):
        return
    if not message.text or not LINK_RE.search(message.text):
        return
    member = await bot.get_chat_member(message.chat.id, message.from_user.id)
    if member.status in ("administrator", "creator"):
        return
    await message.delete()

asyncio.run(dp.start_polling(bot))
`,
  },
  {
    id: 'force-sub',
    emoji: '📢',
    title: 'Majburiy obuna (Force-Sub)',
    shortDesc: 'Bot yoki guruhdan foydalanishdan oldin homiy/rasmiy kanalga obunani tekshirish.',
    category: 'Kanal & Guruh',
    badge: 'Bot',
    popular: true,
    steps: [
      'Botni kanalingizga administrator qilib qo‘shing.',
      'BotUsta → Marketing bo‘limida majburiy obunani 1 tugmada yoqing.',
    ],
    ideas: [
      'Kino bot va Open Budget botlarda kanal auditoriyasini tez o‘stirishning asosiy usuli.',
    ],
  },
  {
    id: 'auto-post',
    emoji: '🗓️',
    title: 'Avto-Post va kontent rejalashtirgich',
    shortDesc: 'Kanalga belgilangan soatlarda avtomatik post, rasm va tugma joylashtirish.',
    category: 'Kanal & Guruh',
    badge: 'Skript',
    steps: [
      'Postlaringizni oldindan tayyorlab, vaqtlari bilan jadvalga qo‘ying.',
      'Telegram ichida ham "Yuborish" tugmasini bosib turib "Rejalashtirish" dan foydalanish mumkin.',
    ],
    ideas: [
      'Eng faol soatlar: 09:00, 13:00, 19:30 va 21:30 — postingizni shu vaqtlarga qo‘ying.',
    ],
  },
  {
    id: 'channel-mirror',
    emoji: '🔁',
    title: 'Kanaldan kanalga nusxalovchi (Mirror)',
    shortDesc: 'O‘zingizning asosiy kanalingizdagi postlarni zaxira/hamkor kanalga avtomatik ko‘chirish.',
    category: 'Avtomatlashtirish',
    badge: 'Skript',
    defaultInputLabel: 'Manba → Maqsad kanal username',
    defaultInputValue: '@manba_kanal -> @maqsad_kanal',
    steps: [
      'Faqat o‘zingiz boshqaradigan yoki ruxsat berilgan kanallar uchun ishlating.',
      'Matn va media fayllarni 1 soniya ichida ko‘chiradi.',
    ],
    ideas: [
      'O‘zbek va rus tilli kanallaringizni bir joydan boshqarish uchun ideal.',
    ],
    scriptFilename: 'botusta_mirror.py',
    buildScript: (val) => `"""BotUsta — Channel Mirror (pip install telethon python-dotenv)"""
import asyncio, os
from dotenv import load_dotenv
from telethon import TelegramClient, events

load_dotenv()
CHANNEL_PAIR = ${pyStr(val)}
SOURCE = os.getenv("SOURCE_CHANNEL", "manba_kanal")
TARGET = os.getenv("TARGET_CHANNEL", "maqsad_kanal")

client = TelegramClient("botusta_mirror", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])

@client.on(events.NewMessage(chats=SOURCE))
async def mirror(event):
    await client.send_message(TARGET, event.message)

async def main():
    await client.start()
    print("Kanal nusxalovchi faol!")
    await client.run_until_disconnected()

asyncio.run(main())
`,
  },
  {
    id: 'saved-reminder',
    emoji: '⏰',
    title: 'Saved Messages kunlik eslatma',
    shortDesc: 'Har kuni ertalab muhim vazifalar va suv/mashq eslatmalarini Saved Messages ga yuborish.',
    category: 'Avtomatlashtirish',
    badge: 'Skript',
    defaultInputLabel: 'Eslatma matni',
    defaultInputValue: 'Xayrli tong! Bugungi 3 ta asosiy maqsadingizni yozib oling.',
    steps: [
      'Telegram ichida o‘zingizga yozib "Remind Me" orqali ham bepul eslatma qo‘yishingiz mumkin.',
      'Kunlik takrorlanuvchi eslatma uchun skriptdan foydalaning.',
    ],
    ideas: [
      'Har juma kechqurun haftalik daromad va xarajatlarni sarhisob qilish eslatmasini qo‘ying.',
    ],
    scriptFilename: 'botusta_reminder.py',
    buildScript: (msg) => `"""BotUsta — Kunlik Saved Messages eslatma"""
import asyncio, os
from datetime import datetime
from zoneinfo import ZoneInfo
from dotenv import load_dotenv
from telethon import TelegramClient

load_dotenv()
TEXT = ${pyStr(msg || 'Xayrli tong! Bugungi rejalaringizni ko‘rib chiqing.')}
SEND_HOUR, SEND_MIN = 8, 30

async def main():
    client = TelegramClient("botusta_reminder", int(os.environ["TG_API_ID"]), os.environ["TG_API_HASH"])
    await client.start()
    sent_day = ""
    while True:
        now = datetime.now(ZoneInfo("Asia/Tashkent"))
        day = now.strftime("%Y-%m-%d")
        if now.hour == SEND_HOUR and now.minute == SEND_MIN and sent_day != day:
            await client.send_message("me", f"⏰ {TEXT}")
            sent_day = day
        await asyncio.sleep(25)

asyncio.run(main())
`,
  },
  {
    id: 'tg-business',
    emoji: '💼',
    title: 'Telegram Business sozlamalari',
    shortDesc: 'Ish vaqti, manzil xaritasi, tezkor javoblar (/narx, /manzil) va biznes salomlashuv.',
    category: 'Premium & Biznes',
    badge: 'Sozlama',
    popular: true,
    steps: [
      'Telegram → Sozlamalar → Telegram Business bo‘limiga kiring.',
      '"Ish vaqti" va "Tezkor javoblar" ga /narx, /karta, /manzil kabi shablonlar qo‘shing.',
      'BotUsta botingizni chat-bot sifatida bog‘lab, 24/7 buyurtma oling.',
    ],
    ideas: [
      'Tezkor javoblardan foydalansangiz mijozlarga javob berish tezligi 4 barobar oshadi.',
    ],
  },
  {
    id: 'tg-stars',
    emoji: '⭐️',
    title: 'Telegram Stars to‘lov va obuna',
    shortDesc: 'Raqamli mahsulotlar, VIP kanallar va kino/kurslar uchun rasmiy Telegram Stars qabul qilish.',
    category: 'Mini App & To‘lov',
    badge: 'Qo‘llanma',
    popular: true,
    steps: [
      'BotUsta → To‘lovlar bo‘limida "Telegram Stars" usulini yoqing.',
      'Xizmat narxini yulduz (XTR) ko‘rinishida belgilang.',
      'Tushgan yulduzlarni @BotFather orqali Fragment/TON ga almashtirishingiz mumkin.',
    ],
    ideas: [
      'Xorijiy mijozlardan karta so‘ramasdan 1 bosishda to‘lov olishning eng oson yo‘li.',
    ],
  },
  {
    id: 'miniapp-menu',
    emoji: '📱',
    title: 'Mini App Menu Button ulash',
    shortDesc: 'Bot chatidagi chap pastki "Menyu" tugmasiga chiroyli Mini Ilovani rasman bog‘lash.',
    category: 'Mini App & To‘lov',
    badge: 'Sozlama',
    steps: [
      '@BotFather → /mybots → Botingizni tanlang.',
      'Bot Settings → Menu Button → Configure menu button ni bosing.',
      'BotUsta panelidagi jonli Mini Ilova havolasini (/miniapp/ID) kiriting.',
    ],
    ideas: [
      'BotUsta jonli ulanishda bu tugmani siz uchun avtomatik ham sozlab beradi.',
    ],
  },
  {
    id: 'premium-emoji',
    emoji: '✨',
    title: 'Chiroyli shrift va Emoji paketlari',
    shortDesc: 'Ism, bio va postlaringizni bezash uchun tayyor Unicode shriftlar va ramzlar.',
    category: 'Premium & Biznes',
    badge: 'Qo‘llanma',
    steps: [
      'Ism uchun qisqa va o‘qilishi oson shriftni tanlang.',
      'Postlarda ajratuvchi chiziqlar (━━━) va nuqtalardan (•) me’yorida foydalaning.',
    ],
    ideas: [
      'Har bir menyu tugmasiga 1 dona aniq emoji qo‘yish kliklarni sezilarli oshiradi.',
    ],
  },
  {
    id: 'security-2fa',
    emoji: '🔐',
    title: '2FA himoya va sessiya auditi',
    shortDesc: 'Telegram akkauntingizni buzg‘unchilikdan 100% himoya qilish tekshiruv ro‘yxati.',
    category: 'Xavfsizlik',
    badge: 'Qo‘llanma',
    popular: true,
    steps: [
      'Sozlamalar → Maxfiylik → Ikki bosqichli tekshiruv (bulutli parol) yoqing.',
      'Faol sessiyalar (Qurilmalar) bo‘limidan notanish qurilmalarni chiqarib yuboring.',
      'Telefon raqamingizni "Hech kim" qilib yashiring.',
      'Shubhali .apk, .exe yoki tasdiqlanmagan skriptlarni hech qachon ishga tushirmang.',
    ],
    ideas: [
      'Faol sessiyalarni oyiga bir marta tekshirib turish eng yaxshi odatdir.',
    ],
  },
  {
    id: 'backup-export',
    emoji: '💾',
    title: 'Chat va media zaxira (Backup)',
    shortDesc: 'Muhim yozishmalar, mijoz buyurtmalari va fayllarni kompyuterga JSON/HTML qilib saqlash.',
    category: 'Xavfsizlik',
    badge: 'Sozlama',
    steps: [
      'Telegram Desktop → Sozlamalar → Qo‘shimcha (Advanced) → Ma’lumotlarni eksport qilish.',
      'Kerakli chat yoki kanallarni belgilab JSON formatda yuklab oling.',
    ],
    ideas: [
      'Biznes bot buyurtmalari va mijoz ro‘yxatini har oy zaxiralab qo‘ying.',
    ],
  },
  {
    id: 'user-id-tool',
    emoji: '🆔',
    title: 'Foydalanuvchi & Kanal ID aniqlagich',
    shortDesc: 'Admin qo‘shish va majburiy obuna sozlash uchun Telegram ID larni tez topish.',
    category: 'Avtomatlashtirish',
    badge: 'Bot',
    steps: [
      '@userinfobot yoki o‘z botingizdagi /id buyrug‘idan foydalaning.',
      'Topilgan raqamli ID ni BotUsta → Sozlamalar → Admin ID qismiga kiriting.',
    ],
    ideas: [
      'Admin ID kiritilganda har bir yangi buyurtma to‘g‘ridan-to‘g‘ri sizga xabar bo‘lib keladi.',
    ],
  },
  {
    id: 'broadcast-safe',
    emoji: '📣',
    title: 'Xavfsiz Rassilka (Rate-limit bilan)',
    shortDesc: 'Bot obunachilariga bloklanmasdan sekundiga 20–25 tadan xabar tarqatish.',
    category: 'Kanal & Guruh',
    badge: 'Bot',
    steps: [
      'BotUsta → Marketing → Rassilka bo‘limidan tayyor yuborishingiz mumkin.',
      'Har bir xabarda "O‘chirish" yoki "Qiziq emas" varianti bo‘lsa shikoyat kamayadi.',
    ],
    ideas: [
      'Chegirma xabarini kechki 19:00–20:30 oralig‘ida yuborsangiz ochilish darajasi yuqori bo‘ladi.',
    ],
  },
  {
    id: 'giveaway-picker',
    emoji: '🎁',
    title: 'Konkurs va g‘olib tanlagich',
    shortDesc: 'Guruh va kanal obunachilari orasidan shaffof tasodifiy g‘olib aniqlash.',
    category: 'Kanal & Guruh',
    badge: 'Bot',
    steps: [
      'BotUsta dagi "Konkurs & Referal" shablonidan 1 daqiqada bot yarating.',
      'Ishtirokchilar do‘st taklif qilishi bilan chipta raqami beriladi.',
    ],
    ideas: [
      'Eng yaxshi natija: 1-o‘rin asosiy sovg‘a, 2–5-o‘rinlarga esa 20% promokod bering.',
    ],
  },
  {
    id: 'invite-links',
    emoji: '🔗',
    title: 'Bir martalik VIP taklif havolasi',
    shortDesc: 'Har bir to‘lov qilgan mijoz uchun faqat 1 kishilik maxfiy kanal havolasi yaratish.',
    category: 'Mini App & To‘lov',
    badge: 'Bot',
    steps: [
      'Botni yopiq kanalingizga "Foydalanuvchilarni taklif qilish" ruxsati bilan qo‘shing.',
      'BotUsta → To‘lovlar bo‘limida "Avto-havola" ni yoqing.',
    ],
    ideas: [
      'Havolani do‘stlarga ulashib yubormasliklari uchun member_limit=1 bilan yarating.',
    ],
  },
  {
    id: 'channel-stats',
    emoji: '📊',
    title: 'Kanal ko‘rish & ER tahlili',
    shortDesc: 'Postlar ko‘rilishi, reaksiyalar, forwardlar va obunachi o‘sishini kuzatish.',
    category: 'Statistika',
    badge: 'Sozlama',
    steps: [
      '50+ obunachili kanallarda Telegram → Kanal profili → Statistika bo‘limi ochiladi.',
      'ER (jalb qilinganlik) = (reaksiya + izoh) ÷ ko‘rishlar × 100%.',
    ],
    ideas: [
      'Eng ko‘p forward qilingan mavzularni oyiga 2 marta qayta chuqurroq yoritib bering.',
    ],
  },
  {
    id: 'bot-analytics',
    emoji: '📈',
    title: 'Bot & Mini App buyurtma tahlili',
    shortDesc: 'Eng ko‘p sotilayotgan mahsulotlar, kunlik tushum va mijozlar konversiyasi.',
    category: 'Statistika',
    badge: 'Bot',
    steps: [
      'BotUsta → Botlar → Botingiz → Analitika bo‘limiga kiring.',
      'Barcha sinov va jonli Telegram buyurtmalari avtomatik jamlanadi.',
    ],
    ideas: [
      'Savatchaga qo‘shib to‘lamay ketganlarga 10% promokodli rassilka yuboring.',
    ],
  },
  {
    id: 'bot-full-control',
    emoji: '🎛️',
    title: 'Botni 100% masofadan boshqarish',
    shortDesc: 'Botni 1 tugmada to‘xtatish/yoqish, texnik tanaffus xabari, profil va buyruqlarni jonli yangilash.',
    category: 'Bot Nazorati',
    badge: 'Sozlama',
    popular: true,
    steps: [
      'Xizmatlar → "Bot Nazorati" bo‘limiga o‘ting.',
      'O‘zingiz yaratgan botni tanlab, tanaffus, profil, rassilka va narxlarni boshqaring.',
      'Barcha o‘zgarishlar Telegram serveriga darhol yuboriladi.',
    ],
    ideas: [
      'Katta chegirmadan oldin botni 2 daqiqa tanaffusga qo‘yib, narxlarni yangilang.',
    ],
  },
  {
    id: 'bot-maintenance',
    emoji: '🛠️',
    title: 'Texnik tanaffus (Maintenance) rejimi',
    shortDesc: 'Ish vaqti tugaganda yoki yangilanish paytida mijozlarga chiroyli ogohlantirish chiqarish.',
    category: 'Bot Nazorati',
    badge: 'Bot',
    defaultInputLabel: 'Tanaffus xabari',
    defaultInputValue: 'Hozir yangi mahsulotlarni yuklayapmiz. 15 daqiqada qayta ochilamiz!',
    steps: [
      'Bot Nazorati → Asosiy nazorat bo‘limida tanaffus xabarini yozing.',
      '"Tanaffusga qo‘yish" tugmasini bosing — adminlar esa botni sinashda davom etadi.',
    ],
    ideas: [
      'Tanaffus xabariga bog‘lanish raqamingiz yoki kanal havolasini qo‘shib qo‘ying.',
    ],
    scriptFilename: 'botusta_maintenance.py',
    buildScript: (msg) => `"""BotUsta — Maintenance Mode (pip install aiogram)"""
import asyncio, os
from aiogram import Bot, Dispatcher
from aiogram.types import Message

ADMIN_IDS = {int(x) for x in os.getenv("ADMIN_IDS", "").split(",") if x.strip().isdigit()}
MAINTENANCE = True
NOTICE = ${pyStr(msg || 'Bot vaqtincha texnik tanaffusda. Tez orada qayta ishga tushadi!')}

bot = Bot(os.environ["BOT_TOKEN"])
dp = Dispatcher()

@dp.message()
async def guard(message: Message):
    if MAINTENANCE and message.from_user.id not in ADMIN_IDS:
        await message.answer(NOTICE)
        return
    await message.answer("Admin rejimi faol.")

asyncio.run(dp.start_polling(bot))
`,
  },
  {
    id: 'bot-commands-sync',
    emoji: '⌨️',
    title: 'Buyruqlar menyusi (/setcommands)',
    shortDesc: 'Telegram chatidagi ko‘k "Menu" tugmasini va barcha /buyruqlarni 1 bosishda sozlash.',
    category: 'Bot Nazorati',
    badge: 'Sozlama',
    steps: [
      'Bot Nazorati → Profil & Buyruqlar bo‘limida /start, /katalog, /savatcha qo‘shing.',
      '"Telegramga saqlash" tugmasi real setMyCommands API ni ishga tushiradi.',
    ],
    ideas: [
      'Qisqa 4–5 ta buyruq qoldiring: /start, /katalog, /aksiya, /aloqa.',
    ],
  },
  {
    id: 'bot-direct-crm',
    emoji: '👤',
    title: 'Mijozga bot nomidan shaxsiy javob',
    shortDesc: 'Obunachilar ro‘yxatini ko‘rib, istalgan mijozga botingiz nomidan to‘g‘ridan-to‘g‘ri yozish.',
    category: 'Bot Nazorati',
    badge: 'Bot',
    steps: [
      'Bot Nazorati → Mijozlar & Rassilka bo‘limiga kiring.',
      'Mijoz yonidagi "Yozish" tugmasini bosib, darhol shaxsiy javob yuboring.',
    ],
    ideas: [
      'Buyurtmasi kechikayotgan mijozga uzr va 10% promokod yuboring.',
    ],
  },
  {
    id: 'bot-json-backup',
    emoji: '🗄️',
    title: 'To‘liq bot zaxira nusxasi (JSON)',
    shortDesc: 'Bot ekranlari, barcha mahsulotlar, narxlar va buyurtmalarni 1 faylga yuklab olish.',
    category: 'Bot Nazorati',
    badge: 'Sozlama',
    steps: [
      'Bot Nazorati bo‘limining o‘ng yuqori qismidagi "Zaxira (.json)" tugmasini bosing.',
      'Faylni kompyuter yoki bulutga saqlab qo‘ying.',
    ],
    ideas: [
      'Katta narx o‘zgarishidan oldin har doim JSON zaxira olib qo‘ying.',
    ],
  },
  {
    id: 'product-photo-studio',
    emoji: '📸',
    title: 'Mahsulot rasmlari & Katalog vitrinasi',
    shortDesc: 'Kiyim, burger, kofe, gul, atir va elektronika uchun tayyor studiya rasmlarini 1 bosishda qo‘yish.',
    category: 'Sotuv & Rasm',
    badge: 'Sozlama',
    popular: true,
    steps: [
      'Bot ish maydoni → Katalog → Mahsulotni tahrirlash oynasini oching.',
      'Tayyor studiya rasmlaridan tanlang yoki o‘z https:// rasm havolangizni joylang.',
      'Rasmlar Mini Ilovada va jonli /miniapp/ sahifasida avtomatik chiqadi.',
    ],
    ideas: [
      'Rasmli mahsulot kartochkalari oddiy matnli katalogga qaraganda 3 barobar ko‘p savdo beradi.',
      'Bir xil 4:3 nisbatdagi rasmlar Mini Ilovada tartibli va qimmat ko‘rinadi.',
    ],
  },
  {
    id: 'photo-post-card',
    emoji: '🏷️',
    title: 'Narx & Chegirma kartochka posti',
    shortDesc: 'Kanalga eski/yangi narx, chegirma foizi va "Buyurtma berish" tugmali sotuv posti chiqarish.',
    category: 'Sotuv & Rasm',
    badge: 'Qo‘llanma',
    steps: [
      'Har bir postda: aniq mahsulot rasmi + 3 ta asosiy afzallik + narx + bot havolasi.',
      'Chegirma muddatini ko‘rsating (masalan: "Faqat bugun 23:59 gacha").',
    ],
    ideas: [
      'Eski narxni chizilgan holatda va chegirma foizini (-20%) birinchi qatorga yozing.',
    ],
  },
  {
    id: 'quick-price-updater',
    emoji: '💸',
    title: 'Tezkor narx & ombor yangilagich',
    shortDesc: 'Dollar kursi yoki aksiya o‘zgarganda barcha tovarlar narxini bitta ro‘yxatdan tez tahrirlash.',
    category: 'Sotuv & Rasm',
    badge: 'Sozlama',
    steps: [
      'Bot Nazorati → Mahsulotlar bo‘limini oching.',
      'Yangi narxni kiritib "Saqlash" ni bosing — tugagan tovarni "Yashirish" bilan yoping.',
    ],
    ideas: [
      'Tugagan tovarni o‘chirish o‘rniga "Yashirish" qiling — qayta kelganda 1 bosishda yoqasiz.',
    ],
  },
  {
    id: 'phone-sms-clock-connect',
    emoji: '📲',
    title: 'Telefon + SMS bilan 1-bosqichli soat',
    shortDesc: 'Telefon raqamingiz va kelgan tasdiqlash kodini kiriting — shaxsiy profilingizda jonli soat va avto-javob darhol ishlaydi.',
    category: 'Profil & Soat',
    badge: 'Sozlama',
    popular: true,
    isClockBuilder: true,
    steps: [
      'Jonli soat & Profil bo‘limidan o‘zingizga yoqqan soat shablonini tanlang.',
      'Telefon raqamingizni (+998...) kiriting va "Kod olish" tugmasini bosing.',
      'Telegram yoki SMS orqali kelgan kodni kiriting — tayyor! (Agar 2FA yoqilgan bo‘lsa parol so‘raladi).',
    ],
    ideas: [
      '18 ta tayyor shablondan birini bosib, soat va avto-javobni birga ulang.',
      'Boshqa davlatda ishlasangiz Dubay, Moskva, Istanbul yoki London vaqtini tanlang.',
    ],
  },
  {
    id: 'personal-autoreply-rules',
    emoji: '💬',
    title: 'Shaxsiy profilga aqlli Avto-Javob',
    shortDesc: 'Shaxsiy Telegram DM ga kelgan xabarlarga kalit so‘z, ish vaqti va cooldown asosida avtomatik javob beradi.',
    category: 'Avtomatlashtirish',
    badge: 'Skript',
    popular: true,
    isClockBuilder: true,
    steps: [
      'Jonli soat & Profil → Shaxsiy Avto-Javob qismidan tayyor shablon tanlang yoki matn yozing.',
      '"narx", "manzil" kabi kalit so‘zlarga alohida javoblar qo‘shing.',
      'Telefon + SMS orqali jonli ulang yoki barcha sozlamalar bilan tayyor Python skriptini yuklab oling.',
    ],
    ideas: [
      'Ish vaqtidan tashqari (19:00–09:00) rejimini yoqsangiz, mijozlar kechasi ham javobsiz qolmaydi.',
      'Cooldown (masalan 60 daqiqa) bir odamga qayta-qayta xabar yuborilishining oldini oladi.',
    ],
  },
];

export interface TelegramIdeaItem {
  id: string;
  number: number;
  emoji: string;
  title: string;
  category: Exclude<ServiceCategory, 'Barchasi'>;
  summary: string;
  actionType: 'clock' | 'service' | 'copy' | 'autoreply' | 'connect';
  targetServiceId?: string;
  clockPreset?: Partial<ClockConfig>;
  autoReplyPresetId?: string;
  copySample?: string;
}

export const TELEGRAM_SERVICE_IDEAS: TelegramIdeaItem[] = [
  {
    id: 'idea-tashkent-clock',
    number: 1,
    emoji: '🕑',
    title: 'Minimal Toshkent soati',
    category: 'Profil & Soat',
    summary: 'Ism yoniga qalin Unicode soat va har yarim soatda almashuvchi analog emoji soat.',
    actionType: 'clock',
    clockPreset: { fontId: 'bold', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true },
  },
  {
    id: 'idea-cyber-mono',
    number: 2,
    emoji: '⚡️',
    title: 'IT / Dasturchi Mono uslubi',
    category: 'Profil & Soat',
    summary: 'Chaqmoq belgisi va monospace raqamlar bilan texnologik profil ko‘rinishi.',
    actionType: 'clock',
    clockPreset: { fontId: 'mono', placement: 'suffix', separator: ' ⚡️ ', includeAnalogEmoji: false, bioBase: 'Dev · Bot & Mini App' },
  },
  {
    id: 'idea-ramadan-countdown',
    number: 3,
    emoji: '🌙',
    title: 'Bayram / Yangi yil sanagichi',
    category: 'Profil & Soat',
    summary: 'Avto-Bio da Yangi yil yoki muhim kunga qolgan kunlarni avtomatik ko‘rsating.',
    actionType: 'clock',
    clockPreset: { fontId: 'sans', placement: 'bio', autoBioEnabled: true, autoBioIncludeDate: true, countdownLabel: 'Yangi yilgacha', countdownDate: '2027-01-01' },
  },
  {
    id: 'idea-prefix-clock',
    number: 4,
    emoji: '💎',
    title: 'Soat ism oldida (VIP ko‘rinish)',
    category: 'Profil & Soat',
    summary: 'Guruhlarda yozganingizda avval soat, keyin ismingiz ko‘rinadigan noodatiy uslub.',
    actionType: 'clock',
    clockPreset: { fontId: 'double', placement: 'prefix', separator: ' • ', includeAnalogEmoji: false },
  },
  {
    id: 'idea-lastname-clock',
    number: 5,
    emoji: '🕒',
    title: 'Familiya o‘rniga jonli soat',
    category: 'Profil & Soat',
    summary: 'Ismingiz toza qoladi, jonli soat esa familiya qismida chiroyli turadi.',
    actionType: 'clock',
    clockPreset: { fontId: 'bold', placement: 'lastname', separator: ' · ', includeAnalogEmoji: true },
  },
  {
    id: 'idea-business-bio',
    number: 6,
    emoji: '💼',
    title: 'Savdo akkaunti Bio shabloni',
    category: 'Premium & Biznes',
    summary: 'Bio da ish vaqti + buyurtma bot havolasi + joriy sana avtomatik ko‘rinadi.',
    actionType: 'copy',
    copySample: '📦 Buyurtma: 09:00–22:00 · 🚚 Tez yetkazish · 🤖 @mening_botim',
  },
  {
    id: 'idea-night-autoreply',
    number: 7,
    emoji: '😴',
    title: 'Tungi sokin rejim avto-javobi',
    category: 'Avtomatlashtirish',
    summary: 'Kechasi kelgan mijozlarni yo‘qotmaslik uchun muloyim avto-javob va katalog havolasi.',
    actionType: 'service',
    targetServiceId: 'auto-reply',
  },
  {
    id: 'idea-vip-invite',
    number: 8,
    emoji: '🔑',
    title: 'Avtomatik yopiq klub kirish',
    category: 'Mini App & To‘lov',
    summary: 'To‘lov tasdiqlangach mijozga faqat 1 martalik kanal havolasi yuboring.',
    actionType: 'service',
    targetServiceId: 'invite-links',
  },
  {
    id: 'idea-anti-delete',
    number: 9,
    emoji: '🕵️',
    title: 'Muhim kelishuvlarni himoyalash',
    category: 'Xavfsizlik',
    summary: 'O‘chirilgan shaxsiy xabarlar matnini o‘z Saved Messages bo‘limingizda saqlang.',
    actionType: 'service',
    targetServiceId: 'anti-delete',
  },
  {
    id: 'idea-avatar-neon',
    number: 10,
    emoji: '🖼️',
    title: 'Obsidian neon soatli avatar',
    category: 'Profil & Soat',
    summary: 'Har daqiqada profil rasmingizni qora-moviy raqamli soatga almashtiring.',
    actionType: 'service',
    targetServiceId: 'avatar-clock',
  },
  {
    id: 'idea-welcome-lead',
    number: 11,
    emoji: '👋',
    title: 'Guruhdan mijoz yig‘ish (Welcome)',
    category: 'Kanal & Guruh',
    summary: 'Yangi a’zolarga 10% promokodli xush kelibsiz xabar va bot havolasini yuboring.',
    actionType: 'service',
    targetServiceId: 'welcome-group',
  },
  {
    id: 'idea-clean-group',
    number: 12,
    emoji: '🛡️',
    title: 'Reklamasiz toza guruh',
    category: 'Kanal & Guruh',
    summary: 'Begona havolalar va spam botlarni avtomatik o‘chiruvchi qorovul bot.',
    actionType: 'service',
    targetServiceId: 'anti-spam',
  },
  {
    id: 'idea-stars-digital',
    number: 13,
    emoji: '⭐️',
    title: 'Telegram Stars bilan global savdo',
    category: 'Mini App & To‘lov',
    summary: 'Shablon, PDF, darslik yoki VIP obunani butun dunyoga Stars orqali soting.',
    actionType: 'service',
    targetServiceId: 'tg-stars',
  },
  {
    id: 'idea-two-step',
    number: 14,
    emoji: '🔐',
    title: 'Akkaunt 2FA audit odati',
    category: 'Xavfsizlik',
    summary: 'Bulutli parol, yashirin raqam va qurilmalar ro‘yxatini oyiga 1 marta tekshiring.',
    actionType: 'service',
    targetServiceId: 'security-2fa',
  },
  {
    id: 'idea-morning-focus',
    number: 15,
    emoji: '⏰',
    title: 'Tonggi 3 ta maqsad eslatmasi',
    category: 'Avtomatlashtirish',
    summary: 'Har kuni 08:30 da Saved Messages ga kunlik reja eslatmasi kelsin.',
    actionType: 'service',
    targetServiceId: 'saved-reminder',
  },
  {
    id: 'idea-dubai-clock',
    number: 16,
    emoji: '✈️',
    title: 'Sayohat / Dubay vaqt zonasi',
    category: 'Profil & Soat',
    summary: 'Safarga chiqqanda ismingiz yonidagi soatni Dubay yoki Istanbul vaqtiga o‘tkazing.',
    actionType: 'clock',
    clockPreset: { timeZone: 'Asia/Dubai', fontId: 'sans', placement: 'suffix', separator: ' · ', includeAnalogEmoji: true, bioBase: 'Sayohatda · Dubay' },
  },
  {
    id: 'idea-quick-replies',
    number: 17,
    emoji: '⚡️',
    title: 'Business tezkor javoblar paketi',
    category: 'Premium & Biznes',
    summary: '/narx, /manzil, /yetkazish shablonlari bilan javob tezligini 4× oshiring.',
    actionType: 'service',
    targetServiceId: 'tg-business',
  },
  {
    id: 'idea-mirror-backup',
    number: 18,
    emoji: '🔁',
    title: 'Kanal zaxira ko‘zgusi (Mirror)',
    category: 'Avtomatlashtirish',
    summary: 'Asosiy kanalingiz postlarini avtomatik ikkinchi zaxira kanalga nusxalang.',
    actionType: 'service',
    targetServiceId: 'channel-mirror',
  },
  {
    id: 'idea-er-growth',
    number: 19,
    emoji: '📊',
    title: 'Haftalik ER & Forward tahlili',
    category: 'Statistika',
    summary: 'Eng ko‘p ulashilgan postlarni aniqlab, shunga o‘xshash kontentni ko‘paytiring.',
    actionType: 'service',
    targetServiceId: 'channel-stats',
  },
  {
    id: 'idea-giveaway-viral',
    number: 20,
    emoji: '🎁',
    title: 'Viral konkurs + promokod',
    category: 'Kanal & Guruh',
    summary: 'Do‘st taklif qilganga chipta bering — yutmaganlarga esa 15% chegirma promokodi.',
    actionType: 'service',
    targetServiceId: 'giveaway-picker',
  },
  {
    id: 'idea-full-remote-control',
    number: 21,
    emoji: '🎛️',
    title: '100% Telegram bot pulti',
    category: 'Bot Nazorati',
    summary: 'Bir joydan tanaffusga qo‘yish, buyruqlar, profil va jonli obunachilarni boshqaring.',
    actionType: 'service',
    targetServiceId: 'bot-full-control',
  },
  {
    id: 'idea-sneakers-drop',
    number: 22,
    emoji: '👟',
    title: 'Krossovka & Kiyim Mini Do‘koni',
    category: 'Sotuv & Rasm',
    summary: 'Studiya rasmli krossovkalar, o‘lcham tavsifi va "Yetkazish" tugmasi bilan tez savdo.',
    actionType: 'service',
    targetServiceId: 'product-photo-studio',
  },
  {
    id: 'idea-burger-combo',
    number: 23,
    emoji: '🍔',
    title: 'Ishtaha ochuvchi Burger set rasmi',
    category: 'Sotuv & Rasm',
    summary: 'Sifatli burger rasmi + 30 daqiqada yetkazish va bepul yetkazish chizig‘i konversiyani 2× oshiradi.',
    actionType: 'service',
    targetServiceId: 'photo-post-card',
  },
  {
    id: 'idea-tech-catalog',
    number: 24,
    emoji: '🎧',
    title: 'Gadjet & Quloqchin do‘koni',
    category: 'Sotuv & Rasm',
    summary: 'Qora fonli elektronika rasmlari, 6 oylik kafolat va naqd/Click to‘lovli Mini Ilova.',
    actionType: 'service',
    targetServiceId: 'product-photo-studio',
  },
  {
    id: 'idea-perfume-boutique',
    number: 25,
    emoji: '🧴',
    title: 'Atir & Parfyumeriya butigi',
    category: 'Sotuv & Rasm',
    summary: 'Minimalistik atir rasmi + "Sovg‘a quti" qo‘shimchasi bilan o‘rtacha chekni oshiring.',
    actionType: 'service',
    targetServiceId: 'product-photo-studio',
  },
  {
    id: 'idea-coffee-morning',
    number: 26,
    emoji: '☕️',
    title: 'Tonggi kofe oldindan buyurtma',
    category: 'Sotuv & Rasm',
    summary: 'Mijoz ofisga ketayotib Mini Ilovadan latte + kruassan tanlab, navbatsiz olib ketadi.',
    actionType: 'service',
    targetServiceId: 'product-photo-studio',
  },
  {
    id: 'idea-flower-express',
    number: 27,
    emoji: '💐',
    title: '1 soatda gul yetkazish vitrinasi',
    category: 'Sotuv & Rasm',
    summary: 'Atirgul guldastalari rasmi, tabrik kartasi matni va manzil tugmasi bilan qulay sotuv.',
    actionType: 'service',
    targetServiceId: 'product-photo-studio',
  },
  {
    id: 'idea-flash-sale-pause',
    number: 28,
    emoji: '⚡',
    title: 'Chegirmadan oldin tanaffus rejimi',
    category: 'Bot Nazorati',
    summary: 'Yangi narxlarni kiritayotganda botni 2 daqiqa tanaffusga qo‘yib xatoliksiz yangilang.',
    actionType: 'service',
    targetServiceId: 'bot-maintenance',
  },
  {
    id: 'idea-vip-dm-support',
    number: 29,
    emoji: '💬',
    title: 'Buyurtma kechiksa shaxsiy DM + promokod',
    category: 'Bot Nazorati',
    summary: 'Mijozga bot nomidan bevosita yozib, kechikish uchun 10% promokod sovg‘a qiling.',
    actionType: 'service',
    targetServiceId: 'bot-direct-crm',
  },
  {
    id: 'idea-command-polish',
    number: 30,
    emoji: '⌨️',
    title: '5 ta oltin /buyruq formulasi',
    category: 'Bot Nazorati',
    summary: '/start, /katalog, /savatcha, /aksiya, /aloqa — mijoz adashmasdan 1 klikda topadi.',
    actionType: 'service',
    targetServiceId: 'bot-commands-sync',
  },
  {
    id: 'idea-weekly-json',
    number: 31,
    emoji: '💾',
    title: 'Haftalik bot zaxira odati',
    category: 'Bot Nazorati',
    summary: 'Har yakshanba JSON zaxira yuklab oling — mahsulot va buyurtmalar har doim xavfsiz.',
    actionType: 'service',
    targetServiceId: 'bot-json-backup',
  },
  {
    id: 'idea-discount-copy',
    number: 32,
    emoji: '🔥',
    title: 'Sotuv postining tayyor shabloni',
    category: 'Sotuv & Rasm',
    summary: 'Rasmli kanal posti uchun yuqori konversiyali tayyor matn shablonini nusxalab ishlating.',
    actionType: 'copy',
    copySample: '🔥 BUGUN -20% CHEGIRMA!\n\n✅ Kafolatlangan sifat\n🚚 Shahar bo‘ylab tez yetkazish\n💳 Click / Payme / Naqd\n\n👇 Buyurtma berish uchun botga kiring:',
  },
  {
    id: 'idea-dynamic-prices',
    number: 33,
    emoji: '💸',
    title: 'Ombor tugaganda yashirish qoidasi',
    category: 'Sotuv & Rasm',
    summary: 'Tugagan tovarni o‘chirmang — "Yashirish" qilib qo‘ying va qayta kelganda 1 tugmada yoqing.',
    actionType: 'service',
    targetServiceId: 'quick-price-updater',
  },
  {
    id: 'idea-work-hours-clock',
    number: 34,
    emoji: '🕘',
    title: 'Ish vaqti + Toshkent soati',
    category: 'Profil & Soat',
    summary: 'Menejer profilida real soat va Bio da "Buyurtma: 09:00–22:00" yozuvi ishonchni oshiradi.',
    actionType: 'clock',
    clockPreset: { fontId: 'normal', placement: 'suffix', separator: ' · ', includeAnalogEmoji: true, bioBase: 'Buyurtma: 09:00–22:00' },
  },
  {
    id: 'idea-night-promo-drop',
    number: 35,
    emoji: '🌙',
    title: 'Kechki 20:00 flash-aksiya rassilkasi',
    category: 'Kanal & Guruh',
    summary: 'Mijozlar eng faol paytda rasm + 3 soatlik promokod bilan bot rassilkasini yuboring.',
    actionType: 'service',
    targetServiceId: 'broadcast-safe',
  },
  {
    id: 'idea-stars-gift-pack',
    number: 36,
    emoji: '⭐',
    title: 'Stars bilan raqamli paket sotish',
    category: 'Mini App & To‘lov',
    summary: 'Tayyor rasmlar to‘plami, kurs yoki VIP guruhni Telegram Stars orqali butun dunyoga soting.',
    actionType: 'service',
    targetServiceId: 'tg-stars',
  },
  {
    id: 'idea-sms-one-tap',
    number: 37,
    emoji: '📲',
    title: 'Telefon + SMS bilan 30 soniyada soat',
    category: 'Profil & Soat',
    summary: 'Murakkab sozlamasiz: telefon raqamingizni va kelgan tasdiqlash kodini kiriting — jonli soat darhol yoqiladi.',
    actionType: 'connect',
  },
  {
    id: 'idea-superscript-minimal',
    number: 38,
    emoji: '🫧',
    title: 'Yuqori indeksli (¹⁴:²⁵) minimal soat',
    category: 'Profil & Soat',
    summary: 'Ism yonida nozik va zamonaviy ko‘rinadigan ultra-minimal soat uslubi — ko‘zga og‘ir tushmaydi.',
    actionType: 'clock',
    clockPreset: { fontId: 'superscript', placement: 'suffix', separator: ' ', includeAnalogEmoji: false, bioBase: 'Toshkent · Minimal' },
  },
  {
    id: 'idea-fullwidth-vip',
    number: 39,
    emoji: '✨',
    title: 'Keng shriftli VIP profil soati',
    category: 'Premium & Biznes',
    summary: 'Konsultant va rahbarlar uchun hashamatli keng raqamlar (１４:２５) va yulduzcha ajratuvchi.',
    actionType: 'clock',
    clockPreset: { fontId: 'fullwidth', placement: 'suffix', separator: ' ✨ ', includeAnalogEmoji: false, autoBioEnabled: true, autoBioIncludeDate: true, bioBase: 'VIP konsalting' },
  },
  {
    id: 'idea-circled-creative',
    number: 40,
    emoji: '🔵',
    title: 'Doirali raqamlar (①④:②⑤) SMM uslubi',
    category: 'Profil & Soat',
    summary: 'Dizayner, bloger va SMM mutaxassislari uchun chatlarda darhol ajralib turuvchi kreativ soat.',
    actionType: 'clock',
    clockPreset: { fontId: 'circled', placement: 'suffix', separator: ' • ', includeAnalogEmoji: false, bioBase: 'SMM & Kontent yaratuvchi' },
  },
  {
    id: 'idea-subscript-calm',
    number: 41,
    emoji: '🌿',
    title: 'Pastki indeksli sokin soat',
    category: 'Profil & Soat',
    summary: 'Ismingizni asosiy o‘rinda qoldirib, vaqtni pastda nozik (₁₄:₂₅) ko‘rsatish g‘oyasi.',
    actionType: 'clock',
    clockPreset: { fontId: 'subscript', placement: 'suffix', separator: ' ', includeAnalogEmoji: false, bioBase: 'Sokin fokus rejimi' },
  },
  {
    id: 'idea-ar-sales-funnel',
    number: 42,
    emoji: '🛍️',
    title: 'Shaxsiy DM dan Mini Ilovaga voronka',
    category: 'Avtomatlashtirish',
    summary: 'Mijoz shaxsiy akkauntingizga yozsa, avto-javob darhol katalog va buyurtma botingizga yo‘naltiradi.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-sales',
  },
  {
    id: 'idea-ar-offhours-sleep',
    number: 43,
    emoji: '🌙',
    title: 'Tungi 19:00–09:00 uyqu avto-javobi',
    category: 'Avtomatlashtirish',
    summary: 'Faqat ish vaqtidan tashqarida ishga tushadi — kunduzi o‘zingiz yozasiz, kechasi tizim javob beradi.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-offhours',
  },
  {
    id: 'idea-ar-meeting-busy',
    number: 44,
    emoji: '🤝',
    title: 'Majlis va dars vaqti javobi',
    category: 'Avtomatlashtirish',
    summary: 'Uchrashuvda yoki darsda bo‘lganda 1 bosishda xushmuomala bandlik xabarini yoqib qo‘ying.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-busy',
  },
  {
    id: 'idea-ar-freelancer-lead',
    number: 45,
    emoji: '💻',
    title: 'Freelancer buyurtma qabul qilish matni',
    category: 'Avtomatlashtirish',
    summary: 'Yangi mijozdan darhol loyiha turi, muddati va byudjetini so‘rab vaqtingizni 3 barobar tejaydi.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-dev',
  },
  {
    id: 'idea-ar-travel-away',
    number: 46,
    emoji: '✈️',
    title: 'Safar va ta’til rejimi (Cooldown 6 soat)',
    category: 'Avtomatlashtirish',
    summary: 'Safarda Telegramga kam kirganda muhim odamlarga telefonga chiqishni eslatib qo‘yadi.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-travel',
  },
  {
    id: 'idea-ar-support-ticket',
    number: 47,
    emoji: '🎧',
    title: 'Texnik yordam uchun tezkor avto-javob',
    category: 'Bot Nazorati',
    summary: 'Mijoz yozishi bilan buyurtma raqami yoki skrinshot so‘raydi — muammo tezroq hal bo‘ladi.',
    actionType: 'autoreply',
    autoReplyPresetId: 'ar-support',
  },
  {
    id: 'idea-dubai-business-clock',
    number: 48,
    emoji: '🏜️',
    title: 'Dubay (UTC+4) eksport/biznes soati',
    category: 'Profil & Soat',
    summary: 'Dubay bilan ishlaydigan tadbirkorlar uchun mahalliy vaqtni ism yonida jonli ko‘rsatish.',
    actionType: 'clock',
    clockPreset: { fontId: 'sans', placement: 'suffix', separator: ' • ', includeAnalogEmoji: true, timeZone: 'Asia/Dubai', bioBase: 'Dubai · Export & Trade' },
  },
  {
    id: 'idea-istanbul-cargo-clock',
    number: 49,
    emoji: '🌉',
    title: 'Istanbul kargo va import profili',
    category: 'Sotuv & Rasm',
    summary: 'Turkiyadan tovar olib keluvchilar uchun Istanbul vaqti + savdo avto-javobi kombinatsiyasi.',
    actionType: 'clock',
    clockPreset: { fontId: 'mono', placement: 'suffix', separator: ' ✨ ', includeAnalogEmoji: false, timeZone: 'Europe/Istanbul', bioBase: 'Istanbul Kargo · Buyurtma @bot' },
  },
  {
    id: 'idea-dual-goal-bio',
    number: 50,
    emoji: '🎯',
    title: 'Yil maqsadi sanagichi + Jonli soat',
    category: 'Profil & Soat',
    summary: 'Bio da muhim launch, imtihon yoki yangi yilgacha qolgan kunlarni har kuni o‘zi kamaytiradi.',
    actionType: 'clock',
    clockPreset: { fontId: 'bold', placement: 'suffix', separator: ' | ', includeAnalogEmoji: true, autoBioEnabled: true, autoBioIncludeDate: false, bioBase: 'Focus mode', countdownLabel: 'Launch gacha', countdownDate: '2027-01-01' },
  },
  {
    id: 'idea-kw-price-copy',
    number: 51,
    emoji: '💬',
    title: '"Narx" va "Manzil" tayyor javob juftligi',
    category: 'Sotuv & Rasm',
    summary: 'Eng ko‘p beriladigan savollarga 1 soniyada aniq javob yuboradigan shaxsiy avto-javob matni.',
    actionType: 'copy',
    copySample: 'Assalomu alaykum! Narxlar va mavjud rang/o‘lchamlarni @sizning_bot Mini Ilovasida ko‘rishingiz mumkin.\n📍 Manzil: Toshkent, 09:00–20:00\n🚚 Yetkazib berish: 1–3 soatda!',
  },
  {
    id: 'idea-all-in-one-suite',
    number: 52,
    emoji: '🚀',
    title: 'Barchasi bitta skriptda (24/7 VPS)',
    category: 'Avtomatlashtirish',
    summary: 'Jonli soat + Avto-Bio + Kalit so‘zli Avto-Javob + Always Online — hammasi bitta Python faylda.',
    actionType: 'connect',
  },
  {
    id: 'idea-clean-seller-bio',
    number: 53,
    emoji: '🛍️',
    title: 'Sotuvchi profili uchun ixcham Bio',
    category: 'Sotuv & Rasm',
    summary: 'Sana va sanagich bilan birga 70 belgi ichiga sig‘adigan, mijozni darhol botga yo‘naltiruvchi Bio.',
    actionType: 'copy',
    copySample: 'Buyurtma: @shop_bot · Yetkazish 2 soatda · 09:00–21:00',
  },
  {
    id: 'idea-worktime-bio',
    number: 54,
    emoji: '🕘',
    title: 'Ish vaqti + javob kafolati Bio',
    category: 'Profil & Soat',
    summary: 'Mijozlar qaysi payt yozishini bilishi uchun aniq grafik va javob vaqti ko‘rsatilgan Bio.',
    actionType: 'copy',
    copySample: 'Ish: 09:00–20:00 · Xabarga 10 daqiqada javob beraman',
  },
  {
    id: 'idea-kino-admin-bio',
    number: 55,
    emoji: '🎬',
    title: 'Kino bot admini uchun Bio',
    category: 'Kanal & Guruh',
    summary: 'Profilga kirgan har bir foydalanuvchini kino kodi qidirish botingizga olib kiruvchi qisqa Bio.',
    actionType: 'copy',
    copySample: 'HD kinolar kodi: @kino_bot · Reklama uchun DM yozing',
  },
  {
    id: 'idea-minimal-clean-profile',
    number: 56,
    emoji: '✨',
    title: 'Minimal toza profil (70 belgiga mos)',
    category: 'Profil & Soat',
    summary: 'Ism yonida nafis soat, qisqa Bio va ortiqcha so‘zsiz zamonaviy Telegram ko‘rinishi.',
    actionType: 'clock',
    clockPreset: {
      fontId: 'sans',
      placement: 'suffix',
      separator: ' · ',
      bioBase: 'Oddiy. Aniq. Ishonchli.',
      includeAnalogEmoji: true,
      autoBioIncludeDate: true,
    },
  },
  {
    id: 'idea-continuous-autoreply',
    number: 57,
    emoji: '⚡',
    title: 'Uzluksiz avto-javob (0 daqiqa)',
    category: 'Avtomatlashtirish',
    summary: '15 daqiqa kutmasdan kelgan har bir xabarga 2 soniyalik aqlli himoya bilan darhol javob berish strategiyasi.',
    actionType: 'copy',
    copySample: 'Uzluksiz rejim: har bir xabarga tezkor va tabiiy javob — mijoz kutmaydi!',
  },
  {
    id: 'idea-ai-live-models',
    number: 58,
    emoji: '🧠',
    title: 'AI API dan jonli model tanlash',
    category: 'Avtomatlashtirish',
    summary: 'API kalitingizni kiritib «Modellarni yuklash» tugmasini bosing — eskirgan modellarga duch kelmaysiz.',
    actionType: 'copy',
    copySample: 'Tavsiya: Gemini (gemini-helium), OpenAI (gpt-6-luna), Claude (claude-haiku-5-5), Groq',
  },
  {
    id: 'idea-account-isolation',
    number: 59,
    emoji: '🔒',
    title: 'Umumiy qurilmada xavfsiz almashish',
    category: 'Xavfsizlik',
    summary: 'Boshqa odam telefonidan kirganingizda Hisob → «Boshqa akkaunt» yoki «Chiqish» bilan sessiyani tozalab qo‘ying.',
    actionType: 'copy',
    copySample: 'Xavfsizlik: Telegram → Sozlamalar → Qurilmalar bo‘limidan faol sessiyalarni ham tekshirib turing.',
  },
  {
    id: 'idea-stars-vip-bio',
    number: 60,
    emoji: '⭐',
    title: 'Telegram Stars & VIP Bio',
    category: 'Kanal & Guruh',
    summary: 'Yopiq kanalingizga Stars orqali bir bosishda obuna sotish uchun qisqa va ishonchli Bio.',
    actionType: 'copy',
    copySample: 'VIP kanal (reklamasiz) · Stars/Click: @sizning_bot',
  },
  {
    id: 'idea-night-mode-clock',
    number: 61,
    emoji: '🌙',
    title: 'Tungi navbatchi profil + Bio',
    category: 'Profil & Soat',
    summary: 'Kecha soat 22:00 dan keyin mijozlarga ertalab javob berish kafolati bilan tinch ishlaydigan profil.',
    actionType: 'clock',
    clockPreset: {
      fontId: 'bold',
      placement: 'suffix',
      separator: ' · ',
      bioBase: 'Tungi xabarlarga 09:00 da javob beramiz',
      includeAnalogEmoji: true,
      autoBioIncludeDate: false,
    },
  },
  {
    id: 'idea-dual-language-reply',
    number: 62,
    emoji: '🌍',
    title: 'O‘zbekcha / Ruscha avto-javob',
    category: 'Avtomatlashtirish',
    summary: 'Toshkent va xalqaro mijozlar uchun bitta AI yoqib, har kimga o‘z tilida ravon javob bering.',
    actionType: 'copy',
    copySample: 'Assalomu alaykum! Qaysi xizmat kerak? / Здравствуйте! Чем могу помочь?',
  },
];
