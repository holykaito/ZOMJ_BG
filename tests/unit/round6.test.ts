import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import { CARD_DEFINITIONS, RULES, Rng, applyAction, createGame, defaultTurnAction, forfeitPlayer, toGameView, type GameAction, type GameState, type RoomSettings } from '@zomj/game-core';

/** Đợt 6: thoát trận / mất kết nối bị xử thua; thắng Yêu quái khi thắng nhiều vị trí hơn thua. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);

describe('Đợt 6: xử thua khi thoát trận', () => {
  it('người không đang lượt: rời bàn, lãnh địa về vô chủ, thẻ trả kho, xếp ở outPlayers', () => {
    const s = mk(3);
    const victim = s.turnOrder[1];
    const t = s.territories[0];
    t.ownerId = victim;
    t.level = 2;
    s.players[0].debts.push({ creditorId: victim, amount: 50 });
    const n = forfeitPlayer(s, victim, 'leave');
    expect(n.players.map((p) => p.id)).not.toContain(victim);
    expect(n.turnOrder).not.toContain(victim);
    expect(n.territories[0]).toMatchObject({ ownerId: null, level: 0 });
    expect(n.players[0].debts).toHaveLength(0);
    expect(n.out).toHaveLength(1);
    expect(cur(n).id).toBe(cur(s).id);
    expect(n.phase).toBe(s.phase);
    expect(toGameView(n, n.players[0].id, new Set()).outPlayers[0].id).toBe(victim);
    // vẫn chơi tiếp được
    expect(() => act(n, { type: 'roll' })).not.toThrow();
  });
  it('người đang lượt bỏ cuộc: lượt chuyển cho người kế', () => {
    const s = mk(3);
    const first = cur(s).id;
    const next = s.turnOrder[1];
    const n = forfeitPlayer(s, first, 'disconnect');
    expect(cur(n).id).toBe(next);
    expect(n.phase).toBe('WAIT_ROLL');
  });
  it('người cuối vòng bỏ cuộc khi đang lượt: sang vòng mới', () => {
    let s = mk(3);
    // Kết thúc lượt bằng hành động mặc định (tương tác chen ngang tùy RNG cũng được xử lý).
    const finish = (x: GameState) => {
      const serial = x.turnSerial;
      for (let g = 0; g < 40 && x.turnSerial === serial; g++) {
        const d = defaultTurnAction(x)!;
        x = applyAction(x, d.playerId, d.action);
      }
      return x;
    };
    s = finish(rollSkip(s, cur(s).id));
    s = finish(rollSkip(s, cur(s).id));
    const last = cur(s).id;
    expect(s.turnOrder.indexOf(last)).toBe(2);
    const n = forfeitPlayer(s, last, 'leave');
    expect(n.tableRound).toBe(s.tableRound + 1);
    expect(cur(n).id).toBe(n.turnOrder[0]);
  });
  it('còn 1 người thì người đó thắng ngay', () => {
    const s = mk(2);
    const n = forfeitPlayer(s, s.turnOrder[0], 'leave');
    expect(n.phase).toBe('GAME_OVER');
    expect(n.winnerIds).toEqual([s.turnOrder[1]]);
  });
});

describe('Đợt 6: Yêu quái thắng khi thắng nhiều vị trí hơn thua', () => {
  it('1 thắng 2 hòa = THẮNG', () => {
    let s = mk(3, 6);
    const p = cur(s);
    const powers = [3, 2, 2];
    p.cards.filter((c) => c.assignment.kind === 'active').forEach((c, i) => (c.definitionId = CARD_DEFINITIONS.find((d) => d.basePower === powers[i] && !d.effectKey.includes('weaken') && d.effectKey !== 'revive_ally')!.id));
    const die = new Rng(s.rngState).die(RULES.board.diceSides);
    p.position = (4 - die + 28) % 28;
    s = rollSkip(s, p.id);
    expect(s.pending?.kind).toBe('monster');
    (s.pending as { powers: number[] }).powers = [2, 2, 2];
    const order = [0, 1, 2].map((i) => cur(s).cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i)!.id);
    s = act(s, { type: 'monsterFight', order });
    const r = s.lastMonsterBattle!;
    expect(r.wins).toBeLessThan(2);
    expect(r.wins).toBeGreaterThan(r.losses);
    expect(r.outcome).toBe('WIN');
  });
});
