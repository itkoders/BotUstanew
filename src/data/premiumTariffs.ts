export type PremiumVertical =
  | 'cinema'
  | 'music'
  | 'games'
  | 'shop'
  | 'food'
  | 'education'
  | 'booking'
  | 'smm'
  | 'community'
  | 'business';

export interface PremiumPlanSpec {
  id: 'start' | 'pro' | 'vip';
  name: string;
  badge?: string;
  emoji: string;
  monthlyPrice: number;
  highlight?: boolean;
  perks: string[];
}

export interface MonetizationIdea {
  emoji: string;
  title: string;
  detail: string;
}

export interface PremiumCatalogPack {
  vertical: PremiumVertical;
  headline: string;
  subtitle: string;
  annualDiscountPct: number;
  plans: PremiumPlanSpec[];
  ideas: MonetizationIdea[];
}

const EXACT_TEMPLATE_VERTICAL: Record<string, PremiumVertical> = {
  // Cinema / Video
  'kino-bot': 'cinema',
  'anime-bot': 'cinema',
  'drama-bot': 'cinema',
  // Music
  'musiqa-bot': 'music',
  // Games & Mafia
  'mafia-bot': 'games',
  'donat-shop-bot': 'games',
  'tekin-almaz-bot': 'games',
  'tekin-uc-bot': 'games',
  // Shop / E-commerce
  'online-dokon': 'shop',
  'gul-dokoni': 'shop',
  'kiyim-brendi': 'shop',
  'avto-salon': 'shop',
  'mebel-zakaz': 'shop',
  // Food & Coffee
  'restoran-yetkazish': 'food',
  'kofexona-loyallik': 'food',
  // Education & Quiz
  'oquv-markazi': 'education',
  'onlayn-kurs': 'education',
  'viktorina-test': 'education',
  'milliy-sertifikat-bot': 'education',
  // Booking / Health / Services
  'gozallik-saloni': 'booking',
  'stomatologiya': 'booking',
  'avto-servis': 'booking',
  'fitnes-klub': 'booking',
  'mehmonxona-dacha': 'booking',
  'laboratoriya-tahlil': 'booking',
  'sartarosh-navbat-bot': 'booking',
  'taxi-bot': 'booking',
  // SMM
  'nakrutka-smm': 'smm',
  // Community / Channels / Giveaways
  'obuna-vip': 'community',
  'konkurs-referal': 'community',
  'star-konkurs-bot': 'community',
  'giveaway-bot': 'community',
  'open-budget-bot': 'community',
  'tadbir-chipta': 'community',
  // Business & CRM
  'sayohat-agentligi': 'business',
  'kochmas-mulk': 'business',
  'hr-vakansiya': 'business',
  'qollab-quvvatlash': 'business',
  'kuryer-pochta': 'business',
  'pul-ishla-bot': 'business',
  'menu-bot': 'business',
  'aloqa-bot': 'business',
};

export function resolvePremiumVertical(mode: string, category = '', name = ''): PremiumVertical {
  const tokens = `${category} ${name}`.toLowerCase();
  const explicitKey = String(category || '').trim().toLowerCase();
  if (EXACT_TEMPLATE_VERTICAL[explicitKey]) {
    return EXACT_TEMPLATE_VERTICAL[explicitKey];
  }
  const idToken = Object.keys(EXACT_TEMPLATE_VERTICAL).find((k) => tokens.includes(k));
  if (idToken) return EXACT_TEMPLATE_VERTICAL[idToken];

  if (mode === 'cinema' || /\b(kino|film|serial|anime|multfilm|drama)\b/.test(tokens)) return 'cinema';
  if (mode === 'music' || /\b(musiqa|music|mp3|trek|podcast|radio)\b/.test(tokens)) return 'music';
  if (mode === 'smm' || /\b(smm|obunachi|nakrutka|target)\b/.test(tokens)) return 'smm';
  if (mode === 'mafia' || mode === 'game' || /\b(mafia|game|oyin|o‘yin|donat|almaz|pubg)\b/.test(tokens)) return 'games';
  if (/\b(konkurs|giveaway|referal|yopiq klub|hamjamiyat|tadbir|chipta|budget)\b/.test(tokens)) return 'community';
  if (mode === 'edu' || mode === 'course' || /\b(kurs|ta’lim|talim|ielts|english|sertifikat|maktab|viktorina)\b/.test(tokens)) return 'education';
  if (mode === 'food' || /\b(taom|pizza|burger|kafe|kofe|restoran|shashlik|oshxona)\b/.test(tokens)) return 'food';
  if (mode === 'booking' || /\b(klinika|salon|barber|sartarosh|stomat|bron|navbat|servis|fitnes|laboratoriya|mehmonxona|dacha|taxi)\b/.test(tokens)) return 'booking';
  if (mode === 'store' || mode === 'shop' || /\b(do‘kon|dokon|savdo|market|kiyim|mebel|gul|texnika)\b/.test(tokens)) return 'shop';
  return 'business';
}

