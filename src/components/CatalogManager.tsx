import { Camera, Image as ImageIcon, Lightbulb, Loader2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  isSafeProductImageUrl,
  PRODUCT_PHOTO_PRESETS,
  resolveProductImage,
} from '../data/productPhotos';
import { deleteCatalogItem, saveCatalogItem } from '../lib/botService';
import { deleteLocalCatalogItem, saveLocalCatalogItem } from '../lib/localStore';
import { fetchLiveBotStatus, syncLiveBot } from '../lib/telegramLive';
import { BOT_EMOJIS, formatUZS } from '../lib/format';
import { uploadProductImage } from '../lib/mediaUpload';
import type { BotRecord, CatalogItem } from '../types/bot';
import { SafeImage } from './SafeImage';

interface CatalogManagerProps {
  uid: string;
  bot: BotRecord;
  items: CatalogItem[];
  storageMode?: 'cloud' | 'local';
  onMutated?: () => void;
  onNotify: (msg: string) => void;
}

const EMPTY_FORM = {
  id: '' as string,
  name: '',
  description: '',
  category: 'Asosiy',
  emoji: '🛍️',
  imageUrl: '',
  price: 100000,
  oldPrice: 0,
  inStock: true,
};

export function CatalogManager({
  uid,
  bot,
  items,
  storageMode = 'cloud',
  onMutated,
  onNotify,
}: CatalogManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const [filterCat, setFilterCat] = useState('Barchasi');
  const [uploadingModalImg, setUploadingModalImg] = useState(false);
  const [uploadingRowId, setUploadingRowId] = useState<string | null>(null);
  const modalFileRef = useRef<HTMLInputElement | null>(null);
  const rowFileRef = useRef<HTMLInputElement | null>(null);
  const pendingRowItemRef = useRef<CatalogItem | null>(null);

  const syncLiveCatalog = async (nextItems: CatalogItem[]) => {
    const live = await fetchLiveBotStatus(bot.id);
    if (!live.connected) return;
    const result = await syncLiveBot(bot, nextItems);
    if (!result.ok) {
      onNotify(`Katalog saqlandi, lekin Telegram Mini App yangilanmadi: ${result.error || 'sinxronlash xatosi'}`);
    }
  };

  const visibleItems = items.filter((i) => i.mediaType !== 'movie');
  const categories = ['Barchasi', ...Array.from(new Set(visibleItems.map((i) => i.category)))];
  const visible = filterCat === 'Barchasi' ? visibleItems : visibleItems.filter((i) => i.category === filterCat);

  const handleModalImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingModalImg(true);
    try {
      const url = await uploadProductImage(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      onNotify('Mahsulot rasmi yuklandi!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rasmni yuklab bo‘lmadi.');
    } finally {
      setUploadingModalImg(false);
    }
  };

  const handleRowImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingRowItemRef.current;
    e.target.value = '';
    pendingRowItemRef.current = null;
    if (!file || !target) return;
    setUploadingRowId(target.id);
    try {
      const url = await uploadProductImage(file);
      const payload = {
        id: target.id,
        name: target.name,
        description: target.description,
        category: target.category,
        emoji: target.emoji,
        imageUrl: url,
        mediaType: target.mediaType || 'product',
        price: target.price,
        oldPrice: target.oldPrice,
        inStock: target.inStock,
      };
      let savedItem: CatalogItem;
      if (storageMode === 'local') {
        savedItem = saveLocalCatalogItem(bot.id, payload);
        onMutated?.();
      } else {
        savedItem = await saveCatalogItem(uid, bot.id, payload);
      }
      const nextItems = items.some((item) => item.id === savedItem.id)
        ? items.map((item) => item.id === savedItem.id ? savedItem : item)
        : [...items, savedItem];
      await syncLiveCatalog(nextItems);
      onNotify(`"${target.name}" uchun yangi rasm saqlandi!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rasmni yuklab bo‘lmadi.');
    } finally {
      setUploadingRowId(null);
    }
  };

  const openNew = () => {
    setForm({ ...EMPTY_FORM, emoji: bot.avatarEmoji || '🛍️' });
    setShowEmojis(false);
    setModalOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setForm({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      emoji: item.emoji,
      imageUrl: item.imageUrl || '',
      price: item.price,
      oldPrice: item.oldPrice,
      inStock: item.inStock,
    });
    setShowEmojis(false);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const safeImg = isSafeProductImageUrl(form.imageUrl) ? form.imageUrl.trim() : '';
      const payload = {
        id: form.id || undefined,
        name: form.name,
        description: form.description,
        category: form.category,
        emoji: form.emoji,
        imageUrl: safeImg,
        price: Number(form.price) || 0,
        oldPrice: Number(form.oldPrice) || 0,
        inStock: form.inStock,
      };
      let savedItem: CatalogItem;
      if (storageMode === 'local') {
        savedItem = saveLocalCatalogItem(bot.id, payload);
        onMutated?.();
      } else {
        savedItem = await saveCatalogItem(uid, bot.id, payload);
      }
      const nextItems = form.id
        ? items.map((item) => item.id === savedItem.id ? savedItem : item)
        : [...items, savedItem];
      await syncLiveCatalog(nextItems);
      setModalOpen(false);
      onNotify(form.id ? 'Mahsulot yangilandi va Mini App bilan sinxronlandi.' : 'Yangi mahsulot qo‘shildi va Mini App bilan sinxronlandi.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStock = async (item: CatalogItem) => {
    const payload = {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      emoji: item.emoji,
      imageUrl: item.imageUrl || '',
      price: item.price,
      oldPrice: item.oldPrice,
      inStock: !item.inStock,
    };
    let savedItem: CatalogItem;
    if (storageMode === 'local') {
      savedItem = saveLocalCatalogItem(bot.id, payload);
      onMutated?.();
    } else {
      savedItem = await saveCatalogItem(uid, bot.id, payload);
    }
    await syncLiveCatalog(items.map((current) => current.id === savedItem.id ? savedItem : current));
    onNotify(!item.inStock ? 'Sotuvga qaytarildi va Mini App yangilandi.' : 'Sotuvdan yashirildi va Mini App yangilandi.');
  };

  const handleDelete = async (item: CatalogItem) => {
    if (storageMode === 'local') {
      deleteLocalCatalogItem(bot.id, item.id);
      onMutated?.();
    } else {
      await deleteCatalogItem(bot.id, item.id);
    }
    await syncLiveCatalog(items.filter((current) => current.id !== item.id));
    onNotify('Mahsulot o‘chirildi va Mini App yangilandi.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Katalog va xizmatlar
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Bu yerdagi o‘zgarishlar botingizdagi katalog va savatchada darhol ko‘rinadi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTips((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-semibold whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Rasm g‘oyalari
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Yangi qo‘shish
          </button>
        </div>
      </div>

      {/* Hidden quick row file input */}
      <input
        ref={rowFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleRowImagePick}
      />

      {showTips && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {[
            { title: '1. Yorug‘ fon + yaqindan kadr', desc: 'Mahsulotni deraza yonida 10 sm dan suratga oling — mijoz sifatini darhol ko‘radi.' },
            { title: '2. Eski narx + chegirma', desc: 'Har bir rasmli tovarga eski narx yozsangiz, Mini Ilovada avtomatik −% chegirma belgisi chiqadi.' },
            { title: '3. O‘z telefoningizdan 1 klik', desc: 'Har bir mahsulot rasmi ustidagi 📷 tugmasini bosib galereya yoki kameradan darhol almashtiring.' },
          ].map((tip) => (
            <div key={tip.title} className="p-3 rounded-2xl bg-amber-500/[0.08] border border-amber-500/20 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{tip.title}</div>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">{tip.desc}</p>
            </div>
          ))}
        </div>
      )}

      {categories.length > 2 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filterCat === cat
                  ? 'ft-btn-primary'
                  : 'ft-surface text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Katalogingizda hali mahsulot yoki xizmat yo‘q.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-xl ft-btn-primary text-sm font-medium"
          >
            Birinchi mahsulotni qo‘shish
          </button>
        </div>
      ) : (
        <div className="ft-surface rounded-2xl divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
          {visible.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <button
                  type="button"
                  title="O‘z telefoningizdan rasm yuklash"
                  onClick={() => {
                    pendingRowItemRef.current = item;
                    rowFileRef.current?.click();
                  }}
                  className="group relative w-20 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-white/[0.06] shrink-0 border border-slate-900/[0.08] dark:border-white/[0.1]"
                >
                  <SafeImage
                    src={resolveProductImage(item, bot.templateId, bot.category)}
                    alt={item.name}
                    fallbackLabel={item.emoji}
                    accentColor={bot.accentColor}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-black/45 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    {uploadingRowId === item.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </span>
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.name}
                  </div>
                  {item.description && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {item.description}
                    </div>
                  )}
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {item.category} ·{' '}
                    <span
                      className={
                        item.inStock
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                      }
                    >
                      {item.inStock ? 'Mavjud' : 'Yashirilgan'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <div className="text-right tabular-nums">
                  <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                    {formatUZS(item.price, bot.payments.currency)}
                  </div>
                  {item.oldPrice > item.price && (
                    <div className="text-xs text-slate-400 line-through font-mono">
                      {formatUZS(item.oldPrice, bot.payments.currency)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleStock(item)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] whitespace-nowrap"
                  >
                    {item.inStock ? 'Yashirish' : 'Yoqish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label="Tahrirlash"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label="O‘chirish"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-lg ft-surface rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 animate-sheet-up max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {form.id ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot / xizmat'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowEmojis(!showEmojis)}
                className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-2xl flex items-center justify-center shrink-0"
              >
                {form.emoji}
              </button>
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nomi (masalan: Shef Burger)"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>

            {showEmojis && (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] grid grid-cols-10 gap-1">
                {BOT_EMOJIS.map((em, i) => (
                  <button
                    key={`${em}-${i}`}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, emoji: em });
                      setShowEmojis(false);
                    }}
                    className="h-8 rounded-lg hover:bg-slate-200 dark:hover:bg-white/[0.08] text-base"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            <textarea
              rows={2}
              maxLength={400}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Qisqa tavsif (tarkibi, kafolat yoki muddati)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Kategoriya</label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Narxi ({bot.payments.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Eski narx (ixtiyoriy)</label>
                <input
                  type="number"
                  min={0}
                  value={form.oldPrice}
                  onChange={(e) => setForm({ ...form, oldPrice: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                  Mahsulot rasmi
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, imageUrl: '' })}
                    className="text-[11px] text-slate-400 hover:text-rose-500"
                  >
                    Rasmni olib tashlash
                  </button>
                )}
              </div>

              {/* Primary real phone gallery / camera upload zone */}
              <input
                ref={modalFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleModalImagePick}
              />
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-sky-500/[0.07] border border-dashed border-[#0284C7]/45 dark:border-sky-400/40">
                <div className="w-24 aspect-[4/3] rounded-xl overflow-hidden bg-slate-900/10 dark:bg-[#080E18] shrink-0 border border-white/10">
                  <SafeImage
                    src={form.imageUrl || resolveProductImage({ ...form, name: form.name || 'Mahsulot' }, bot.templateId, bot.category)}
                    alt={form.name || 'Rasm'}
                    fallbackLabel={form.emoji}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <button
                    type="button"
                    disabled={uploadingModalImg}
                    onClick={() => modalFileRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl ft-btn-primary text-xs font-semibold disabled:opacity-60"
                  >
                    {uploadingModalImg ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Yuklanmoqda...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Galereya / Kameradan yuklash
                      </>
                    )}
                  </button>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    JPG, PNG, WEBP · avtomatik siqiladi va bot + Mini Ilovada darhol ko‘rinadi.
                  </p>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Yoki tayyor rasmlardan tanlang:
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {PRODUCT_PHOTO_PRESETS.slice(0, 6).map((preset) => {
                  const selected = form.imageUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: preset.url })}
                      title={preset.label}
                      className={`relative aspect-[4/3] rounded-lg overflow-hidden border transition-all ${
                        selected
                          ? 'border-[#0284C7] dark:border-sky-400 ring-2 ring-sky-400/40'
                          : 'border-slate-900/10 dark:border-white/10 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <SafeImage
                        src={preset.url}
                        alt={preset.label}
                        fallbackLabel={preset.label[0]}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
              <input
                type="url"
                maxLength={500}
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="Yoki https:// rasm havolasi (ixtiyoriy)"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={form.inStock}
                onChange={(e) => setForm({ ...form, inStock: e.target.checked })}
                className="w-4 h-4 accent-sky-400"
              />
              Sotuvda mavjud (botda ko‘rinsin)
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105 disabled:opacity-50"
              >
                {saving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
