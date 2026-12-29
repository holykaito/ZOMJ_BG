import { describe, expect, it } from 'vitest';
import { rollSkip } from './_roll';
import {
  RULES, Rng, applyAction, botAction, createGame, defaultTurnAction, monsterWinCoins, toGameView,
  type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt 35 (Toàn): Boss +1 VP, Yêu quái thưởng tăng theo vòng, Đấu Linh Đài ép giao tranh. */
const mk = (mode: RoomSettings['mode'] = 'casual', n = 3, seed = 21) =>
  createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: { maxPlayers: 8, mode, restEnabled: false, manualRegionIds: null }, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);
const ARENA = RULES.board.tiles.find((t) => t.type === 'arena')!.index;
const land = (s: GameState) => {
  cur(s).position = (ARENA - new Rng(s.rngState).die(6) + 28) % 28;
  return rollSkip(s, cur(s).id);
};
const others = (s: GameState) => s.players.filter((p) => p.id !== cur(s).id).map((p) => p.id);

describe('Đấu Linh Đài', () => {
  for (const mode of ['casual', 'challenge'] as const)
    it(`phòng ${mode}: ép đối thủ ở ô khác, vào thẳng xếp đội, thắng nhận thưởng PvP trực tiếp`, () => {
      let s = land(mk(mode));
      expect(ARENA).toBe(16);
      expect(s.pending).toEqual({ kind: 'arena', options: others(s) });
      const me = cur(s).id;
      const foe = others(s)[1];
      expect(toGameView(s, me, new Set()).pending!.arenaTargets).toEqual(others(s));
      const pos = s.players.find((p) => p.id === foe)!.position;
      s = act(s, { type: 'arenaDuel', targetId: foe });
      expect(s.interrupt).toMatchObject({ kind: 'arrange', battle: { source: 'ARENA', attackerId: me, defenderId: foe, territorySlot: null } });
      expect(() => applyAction(s, foe, { type: 'respondChallenge', response: 'decline' })).toThrow();
      expect(s.players.find((p) => p.id === foe)!.position).toBe(pos);
      cur(s).cards.forEach((c) => (c.runtimePowerBonus = 20));
      const vp = cur(s).achievementVP;
      while (s.interrupt) { const d = defaultTurnAction(s)!; s = applyAction(s, d.playerId, d.action); }
      expect(s.lastPvpBattle).toMatchObject({ source: 'ARENA', outcome: 'ATTACKER', vp: 1, coinsMoved: RULES.combat.pvpDirectReward });
      expect(s.players.find((p) => p.id === me)!.achievementVP).toBe(vp + 1);
    });

  it('bỏ qua được; hết giờ cũng là bỏ qua; mục tiêu sai bị từ chối', () => {
    const s = land(mk());
    expect(() => act(s, { type: 'arenaDuel', targetId: cur(s).id })).toThrow();
    expect(() => act(s, { type: 'arenaDuel', targetId: 'zzz' })).toThrow();
    const r = act(s, defaultTurnAction(s)!.action);
    expect(r.pending).toBeNull();
    expect(r.interrupt).toBeNull();
    expect(r.phase).toBe('TURN_MANAGE');
  });

  it('không chọn được người đã đấu trong vòng, người không có thẻ xuất chiến', () => {
    let s = mk();
    const [a, b] = others(s);
    s.pairLog.push(`${s.tableRound}:${[cur(s).id, a].sort().join('|')}`);
    s = land(s);
    expect(s.pending).toEqual({ kind: 'arena', options: [b] });
    s = mk();
    s.players.forEach((p) => p.id !== cur(s).id && p.cards.forEach((c) => (c.assignment = { kind: 'reserve' })));
    s = land(s);
    expect(s.pending).toBeNull();
    expect(s.log.some((l) => /Đấu Linh Đài nhưng/.test(l.text))).toBe(true);
  });

  it('bot có đội áp đảo thì ép đối thủ giao tranh', () => {
    const s = land(mk());
    cur(s).cards.forEach((c) => (c.runtimePowerBonus = 20));
    expect(botAction(s, cur(s).id, defaultTurnAction(s)!.action)).toMatchObject({ type: 'arenaDuel' });
    const def = defaultTurnAction(s)!.action;
    expect(botAction(s, cur(s).id, def, { away: true })).toBe(def);
  });
});

describe('Thưởng', () => {
  it('Boss +1 VP; Yêu quái 120, +10 mỗi vòng, tối đa 300', () => {
    expect(RULES.gameEnd.bossWinVP).toBe(1);
    expect([1, 2, 10, 19, 20].map(monsterWinCoins)).toEqual([120, 130, 210, 300, 300]);
  });
});
