import { CARD_BY_ID, ElementSchema, RaritySchema, effectStatus, type CardDefinition } from '@zomj/game-core';

/**
 * Phần thuần (không phụ thuộc Node/Express) của trang admin thẻ — dùng chung cho
 * server Node (`cards.ts`) và Cloudflare Worker (`cloudflare/src/AdminStore.ts`).
 */
/** Phần "cosmetic" được chỉnh khi không có trận: không đổi luật (chiến lực/hạng/hệ/effectKey bị khóa). */
export interface CardOverride {
  displayName?: string;
  effectText?: string;
  roles?: string[];
  alt?: string;
  assetId?: string;
  imageUrl?: string;
  updatedAt?: string;
}
export type Manifest = Record<string, CardOverride>;

export const LOCKED = ['rarity', 'elements', 'basePower', 'effectKey'] as const;
export const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, max) : undefined);

// ---------- CSV / diff ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}
export const csvCell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export type Row = Record<string, unknown>;
export interface ImportResult {
  rows: { id: string; changes: { field: string; from: string; to: string }[]; patch: Partial<CardOverride> }[];
  errors: { line: number; id: string | null; message: string }[];
  warnings: string[];
}

export function planImport(format: 'json' | 'csv', text: string, assets: { get(id: string): CardOverride | undefined }): ImportResult {
  const out: ImportResult = { rows: [], errors: [], warnings: [] };
  let items: Row[];
  try {
    if (format === 'json') {
      const j = JSON.parse(text);
      if (!Array.isArray(j)) throw new Error('JSON phải là mảng thẻ');
      items = j as Row[];
    } else {
      const [head, ...rest] = parseCsv(text);
      if (!head) throw new Error('CSV rỗng');
      const keys = head.map((h) => h.trim());
      items = rest.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
    }
  } catch (e) {
    out.errors.push({ line: 0, id: null, message: `Không đọc được file: ${(e as Error).message}` });
    return out;
  }
  if (items.length > 500) { out.errors.push({ line: 0, id: null, message: 'Tối đa 500 dòng mỗi lần import' }); return out; }
  const seen = new Set<string>();
  items.forEach((it, idx) => {
    const line = idx + 1;
    const id = typeof it?.id === 'string' ? it.id.trim() : null;
    const err = (message: string) => out.errors.push({ line, id, message });
    if (!id) return err('Thiếu id');
    if (seen.has(id)) return err('id trùng trong file');
    seen.add(id);
    const def = CARD_BY_ID.get(id);
    if (!def) return err('id không tồn tại (import không thêm thẻ mới)');
    if (it.rarity !== undefined && it.rarity !== '' && !RaritySchema.safeParse(it.rarity).success) return err(`Độ hiếm không hợp lệ: ${String(it.rarity)}`);
    const els = Array.isArray(it.elements) ? (it.elements as unknown[]) : typeof it.elements === 'string' && it.elements ? it.elements.split('|') : null;
    if (els && !els.every((e) => ElementSchema.safeParse(e).success)) return err(`Hệ không hợp lệ: ${els.join('|')}`);
    for (const f of LOCKED) {
      if (it[f] === undefined || it[f] === '') continue;
      const a = f === 'elements' ? (els ?? []).join('|') : String(it[f]);
      const b = f === 'elements' ? def.elements.join('|') : String(def[f]);
      if (a !== b) out.warnings.push(`${id}: "${f}" bị khóa (${b}) — giá trị import bị bỏ qua`);
    }
    const patch: Partial<CardOverride> = {};
    const changes: ImportResult['rows'][number]['changes'] = [];
    const cur = { ...def, ...assets.get(id) } as CardDefinition & CardOverride;
    const dn = clean(it.displayName, 60);
    if (dn !== undefined && dn !== '' && dn !== cur.displayName) { patch.displayName = dn; changes.push({ field: 'displayName', from: cur.displayName, to: dn }); }
    const et = clean(it.effectText, 400);
    if (et !== undefined && et !== '' && et !== cur.effectText) { patch.effectText = et; changes.push({ field: 'effectText', from: cur.effectText, to: et }); }
    const rl = Array.isArray(it.roles) ? (it.roles as unknown[]).map((x) => clean(x, 30) ?? '') : typeof it.roles === 'string' && it.roles ? it.roles.split('|').map((x) => clean(x, 30) ?? '') : null;
    if (rl && rl.every(Boolean) && rl.length <= 6 && rl.join('|') !== cur.roles.join('|')) { patch.roles = rl; changes.push({ field: 'roles', from: cur.roles.join('|'), to: rl.join('|') }); }
    const al = clean(it.alt, 120);
    if (al !== undefined && al !== '' && al !== (assets.get(id)?.alt ?? '')) { patch.alt = al; changes.push({ field: 'alt', from: assets.get(id)?.alt ?? '', to: al }); }
    if (changes.length) out.rows.push({ id, changes, patch });
  });
  return out;
}


export const mergedCard = (def: CardDefinition, o: CardOverride | undefined) => ({ ...def, ...o, imageUrl: o?.imageUrl ?? def.imageUrl, hasCustomImage: !!o?.imageUrl, effectStatus: effectStatus(def.effectKey) });

export const CSV_HEAD = ['id', 'displayName', 'rarity', 'elements', 'basePower', 'effectKey', 'roles', 'effectText', 'alt'];
export function exportCsv(rows: ReturnType<typeof mergedCard>[]) {
  const body = rows.map((c) => [c.id, c.displayName, c.rarity, c.elements.join('|'), String(c.basePower), c.effectKey, c.roles.join('|'), c.effectText, (c as CardOverride).alt ?? ''].map(csvCell).join(','));
  return '\ufeff' + [CSV_HEAD.join(','), ...body].join('\n');
}
export const exportJson = (rows: ReturnType<typeof mergedCard>[]) => rows.map(({ hasCustomImage: _h, effectStatus: _e, ...c }) => c);

/** Kiểm tra body PATCH thẻ: chỉ trường cosmetic. */
export function validateCardPatch(b: Row): { patch: Partial<CardOverride> } | { error: string } {
  const allowed = new Set(['displayName', 'effectText', 'roles', 'alt']);
  const bad = Object.keys(b).filter((k) => !allowed.has(k));
  if (bad.length) return { error: `Trường không được phép chỉnh: ${bad.join(', ')} (chiến lực/hạng/hệ/effectKey bị khóa)` };
  const p: Partial<CardOverride> = {};
  if (b.displayName !== undefined) { const v = clean(b.displayName, 60); if (!v) return { error: 'Tên không được rỗng' }; p.displayName = v; }
  if (b.effectText !== undefined) { const v = clean(b.effectText, 400); if (v === undefined) return { error: 'effectText không hợp lệ' }; p.effectText = v; }
  if (b.alt !== undefined) p.alt = clean(b.alt, 120) ?? '';
  if (b.roles !== undefined) {
    if (!Array.isArray(b.roles) || b.roles.length > 6) return { error: 'roles tối đa 6 mục' };
    p.roles = b.roles.map((x) => clean(x, 30) ?? '').filter(Boolean);
  }
  return { patch: p };
}

export const isCardId = (id: string) => /^[a-z0-9-]+$/.test(id) && CARD_BY_ID.has(id);
