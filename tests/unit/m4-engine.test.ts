import { rollSkip } from './_roll';
import { legacyTier } from './_tiers';
import { describe, expect, it } from 'vitest';
import {
  CARD_DEFINITIONS, RULES, Rng, applyAction, createGame, resolveBossBattle, resolveSkills, tierFor, toGameView,
  type BossPlayerSlot, type GameAction, type GameState, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';

/** M4 bổ sung (review): kỹ năng map ở mức engine, hậu chiến, Boss partial, chống cộng lặp. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const defOfKey = (k: string) => CARD_DEFINITIONS.find((d) => d.effectKey === k)!.id;
/** Gán effectKey cho thẻ active slot 0..2 của người chơi. */
function keys(s: GameState, id: string, ks: string[]) {
  const p = by(s, id);
  const a = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defOfKey(ks[i]); c.cooldowns = {}; c.restUntilTurn = null; });
  return a.map((c) => c.id);
}
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  if (tile - die < 0) p.coins -= RULES.starting.passStartReward;
  p.position = (tile - die + 28) % 28;
  return rollSkip(s, p.id);
}
const own = (s: GameState, slot: number, ownerId: string, level: number) => Object.assign(s.territories.find((x) => x.regionSlot === slot)!, { ownerId, level });
const FILL = 'start_income'; // Tọa Phu (2): không có nhánh battle
const reserveResting = (s: GameState, id: string) => {
  const p = by(s, id);
  const c = { ...structuredClone(p.cards[0]), id: `${id}-rsv`, assignment: { kind: 'reserve' as const }, restUntilTurn: p.turnCount + 1 };
  p.cards.push(c);
  return c.id;
};
/** p0 thách đấu p1 ở ô Xuất phát; trả về state sau khi cả hai khóa đội. */
function duel(k0: string[], k1: string[], prep?: (s: GameState) => void) {
  let s = mk();
  by(s, 'p1').position = 0;
  keys(s, 'p0', k0);
  keys(s, 'p1', k1);
  prep?.(s);
  s = landOn(s, 0);
  s = act(s, { type: 'challenge', targetId: 'p1' });
  s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
  const lk = (st: GameState, w: string) => act(st, { type: 'lockLineup', order: st.interrupt!.kind === 'arrange' ? st.interrupt!.battle.lineups[w] : [null, null, null] }, w);
  return lk(lk(s, 'p0'), 'p1');
}

describe('M4-F. Giảm giá (Thiết Thử, Sơn Đồng, Giác, Linh Lộc) — 1 nguồn/giao dịch', () => {
  it('Thiết Thử: mua đất chưa chủ 200 -> 160; không dùng cho nâng cấp', () => {
    let s = mk(3, 4);
    const [tt] = keys(s, cur(s).id, ['purchase_discount_40', FILL, FILL]);
    s = landOn(s, 3);
    expect(s.pending?.kind).toBe('buy');
    const view = toGameView(s, cur(s).id, new Set());
    expect(JSON.stringify(view)).toContain(tt);
    const c = cur(s).coins;
    s = act(s, { type: 'buyTerritory', discount: tt });
    expect(cur(s).coins).toBe(c - 160);
    expect(() => act(s, { type: 'upgrade', territorySlot: 0, discount: tt })).toThrow(/giảm giá/);
  });
  it('Sơn Đồng 180 -> 140 (thiếu 140 bị từ chối); Linh Lộc 180 -> 120; không cộng 2 nguồn', () => {
    let s = mk(3, 4);
    const pid = cur(s).id;
    const [sd, ll] = keys(s, pid, ['upgrade_discount_40', 'attack_upgrade', FILL]);
    own(s, 1, pid, 1);
    s = act(landOn(s, 10), { type: 'resolveTile' });
    expect(s.phase).toBe('TURN_MANAGE');
    const poor = structuredClone(s);
    cur(poor).coins = 139;
    expect(() => act(poor, { type: 'upgrade', territorySlot: 1, discount: sd })).toThrow(/Không đủ/);
    const c = cur(s).coins;
    const a = act(structuredClone(s), { type: 'upgrade', territorySlot: 1, discount: sd });
    expect(cur(a).coins).toBe(c - 140);
    const b = act(structuredClone(s), { type: 'upgrade', territorySlot: 1, discount: ll });
    expect(cur(b).coins).toBe(c - 120);
    expect(() => act(b, { type: 'upgrade', territorySlot: 1, discount: sd })).toThrow(/1 lần/);
  });
  it('Giác: chỉ khi trấn thủ đúng lãnh địa đang nâng cấp (-30), không cần active; nghỉ thì không', () => {
    let s = mk(3, 4);
    const p = cur(s);
    keys(s, p.id, [FILL, FILL, FILL]);
    own(s, 1, p.id, 1);
    own(s, 2, p.id, 1);
    const g = p.cards[0];
    g.definitionId = defOfKey('guard_upgrade_discount_30');
    g.assignment = { kind: 'garrison', territorySlot: 1, slot: 0 };
    s = act(landOn(s, 10), { type: 'resolveTile' });
    const c = cur(s).coins;
    expect(cur(act(structuredClone(s), { type: 'upgrade', territorySlot: 1, discount: g.id })).coins).toBe(c - 150);
    expect(() => act(structuredClone(s), { type: 'upgrade', territorySlot: 2, discount: g.id })).toThrow(/đứng|giảm giá/);
    const r = structuredClone(s);
    cur(r).cards.find((x) => x.id === g.id)!.restUntilTurn = cur(r).turnCount + 1;
    expect(() => act(r, { type: 'upgrade', territorySlot: 1, discount: g.id })).toThrow(/giảm giá/);
  });
});

