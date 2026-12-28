import {
  CheckCircle2,
  Lightbulb,
  Plus,
  Rocket,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BOT_TEMPLATES, FORCE_SUB_TEMPLATE_IDS } from '../data/templates';
import { updateBotFields } from '../lib/botService';
import { listLocalItems, updateLocalBotFields } from '../lib/localStore';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import { syncLiveBot } from '../lib/telegramLive';
import type { BotRecord } from '../types/bot';

async function syncBotMetadata(bot: BotRecord): Promise<void> {
  try {
    await fetch('/api/bots/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BotUsta' },
      body: JSON.stringify({
        botId: bot.id,
        name: bot.name,
        username: bot.username,
        category: bot.category,
        templateId: bot.templateId,
        accentColor: bot.accentColor,
        currency: bot.payments.currency,
        forceSubEnabled: bot.marketing.forceSubEnabled,
        forceSubChannels: bot.marketing.forceSubChannels,
        adminIds: bot.settings.adminIds || [],
      }),
    });
  } catch {
    // Non-blocking sync when offline
  }
}

interface ForceSubscribeHubPanelProps {
  uid: string;
  bots: BotRecord[];
  storageMode: 'cloud' | 'local';
  onLocalMutated?: () => void;
  onCreateBot: (templateId?: string) => void;
  onNotify: (msg: string) => void;
}

