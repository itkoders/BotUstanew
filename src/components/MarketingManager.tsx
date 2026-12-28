import { Plus, Save, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { createBroadcast } from '../lib/botService';
import { createLocalBroadcast } from '../lib/localStore';
import { sendLiveBroadcast } from '../lib/telegramLive';
import {
  LIMITS,
  type BotMarketingConfig,
  type BotRecord,
  type BroadcastRecord,
  type BroadcastSegment,
} from '../types/bot';

interface MarketingManagerProps {
  uid: string;
  bot: BotRecord;
  marketing: BotMarketingConfig;
  broadcasts: BroadcastRecord[];
  storageMode?: 'cloud' | 'local';
  onMutated?: () => void;
  dirty: boolean;
  saving: boolean;
  onChangeMarketing: (next: BotMarketingConfig) => void;
  onSave: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

const SEGMENT_LABELS: Record<BroadcastSegment, string> = {
  all: 'Barcha obunachilar',
  buyers: 'Faol xaridorlar',
  new: 'So‘nggi 7 kunda qo‘shilganlar',
};

export function MarketingManager({
  uid,
  bot,
  marketing,
  broadcasts,
  storageMode = 'cloud',
  onMutated,
  dirty,
  saving,
  onChangeMarketing,
  onSave,
  onNotify,
}: MarketingManagerProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [segment, setSegment] = useState<BroadcastSegment>('all');
  const [buttonText, setButtonText] = useState('');
  const [buttonUrl, setButtonUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [channelInput, setChannelInput] = useState('');

  const handleSendBroadcast = async (status: 'sent' | 'scheduled') => {
    if (!title.trim() || !message.trim() || sending) return;
    setSending(true);
    try {
      const payload = {
        title,
        message,
        segment,
        buttonText,
        buttonUrl,
        status,
      };
      if (storageMode === 'local') {
        createLocalBroadcast(bot, payload);
        onMutated?.();
      } else {
        await createBroadcast(uid, bot, payload);
      }
      if (status === 'sent') {
        const liveRes = await sendLiveBroadcast(bot.id, {
          title,
          message,
          buttonText,
          buttonUrl,
        }).catch(() => ({ ok: false as const }));
        setTitle('');
        setMessage('');
        setButtonText('');
        setButtonUrl('');
        if (liveRes.ok && (liveRes.total ?? 0) > 0) {
          onNotify(`Rassilka ${liveRes.sent}/${liveRes.total} ta haqiqiy obunachiga yetkazildi!`);
        } else {
          onNotify('Rassilka saqlandi. Haqiqiy yuborish uchun botni Telegramga ulang.');
        }
      } else {
        setTitle('');
        setMessage('');
        setButtonText('');
        setButtonUrl('');
        onNotify('Rassilka rejalashtirildi.');
      }
    } finally {
      setSending(false);
    }
  };

  const addChannel = () => {
    const clean = channelInput.trim();
    if (!clean || marketing.forceSubChannels.length >= LIMITS.MAX_FORCE_SUB_CHANNELS) return;
    const isPrivateId = /^-100\d{6,16}$/.test(clean);
    const formatted = isPrivateId
      ? clean
      : clean.startsWith('@')
        ? clean
        : `@${clean.replace(/^https?:\/\/t\.me\//i, '').replace(/\/.*$/, '')}`;
    if (!formatted || formatted === '@' || marketing.forceSubChannels.includes(formatted)) return;
    onChangeMarketing({
      ...marketing,
      forceSubChannels: [...marketing.forceSubChannels, formatted],
    });
    setChannelInput('');
  };

  return (
    <div className="space-y-6">
      {/* Broadcast Composer */}
      <div className="ft-surface rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Yangi rassilka (ommaviy xabar)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Botingizda hozircha {bot.stats.subscribers} ta obunachi mavjud.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Kampaniya nomi (masalan: Juma chegirmasi)"
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value as BroadcastSegment)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          >
            {Object.entries(SEGMENT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={4}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="🔥 Salom, {ism}! Bugun barcha mahsulotlarga 20% chegirma..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            maxLength={64}
            value={buttonText}
            onChange={(e) => setButtonText(e.target.value)}
            placeholder="Tugma matni (ixtiyoriy, masalan: 🛍️ Ko‘rish)"
            className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
          <input
            type="url"
            maxLength={300}
            value={buttonUrl}
            onChange={(e) => setButtonUrl(e.target.value)}
            placeholder="Havola (https://t.me/...)"
            className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={sending || !title.trim() || !message.trim()}
            onClick={() => handleSendBroadcast('scheduled')}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-40"
          >
            Rejalashtirish
          </button>
          <button
            type="button"
            disabled={sending || !title.trim() || !message.trim()}
            onClick={() => handleSendBroadcast('sent')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105 disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Yuborilmoqda...' : 'Hozir yuborish'}
          </button>
        </div>
      </div>

      {/* Growth Tools: Force Subscribe + Referral/Cashback */}
      <div className="ft-surface rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              O‘sish va sodiqlik vositalari
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Majburiy obuna, referal va keshbek — simulyatorda ham jonli ishlaydi.
            </p>
          </div>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !dirty}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium ${
              dirty
                ? 'ft-btn-primary'
                : 'bg-slate-200/80 dark:bg-[#0A111D] text-slate-500 cursor-not-allowed'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saqlanmoqda...' : dirty ? 'Saqlash' : 'Saqlangan'}
          </button>
        </div>

        {/* Force Subscribe */}
        <div className="space-y-3 pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Majburiy kanalga obuna
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Foydalanuvchi botni ishlatishdan oldin kanallaringizga a’zo bo‘lishi shart bo‘ladi.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={marketing.forceSubEnabled}
                onChange={(e) =>
                  onChangeMarketing({ ...marketing, forceSubEnabled: e.target.checked })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 dark:bg-white/[0.06] rounded-full peer peer-checked:bg-[#0284C7] dark:peer-checked:bg-sky-400 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5" />
            </label>
          </div>

          {marketing.forceSubEnabled && (
            <div className="space-y-3">
              {/* Quick 1-tap presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Tezkor namuna qo‘shish (o‘zingiznikiga almashtiring):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { ch: '@rasmiy_kanalim', label: 'Rasmiy kanal' },
                    { ch: '@aksiyalar_uz', label: 'Chegirmalar' },
                    { ch: '@kino_premyera', label: 'Kino kanal' },
                    { ch: '@donat_news', label: 'O‘yin / Donat' },
                  ].map((preset) => (
                    <button
                      key={preset.ch}
                      type="button"
                      onClick={() => {
                        if (
                          marketing.forceSubChannels.length >= LIMITS.MAX_FORCE_SUB_CHANNELS ||
                          marketing.forceSubChannels.includes(preset.ch)
                        ) {
                          return;
                        }
                        onChangeMarketing({
                          ...marketing,
                          forceSubChannels: [...marketing.forceSubChannels, preset.ch],
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-500/10 dark:bg-white/[0.06] dark:hover:bg-sky-500/15 border border-slate-900/[0.06] dark:border-white/[0.08] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChannel();
                    }
                  }}
                  placeholder="@kanal_username yoki -1001234567890"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={addChannel}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Qo‘shish
                </button>
              </div>
              {marketing.forceSubChannels.map((ch) => (
                <div
                  key={ch}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.06] dark:border-white/[0.06] text-sm font-mono"
                >
                  <span className="truncate">{ch}</span>
                  <button
                    type="button"
                    aria-label="Kanalni olib tashlash"
                    onClick={() =>
                      onChangeMarketing({
                        ...marketing,
                        forceSubChannels: marketing.forceSubChannels.filter((x) => x !== ch),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600 shrink-0 ml-2"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              {/* Real verification checklist */}
              <div className="rounded-xl bg-sky-500/[0.07] dark:bg-sky-500/[0.1] border border-[#0284C7]/20 dark:border-sky-400/25 p-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                <div className="font-semibold text-[#0284C7] dark:text-sky-300">
                  Real Telegram tekshiruvi uchun eslatma:
                </div>
                <ul className="space-y-1 text-[11.5px] leading-relaxed list-disc pl-4">
                  <li>Botingizni har bir kanalga <strong>Admin</strong> qilib qo‘shing (aks holda obuna tekshirila olmaydi).</li>
                  <li>Ochiq kanal uchun <code className="font-mono">@kanal_nomi</code>, yopiq kanal uchun <code className="font-mono">-100...</code> ID kiriting.</li>
                  <li>Foydalanuvchiga faqat hali a’zo bo‘lmagan kanallar va <strong>«✅ Obunani tekshirish»</strong> tugmasi chiqadi.</li>
                </ul>
              </div>
            </div>
          )}

          {/* Force-Sub Growth Ideas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {[
              {
                title: 'Kino + VIP kanal',
                desc: 'Kino kodini berishdan oldin asosiy kino kanalingizga obuna so‘rang.',
                bonus: 'Kundalik o‘sish +40%',
              },
              {
                title: 'Do‘kon + Aksiya kanali',
                desc: 'Birinchi buyurtmadan promokod olish uchun aksiya kanaliga yo‘naltiring.',
                bonus: 'Takroriy sotuv',
              },
              {
                title: 'Konkurs & Hamkor',
                desc: '2–3 ta homiy kanalni qo‘shib, tez auditoriya yig‘ing.',
                bonus: 'Bepul trafik',
              },
            ].map((idea) => (
              <div
                key={idea.title}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.06] dark:border-white/[0.08] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {idea.title}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                    {idea.bonus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {idea.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Referral & Cashback */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
              <input
                type="checkbox"
                checked={marketing.referralEnabled}
                onChange={(e) =>
                  onChangeMarketing({ ...marketing, referralEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-sky-400"
              />
              Referal dasturi (do‘st taklifi)
            </label>
            <input
              type="number"
              min={0}
              disabled={!marketing.referralEnabled}
              value={marketing.referralBonus}
              onChange={(e) =>
                onChangeMarketing({
                  ...marketing,
                  referralBonus: Math.max(0, Number(e.target.value)),
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono disabled:opacity-50"
            />
            <p className="text-xs text-slate-400">Har bir do‘st uchun bonus ({bot.payments.currency})</p>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Xariddan keshbek (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={marketing.cashbackPercent}
              onChange={(e) =>
                onChangeMarketing({
                  ...marketing,
                  cashbackPercent: Math.min(50, Math.max(0, Number(e.target.value))),
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono"
            />
            <p className="text-xs text-slate-400">Mijoz balansiga qaytadigan foiz</p>
          </div>
        </div>
      </div>

      {/* History */}
      <div className="ft-surface rounded-2xl p-5 space-y-3">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Rassilkalar tarixi
        </h4>
        {broadcasts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            Hali rassilka yuborilmagan.
          </p>
        ) : (
          <div className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
            {broadcasts.map((b) => (
              <div key={b.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {b.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {b.message}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 tabular-nums">
                    {SEGMENT_LABELS[b.segment]} · {b.deliveredCount}/{b.recipientCount} yetkazildi
                  </div>
                </div>
                <span
                  className={`text-xs font-medium shrink-0 ${
                    b.status === 'sent'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {b.status === 'sent' ? 'Yuborildi' : 'Rejada'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
