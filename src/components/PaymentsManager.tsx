import { Check, Copy, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  formatUZS,
  generateSafeId,
  PAYMENT_PROVIDERS_META,
} from '../lib/format';
import {
  LIMITS,
  type BotMarketingConfig,
  type BotPaymentsConfig,
  type BotRecord,
  type PaymentProviderConfig,
} from '../types/bot';

interface PaymentsManagerProps {
  bot: BotRecord;
  payments: BotPaymentsConfig;
  marketing: BotMarketingConfig;
  dirty: boolean;
  saving: boolean;
  onChangePayments: (next: BotPaymentsConfig) => void;
  onChangeMarketing: (next: BotMarketingConfig) => void;
  onSave: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

export function PaymentsManager({
  bot,
  payments,
  marketing,
  dirty,
  saving,
  onChangePayments,
  onChangeMarketing,
  onSave,
  onNotify,
}: PaymentsManagerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newPromo, setNewPromo] = useState({
    code: '',
    type: 'percent' as 'percent' | 'fixed',
    value: 15,
    maxUses: 100,
  });

  const updateProvider = (
    id: PaymentProviderConfig['id'],
    patch: Partial<PaymentProviderConfig>,
  ) => {
    onChangePayments({
      ...payments,
      providers: payments.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const copyWebhook = async (providerId: string) => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://botusta.uz';
    const url = `${origin}/api/webhooks/payments/${providerId}/${bot.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(providerId);
      onNotify('Webhook havolasi nusxalandi.');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Nusxalab bo‘lmadi — qo‘lda belgilang.');
    }
  };

  const addPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newPromo.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code || marketing.promoCodes.length >= LIMITS.MAX_PROMO_CODES) return;
    if (marketing.promoCodes.some((p) => p.code.toUpperCase() === code)) {
      onNotify('Bu promokod allaqachon mavjud.');
      return;
    }
    onChangeMarketing({
      ...marketing,
      promoCodes: [
        ...marketing.promoCodes,
        {
          id: generateSafeId('pr'),
          code,
          type: newPromo.type,
          value: Math.max(1, Number(newPromo.value) || 0),
          maxUses: Math.max(0, Number(newPromo.maxUses) || 0),
          usedCount: 0,
          enabled: true,
        },
      ],
    });
    setNewPromo({ code: '', type: 'percent', value: 15, maxUses: 100 });
    onNotify('Promokod qo‘shildi. Saqlash tugmasini bosing.');
  };

  const activeCount =
    payments.providers.filter((p) => p.enabled).length + (payments.cashEnabled ? 1 : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Avtomatlashtirilgan to‘lov tizimlari
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Faol usullar: <span className="tabular-nums font-medium">{activeCount} ta</span>. Maxfiy kalitlar bazada saqlanmaydi — faqat server webhook muhitida qo‘yiladi.
          </p>
        </div>
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !dirty}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
            dirty
              ? 'ft-btn-primary'
              : 'bg-slate-200/80 dark:bg-[#0A111D] text-slate-500 dark:text-slate-400 cursor-not-allowed'
          }`}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saqlanmoqda...' : dirty ? 'Sozlamalarni saqlash' : 'Saqlangan'}
        </button>
      </div>

      {/* Payment Providers */}
      <div className="ft-surface rounded-2xl divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
        {payments.providers.map((provider) => {
          const meta = PAYMENT_PROVIDERS_META[provider.id];
          return (
            <div key={provider.id} className="p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {meta.name}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        provider.enabled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {provider.enabled
                        ? provider.mode === 'live'
                          ? 'Jonli'
                          : 'Sinov rejimi'
                        : 'O‘chirilgan'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {meta.shortDesc}
                  </p>
                  <div className="text-xs text-slate-400 mt-1 tabular-nums">
                    {meta.cards} · Komissiya ~{provider.commissionPercent}%
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                  <input
                    type="checkbox"
                    checked={provider.enabled}
                    onChange={(e) => updateProvider(provider.id, { enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-white/[0.06] rounded-full peer peer-checked:bg-[#0284C7] dark:peer-checked:bg-sky-400 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5" />
                </label>
              </div>

              {provider.enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-slate-500 mb-1">Rejim</label>
                    <select
                      value={provider.mode}
                      onChange={(e) =>
                        updateProvider(provider.id, { mode: e.target.value as 'test' | 'live' })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                    >
                      <option value="test">Sinov (Sandbox)</option>
                      <option value="live">Jonli (Production)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-slate-500 mb-1">Merchant ID</label>
                    <input
                      type="text"
                      maxLength={64}
                      value={provider.merchantId}
                      onChange={(e) =>
                        updateProvider(provider.id, { merchantId: e.target.value })
                      }
                      placeholder="12345"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-slate-500 mb-1">Service / Store ID</label>
                    <input
                      type="text"
                      maxLength={64}
                      value={provider.serviceId}
                      onChange={(e) =>
                        updateProvider(provider.id, { serviceId: e.target.value })
                      }
                      placeholder="67890"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="button"
                      onClick={() => copyWebhook(provider.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {copiedId === provider.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Nusxalandi
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Webhook URL
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Cash / Courier row */}
        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Naqd yoki kuryer terminali
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Buyurtma yetkazilganda to‘lash imkoniyati
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={payments.cashEnabled}
              onChange={(e) =>
                onChangePayments({ ...payments, cashEnabled: e.target.checked })
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-200 dark:bg-white/[0.06] rounded-full peer peer-checked:bg-[#0284C7] dark:peer-checked:bg-sky-400 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5" />
          </label>
        </div>
      </div>

      {/* Checkout & Automation rules */}
      <div className="ft-surface rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Yetkazib berish va avtomatlashtirish
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Valyuta</label>
            <select
              value={payments.currency}
              onChange={(e) =>
                onChangePayments({ ...payments, currency: e.target.value as 'UZS' | 'USD' })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            >
              <option value="UZS">UZS (so‘m)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Minimal buyurtma</label>
            <input
              type="number"
              min={0}
              value={payments.minOrder}
              onChange={(e) =>
                onChangePayments({ ...payments, minOrder: Math.max(0, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Yetkazish narxi</label>
            <input
              type="number"
              min={0}
              value={payments.deliveryFee}
              onChange={(e) =>
                onChangePayments({ ...payments, deliveryFee: Math.max(0, Number(e.target.value)) })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Bepul yetkazish (dan)</label>
            <input
              type="number"
              min={0}
              value={payments.freeDeliveryFrom}
              onChange={(e) =>
                onChangePayments({
                  ...payments,
                  freeDeliveryFrom: Math.max(0, Number(e.target.value)),
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 pt-1">
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={payments.autoReceipt}
              onChange={(e) =>
                onChangePayments({ ...payments, autoReceipt: e.target.checked })
              }
              className="w-4 h-4 accent-sky-400"
            />
            To‘lovdan keyin avtomatik chek yuborish
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={payments.autoInviteChannel}
              onChange={(e) =>
                onChangePayments({ ...payments, autoInviteChannel: e.target.checked })
              }
              className="w-4 h-4 accent-sky-400"
            />
            Yopiq VIP kanalga bir martalik havola berish
          </label>
        </div>
      </div>

      {/* Promo Codes */}
      <div className="ft-surface rounded-2xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Promokodlar
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mijozlar savatchada kiritib chegirma olishi mumkin.
          </p>
        </div>

        <form onSubmit={addPromo} className="grid grid-cols-2 sm:grid-cols-12 gap-2">
          <input
            type="text"
            placeholder="KOD (masalan: YOZ20)"
            maxLength={24}
            value={newPromo.code}
            onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value })}
            className="col-span-2 sm:col-span-4 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono uppercase outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
          <select
            value={newPromo.type}
            onChange={(e) =>
              setNewPromo({ ...newPromo, type: e.target.value as 'percent' | 'fixed' })
            }
            className="sm:col-span-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          >
            <option value="percent">Foiz (%)</option>
            <option value="fixed">Summa ({payments.currency})</option>
          </select>
          <input
            type="number"
            min={1}
            value={newPromo.value}
            onChange={(e) => setNewPromo({ ...newPromo, value: Number(e.target.value) })}
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
          <button
            type="submit"
            className="col-span-2 sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl ft-btn-primary text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Qo‘shish
          </button>
        </form>

        {marketing.promoCodes.length > 0 && (
          <div className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
            {marketing.promoCodes.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="tabular-nums">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {p.code}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 text-xs ml-2">
                    {p.type === 'percent' ? `-${p.value}%` : `-${formatUZS(p.value, payments.currency)}`} ·{' '}
                    {p.usedCount}/{p.maxUses || '∞'} ishlatilgan
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeMarketing({
                        ...marketing,
                        promoCodes: marketing.promoCodes.map((x) =>
                          x.id === p.id ? { ...x, enabled: !x.enabled } : x,
                        ),
                      })
                    }
                    className={`text-xs font-medium ${
                      p.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {p.enabled ? 'Faol' : 'O‘chiq'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeMarketing({
                        ...marketing,
                        promoCodes: marketing.promoCodes.filter((x) => x.id !== p.id),
                      })
                    }
                    aria-label="Promokodni o‘chirish"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
