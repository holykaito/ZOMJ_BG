import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
/** Đợt 25: Linh Khố đáo hạn sau 2 vòng; nhật ký PvP ghi W/L/T, không nhắc phần thưởng khi không có. */
import {
  CARD_DEFINITIONS, RULES, Rng, applyAction, createGame,
  type GameAction, type GameState, type RoomSettings,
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
  return landOn(s, 0);
};
const lock = (s: GameState, who: string, order?: (string | null)[]) => act(s, { type: 'lockLineup', order: order ?? (s.interrupt && s.interrupt.kind === 'arrange' ? s.interrupt.battle.lineups[who] : [null, null, null]) }, who);

const fight = (a: number[], d: number[], prep?: (s: GameState) => void) => {
  let s = act(encounterSetup(), { type: 'challenge', targetId: 'p1' });
  setPowers(s, 'p0', a);
  setPowers(s, 'p1', d);
  s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
  prep?.(s);
  s = lock(lock(s, 'p0'), 'p1');
  return { s, line: s.log.map((l) => l.text).find((t) => t.startsWith('⚔️ N0 vs N1:'))! };
};

describe('Đợt 25', () => {
  it('Linh Khố: gửi vòng N nhận ở vòng N + 2', () => {
    expect(RULES.specialTiles.vault.roundsToMature).toBe(2);
  });

  it('nhật ký PvP: thắng ghi W/W/W và phần nhận được', () => {
    expect(fight([8, 8, 8], [2, 2, 2]).line).toMatch(/^⚔️ N0 vs N1: W\/W\/W → N0 THẮNG\. N0: \+100 linh thạch, \+1 VP\./);
  });

  it('nhật ký PvP: đối thủ hết tiền thì không ghi "+0 linh thạch"', () => {
    const { s, line } = fight([8, 8, 8], [2, 2, 2], (g) => (by(g, 'p1').coins = 0));
    expect(s.lastPvpBattle!.coinsMoved).toBe(0);
    expect(line).toContain('N0: +1 VP.');
    expect(line).not.toMatch(/linh thạch/);
  });

  it('nhật ký PvP: hòa thì không nhắc phần thưởng', () => {
    const { s, line } = fight([5, 5, 5], [5, 5, 5]);
    expect(s.lastPvpBattle!.outcome).toBe('DRAW');
    expect(line).toMatch(/→ HÒA\./);
    expect(line).not.toMatch(/thưởng|linh thạch/);
  });
});