function normalizeChannel(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (/^-100\d{6,16}$/.test(value)) return value;
  const stripped = value
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/^t\.me\//i, '')
    .trim();
  if (!stripped) return '';
  if (stripped.startsWith('+')) return `https://t.me/${stripped}`;
  const slug = stripped.replace(/^@+/, '').replace(/\/.*$/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (slug.length < 4) return '';
  return `@${slug}`;
}

export function ForceSubscribeHubPanel({
  uid,
  bots,
  storageMode,
  onLocalMutated,
  onCreateBot,
  onNotify,
}: ForceSubscribeHubPanelProps) {
  const [selectedBotId, setSelectedBotId] = useState<string>(() => bots[0]?.id || '');
  const [channelInput, setChannelInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedBotId && bots[0]?.id) {
      setSelectedBotId(bots[0].id);
    } else if (selectedBotId && !bots.some((b) => b.id === selectedBotId) && bots[0]?.id) {
      setSelectedBotId(bots[0].id);
    }
  }, [bots, selectedBotId]);

  const activeBot = useMemo(
    () => bots.find((b) => b.id === selectedBotId) || bots[0] || null,
    [bots, selectedBotId],
  );

  const persistForceSub = async (
    target: BotRecord,
    nextEnabled: boolean,
    nextChannels: string[],
    toast: string,
  ) => {
    setSaving(true);
    try {
      const nextMarketing = {
        ...target.marketing,
        forceSubEnabled: nextEnabled && nextChannels.length > 0,
        forceSubChannels: nextChannels,
      };
      const updated: BotRecord = {
        ...target,
        marketing: nextMarketing,
      };
      if (storageMode === 'cloud') {
        await updateBotFields(target.id, { marketing: nextMarketing });
      } else {
        updateLocalBotFields(target.id, { marketing: nextMarketing });
      }
      onLocalMutated?.();
      void syncBotMetadata(updated);
      void syncLiveBot(updated, listLocalItems(target.id)).catch(() => {});
      hapticSuccess();
      onNotify(toast);
    } catch {
      onNotify('Saqlashda xatolik yuz berdi. Qayta urinib ko‘ring.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddChannel = async () => {
    if (!activeBot) return;
    const clean = normalizeChannel(channelInput);
    if (!clean) {
      onNotify('To‘g‘ri kanal kiriting: @kanal_username yoki -1001234567890');
      return;
    }
    const existing = activeBot.marketing.forceSubChannels || [];
    if (existing.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onNotify('Bu kanal allaqachon qo‘shilgan.');
      return;
    }
    if (existing.length >= 6) {
      onNotify('Bitta botga ko‘pi bilan 6 ta majburiy kanal qo‘shish mumkin.');
      return;
    }
    setChannelInput('');
    await persistForceSub(
      activeBot,
      true,
      [...existing, clean],
      `${clean} majburiy obuna ro‘yxatiga qo‘shildi!`,
    );
  };

  const handleRemoveChannel = async (ch: string) => {
    if (!activeBot) return;
    const remaining = (activeBot.marketing.forceSubChannels || []).filter((c) => c !== ch);
    await persistForceSub(
      activeBot,
      remaining.length > 0 ? activeBot.marketing.forceSubEnabled : false,
      remaining,
      remaining.length > 0
        ? `${ch} olib tashlandi.`
        : 'Barcha kanallar o‘chirildi — majburiy obuna o‘chirildi.',
    );
  };

  const handleToggleAllChannels = async () => {
    if (!activeBot) return;
    const channels = activeBot.marketing.forceSubChannels || [];
    if (!activeBot.marketing.forceSubEnabled && channels.length === 0) {
      onNotify('Avval kamida 1 ta kanal (@username yoki -100...) qo‘shing.');
      return;
    }
    const next = !activeBot.marketing.forceSubEnabled;
    await persistForceSub(
      activeBot,
      next,
      channels,
      next ? 'Majburiy obuna yoqildi!' : 'Majburiy obuna o‘chirildi.',
    );
  };

  const handleApplyToAllBots = async () => {
    if (!activeBot || bots.length <= 1) return;
    const channels = activeBot.marketing.forceSubChannels || [];
    if (channels.length === 0) {
      onNotify('Avval faol botga kamida 1 ta kanal qo‘shing.');
      return;
    }
    setSaving(true);
    try {
      for (const b of bots) {
        const nextMarketing = {
          ...b.marketing,
          forceSubEnabled: true,
          forceSubChannels: [...channels],
        };
        const updated: BotRecord = {
          ...b,
          marketing: nextMarketing,
        };
        if (storageMode === 'cloud') {
          await updateBotFields(b.id, { marketing: nextMarketing });
        } else {
          updateLocalBotFields(b.id, { marketing: nextMarketing });
        }
        void syncBotMetadata(updated);
        void syncLiveBot(updated, listLocalItems(b.id)).catch(() => {});
      }
      onLocalMutated?.();
      hapticSuccess();
      onNotify(`Majburiy obuna ${bots.length} ta botning barchasiga qo‘llandi!`);
    } catch {
      onNotify('Barcha botlarga qo‘llashda xatolik.');
    } finally {
      setSaving(false);
    }
  };

  const recommendedTemplates = useMemo(
    () =>
      BOT_TEMPLATES.filter((t) => FORCE_SUB_TEMPLATE_IDS.has(t.id)).slice(0, 8),
    [],
  );

  return (
    <div className="space-y-5">
      {/* Main Control Card */}
      <section className="ft-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0284C7] dark:text-sky-400">
              <Users className="w-3.5 h-3.5" />
              100% Real getChatMember Tekshiruvi
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white mt-0.5">
              Kanallarga Majburiy Obuna
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xl">
              Barcha {BOT_TEMPLATES.length} ta shablon va yaratgan botlaringizga bir joydan majburiy kanal ulang. Bot faqat obuna bo‘lmagan kanallarni tugma qilib ko‘rsatadi.
            </p>
          </div>
          {activeBot && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleAllChannels()}
              className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                activeBot.marketing.forceSubEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 dark:bg-white/[0.08] text-slate-800 dark:text-slate-100'
              }`}
            >
              {activeBot.marketing.forceSubEnabled ? 'YOQIQ ✅' : 'O‘CHIQ — Yoqish'}
            </button>
          )}
        </div>

        {bots.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] p-5 text-center space-y-3">
            <Users className="w-8 h-8 text-sky-500 mx-auto" />
            <div className="text-sm font-bold text-slate-950 dark:text-white">
              Hali bot yaratilmagan
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Istalgan shablondan bot yarating — majburiy obuna barcha {BOT_TEMPLATES.length} ta shablonda avtomatik tayyor bo‘ladi.
            </p>
            <button
              type="button"
              onClick={() => onCreateBot('kino-bot')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold"
            >
              <Rocket className="w-3.5 h-3.5" />
              Birinchi botni yaratish
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Bot Selector */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Qaysi botga sozlaysiz?
                </label>
                <select
                  value={activeBot?.id || ''}
                  onChange={(e) => {
                    hapticImpact('light');
                    setSelectedBotId(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.1] dark:border-white/[0.12] text-sm font-medium text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                >
                  {bots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.avatarEmoji} {b.name} (@{b.username}) —{' '}
                      {b.marketing.forceSubEnabled
                        ? `YOQIQ (${b.marketing.forceSubChannels.length} kanal)`
                        : 'O‘chiq'}
                    </option>
                  ))}
                </select>
              </div>
              {bots.length > 1 && (activeBot?.marketing.forceSubChannels.length || 0) > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleApplyToAllBots()}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold whitespace-nowrap"
                >
                  Hammasiga qo‘llash ({bots.length} bot)
                </button>
              )}
            </div>

            {/* Channel Add Input */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Kanal username yoki yopiq kanal ID
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddChannel();
                    }
                  }}
                  placeholder="@kanalingiz yoki -1001234567890"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.1] dark:border-white/[0.12] text-sm font-mono text-slate-950 dark:text-white outline-none focus:border-[#0284C7]"
                />
                <button
                  type="button"
                  disabled={saving || !channelInput.trim()}
                  onClick={() => void handleAddChannel()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#04101A] text-xs font-bold disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  Kanal qo‘shish
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '@ochiq_kanal namuna', value: '@kanalingiz_uz' },
                  { label: '-100... yopiq ID namuna', value: '-1001234567890' },
                ].map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setChannelInput(preset.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-sky-500/10"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Channels List */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Ulangan kanallar ({activeBot?.marketing.forceSubChannels.length || 0}/6)
              </div>
              {!activeBot || activeBot.marketing.forceSubChannels.length === 0 ? (
                <div className="rounded-xl bg-slate-50 dark:bg-[#080E18] border border-dashed border-slate-300 dark:border-white/15 px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
                  Hali kanal qo‘shilmagan. Yuqoriga `@kanal_username` yoki yopiq kanal `-100...` ID sini yozib qo‘shing.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeBot.marketing.forceSubChannels.map((ch, idx) => (
                    <div
                      key={ch}
                      className="rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white truncate">
                          {ch}
                        </span>
                        {/^-100\d+$/.test(ch) && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-600 dark:text-sky-300 shrink-0">
                            Yopiq ID
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleRemoveChannel(ch)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-500/10 shrink-0"
                        aria-label="O‘chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Checklist + Growth Ideas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="ft-surface rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            100% aniq ishlashi uchun 3 qadam
          </div>
          <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Botingizni har bir kanalingizga <strong>Admin</strong> qilib qo‘shing (a’zolarni ko‘rish huquqi yetarli).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Ochiq kanal uchun <code>@kanal</code>, yopiq kanal uchun esa <code>-100...</code> ID sini kiriting.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Foydalanuvchi «Obunani tekshirish» tugmasini bossa, server real vaqtda tekshirib, faqat yetishmayotgan kanallarni ko‘rsatadi.</span>
            </li>
          </ul>
        </section>

        <section className="ft-surface rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            Eng yaxshi o‘sish g‘oyalari
          </div>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <li>• <strong>2 kanal qoidasi:</strong> 3–5 ta emas, 1–2 ta sifatli kanal qo‘ying — chiqib ketish keskin kamayadi.</li>
            <li>• <strong>Kino + Reklamasiz Musiqa:</strong> Bepul kontentga majburiy obuna qo‘yib, reklamasiz VIP soting.</li>
            <li>• <strong>Barcha botlar tarmog‘i:</strong> «Hammasiga qo‘llash» tugmasi bilan bitta kanalni barcha botlaringizga 1 soniyada ulang.</li>
          </ul>
        </section>
      </div>

      {/* Quick Launch Templates with Force-Subscribe Ready */}
      <section className="ft-surface rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
            Majburiy obuna eng yaxshi ishlaydigan shablonlar
          </h3>
          <span className="text-[11px] font-mono text-slate-500">{BOT_TEMPLATES.length} ta hammada bor</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {recommendedTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onCreateBot(tpl.id)}
              className="rounded-2xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] hover:border-[#0284C7] p-3 text-left transition-colors space-y-1"
            >
              <div className="text-lg">{tpl.avatarEmoji}</div>
              <div className="text-xs font-bold text-slate-950 dark:text-white truncate">{tpl.name}</div>
              <div className="text-[10.5px] text-slate-500 line-clamp-2">{tpl.shortTagline}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
