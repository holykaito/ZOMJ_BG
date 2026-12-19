import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'node:buffer';
import { CARD_BY_ID, CARD_DEFINITIONS, CHARACTERS, CHARACTER_BY_ID } from '@zomj/game-core';
import { exportCsv, exportJson, mergedCard, planImport, validateCardPatch, isCardId, type CardOverride, type Manifest, type Row } from '../../apps/server/src/admin/core';
import { ImageError, MAX_IMAGE_BYTES, inspectImage } from '../../apps/server/src/admin/image';
import { json, type Env } from './env';

type Kind = 'card' | 'pawn';
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

/** So sánh chuỗi không lộ thời gian. */
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Trang quản lý thẻ trên Cloudflare: một Durable Object duy nhất ("admin") giữ manifest cosmetic
 * và ảnh upload trong SQLite (ảnh ≤ 5 MB < giới hạn 8 MB/dòng). Cùng API với bản Node (`apps/server/src/admin/cards.ts`).
 * Khác bản Node: bảo vệ bằng ADMIN_TOKEN (bắt buộc), và không khóa khi đang có trận (các phòng nằm ở object khác;
 * dữ liệu chỉnh ở đây chỉ là tên/mô tả/ảnh, không đổi luật).
 */
export class AdminStore extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS overrides (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL)');
  }

  private all(kind: Kind): Manifest {
    const out: Manifest = {};
    for (const r of this.sql.exec<{ id: string; data: string }>('SELECT id, data FROM overrides WHERE kind = ?', kind)) out[r.id] = JSON.parse(r.data);
    return out;
  }
  private get(kind: Kind, id: string): CardOverride | undefined {
    const r = this.sql.exec<{ data: string }>('SELECT data FROM overrides WHERE kind = ? AND id = ?', kind, id).toArray()[0];
    return r ? JSON.parse(r.data) : undefined;
  }
  private put(kind: Kind, id: string, o: CardOverride) {
    this.sql.exec('INSERT INTO overrides (kind, id, data) VALUES (?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data', kind, id, JSON.stringify(o));
  }
  private patch(kind: Kind, id: string, p: Partial<CardOverride>) {
    this.put(kind, id, { ...this.get(kind, id), ...p, updatedAt: new Date().toISOString() });
  }
  private setImage(kind: Kind, id: string, buf: Uint8Array, ext: string) {
    const prev = this.get(kind, id)?.assetId;
    const assetId = `${id}-${crypto.randomUUID().slice(0, 8)}`;
    const file = `${kind === 'pawn' ? 'pawns/' : ''}${assetId}.${ext}`;
    this.sql.exec('INSERT INTO files (name, mime, data) VALUES (?, ?, ?)', file, MIME[ext], buf);
    this.patch(kind, id, { assetId, imageUrl: `/card-art/${file}` });
    if (prev) this.removeFiles(kind, prev);
  }
  private restoreImage(kind: Kind, id: string) {
    const m = this.get(kind, id);
    if (!m?.assetId) return;
    this.removeFiles(kind, m.assetId);
    delete m.assetId;
    delete m.imageUrl;
    this.put(kind, id, m);
  }
  private removeFiles(kind: Kind, assetId: string) {
    const prefix = kind === 'pawn' ? 'pawns/' : '';
    for (const ext of Object.keys(MIME)) this.sql.exec('DELETE FROM files WHERE name = ?', `${prefix}${assetId}.${ext}`);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    const m = req.method;

    // Ảnh đã upload (tên do server sinh, ngẫu nhiên → cache lâu được).
    if (path.startsWith('/card-art/') && (m === 'GET' || m === 'HEAD')) {
      const name = decodeURIComponent(path.slice('/card-art/'.length));
      const r = this.sql.exec<{ mime: string; data: ArrayBuffer }>('SELECT mime, data FROM files WHERE name = ?', name).toArray()[0];
      if (!r) return new Response('Not found', { status: 404 });
      return new Response(m === 'HEAD' ? null : r.data, {
        headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'", 'x-content-type-options': 'nosniff' },
      });
    }
    // Công khai (chỉ cosmetic) — client gộp vào bản định nghĩa.
    if (path === '/api/cards/overrides' && m === 'GET') return json(this.all('card'), 200, { 'cache-control': 'no-cache' });
    if (path === '/api/pawns/overrides' && m === 'GET') return json(this.all('pawn'), 200, { 'cache-control': 'no-cache' });
    if (!path.startsWith('/api/admin/')) return json({ ok: false, message: 'Không tìm thấy' }, 404);

    // ---- bảo vệ ----
    const token = this.env.ADMIN_TOKEN;
    if (!token) return json({ ok: false, message: 'Trang quản lý đang tắt: đặt ADMIN_TOKEN bằng `npx wrangler secret put ADMIN_TOKEN`' }, 403);
    if (!safeEqual(req.headers.get('x-admin-token') ?? '', token)) return json({ ok: false, message: 'Sai mã quản trị (ADMIN_TOKEN)' }, 403);
    if (m !== 'GET' && req.headers.get('x-requested-with') !== 'zomj-admin') return json({ ok: false, message: 'Thiếu header xác thực' }, 403);
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== url.host) return json({ ok: false, message: 'Origin không hợp lệ' }, 403);

    const merged = (id: string) => mergedCard(CARD_BY_ID.get(id)!, this.get('card', id));
    const sub = path.slice('/api/admin'.length);
    let mm: RegExpExecArray | null;

    if (sub === '/pawns' && m === 'GET') {
      const ov = this.all('pawn');
      return json({ ok: true, pawns: CHARACTERS.map((c) => ({ ...c, imageUrl: ov[c.id]?.imageUrl ?? (c.image ? `/${c.image}` : null), hasCustomImage: !!ov[c.id]?.imageUrl })) });
    }
    if ((mm = /^\/pawns\/([^/]+)\/image$/.exec(sub))) {
      const id = mm[1];
      if (!CHARACTER_BY_ID.has(id)) return json({ ok: false, message: 'Không có nhân vật này' }, 404);
      if (m === 'DELETE') {
        this.restoreImage('pawn', id);
        return json({ ok: true });
      }
      if (m === 'PUT') {
        const r = await this.readImage(req);
        if ('error' in r) return json({ ok: false, message: r.error }, 400);
        this.setImage('pawn', id, r.buf, r.info.ext);
        return json({ ok: true, width: r.info.width, height: r.info.height, imageUrl: this.get('pawn', id)!.imageUrl });
      }
    }
    if (sub === '/cards' && m === 'GET') return json({ ok: true, locked: false, cards: CARD_DEFINITIONS.map((d) => merged(d.id)) });
    if ((mm = /^\/cards\/([^/]+)(\/image)?$/.exec(sub))) {
      const id = mm[1];
      if (!isCardId(id)) return json({ ok: false, message: 'Không có thẻ này' }, 404);
      if (!mm[2] && m === 'PATCH') {
        const body = (await this.readJson(req, 16 * 1024)) as Row | null;
        if (!body) return json({ ok: false, message: 'Dữ liệu không hợp lệ' }, 400);
        const v = validateCardPatch(body);
        if ('error' in v) return json({ ok: false, message: v.error }, 400);
        this.patch('card', id, v.patch);
        return json({ ok: true, card: merged(id) });
      }
      if (mm[2] && m === 'PUT') {
        const r = await this.readImage(req);
        if ('error' in r) return json({ ok: false, message: r.error }, 400);
        this.setImage('card', id, r.buf, r.info.ext);
        return json({ ok: true, width: r.info.width, height: r.info.height, card: merged(id) });
      }
      if (mm[2] && m === 'DELETE') {
        this.restoreImage('card', id);
        return json({ ok: true, card: merged(id) });
      }
    }
    if (sub === '/export' && m === 'GET') {
      const rows = CARD_DEFINITIONS.map((d) => merged(d.id));
      if (url.searchParams.get('format') === 'csv')
        return new Response(exportCsv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="cards.csv"' } });
      return json(exportJson(rows), 200, { 'content-disposition': 'attachment; filename="cards.json"' });
    }
    if ((sub === '/import/preview' || sub === '/import/commit') && m === 'POST') {
      const { format, text } = ((await this.readJson(req, 1024 * 1024)) ?? {}) as { format?: string; text?: string };
      if ((format !== 'json' && format !== 'csv') || typeof text !== 'string') return json({ ok: false, message: 'Thiếu format/text' }, 400);
      const plan = planImport(format, text, { get: (id) => this.get('card', id) }); // tính lại phía server, không tin client
      if (sub === '/import/preview') return json({ ok: true, locked: false, ...plan });
      for (const row of plan.rows) this.patch('card', row.id, row.patch);
      return json({ ok: true, applied: plan.rows.length, errors: plan.errors, warnings: plan.warnings });
    }
    return json({ ok: false, message: 'Không tìm thấy' }, 404);
  }

  private async readJson(req: Request, limit: number): Promise<unknown> {
    const text = await req.text();
    if (text.length > limit) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  private async readImage(req: Request): Promise<{ buf: Uint8Array; info: ReturnType<typeof inspectImage> } | { error: string }> {
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > MAX_IMAGE_BYTES + 1) return { error: 'Ảnh vượt quá 5 MB' };
    const buf = Buffer.from(await req.arrayBuffer());
    try {
      return { buf: new Uint8Array(buf), info: inspectImage(buf) };
    } catch (e) {
      if (e instanceof ImageError) return { error: e.message };
      throw e;
    }
  }
}
