import { afterEach, describe, expect, it } from 'vitest';
import type { SessionInfo } from '@zomj/game-core';
import { TestClient, setupRoom, sleep, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => { for (const c of cleanup.reverse()) await c(); cleanup = []; });
async function server(opts = {}) { const s = await startServer(opts); cleanup.push(() => s.app.close()); return s; }

describe('M7 — bot & demo offline', () => {
  it('host thêm/xóa bot; người khác không được; bot luôn sẵn sàng và không làm chủ phòng', async () => {
    const { url } = await server();
    const { clients, host } = await setupRoom(url, 2);
    cleanup.push(() => clients.forEach((c) => c.close()));
    await host.must('room:settings', { maxPlayers: 4 });
    const guest = clients.find((c) => c !== host)!;
    expect((await guest.emit('room:addBot', {})).ok).toBe(false);
    expect((await host.emit('room:addBot', {})).ok).toBe(true);
    const bot = await host.waitFor((v) => v.seats.some((s) => s.isBot));
    const b = bot.seats.find((s) => s.isBot)!;
    expect(b).toMatchObject({ ready: true, online: true, isHost: false });
    expect((await guest.emit('room:removeBot', { botId: b.playerId })).ok).toBe(false);
    expect((await host.emit('room:removeBot', { botId: b.playerId })).ok).toBe(true);
    await host.waitFor((v) => !v.seats.some((s) => s.isBot));
    // không xóa người thật bằng removeBot
    expect((await host.emit('room:removeBot', { botId: guest.session!.playerId })).ok).toBe(false);
  });

  it('demo: 1 người + 3 bot tự vào trận, bot tự chơi lượt của mình, kết thúc có người thắng', async () => {
    const { url } = await server({ actionMs: 20, offlineActionMs: 20, botMs: 5 });
    const c = new TestClient(url);
    cleanup.push(() => c.close());
    await c.connected();
    const res = await c.emit('room:demo', { name: 'Solo', bots: 3 });
    expect(res.ok).toBe(true);
    c.session = (res as { data: SessionInfo }).data;
    const v = await c.waitFor((x) => x.status === 'playing' && x.seats.length === 4);
    expect(v.seats.filter((s) => s.isBot)).toHaveLength(3);
    const end = await c.waitFor((x) => x.game?.phase === 'GAME_OVER', 60_000);
    expect(end.game!.winnerIds!.length).toBeGreaterThan(0);
    expect(end.game!.players.some((p) => p.achievementVP + p.ownershipVP > 0)).toBe(true);
  }, 90_000);

  it('bot dừng khi không còn người thật online và chạy tiếp khi họ quay lại', async () => {
    const { url, app } = await server({ actionMs: 20, offlineActionMs: 20, botMs: 5 });
    const c = new TestClient(url);
    await c.connected();
    const res = (await c.emit('room:demo', { name: 'Solo', bots: 2 })) as { data: SessionInfo };
    c.session = res.data;
    await c.waitFor((x) => x.status === 'playing');
    c.close();
    await sleep(500); // người vừa rời có thể đang giữa lượt: chờ server chơi thay xong lượt đó
    const code = res.data.code;
    const g1 = app.rooms.getGame(code)!;
    const v1 = g1.version;
    await sleep(300);
    expect(app.rooms.getGame(code)!.version).toBe(v1); // bot đứng yên, không chạy ván vô chủ
    const back = new TestClient(url);
    cleanup.push(() => back.close());
    await back.connected();
    expect((await back.emit('room:resume', { code, playerId: res.data.playerId, token: res.data.token })).ok).toBe(true);
    await sleep(600);
    expect(app.rooms.getGame(code)!.version).toBeGreaterThan(v1);
  });
});
