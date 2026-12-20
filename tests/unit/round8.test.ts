import { describe, expect, it } from 'vitest';
import { rollSkip } from './_roll';
import {
  BOSS_CONFIG, CARD_DEFINITIONS, RULES, Rng, applyAction, bossDefaultSupport, createGame, eligibleBossSupport,
  type CardInstance, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt 8: thẻ hỗ trợ (vị trí thứ 4) trong trận Boss. */
const settings: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 2, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;
function landOn(s: GameState, tile: number): GameState {
  const pid = s.turnOrder[s.currentTurnIndex];
  const p = s.players.find((x) => x.id === pid)!;
  p.position = (tile - new Rng(s.rngState).die(RULES.board.diceSides) + 28) % 28;
  return rollSkip(s, pid);
}
const addReserve = (s: GameState, pid: string, power: number, id: string) => {
  const p = s.players.find((x) => x.id === pid)!;
  p.cards.push({ ...p.cards[0], id, definitionId: defOfPower(power), assignment: { kind: 'reserve' } } as CardInstance);
  return id;
};
function setup() {
  const s = mk(2);
  s.bosses.find((b) => b.tileIndex === 7)!.definitionId = 'BOSS04';
  for (const p of s.players) p.cards.forEach((c) => { c.definitionId = defOfPower(3); });
  for (const p of s.players) { addReserve(s, p.id, 2, `${p.id}-r2`); addReserve(s, p.id, 4, `${p.id}-r4`); }
  const landed = landOn(s, 7);
  return landed;
}

describe('Đợt 8: thẻ hỗ trợ Boss chính', () => {
  it('cấu hình bật; chỉ thẻ dự bị mới làm hỗ trợ được; mặc định chọn thẻ dự bị mạnh nhất', () => {
    expect(BOSS_CONFIG.supportSlotEnabled).toBe(true);
    const s = setup();
    const p = cur(s);
    expect(eligibleBossSupport(p, s).map((c) => c.id).sort()).toEqual([`${p.id}-r2`, `${p.id}-r4`]);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    expect(bossDefaultSupport(s, p, order)).toBe(`${p.id}-r4`);
    expect(bossDefaultSupport(s, p, [order[0], null, order[2]])).toBeNull();
  });
  it('đánh với thẻ hỗ trợ: vị trí giữa = thẻ + hỗ trợ; người bị ép cũng tự có hỗ trợ', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const w = applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order, support: `${p.id}-r2` });
    const mid = w.lastBossBattle!.slots[1];
    expect(mid.supportCardId).toBe(`${p.id}-r2`);
    expect(mid.playerFinal).toBe(5);
    const raid = w.lastBossRaid![0].slots[1];
    expect(raid.supportBase).toBe(4);
    expect(raid.playerFinal).toBe(7);
    // thẻ hỗ trợ vẫn ở dự bị sau trận
    expect(w.players.find((x) => x.id === p.id)!.cards.find((c) => c.id === `${p.id}-r2`)!.assignment.kind).toBe('reserve');
  });
  it('từ chối hỗ trợ không hợp lệ: thẻ xuất chiến, thẻ người khác, hoặc vị trí giữa trống', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const fight = (o: (string | null)[], support: string) => () => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: o, support });
    expect(fight([order[0], null, order[2]], `${p.id}-r4`)).toThrow(/vị trí giữa/);
    expect(fight([null, order[1], order[2]], order[0])).toThrow(/dự bị/);
    const other = s.players.find((x) => x.id !== p.id)!;
    expect(fight(order, `${other.id}-r4`)).toThrow(/dự bị/);
  });
  it('không gửi support (client cũ) vẫn đánh như trước', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const w = applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order });
    expect(w.lastBossBattle!.slots[1].supportCardId).toBeUndefined();
    expect(w.lastBossBattle!.slots[1].playerFinal).toBe(3);
  });
});