describe('M4-G. Thương hội / sự kiện / triệu hồi', () => {
  it('Thanh Oa: refresh 1 lần/lần ghé, không sau khi mua; không có Thanh Oa thì từ chối', () => {
    let s = mk(3, 6);
    keys(s, cur(s).id, ['merchant_refresh', FILL, FILL]);
    s = landOn(s, 6);
    expect(s.pending?.kind).toBe('merchant');
    const before = (s.pending as { offers: string[] }).offers;
    const r = act(s, { type: 'merchantRefresh' });
    const pend = r.pending as { offers: string[]; refreshed: boolean };
    expect(pend.refreshed).toBe(true);
    expect(pend.offers).toHaveLength(3);
    expect(before).toHaveLength(3);
    expect(() => act(r, { type: 'merchantRefresh' })).toThrow(/1 lần/);
    cur(s).coins = 1000;
    const bought = act(structuredClone(s), { type: 'merchantBuy', offerIndex: 0 });
    if (bought.pending?.kind === 'merchant') expect(() => act(bought, { type: 'merchantRefresh' })).toThrow();
    let t = mk(3, 6);
    keys(t, cur(t).id, [FILL, FILL, FILL]);
    t = landOn(t, 6);
    expect(() => act(t, { type: 'merchantRefresh' })).toThrow(/Thanh Oa/);
  });
  it('Hồng Diệp: xem 2 lá đầu, chọn 1; lá còn lại xuống cuối chồng; timeout lấy lá đầu', () => {
    let s = mk(3, 6);
    keys(s, cur(s).id, ['event_choose_2', FILL, FILL]);
    const [e0, e1] = s.eventDeck.drawPile;
    s = landOn(s, 2);
    expect(s.pending).toMatchObject({ kind: 'eventPick', options: [e0, e1] });
    expect(JSON.stringify(toGameView(s, s.players.find((p) => p.id !== cur(s).id)!.id, new Set()))).not.toContain(`"options":["${e0}"`);
    const r = act(s, { type: 'eventChoose', choice: e1 });
    expect(r.eventDeck.drawPile.at(-1)).toBe(e0);
    expect(r.eventDeck.drawPile).not.toContain(e1);
    const d = act(s, { type: 'resolveTile' });
    expect(d.eventDeck.drawPile.at(-1)).toBe(e1);
  });
});

