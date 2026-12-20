import { afterEach, describe, expect, it } from 'vitest';
import { CARD_DEFINITIONS } from '@zomj/game-core';
import { parseCsv, planImport, CardAssets } from '../../apps/server/src/admin/cards';
import { ImageError, inspectImage } from '../../apps/server/src/admin/image';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestClient, setupRoom, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => { for (const c of cleanup.reverse()) await c(); cleanup = []; });
const H = { 'x-requested-with': 'zomj-admin' };

/** PNG 1x1 hợp lệ tối thiểu (IHDR đúng kích thước đặt). */
function png(w: number, h: number) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
const id0 = CARD_DEFINITIONS[0].id;

describe('M5 — kiểm tra ảnh', () => {
  it('nhận PNG hợp lệ, đọc đúng kích thước', () => { expect(inspectImage(png(400, 600))).toMatchObject({ kind: 'png', width: 400, height: 600 }); });
  it('từ chối SVG, HTML, file rỗng/quá nhỏ', () => {
    for (const t of ['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', '<html><script>alert(1)</script></html>', 'GIF89a............']) expect(() => inspectImage(Buffer.from(t))).toThrow(ImageError);
    expect(() => inspectImage(Buffer.alloc(3))).toThrow(ImageError);
  });
  it('từ chối cạnh >2048px và file >5MB; đuôi/MIME giả không đánh lừa', () => {
    expect(() => inspectImage(png(2049, 100))).toThrow(/2048/);
    expect(() => inspectImage(Buffer.concat([png(10, 10), Buffer.alloc(5 * 1024 * 1024)]))).toThrow(/5 MB/);
    expect(() => inspectImage(Buffer.from('MZ' + 'x'.repeat(40)))).toThrow(ImageError);
  });
});

describe('M5 — import CSV/JSON', () => {
  const assets = () => new CardAssets(mkdtempSync(join(tmpdir(), 'zomj-t-')));
  it('CSV có dấu ngoặc kép/dấu phẩy', () => { expect(parseCsv('a,b\n"x,1","y ""q"""\n')).toEqual([['a', 'b'], ['x,1', 'y "q"']]); });
  it('diff tên mới, bỏ qua trường bị khóa, từ chối id lạ/trùng/độ hiếm sai/hệ sai', () => {
    const j = JSON.stringify([
      { id: id0, displayName: 'Tên mới', basePower: 99 },
      { id: id0, displayName: 'Trùng' },
      { id: 'khong-co', displayName: 'X' },
      { id: CARD_DEFINITIONS[1].id, rarity: 'ZZ' },
      { id: CARD_DEFINITIONS[2].id, elements: ['Hệ giả'] },
    ]);
    const p = planImport('json', j, assets());
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0].changes[0]).toMatchObject({ field: 'displayName', to: 'Tên mới' });
    expect(p.warnings.some((w) => w.includes('basePower'))).toBe(true);
    expect(p.errors.map((e) => e.message).join('|')).toMatch(/trùng.*không tồn tại.*Độ hiếm.*Hệ/);
  });
  it('import không bao giờ đổi chiến lực/hạng/hệ/effectKey', () => {
    const p = planImport('json', JSON.stringify([{ id: id0, basePower: 50, effectKey: 'x', rarity: 'SP' }]), assets());
    expect(p.rows).toHaveLength(0);
  });
});

