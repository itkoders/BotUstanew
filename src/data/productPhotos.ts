export interface ProductPhotoPreset {
  id: string;
  label: string;
  category: string;
  url: string;
  keywords: string[];
  featured?: boolean;
  samplePrice: string;
}

export const PRODUCT_PHOTO_PRESETS: ProductPhotoPreset[] = [
  {
    id: 'sneakers',
    label: 'Krossovka & Poyabzal',
    category: 'Kiyim & Poyabzal',
    url: '/src/assets/images/prod_sneakers_1798075853521.jpg',
    keywords: ['krossovka', 'poyabzal', 'oyoq', 'tufli', 'botinka', 'sneaker', 'nike', 'adidas', 'krasofka'],
    featured: true,
    samplePrice: '490 000 so‘m',
  },
  {
    id: 'burger',
    label: 'Burger & Fast-Food',
    category: 'Ovqatlanish',
    url: '/src/assets/images/prod_burger_1798075852099.jpg',
    keywords: ['burger', 'lavash', 'pitsa', 'pizza', 'donar', 'fry', 'fri', 'hot-dog', 'taom', 'set', 'combo', 'shashlik', 'osh', 'palov', 'somsa'],
    featured: true,
    samplePrice: '42 000 so‘m',
  },
  {
    id: 'headphones',
    label: 'Quloqchin & Smart-soat',
    category: 'Elektronika',
    url: '/src/assets/images/prod_headphones_1798075854832.jpg',
    keywords: ['quloqchin', 'naushnik', 'soat', 'watch', 'airpods', 'smart', 'gadjet', 'telefon', 'iphone', 'laptop', 'noutbuk', 'powerbank', 'kalonka', 'texnika'],
    featured: true,
    samplePrice: '380 000 so‘m',
  },
  {
    id: 'perfume',
    label: 'Atir & Kosmetika',
    category: 'Parfyumeriya',
    url: '/src/assets/images/prod_perfume_1798075853072.jpg',
    keywords: ['atir', 'parfyum', 'perfume', 'krem', 'kosmetika', 'serum', 'yuz', 'shampun', 'go‘zallik', 'hid'],
    featured: true,
    samplePrice: '260 000 so‘m',
  },
  {
    id: 'coffee',
    label: 'Kofe & Shirinliklar',
    category: 'Kofe & Desert',
    url: '/src/assets/images/prod_coffee_1798075852973.jpg',
    keywords: ['kofe', 'coffee', 'latte', 'kapuchino', 'americano', 'espresso', 'kruassan', 'tort', 'pishiriq', 'shirinlik', 'desert', 'choy', 'moxito', 'ichimlik'],
    featured: true,
    samplePrice: '28 000 so‘m',
  },
  {
    id: 'flowers',
    label: 'Guldasta & Sovg‘alar',
    category: 'Gullar & Sovg‘a',
    url: '/src/assets/images/prod_flowers_1798075854246.jpg',
    keywords: ['gul', 'buket', 'atirgul', 'guldasta', 'sovg‘a', 'sovga', 'lola', 'orxideya', 'shokolad', 'quti'],
    featured: true,
    samplePrice: '320 000 so‘m',
  },
  {
    id: 'apparel',
    label: 'Kiyim & Aksessuar',
    category: 'Kiyim & Poyabzal',
    url: '/src/assets/images/tpl_kiyim_1797931535735.jpg',
    keywords: ['kiyim', 'futbolka', 'koylak', 'ko‘ylak', 'shim', 'kurtka', 'xudi', 'hoodie', 'palto', 'sumka', 'libos'],
    samplePrice: '185 000 so‘m',
  },
  {
    id: 'furniture',
    label: 'Mebel & Interyer',
    category: 'Uy & Mebel',
    url: '/src/assets/images/tpl_mebel_1797931578102.jpg',
    keywords: ['mebel', 'divan', 'kreslo', 'stol', 'stul', 'shkaf', 'krovat', 'chiroq', 'interyer', 'uy'],
    samplePrice: '2 400 000 so‘m',
  },
  {
    id: 'auto',
    label: 'Avto & Ehtiyot qism',
    category: 'Avtomobil',
    url: '/src/assets/images/tpl_avto_salon_1797931578098.jpg',
    keywords: ['avto', 'mashina', 'shina', 'moy', 'servis', 'zapchast', 'chevrolet', 'cobalt', 'malibu', 'tracker'],
    samplePrice: '120 000 so‘m',
  },
  {
    id: 'course',
    label: 'Kurs & Darsliklar',
    category: 'Ta’lim',
    url: '/src/assets/images/tpl_onlayn_kurs_1797931537905.jpg',
    keywords: ['kurs', 'dars', 'ta’lim', 'talim', 'ingliz', 'ielts', 'it', 'python', 'dasturlash', 'kitob', 'pdf'],
    samplePrice: '299 000 so‘m',
  },
  {
    id: 'fitness',
    label: 'Sport & Abonement',
    category: 'Sport',
    url: '/src/assets/images/tpl_fitnes_1797931552992.jpg',
    keywords: ['fitnes', 'sport', 'zal', 'abonement', 'trener', 'protein', 'zal', 'boks', 'yoga'],
    samplePrice: '350 000 so‘m',
  },
  {
    id: 'medical',
    label: 'Klinika & Xizmat',
    category: 'Xizmatlar',
    url: '/src/assets/images/tpl_stomatologiya_1797931536882.jpg',
    keywords: ['klinika', 'tish', 'stomat', 'shifokor', 'konsultatsiya', 'tahlil', 'massaj', 'salon'],
    samplePrice: '150 000 so‘m',
  },
  {
    id: 'cinema',
    label: 'Kino & Obuna',
    category: 'Raqamli',
    url: '/src/assets/images/tpl_kino_1797931597335.jpg',
    keywords: ['kino', 'film', 'serial', 'vip', 'premium', 'obuna', '4k', 'hd', 'netflix'],
    samplePrice: '29 000 so‘m',
  },
  {
    id: 'smm',
    label: 'SMM & Reklama',
    category: 'Raqamli',
    url: '/src/assets/images/tpl_smm_1797931596215.jpg',
    keywords: ['obunachi', 'layk', 'like', 'smm', 'reklama', 'ko‘rish', 'reels', 'tiktok', 'youtube', 'instagram', 'telegram'],
    samplePrice: '15 000 so‘m',
  },
];

