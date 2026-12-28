import { Copy, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BOT_EMOJIS, generateSafeId } from '../lib/format';
import {
  LIMITS,
  type BotButton,
  type BotCommand,
  type BotNode,
  type BotTrigger,
  type ButtonAction,
} from '../types/bot';

interface FlowBuilderProps {
  nodes: BotNode[];
  startNodeId: string;
  commands: BotCommand[];
  triggers: BotTrigger[];
  dirty: boolean;
  saving: boolean;
  onChangeNodes: (nodes: BotNode[]) => void;
  onChangeCommands: (commands: BotCommand[]) => void;
  onChangeTriggers: (triggers: BotTrigger[]) => void;
  onSave: () => Promise<void> | void;
}

const ACTION_OPTIONS: Array<{ value: ButtonAction; label: string }> = [
  { value: 'node', label: 'Ekranga o‘tish' },
  { value: 'catalog', label: 'Katalogni ochish' },
  { value: 'cart', label: 'Savatchani ochish' },
  { value: 'checkout', label: 'To‘lovga o‘tish' },
  { value: 'phone', label: 'Telefon so‘rash' },
  { value: 'location', label: 'Lokatsiya so‘rash' },
  { value: 'message', label: 'Xabar ko‘rsatish' },
  { value: 'url', label: 'Tashqi havola (URL)' },
];

