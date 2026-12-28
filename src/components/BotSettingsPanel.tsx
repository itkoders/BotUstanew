import { Check, Code2, Copy, Download, FileText, KeyRound, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  BOT_EMOJIS,
  downloadTextFile,
  generateAiogramCode,
  generateEnvExample,
  generateRequirementsTxt,
  sanitizeUsername,
} from '../lib/format';
import {
  LIMITS,
  type BotLanguage,
  type BotRecord,
  type BotStatus,
  type CatalogItem,
} from '../types/bot';
import type { LiveTelegramOrder } from '../lib/telegramLive';
import { LiveTelegramPanel } from './LiveTelegramPanel';

interface BotSettingsPanelProps {
  bot: BotRecord;
  items: CatalogItem[];
  onSaveSettings: (patch: Partial<BotRecord>) => Promise<void>;
  onDeleteBot: () => Promise<void>;
  onLiveStatusChange?: (connected: boolean, tgUsername?: string) => void;
  onImportLiveOrders?: (orders: LiveTelegramOrder[]) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

const ACCENT_SWATCHES = ['#0284C7', '#0F172A', '#16A34A', '#D97706', '#4F46E5', '#DB2777', '#0D9488'];

export function BotSettingsPanel({
  bot,
  items,
  onSaveSettings,
  onDeleteBot,
  onLiveStatusChange,
  onImportLiveOrders,
  onNotify,
}: BotSettingsPanelProps) {
  const [name, setName] = useState(bot.name);
  const [username, setUsername] = useState(bot.username);
  const [description, setDescription] = useState(bot.description);
  const [avatarEmoji, setAvatarEmoji] = useState(bot.avatarEmoji);
  const [accentColor, setAccentColor] = useState(bot.accentColor);
  const [status, setStatus] = useState<BotStatus>(bot.status);
  const [language, setLanguage] = useState<BotLanguage>(bot.language);
  const [phone, setPhone] = useState(bot.settings.phone);
  const [address, setAddress] = useState(bot.settings.address);
  const [workHours, setWorkHours] = useState(bot.settings.workHours);
  const [adminIdsText, setAdminIdsText] = useState(bot.settings.adminIds.join(', '));
  const [showEmojis, setShowEmojis] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const adminIds = adminIdsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, LIMITS.MAX_ADMIN_IDS);

