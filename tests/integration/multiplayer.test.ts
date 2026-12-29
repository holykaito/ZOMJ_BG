import { afterEach, describe, expect, it } from 'vitest';
import { RULES, type SessionInfo } from '@zomj/game-core';
import { TestClient, setupRoom, sleep, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const c of cleanup.reverse()) await c();
  cleanup = [];
});

async function server(opts = {}) {
  const s = await startServer(opts);
  cleanup.push(() => s.app.close());
  return s;
}
function track(clients: TestClient[]) {
  cleanup.push(() => clients.forEach((c) => c.close()));
}

/** Người đang lượt chơi 1 lượt đầy đủ. */
/** Tương tác ngoài lượt (vd. EVT18 ép giao tranh): người được chờ gửi lựa chọn mặc định. */
async function drainInterrupts(clients: TestClient[]) {
  for (let guard = 0; guard < 10; guard++) {
    const it = clients[0].state!.game!.interrupt;
    if (!it) return;
    const who = clients.find((c) => it.awaiting.includes(c.session!.playerId))!;
    const mine = who.state!.game!.interrupt!;
    const before = who.state!.game!.version;
    const a =
      mine.kind === 'arrange' ? { type: 'lockLineup', order: mine.myLineup! }
      : mine.kind === 'rest' ? { type: 'chooseRest', cardId: mine.restCandidates![0] }
      : mine.kind === 'bossRaid'
        ? (() => {
            // Đợt 9: người tới Boss và người bị ép xếp đội cùng lúc; người tới Boss gửi bossFight.
            const g = who.state!.game!;
            const order = [0, 1, 2].map((i) => g.myCards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i)?.id ?? null);
            return g.bossEncounter && !g.bossEncounter.forced ? { type: 'bossFight', bossInstanceId: g.bossEncounter.bossInstanceId, order } : { type: 'bossRaidFight', order };
          })()
      : mine.kind === 'challenge' ? { type: 'respondChallenge', response: 'accept' }
      : { type: 'respondTrade', accept: false };
    const res = await who.act(a as never);
    expect(res.ok, JSON.stringify(res)).toBe(true);
    await Promise.all(clients.map((c) => c.waitFor((s) => s.game!.version > before)));
  }
}

async function playTurn(clients: TestClient[]) {
  const v = clients[0].state!.game!;
  const cur = clients.find((c) => c.session!.playerId === v.currentPlayerId)!;
  for (const type of ['roll', 'rollModify', 'resolveTile', 'endTurn'] as const) {
    await drainInterrupts(clients);
    const phase = cur.state!.game!.phase;
    if (type === 'roll' && phase !== 'WAIT_ROLL') continue;
    if (type === 'rollModify' && phase !== 'ROLL_MODIFIER') continue;
    if (type === 'resolveTile' && phase !== 'TILE_ACTION') continue;
    const before = cur.state!.game!.version;
    const res = await cur.act(type === 'rollModify' ? { type, kind: 'none' } : { type });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    await cur.waitFor((s) => s.game!.version > before);
    // Mọi client phải nhận cùng bản trước khi đọc interrupt từ clients[0] (tránh đọc state cũ).
    const v2 = cur.state!.game!.version;
    await Promise.all(clients.map((c) => c.waitFor((s) => s.game!.version >= v2)));
  }
  const target = cur.state!.game!.version;
  await Promise.all(clients.map((c) => c.waitFor((s) => s.game!.version >= target)));
}