export function FlowBuilder({
  nodes,
  startNodeId,
  commands,
  triggers,
  dirty,
  saving,
  onChangeNodes,
  onChangeCommands,
  onChangeTriggers,
  onSave,
}: FlowBuilderProps) {
  const [subTab, setSubTab] = useState<'screens' | 'triggers' | 'commands'>('screens');
  const [selectedId, setSelectedId] = useState<string>(nodes[0]?.id || startNodeId);
  const [emojiPickerFor, setEmojiPickerFor] = useState<string | null>(null);

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];

  const updateNode = (updater: (n: BotNode) => BotNode) => {
    if (!selectedNode) return;
    onChangeNodes(nodes.map((n) => (n.id === selectedNode.id ? updater(n) : n)));
  };

  const addNode = () => {
    if (nodes.length >= LIMITS.MAX_NODES) return;
    const id = `screen_${Date.now().toString(36).slice(-5)}`;
    const next: BotNode = {
      id,
      title: `Yangi ekran ${nodes.length + 1}`,
      text: 'Bu yerga xabar matnini yozing, {ism}!',
      keyboardType: 'inline',
      rows: [
        {
          id: generateSafeId('r'),
          buttons: [
            { id: generateSafeId('b'), emoji: '⬅️', label: 'Asosiy menyu', action: 'node', target: startNodeId },
          ],
        },
      ],
    };
    onChangeNodes([...nodes, next]);
    setSelectedId(id);
  };

  const duplicateNode = (target: BotNode) => {
    if (nodes.length >= LIMITS.MAX_NODES) return;
    const id = `screen_${Date.now().toString(36).slice(-5)}`;
    const copy: BotNode = {
      ...target,
      id,
      title: `${target.title} (nusxa)`,
      rows: target.rows.map((r) => ({
        id: generateSafeId('r'),
        buttons: r.buttons.map((b) => ({ ...b, id: generateSafeId('b') })),
      })),
    };
    onChangeNodes([...nodes, copy]);
    setSelectedId(id);
  };

  const deleteNode = (id: string) => {
    if (id === startNodeId || nodes.length <= 1) return;
    const remaining = nodes.filter((n) => n.id !== id);
    onChangeNodes(remaining);
    if (selectedId === id) setSelectedId(remaining[0].id);
  };

  const addButtonRow = () => {
    updateNode((n) => ({
      ...n,
      rows: [
        ...n.rows,
        {
          id: generateSafeId('r'),
          buttons: [
            { id: generateSafeId('b'), emoji: '⭐', label: 'Yangi tugma', action: 'node', target: startNodeId },
          ],
        },
      ],
    }));
  };

  const addButtonToRow = (rowId: string) => {
    updateNode((n) => ({
      ...n,
      rows: n.rows.map((r) =>
        r.id === rowId && r.buttons.length < 3
          ? {
              ...r,
              buttons: [
                ...r.buttons,
                { id: generateSafeId('b'), emoji: '✅', label: 'Tugma', action: 'node', target: startNodeId },
              ],
            }
          : r,
      ),
    }));
  };

  const updateButton = (rowId: string, btnId: string, patch: Partial<BotButton>) => {
    updateNode((n) => ({
      ...n,
      rows: n.rows.map((r) =>
        r.id === rowId
          ? { ...r, buttons: r.buttons.map((b) => (b.id === btnId ? { ...b, ...patch } : b)) }
          : r,
      ),
    }));
  };

  const deleteButton = (rowId: string, btnId: string) => {
    updateNode((n) => ({
      ...n,
      rows: n.rows
        .map((r) => (r.id === rowId ? { ...r, buttons: r.buttons.filter((b) => b.id !== btnId) } : r))
        .filter((r) => r.buttons.length > 0),
    }));
  };

  const insertVariable = (token: string) => {
    updateNode((n) => ({ ...n, text: `${n.text}${token}` }));
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Save Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0A111D] w-full sm:w-auto">
          {[
            { id: 'screens', label: 'Ekranlar', count: nodes.length },
            { id: 'triggers', label: 'Javoblar', count: triggers.length },
            { id: 'commands', label: 'Buyruqlar', count: commands.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center justify-center gap-1 ${
                subTab === tab.id
                  ? 'bg-white dark:bg-[#131D2E] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              <span className="text-[10.5px] font-mono opacity-75">({tab.count})</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onSave}
          disabled={saving || !dirty}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors w-full sm:w-auto ${
            dirty
              ? 'ft-btn-primary'
              : 'bg-slate-200/80 dark:bg-[#0A111D] text-slate-500 dark:text-slate-400 cursor-not-allowed'
          }`}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saqlanmoqda...' : dirty ? 'O‘zgarishlarni saqlash' : 'Saqlangan'}
        </button>
      </div>

      {/* SCREENS TAB */}
      {subTab === 'screens' && selectedNode && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Screen List */}
          <div className="md:col-span-4 ft-surface rounded-2xl p-3 space-y-1.5">
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Bot menyulari
              </span>
              <button
                type="button"
                onClick={addNode}
                disabled={nodes.length >= LIMITS.MAX_NODES}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Qo‘shish
              </button>
            </div>
            {nodes.map((n) => {
              const active = n.id === selectedNode.id;
              const isStart = n.id === startNodeId;
              const btnCount = n.rows.reduce((s, r) => s + r.buttons.length, 0);
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                    active
                      ? 'bg-sky-500/12 text-[#0284C7] dark:bg-sky-400/14 dark:text-sky-300'
                      : 'hover:bg-slate-100 dark:hover:bg-white/[0.07] text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="text-sm font-medium truncate">{n.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {isStart ? 'Boshlang‘ich · ' : ''}
                    {btnCount} ta tugma · {n.keyboardType === 'inline' ? 'Inline' : 'Reply'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Screen Editor */}
          <div className="md:col-span-8 ft-surface rounded-2xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Ekran nomi
                </label>
                <input
                  type="text"
                  value={selectedNode.title}
                  maxLength={60}
                  onChange={(e) => updateNode((n) => ({ ...n, title: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm font-medium outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
              </div>
              <div className="flex items-center gap-1 pt-6">
                <button
                  type="button"
                  onClick={() => duplicateNode(selectedNode)}
                  title="Nusxalash"
                  aria-label="Ekranni nusxalash"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
                >
                  <Copy className="w-4 h-4" />
                </button>
                {selectedNode.id !== startNodeId && (
                  <button
                    type="button"
                    onClick={() => deleteNode(selectedNode.id)}
                    title="O‘chirish"
                    aria-label="Ekranni o‘chirish"
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Bot xabari matni
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Qo‘shish:</span>
                  {['{ism}', '{balans}'].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => insertVariable(tok)}
                      className="font-mono text-[#0284C7] dark:text-sky-400 hover:underline"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={5}
                value={selectedNode.text}
                maxLength={1500}
                onChange={(e) => updateNode((n) => ({ ...n, text: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm leading-relaxed outline-none focus:border-[#0284C7] dark:focus:border-sky-400 resize-y"
              />
            </div>

            {/* Keyboard type */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Klaviatura turi
              </span>
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#080E18]">
                {[
                  { id: 'inline', label: 'Inline (xabar ostida)' },
                  { id: 'reply', label: 'Reply (pastki panel)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateNode((n) => ({ ...n, keyboardType: opt.id as 'inline' | 'reply' }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      selectedNode.keyboardType === opt.id
                        ? 'bg-white dark:bg-white/[0.06] text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Emoji Button Rows */}
            <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Emojili tugmalar
                </h4>
                <button
                  type="button"
                  onClick={addButtonRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Qator qo‘shish
                </button>
              </div>

              {selectedNode.rows.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  Hozircha tugma yo‘q. Yuqoridagi tugma bilan yangi qator qo‘shing.
                </p>
              )}

              <div className="space-y-4">
                {selectedNode.rows.map((r, rIdx) => (
                  <div
                    key={r.id}
                    className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-white/[0.07] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">{rIdx + 1}-qator</span>
                      {r.buttons.length < 3 && (
                        <button
                          type="button"
                          onClick={() => addButtonToRow(r.id)}
                          className="text-[#0284C7] dark:text-sky-400 hover:underline font-medium"
                        >
                          + Yoniga tugma
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {r.buttons.map((b) => (
                        <div key={b.id} className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div className="sm:col-span-5 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setEmojiPickerFor(emojiPickerFor === b.id ? null : b.id)
                                }
                                title="Emoji tanlash"
                                className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-lg flex items-center justify-center shrink-0"
                              >
                                {b.emoji || '😀'}
                              </button>
                              <input
                                type="text"
                                value={b.label}
                                maxLength={40}
                                onChange={(e) => updateButton(r.id, b.id, { label: e.target.value })}
                                placeholder="Tugma matni"
                                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <select
                                value={b.action}
                                onChange={(e) => {
                                  const nextAction = e.target.value as ButtonAction;
                                  updateButton(r.id, b.id, {
                                    action: nextAction,
                                    target: nextAction === 'node' ? startNodeId : b.target,
                                  });
                                }}
                                className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                              >
                                {ACTION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-3">
                              {b.action === 'node' ? (
                                <select
                                  value={b.target}
                                  onChange={(e) =>
                                    updateButton(r.id, b.id, { target: e.target.value })
                                  }
                                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                                >
                                  {nodes.map((n) => (
                                    <option key={n.id} value={n.id}>
                                      {n.title}
                                    </option>
                                  ))}
                                </select>
                              ) : b.action === 'url' || b.action === 'message' || b.action === 'phone' || b.action === 'location' ? (
                                <input
                                  type="text"
                                  value={b.target}
                                  maxLength={240}
                                  onChange={(e) =>
                                    updateButton(r.id, b.id, { target: e.target.value })
                                  }
                                  placeholder={b.action === 'url' ? 'https://...' : 'Javob matni'}
                                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                                />
                              ) : (
                                <div className="px-2.5 py-2 text-xs text-slate-400">
                                  Avtomatik
                                </div>
                              )}
                            </div>

                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => deleteButton(r.id, b.id)}
                                aria-label="Tugmani o‘chirish"
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {emojiPickerFor === b.id && (
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] grid grid-cols-10 gap-1">
                              {BOT_EMOJIS.map((em, idx) => (
                                <button
                                  key={`${em}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    updateButton(r.id, b.id, { emoji: em });
                                    setEmojiPickerFor(null);
                                  }}
                                  className="h-8 rounded-lg hover:bg-slate-200/80 dark:hover:bg-white/[0.08] text-base flex items-center justify-center"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TRIGGERS TAB */}
      {subTab === 'triggers' && (
        <div className="ft-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Kalit so‘zlarga avto-javob
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mijoz chatda ushbu so‘zlarni yozsa, bot avtomatik javob qaytaradi.
              </p>
            </div>
            <button
              type="button"
              disabled={triggers.length >= LIMITS.MAX_TRIGGERS}
              onClick={() =>
                onChangeTriggers([
                  ...triggers,
                  {
                    id: generateSafeId('t'),
                    keywords: 'manzil, qayerda',
                    response: 'Bizning manzilimiz: Toshkent shahri, Markaz.',
                    targetNodeId: '',
                    enabled: true,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-medium disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Qoida qo‘shish
            </button>
          </div>

          {triggers.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Hozircha avto-javob qoidalari yo‘q.
            </p>
          ) : (
            <div className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.08]">
              {triggers.map((t) => (
                <div key={t.id} className="py-4 first:pt-1 last:pb-0 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Kalit so‘zlar (vergul bilan)
                      </label>
                      <input
                        type="text"
                        value={t.keywords}
                        onChange={(e) =>
                          onChangeTriggers(
                            triggers.map((x) =>
                              x.id === t.id ? { ...x, keywords: e.target.value } : x,
                            ),
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Ekran ochish (ixtiyoriy)
                      </label>
                      <select
                        value={t.targetNodeId}
                        onChange={(e) =>
                          onChangeTriggers(
                            triggers.map((x) =>
                              x.id === t.id ? { ...x, targetNodeId: e.target.value } : x,
                            ),
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                      >
                        <option value="">Faqat matn yuborish</option>
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <textarea
                      rows={2}
                      value={t.response}
                      onChange={(e) =>
                        onChangeTriggers(
                          triggers.map((x) =>
                            x.id === t.id ? { ...x, response: e.target.value } : x,
                          ),
                        )
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeTriggers(triggers.filter((x) => x.id !== t.id))}
                      aria-label="Qoidani o‘chirish"
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* COMMANDS TAB */}
      {subTab === 'commands' && (
        <div className="ft-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Bot buyruqlari menyusi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Telegram chatining chap burchagidagi "/" menyusi.
              </p>
            </div>
            <button
              type="button"
              disabled={commands.length >= LIMITS.MAX_COMMANDS}
              onClick={() =>
                onChangeCommands([
                  ...commands,
                  { command: 'menu', description: 'Asosiy menyu', targetNodeId: startNodeId },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-medium disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Buyruq qo‘shish
            </button>
          </div>
          <div className="space-y-2.5">
            {commands.map((c, idx) => (
              <div key={`${c.command}-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-3 flex items-center px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08]">
                  <span className="text-slate-400 font-mono text-sm mr-1">/</span>
                  <input
                    type="text"
                    value={c.command}
                    disabled={c.command === 'start'}
                    onChange={(e) =>
                      onChangeCommands(
                        commands.map((x, i) =>
                          i === idx
                            ? { ...x, command: e.target.value.replace(/[^a-z0-9_]/gi, '').toLowerCase() }
                            : x,
                        ),
                      )
                    }
                    className="w-full bg-transparent text-sm font-mono outline-none disabled:opacity-60"
                  />
                </div>
                <input
                  type="text"
                  value={c.description}
                  onChange={(e) =>
                    onChangeCommands(
                      commands.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                    )
                  }
                  placeholder="Tavsif"
                  className="sm:col-span-5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-sm outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                />
                <select
                  value={c.targetNodeId}
                  onChange={(e) =>
                    onChangeCommands(
                      commands.map((x, i) =>
                        i === idx ? { ...x, targetNodeId: e.target.value } : x,
                      ),
                    )
                  }
                  className="sm:col-span-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080E18] border border-slate-900/[0.08] dark:border-white/[0.08] text-xs outline-none focus:border-[#0284C7] dark:focus:border-sky-400"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
                <div className="sm:col-span-1 flex justify-end">
                  {c.command !== 'start' && (
                    <button
                      type="button"
                      onClick={() => onChangeCommands(commands.filter((_, i) => i !== idx))}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
