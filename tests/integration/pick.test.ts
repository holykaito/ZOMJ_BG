import { afterEach, describe, expect, it } from 'vitest';
import { CHARACTERS, SELECTABLE_CHARACTERS, assignCharacters, type SessionInfo } from '@zomj/game-core';
import { TestClient, setupRoom, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => { for (const c of cleanup.reverse()) await c(); cleanup = []; });
async function server(opts = {}) { const s = await startServer(opts); cleanup.push(() => s.app.close()); return s; }

describe('M8 — chia nhân vật (thuần)', () => {
  it('12 token có 12 màu khác nhau và ảnh', () => {
    expect(SELECTABLE_CHARACTERS).toHaveLength(12);
    expect(new Set(CHARACTERS.map((c) => c.color)).size).toBe(12);
    expect(SELECTABLE_CHARACTERS.every((c) => c.image?.startsWith('assets/pawns/'))).toBe(true);
  });
  it('giữ lựa chọn, người chưa chọn lấy nhân vật trống, 8 người luôn duy nhất', () => {
    const order = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, bot: i >= 3 }));
    const out = assignCharacters({ p1: 'meo-vang' }, order, () => 0);
    expect(out.p1).toBe('meo-vang');
    expect(new Set(Object.values(out)).size).toBe(8);
  });
});

describe('M8 — giành nhân vật qua Socket.IO', () => {
  it('ai chọn trước được trước; trùng/đã chọn/ô dự phòng/ngoài giai đoạn đều bị từ chối; màu trong ván theo nhân vật; bot nhận phần còn lại', async () => {
    const { url } = await server({ pickMs: 5000 });
    const { clients, host } = await setupRoom(url, 2);
    cleanup.push(() => clients.forEach((c) => c.close()));
    const guest = clients.find((c) => c !== host)!;
    expect((await guest.emit('room:pick', { characterId: 'cau-be-soi' })).ok).toBe(false); // chưa tới giai đoạn chọn
    await host.must('room:settings', { maxPlayers: 4 });
    await host.must('room:addBot', {});
    await host.waitFor((v) => v.seats.length === 3);
    await guest.must('room:ready', { ready: true });
    await host.waitFor((v) => v.seats.every((x) => x.ready || x.isHost));
    await host.must('room:start');
    await host.waitFor((v) => v.status === 'picking' && !!v.pick);
    expect((await host.emit('room:pick', { characterId: 'khong-co' })).ok).toBe(false);
    expect((await host.emit('room:pick', { characterId: 'khong-co' })).ok).toBe(false);
    expect((await host.emit('room:pick', { characterId: 'cau-be-soi' })).ok).toBe(true);
    const dup = await guest.emit('room:pick', { characterId: 'cau-be-soi' });
    expect(dup).toMatchObject({ ok: false, code: 'CHARACTER_TAKEN' });
    expect(await host.emit('room:pick', { characterId: 'meo-vang' })).toMatchObject({ ok: false, code: 'ALREADY_PICKED' });
    const mid = await guest.waitFor((v) => v.pick?.taken['cau-be-soi'] === host.session!.playerId);
    expect(mid.pick!.mine).toBeNull();
    expect((await guest.emit('room:pick', { characterId: 'meo-vang' })).ok).toBe(true);
    const v = await host.waitFor((x) => x.status === 'playing' && !!x.game);
    const byId = new Map(v.game!.players.map((p) => [p.id, p]));
    expect(byId.get(host.session!.playerId)).toMatchObject({ characterId: 'cau-be-soi', color: '#3e8ed0' });
    expect(byId.get(guest.session!.playerId)).toMatchObject({ characterId: 'meo-vang', color: '#e8c030' });
    const bot = v.seats.find((s) => s.isBot)!;
    const bp = byId.get(bot.playerId)!;
    expect(['ca-do', 'meo-ruou', 'gau-truc', 'cao-bi-ngo', 'thu-nuoc', 'meo-den', 'meo-halloween', 'gau-den-tim', 'capybara', 'meo-choang-den']).toContain(bp.characterId);
    expect(new Set(v.game!.players.map((p) => p.color)).size).toBe(3);
  });

  it('hết giờ: người chưa chọn được chia tự động, ván vẫn bắt đầu', async () => {
    const { url } = await server({ pickMs: 150 });
    const { clients, host } = await setupRoom(url, 3);
    cleanup.push(() => clients.forEach((c) => c.close()));
    await host.must('room:start');
    const v = await host.waitFor((x) => x.status === 'playing', 5000);
    const ids = v.game!.players.map((p) => p.characterId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });

  it('8 người: 8 token khác nhau, màu không trùng', async () => {
    const { url } = await server({ pickMs: 5000 });
    const c = new TestClient(url);
    cleanup.push(() => c.close());
    await c.connected();
    const r = (await c.emit('room:demo', { name: 'Solo', bots: 7 })) as { data: SessionInfo };
    c.session = r.data;
    await c.waitFor((x) => x.status === 'picking');
    expect((await c.emit('room:pick', { characterId: 'ca-do' })).ok).toBe(true);
    const v = await c.waitFor((x) => x.status === 'playing' && !!x.game);
    const ps = v.game!.players;
    expect(ps).toHaveLength(8);
    expect(new Set(ps.map((p) => p.characterId)).size).toBe(8);
    expect(new Set(ps.map((p) => p.color)).size).toBe(8);
    expect(ps.find((p) => p.id === r.data.playerId)!.characterId).toBe('ca-do');
  });
});