describe('multiplayer (Socket.IO thật)', () => {
  it('8 người: vào đủ, người thứ 9 bị từ chối, chơi 1 vòng bàn', async () => {
    const { url } = await server();
    const { clients, host, code } = await setupRoom(url, 8);
    const extra = new TestClient(url);
    track([...clients, extra]);
    await extra.connected();
    expect(await extra.emit('room:join', { code, name: 'Thứ chín' })).toMatchObject({ ok: false, code: 'ROOM_FULL' });
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.status === 'playing')));
    for (let i = 0; i < 8; i++) await playTurn(clients);
    await Promise.all(clients.map((c) => c.waitFor((v) => v.game!.tableRound === 2)));
    expect(host.state!.game!.players).toHaveLength(8);
  });

  it('2 người: tạo/vào phòng, sẵn sàng, bắt đầu, chơi trọn 1 vòng bàn, đồng bộ trạng thái', async () => {
    const { url } = await server();
    const { clients, host, code } = await setupRoom(url, 2);
    track(clients);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.status === 'playing')));
    const g = host.state!.game!;
    expect(g.regionIds).toHaveLength(4);
    expect(g.tiles).toHaveLength(28);
    expect(g.phase).toBe('WAIT_ROLL');
    await playTurn(clients);
    await playTurn(clients);
    await Promise.all(clients.map((c) => c.waitFor((v) => v.game!.tableRound === 2)));
    expect(clients[0].state!.game!.version).toBe(clients[1].state!.game!.version);
    expect(clients[0].state!.game!.players.map((p) => p.position)).toEqual(clients[1].state!.game!.players.map((p) => p.position));
    // Mỗi người chỉ thấy thẻ của mình
    const [a, b] = clients.map((c) => c.state!.game!.myCards.map((x) => x.id));
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(a.some((id) => b.includes(id))).toBe(false);
    expect(JSON.stringify(clients[1].state)).not.toContain(a[0] + '"');
  });

  it('6 người mô phỏng chơi 2 vòng; phòng đầy từ chối người thứ 7', async () => {
    const { url } = await server();
    const { clients, host, code } = await setupRoom(url, 6);
    const extra = new TestClient(url);
    track([...clients, extra]);
    await extra.connected();
    const res = await extra.emit('room:join', { code, name: 'Thừa' });
    expect(res.ok).toBe(false);
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.status === 'playing')));
    for (let i = 0; i < 12; i++) await playTurn(clients);
    await Promise.all(clients.map((c) => c.waitFor((v) => v.game!.tableRound === 3)));
    expect(host.state!.game!.players.every((p) => p.turnCount === 2 || p.turnCount === 3)).toBe(true);
  });

  it('từ chối: sai lượt, version cũ (stale), replay actionId không xử lý lặp, payload rác', async () => {
    const { url } = await server();
    const { clients, host } = await setupRoom(url, 2);
    track(clients);
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.status === 'playing')));
    const cur = clients.find((c) => c.session!.playerId === c.state!.game!.currentPlayerId)!;
    const other = clients.find((c) => c !== cur)!;
    const notTurn = await other.act({ type: 'roll' });
    expect(notTurn).toMatchObject({ ok: false, code: 'NOT_YOUR_TURN' });

    const v0 = cur.state!.game!.version;
    const first = await cur.emit('game:action', { actionId: 'act-roll-0001', expectedVersion: v0, action: { type: 'roll' } });
    expect(first.ok).toBe(true);
    const replay = await cur.emit('game:action', { actionId: 'act-roll-0001', expectedVersion: v0, action: { type: 'roll' } });
    expect(replay).toMatchObject({ ok: true, data: { duplicate: true } });
    const stale = await cur.emit('game:action', { actionId: 'act-roll-0002', expectedVersion: v0, action: { type: 'resolveTile' } });
    expect(stale).toMatchObject({ ok: false, code: 'STALE_VERSION' });
    const junk = await cur.emit('game:action', { actionId: 'x', action: { type: 'giveMeCoins', coins: 9999 } });
    expect(junk).toMatchObject({ ok: false, code: 'BAD_REQUEST' });
    await cur.waitFor((s) => s.game!.version === v0 + 1);
    expect(cur.state!.game!.players.every((p) => p.coins <= RULES.starting.coins + RULES.starting.passStartReward)).toBe(true);
  });

  it('kết nối lại bằng token: khôi phục thẻ private; token sai bị từ chối', async () => {
    const { url } = await server();
    const { clients, host, code } = await setupRoom(url, 2);
    track(clients);
    await host.must('room:start');
    await clients[1].waitFor((v) => v.status === 'playing');
    const myCards = clients[1].state!.game!.myCards.map((c) => c.id);
    const sess = clients[1].session as SessionInfo;
    clients[1].close();
    await host.waitFor((v) => v.game!.players.find((p) => p.id === sess.playerId)!.online === false);

    const bad = new TestClient(url);
    const again = new TestClient(url);
    track([bad, again]);
    await Promise.all([bad.connected(), again.connected()]);
    expect(await bad.emit('room:resume', { code, playerId: sess.playerId, token: 'x'.repeat(32) })).toMatchObject({ ok: false, code: 'BAD_TOKEN' });
    await again.must('room:resume', sess);
    const v = await again.waitFor((s) => !!s.game);
    expect(v.game!.myCards.map((c) => c.id)).toEqual(myCards);
    await host.waitFor((s) => s.game!.players.find((p) => p.id === sess.playerId)!.online === true);
  });

  it('chủ phòng mất kết nối trong lobby: chuyển host, hết hạn giữ chỗ thì xóa seat', async () => {
    const { url } = await server({ lobbyGraceMs: 200 });
    const { clients, host } = await setupRoom(url, 3);
    track(clients);
    const hostId = host.session!.playerId;
    host.close();
    const v = await clients[1].waitFor((s) => s.hostId !== hostId);
    expect(v.hostId).toBe(clients[1].session!.playerId);
    await clients[1].waitFor((s) => s.seats.length === 2);
    // Host mới có quyền bắt đầu
    await clients[1].must('room:start');
    await clients[2].waitFor((s) => s.status === 'playing');
  });

  it('chỉ host được đổi luật/bắt đầu; không bắt đầu khi còn người chưa sẵn sàng', async () => {
    const { url } = await server();
    const { clients, host } = await setupRoom(url, 2);
    track(clients);
    expect(await clients[1].emit('room:start')).toMatchObject({ ok: false, code: 'NOT_HOST' });
    expect(await clients[1].emit('room:settings', { mode: 'challenge' })).toMatchObject({ ok: false, code: 'NOT_HOST' });
    await host.must('room:settings', { mode: 'challenge' }); // reset ready của khách
    expect(await host.emit('room:start')).toMatchObject({ ok: false, code: 'NOT_READY' });
    await clients[1].must('room:ready', { ready: true });
    await host.must('room:start');
    await host.waitFor((v) => v.status === 'playing' && v.settings.mode === 'challenge');
  });

  it('host chọn 4 vùng thủ công', async () => {
    const { url } = await server();
    const { clients, host } = await setupRoom(url, 2);
    track(clients);
    const ids = ['minh-phu', 'tuyet-vuc', 'hac-da-son', 'dai-giang-son'];
    await host.must('room:settings', { manualRegionIds: ids });
    expect(await host.emit('room:settings', { manualRegionIds: ['minh-phu', 'minh-phu', 'a', 'b'] })).toMatchObject({ ok: false });
    await clients[1].must('room:ready', { ready: true });
    await host.must('room:start');
    const v = await host.waitFor((s) => !!s.game);
    expect(v.game!.regionIds).toEqual(ids);
  });

  it('hết giờ: server tự xử lý mặc định (không block vòng chơi)', async () => {
    const { url } = await server({ actionMs: 150, offlineActionMs: 100 });
    const { clients, host } = await setupRoom(url, 2);
    track(clients);
    await host.must('room:start');
    await host.waitFor((v) => v.game?.tableRound === 2, 5000);
    await sleep(10);
    expect(host.state!.game!.log.some((l) => l.text.includes('gieo'))).toBe(true);
  });

  it('snapshot SQLite: restart server khôi phục phòng và trận', async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const db = join(mkdtempSync(join(tmpdir(), 'zomj-')), 'db.sqlite');
    const s1 = await startServer({ dbPath: db });
    const { clients, host, code } = await setupRoom(s1.url, 2);
    await host.must('room:start');
    await host.waitFor((v) => v.status === 'playing');
    const game = host.state!.game!;
    // Đợt 35: phòng lưu từ bản cũ còn ô 'exchange' (Điện Hoán Linh) -> nạp lại thành Đấu Linh Đài.
    const mgr = s1.app.rooms as unknown as { rooms: Map<string, unknown>; getGame(c: string): { tiles: { type: string }[] }; changed(r: unknown): void };
    mgr.getGame(code).tiles[16].type = 'exchange';
    mgr.changed(mgr.rooms.get(code));
    clients.forEach((c) => c.close());
    await s1.app.close();

    const s2 = await server({ dbPath: db });
    const c = new TestClient(s2.url);
    track([c]);
    await c.connected();
    await c.must('room:resume', host.session);
    const v = await c.waitFor((s) => !!s.game);
    expect(v.code).toBe(code);
    expect(v.game!.regionIds).toEqual(game.regionIds);
    expect(v.game!.myCards).toEqual(game.myCards);
    expect(v.game!.tiles[16].type).toBe('arena');
  });
});

describe('M6 — chơi trọn trận qua Socket.IO', () => {
  it('6 người: server tự xử lý hết hạn (actionMs ngắn) tới GAME_OVER có người thắng; mọi client đồng bộ cùng bản cuối', async () => {
    const { url } = await server({ actionMs: 25, offlineActionMs: 25 });
    const { clients, host } = await setupRoom(url, 6);
    track(clients);
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.game?.phase === 'GAME_OVER', 90_000)));
    const g = host.state!.game!;
    expect(g.winnerIds!.length).toBeGreaterThan(0);
    expect(g.tableRound).toBeLessThanOrEqual(RULES.gameEnd.maxTableRounds + 1);
    const finalV = g.version;
    await Promise.all(clients.map((c) => c.waitFor((v) => v.game!.version >= finalV)));
    expect(new Set(clients.map((c) => c.state!.game!.version)).size).toBe(1);
    expect(new Set(clients.map((c) => JSON.stringify(c.state!.game!.winnerIds))).size).toBe(1);
  }, 120_000);
});