const PACKS: Record<PremiumVertical, PremiumCatalogPack> = {
  cinema: {
    vertical: 'cinema',
    headline: 'Kino Premium & VIP obuna',
    subtitle: 'Reklamasiz 4K tomosha, yopiq premyera kanali va barcha kodlar.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Start',
        emoji: '🎬',
        monthlyPrice: 19000,
        perks: ['HD 1080p sifat', 'Majburiy reklamasiz qidiruv', 'Shaxsiy «Saqlanganlar» ro‘yxati'],
      },
      {
        id: 'pro',
        name: 'VIP Cinema',
        badge: 'Eng mashhur',
        emoji: '👑',
        monthlyPrice: 39000,
        highlight: true,
        perks: ['4K Ultra HD + tez server', 'Premyeralar 48 soat oldin', 'Yopiq VIP kino kanalga avto-kirish', 'Cheksiz yuklab olish'],
      },
      {
        id: 'vip',
        name: 'Oilaviy VIP',
        emoji: '🌟',
        monthlyPrice: 69000,
        perks: ['5 tagacha qurilma/profil', 'Serial yangi qism eslatmasi', 'Buyurtma bo‘yicha kino topib berish', 'Shaxsiy admin yordami'],
      },
    ],
    ideas: [
      { emoji: '🎟️', title: 'Bir martalik premyera chiptasi', detail: 'Yangi kinolarni 5 000–10 000 so‘mga alohida ochib sotish.' },
      { emoji: '👥', title: 'Do‘stini chaqir — 7 kun VIP', detail: 'Referal havola orqali 3 ta obunachi olib kelganlarga bonus.' },
      { emoji: '⏳', title: 'Avto-uzaytirish va eslatma', detail: 'Obuna tugashidan 2 kun oldin chegirmali taklif yuborish.' },
    ],
  },
  music: {
    vertical: 'music',
    headline: 'Musiqa Premium (Reklamasiz)',
    subtitle: 'Cheksiz HD treklar, matnlar, oflayn saqlash va Shazam qidiruvi.',
    annualDiscountPct: 25,
    plans: [
      {
        id: 'start',
        name: 'Lite',
        emoji: '🎧',
        monthlyPrice: 15000,
        perks: ['Reklamasiz qidiruv', '320 kbps yuqori sifat', 'Kunlik yangi hitlar to‘plami'],
      },
      {
        id: 'pro',
        name: 'Music Pro',
        badge: 'Tavsiya',
        emoji: '🔥',
        monthlyPrice: 29000,
        highlight: true,
        perks: ['Cheksiz pleylist & oflayn kesh', 'Qo‘shiq matni va karaoke', 'Ovoz/audio orqali tezkor topish', 'AI kayfiyat bo‘yicha tavsiya'],
      },
      {
        id: 'vip',
        name: 'Creator VIP',
        emoji: '💎',
        monthlyPrice: 55000,
        perks: ['Oila uchun 4 ta akkaunt', 'Yangi relizlardan darhol xabar', 'Exclusive DJ mix va remikslar', 'Prioritet server tezligi'],
      },
    ],
    ideas: [
      { emoji: '🎵', title: 'Eksklyuziv pleylist paketi', detail: 'To‘y, sport va mashina uchun saralangan albomlarni sotish.' },
      { emoji: '📢', title: 'Ijrochi promosi', detail: 'Yangi qo‘shiqchilarni Top-10 qidiruvda chiqarish xizmati.' },
      { emoji: '🎁', title: '3 kunlik bepul sinov', detail: 'Yangi foydalanuvchiga 3 kun VIP berib, konversiyani oshiring.' },
    ],
  },
  games: {
    vertical: 'games',
    headline: 'O‘yin & Mafia VIP Club',
    subtitle: 'Maxsus rollar, reyting ligasi, sovrinli turnirlar va VIP nishonlar.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'O‘yinchi',
        emoji: '🎮',
        monthlyPrice: 19000,
        perks: ['Kunlik 2× oltin/tangalar', 'Profilda maxsus ramka', 'Mag‘lubiyatdan 1× himoya'],
      },
      {
        id: 'pro',
        name: 'Mafia VIP',
        badge: 'Xit',
        emoji: '🕵️',
        monthlyPrice: 39000,
        highlight: true,
        perks: ['Maxsus rollar tanlash imkoni', 'Cheksiz shaxsiy turnir xonalari', 'Top-100 reyting nishoni', 'Reklamasiz tezkor o‘yin'],
      },
      {
        id: 'vip',
        name: 'Don / Klub egasi',
        emoji: '👑',
        monthlyPrice: 79000,
        perks: ['O‘z guruhi uchun VIP bot brendi', 'Haftalik sovrinli chempionat', 'Maxsus animatsion yutuqlar', 'Prioritet qo‘llab-quvvatlash'],
      },
    ],
    ideas: [
      { emoji: '🏆', title: 'Sovrinli hafta turnirlari', detail: 'Kirish to‘lovi bilan yopiq chempionat va pul/yulduz sovrini.' },
      { emoji: '🎭', title: 'Premium rollar va skinlar', detail: 'Don, Komissar va shahar rollari uchun noyob dizayn sotish.' },
      { emoji: '💎', title: 'Tangalar do‘koni', detail: 'Bir martalik paketlar: 100 / 500 / 2 000 tanga Click/Payme orqali.' },
    ],
  },
  shop: {
    vertical: 'shop',
    headline: 'Sodiqlik & VIP Xaridor Klub',
    subtitle: 'Har xariddan keshbek, bepul yetkazib berish va yopiq chegirmalar.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Smart',
        emoji: '🛍️',
        monthlyPrice: 25000,
        perks: ['Har xariddan 3% keshbek', 'Yangi mahsulotlardan birinchi xabar', 'Shaxsiy promokod'],
      },
      {
        id: 'pro',
        name: 'Prime VIP',
        badge: 'Foydali',
        emoji: '👑',
        monthlyPrice: 49000,
        highlight: true,
        perks: ['Shahar ichida BEPUL dostavka', 'Har xariddan 7% keshbek', 'Yopiq 20% gacha chegirmalar', 'Qaytarishda ustuvor xizmat'],
      },
      {
        id: 'vip',
        name: 'Business / Optom',
        emoji: '🏢',
        monthlyPrice: 129000,
        perks: ['Maxsus ulgurji narxlar', 'Shaxsiy menejer 24/7', 'Muddatli to‘lov / nasiya limiti', 'Kafolatlangan ombor zaxirasi'],
      },
    ],
    ideas: [
      { emoji: '💰', title: 'Keshbek hamyoni', detail: 'Har xariddan bonus yig‘ilib, keyingi xaridda 30% gacha to‘lash.' },
      { emoji: '🔥', title: 'Flash-sale yopiq guruhi', detail: 'Faqat VIP mijozlarga 2 soatlik katta chegirmalar ochish.' },
      { emoji: '📦', title: 'Obuna qutisi (Box)', detail: 'Har oy kerakli mahsulotlar to‘plamini avtomatik yetkazish.' },
    ],
  },
  food: {
    vertical: 'food',
    headline: 'Mazali Club — Bepul Yetkazish',
    subtitle: 'Kuryer tekin, tug‘ilgan kun bonusi va har buyurtmada keshbek.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Tashrif',
        emoji: '🍔',
        monthlyPrice: 25000,
        perks: ['5% keshbek bonus', 'Buyurtmani tezroq tayyorlash', 'Haftalik maxsus kupon'],
      },
      {
        id: 'pro',
        name: 'Dostavka Free',
        badge: 'Eng zo‘r',
        emoji: '🛵',
        monthlyPrice: 49000,
        highlight: true,
        perks: ['Cheksiz bepul yetkazib berish', '10% keshbek har buyurtmada', 'Tug‘ilgan kunga sovg‘a set', 'Maxfiy menyuga kirish'],
      },
      {
        id: 'vip',
        name: 'Ofis / Oilaviy',
        emoji: '🍕',
        monthlyPrice: 119000,
        perks: ['Har kunlik biznes-lanch chegirma', '4 tagacha manzil biriktirish', 'Oldindan soatga bron qilish', 'Shaxsiy kuryer nazorati'],
      },
    ],
    ideas: [
      { emoji: '☕', title: 'Oylik kofe / nonushta abonement', detail: 'Har kuni 1 stakan kofe uchun 1 oylik qulay tarif.' },
      { emoji: '🎉', title: 'Kombo + upsell tugmalari', detail: 'Savatga ichimlik va desertni 1 klikda chegirma bilan taklif qilish.' },
      { emoji: '⏱️', title: 'Soatbay aksiya', detail: 'Tushlik va kechqurun bo‘sh soatlarga 15% promokod yuborish.' },
    ],
  },
  education: {
    vertical: 'education',
    headline: 'O‘quv Premium & Mentorlik',
    subtitle: 'Barcha darslar, amaliy topshiriqlar, sertifikat va jonli tahlil.',
    annualDiscountPct: 25,
    plans: [
      {
        id: 'start',
        name: 'Mustaqil',
        emoji: '📚',
        monthlyPrice: 49000,
        perks: ['Barcha video darslar bazasi', 'Uy vazifalari va testlar', 'Yopiq o‘quvchilar chati'],
      },
      {
        id: 'pro',
        name: 'Mentor Pro',
        badge: 'Tavsiya',
        emoji: '🎓',
        monthlyPrice: 149000,
        highlight: true,
        perks: ['Kurator tekshiruvi va fikri', 'Haftalik jonli savol-javob', 'Rasmiy elektron sertifikat', 'Cheksiz AI mashq/test'],
      },
      {
        id: 'vip',
        name: 'VIP Individual',
        emoji: '🏆',
        monthlyPrice: 349000,
        perks: ['Ustoz bilan 1-ga-1 darslar', 'Shaxsiy o‘quv rejasi', 'Portfolio va ishga yo‘naltirish', 'Umrbod yangilanishlar'],
      },
    ],
    ideas: [
      { emoji: '🧩', title: 'Mini-kurs / intensiv marathon', detail: '7 kunlik arzon marafon orqali asosiy kursga olib kirish.' },
      { emoji: '📜', title: 'Sertifikat & imtihon paketi', detail: 'Mock test natijasi bilan PDF sertifikat berish.' },
      { emoji: '👯', title: 'Birga o‘qi — 20% chegirma', detail: 'Do‘stini taklif qilgan o‘quvchiga keyingi oyga chegirma.' },
    ],
  },
  booking: {
    vertical: 'booking',
    headline: 'VIP Xizmat & Abonementlar',
    subtitle: 'Navbatsiz qabul, doimiy chegirmalar va eslatmalar.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Standart',
        emoji: '📅',
        monthlyPrice: 39000,
        perks: ['Ustuvor vaqt tanlash', 'Avtomatik SMS/Telegram eslatma', 'Xizmatlardan 5% chegirma'],
      },
      {
        id: 'pro',
        name: 'VIP Mijoz',
        badge: 'Mashhur',
        emoji: '✨',
        monthlyPrice: 89000,
        highlight: true,
        perks: ['Navbatsiz tezkor qabul', '15% chegirma barcha xizmatlarga', 'Sevimli ustani oldindan band qilish', 'Oyiga 1 ta bepul konsultatsiya'],
      },
      {
        id: 'vip',
        name: 'Oilaviy / Klub',
        emoji: '👑',
        monthlyPrice: 179000,
        perks: ['4 tagacha oila a’zosiga amal qiladi', 'Shaxsiy koordinator', 'Dam olish kunlari ham VIP oyna', 'Sovg‘a sertifikatlari'],
      },
    ],
    ideas: [
      { emoji: '🎫', title: '5+1 tashrif abonementi', detail: '5 marta oldindan to‘lasa 6-chisi bepul — naqd pul oqimini oshiradi.' },
      { emoji: '🔔', title: 'Qayta yozilish eslatmasi', detail: 'Soch/tish/avto xizmatdan 30 kun o‘tgach avto-taklif yuborish.' },
      { emoji: '🎁', title: 'Elektron sovg‘a sertifikat', detail: 'Bayramlarda yaqinlarga Telegram orqali hadya qilish.' },
    ],
  },
  smm: {
    vertical: 'smm',
    headline: 'SMM Reseller & VIP Tariflar',
    subtitle: 'Ulgurji narxlar, avto-buyurtma, API va shaxsiy menejer.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Blogger',
        emoji: '📈',
        monthlyPrice: 49000,
        perks: ['5% chegirma barcha xizmatlarga', 'Tezkor boshlanish kafolati', 'Haftalik trend hisobot'],
      },
      {
        id: 'pro',
        name: 'Reseller Pro',
        badge: 'Top',
        emoji: '🚀',
        monthlyPrice: 129000,
        highlight: true,
        perks: ['18% gacha ulgurji narxlar', 'Kafolatlangan refill tugmasi', 'Prioritet server navbati', 'API orqali avto-ulanish'],
      },
      {
        id: 'vip',
        name: 'Agentlik VIP',
        emoji: '💎',
        monthlyPrice: 299000,
        perks: ['Maksimal 25% chegirma', 'Shaxsiy akkaunt-menejer', 'Balansni avtomatik to‘ldirish', 'Katta buyurtmalarga maxsus narx'],
      },
    ],
    ideas: [
      { emoji: '💳', title: 'Balans bonusi (+10%)', detail: '500 000 so‘mdan ko‘p to‘ldirganda qo‘shimcha bonus qo‘shish.' },
      { emoji: '🔁', title: 'Oylik kanal parvarishi', detail: 'Har kuni avtomatik ko‘rish, reaksiya va obunachi paketi.' },
      { emoji: '🤝', title: 'Hamkorlik komissiyasi', detail: 'Yangi mijoz olib kelganlarga 5% doimiy keshbek.' },
    ],
  },
  community: {
    vertical: 'community',
    headline: 'Yopiq Klub & VIP Obuna',
    subtitle: 'Eksklyuziv muhokamalar, tajriba almashish va reklamasiz hamjamiyat.',
    annualDiscountPct: 25,
    plans: [
      {
        id: 'start',
        name: 'A’zo',
        emoji: '💬',
        monthlyPrice: 29000,
        perks: ['Yopiq kanal va guruhga kirish', 'Haftalik foydali dayjest', 'Ovoz berishlarda qatnashish'],
      },
      {
        id: 'pro',
        name: 'Insayder VIP',
        badge: 'Tavsiya',
        emoji: '🔥',
        monthlyPrice: 69000,
        highlight: true,
        perks: ['Eksklyuziv netvorking chat', 'Jonli podkast va vebinarlar', 'Arxiv fayl va shablonlar bazasi', 'Savollarga admin javobi'],
      },
      {
        id: 'vip',
        name: 'Patron / Hamkor',
        emoji: '👑',
        monthlyPrice: 149000,
        perks: ['Kanalda loyihani tanishtirish', '1-ga-1 ekspert sessiyasi', 'VIP uchrashuvlarga taklif', 'Maxsus profil unvoni'],
      },
    ],
    ideas: [
      { emoji: '🔐', title: 'Avto-kick va avto-invite', detail: 'Obuna tugasa bot o‘zi chiqaradi, to‘lasa bir soniyada qaytaradi.' },
      { emoji: '🎙️', title: 'Haftalik yopiq ovozli chat', detail: 'Muntazam foyda — obunani uzoq saqlashning eng yaxshi yo‘li.' },
      { emoji: '📦', title: 'Shablon va resurslar ombori', detail: 'Tayyor PDF/fayl/kodlarni faqat VIP a’zolarga ochish.' },
    ],
  },
  business: {
    vertical: 'business',
    headline: 'Biznes Premium Tariflar',
    subtitle: 'Tezkor xizmat, ustuvor yordam, chegirmalar va shaxsiy menejer.',
    annualDiscountPct: 20,
    plans: [
      {
        id: 'start',
        name: 'Start',
        emoji: '🚀',
        monthlyPrice: 39000,
        perks: ['Asosiy funksiyalar cheklovsiz', 'Avtomatik bildirishnomalar', 'Standart yordam xizmati'],
      },
      {
        id: 'pro',
        name: 'Pro Business',
        badge: 'Tavsiya',
        emoji: '👑',
        monthlyPrice: 99000,
        highlight: true,
        perks: ['Reklamasiz toza interfeys', 'Shaxsiy menejer va tez javob', 'Kengaytirilgan hisobot & bonuslar', 'Majburiy obuna va analitika'],
      },
      {
        id: 'vip',
        name: 'Enterprise VIP',
        emoji: '💎',
        monthlyPrice: 249000,
        perks: ['Barcha filiallar va jamoa uchun', 'Maxsus brendlash va domen', 'API/CRM integratsiyasi', '24/7 VIP qo‘llab-quvvatlash'],
      },
    ],
    ideas: [
      { emoji: '🎯', title: 'Yillik tarif (−20% tejash)', detail: 'Bir yillik to‘lov orqali daromadni oldindan barqarorlashtiring.' },
      { emoji: '🎁', title: 'Bepul sinov + keshbek', detail: 'Yangi mijozlarga 7 kunlik bonus bilan ishonch hosil qildiring.' },
      { emoji: '🤝', title: 'Referal hamkorlik dasturi', detail: 'Har bir jalb qilingan mijozdan 10–15% doimiy bonus.' },
    ],
  },
};

export function getPremiumCatalogForTemplate(
  mode: string,
  category = '',
  name = '',
): PremiumCatalogPack {
  const vertical = resolvePremiumVertical(mode, category, name);
  return PACKS[vertical];
}
