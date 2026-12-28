export type QuestActionId =
  | 'house_switch'
  | 'preview_template'
  | 'open_miniapp'
  | 'sorting_quiz'
  | 'quick_search'
  | 'daily_chest'
  | 'create_bot'
  | 'bookmark_idea';

export interface QuestProgress {
  points: number;
  streak: number;
  lastVisitDate: string;
  lastChestDate: string;
  completedActions: Record<string, boolean>;
  favTemplates: string[];
}

export interface RankTier {
  title: string;
  minPoints: number;
  nextPoints: number;
  color: string;
}

const QUEST_STORAGE_KEY = 'botusta_quest_v1';

export const RANK_TIERS: RankTier[] = [
  { title: 'Shogird', minPoints: 0, nextPoints: 50, color: '#9BA8B4' },
  { title: 'Izlanuvchi', minPoints: 50, nextPoints: 130, color: '#6CA2EC' },
  { title: 'Sehrgari', minPoints: 130, nextPoints: 260, color: '#48B588' },
  { title: 'Usta', minPoints: 260, nextPoints: 450, color: '#E2BA50' },
  { title: 'Bosh Usta', minPoints: 450, nextPoints: 1000, color: '#F0BC42' },
];

export const DAILY_QUEST_DEFS: Array<{
  id: QuestActionId;
  label: string;
  reward: number;
}> = [
  { id: 'sorting_quiz', label: 'Saralovchi testni o‘tkazing', reward: 25 },
  { id: 'open_miniapp', label: 'Istalgan Mini Ilovani sinang', reward: 15 },
  { id: 'house_switch', label: 'Fakultet rangini almashtiring', reward: 10 },
  { id: 'daily_chest', label: 'Kunlik g‘oya sandig‘ini oching', reward: 20 },
];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultProgress(): QuestProgress {
  return {
    points: 0,
    streak: 1,
    lastVisitDate: todayKey(),
    lastChestDate: '',
    completedActions: {},
    favTemplates: [],
  };
}

export function loadQuestProgress(): QuestProgress {
  if (typeof window === 'undefined') return defaultProgress();
  try {
    const raw = window.localStorage.getItem(QUEST_STORAGE_KEY);
    if (!raw) {
      const fresh = defaultProgress();
      window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<QuestProgress>;
    const today = todayKey();
    let streak = Math.max(1, Number(parsed.streak) || 1);
    const prevDate = typeof parsed.lastVisitDate === 'string' ? parsed.lastVisitDate : today;
    if (prevDate !== today) {
      const prevMs = new Date(`${prevDate}T00:00:00`).getTime();
      const todayMs = new Date(`${today}T00:00:00`).getTime();
      const diffDays = Math.round((todayMs - prevMs) / 86400000);
      streak = diffDays === 1 ? streak + 1 : 1;
    }
    const next: QuestProgress = {
      points: Math.max(0, Number(parsed.points) || 0),
      streak,
      lastVisitDate: today,
      lastChestDate: typeof parsed.lastChestDate === 'string' ? parsed.lastChestDate : '',
      completedActions:
        parsed.completedActions && typeof parsed.completedActions === 'object'
          ? parsed.completedActions
          : {},
      favTemplates: Array.isArray(parsed.favTemplates)
        ? parsed.favTemplates.filter((id): id is string => typeof id === 'string')
        : [],
    };
    window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return defaultProgress();
  }
}

export function saveQuestProgress(progress: QuestProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export function getRankForPoints(points: number): RankTier {
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (points >= RANK_TIERS[i].minPoints) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

export function awardQuestAction(
  current: QuestProgress,
  action: QuestActionId,
  reward: number,
  repeatable = false,
): { next: QuestProgress; gained: number } {
  const today = todayKey();
  if (action === 'daily_chest') {
    if (current.lastChestDate === today) return { next: current, gained: 0 };
    const next: QuestProgress = {
      ...current,
      points: current.points + reward,
      lastChestDate: today,
      completedActions: { ...current.completedActions, [action]: true },
    };
    saveQuestProgress(next);
    return { next, gained: reward };
  }

  if (!repeatable && current.completedActions[action]) {
    return { next: current, gained: 0 };
  }

  const next: QuestProgress = {
    ...current,
    points: current.points + reward,
    completedActions: { ...current.completedActions, [action]: true },
  };
  saveQuestProgress(next);
  return { next, gained: reward };
}

export function toggleFavoriteTemplate(
  current: QuestProgress,
  templateId: string,
): { next: QuestProgress; added: boolean } {
  const exists = current.favTemplates.includes(templateId);
  const favTemplates = exists
    ? current.favTemplates.filter((id) => id !== templateId)
    : [...current.favTemplates, templateId];
  const next: QuestProgress = { ...current, favTemplates };
  saveQuestProgress(next);
  return { next, added: !exists };
}

export function isChestClaimedToday(progress: QuestProgress): boolean {
  return progress.lastChestDate === todayKey();
}
