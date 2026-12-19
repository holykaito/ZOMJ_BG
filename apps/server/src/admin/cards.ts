import express, { type Request, type Response, type Router } from 'express';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { CARD_BY_ID, CARD_DEFINITIONS, CHARACTERS, CHARACTER_BY_ID, type CardDefinition } from '@zomj/game-core';
import { clean, exportCsv, exportJson, mergedCard, planImport, validateCardPatch, type CardOverride, type Manifest, type Row } from './core';
export { parseCsv, planImport, type CardOverride, type ImportResult } from './core';
import { ImageError, MAX_IMAGE_BYTES, inspectImage } from './image';

export class CardAssets {
  readonly dir: string;
  private manifest: Manifest = {};
  private valid: (id: string) => boolean;
  private prefix: string;
  constructor(dir: string, valid: (id: string) => boolean = (id) => CARD_BY_ID.has(id), urlPrefix = '/card-art') {
    this.dir = dir;
    this.valid = valid;
    this.prefix = urlPrefix;
    mkdirSync(dir, { recursive: true });
    const f = resolve(dir, 'manifest.json');
    if (existsSync(f)) {
      try {
        const raw = JSON.parse(readFileSync(f, 'utf8')) as Manifest;
        for (const [id, o] of Object.entries(raw)) if (this.valid(id) && o && typeof o === 'object') this.manifest[id] = o;
      } catch {
        console.warn('[zomj] manifest card-art hỏng, bỏ qua');
      }
    }
  }
  all() { return this.manifest; }
  get(id: string) { return this.manifest[id]; }
  private save() {
    const tmp = resolve(this.dir, 'manifest.json.tmp');
    writeFileSync(tmp, JSON.stringify(this.manifest, null, 2));
    renameSync(tmp, resolve(this.dir, 'manifest.json'));
  }
  patch(id: string, p: Partial<CardOverride>) {
    this.manifest[id] = { ...this.manifest[id], ...p, updatedAt: new Date().toISOString() };
    this.save();
  }
  setImage(id: string, buf: Buffer, ext: string) {
    const prev = this.manifest[id]?.assetId;
    const assetId = `${id}-${randomBytes(4).toString('hex')}`;
    const file = `${assetId}.${ext}`; // tên do server sinh: không dùng tên file client gửi
    writeFileSync(resolve(this.dir, file), buf);
    this.patch(id, { assetId, imageUrl: `${this.prefix}/${file}` });
    if (prev) this.removeFiles(prev);
  }
  restoreImage(id: string) {
    const m = this.manifest[id];
    if (!m?.assetId) return;
    this.removeFiles(m.assetId);
    delete m.assetId;
    delete m.imageUrl;
    this.save();
  }
  private removeFiles(assetId: string) {
    for (const ext of ['png', 'jpg', 'webp']) rmSync(resolve(this.dir, `${assetId}.${ext}`), { force: true });
  }
}

export interface AdminDeps {
  assets: CardAssets;
  /** Ảnh quân cờ nhân vật (ghi đè ảnh mặc định assets/pawns). */
  pawns: CardAssets;
  /** true nếu có phòng đang chơi (khóa chỉnh config). */
  gameRunning: () => boolean;
  token?: string;
}