describe('M4-H. Hậu chiến PvP', () => {
  it('Tửu Thôn +1 runtime (cap 3), Tu Tá mở di chuyển 0–2 không kích hoạt ô', () => {
    let s = duel(['victory_growth', 'pvp_move_2', 'victory_growth'], [FILL, FILL, FILL], (x) => { by(x, 'p1').coins = 500; });
    expect(s.lastPvpBattle!.outcome).toBe('ATTACKER');
    const tt = by(s, 'p0').cards.find((c) => c.definitionId === defOfKey('victory_growth'))!;
    expect(tt.runtimePowerBonus).toBe(1);
    expect(by(s, 'p1').coins).toBe(500 - 100);
    expect(s.pending?.kind).toBe('postMove');
    if (s.interrupt?.kind === 'rest') s = act(s, { type: 'chooseRest', cardId: s.interrupt.candidates[0] }, 'p1');
    const pos = by(s, 'p0').position;
    const coins = by(s, 'p0').coins;
    s = act(s, { type: 'postMove', steps: 2 });
    expect(by(s, 'p0').position).toBe((pos + 2) % 28);
    expect(by(s, 'p0').coins).toBe(coins);
    expect(s.pending).toBeNull();
    // cap 3
    const t = duel(['victory_growth', 'pvp_move_2', FILL], [FILL, FILL, FILL], (x) => { by(x, 'p0').cards[0].runtimePowerBonus = 3; });
    expect(by(t, 'p0').cards.find((c) => c.definitionId === defOfKey('victory_growth'))!.runtimePowerBonus).toBe(3);
  });
  it('Thanh Hành Đăng +50 một lần/definition (2 bản không cộng)', () => {
    const s = duel(['weaken_income', 'weaken_income', 'pvp_move_2'], [FILL, FILL, FILL], (x) => { by(x, 'p1').coins = 500; });
    expect(s.lastPvpBattle!.outcome).toBe('ATTACKER');
    expect(by(s, 'p1').coins).toBe(400);
    expect(s.log.filter((l) => l.text.includes('Thanh Hành Đăng +50')).length).toBe(1);
  });
  it('Anh Hoa: -1 đối diện và truyền +1 cho đồng minh yếu nhất', () => {
    const u = (key: string, base: number, id: string): SUnit => ({ cardId: id, defId: key, key, base, runtime: 0, elements: [] });
    const info = { regionId: null, regionElement: null, disableGuardBonus: false };
    const side = (units: SUnit[]): SSide => ({ units, role: 'DIRECT', targets: {} });
    const r = resolveSkills([side([u('weaken_revive_reserve', 7, 'a'), u('', 3, 'b'), u('', 5, 'c')]), side([u('', 5, 'x'), u('', 5, 'y'), u('', 5, 'z')])], info);
    expect(r.finals[0]).toEqual([7, 4, 5]);
    expect(r.finals[1]).toEqual([4, 5, 5]);
  });
  it('Đào Hoa: vị trí đồng minh đầu tiên thua → hòa (1 lần/trận); bị phong ấn thì không', () => {
    const s = duel(['pvp_move_2', 'pvp_move_2', 'pvp_move_2'], [FILL, FILL, 'revive_ally']);
    const sl = s.lastPvpBattle!.slots;
    expect(sl.map((x) => x.saved?.by ?? null)).toEqual(['revive', null, null]);
    expect(sl[0].result).toBe('T');
    expect(s.interrupt).toBeNull();
    const t = duel(['pvp_move_2', 'pvp_move_2', 'seal_opposite'], [FILL, FILL, 'revive_ally']);
    expect(t.lastPvpBattle!.slots.some((x) => x.saved)).toBe(false);
  });
  it('EVT07: trận kế mọi vị trí thua tính hòa, rồi hết hiệu lực', () => {
    const s = duel(['pvp_move_2', 'pvp_move_2', 'pvp_move_2'], [FILL, FILL, FILL], (x) => {
      x.statuses.push({ statusKey: 'NEXT_BATTLE_LOSS_DRAW', sourceEventId: 'EVT07', scope: 'PLAYER', targetId: 'p1', charges: 1, appliedTurnSerial: x.turnSerial } as never);
    });
    const sl = s.lastPvpBattle!.slots;
    expect(sl.every((x) => x.result === 'T' && x.saved?.by === 'event')).toBe(true);
    expect(s.lastPvpBattle!.outcome).toBe('DRAW');
    expect(s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_LOSS_DRAW')).toBe(false);
  });
});

describe('M4-I. Hậu chiến PvE (Yêu quái)', () => {
  it('Đào Hoa cứu vị trí thua đầu tiên thành hòa khi đánh Yêu quái', () => {
    let t = mk(3, 6);
    const pid = cur(t).id;
    const ids2 = keys(t, pid, [FILL, FILL, 'revive_ally']);
    t = landOn(t, 4);
    (t.pending as { powers: number[] }).powers = [9, 9, 9];
    t = act(t, { type: 'monsterFight', order: ids2 });
    const sl = t.lastMonsterBattle!.slots;
    expect(sl[0].saved).toBe('revive');
    expect(sl[0].result).toBe('T');
    expect(by(t, pid).cards.filter((c) => c.restUntilTurn !== null)).toHaveLength(0);
  });
});

describe('M4-J. Boss + kỹ năng partial (BOSS_SYSTEM_7 §7)', () => {
  const slot = (basePower: number, i: number): BossPlayerSlot => ({ cardId: `c${i}`, definitionId: `d${i}`, basePower });
  it('Vũ Nữ giải trừ đúng 1 debuff thường của Boss (Tử Vụ -1) trên đồng minh liền kề; nguồn bị ếch thì không', () => {
    const r = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS01', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3), playerCleanses: [{ sourceSlot: 0, targetSlot: 1 }] });
    expect(r.slots.map((x) => x.playerFinal)).toEqual([4, 5, 4]);
    const frog = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3), playerCleanses: [] });
    const f = frog.frogSlot!;
    const other = [0, 1, 2].find((i) => i !== f)!;
    const blockedBySrcFrog = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3), playerCleanses: [{ sourceSlot: f, targetSlot: f }] });
    expect(blockedBySrcFrog.slots[f].playerFinal).toBe(4);
    const ok = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3), playerCleanses: [{ sourceSlot: other, targetSlot: f }] });
    expect(ok.slots[f].playerFinal).toBe(5);
    expect(ok.frogSlot).toBe(f); // giải trừ không hủy biến ếch
  });
  it('Bảo hộ: nguồn bị biến ếch không phát bảo hộ', () => {
    const base = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3) });
    const f = base.frogSlot!;
    const other = [0, 1, 2].find((i) => i !== f)!;
    const run = (src: number) => resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(5, 0), slot(5, 1), slot(5, 2)], rng: new Rng(3), playerProtections: [{ sourceSlot: src, targetSlot: f }] });
    expect(run(f).slots[f].playerFinal).toBe(4);
    expect(run(other).slots[f].playerFinal).toBe(5);
  });
  it('Đào Hoa Yêu vs Boss: nguồn bị biến ếch không hồi sinh; nguồn khác vẫn cứu vị trí thua đầu tiên', () => {
    const base = resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(1, 0), slot(1, 1), slot(1, 2)], rng: new Rng(3) });
    const f = base.frogSlot!;
    const other = [0, 1, 2].find((i) => i !== f)!;
    const run = (src: number) => resolveBossBattle({ tier: legacyTier(13), bossDefinitionId: 'BOSS03', slots: [slot(1, 0), slot(1, 1), slot(1, 2)], rng: new Rng(3), reviveSrc: [src] });
    expect(run(f).slots.some((x) => x.saved === 'revive')).toBe(false);
    const ok = run(other).slots.filter((x) => x.saved === 'revive');
    expect(ok).toHaveLength(1);
    expect(ok[0].slot).not.toBe(other);
  });
  it('Bát Nhã/Diêm Ma vs Boss: miễn phong ấn, nhánh -2 liền kề của Diêm Ma vẫn chạy; Trậm/Tuyết Nữ không trừ gì', () => {
    const u = (key: string, base: number, id: string): SUnit => ({ cardId: id, defId: key, key, base, runtime: 0, elements: [] });
    const boss = (b: number[]): SSide => ({ units: b.map((x, i) => u('', x, `b${i}`)), role: 'PVE', targets: {}, sealImmune: true });
    const r = resolveSkills([{ units: [u('seal_opposite', 3, 'a'), u('seal_weaken_adjacent_2', 5, 'b'), u('anti_buff_3', 4, 'c')], role: 'PVE', targets: {} }, boss([6, 8, 6])], { regionId: null, regionElement: null, disableGuardBonus: false });
    expect(r.sealed[1]).toEqual([false, false, false]);
    expect(r.finals[1]).toEqual([4, 8, 6]); // Diêm Ma -2 slot trái (fallback), slot 0 không bị coi là "đã phong ấn"
  });
});

