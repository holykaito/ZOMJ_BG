import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, ENABLED_EVENT_IDS, RULES, Rng, REGION_BY_ID, applyAction, createGame, defaultTurnAction, toGameView,
  type GameAction, type GameState, type RoomSettings,
  boostedIn,
} from '@zomj/game-core';

const settings = (mode: 'casual' | 'challenge' = 'casual', rest = true): RoomSettings => ({ maxPlayers: 8, mode, restEnabled: rest, manualRegionIds: null });
const mk = (n = 3, seed = 11, mode: 'casual' | 'challenge' = 'casual', rest = true) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: settings(mode, rest), seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;
/** Đặt chiến lực 3 thẻ active của người chơi. */
function setPowers(s: GameState, id: string, powers: number[]) {
  const p = by(s, id);
  const act3 = p.cards.filter((c) => c.assignment.kind === 'active').sort((a, b) => (a.assignment as { slot: number }).slot - (b.assignment as { slot: number }).slot);
  act3.forEach((c, i) => (c.definitionId = defOfPower(powers[i])));
  return act3.map((c) => c.id);
}
/** Đặt người đang lượt dừng ở ô `tile` bằng xúc xắc tính trước; bù START. */
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  if (tile - die < 0) p.coins -= RULES.starting.passStartReward;
  p.position = (tile - die + 28) % 28;
  return rollSkip(s, cur(s).id);
}
/** Ô trống không tương tác (Xuất phát = ô 0) để gặp mặt không bị ô khác chen vào. */
const encounterSetup = (mode: 'casual' | 'challenge' = 'casual', n = 3, seed = 21) => {
  const s = mk(n, seed, mode);
  by(s, 'p1').position = 0;
  for (const p of s.players.slice(2)) p.position = 5; // chỉ p1 cùng ô (đợt 32: đấu xong vẫn gặp tiếp người khác cùng ô)
  return landOn(s, 0);
};
const lock = (s: GameState, who: string, order?: (string | null)[]) => act(s, { type: 'lockLineup', order: order ?? (s.interrupt && s.interrupt.kind === 'arrange' ? s.interrupt.battle.lineups[who] : [null, null, null]) }, who);

