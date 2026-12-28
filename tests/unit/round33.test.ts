import { describe, expect, it } from 'vitest';
import { RULES, Rng, applyAction, botAction, createGame, defaultTurnAction, ownershipVP, tollQuote, type GameAction, type GameState } from '@zomj/game-core';
import { rollSkip } from './_roll';
import { legacyHands } from './_legacy';

/** Đợt 33 (Toàn): phá lãnh địa về cấp 0 rồi mới chiếm; không nâng cấp trong lượt vừa sở hữu; nâng cấp +2 VP. */
const mk = (seed = 21) => legacyHands(createGame({ players: ['p0', 'p1', 'p2'].map((id, i) => ({ id, name: id, seat: i })), settings: { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null }, seed }));
const curId = (s: GameState) => s.turnOrder[s.currentTurnIndex];
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction) => applyAction(s, curId(s), a);
const landOn = (s: GameState, tile: number) => {
  by(s, curId(s)).position = (tile - new Rng(s.rngState).die(6) + 28) % 28;
  return rollSkip(s, curId(s));
};
/** Người đang lượt đánh vùng 0 (ô 3) của người khác, không trấn thủ nên thắng ngay. */
const raid = (level: number, prev?: GameState) => {
  const s = prev ?? mk();
  const foe = s.players.find((p) => p.id !== curId(s))!.id;
  Object.assign(s.territories[0], { ownerId: foe, level });
  return { s: landOn(s, 3), foe };
};

describe('Phá và chiếm lãnh địa', () => {
  it.each([[3, 2], [2, 1], [1, 0]])('thắng lãnh địa cấp %i: về cấp %i, vẫn của chủ cũ, không được tiếp quản', (from, to) => {
    const { s, foe } = raid(from);
    expect(s.lastPvpBattle).toMatchObject({ outcome: 'ATTACKER', downgraded: { from, to } });
    expect(s.territories[0]).toMatchObject({ ownerId: foe, level: to });
    expect(s.pending).toBeNull();
  });

  it('thắng lãnh địa cấp 0: không phí, được tiếp quản thành cấp 1 và chưa nâng cấp được trong lượt đó', () => {
    const { s, foe } = raid(0);
    expect(tollQuote(s, s.territories[0])).toBe(0);
    expect(s.pending).toEqual({ kind: 'capture', territorySlot: 0 });
    const [me, before] = [curId(s), by(s, foe).coins];
    by(s, me).coins = 2000;
    const t = act(s, { type: 'captureTerritory', take: true });
    expect(t.territories[0]).toMatchObject({ ownerId: me, level: 1 });
    expect(by(t, foe).coins).toBe(before + 100);
    expect(() => act(t, { type: 'upgrade', territorySlot: 0 })).toThrow(/vừa sở hữu/);
  });

  it('chủ về lãnh địa cấp 0: không có thưởng ghé, dựng lại cấp 1 được', () => {
    let s = mk();
    const me = curId(s);
    Object.assign(s.territories[0], { ownerId: me, level: 0 });
    s = landOn(s, 3);
    expect(s.pending).toEqual({ kind: 'upgrade', territorySlot: 0 });
    const c = by(s, me).coins;
    s = act(s, { type: 'upgrade', territorySlot: 0 });
    expect(s.territories[0].level).toBe(1);
    expect(by(s, me).coins).toBe(c - RULES.territory.upgradeCosts['1']);
  });
});

describe('Nâng cấp lãnh địa', () => {
  it('mua: cấp 1, không nâng cấp trong lượt mua (kể cả bot); lượt sau về lại thì được', () => {
    let s = landOn(mk(), 3);
    const me = curId(s);
    by(s, me).coins = 3000;
    s = act(s, { type: 'buyTerritory' });
    expect(s.territories[0]).toMatchObject({ ownerId: me, level: 1 });
    expect(() => act(s, { type: 'upgrade', territorySlot: 0 })).toThrow(/vừa sở hữu/);
    for (let i = 0; i < 10 && curId(s) === me; i++) {
      const a = botAction(s, me, defaultTurnAction(s)!.action);
      expect(a.type).not.toBe('upgrade');
      s = applyAction(s, me, a);
    }
    expect(curId(s)).not.toBe(me);
    for (let i = 0; i < 80 && !(curId(s) === me && s.phase === 'WAIT_ROLL'); i++) { const d = defaultTurnAction(s)!; s = applyAction(s, d.playerId, d.action); }
    // Các lượt ở giữa có thể đổi lãnh địa: đặt lại trạng thái cần thử, giữ nguyên dấu lượt mua.
    Object.assign(s.territories[0], { ownerId: me, level: 1 });
    by(s, me).coins = 3000;
    s = landOn(s, 3);
    expect(s.pending).toEqual({ kind: 'upgrade', territorySlot: 0 });
    expect(act(s, { type: 'upgrade', territorySlot: 0 }).territories[0].level).toBe(2);
  });

  it('VP sở hữu theo cấp 0/1/2/3 là 0/1/3/5', () => {
    const s = mk();
    s.territories[0].ownerId = 'p0';
    expect([0, 1, 2, 3].map((lv) => { s.territories[0].level = lv; return ownershipVP(s, 'p0'); })).toEqual([0, 1, 3, 5]);
  });
});
