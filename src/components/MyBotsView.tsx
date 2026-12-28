import { ChevronRight, Plus } from 'lucide-react';
import { updateBotFields } from '../lib/botService';
import { updateLocalBotFields } from '../lib/localStore';
import { BOT_STATUS_META, formatCompact, formatUZS } from '../lib/format';
import type { BotRecord } from '../types/bot';

interface MyBotsViewProps {
  bots: BotRecord[];
  loading: boolean;
  storageMode?: 'cloud' | 'local';
  templateCount: number;
  onSelectBot: (botId: string) => void;
  onOpenTemplates: () => void;
  onCreateBlank: () => void;
  onMutated?: () => void;
  onSignInPrompt?: () => void;
  onNotify: (msg: string) => void;
}

export function MyBotsView({
  bots,
  loading,
  storageMode = 'cloud',
  templateCount,
  onSelectBot,
  onOpenTemplates,
  onCreateBlank,
  onMutated,
  onSignInPrompt,
  onNotify,
}: MyBotsViewProps) {
  const toggleStatus = async (e: React.MouseEvent, bot: BotRecord) => {
    e.stopPropagation();
    const next = bot.status === 'active' ? 'paused' : 'active';
    if (storageMode === 'local') {
      updateLocalBotFields(bot.id, { status: next });
      onMutated?.();
    } else {
      await updateBotFields(bot.id, { status: next });
    }
    onNotify(`${bot.name}: ${BOT_STATUS_META[next].label}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
            Mening botlarim
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Jami {bots.length} ta bot ·{' '}
            {storageMode === 'local' ? 'Telegram hisobingizga bog‘langan bulut xotirasi' : 'Bulutda sinxronlangan'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {storageMode === 'local' && onSignInPrompt && (
            <button
              type="button"
              onClick={onSignInPrompt}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              Bulutga saqlash
            </button>
          )}
          <button
            type="button"
            onClick={onCreateBlank}
            className="px-4 py-2.5 rounded-xl ft-surface text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.04] whitespace-nowrap"
          >
            Noldan
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Shablondan yaratish
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl ft-surface animate-pulse"
            />
          ))}
        </div>
      ) : bots.length === 0 ? (
        <div className="ft-surface rounded-3xl p-10 text-center space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Hali birorta bot yaratmagansiz
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {templateCount} ta professional shablondan birini tanlang — AI siz, aniq emojili tugmalar, katalog va to‘lov tizimlari bir daqiqada tayyor bo‘ladi.
          </p>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105"
          >
            <Plus className="w-4 h-4" />
            Birinchi botni yaratish
          </button>
        </div>
      ) : (
        <div className="ft-surface rounded-2xl divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
          {bots.map((bot) => {
            const st = BOT_STATUS_META[bot.status];
            const activePay = bot.payments.providers.filter((p) => p.enabled).length;
            return (
              <div
                key={bot.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectBot(bot.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBot(bot.id);
                  }
                }}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl text-white shrink-0"
                    style={{ backgroundColor: bot.accentColor || '#0284C7' }}
                  >
                    {bot.avatarEmoji}
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {bot.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      <span className="font-mono text-[#0284C7] dark:text-sky-400">@{bot.username}</span> · {bot.category} ·{' '}
                      <span className={`font-medium ${st.tone}`}>{st.label}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 tabular-nums">
                      {bot.nodes.length} ekran · {bot.commands.length} buyruq · {activePay} to‘lov ·{' '}
                      {formatCompact(bot.stats.subscribers)} obunachi · {bot.stats.totalOrders} buyurtma
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-left sm:text-right tabular-nums">
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                      {formatUZS(bot.stats.totalRevenue, bot.payments.currency)}
                    </div>
                    <div className="text-xs text-slate-400">jami tushum</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => toggleStatus(e, bot)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    {bot.status === 'active' ? 'Pauza' : 'Yoqish'}
                  </button>
                  <ChevronRight className="w-5 h-5 text-slate-400 hidden sm:block" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