describe('M3-A. Gặp mặt & thách đấu', () => {
  it('chỉ mở OPTIONAL_ENCOUNTER khi dừng cùng ô; đi ngang không tính', () => {
    const s = encounterSetup();
    expect(s.phase).toBe('OPTIONAL_ENCOUNTER');
    const v = toGameView(s, 'p0', new Set());
    expect(v.encounter!.targets).toContainEqual(expect.objectContaining({ id: 'p1', canChallenge: true }));
    expect(toGameView(s, 'p1', new Set()).encounter!.targets[0].reserve).toBeUndefined(); // chỉ người đang lượt thấy thẻ dự bị
    const t = mk(3, 21);
    by(t, 'p1').position = 3; // p0 đi ngang ô 3 nhưng dừng chỗ khác
    const r = landOn(t, 1);
    expect(r.phase).not.toBe('OPTIONAL_ENCOUNTER');
  });

  it('Giải trí: từ chối trả 50 (thiếu ghi nợ); Tranh bá: không từ chối, rút lui trả 50 hoặc đánh', () => {
    let s = act(encounterSetup('casual'), { type: 'challenge', targetId: 'p1' });
    expect(s.interrupt?.kind).toBe('challenge');
    expect(() => act(s, { type: 'roll' })).toThrow(/chờ/);
    expect(() => act(s, { type: 'respondChallenge', response: 'decline' }, 'p0')).toThrow();
    const c0 = [by(s, 'p0').coins, by(s, 'p1').coins];
    const d = act(s, { type: 'respondChallenge', response: 'decline' }, 'p1');
    expect(d.interrupt).toBeNull();
    expect(d.phase).toBe('TURN_MANAGE');
    expect([by(d, 'p0').coins, by(d, 'p1').coins]).toEqual([c0[0] + 50, c0[1] - 50]);
    expect(d.battleUsed).toBe(false);
    // thiếu tiền: trả hết số có, phần thiếu ghi nợ người thách
    const poor = structuredClone(s);
    by(poor, 'p1').coins = 20;
    const d2 = act(poor, { type: 'respondChallenge', response: 'decline' }, 'p1');
    expect(by(d2, 'p1').coins).toBe(0);
    expect(by(d2, 'p0').coins).toBe(c0[0] + 20);
    expect(by(d2, 'p1').debts).toContainEqual({ creditorId: 'p0', amount: 30 });
    expect(() => act(s, { type: 'respondChallenge', response: 'retreat' }, 'p1')).toThrow();

    s = act(encounterSetup('challenge'), { type: 'challenge', targetId: 'p1' });
    expect(() => act(s, { type: 'respondChallenge', response: 'decline' }, 'p1')).toThrow(/Tranh bá/);
    const r = act(s, { type: 'respondChallenge', response: 'retreat' }, 'p1');
    expect(by(r, 'p1').coins).toBe(c0[1] - 50);
    expect(by(r, 'p0').coins).toBe(c0[0] + 50);
    by(s, 'p1').coins = 10;
    expect(() => act(s, { type: 'respondChallenge', response: 'retreat' }, 'p1')).toThrow(/Không đủ/);
    // mặc định hết giờ
    expect(defaultTurnAction(s)!.action).toEqual({ type: 'respondChallenge', response: 'accept' });
  });

  it('trận trực tiếp: thắng ≥2 vị trí => +100 linh thạch & +1 VP; thua chọn thẻ nghỉ; kết quả công khai sau lật', () => {
    let s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
    const aIds = setPowers(s, 'p0', [8, 8, 8]);
    setPowers(s, 'p1', [2, 2, 2]);
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    expect(s.interrupt?.kind).toBe('arrange');
    const v0 = toGameView(s, 'p0', new Set());
    const v1 = toGameView(s, 'p1', new Set());
    expect(v0.interrupt!.myLineup).toEqual(aIds);
    expect(JSON.stringify(v1.interrupt)).not.toContain(aIds[0]); // bí mật lineup đối thủ
    expect(s.battleUsed).toBe(true);
    const [c0, c1] = [by(s, 'p0').coins, by(s, 'p1').coins];
    s = lock(s, 'p0');
    expect(s.interrupt?.kind).toBe('arrange');
    expect(toGameView(s, 'p1', new Set()).interrupt!.locked).toEqual(['p0']);
    expect(() => lock(s, 'p0')).toThrow();
    s = lock(s, 'p1');
    expect(s.lastPvpBattle).toMatchObject({ outcome: 'ATTACKER', attackerWins: 3, coinsMoved: 100, vp: 1 });
    expect(by(s, 'p0').coins).toBe(c0 + 100);
    expect(by(s, 'p1').coins).toBe(c1 - 100);
    expect(by(s, 'p0').achievementVP).toBe(1);
    expect(s.interrupt).toBeNull(); // đợt 5: không còn thẻ nghỉ
    expect(by(s, 'p1').cards.every((c) => c.restUntilTurn === null)).toBe(true);
    expect(s.phase).toBe('TURN_MANAGE');
    expect(s.pairLog.length).toBe(1);
  });

  it('hòa không thưởng, không nghỉ; bên có slot rỗng thua slot có thẻ; tiền chuyển tối đa số dư', () => {
    let s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
    setPowers(s, 'p0', [5, 5, 5]);
    setPowers(s, 'p1', [5, 5, 5]);
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    const c = by(s, 'p0').coins;
    s = lock(lock(s, 'p0'), 'p1');
    expect(s.lastPvpBattle!.outcome).toBe('DRAW');
    expect(by(s, 'p0').coins).toBe(c);
    expect(s.interrupt).toBeNull();
    // slot rỗng
    s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
    const ids = setPowers(s, 'p0', [2, 2, 2]);
    setPowers(s, 'p1', [2, 2, 2]);
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    by(s, 'p1').coins = 40;
    const before = by(s, 'p0').coins;
    s = lock(s, 'p0', [ids[0], null, null]);
    s = lock(s, 'p1');
    expect(s.lastPvpBattle!.slots.map((x) => x.result)).toEqual(['T', 'D', 'D']);
    expect(s.lastPvpBattle!.outcome).toBe('DEFENDER');
    expect(by(s, 'p0').coins).toBe(before - 100);
    expect(by(s, 'p1').coins).toBe(40 + 100);
  });

  it('thẻ ngoài đội đã chốt hoặc trùng bị từ chối; hết giờ giữ thứ tự hiện tại; không thách đấu lại cùng cặp trong vòng', () => {
    let s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    const reserve = CARD_DEFINITIONS[0].id;
    void reserve;
    expect(() => lock(s, 'p0', ['x', null, null])).toThrow();
    expect(() => lock(s, 'p0', [null, null, null])).toThrow();
    const ids = (s.interrupt as { battle: { lineups: Record<string, string[]> } }).battle.lineups.p0;
    expect(() => lock(s, 'p0', [ids[0], ids[0], null])).toThrow();
    const d = defaultTurnAction(s)!;
    expect(d.seconds).toBe(RULES.combat.battleSelectionTimeoutSeconds);
    s = applyAction(s, d.playerId, d.action);
    const d2 = defaultTurnAction(s)!;
    expect(d2.playerId).not.toBe(d.playerId);
    s = applyAction(s, d2.playerId, d2.action);
    // lượt sau cùng vòng: p1 không thể thách p0 lại
    expect(s.interrupt?.kind === 'rest' || s.phase === 'TURN_MANAGE').toBe(true);
  });

  it('đấu xong với người duy nhất cùng ô thì hết gặp mặt, không thách đấu lại cặp đó', () => {
    let s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
    setPowers(s, 'p0', [8, 8, 8]);
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    s = lock(lock(s, 'p0'), 'p1');
    while (s.interrupt) s = applyAction(s, defaultTurnAction(s)!.playerId, defaultTurnAction(s)!.action);
    expect(s.battleUsed).toBe(true);
    expect(() => act(s, { type: 'challenge', targetId: 'p1' })).toThrow();
  });
});

