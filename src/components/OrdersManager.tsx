import { Download, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createOrder, seedDemoAnalytics, updateOrderStatus } from '../lib/botService';
import {
  createLocalOrder,
  seedLocalDemoAnalytics,
  updateLocalOrderStatus,
} from '../lib/localStore';
import {
  exportOrdersCSV,
  formatOrderDate,
  formatUZS,
  ORDER_STATUS_META,
  PAYMENT_PROVIDERS_META,
  PAYMENT_STATUS_META,
} from '../lib/format';
import type {
  BotOrder,
  BotRecord,
  CatalogItem,
  OrderStatus,
  PaymentMethod,
} from '../types/bot';

interface OrdersManagerProps {
  uid: string;
  bot: BotRecord;
  items: CatalogItem[];
  orders: BotOrder[];
  storageMode?: 'cloud' | 'local';
  onMutated?: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_TABS: Array<'all' | OrderStatus> = [
  'all',
  'new',
  'confirmed',
  'delivering',
  'completed',
  'cancelled',
];

export function OrdersManager({
  uid,
  bot,
  items,
  orders,
  storageMode = 'cloud',
  onMutated,
  onNotify,
}: OrdersManagerProps) {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [queryText, setQueryText] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '+998 90 ',
    itemsSummary: '',
    subtotal: 120000,
    paymentMethod: 'click' as PaymentMethod,
    paid: true,
    note: '',
  });
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, queryText]);

  const handleStatusChange = async (order: BotOrder, nextStatus: OrderStatus) => {
    if (order.status === 'completed' || order.status === 'cancelled') return;
    const nextPay =
      nextStatus === 'completed' && order.paymentStatus === 'pending'
        ? 'paid'
        : order.paymentStatus;
    if (storageMode === 'local') {
      updateLocalOrderStatus(bot.id, order.id, nextStatus, nextPay);
      onMutated?.();
    } else {
      await updateOrderStatus(bot.id, order.id, nextStatus, nextPay);
    }
    onNotify(`${order.orderNumber} — ${ORDER_STATUS_META[nextStatus].label}`);
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.itemsSummary.trim()) return;
    setSaving(true);
    try {
      const payload = {
        customerName: form.customerName,
        customerUsername: '',
        customerPhone: form.customerPhone,
        itemsSummary: form.itemsSummary,
        itemCount: 1,
        subtotal: Number(form.subtotal) || 0,
        discount: 0,
        deliveryFee: 0,
        promoCode: '',
        paymentMethod: form.paymentMethod,
        paymentStatus: form.paid ? ('paid' as const) : ('pending' as const),
        source: 'manual' as const,
        note: form.note,
      };
      if (storageMode === 'local') {
        createLocalOrder(bot, payload);
        onMutated?.();
      } else {
        await createOrder(uid, bot, payload);
      }
      setModalOpen(false);
      setForm({
        customerName: '',
        customerPhone: '+998 90 ',
        itemsSummary: '',
        subtotal: 120000,
        paymentMethod: 'click',
        paid: true,
        note: '',
      });
      onNotify('Buyurtma qo‘shildi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      if (storageMode === 'local') {
        seedLocalDemoAnalytics(bot, items);
        onMutated?.();
      } else {
        await seedDemoAnalytics(uid, bot, items);
      }
      onNotify('7 ta namuna buyurtma va haftalik statistika yuklandi.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Buyurtmalar va arizalar
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Bot orqali tushgan barcha xaridlar, bronlar va so‘rovlarni boshqaring.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {orders.length > 0 && (
            <button
              type="button"
              onClick={() => exportOrdersCSV(bot.name, orders)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-surface text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
            >
              <Download className="w-3.5 h-3.5" />
              CSV eksport
            </button>
          )}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105"
          >
            <Plus className="w-4 h-4" />
            Qo‘lda qo‘shish
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {STATUS_TABS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filter === st
                  ? 'ft-btn-primary'
                  : 'ft-surface text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? `Barchasi (${orders.length})` : ORDER_STATUS_META[st].label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Ism, raqam yoki №..."
            className="w-full pl-9 pr-3 py-2 rounded-xl ft-surface text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
          />
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Hozircha buyurtmalar yo‘q. Telegram simulyatorida sinov buyurtma bering yoki tayyor namuna ma’lumotlarini yuklang.
          </p>
          {!bot.stats.demoSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-medium hover:brightness-105 disabled:opacity-50"
            >
              {seeding ? 'Yuklanmoqda...' : 'Namuna buyurtmalarni yuklash'}
            </button>
          )}
        </div>
      ) : visible.length === 0 ? (
        <div className="ft-surface rounded-2xl p-8 text-center text-sm text-slate-500">
          Tanlangan filtr bo‘yicha buyurtma topilmadi.
        </div>
      ) : (
        <div className="ft-surface rounded-2xl divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
          {visible.map((order) => {
            const st = ORDER_STATUS_META[order.status];
            const ps = PAYMENT_STATUS_META[order.paymentStatus];
            const pm = PAYMENT_PROVIDERS_META[order.paymentMethod];
            const locked = order.status === 'completed' || order.status === 'cancelled';
            return (
              <div key={order.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono">{order.orderNumber}</span> · {order.customerName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {order.customerPhone || 'Raqamsiz'}
                      {order.customerUsername ? ` · ${order.customerUsername}` : ''} ·{' '}
                      {formatOrderDate(order)}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                      {formatUZS(order.total, bot.payments.currency)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {pm?.name || order.paymentMethod} ·{' '}
                      <span className={ps.tone}>{ps.label}</span>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-700 dark:text-slate-300">
                  {order.itemsSummary}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className={`text-xs font-medium ${st.tone}`}>{st.label}</span>
                  {!locked && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {order.status === 'new' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(order, 'confirmed')}
                          className="px-2.5 py-1 rounded-lg bg-sky-500/12 text-[#0284C7] dark:bg-sky-400/14 dark:text-sky-300 text-xs font-medium hover:bg-[#0284C7] dark:bg-sky-400/20"
                        >
                          Tasdiqlash
                        </button>
                      )}
                      {(order.status === 'new' || order.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(order, 'delivering')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          Yetkazishga
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStatusChange(order, 'completed')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 text-xs font-medium hover:bg-emerald-600/20"
                      >
                        Yakunlash
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(order, 'cancelled')}
                        className="px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        Bekor qilish
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4">
          <form
            onSubmit={handleCreateManual}
            className="w-full sm:max-w-md ft-surface rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 animate-sheet-up"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Yangi buyurtma qo‘shish
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Mijoz ismi"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
            <input
              type="tel"
              placeholder="+998 90 123 45 67"
              value={form.customerPhone}
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
            <input
              type="text"
              required
              placeholder="Buyurtma tarkibi (masalan: 2x Shef Burger)"
              value={form.itemsSummary}
              onChange={(e) => setForm({ ...form, itemsSummary: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                required
                value={form.subtotal}
                onChange={(e) => setForm({ ...form, subtotal: Number(e.target.value) })}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-mono outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              />
              <select
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
                }
                className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
              >
                {Object.values(PAYMENT_PROVIDERS_META).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={form.paid}
                onChange={(e) => setForm({ ...form, paid: e.target.checked })}
                className="w-4 h-4 accent-sky-400"
              />
              To‘lov amalga oshirilgan
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-300"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl ft-btn-primary text-sm font-medium disabled:opacity-50"
              >
                {saving ? 'Saqlanmoqda...' : 'Qo‘shish'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
