import {
  Check,
  Clock,
  Lightbulb,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { AiPersonaConfig } from '../data/aiAutoReply';
import {
  AUTO_REPLY_IDEAS,
  AUTO_REPLY_PRESETS,
  type PersonalAutoReplyConfig,
} from '../data/telegramServices';
import { hapticImpact, hapticSuccess } from '../lib/telegram';
import { AiAutoReplySection } from './AiAutoReplySection';

interface PersonalAutoReplyPanelProps {
  config: PersonalAutoReplyConfig;
  onChange: (next: PersonalAutoReplyConfig) => void;
  aiConfig?: AiPersonaConfig;
  onAiConfigChange?: (next: AiPersonaConfig) => void;
  userbotConnected?: boolean;
  accountName: string;
  onNotify: (msg: string) => void;
}

const COOLDOWN_OPTIONS = [
  { value: 0, label: 'Uzluksiz' },
  { value: 1, label: '1 daq' },
  { value: 3, label: '3 daq' },
  { value: 5, label: '5 daq' },
  { value: 10, label: '10 daq' },
  { value: 15, label: '15 daq' },
  { value: 30, label: '30 daq' },
  { value: 60, label: '1 soat' },
  { value: 180, label: '3 soat' },
  { value: 360, label: '6 soat' },
  { value: 1440, label: '24 soat' },
];

const QUICK_TEST_CHIPS = [
  'Assalomu alaykum, narxi qancha?',
  'Manzil qayerda?',
  'Dostavka bormi?',
  'Salom, bandmisiz?',
  'Katalog yuboring',
];

export function PersonalAutoReplyPanel({
  config,
  onChange,
  aiConfig,
  onAiConfigChange,
  userbotConnected,
  accountName,
  onNotify,
}: PersonalAutoReplyPanelProps) {
  const [newKeyword, setNewKeyword] = useState('');
  const [newReply, setNewReply] = useState('');
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [sampleIncoming, setSampleIncoming] = useState('Assalomu alaykum, narxi qancha?');

  const saveRule = () => {
    const kw = newKeyword.trim().toLowerCase();
    const rep = newReply.trim();
    if (!kw || !rep) return;
    hapticSuccess();
    if (editingRuleId) {
      onChange({
        ...config,
        rules: config.rules.map((r) =>
          r.id === editingRuleId ? { ...r, keyword: kw, reply: rep } : r,
        ),
      });
      setEditingRuleId(null);
      onNotify(`"${kw}" qoidasi yangilandi.`);
    } else {
      onChange({
        ...config,
        rules: [
          ...config.rules,
          { id: `kw-${Date.now()}`, keyword: kw, reply: rep, enabled: true },
        ],
      });
      onNotify(`"${kw}" kalit so‘zi qo‘shildi.`);
    }
    setNewKeyword('');
    setNewReply('');
  };

  const applyIdea = (keyword: string, reply: string) => {
    const kw = keyword.toLowerCase();
    const exists = config.rules.some((r) => r.keyword.toLowerCase() === kw);
    hapticSuccess();
    if (exists) {
      onChange({
        ...config,
        enabled: true,
        rules: config.rules.map((r) =>
          r.keyword.toLowerCase() === kw ? { ...r, reply, enabled: true } : r,
        ),
      });
      onNotify(`"${kw}" qoidasi g‘oya asosida yangilandi.`);
    } else {
      onChange({
        ...config,
        enabled: true,
        rules: [
          ...config.rules,
          { id: `idea-${Date.now()}`, keyword: kw, reply, enabled: true },
        ],
      });
      onNotify(`"${kw}" avto-javob g‘oyasi qo‘shildi!`);
    }
    setSampleIncoming(`${keyword}?`);
  };

  const activeRuleCount = config.rules.filter((r) => r.enabled).length;
  const matchedPreviewRule = config.rules.find(
    (r) => r.enabled && r.keyword && sampleIncoming.toLowerCase().includes(r.keyword.toLowerCase()),
  );
  const previewReplyText = matchedPreviewRule ? matchedPreviewRule.reply : config.message;

  return (
    <div className="ft-surface rounded-3xl p-5 space-y-5">
      {/* Header + Master Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Shaxsiy profilga Avto-Javob
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {AUTO_REPLY_PRESETS.length} ta tayyor shablon · {activeRuleCount}/{config.rules.length} ta faol kalit so‘z qoidasi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            onChange({ ...config, enabled: !config.enabled });
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
            config.enabled
              ? 'bg-emerald-500 text-white'
              : 'bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
          }`}
        >
          {config.enabled ? <Check className="w-3.5 h-3.5" /> : null}
          {config.enabled ? 'Avto-Javob YOQIQ' : 'O‘chirilgan'}
        </button>
      </div>

      {/* Universal Multi-Provider AI Auto-Reply (BYOK) */}
      {aiConfig && onAiConfigChange && (
        <AiAutoReplySection
          aiConfig={aiConfig}
          onChange={onAiConfigChange}
          accountName={accountName}
          userbotConnected={userbotConnected}
          onNotify={onNotify}
        />
      )}

      {/* 12 Ready-made Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
            Tayyor avto-javob shablonlari (1 bosishda)
          </span>
          <span className="text-[11px] font-mono text-slate-400">{AUTO_REPLY_PRESETS.length} ta</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {AUTO_REPLY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                hapticSuccess();
                onChange({
                  ...config,
                  enabled: true,
                  ...preset.patch,
                  rules: preset.patch.rules ?? config.rules,
                });
                onNotify(`"${preset.label}" avto-javob shabloni qo‘llandi!`);
              }}
              className="text-left p-2.5 rounded-xl bg-slate-900/[0.03] hover:bg-sky-500/[0.08] dark:bg-white/[0.04] dark:hover:bg-sky-500/12 border border-slate-900/[0.06] dark:border-white/[0.08] transition-colors"
            >
              <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                {preset.emoji} {preset.label}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                {preset.desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Default Reply Message */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Asosiy avto-javob matni
          </label>
          <span className="text-[10.5px] font-mono text-slate-400">
            {config.message.length}/800
          </span>
        </div>
        <textarea
          rows={3}
          maxLength={800}
          value={config.message}
          onChange={(e) => onChange({ ...config, message: e.target.value })}
          placeholder="Assalomu alaykum! Hozir bandman..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs sm:text-sm leading-relaxed outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
        />
      </div>

      {/* Cooldown + Off-Hours Schedule */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Qayta javob oralig‘i
            </div>
            <span
              className={`text-[10.5px] font-mono font-semibold ${
                config.cooldownMinutes === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {config.cooldownMinutes === 0
                ? 'Uzluksiz · har xabarga'
                : `${config.cooldownMinutes} daq tanaffus`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COOLDOWN_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ ...config, cooldownMinutes: opt.value })}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                  config.cooldownMinutes === opt.value
                    ? opt.value === 0
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-sky-500/15 border-[#0284C7] dark:border-sky-400 text-[#0284C7] dark:text-sky-300'
                    : 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {config.cooldownMinutes === 0
              ? 'Uzluksiz rejimda kelgan har bir xabarga darhol javob beriladi (cheksiz takrorlanishdan saqlanish uchun atigi 2 soniyalik aqlli himoya qo‘llanadi).'
              : `Bir foydalanuvchiga takroriy javoblar orasida ${config.cooldownMinutes} daqiqa tanaffus beriladi.`}
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onChange({ ...config, onlyOffHours: !config.onlyOffHours })}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
              config.onlyOffHours
                ? 'bg-sky-500/10 border-[#0284C7]/40 text-slate-950 dark:text-white'
                : 'bg-slate-900/[0.02] dark:bg-white/[0.03] border-slate-900/[0.06] dark:border-white/[0.08] text-slate-500 dark:text-slate-400'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
              Faqat ish vaqtidan tashqari javob berish
            </span>
            <span className="font-mono text-[10.5px]">{config.onlyOffHours ? 'ON' : 'OFF'}</span>
          </button>
          {config.onlyOffHours && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-500 flex items-center gap-1.5">
                Boshlanish:
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={config.workStartHour}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      workStartHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-16 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 font-mono text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="text-[11px] text-slate-500 flex items-center gap-1.5">
                Tugash:
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={config.workEndHour}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      workEndHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-16 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 font-mono text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            label: 'Guruhlarga javob bermaslik',
            active: config.ignoreGroups,
            toggle: () => onChange({ ...config, ignoreGroups: !config.ignoreGroups }),
          },
          {
            label: 'Botlarni e’tiborsiz qoldirish',
            active: config.ignoreBots,
            toggle: () => onChange({ ...config, ignoreBots: !config.ignoreBots }),
          },
        ].map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={f.toggle}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
              f.active
                ? 'bg-sky-500/10 border-[#0284C7]/35 text-slate-950 dark:text-white'
                : 'bg-slate-900/[0.02] dark:bg-white/[0.03] border-slate-900/[0.06] dark:border-white/[0.08] text-slate-500'
            }`}
          >
            <Check className={`w-3.5 h-3.5 ${f.active ? 'text-[#0284C7] dark:text-sky-400' : 'opacity-25'}`} />
            {f.label}
          </button>
        ))}
      </div>

      {/* Keyword Trigger Rules */}
      <div className="pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Kalit so‘zli aqlli javoblar ({activeRuleCount}/{config.rules.length})
          </div>
          {editingRuleId && (
            <button
              type="button"
              onClick={() => {
                setEditingRuleId(null);
                setNewKeyword('');
                setNewReply('');
              }}
              className="text-[11px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Bekor qilish
            </button>
          )}
        </div>

        <div className="space-y-2">
          {config.rules.map((rule) => (
            <div
              key={rule.id}
              className={`p-3 rounded-2xl border flex items-start justify-between gap-3 transition-colors ${
                rule.enabled
                  ? 'bg-slate-900/[0.03] dark:bg-white/[0.04] border-slate-900/[0.06] dark:border-white/[0.08]'
                  : 'bg-slate-900/[0.015] dark:bg-white/[0.015] border-slate-900/[0.04] dark:border-white/[0.04] opacity-65'
              }`}
            >
              <div className="min-w-0 space-y-0.5 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono font-semibold text-[#0284C7] dark:text-sky-400">
                    Agar xabarda «{rule.keyword}» bo‘lsa:
                  </span>
                  {!rule.enabled && (
                    <span className="text-[10px] font-mono text-slate-400">pauzada</span>
                  )}
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {rule.reply}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    hapticImpact('light');
                    onChange({
                      ...config,
                      rules: config.rules.map((r) =>
                        r.id === rule.id ? { ...r, enabled: !r.enabled } : r,
                      ),
                    });
                  }}
                  aria-label={rule.enabled ? 'Qoidani pauzaga qo‘yish' : 'Qoidani yoqish'}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono font-semibold border transition-colors ${
                    rule.enabled
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200/70 dark:bg-white/[0.08] border-transparent text-slate-500'
                  }`}
                >
                  {rule.enabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  aria-label="Qoidani tahrirlash"
                  onClick={() => {
                    setEditingRuleId(rule.id);
                    setNewKeyword(rule.keyword);
                    setNewReply(rule.reply);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#0284C7] hover:bg-sky-500/10"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Qoidani o‘chirish"
                  onClick={() => {
                    if (editingRuleId === rule.id) {
                      setEditingRuleId(null);
                      setNewKeyword('');
                      setNewReply('');
                    }
                    onChange({
                      ...config,
                      rules: config.rules.filter((r) => r.id !== rule.id),
                    });
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            maxLength={40}
            value={newKeyword}
            onChange={(e) => setNewKeyword(e.target.value)}
            placeholder="Kalit so‘z (masalan: dostavka)"
            className="sm:col-span-4 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
          />
          <input
            type="text"
            maxLength={400}
            value={newReply}
            onChange={(e) => setNewReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveRule();
              }
            }}
            placeholder="Avtomatik javob matni..."
            className="sm:col-span-6 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/10 dark:border-white/12 text-xs outline-none focus:border-[#0284C7]"
          />
          <button
            type="button"
            disabled={!newKeyword.trim() || !newReply.trim()}
            onClick={saveRule}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-50"
          >
            {editingRuleId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {editingRuleId ? 'Saqlash' : 'Qo‘shish'}
          </button>
        </div>
      </div>

      {/* Live DM Chat Simulator with Quick Test Chips */}
      <div className="rounded-2xl bg-[#0B1626] border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-sky-300">
          <span>Avto-javob jonli sinovi</span>
          <span className={matchedPreviewRule ? 'text-emerald-300' : 'text-sky-300'}>
            {matchedPreviewRule
              ? `Mos keldi: «${matchedPreviewRule.keyword}»`
              : 'Asosiy xabar ishlaydi'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TEST_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setSampleIncoming(chip)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] transition-colors ${
                sampleIncoming === chip
                  ? 'bg-sky-500 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-start">
            <input
              type="text"
              value={sampleIncoming}
              onChange={(e) => setSampleIncoming(e.target.value)}
              className="w-full max-w-[85%] px-3 py-2 rounded-2xl rounded-tl-sm bg-white/10 text-white outline-none border border-white/10 focus:border-sky-400"
              aria-label="Sinov xabar"
            />
          </div>
          <div className="flex justify-end">
            <div className="max-w-[85%] px-3.5 py-2 rounded-2xl rounded-tr-sm bg-[#0284C7] text-white leading-relaxed">
              <div className="text-[10px] opacity-80 mb-0.5 flex items-center justify-between gap-3">
                <span>{accountName || 'Siz'} · Avto-javob</span>
                {matchedPreviewRule && (
                  <span className="font-mono text-[9.5px] text-emerald-200">
                    #{matchedPreviewRule.keyword}
                  </span>
                )}
              </div>
              {config.enabled ? previewReplyText || 'Matn kiriting' : 'Avto-javob hozir o‘chirilgan'}
            </div>
          </div>
        </div>
      </div>

      {/* Auto-Reply Growth & Conversion Ideas */}
      <div className="pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          Avto-Javob g‘oyalari (1 bosishda qoidaga qo‘shing)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {AUTO_REPLY_IDEAS.map((idea) => (
            <button
              key={idea.id}
              type="button"
              onClick={() => applyIdea(idea.keyword, idea.reply)}
              className="text-left p-3 rounded-2xl bg-slate-50 hover:bg-sky-500/[0.08] dark:bg-[#080E18] dark:hover:bg-sky-500/12 border border-slate-900/[0.06] dark:border-white/[0.08] transition-colors space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-950 dark:text-white">
                  {idea.emoji} {idea.title}
                </span>
                <span className="text-[10px] font-mono text-[#0284C7] dark:text-sky-400">
                  +«{idea.keyword}»
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {idea.tip}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