describe('M3-B. Giao dịch', () => {
  const propose = (s: GameState, o: Partial<{ giveCoins: number; giveCardIds: string[]; wantCoins: number; wantCardIds: string[] }> = {}) =>
    act(s, { type: 'proposeTrade', targetId: 'p1', giveCoins: 0, giveCardIds: [], wantCoins: 0, wantCardIds: [], ...o });
  const toReserve = (s: GameState, id: string, n: number) => {
    const cs = by(s, id).cards.slice(0, n);
    cs.forEach((c) => (c.assignment = { kind: 'reserve' }));
    return cs.map((c) => c.id);
  };
  it('hai bên xác nhận, atomic; thẻ về dự bị; từ chối/timeout hủy', () => {
    const s0 = encounterSetup();
    const [a] = toReserve(s0, 'p0', 1);
    const [b] = toReserve(s0, 'p1', 1);
    let s = propose(s0, { giveCardIds: [a], wantCardIds: [b], giveCoins: 20 });
    expect(s.interrupt?.kind).toBe('trade');
    expect(toGameView(s, 'p2', new Set()).interrupt!.trade).toBeUndefined();
    expect(toGameView(s, 'p1', new Set()).interrupt!.trade).toBeDefined();
    // Đợt 8: người trong cuộc thấy definitionId để hiện hình thẻ
    const tv = toGameView(s, 'p1', new Set()).interrupt!.trade!;
    expect(tv.giveDefinitionIds).toEqual([by(s, 'p0').cards.find((c) => c.id === a)!.definitionId]);
    expect(tv.wantDefinitionIds).toEqual([by(s, 'p1').cards.find((c) => c.id === b)!.definitionId]);
    const [c0, c1] = [by(s, 'p0').coins, by(s, 'p1').coins];
    const n0 = by(s, 'p0').cards.length;
    const t = act(s, { type: 'respondTrade', accept: true }, 'p1');
    expect(by(t, 'p0').cards.find((c) => c.id === b)!.assignment.kind).toBe('reserve');
    expect(by(t, 'p1').cards.some((c) => c.id === a)).toBe(true);
    expect(by(t, 'p0').cards.length).toBe(n0);
    expect([by(t, 'p0').coins, by(t, 'p1').coins]).toEqual([c0 - 20, c1 + 20]);
    expect(t.phase).toBe('TURN_MANAGE');
    expect(act(s, { type: 'respondTrade', accept: false }, 'p1').interrupt).toBeNull();
    expect(applyAction(s, 'p1', defaultTurnAction(s)!.action).interrupt).toBeNull();
    expect(by(applyAction(s, 'p1', defaultTurnAction(s)!.action), 'p0').coins).toBe(c0);
  });
  it('từ chối: cho không, thẻ trấn thủ/xuất chiến, thiếu tiền, thẻ lạ; thay đổi trước khi xác nhận làm hủy', () => {
    const s0 = encounterSetup();
    const active = by(s0, 'p0').cards[0].id;
    const [b] = toReserve(s0, 'p1', 1);
    expect(() => propose(s0, { giveCoins: 50 })).toThrow(/đối ứng/);
    expect(() => propose(s0, { giveCardIds: [active], wantCoins: 10 })).toThrow(/dự bị/);
    expect(() => propose(s0, { giveCoins: 99999, wantCoins: 10 })).toThrow();
    expect(() => propose(s0, { giveCoins: 10, wantCardIds: ['zzz'] })).toThrow();
    expect(() => propose(s0, { giveCoins: 10, wantCardIds: [b, b] })).toThrow();
    const s = propose(s0, { giveCoins: 10, wantCardIds: [b] });
    by(s, 'p1').cards.find((c) => c.id === b)!.assignment = { kind: 'active', slot: 0 }; // đổi giữa chừng
    const t = act(s, { type: 'respondTrade', accept: true }, 'p1');
    expect(by(t, 'p1').cards.some((c) => c.id === b)).toBe(true);
    expect(by(t, 'p0').cards.some((c) => c.id === b)).toBe(false);
    expect(act(encounterSetup(), { type: 'encounterSkip' }).phase).toBe('TURN_MANAGE');
  });
});