      await onSaveSettings({
        name,
        username: sanitizeUsername(username),
        description,
        avatarEmoji,
        accentColor,
        status,
        language,
        settings: {
          ...bot.settings,
          phone,
          address,
          workHours,
          adminIds,
        },
      });
      onNotify('Bot sozlamalari saqlandi.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPython = async () => {
    const code = generateAiogramCode(bot, items);
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    onNotify('aiogram 3 Python kodi nusxalandi.');
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadPython = () => {
    const code = generateAiogramCode(bot, items);
    downloadTextFile(`${sanitizeUsername(bot.username)}.py`, code, 'text/x-python');
    onNotify(`${sanitizeUsername(bot.username)}.py yuklab olindi.`);
  };

  const handleDownloadRequirements = () => {
    downloadTextFile('requirements.txt', generateRequirementsTxt(), 'text/plain');
    onNotify('requirements.txt yuklab olindi.');
  };

  const handleDownloadEnv = () => {
    downloadTextFile('.env.example', generateEnvExample(bot), 'text/plain');
    onNotify('.env.example yuklab olindi.');
  };

  const handleDownloadJSON = () => {
    const { ownerId: _o, ...safeExport } = bot;
    downloadTextFile(
      `${sanitizeUsername(bot.username)}_config.json`,
      JSON.stringify({ ...safeExport, catalog: items }, null, 2),
      'application/json',
    );
    onNotify('JSON konfiguratsiya yuklab olindi.');
  };

  return (
    <div className="space-y-6">
      <LiveTelegramPanel
        bot={bot}
        items={items}
        onStatusChange={onLiveStatusChange}
        onImportOrders={onImportLiveOrders}
        onNotify={onNotify}
      />

      <form
        onSubmit={handleSave}
        className="ft-surface rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Asosiy sozlamalar
          </h3>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setShowEmojis(!showEmojis)}
            className="w-14 h-14 rounded-2xl text-2xl flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            {avatarEmoji}
          </button>
          <div className="space-y-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">Bot avatari rangi</div>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentColor(hex)}
                  aria-label={hex}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    accentColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        {showEmojis && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] grid grid-cols-10 gap-1">
            {BOT_EMOJIS.map((em, i) => (
              <button
                key={`${em}-${i}`}
                type="button"
                onClick={() => {
                  setAvatarEmoji(em);
                  setShowEmojis(false);
                }}
                className="h-8 rounded-lg hover:bg-slate-200 dark:hover:bg-white/[0.08] text-base"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Bot nomi</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Telegram username</label>
            <div className="flex items-center px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08]">
              <span className="text-slate-400 font-mono text-sm mr-1">@</span>
              <input
                type="text"
                required
                maxLength={64}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-transparent text-sm font-mono outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-500 mb-1">Qisqa tavsif</label>
          <textarea
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Holat</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BotStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            >
              <option value="active">Faol</option>
              <option value="paused">Pauzada</option>
              <option value="draft">Qoralama</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Bot tili</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as BotLanguage)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            >
              <option value="uz">O‘zbekcha</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
              <option value="multi">Ko‘p tilli (UZ / RU / EN)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Aloqa telefoni</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Ish vaqti</label>
            <input
              type="text"
              value={workHours}
              onChange={(e) => setWorkHours(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Manzil</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-500 mb-1">
            Admin Telegram IDlari (vergul bilan, maks. 10 ta)
          </label>
          <input
            type="text"
            value={adminIdsText}
            onChange={(e) => setAdminIdsText(e.target.value)}
            placeholder="512345678, 698765432"
            className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none"
          />
        </div>
      </form>

      {/* BotFather & Production Code Export */}
      <div className="ft-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Haqiqiy botni ishga tushirish va kod eksporti
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Eksport ichida: {bot.nodes.length} ekran · {bot.commands.length} buyruq ·{' '}
              {bot.triggers.filter((t) => t.enabled).length} trigger ·{' '}
              {items.filter((i) => i.inStock).length} mahsulot ·{' '}
              {bot.marketing.promoCodes.filter((p) => p.enabled).length} promokod
              {bot.marketing.forceSubEnabled ? ' · Majburiy obuna' : ''}
            </p>
          </div>
        </div>

        <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside">
          <li>
            Telegramda <span className="font-mono text-[#0284C7] dark:text-sky-400">@BotFather</span> ni oching,{' '}
            <span className="font-mono">/newbot</span> yuboring va <span className="font-mono">@{sanitizeUsername(bot.username)}</span> tokenini oling.
          </li>
          <li>
            Quyidan Python fayl, <span className="font-mono">requirements.txt</span> va{' '}
            <span className="font-mono">.env.example</span> fayllarini bir papkaga yuklab oling.
          </li>
          <li>
            <span className="font-mono">.env.example</span> ni <span className="font-mono">.env</span> qilib nomlab, tokeningizni yozing va ishga tushiring.
          </li>
        </ol>

        <div className="p-3.5 rounded-xl bg-[#050A12] border border-slate-800/80 dark:border-white/[0.08] font-mono text-xs text-sky-200/95 space-y-1 overflow-x-auto">
          <div>pip install -r requirements.txt</div>
          <div>python {sanitizeUsername(bot.username)}.py</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPython}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            {sanitizeUsername(bot.username)}.py
          </button>
          <button
            type="button"
            onClick={handleDownloadRequirements}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            requirements.txt
          </button>
          <button
            type="button"
            onClick={handleDownloadEnv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            .env.example
          </button>
          <button
            type="button"
            onClick={handleCopyPython}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            Kodni nusxalash
          </button>
          <button
            type="button"
            onClick={handleDownloadJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-medium transition-colors"
          >
            <Code2 className="w-3.5 h-3.5" />
            JSON eksport
          </button>
          <button
            type="button"
            onClick={() => setShowCode(!showCode)}
            className="text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline ml-1"
          >
            {showCode ? 'Kodni yashirish' : 'Kodni ko‘rish'}
          </button>
        </div>

        {showCode && (
          <pre className="p-4 rounded-xl bg-[#050A12] border border-slate-800/80 dark:border-white/[0.08] text-sky-100/90 text-xs font-mono overflow-x-auto max-h-80">
            {generateAiogramCode(bot, items)}
          </pre>
        )}
      </div>

      {/* Danger Zone */}
      <div className="bg-white dark:bg-[#0B111C] border border-rose-200 dark:border-rose-900/50 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-rose-700 dark:text-rose-400">
            Botni o‘chirish
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Barcha ekranlar, katalog, buyurtmalar va rassilkalar butunlay o‘chiriladi.
          </div>
        </div>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs font-medium hover:bg-rose-100"
          >
            <Trash2 className="w-3.5 h-3.5" />
            O‘chirish
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-2 rounded-xl text-xs text-slate-600 dark:text-slate-300"
            >
              Bekor qilish
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                await onDeleteBot();
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-50"
            >
              {deleting ? 'O‘chirilmoqda...' : 'Ha, butunlay o‘chirish'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
