import gryffindorCrestImg from '../assets/images/crest_gryffindor_1798435357905.jpg';
import hufflepuffCrestImg from '../assets/images/crest_hufflepuff_1798435358852.jpg';
import ravenclawCrestImg from '../assets/images/crest_ravenclaw_1798435359383.jpg';
import slytherinCrestImg from '../assets/images/crest_slytherin_1798435359191.jpg';

export type HogwartsHouseId = 'gryffindor' | 'slytherin' | 'ravenclaw' | 'hufflepuff';

export interface HogwartsHouse {
  id: HogwartsHouseId;
  name: string;
  uzTrait: string;
  motto: string;
  animal: string;
  crestImg: string;
  primaryDark: string;
  primaryLight: string;
  secondary: string;
  swatchGradient: string;
  ringColor: string;
}

export const HOUSE_STORAGE_KEY = 'botusta_house_v1';
export const MAGIC_FX_STORAGE_KEY = 'botusta_magic_fx_v1';

export const HOGWARTS_HOUSES: HogwartsHouse[] = [
  {
    id: 'gryffindor',
    name: 'Grifindor',
    uzTrait: 'Oltin & Yoqut',
    motto: 'Jasorat va qat’iyat bilan har bir loyihada g‘alaba qozoning!',
    animal: 'Oltin sher',
    crestImg: gryffindorCrestImg,
    primaryDark: '#E2BA50',
    primaryLight: '#8E1E2B',
    secondary: '#C83E4B',
    swatchGradient: 'linear-gradient(135deg, #8E1E2B 0%, #D4AF37 100%)',
    ringColor: '#D4AF37',
  },
  {
    id: 'slytherin',
    name: 'Slizerin',
    uzTrait: 'Zumrad & Kumush',
    motto: 'Maqsadga erishishda zukkolik, strategiya va katta daromad!',
    animal: 'Kumush ilon',
    crestImg: slytherinCrestImg,
    primaryDark: '#48B588',
    primaryLight: '#1B664A',
    secondary: '#9BA8B4',
    swatchGradient: 'linear-gradient(135deg, #134E3A 0%, #48B588 100%)',
    ringColor: '#48B588',
  },
  {
    id: 'ravenclaw',
    name: 'Kogtevran',
    uzTrait: 'Safir & Bronza',
    motto: 'Bilim, sun’iy intellekt va aqlli avtomatlashtirish kuchi!',
    animal: 'Bronza burgut',
    crestImg: ravenclawCrestImg,
    primaryDark: '#6CA2EC',
    primaryLight: '#1E4C8A',
    secondary: '#C69249',
    swatchGradient: 'linear-gradient(135deg, #173C6E 0%, #C69249 100%)',
    ringColor: '#6CA2EC',
  },
  {
    id: 'hufflepuff',
    name: 'Puffenduy',
    uzTrait: 'Qahrabo & Tun',
    motto: 'Sadoqat, halol mehnat va kuchli jamoaviy auditoriya!',
    animal: 'Oltin bo‘rsiq',
    crestImg: hufflepuffCrestImg,
    primaryDark: '#F0BC42',
    primaryLight: '#8A6108',
    secondary: '#D4AF37',
    swatchGradient: 'linear-gradient(135deg, #5A3F06 0%, #F0BC42 100%)',
    ringColor: '#F0BC42',
  },
];

export function getHouseById(id: HogwartsHouseId): HogwartsHouse {
  return HOGWARTS_HOUSES.find((h) => h.id === id) || HOGWARTS_HOUSES[0];
}

export function isValidHouse(value: string | null): value is HogwartsHouseId {
  return (
    value === 'gryffindor' ||
    value === 'slytherin' ||
    value === 'ravenclaw' ||
    value === 'hufflepuff'
  );
}

export function getSavedHouse(): HogwartsHouseId {
  if (typeof window === 'undefined') return 'gryffindor';
  try {
    const saved = window.localStorage.getItem(HOUSE_STORAGE_KEY);
    if (isValidHouse(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'gryffindor';
}

export function applyHouseTheme(house: HogwartsHouseId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.house = house;
  try {
    window.localStorage.setItem(HOUSE_STORAGE_KEY, house);
  } catch {
    // ignore storage errors
  }
}

export function getSavedMagicFx(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(MAGIC_FX_STORAGE_KEY);
    if (saved === '0') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function saveMagicFx(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MAGIC_FX_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('botusta:magic-fx', { detail: enabled }));
}

export function initHouseTheme(): HogwartsHouseId {
  const house = getSavedHouse();
  applyHouseTheme(house);
  return house;
}
