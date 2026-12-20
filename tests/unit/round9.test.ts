import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RULES, Rng, applyAction, createGame, defaultTurnAction, toGameView, type GameAction, type GameState, type RoomSettings } from '@zomj/game-core';

/** Đợt 9 (Toàn): gieo thêm khi ra 1/6; Boss cùng lúc; thương hội mua nhiều lần; hỏi nâng cấp khi về lãnh địa. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);
/** Bỏ kỹ năng xúc xắc để lần gieo đi thẳng (không ROLL_MODIFIER). */
const plain = (s: GameState) => { for (const p of s.players) for (const c of p.cards) c.definitionId = 'binh-dung'; return s; };
/** Tìm seed để lần gieo kế tiếp ra đúng mặt `face`. */
function withFace(face: number, n = 3): GameState {
  for (let seed = 1; seed < 500; seed++) {
    const s = plain(mk(n, seed));
    if (new Rng(s.rngState).die(6) === face) return s;
  }
  throw new Error('no seed');
}
/** Đặt người đang lượt sao cho gieo `face` dừng ở ô Triệu hồi 1 (ô đơn giản). */
const placeFor = (s: GameState, face: number, tile = 1) => { cur(s).position = (tile - face + 28) % 28; return s; };

describe('Đợt 9 — gieo thêm khi ra 1 hoặc 6', () => {
  let saved = 0;
  beforeEach(() => { saved = RULES.board.maxBonusRollsPerTurn; RULES.board.maxBonusRollsPerTurn = 2; });
  afterEach(() => { RULES.board.maxBonusRollsPerTurn = saved; });

  it('ra 6: xử lý ô xong quay lại WAIT_ROLL cùng lượt; ra 3: không', () => {
    let s = placeFor(withFace(6), 6, 12);
    const me = cur(s).id;
    s = act(s, { type: 'roll' });
    if (s.pending) s = act(s, { type: 'resolveTile' });
    expect(s.phase).toBe('WAIT_ROLL');
    expect(cur(s).id).toBe(me);
    expect(toGameView(s, me, new Set()).bonusRoll).toMatchObject({ used: 1, waiting: true });
    let t = placeFor(withFace(3), 3, 12);
    t = act(t, { type: 'roll' });
    if (t.pending) t = act(t, { type: 'resolveTile' });
    expect(t.phase).toBe('TURN_MANAGE');
  });

  it('không chuỗi vô hạn: tối đa maxBonusRollsPerTurn lần gieo thêm mỗi lượt; lượt sau reset', () => {
    let s = plain(mk(3, 5));
    const me = cur(s).id;
    let rolls = 0;
    for (let i = 0; i < 40 && cur(s).id === me; i++) {
      if (s.phase === 'WAIT_ROLL') {
        // ép mặt 6 mỗi lần: tìm trạng thái RNG cho ra 6
        let r = new Rng(s.rngState);
        let st = s.rngState;
        while (r.die(6) !== 6) { st = r.state; r = new Rng(st); }
        s.rngState = st;
        s = act(s, { type: 'roll' });
        rolls++;
      } else if (s.phase === 'TURN_MANAGE') s = act(s, { type: 'endTurn' });
      else { const d = defaultTurnAction(s)!; s = applyAction(s, d.playerId, d.action); }
    }
    expect(rolls).toBe(1 + RULES.board.maxBonusRollsPerTurn);
    expect(cur(s).id).not.toBe(me);
    expect(s.turnCtx.bonusRolls).toBe(0);
  });

  it('Boss vẫn bắt buộc đánh dù lượt này đã giao tranh (lần gieo thêm tới Boss)', () => {
    let s = placeFor(withFace(6), 6, 12);
    s = act(s, { type: 'roll' });
    if (s.pending) s = act(s, { type: 'resolveTile' });
    s.battleUsed = true;
    // lần gieo thêm dừng ở Boss: vẫn phải đánh Boss (không bỏ qua được), người khác bị ép đánh cùng
    const die = new Rng(s.rngState).die(6);
    cur(s).position = (7 - die + 28) % 28;
    s = act(s, { type: 'roll' });
    expect(s.bossEncounter?.playerId).toBe(cur(s).id);
    expect(s.interrupt?.kind).toBe('bossRaid');
    expect(() => act(s, { type: 'endTurn' })).toThrow();
    for (let i = 0; i < 10 && s.interrupt; i++) { const d = defaultTurnAction(s)!; s = applyAction(s, d.playerId, d.action); }
    expect(s.lastBossBattle!.playerId).toBe(cur(s).id);
  });
});