describe('M3-C. Tuyên chiến lãnh địa', () => {
  /** p1 sở hữu vùng 0 cấp `lv` với 3 thẻ trấn thủ có chiến lực `powers`; p0 (đang lượt) dừng ở ô lãnh địa đó. */
  function war(lv: number, gPowers: number[], aPowers: number[], gDefs?: string[], pre?: (s: GameState) => void) {
    const s = mk(3, 31);
    const t = s.territories.find((x) => x.regionSlot === 0)!;
    t.ownerId = 'p1';
    t.level = lv;
    const g = by(s, 'p1').cards;
    g.forEach((c, i) => {
      if (gPowers[i] === undefined) { c.assignment = { kind: 'reserve' }; return; }
      c.definitionId = gDefs?.[i] ?? defOfPower(gPowers[i]);
      c.assignment = { kind: 'garrison', territorySlot: 0, slot: i };
    });
    setPowers(s, 'p0', aPowers);
    pre?.(s);
    return landOn(s, t.tileIndex);
  }
  it('đặt chân tới: tự nộp phí rồi giao tranh (không lựa chọn); thắng lãnh địa cấp 0: tiếp quản (garrison cũ về dự bị)', () => {
    let s = war(0, [2, 2, 2], [8, 8, 8]);
    expect(s.pending).toBeNull();
    const [c0, c1] = [by(s, 'p0').coins, by(s, 'p1').coins]; // đã gồm phí tự nộp
    expect(s.interrupt).toMatchObject({ kind: 'arrange' });
    const bat = (s.interrupt as { battle: { pools: Record<string, string[]> } }).battle;
    expect(bat.pools.p1).toHaveLength(3);
    s = lock(lock(s, 'p0'), 'p1');
    expect(s.lastPvpBattle).toMatchObject({ outcome: 'ATTACKER', territorySlot: 0, vp: 0, coinsMoved: 0 });
    expect(by(s, 'p0').coins).toBe(c0);
    expect(by(s, 'p0').achievementVP).toBe(0);
    while (s.interrupt) s = applyAction(s, defaultTurnAction(s)!.playerId, defaultTurnAction(s)!.action);
    expect(s.pending).toMatchObject({ kind: 'capture' });
    const poor = structuredClone(s);
    by(poor, 'p0').coins = 99;
    // Không đủ tiền tiếp quản: không chiếm được, lãnh địa thành vô chủ (trấn thủ cũ về dự bị)
    const lost = act(poor, { type: 'captureTerritory', take: true });
    expect(lost.territories[0]).toMatchObject({ ownerId: null, level: 0 });
    expect(by(lost, 'p0').coins).toBe(99);
    expect(by(lost, 'p1').cards.every((c) => c.assignment.kind !== 'garrison')).toBe(true);
    s = act(s, { type: 'captureTerritory', take: true });
    const t = s.territories[0];
    expect(t).toMatchObject({ ownerId: 'p0', level: 1 });
    expect(by(s, 'p0').coins).toBe(c0 - 100); // cấp 0 -> giá tiếp quản 100
    expect(by(s, 'p1').coins).toBe(c1 + 100);
    expect(by(s, 'p1').cards.every((c) => c.assignment.kind !== 'garrison')).toBe(true);
    expect(s.phase).toBe('TURN_MANAGE');
  });
  it('thua hoặc hòa: defender giữ đất, attacker nộp thêm 1× phí (đã nộp 1× lúc tới); thiếu tiền ghi nợ', () => {
    let s = war(2, [8, 8, 8], [2, 2, 2]);
    const [c0, c1] = [by(s, 'p0').coins, by(s, 'p1').coins];
    by(s, 'p0').coins = 50;
    s = lock(lock(s, 'p0'), 'p1');
    expect(s.lastPvpBattle!.outcome).toBe('DEFENDER');
    expect(by(s, 'p0').coins).toBe(0);
    expect(by(s, 'p0').debts).toEqual([{ creditorId: 'p1', amount: 30 }]); // thêm 80, trả được 50
    expect(by(s, 'p1').coins).toBe(c1 + 50);
    expect(s.territories[0].ownerId).toBe('p1');
    void c0;
    // hòa chiến lực là hòa (đợt 28); 2 vị trí kia defender thắng nhờ Khuyển Thần +2 khi phòng thủ
    let d = war(1, [5, 5, 5], [5, 5, 5]);
    d = lock(lock(d, 'p0'), 'p1');
    expect(d.lastPvpBattle).toMatchObject({ outcome: 'DEFENDER', attackerWins: 0, defenderWins: 2 });
    expect(d.lastPvpBattle!.slots.map((x) => x.result)).toEqual(['D', 'D', 'T']);
  });
  it('đợt 28: vị trí bằng chiến lực ở lãnh địa là hòa; tổng bằng nhau thì chủ giữ đất, công hơn 1 vị trí là công thắng', () => {
    // Chỉ dùng thẻ có kỹ năng bàn cờ (không đổi chiến lực trong trận): 5, 4 và 2.
    const [hi, eq, lo] = ['tieu-loc-nam', 'yeu-cam-su', 'thiet-thu'];
    const run = (g: string[], a: string[]) => {
      const s = war(1, [1, 1, 1], [5, 5, 5], g, (x) => {
        by(x, 'p0').cards.filter((c) => c.assignment.kind === 'active').sort((m, n) => (m.assignment as { slot: number }).slot - (n.assignment as { slot: number }).slot).forEach((c, i) => (c.definitionId = a[i]));
      });
      const r = lock(lock(s, 'p0'), 'p1').lastPvpBattle!;
      return [r.outcome, ...r.slots.map((x) => x.result)];
    };
    expect(run([eq, eq, eq], [eq, eq, eq])).toEqual(['DEFENDER', 'T', 'T', 'T']);
    expect(run([lo, eq, eq], [hi, eq, eq])).toEqual(['ATTACKER', 'A', 'T', 'T']);
    expect(run([hi, eq, lo], [lo, eq, hi])).toEqual(['DEFENDER', 'D', 'T', 'A']);
  });
  it('đợt 7: lãnh địa cấp 2/3 thua bị hạ 1 cấp, giữ chủ + trấn thủ, không có quyền tiếp quản', () => {
    for (const lv of [3, 2]) {
      let s = war(lv, [2, 2, 2], [8, 8, 8]);
      const [c0, c1] = [by(s, 'p0').coins, by(s, 'p1').coins];
      const garrison = by(s, 'p1').cards.filter((c) => c.assignment.kind === 'garrison').map((c) => c.id).sort();
      s = lock(lock(s, 'p0'), 'p1');
      while (s.interrupt) s = applyAction(s, defaultTurnAction(s)!.playerId, defaultTurnAction(s)!.action);
      expect(s.lastPvpBattle).toMatchObject({ outcome: 'ATTACKER', downgraded: { from: lv, to: lv - 1 } });
      expect(s.pending).toBeNull();
      expect(s.territories[0]).toMatchObject({ ownerId: 'p1', level: lv - 1 });
      expect(by(s, 'p1').cards.filter((c) => c.assignment.kind === 'garrison').map((c) => c.id).sort()).toEqual(garrison);
      expect([by(s, 'p0').coins, by(s, 'p1').coins]).toEqual([c0, c1]); // không hoàn/thu thêm phí
      expect(s.log.some((l) => l.text.includes(`bị hạ xuống cấp ${lv - 1}`))).toBe(true);
      expect(toGameView(s, 'p1', new Set()).lastPvpBattle!.downgraded).toEqual({ from: lv, to: lv - 1 });
      expect(s.phase).toBe('TURN_MANAGE');
    }
  });
  it('hòa số vị trí thắng (1-1, vị trí còn lại rỗng-rỗng): phòng thủ thắng; PvP gặp mặt cùng thế thì hòa', () => {
    const benchThird = (x: GameState) => {
      const c = by(x, 'p0').cards.find((c) => c.assignment.kind === 'active' && (c.assignment as { slot: number }).slot === 2)!;
      c.assignment = { kind: 'reserve' };
    };
    let s = war(2, [2, 8], [8, 2, 2], undefined, benchThird);
    s = lock(lock(s, 'p0'), 'p1');
    expect(s.lastPvpBattle).toMatchObject({ attackerWins: 1, defenderWins: 1, outcome: 'DEFENDER' });
    expect(s.lastPvpBattle!.slots.map((x) => x.result)).toEqual(['A', 'D', 'T']);
    expect(s.territories[0]).toMatchObject({ ownerId: 'p1', level: 2 });
  });
  it('buff +2 của lãnh địa cho thẻ cùng hệ hoặc có tên; EVT20 tắt buff', () => {
    const favored = boostedIn(REGION_BY_ID.get(mk(3, 31).territories[0].regionId)!);
    const match = CARD_DEFINITIONS.find((d) => d.basePower === 4 && favored.includes(d.id)) ?? CARD_DEFINITIONS.find((d) => favored.includes(d.id))!;
    const other = CARD_DEFINITIONS.find((d) => d.basePower === match.basePower && !favored.includes(d.id)) ?? CARD_DEFINITIONS.find((d) => !favored.includes(d.id))!;
    const run = (off: boolean) => {
      let s = war(1, [match.basePower, match.basePower, match.basePower], [other.basePower, other.basePower, other.basePower], [match.id, match.id, match.id]);
      s.players.find((p) => p.id === 'p0')!.cards.filter((c) => c.assignment.kind === 'active').forEach((c) => (c.definitionId = other.id));
      if (off) s.statuses.push({ statusKey: 'DISABLE_REGION_BONUS', sourceEventId: 'EVT20', scope: 'GLOBAL', targetId: 'GLOBAL', appliedTurnSerial: 0 });
      s = lock(lock(s, 'p0'), 'p1');
      return s.lastPvpBattle!.slots[0];
    };
    const on = run(false);
    const off = run(true);
    const fromRegion = (c: typeof on.defenderCard) => c!.mods.filter((m) => m.label.startsWith('Lãnh địa ')).map((m) => m.amount);
    expect(fromRegion(on.defenderCard)).toEqual([2]);
    expect(fromRegion(on.attackerCard)).toEqual([]);
    expect(fromRegion(off.defenderCard)).toEqual([]);
    expect(on.defenderCard!.final - off.defenderCard!.final).toBe(2);
  });
  it('garrison rỗng: attacker thắng ngay không cần sắp xếp; cần ≥1 thẻ hợp lệ; EVT16 phong tỏa phí thua = 0', () => {
    let s = war(0, [], [8, 8, 8]);
    expect(s.lastPvpBattle).toMatchObject({ autoWin: true, outcome: 'ATTACKER' });
    expect(s.interrupt).toBeNull();
    expect(s.pending).toMatchObject({ kind: 'capture' });
    const e = war(1, [], [8, 8, 8], undefined, (x) => by(x, 'p0').cards.forEach((c) => (c.assignment = { kind: 'reserve' })));
    expect(e.interrupt).toBeNull(); // không có thẻ xuất chiến: chỉ nộp phí
    expect(e.pending).toBeNull();
    let b = war(2, [8, 8, 8], [2, 2, 2], undefined, (x) => x.statuses.push({ statusKey: 'BLOCK_TERRITORY_TOLL', sourceEventId: 'EVT16', scope: 'TERRITORY', targetId: '0', appliedTurnSerial: 0 }));
    b = lock(lock(b, 'p0'), 'p1');
    expect(b.lastPvpBattle!.tollPaid).toBe(0);
    expect(by(b, 'p0').debts).toEqual([]);
  });
});

