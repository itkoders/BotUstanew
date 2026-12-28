import { BOT_TEMPLATES } from '../src/data/templates';
import { LIMITS } from '../src/types/bot';

const errors: string[] = [];
const templateIds = new Set<string>();
const usernames = new Set<string>();

for (const template of BOT_TEMPLATES) {
  const prefix = `[${template.id || template.name}]`;
  if (!template.id || templateIds.has(template.id)) errors.push(`${prefix} template ID bo‘sh yoki takrorlangan.`);
  templateIds.add(template.id);

  if (!LIMITS.USERNAME_PATTERN.test(template.defaultUsername)) {
    errors.push(`${prefix} defaultUsername noto‘g‘ri: ${template.defaultUsername}`);
  }
  if (usernames.has(template.defaultUsername)) errors.push(`${prefix} username takrorlangan: ${template.defaultUsername}`);
  usernames.add(template.defaultUsername);

  const nodeIds = new Set<string>();
  if (template.nodes.length === 0) errors.push(`${prefix} ekranlar ro‘yxati bo‘sh.`);
  if (template.nodes.length > LIMITS.MAX_NODES) errors.push(`${prefix} ekranlar soni limitdan oshgan.`);

  for (const node of template.nodes) {
    if (!node.id || nodeIds.has(node.id)) errors.push(`${prefix} ekran ID bo‘sh yoki takrorlangan: ${node.id}`);
    nodeIds.add(node.id);
    if (!node.title.trim() || !node.text.trim()) errors.push(`${prefix} "${node.id}" ekrani sarlavha yoki matnsiz.`);
    if (!Array.isArray(node.rows)) errors.push(`${prefix} "${node.id}" tugma qatorlari noto‘g‘ri.`);
    for (const row of node.rows || []) {
      if (!row.buttons.length) errors.push(`${prefix} "${node.id}" bo‘sh tugma qatoriga ega.`);
      if (row.buttons.length > 8) errors.push(`${prefix} "${node.id}" qatorida 8 tadan ortiq tugma bor.`);
      for (const button of row.buttons) {
        if (!button.id || !button.label.trim()) errors.push(`${prefix} "${node.id}" tugmasi ID yoki nomga ega emas.`);
        if (button.action === 'node' && !template.nodes.some((target) => target.id === button.target)) {
          errors.push(`${prefix} "${node.id}" tugmasi mavjud bo‘lmagan "${button.target}" ekraniga olib boradi.`);
        }
        if (button.action === 'url') {
          try {
            const url = new URL(button.target);
            if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
          } catch {
            errors.push(`${prefix} "${node.id}" tugmasida URL noto‘g‘ri: ${button.target}`);
          }
        }
      }
    }
  }

  if (!nodeIds.has(template.startNodeId)) errors.push(`${prefix} startNodeId mavjud emas: ${template.startNodeId}`);

  for (const command of template.commands) {
    if (!/^[a-z0-9_]{1,32}$/i.test(command.command)) errors.push(`${prefix} buyruq nomi noto‘g‘ri: /${command.command}`);
    if (!nodeIds.has(command.targetNodeId)) errors.push(`${prefix} /${command.command} mavjud bo‘lmagan ekranga yo‘naltirilgan.`);
  }

  for (const trigger of template.triggers) {
    if (!trigger.keywords.trim()) errors.push(`${prefix} trigger kalit so‘zsiz.`);
    if (trigger.targetNodeId && !nodeIds.has(trigger.targetNodeId)) {
      errors.push(`${prefix} trigger mavjud bo‘lmagan "${trigger.targetNodeId}" ekraniga yo‘naltirilgan.`);
    }
  }

  const movieCodes = new Set<string>();
  for (const item of template.sampleItems) {
    if (!item.name.trim() || !item.category.trim()) errors.push(`${prefix} katalog elementi nom yoki kategoriyasiz.`);
    if (!Number.isFinite(item.price) || item.price < 0) errors.push(`${prefix} "${item.name}" narxi noto‘g‘ri.`);
    if (item.oldPrice !== undefined && (!Number.isFinite(item.oldPrice) || item.oldPrice < 0)) {
      errors.push(`${prefix} "${item.name}" eski narxi noto‘g‘ri.`);
    }
    if (item.mediaType === 'movie' && !item.movieCode?.trim()) {
      errors.push(`${prefix} "${item.name}" kino elementi kodga ega emas.`);
    }
    if (item.movieCode) {
      if (!/^[a-zA-Z0-9_-]{1,24}$/.test(item.movieCode)) errors.push(`${prefix} "${item.name}" kino kodi noto‘g‘ri.`);
      if (movieCodes.has(item.movieCode)) errors.push(`${prefix} kino kodi takrorlangan: ${item.movieCode}`);
      movieCodes.add(item.movieCode);
    }
  }
}

if (errors.length) {
  console.error(`Template tekshiruvi: ${errors.length} ta muammo topildi.`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Template tekshiruvi muvaffaqiyatli: ${BOT_TEMPLATES.length} ta shablon, barcha ekran yo‘nalishlari va kataloglar tekshirildi.`);
}
