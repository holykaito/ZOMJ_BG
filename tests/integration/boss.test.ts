import { afterEach, describe, expect, it } from 'vitest';
import { RULES, Rng, type GameState } from '@zomj/game-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestClient, setupRoom, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const c of cleanup.reverse()) await c();
  cleanup = [];
});
const track = (cs: TestClient[]) => cleanup.push(() => cs.forEach((c) => c.close()));

/** Đặt người đang lượt sao cho cú gieo kế tiếp (server RNG) dừng đúng ô 7, ép Boss BOSS04 để kiểm tra bí mật. */
function arrange(game: GameState, bossDef = 'BOSS04') {
  const die = new Rng(game.rngState).die(RULES.board.diceSides);
  const p = game.players.find((x) => x.id === game.turnOrder[game.currentTurnIndex])!;
  p.position = (7 - die + 28) % 28;
  // Tay khởi đầu ngẫu nhiên có thể có thẻ chỉnh xúc xắc (M4; đợt 13: Cổ Lung Hỏa vì ô 8 là Triệu hồi) -> khóa hồi chiêu để roll đi thẳng tới ô Boss.
  for (const c of p.cards) for (const k of ['dice_adjust_1', 'dice_adjust_2', 'dice_plus_2', 'weaken_dice_minus', 'reroll', 'dice_flip', 'warp_shrine_spring', 'summon_step_1']) c.cooldowns[k] = 999;
  game.bosses.find((b) => b.tileIndex === 7)!.definitionId = bossDef;
  return p.id;
}