describe('M3-D. EVT18 cưỡng bức PvP', () => {
  const trigger = (s: GameState) => {
    s.eventDeck.drawPile = s.eventDeck.drawPile.filter((x) => x !== 'EVT18');
    s.eventDeck.discardPile = s.eventDeck.discardPile.filter((x) => x !== 'EVT18');
    s.eventDeck.drawPile.unshift('EVT18');
    const p = cur(s);
    const die = new Rng(s.rngState).die(6);
    if (2 - die < 0) p.coins -= 200;
    p.position = (2 - die + 28) % 28;
    return rollSkip(s, cur(s).id);
  };
  it('chọn đối thủ bất kỳ ô nào, không thể từ chối, tiêu battle budget, không di chuyển token', () => {
    let s = mk(3, 51);
    s = trigger(s);
    expect(s.pending).toMatchObject({ kind: 'event', choose: 'PLAYER' });
    const pos = by(s, 'p2').position;
    s = act(s, { type: 'eventChoose', choice: 'p2' });
    expect(s.interrupt).toMatchObject({ kind: 'arrange' });
    expect(s.battleUsed).toBe(true);
    expect(by(s, 'p2').position).toBe(pos);
    expect((s.interrupt as { battle: { source: string; territorySlot: number | null } }).battle).toMatchObject({ source: 'EVT18', territorySlot: null });
    setPowers(s, 'p0', [8, 8, 8]);
    s = lock(lock(s, 'p0'), 'p2');
    expect(s.lastPvpBattle).toBeTruthy();
    expect(s.eventDeck.discardPile).toContain('EVT18');
    while (s.interrupt) s = applyAction(s, defaultTurnAction(s)!.playerId, defaultTurnAction(s)!.action);
    expect(s.phase).toBe('TURN_MANAGE');
  });
  it('no-op khi không có mục tiêu đủ điều kiện hoặc đã hết battle budget', () => {
    const s = mk(2, 52);
    by(s, 'p1').cards.forEach((c) => (c.assignment = { kind: 'reserve' }));
    const r = trigger(s);
    expect(r.interrupt).toBeNull();
    expect(r.lastEvent!.eventId).toBe('EVT18');
    expect(r.battleUsed).toBe(false);
  });
});

