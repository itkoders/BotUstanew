import type {
  BotButton,
  BotButtonRow,
  BotCommand,
  BotNode,
  BotTrigger,
  ButtonAction,
  KeyboardType,
} from '../types/bot';

let seq = 1;
const nid = (p: string) => `${p}_${seq++}`;

export function btn(
  emoji: string,
  label: string,
  action: ButtonAction,
  target: string,
): BotButton {
  return { id: nid('b'), emoji, label, action, target };
}

export function row(...buttons: BotButton[]): BotButtonRow {
  return { id: nid('r'), buttons };
}

export function node(
  id: string,
  title: string,
  text: string,
  rows: BotButtonRow[],
  keyboardType: KeyboardType = 'inline',
): BotNode {
  return { id, title, text, keyboardType, rows };
}

export function cmd(command: string, description: string, targetNodeId: string): BotCommand {
  return { command, description, targetNodeId };
}

export function trig(keywords: string, response: string, targetNodeId = ''): BotTrigger {
  return { id: nid('t'), keywords, response, targetNodeId, enabled: true };
}

export const backRow = (target = 'start', label = 'Asosiy menyu') =>
  row(btn('⬅️', label, 'node', target));