export const FEATURED_PRODUCT_PHOTOS = PRODUCT_PHOTO_PRESETS.filter((p) => p.featured);

export function isSafeProductImageUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(t)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(t)) return true;
  if (/^\/assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(t)) return true;
  try {
    const parsed = new URL(t);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveProductImage(
  item: { name: string; description?: string; category?: string; imageUrl?: string },
  templateId?: string,
  categoryHint?: string,
): string {
  if (isSafeProductImageUrl(item.imageUrl)) return item.imageUrl!.trim();
  const hay = `${item.name} ${item.category || ''} ${item.description || ''}`.toLowerCase();

  for (const preset of PRODUCT_PHOTO_PRESETS) {
    if (preset.keywords.some((kw) => hay.includes(kw))) {
      return preset.url;
    }
  }

  const tid = (templateId || '').toLowerCase();
  const cat = (categoryHint || '').toLowerCase();
  if (tid.includes('burger') || tid.includes('kafe') || tid.includes('fast') || cat.includes('ovqat')) {
    return '/src/assets/images/prod_burger_1798075852099.jpg';
  }
  if (tid.includes('kofe') || tid.includes('shirin')) {
    return '/src/assets/images/prod_coffee_1798075852973.jpg';
  }
  if (tid.includes('gul')) {
    return '/src/assets/images/prod_flowers_1798075854246.jpg';
  }
  if (tid.includes('gozal') || tid.includes('parf') || tid.includes('salon')) {
    return '/src/assets/images/prod_perfume_1798075853072.jpg';
  }
  if (tid.includes('kiyim') || tid.includes('magazin') || tid.includes('do')) {
    return '/src/assets/images/prod_sneakers_1798075853521.jpg';
  }
  if (tid.includes('mebel')) return '/src/assets/images/tpl_mebel_1797931578102.jpg';
  if (tid.includes('avto')) return '/src/assets/images/tpl_avto_salon_1797931578098.jpg';
  if (tid.includes('anime')) return '/src/assets/images/tpl_anime_1798101951522.jpg';
  if (tid.includes('drama')) return '/src/assets/images/tpl_drama_1798102007395.jpg';
  if (tid.includes('kino')) return '/src/assets/images/tpl_kino_1797931597335.jpg';
  if (tid.includes('mafia')) return '/src/assets/images/tpl_mafia_1798101951131.jpg';
  if (tid.includes('almaz')) return '/src/assets/images/tpl_almaz_1798101950432.jpg';
  if (tid.includes('uc')) return '/src/assets/images/tpl_uc_1798101951313.jpg';
  if (tid.includes('star')) return '/src/assets/images/tpl_stars_1798101953396.jpg';
  if (tid.includes('giveaway')) return '/src/assets/images/tpl_giveaway_1798101952038.jpg';
  if (tid.includes('pul-ishla')) return '/src/assets/images/tpl_pul_ishla_1798101953043.jpg';
  if (tid.includes('donat')) return '/src/assets/images/tpl_donat_shop_1798102005097.jpg';
  if (tid.includes('taxi')) return '/src/assets/images/tpl_taxi_1798102006043.jpg';
  if (tid.includes('menu')) return '/src/assets/images/tpl_menu_1798102006335.jpg';
  if (tid.includes('aloqa')) return '/src/assets/images/tpl_aloqa_1798102008467.jpg';
  if (tid.includes('sertifikat')) return '/src/assets/images/tpl_milliy_sertifikat_1798102006573.jpg';
  if (tid.includes('sartarosh')) return '/src/assets/images/tpl_sartarosh_1798102007365.jpg';
  if (tid.includes('konkurs')) return '/src/assets/images/tpl_konkurs_1797931575290.jpg';
  if (tid.includes('kurs') || tid.includes('oquv') || cat.includes('ta’lim')) {
    return '/src/assets/images/tpl_onlayn_kurs_1797931537905.jpg';
  }
  if (tid.includes('smm') || tid.includes('nakrutka')) return '/src/assets/images/tpl_smm_1797931596215.jpg';
  return '/src/assets/images/prod_headphones_1798075854832.jpg';
}
