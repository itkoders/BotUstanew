import { CheckCircle2, Circle, Flame, Gift, Trophy, Wand2 } from 'lucide-react';
import {
  DAILY_QUEST_DEFS,
  getRankForPoints,
  isChestClaimedToday,
  type QuestActionId,
  type QuestProgress,
} from '../lib/questProgress';

interface QuestProgressCardProps {
  progress: QuestProgress;
  houseName: string;
  houseGradient: string;
  onClaimChest: () => void;
  onOpenSortingQuiz: () => void;
  onRunQuestShortcut: (id: QuestActionId) => void;
}

export function QuestProgressCard({
  progress,
  houseName,
  houseGradient,
  onClaimChest,
  onOpenSortingQuiz,
  onRunQuestShortcut,
}: QuestProgressCardProps) {
  const rank = getRankForPoints(progress.points);
  const chestClaimed = isChestClaimedToday(progress);
  const span = Math.max(1, rank.nextPoints - rank.minPoints);
  const pct = Math.min(100, Math.round(((progress.points - rank.minPoints) / span) * 100));

  return (
    <section className="ft-surface rounded-2xl p-4 sm:p-5 space-y-4 hp-reveal">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 border border-white/25"
            style={{ background: houseGradient }}
          >
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono hp-accent-text">
              <span>{houseName} kubogi</span>
              <span>· {rank.title}</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5 tabular-nums">
              <span className="font-display text-lg font-bold text-[#1C1610] dark:text-[#F4EFE4]">
                {progress.points} ball
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-[#E2BA50]">
                <Flame className="w-3.5 h-3.5" />
                {progress.streak} kunlik seriya
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSortingQuiz}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hp-accent-soft border hp-accent-border text-xs font-semibold hp-accent-text hp-shimmer-btn whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Saralovchi test
          </button>
          <button
            type="button"
            disabled={chestClaimed}
            onClick={onClaimChest}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              chestClaimed
                ? 'bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 cursor-default'
                : 'ft-btn-primary hp-shimmer-btn active:scale-[0.97]'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            {chestClaimed ? 'Bugungi bonus olindi' : 'Kunlik bonus (+20)'}
          </button>
        </div>
      </div>

      {/* Rank progress bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-[#7D705C] dark:text-[#ABA18D] tabular-nums">
          <span>Daraja: {rank.title}</span>
          <span className="font-mono">{progress.points} / {rank.nextPoints} ball</span>
        </div>
        <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.max(4, pct)}%`, background: houseGradient }}
          />
        </div>
      </div>

      {/* Daily Quest Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {DAILY_QUEST_DEFS.map((q) => {
          const done = q.id === 'daily_chest' ? chestClaimed : Boolean(progress.completedActions[q.id]);
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onRunQuestShortcut(q.id)}
              className={`p-2.5 rounded-xl border text-left transition-colors flex items-start gap-2 ${
                done
                  ? 'bg-emerald-500/[0.07] border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                  : 'bg-black/[0.02] dark:bg-white/[0.03] border-[var(--hp-border)] hover:border-[var(--hp-border-hover)] text-[#3D3326] dark:text-[#E8E1D3]'
              }`}
            >
              {done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 hp-accent-text shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium leading-snug">{q.label}</div>
                <div className="text-[10px] font-mono opacity-80 mt-0.5">+{q.reward} ball</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