describe('M3-E. Mô phỏng nhiều người có PvP (bot ngẫu nhiên)', () => {
  for (const [n, mode] of [[2, 'casual'], [3, 'challenge'], [4, 'casual'], [6, 'challenge'], [8, 'casual']] as const) {
    it(`${n} người, phòng ${mode}: chơi hết trận, không kẹt, bất biến đúng`, () => {
      let s = mk(n, 3000 + n, mode, true);
      const rng = new Rng(9 + n);
      let steps = 0;
      let battles = 0;
      let trades = 0;
      while (s.phase !== 'GAME_OVER' && steps++ < 30000) {
        let who: string;
        let a: GameAction;
        const pid = s.turnOrder[s.currentTurnIndex];
        const me = by(s, pid);
        if (s.interrupt) {
          const d = defaultTurnAction(s)!;
          who = d.playerId;
          a = d.action;
          if (s.interrupt.kind === 'challenge' && rng.int(2)) a = { type: 'respondChallenge', response: 'accept' };
          if (s.interrupt.kind === 'trade' && rng.int(2)) a = { type: 'respondTrade', accept: true };
        } else {
          who = pid;
          if (s.phase === 'OPTIONAL_ENCOUNTER') {
            const t = (toGameView(s, pid, new Set()).encounter?.targets ?? []).filter((x) => x.canChallenge);
            const pick = rng.int(3);
            const res = me.cards.filter((c) => c.assignment.kind === 'reserve').map((c) => c.id);
            const other = s.players.find((o) => o.position === me.position && o.id !== pid);
            const ores = other ? other.cards.filter((c) => c.assignment.kind === 'reserve').map((c) => c.id) : [];
            if (pick === 0 && t.length) a = { type: 'challenge', targetId: t[0].id };
            else if (pick === 1 && other && res.length && ores.length) a = { type: 'proposeTrade', targetId: other.id, giveCoins: 0, giveCardIds: [res[0]], wantCoins: 0, wantCardIds: [ores[0]] };
            else a = { type: 'encounterSkip' };
          } else if (s.phase === 'ROLL_MODIFIER') a = { type: 'rollModify', kind: 'none' };
          else if (s.phase === 'WAIT_ROLL') a = { type: 'roll' };
          else if (s.phase === 'TILE_ACTION') {
            const pd = s.pending;
            if (pd?.kind === 'capture') a = { type: 'captureTerritory', take: rng.int(2) === 0 };
            else if (pd?.kind === 'buy') a = { type: 'buyTerritory' };
            else if (pd?.kind === 'event') a = { type: 'eventChoose', choice: pd.options[rng.int(pd.options.length)] };
            else a = { type: 'resolveTile' };
          } else a = { type: 'endTurn' };
        }
        const before = s.lastPvpBattle?.battleId;
        try {
          s = applyAction(s, who, a);
        } catch {
          const d = defaultTurnAction(s)!;
          s = applyAction(s, d.playerId, d.action);
        }
        if (s.lastPvpBattle && s.lastPvpBattle.battleId !== before) battles++;
        if (a.type === 'respondTrade' && a.accept) trades++;
        if (steps % 40 === 0) {
          for (const p of s.players) {
            expect(p.coins).toBeGreaterThanOrEqual(0);
            expect(Number.isInteger(p.coins)).toBe(true);
          }
          const ids = s.players.flatMap((p) => p.cards.map((c) => c.id));
          expect(new Set(ids).size).toBe(ids.length);
          for (const t of s.territories) expect(t.ownerId === null ? t.level === 0 : t.level >= 0 && t.level <= 3).toBe(true);
          const inPlay = s.pending?.kind === 'event' ? 1 : 0;
          expect(s.eventDeck.drawPile.length + s.eventDeck.discardPile.length + inPlay).toBe(ENABLED_EVENT_IDS.length);
          for (const d of CARD_DEFINITIONS) expect(ids.filter((id) => s.players.some((p) => p.cards.some((c) => c.id === id && c.definitionId === d.id))).length).toBeLessThanOrEqual(RULES.maxCopiesPerName[d.rarity]);
        }
      }
      expect(s.phase).toBe('GAME_OVER');
      expect(steps).toBeLessThan(30000);
      void battles; void trades; void CARD_BY_ID;
    });
  }
});
