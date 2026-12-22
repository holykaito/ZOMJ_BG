import { settleRaid } from './_raid';
import { describe, expect, it } from 'vitest';
import { rollSkip } from './_roll';
import {
  BOSS_CONFIG, RULES, Rng, applyAction, bossDefaultSupport, createGame, eligibleBossSupport,
  type CardInstance, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt 8: thẻ hỗ trợ (vị trí thứ 4) trong trận Boss. */
const settings: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 2, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
// Thẻ không có kỹ năng trong trận và không thuộc hệ được BOSS04 cộng +1 (đợt 23).
const defOfPower = (n: number) => ({ 2: 'toa-phu', 3: 'thanh-oa-tu-khi', 4: 'di-tan-chan-thien' })[n]!;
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
  it('cấu hình bật; đội Boss lấy từ xuất chiến + dự bị (không trấn thủ); vị trí 4 mặc định = thẻ mạnh nhất còn lại', () => {
    expect(BOSS_CONFIG.supportSlotEnabled).toBe(true);
    const s = setup();
    const p = cur(s);
    expect(eligibleBossSupport(p, s)).toHaveLength(5);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    expect(bossDefaultSupport(s, p, order)).toBe(`${p.id}-r4`);
    expect(bossDefaultSupport(s, p, [order[0], null, order[2]])).toBeNull();
  });
  it('đánh với thẻ hỗ trợ: vị trí giữa = thẻ + hỗ trợ; người bị ép (hết giờ) tự xếp mặc định', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order, support: `${p.id}-r2` }));
    const mid = w.lastBossBattle!.slots[1];
    expect(mid.supportCardId).toBe(`${p.id}-r2`);
    expect(mid.playerFinal).toBe(5);
    const raid = w.lastBossRaid![0].slots[1];
    expect(raid.supportBase).toBe(4); // hết giờ: người bị ép tự xếp, thẻ mạnh nhất còn lại ở vị trí 4
    // thẻ hỗ trợ vẫn ở dự bị sau trận
    expect(w.players.find((x) => x.id === p.id)!.cards.find((c) => c.id === `${p.id}-r2`)!.assignment.kind).toBe('reserve');
  });
  it('đợt 8b: được đưa thẻ dự bị vào 3 vị trí chính, thẻ xuất chiến xuống vị trí 4', () => {
    const s = setup();
    const p = cur(s);
    const act = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: [act[0], `${p.id}-r4`, act[2]], support: act[1] }));
    expect(w.lastBossBattle!.slots[1].playerFinal).toBe(7);
    expect(w.lastBossBattle!.slots[1].supportCardId).toBe(act[1]);
  });
  it('từ chối vị trí 4 không hợp lệ: thẻ trùng, thẻ trấn thủ, thẻ người khác, hoặc vị trí giữa trống', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const fight = (o: (string | null)[], support: string) => () => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: o, support });
    expect(fight([order[0], null, order[2]], `${p.id}-r4`)).toThrow(/vị trí giữa/);
    expect(fight(order, order[0])).toThrow(/trùng/);
    const other = s.players.find((x) => x.id !== p.id)!;
    expect(fight(order, `${other.id}-r4`)).toThrow(/không hợp lệ/);
    const g = p.cards.find((c) => c.id === `${p.id}-r2`)!;
    g.assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    expect(fight(order, g.id)).toThrow(/không hợp lệ/);
  });
  it('không gửi support (client cũ) vẫn đánh như trước', () => {
    const s = setup();
    const p = cur(s);
    const order = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order }));
    expect(w.lastBossBattle!.slots[1].supportCardId).toBeUndefined();
    expect(w.lastBossBattle!.slots[1].playerFinal).toBe(3);
  });
});