describe('Đợt 9 — Boss: mọi người xếp đội cùng lúc', () => {
  const landBoss = () => {
    const s = plain(mk(4, 21));
    const die = new Rng(s.rngState).die(6);
    cur(s).position = (7 - die + 28) % 28;
    return act(s, { type: 'roll' });
  };
  it('tới Boss -> người tới Boss + mọi người khác đều đang chờ xếp đội ngay; ai gửi trước xử lý trước', () => {
    let s = landBoss();
    const lander = cur(s).id;
    expect(s.bossEncounter?.playerId).toBe(lander);
    expect(s.interrupt?.kind).toBe('bossRaid');
    const others = s.turnOrder.filter((x) => x !== lander);
    const it = toGameView(s, others[2], new Set()).interrupt!;
    expect(it.awaiting.sort()).toEqual([lander, ...others].sort());
    // mỗi người bị ép thấy màn Boss của chính mình (forced)
    for (const o of others) expect(toGameView(s, o, new Set()).bossEncounter).toMatchObject({ playerId: o, forced: true });
    expect(toGameView(s, lander, new Set()).bossEncounter?.forced).toBeUndefined();
    // người cuối hàng gửi trước người tới Boss
    const order = (pid: string) => [0, 1, 2].map((i) => s.players.find((p) => p.id === pid)!.cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i)?.id ?? null);
    s = applyAction(s, others[2], { type: 'bossRaidFight', order: order(others[2]) });
    expect(s.lastBossRaid!.map((r) => r.playerId)).toEqual([others[2]]);
    expect(() => applyAction(s, others[2], { type: 'bossRaidFight', order: order(others[2]) })).toThrow();
    s = applyAction(s, lander, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: order(lander) });
    expect(s.lastBossBattle!.playerId).toBe(lander);
    expect(s.interrupt?.kind).toBe('bossRaid');
    s = applyAction(s, others[0], { type: 'bossRaidFight', order: order(others[0]) });
    s = applyAction(s, others[1], { type: 'bossRaidFight', order: order(others[1]) });
    expect(s.interrupt).toBeNull();
    expect(s.phase).toBe('TURN_MANAGE');
    expect(s.lastBossRaid!.length).toBe(3);
    const boss = s.bosses[0];
    const anyWin = [s.lastBossBattle!, ...s.lastBossRaid!].some((r) => r.overall === 'WIN');
    expect(boss.state).toBe(anyWin ? 'DEFEATED_WAIT' : 'AVAILABLE');
  });
  it('hết giờ: hành động mặc định tự xếp cho từng người còn lại', () => {
    let s = landBoss();
    for (let i = 0; i < 10 && s.interrupt; i++) { const d = defaultTurnAction(s)!; s = applyAction(s, d.playerId, d.action); }
    expect(s.interrupt).toBeNull();
    expect(s.bossEncounter).toBeNull();
    expect(s.lastBossRaid!.length).toBe(3);
  });
});

describe('Đợt 9 — nâng cấp khi về lãnh địa', () => {
  it('về lãnh địa của mình: hỏi nâng cấp ngay trong TILE_ACTION, nâng được', () => {
    let s = plain(mk(3, 9));
    const t = s.territories[0];
    t.ownerId = cur(s).id; t.level = 1;
    cur(s).coins = 1000;
    const die = new Rng(s.rngState).die(6);
    cur(s).position = (t.tileIndex - die + 28) % 28;
    s = act(s, { type: 'roll' });
    expect(s.pending).toEqual({ kind: 'upgrade', territorySlot: 0 });
    expect(toGameView(s, cur(s).id, new Set()).pending).toMatchObject({ kind: 'upgrade', upgradeQuote: { level: 1, price: 180 } });
    s = act(s, { type: 'upgrade', territorySlot: 0 });
    expect(s.territories[0].level).toBe(2);
    expect(s.pending).toBeNull();
    expect(() => act(s, { type: 'upgrade', territorySlot: 0 })).toThrow();
  });
});
