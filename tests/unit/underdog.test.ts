import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, RULES, applyAction, createGame, isUnderdog, toGameView, type GameState, type RoomSettings } from '@zomj/game-core';

const settings: RoomSettings = { maxPlayers: 6, mode: 'casual', restEnabled: true, manualRegionIds: null };
/** p0 đang lượt, chờ gieo, đứng ô 0 (ô 1 là Triệu hồi); `vps` là VP thành tích từng người. */
function setup(vps: number[], round = 10, seed = 5): GameState {
  const s = createGame({ players: vps.map((_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
  s.tableRound = round;
  s.phase = 'WAIT_ROLL';
  s.currentTurnIndex = s.turnOrder.indexOf('p0');
  s.players.forEach((p, i) => { p.achievementVP = vps[i]; p.position = 0; for (const c of p.cards) c.assignment = { kind: 'reserve' }; });
  s.tiles.forEach((t, i) => { if (i >= 1 && i <= 6) t.type = i === 3 ? 'summon' : 'spring'; });
  return s;
}
/** Tỉ lệ gieo trúng ô Triệu hồi và tỉ lệ SSR khi trúng. */
function sample(base: GameState, n = 6000) {
  let hit = 0, ssr = 0;
  const faces = new Set<number>();
  for (let i = 0; i < n; i++) {
    const s = applyAction({ ...base, rngState: (i * 2654435761) >>> 0 }, 'p0', { type: 'roll' });
    faces.add(s.lastRoll!.value);
    if (s.players.find((p) => p.id === 'p0')!.position !== 3) continue;
    hit++;
    const cards = s.players.find((p) => p.id === 'p0')!.cards;
    if (CARD_BY_ID.get(cards[cards.length - 1].definitionId)!.rarity === 'SSR') ssr++;
  }
  return { hit: hit / n, ssr: ssr / hit, faces: faces.size };
}
const is = (s: GameState, id = 'p0') => isUnderdog(s, s.players.find((p) => p.id === id)!);

describe('Đợt 36 — hỗ trợ ngầm người yếu thế từ vòng 10', () => {
  it('ai là người yếu thế: từ vòng 10, kém từ 4 VP, có ít nhất nửa bàn hơn điểm', () => {
    expect(is(setup([0, 9, 9, 9], 9))).toBe(false);
    expect(is(setup([0, 9, 9, 9], 10))).toBe(true);
    expect(is(setup([6, 9, 9, 9]))).toBe(false);
    expect(is(setup([5, 9, 5, 5]))).toBe(false);
    expect(is(setup([5, 9, 7, 5]))).toBe(true);
    expect(is(setup([5, 9]))).toBe(true);
    expect(is(setup([9, 5]))).toBe(false);
  });
  it('tính cả VP lãnh địa đang sở hữu', () => {
    const s = setup([5, 9, 9, 9]);
    Object.assign(s.territories[0], { ownerId: 'p0', level: 2 });
    expect(is(s)).toBe(false);
  });
  it('xúc xắc nghiêng nhẹ về ô Triệu hồi và ra SSR nhiều hơn; người khác giữ nguyên', () => {
    const w = RULES.underdog.summonFaceWeight;
    const weak = sample(setup([0, 9, 9, 9]));
    const even = sample(setup([9, 9, 9, 9]));
    const early = sample(setup([0, 9, 9, 9], 9));
    expect(weak.faces).toBe(6);
    expect(weak.hit).toBeCloseTo(w / (5 + w), 1);
    expect(weak.hit).toBeGreaterThan(even.hit + 0.05);
    expect(even.hit).toBeGreaterThan(0.14);
    expect(even.hit).toBeLessThan(0.19);
    expect(early.hit).toBeLessThan(0.19);
    expect(even.ssr).toBeGreaterThan(0.11);
    expect(even.ssr).toBeLessThan(0.18);
    expect(weak.ssr).toBeGreaterThan(0.16);
    expect(weak.ssr).toBeLessThan(0.23);
  });
  it('kẹt Khe Nứt thì tung đều như thường', () => {
    const weak = setup([0, 9, 9, 9]), even = setup([9, 9, 9, 9]);
    for (const s of [weak, even]) { s.players[0].rift = { failedRolls: 0 }; s.tiles[0].type = 'rift'; }
    for (let i = 1; i < 200; i++) {
      const r = (s: GameState) => applyAction({ ...s, rngState: i * 7919 }, 'p0', { type: 'roll' }).lastRoll!.value;
      expect(r(weak)).toBe(r(even));
    }
  });
  it('chạy ngầm: log và dữ liệu gửi client không nhắc tới', () => {
    const s = applyAction(setup([0, 9, 9, 9]), 'p0', { type: 'roll' });
    expect(JSON.stringify(toGameView(s, 'p0', new Set()))).not.toMatch(/underdog|yếu thế/i);
  });
});