const isLoopback = (a: string | undefined) => !!a && (a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1');

export function cardAdminRouter(d: AdminDeps): Router {
  const r = express.Router();
  const merged = (def: CardDefinition) => mergedCard(def, d.assets.get(def.id));

  // Công khai (chỉ cosmetic) — client gộp vào bản định nghĩa.
  r.get('/cards/overrides', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(d.assets.all());
  });

  const guard = (req: Request, res: Response, next: () => void) => {
    // Sau tunnel/proxy mọi kết nối đều từ loopback → coi là từ xa nếu có header chuyển tiếp.
    const proxied = !!(req.header('x-forwarded-for') || req.header('cf-connecting-ip') || req.header('cf-ray'));
    const okAddr = isLoopback(req.socket.remoteAddress) && !proxied;
    const okToken = !!d.token && req.header('x-admin-token') === d.token;
    if (!okAddr && !okToken) return void res.status(403).json({ ok: false, message: 'Chỉ host (localhost) mới dùng được trang quản lý thẻ' });
    if (req.method !== 'GET' && req.header('x-requested-with') !== 'zomj-admin') return void res.status(403).json({ ok: false, message: 'Thiếu header xác thực' });
    const origin = req.header('origin');
    if (origin && req.header('host') && new URL(origin).host !== req.header('host')) return void res.status(403).json({ ok: false, message: 'Origin không hợp lệ' });
    next();
  };
  const unlocked = (_req: Request, res: Response, next: () => void) => (d.gameRunning() ? void res.status(423).json({ ok: false, message: 'Đang có trận chạy: không chỉnh cấu hình thẻ giữa trận' }) : next());
  const knownId = (req: Request, res: Response) => {
    const id = String(req.params.id);
    if (!/^[a-z0-9-]+$/.test(id) || !CARD_BY_ID.has(id)) { res.status(404).json({ ok: false, message: 'Không có thẻ này' }); return null; }
    return id;
  };

  r.get('/pawns/overrides', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(d.pawns.all());
  });
  r.use('/admin', guard);
  r.get('/admin/pawns', (_req, res) => res.json({ ok: true, pawns: CHARACTERS.map((c) => ({ ...c, imageUrl: d.pawns.get(c.id)?.imageUrl ?? (c.image ? `/${c.image}` : null), hasCustomImage: !!d.pawns.get(c.id)?.imageUrl })) }));
  const pawnId = (req: Request, res: Response) => {
    const id = String(req.params.id);
    if (!CHARACTER_BY_ID.has(id)) { res.status(404).json({ ok: false, message: 'Không có nhân vật này' }); return null; }
    return id;
  };
  r.put('/admin/pawns/:id/image', express.raw({ type: () => true, limit: MAX_IMAGE_BYTES + 1 }), (req, res) => {
    const id = pawnId(req, res); if (!id) return;
    try {
      const info = inspectImage(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
      d.pawns.setImage(id, req.body as Buffer, info.ext);
      res.json({ ok: true, width: info.width, height: info.height, imageUrl: d.pawns.get(id)!.imageUrl });
    } catch (e) {
      if (e instanceof ImageError) return void res.status(400).json({ ok: false, message: e.message });
      throw e;
    }
  });
  r.delete('/admin/pawns/:id/image', (req, res) => {
    const id = pawnId(req, res); if (!id) return;
    d.pawns.restoreImage(id);
    res.json({ ok: true });
  });
  r.get('/admin/cards', (_req, res) => res.json({ ok: true, locked: d.gameRunning(), cards: CARD_DEFINITIONS.map(merged) }));

  r.patch('/admin/cards/:id', unlocked, express.json({ limit: '16kb' }), (req, res) => {
    const id = knownId(req, res); if (!id) return;
    const v = validateCardPatch((req.body ?? {}) as Row);
    if ('error' in v) return void res.status(400).json({ ok: false, message: v.error });
    const p = v.patch;
    d.assets.patch(id, p);
    res.json({ ok: true, card: merged(CARD_BY_ID.get(id)!) });
  });

  r.put('/admin/cards/:id/image', express.raw({ type: () => true, limit: MAX_IMAGE_BYTES + 1 }), (req, res) => {
    const id = knownId(req, res); if (!id) return;
    try {
      const info = inspectImage(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
      d.assets.setImage(id, req.body as Buffer, info.ext);
      res.json({ ok: true, width: info.width, height: info.height, card: merged(CARD_BY_ID.get(id)!) });
    } catch (e) {
      if (e instanceof ImageError) return void res.status(400).json({ ok: false, message: e.message });
      throw e;
    }
  });

  r.delete('/admin/cards/:id/image', (req, res) => {
    const id = knownId(req, res); if (!id) return;
    d.assets.restoreImage(id);
    res.json({ ok: true, card: merged(CARD_BY_ID.get(id)!) });
  });

  r.get('/admin/export', (req, res) => {
    const rows = CARD_DEFINITIONS.map(merged);
    if (req.query.format === 'csv') {
      return void res.send(exportCsv(rows));
    }
    res.setHeader('Content-Disposition', 'attachment; filename="cards.json"');
    res.json(exportJson(rows));
  });

  r.post('/admin/import/preview', express.json({ limit: '1mb' }), (req, res) => {
    const { format, text } = (req.body ?? {}) as { format?: string; text?: string };
    if ((format !== 'json' && format !== 'csv') || typeof text !== 'string') return void res.status(400).json({ ok: false, message: 'Thiếu format/text' });
    res.json({ ok: true, locked: d.gameRunning(), ...planImport(format, text, d.assets) });
  });
  r.post('/admin/import/commit', unlocked, express.json({ limit: '1mb' }), (req, res) => {
    const { format, text } = (req.body ?? {}) as { format?: string; text?: string };
    if ((format !== 'json' && format !== 'csv') || typeof text !== 'string') return void res.status(400).json({ ok: false, message: 'Thiếu format/text' });
    const plan = planImport(format, text, d.assets); // tính lại phía server, không tin client
    for (const row of plan.rows) d.assets.patch(row.id, row.patch);
    res.json({ ok: true, applied: plan.rows.length, errors: plan.errors, warnings: plan.warnings });
  });
  return r;
}
