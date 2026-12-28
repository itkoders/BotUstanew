import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { seedDemoAnalytics } from '../lib/botService';
import { seedLocalDemoAnalytics } from '../lib/localStore';
import {
  exportOrdersCSV,
  formatCompact,
  formatUZS,
  PAYMENT_PROVIDERS_META,
} from '../lib/format';
import type { BotOrder, BotRecord, CatalogItem, PaymentMethod } from '../types/bot';

interface AnalyticsPanelProps {
  uid: string;
  bot: BotRecord;
  items: CatalogItem[];
  orders: BotOrder[];
  storageMode?: 'cloud' | 'local';
  onMutated?: () => void;
  onNotify: (msg: string) => void;
}

const CHART_COLORS = ['#38BDF8', '#0284C7', '#10B981', '#818CF8', '#F59E0B', '#64748B'];

export function AnalyticsPanel({
  uid,
  bot,
  items,
  orders,
  storageMode = 'cloud',
  onMutated,
  onNotify,
}: AnalyticsPanelProps) {
  const [range, setRange] = useState<7 | 14 | 30>(7);
  const [seeding, setSeeding] = useState(false);

  const filteredOrders = useMemo(
    () => orders.filter((o) => (o.dayOffset || 0) < range),
    [orders, range],
  );

  const paidOrders = useMemo(
    () => filteredOrders.filter((o) => o.paymentStatus === 'paid' && o.status !== 'cancelled'),
    [filteredOrders],
  );

  const totalRevenue = paidOrders.reduce((s, o) => s + o.total, 0);
  const avgCheck = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  const dailySeries = useMemo(() => {
    const now = new Date();
    const arr: Array<{ label: string; revenue: number; orders: number }> = [];
    for (let offset = range - 1; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 86_400_000);
      const label = d.toLocaleDateString('uz-UZ', { day: '2-digit', month: 'short' });
      const dayOrders = filteredOrders.filter((o) => (o.dayOffset || 0) === offset);
      const rev = dayOrders
        .filter((o) => o.paymentStatus === 'paid' && o.status !== 'cancelled')
        .reduce((s, o) => s + o.total, 0);
      arr.push({ label, revenue: rev, orders: dayOrders.length });
    }
    return arr;
  }, [filteredOrders, range]);

  const paymentBreakdown = useMemo(() => {
    const map = new Map<PaymentMethod, number>();
    paidOrders.forEach((o) => {
      map.set(o.paymentMethod, (map.get(o.paymentMethod) || 0) + o.total);
    });
    return Array.from(map.entries())
      .map(([id, value]) => ({
        id,
        name: PAYMENT_PROVIDERS_META[id]?.name || id,
        value,
      }))
      .sort((a, b) => b.value - a.value);
  }, [paidOrders]);

  const funnel = useMemo(() => {
    const starts = Math.max(bot.stats.subscribers, filteredOrders.length * 4);
    const catalogViews = Math.round(starts * 0.68);
    const cartAdds = Math.max(filteredOrders.length, Math.round(starts * 0.24));
    const completed = paidOrders.length;
    const maxVal = Math.max(1, starts);
    return [
      { label: 'Botni ochganlar (/start)', count: starts, pct: 100 },
      { label: 'Katalogni ko‘rganlar', count: catalogViews, pct: Math.round((catalogViews / maxVal) * 100) },
      { label: 'Savatchaga qo‘shganlar', count: cartAdds, pct: Math.round((cartAdds / maxVal) * 100) },
      { label: 'To‘lov qilganlar', count: completed, pct: Math.round((completed / maxVal) * 100) },
    ];
  }, [bot.stats.subscribers, filteredOrders.length, paidOrders.length]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      if (storageMode === 'local') {
        seedLocalDemoAnalytics(bot, items);
        onMutated?.();
      } else {
        await seedDemoAnalytics(uid, bot, items);
      }
      onNotify('Namuna haftalik analitika ma’lumotlari yuklandi.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Analitika va hisobotlar
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Daromad, buyurtmalar, to‘lov tizimlari ulushi va savdo voronkasi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-900/[0.06] dark:bg-[#070C15] border border-transparent dark:border-white/[0.08]">
            {([7, 14, 30] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors ${
                  range === r
                    ? 'bg-white dark:bg-[#131E30] text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r} kun
              </button>
            ))}
          </div>
          {orders.length > 0 && (
            <button
              type="button"
              onClick={() => exportOrdersCSV(bot.name, filteredOrders)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl ft-surface ft-surface-interactive text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Download className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
              CSV
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: `Tushum (${range} kun)`, value: formatUZS(totalRevenue, bot.payments.currency) },
          { label: 'Buyurtmalar', value: `${filteredOrders.length} ta` },
          { label: 'O‘rtacha chek', value: formatUZS(avgCheck, bot.payments.currency) },
          { label: 'Jami obunachilar', value: formatCompact(bot.stats.subscribers) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="ft-surface rounded-2xl p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-950 dark:text-white mt-1.5 truncate">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {orders.length === 0 ? (
        <div className="ft-surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Grafiklar haqiqiy buyurtmalardan shakllanadi. Simulyatorda to‘lov qilib ko‘ring yoki 7 kunlik namuna ma’lumotlarni yuklang.
          </p>
          {!bot.stats.demoSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="px-4 py-2.5 rounded-xl ft-btn-primary text-sm font-semibold disabled:opacity-50"
            >
              {seeding ? 'Yuklanmoqda...' : 'Namuna statistikani yuklash'}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Revenue Area Chart */}
          <div className="ft-surface rounded-2xl p-5 space-y-4">
            <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
              Kunlik tushum dinamikasi
            </h4>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.14} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatCompact(Number(v))}
                    width={56}
                  />
                  <Tooltip
                    formatter={(value) => [formatUZS(Number(value), bot.payments.currency), 'Tushum']}
                    contentStyle={{
                      backgroundColor: 'rgba(11, 17, 28, 0.94)',
                      borderRadius: '12px',
                      border: '1px solid rgba(56, 189, 248, 0.25)',
                      color: '#E2E8F0',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#94A3B8', marginBottom: '2px' }}
                    itemStyle={{ color: '#38BDF8' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#38BDF8"
                    strokeWidth={2.4}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Payment Methods Donut */}
            <div className="ft-surface rounded-2xl p-5 space-y-4">
              <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
                To‘lov tizimlari bo‘yicha ulush
              </h4>
              {paymentBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">To‘langan buyurtmalar yo‘q.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentBreakdown}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={44}
                          outerRadius={68}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {paymentBreakdown.map((entry, idx) => (
                            <Cell key={entry.id} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => formatUZS(Number(value), bot.payments.currency)}
                          contentStyle={{
                            backgroundColor: 'rgba(11, 17, 28, 0.94)',
                            borderRadius: '12px',
                            border: '1px solid rgba(56, 189, 248, 0.25)',
                            color: '#E2E8F0',
                            fontSize: '12px',
                          }}
                          itemStyle={{ color: '#E2E8F0' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {paymentBreakdown.map((entry, idx) => {
                      const pct = totalRevenue > 0 ? Math.round((entry.value / totalRevenue) * 100) : 0;
                      return (
                        <div key={entry.id} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                            />
                            <span className="truncate text-slate-700 dark:text-slate-200">
                              {entry.name}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Conversion Funnel */}
            <div className="ft-surface rounded-2xl p-5 space-y-4">
              <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
                Savdo voronkasi
              </h4>
              <div className="space-y-3.5">
                {funnel.map((step) => (
                  <div key={step.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-200">{step.label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {step.count} · {step.pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8]"
                        style={{ width: `${Math.max(4, step.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
