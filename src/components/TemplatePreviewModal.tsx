import { ArrowUpRight, Check, Lightbulb, MessageSquare, Plus, Smartphone, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { VIP_AUTO_TEMPLATE_IDS } from '../data/templates';
import { buildDefaultProviders, PAYMENT_PROVIDERS_META } from '../lib/format';
import type { BotTemplate } from '../types/bot';
import { TelegramSimulator, type SimBotData } from './TelegramSimulator';

interface TemplatePreviewModalProps {
  template: BotTemplate;
  userFirstName?: string;
  initialView?: 'chat' | 'miniapp';
  onClose: () => void;
  onUseTemplate: (template: BotTemplate) => void;
}

type InfoTab = 'ideas' | 'scenario';
type MobileTab = 'chat' | 'miniapp' | 'ideas' | 'scenario';

export function TemplatePreviewModal({
  template,
  userFirstName,
  initialView = 'chat',
  onClose,
  onUseTemplate,
}: TemplatePreviewModalProps) {
  const [infoTab, setInfoTab] = useState<InfoTab>('ideas');
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialView);
  const [simMode, setSimMode] = useState<'chat' | 'miniapp'>(initialView);
  const [jumpToNode, setJumpToNode] = useState<{ id: string; nonce: number } | null>(null);

  useEffect(() => {
    setSimMode(initialView);
    setMobileTab(initialView);
    setJumpToNode(null);
  }, [initialView, template.id]);

  const simBot: SimBotData = useMemo(
    () => ({
      name: template.name,
      username: template.defaultUsername,
      avatarEmoji: template.avatarEmoji,
      accentColor: template.accentColor,
      templateId: template.id,
      category: template.category,
      description: template.description,
      coverImage: template.coverImage,
      startNodeId: template.startNodeId,
      nodes: template.nodes,
      commands: template.commands,
      triggers: template.triggers,
      payments: {
        currency: 'UZS',
        minOrder: template.defaultMinOrder,
        deliveryFee: template.defaultDeliveryFee,
        freeDeliveryFrom: template.defaultDeliveryFee > 0 ? 300000 : 0,
        autoReceipt: true,
        autoInviteChannel: VIP_AUTO_TEMPLATE_IDS.has(template.id),
        cashEnabled: template.category !== 'Hamjamiyat',
        providers: buildDefaultProviders(template.recommendedPayments),
      },
      marketing: {
        forceSubEnabled: false,
        forceSubChannels: [],
        referralEnabled: template.defaultReferralBonus > 0,
        referralBonus: template.defaultReferralBonus,
        cashbackPercent: template.defaultCashback,
        promoCodes: [
          {
            id: 'demo_promo',
            code: 'SALOM10',
            type: 'percent',
            value: 10,
            maxUses: 100,
            usedCount: 0,
            enabled: true,
          },
        ],
      },
      items: template.sampleItems.map((it, idx) => ({
        id: `tpl_item_${idx}`,
        name: it.name,
        description: it.description,
        category: it.category,
        emoji: it.emoji,
        imageUrl: it.imageUrl,
        mediaType: it.mediaType,
        movieCode: it.movieCode,
        videoUrl: it.videoUrl,
        year: it.year,
        duration: it.duration,
        quality: it.quality,
        rating: it.rating,
        isVip: it.isVip,
        price: it.price,
        oldPrice: it.oldPrice ?? 0,
        inStock: true,
      })),
    }),
    [template],
  );

  const handleJump = (nodeId: string) => {
    setSimMode('chat');
    setJumpToNode({ id: nodeId, nonce: Date.now() });
    setMobileTab('chat');
  };

  const renderIdeasContent = () => (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {template.description}
        </p>
        {template.bestFor && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Kimlar uchun mos: <span className="text-slate-700 dark:text-slate-200 font-medium">{template.bestFor}</span>
          </p>
        )}
      </div>

      <div className="space-y-2 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
        <div className="text-xs font-semibold text-slate-950 dark:text-white">
          Ichida tayyor bor
        </div>
        <ul className="space-y-2">
          {template.highlights.map((h) => (
            <li key={h} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <Check className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <span>{h}</span>
            </li>
          ))}
          <li className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Majburiy kanalga obuna (real tekshiruv) qo‘shish mumkin</span>
          </li>
        </ul>
      </div>

      {template.proIdeas && template.proIdeas.length > 0 && (
        <div className="space-y-2.5 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
          <div className="text-xs font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
            Biznesni o‘stirish ideyalari
          </div>
          <ul className="space-y-2.5">
            {template.proIdeas.map((idea, idx) => (
              <li
                key={idx}
                className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-900/[0.05] dark:border-white/[0.06] rounded-xl p-3"
              >
                {idea}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1.5 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
        <div className="text-xs font-semibold text-slate-950 dark:text-white">
          Tavsiya etilgan to‘lovlar
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {template.recommendedPayments
            .map((p) => PAYMENT_PROVIDERS_META[p].name)
            .join(' · ')}
        </div>
      </div>
    </div>
  );

  const renderScenarioContent = () => (
    <div className="space-y-2.5">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Istalgan ekranni bosing — o‘ngdagi Telegram chatida darhol ochiladi.
      </p>
      <div className="space-y-2">
        {template.nodes.map((n, idx) => {
          const allButtons = n.rows.flatMap((r) => r.buttons);
          const outgoing = allButtons
            .filter((b) => b.action === 'node')
            .map((b) => template.nodes.find((x) => x.id === b.target)?.title)
            .filter(Boolean);
          const isStart = n.id === template.startNodeId;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => handleJump(n.id)}
              className="w-full text-left p-3.5 rounded-xl bg-slate-900/[0.03] hover:bg-slate-900/[0.06] dark:bg-white/[0.04] dark:hover:bg-sky-400/[0.08] border border-slate-900/[0.07] dark:border-white/[0.08] hover:border-sky-500/35 dark:hover:border-sky-400/35 transition-colors group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                    {idx + 1}. {n.title}
                    {isStart && (
                      <span className="ml-2 text-[11px] font-mono font-normal text-[#0284C7] dark:text-sky-400">
                        /start
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {allButtons.length} ta tugma · {n.keyboardType === 'reply' ? 'pastki klaviatura' : 'inline tugmalar'}
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284C7] dark:group-hover:text-sky-400 shrink-0 mt-0.5" />
              </div>
              {outgoing.length > 0 && (
                <div className="text-[11px] text-slate-400 mt-2 truncate">
                  → {Array.from(new Set(outgoing)).join(', ')}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-[#06050B]/84 p-0 lg:p-6">
      <div className="w-full lg:max-w-5xl h-[92vh] lg:h-[700px] bg-[#FAF6ED] dark:bg-[#0D0B14] border border-[var(--hp-border)] rounded-t-3xl lg:rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 animate-sheet-up">
        {/* Left info column (desktop) */}
        <div className="hidden lg:flex lg:col-span-5 flex-col border-r border-[var(--hp-border)] min-h-0">
          <div className="p-5 pb-3 space-y-4 border-b border-slate-900/[0.08] dark:border-white/[0.08] shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl text-white shrink-0"
                  style={{ backgroundColor: template.accentColor }}
                >
                  {template.avatarEmoji}
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {template.category} · Mini Ilova · {template.nodes.length} ekran
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white truncate">
                    {template.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Yopish"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-[#060A12] border border-transparent dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => setInfoTab('ideas')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  infoTab === 'ideas'
                    ? 'bg-white dark:bg-[#131D2E] text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Imkoniyatlar & g‘oyalar
              </button>
              <button
                type="button"
                onClick={() => setInfoTab('scenario')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                  infoTab === 'scenario'
                    ? 'bg-white dark:bg-[#131D2E] text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Ssenariy ({template.nodes.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {infoTab === 'ideas' ? renderIdeasContent() : renderScenarioContent()}
          </div>

          <div className="p-5 pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-2 shrink-0">
            <button
              type="button"
              onClick={() => onUseTemplate(template)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl ft-btn-primary text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Ushbu shablondan yaratish
            </button>
            <p className="text-[11px] text-center text-slate-400">
              AI siz · Barcha matn, tugma va narxlarni o‘zingiz tahrirlaysiz.
            </p>
          </div>
        </div>

        {/* Right live Telegram Simulator (+ mobile segmented tabs) */}
        <div className="lg:col-span-7 flex flex-col h-full min-h-0">
          {/* Mobile Tab Bar */}
          <div className="lg:hidden flex items-center gap-2 px-3 py-2.5 border-b border-slate-900/[0.08] dark:border-white/[0.08] shrink-0">
            <div className="flex-1 flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.05] dark:bg-[#060A12]">
              {(
                [
                  { id: 'chat', label: 'Chat' },
                  { id: 'miniapp', label: 'Mini Ilova' },
                  { id: 'ideas', label: 'G‘oyalar' },
                  { id: 'scenario', label: 'Ekranlar' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMobileTab(t.id);
                    if (t.id === 'chat' || t.id === 'miniapp') setSimMode(t.id);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    mobileTab === t.id
                      ? 'bg-white dark:bg-[#131D2E] text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Yopish"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop Chat | Mini Ilova Switcher */}
          <div className="hidden lg:flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F5F0E6] dark:bg-[#0B0912] border-b border-[var(--hp-border)] shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.06] dark:bg-[#14111F] border border-[var(--hp-border)]">
              <button
                type="button"
                onClick={() => setSimMode('chat')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  simMode === 'chat'
                    ? 'bg-white dark:bg-[#1E192D] text-[#1C1610] dark:text-[#F4EFE4] shadow-xs'
                    : 'text-[#6A5D4B] dark:text-[#ABA18D] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Telegram Chat
              </button>
              <button
                type="button"
                onClick={() => setSimMode('miniapp')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  simMode === 'miniapp'
                    ? 'ft-btn-primary shadow-xs'
                    : 'text-[#6A5D4B] dark:text-[#ABA18D] hover:text-[#1C1610] dark:hover:text-[#F4EFE4]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mini Ilova
              </button>
            </div>
            <span className="text-[11px] font-mono hp-accent-text">
              @{template.defaultUsername}
            </span>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <div className={`flex-1 min-h-0 flex flex-col ${mobileTab === 'chat' || mobileTab === 'miniapp' ? '' : 'hidden lg:flex'}`}>
              <TelegramSimulator
                bot={simBot}
                userFirstName={userFirstName}
                isPreviewOnly
                initialMode={simMode}
                jumpToNode={jumpToNode}
                onClose={onClose}
                className="flex-1 min-h-0 border-0 rounded-none"
              />
            </div>

            {mobileTab !== 'chat' && mobileTab !== 'miniapp' && (
              <div className="lg:hidden flex-1 overflow-y-auto p-4">
                {mobileTab === 'ideas' ? renderIdeasContent() : renderScenarioContent()}
              </div>
            )}
          </div>

          {/* Mobile CTA Bar */}
          <div className="lg:hidden p-3 bg-white dark:bg-[#0B111C] border-t border-slate-900/[0.08] dark:border-white/[0.08] pb-safe shrink-0">
            <button
              type="button"
              onClick={() => onUseTemplate(template)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl ft-btn-primary text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Ushbu shablondan yaratish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