describe('M4-K. Một stage: cùng definition + effectKey + target chỉ áp dụng 1 lần', () => {
  const u = (key: string, base: number, id: string): SUnit => ({ cardId: id, defId: key, key, base, runtime: 0, elements: [] });
  const sd = (units: (SUnit | null)[], targets: Record<string, number> = {}): SSide => ({ units, role: 'DIRECT', targets });
  const info = { regionId: null, regionElement: null, disableGuardBonus: false };
  it('2 Đại Thiên Cẩu: mỗi đối thủ chỉ -1; 2 Huỳnh Thảo cùng buff slot giữa chỉ +2', () => {
    expect(resolveSkills([sd([u('weaken_all_1', 7, 'a'), u('weaken_all_1', 7, 'b'), null]), sd([u('', 5, 'x'), u('', 5, 'y'), u('', 5, 'z')])], info).finals[1]).toEqual([4, 4, 4]);
    const r = resolveSkills([sd([u('boost_ally_2', 2, 'h1'), u('', 4, 'm'), u('boost_ally_2', 2, 'h2')]), sd([u('', 1, 'x'), u('', 1, 'y'), u('', 1, 'z')])], info);
    expect(r.finals[0]).toEqual([2, 6, 2]);
    // khác tên vẫn cộng
    const k = resolveSkills([sd([u('boost_ally_2', 2, 'h1'), u('', 4, 'm'), u('guard_ally_2', 5, 'k')]), sd([u('', 1, 'x'), u('', 1, 'y'), u('', 1, 'z')])], info);
    expect(k.finals[0][1]).toBe(6);
  });
});