describe('M5 — API admin', () => {
  it('chỉnh metadata, upload ảnh, restore; từ chối trường khóa, thiếu header, ảnh xấu', async () => {
    const s = await startServer({ cardArtDir: mkdtempSync(join(tmpdir(), 'zomj-art-')) });
    cleanup.push(() => s.app.close());
    expect((await fetch(`${s.url}/api/admin/cards`)).status).toBe(200);
    expect((await fetch(`${s.url}/api/admin/cards/${id0}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(403); // thiếu header CSRF
    const patch = (body: object) => fetch(`${s.url}/api/admin/cards/${id0}`, { method: 'PATCH', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await patch({ basePower: 99 })).status).toBe(400);
    expect((await patch({ displayName: 'Thẻ <b>thử</b>' })).status).toBe(200);
    const ov = await (await fetch(`${s.url}/api/cards/overrides`)).json();
    expect(ov[id0].displayName).not.toMatch(/[<>]/);
    const put = (body: Buffer) => fetch(`${s.url}/api/admin/cards/${id0}/image`, { method: 'PUT', headers: { ...H, 'content-type': 'image/png' }, body: new Uint8Array(body) });
    expect((await put(Buffer.from('<svg/>'.padEnd(40, ' ')))).status).toBe(400);
    const ok = await put(png(300, 400));
    expect(ok.status).toBe(200);
    const url = (await ok.json()).card.imageUrl as string;
    expect(url).toMatch(/^\/card-art\/[a-z0-9-]+-[0-9a-f]{8}\.png$/);
    expect((await fetch(`${s.url}${url}`)).status).toBe(200);
    expect((await fetch(`${s.url}/api/admin/cards/..%2F..%2Fetc/image`, { method: 'PUT', headers: H, body: new Uint8Array(png(10, 10)) })).status).toBe(404);
    const del = await fetch(`${s.url}/api/admin/cards/${id0}/image`, { method: 'DELETE', headers: H });
    expect((await del.json()).card.hasCustomImage).toBe(false);
    expect((await fetch(`${s.url}${url}`)).status).toBe(404);
    const csv = await (await fetch(`${s.url}/api/admin/export?format=csv`)).text();
    expect(csv).toContain('id,displayName');
  });
  it('khóa chỉnh metadata/import khi đang có trận', async () => {
    const s = await startServer({ cardArtDir: mkdtempSync(join(tmpdir(), 'zomj-art-')) });
    cleanup.push(() => s.app.close());
    const { clients, host } = await setupRoom(s.url, 2);
    cleanup.push(() => clients.forEach((c) => c.close()));
    await host.must('room:start');
    const r = await fetch(`${s.url}/api/admin/cards/${id0}`, { method: 'PATCH', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ displayName: 'Khoá' }) });
    expect(r.status).toBe(423);
    const c = await fetch(`${s.url}/api/admin/import/commit`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ format: 'json', text: '[]' }) });
    expect(c.status).toBe(423);
  });
});
void TestClient;

describe('M8 — admin quân cờ', () => {
  it('liệt kê 8 nhân vật, đổi/khôi phục ảnh quân cờ, từ chối ảnh xấu và id lạ', async () => {
    const s = await startServer({ cardArtDir: mkdtempSync(join(tmpdir(), 'zomj-art-')) });
    cleanup.push(() => s.app.close());
    const list = await (await fetch(`${s.url}/api/admin/pawns`)).json();
    expect(list.pawns).toHaveLength(12);
    expect(list.pawns[0]).toMatchObject({ id: 'cau-be-soi', colorName: 'Xanh lam', imageUrl: '/assets/pawns/cau-be-soi.webp' });
    const put = (id: string, body: Buffer) => fetch(`${s.url}/api/admin/pawns/${id}/image`, { method: 'PUT', headers: { ...H, 'content-type': 'image/png' }, body: new Uint8Array(body) });
    expect((await put('khong-co', png(64, 64))).status).toBe(404);
    expect((await put('cau-be-soi', Buffer.from('<svg/>'.padEnd(40, ' ')))).status).toBe(400);
    const ok = await put('meo-vang', png(200, 200));
    expect(ok.status).toBe(200);
    const url = (await ok.json()).imageUrl as string;
    expect(url).toMatch(/^\/card-art\/pawns\/meo-vang-[0-9a-f]{8}\.png$/);
    expect((await fetch(`${s.url}${url}`)).status).toBe(200);
    expect((await (await fetch(`${s.url}/api/pawns/overrides`)).json())['meo-vang'].imageUrl).toBe(url);
    expect((await fetch(`${s.url}/api/admin/pawns/meo-vang/image`, { method: 'DELETE', headers: H })).status).toBe(200);
    expect((await fetch(`${s.url}${url}`)).status).toBe(404);
  });
});