describe('Boss qua Socket.IO thật', () => {
  it('encounter không lộ bonus ảo ảnh; actionId trùng không thưởng 2 lần; client không gửi được tier/coins/VP', async () => {
    const s = await startServer();
    cleanup.push(() => s.app.close());
    const { clients, host, code } = await setupRoom(s.url, 4);
    track(clients);
    await host.must('room:start');
    await Promise.all(clients.map((c) => c.waitFor((v) => v.status === 'playing')));
    const game = s.app.rooms.getGame(code)!;
    const pid = arrange(game);
    const cur = clients.find((c) => c.session!.playerId === pid)!;
    const others = clients.filter((c) => c !== cur);
    expect((await cur.act({ type: 'roll' })).ok).toBe(true);
    const v = await cur.waitFor((x) => !!x.game!.bossEncounter);
    for (const c of clients) {
      await c.waitFor((x) => !!x.game!.bossEncounter);
      const raw = JSON.stringify(c.state);
      expect(raw).not.toContain('hiddenMirage');
      expect(raw).not.toContain('rngState');
      expect(c.state!.game!.bossEncounter!.maskedGuardSlot).not.toBeNull();
    }
    const bossId = v.game!.bossEncounter!.bossInstanceId;
    const mine = v.game!.myCards.map((c) => c.id);
    const coins0 = v.game!.players.find((p) => p.id === pid)!.coins;

    // D02: client gửi dữ liệu tự chế -> bị từ chối ở schema
    const evil = await cur.emit('game:action', { actionId: 'evil-0001', expectedVersion: v.game!.version, action: { type: 'bossFight', bossInstanceId: bossId, order: mine, tier: 'EARLY', coins: 9999, vp: 5, bossDefinitionId: 'BOSS01' } });
    expect(evil).toMatchObject({ ok: false, code: 'BAD_REQUEST' });
    // người không có lượt không thể đánh
    expect(await others[0].act({ type: 'bossFight', bossInstanceId: bossId, order: [mine[0], null, null] })).toMatchObject({ ok: false });

    // D01: gửi lặp cùng actionId
    const env = { actionId: 'fight-0001', expectedVersion: v.game!.version, action: { type: 'bossFight', bossInstanceId: bossId, order: mine } };
    const first = await cur.emit('game:action', env);
    const dup = await cur.emit('game:action', env);
    expect(first.ok).toBe(true);
    expect(dup).toMatchObject({ ok: true, data: { duplicate: true } });
    const after = await cur.waitFor((x) => !!x.game!.lastBossBattle);
    const rec = after.game!.lastBossBattle!;
    const me = after.game!.players.find((p) => p.id === pid)!;
    expect(me.coins - coins0).toBe((rec.reward?.coins ?? 0) - (rec.lossCoins ?? 0)); // đợt 7b: thua Boss mất linh thạch
    expect(me.achievementVP).toBe(rec.overall === 'WIN' ? RULES.gameEnd.bossWinVP : 0);
    // người khác thấy recap công khai, bonus ảo ảnh đã lộ sau khóa
    const seen = await others[0].waitFor((x) => !!x.game!.lastBossBattle);
    expect(seen.game!.lastBossBattle!.mirage).not.toBeNull();
    expect(seen.game!.bossEncounter?.forced ?? true).toBe(true); // người bị ép đánh (đợt 8c) có thể đang xếp đội
    // stale bossInstance / đánh lại: bị từ chối
    expect(await cur.act({ type: 'bossFight', bossInstanceId: bossId, order: mine })).toMatchObject({ ok: false });
  });

  it('restart server giữa encounter: khôi phục đúng lựa chọn đang chờ, bí mật không đổi, không spawn/thưởng lại', async () => {
    const db = join(mkdtempSync(join(tmpdir(), 'zomj-boss-')), 'db.sqlite');
    const s1 = await startServer({ dbPath: db });
    const { clients, host, code } = await setupRoom(s1.url, 2);
    await host.must('room:start');
    await host.waitFor((v) => v.status === 'playing');
    const game = s1.app.rooms.getGame(code)!;
    const pid = arrange(game);
    const cur = clients.find((c) => c.session!.playerId === pid)!;
    await cur.act({ type: 'roll' });
    await cur.waitFor((x) => !!x.game!.bossEncounter);
    const secret = JSON.stringify(s1.app.rooms.getGame(code)!.bossEncounter!.hiddenMirage);
    const bossIds = s1.app.rooms.getGame(code)!.bosses.map((b) => b.bossInstanceId);
    const session = cur.session!;
    clients.forEach((c) => c.close());
    await s1.app.close();

    const s2 = await startServer({ dbPath: db });
    cleanup.push(() => s2.app.close());
    const c = new TestClient(s2.url);
    track([c]);
    await c.connected();
    await c.must('room:resume', session);
    const v = await c.waitFor((x) => !!x.game);
    expect(v.game!.bossEncounter).not.toBeNull();
    expect(JSON.stringify(s2.app.rooms.getGame(code)!.bossEncounter!.hiddenMirage)).toBe(secret);
    expect(s2.app.rooms.getGame(code)!.bosses.map((b) => b.bossInstanceId)).toEqual(bossIds);
    const res = await c.act({ type: 'bossFight', bossInstanceId: v.game!.bossEncounter!.bossInstanceId, order: v.game!.myCards.map((x) => x.id) });
    expect(res.ok).toBe(true);
  });

  it('đợt 7b: timeout = tự đánh Boss bằng đội xuất chiến (không có bỏ qua), vòng chơi không bị chặn', async () => {
    const s = await startServer({ actionMs: 200, offlineActionMs: 100 });
    cleanup.push(() => s.app.close());
    const { clients, host, code } = await setupRoom(s.url, 2);
    track(clients);
    await host.must('room:start');
    await host.waitFor((v) => v.status === 'playing');
    const game = s.app.rooms.getGame(code)!;
    arrange(game);
    const pid = game.turnOrder[game.currentTurnIndex];
    const cur = clients.find((c) => c.session!.playerId === pid)!;
    await cur.act({ type: 'roll' });
    await host.waitFor((v) => !!v.game!.lastBossBattle, 5000);
    await host.waitFor((v) => (v.game!.lastBossRaid?.length ?? 0) >= 1 && !v.game!.interrupt, 5000);
    const g = s.app.rooms.getGame(code)!;
    expect(g.lastBossBattle!.playerId).toBe(pid);
    expect(g.lastBossRaid?.length ?? 0).toBe(1);
  });
});
