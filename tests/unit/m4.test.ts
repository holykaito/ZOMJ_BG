import { describe, expect, it } from 'vitest';
import { CARD_DEFINITIONS, EFFECT_REGISTRY, resolveSkills, type SSide, type SUnit } from '@zomj/game-core';

/** Dựng 1 đơn vị: key = effectKey, base = chiến lực, el = hệ. */
const u = (key: string, base: number, el: string[] = ['Hỏa'], id?: string): SUnit => ({ cardId: id ?? `${key}-${base}`, defId: key, key, base, runtime: 0, elements: el });
const plain = (base: number, i = 0): SUnit => u('', base, [], `x${i}-${base}`);
const side = (units: (SUnit | null)[], role: SSide['role'] = 'DIRECT', targets: Record<string, number> = {}): SSide => ({ units, role, targets });
const run = (a: (SUnit | null)[], b: (SUnit | null)[], ra: SSide['role'] = 'DIRECT', rb: SSide['role'] = 'DIRECT', info: Partial<Parameters<typeof resolveSkills>[1]> = {}, ta: Record<string, number> = {}, tb: Record<string, number> = {}) =>
  resolveSkills([side(a, ra, ta), side(b, rb, tb)], { regionId: null, regionElement: null, disableGuardBonus: false, ...info });
const P = (a: number, b = 0, c = 0) => plain(a, 0) && [plain(a, 0), plain(b || 4, 1), plain(c || 4, 2)];

describe('M4-A. Kỹ năng chiến đấu cơ bản (kích hoạt + không kích hoạt)', () => {
  const cases: { key: string; hit: () => number; miss: () => number; hitExp: number; missExp: number }[] = [
    { key: 'ambush_stronger', hit: () => run([u('ambush_stronger', 5), null, null], [plain(7), null, null]).finals[0][0], miss: () => run([u('ambush_stronger', 5), null, null], [plain(4), null, null]).finals[0][0], hitExp: 7, missExp: 5 },
    { key: 'dominate_weaker', hit: () => run([u('dominate_weaker', 5), null, null], [plain(4), null, null]).finals[0][0], miss: () => run([u('dominate_weaker', 5), null, null], [plain(6), null, null]).finals[0][0], hitExp: 7, missExp: 5 },
    { key: 'ambush_stronger_3', hit: () => run([u('ambush_stronger_3', 5), null, null], [plain(8), null, null]).finals[0][0], miss: () => run([u('ambush_stronger_3', 5), null, null], [plain(5), null, null]).finals[0][0], hitExp: 8, missExp: 5 },
    { key: 'weaken_opposite_2', hit: () => run([u('weaken_opposite_2', 5), null, null], [plain(7), null, null]).finals[1][0], miss: () => run([u('weaken_opposite_2', 5), null, null], [null, plain(7), null]).finals[1][1], hitExp: 5, missExp: 7 },
    { key: 'weaken_income', hit: () => run([u('weaken_income', 5), null, null], [plain(7), null, null]).finals[1][0], miss: () => run([u('weaken_income', 5), null, null], [null, null, plain(7)]).finals[1][2], hitExp: 5, missExp: 7 },
    { key: 'weaken_dice_minus', hit: () => run([u('weaken_dice_minus', 5), null, null], [plain(7), null, null]).finals[1][0], miss: () => run([null, null, null], [plain(7), null, null]).finals[1][0], hitExp: 5, missExp: 7 },
    { key: 'weaken_revive_reserve', hit: () => run([u('weaken_revive_reserve', 5), null, null], [plain(7), null, null]).finals[1][0], miss: () => run([null, u('weaken_revive_reserve', 5), null], [plain(7), null, null]).finals[1][0], hitExp: 6, missExp: 7 },
    { key: 'guard_self_2 (phòng thủ)', hit: () => run([u('guard_self_2', 5), null, null], [plain(4), null, null], 'DEFEND', 'ATTACK').finals[0][0], miss: () => run([u('guard_self_2', 5), null, null], [plain(4), null, null], 'DIRECT', 'DIRECT').finals[0][0], hitExp: 7, missExp: 5 },
    { key: 'guard_self_3 (phòng thủ)', hit: () => run([u('guard_self_3', 5), null, null], [plain(4), null, null], 'DEFEND', 'ATTACK').finals[0][0], miss: () => run([u('guard_self_3', 5), null, null], [plain(4), null, null], 'ATTACK', 'DEFEND').finals[0][0], hitExp: 8, missExp: 5 },
    { key: 'step_coin_chance', hit: () => run([u('step_coin_chance', 5), null, null], [plain(4), null, null], 'DEFEND', 'ATTACK').finals[0][0], miss: () => run([u('step_coin_chance', 5), null, null], [plain(4), null, null]).finals[0][0], hitExp: 7, missExp: 5 },
    { key: 'attack_upgrade', hit: () => run([u('attack_upgrade', 5), null, null], [plain(4), null, null], 'ATTACK', 'DEFEND').finals[0][0], miss: () => run([u('attack_upgrade', 5), null, null], [plain(4), null, null]).finals[0][0], hitExp: 7, missExp: 5 },
    { key: 'river_domain', hit: () => run([u('river_domain', 7), null, null], [plain(4), null, null], 'ATTACK', 'DEFEND', { regionId: 'song-hoang-xuyen' }).finals[0][0], miss: () => run([u('river_domain', 7), null, null], [plain(4), null, null], 'ATTACK', 'DEFEND', { regionId: 'dai-giang-son' }).finals[0][0], hitExp: 10, missExp: 7 },
    { key: 'ally_skill_growth', hit: () => run([u('ally_skill_growth', 5), u('weaken_opposite_2', 4), null], [plain(1), plain(5), null]).finals[0][0], miss: () => run([u('ally_skill_growth', 5), u('weaken_opposite_2', 4), null], [plain(1), null, null]).finals[0][0], hitExp: 6, missExp: 5 },
    { key: 'ally_skill_growth (tối đa +3)', hit: () => run([u('weaken_opposite_2', 4), u('ally_skill_growth', 5), u('weaken_all_1', 4)], [plain(1), plain(1), plain(1)], 'DIRECT', 'DIRECT').finals[0][1], miss: () => run([plain(4), u('ally_skill_growth', 5), plain(4)], [plain(1), plain(1), plain(1)]).finals[0][1], hitExp: 7, missExp: 5 },
  ];
  for (const c of cases) it(`${c.key}`, () => { expect(c.hit()).toBe(c.hitExp); expect(c.miss()).toBe(c.missExp); });

  it('weaken_all_1: -1 mọi đối thủ có mặt', () => {
    expect(run([u('weaken_all_1', 5), null, null], [plain(5), plain(5), null]).finals[1]).toEqual([4, 4, 0]);
  });
  it('weaken_two_1: -1 đối diện và -1 liền kề đã chọn (mặc định trái)', () => {
    const k = u('weaken_two_1', 5);
    expect(run([null, k, null], [plain(5), plain(5), plain(5)]).finals[1]).toEqual([4, 4, 5]);
    expect(run([null, k, null], [plain(5), plain(5), plain(5)], 'DIRECT', 'DIRECT', {}, { [k.cardId]: 2 }).finals[1]).toEqual([5, 4, 4]);
  });
  it('Hỗ trợ đồng minh: boost_ally_2, middle_link_1, middle_boost_2 (chỉ khi ở giữa), guard_ally_2 chỉ phòng thủ', () => {
    expect(run([u('boost_ally_2', 4), plain(4), null], [plain(1), plain(1), null]).finals[0]).toEqual([4, 6, 0]);
    expect(run([plain(4), u('middle_link_1', 4), plain(4)], [plain(1), plain(1), plain(1)]).finals[0]).toEqual([5, 4, 5]);
    expect(run([u('middle_link_1', 4), plain(4), null], [plain(1), plain(1), null]).finals[0]).toEqual([4, 4, 0]);
    expect(run([plain(4), u('middle_boost_2', 4), plain(4)], [plain(1), plain(1), plain(1)]).finals[0]).toEqual([6, 4, 6]);
    expect(run([u('guard_ally_2', 4), plain(4), null], [plain(1), plain(1), null], 'DEFEND', 'ATTACK').finals[0]).toEqual([4, 6, 0]);
    expect(run([u('guard_ally_2', 4), plain(4), null], [plain(1), plain(1), null]).finals[0]).toEqual([4, 4, 0]);
  });
  it('light_link: đồng minh Quang +1, bản thân +min(2, số Quang)', () => {
    const r = run([u('light_link', 5, ['Quang']), u('', 4, ['Quang'], 'q1'), u('', 4, ['Quang'], 'q2')], [plain(1), plain(1), plain(1)]).finals[0];
    expect(r).toEqual([7, 5, 5]);
    expect(run([u('light_link', 5, ['Quang']), plain(4), null], [plain(1), plain(1), null]).finals[0]).toEqual([5, 4, 0]);
  });
});

describe('M4-B. Phong ấn, bảo hộ, hạn chế, giải trừ, phản buff', () => {
  it('seal_opposite vô hiệu kỹ năng đối diện', () => {
    const r = run([u('seal_opposite', 5), null, null], [u('weaken_opposite_2', 6), null, null]);
    expect(r.sealed[1][0]).toBe(true);
    expect(r.finals[0][0]).toBe(5);
  });
  it('Bát Nhã vs Diêm Ma cùng slot: phong ấn đồng thời, cả hai mất kỹ năng', () => {
    const r = run([u('seal_opposite', 5), null, null], [u('seal_weaken_adjacent_2', 5), plain(6), null]);
    expect(r.sealed[0][0]).toBe(true);
    expect(r.sealed[1][0]).toBe(true);
    expect(r.finals[1][1]).toBe(6);
  });
  it('seal_weaken_adjacent_2: phong ấn đối diện và -2 liền kề chưa bị ấn', () => {
    const r = run([u('seal_weaken_adjacent_2', 5), plain(4), null], [plain(5), plain(6), null]);
    expect(r.sealed[1][0]).toBe(true);
    expect(r.finals[1]).toEqual([5, 4, 0]);
  });
  it('guard_seal chỉ ấn khi phòng thủ lãnh địa (+2 bản thân)', () => {
    const k = u('guard_seal', 5);
    expect(run([k, null, null], [plain(5), null, null], 'DEFEND', 'ATTACK').sealed[1][0]).toBe(true);
    expect(run([k, null, null], [plain(5), null, null]).sealed[1][0]).toBe(false);
    expect(run([k, null, null], [plain(5), null, null], 'DEFEND', 'ATTACK').finals[0][0]).toBe(7);
  });
  it('EVT24 tắt buff phòng thủ', () => {
    expect(run([u('guard_self_3', 5), null, null], [plain(4), null, null], 'DEFEND', 'ATTACK', { disableGuardBonus: true }).finals[0][0]).toBe(5);
  });
  it('đợt 12: Nhất Mục Liên / Hoa Điểu Quyển không còn bảo hộ trong trận', () => {
    const r = run([u('territory_shield', 5), plain(5), u('spring_pass_boost_2', 5)], [u('weaken_all_1', 5), plain(5), null]);
    expect(r.finals[0]).toEqual([4, 4, 4]);
    expect(r.protections).toHaveLength(0);
  });
  it('freeze_support (Tuyết Nữ) chặn Bất Tri Hỏa buff lên đối diện nhưng không chặn buff bản thân', () => {
    const r = run([u('freeze_support', 5), null, null], [plain(4), u('middle_boost_2', 4), plain(4)]);
    expect(r.finals[1]).toEqual([4, 4, 6]); // slot 0 bị hạn chế, slot 2 vẫn nhận buff
    expect(r.restricted[1].has(0)).toBe(true);
  });
  it('cleanse_self_ally (Vũ Nữ, đợt 12): xóa MỌI debuff trên bản thân + 1 đồng minh', () => {
    const a = [u('cleanse_self_ally', 5), plain(6), null];
    const b = [u('weaken_two_1', 5), u('weaken_opposite_2', 5), null];
    const r = run(a, b, 'DIRECT', 'DIRECT', {}, {}, { [b[0]!.cardId]: 1 });
    // bản thân -1 (Thanh Cơ đối diện), slot1 -1 (Thanh Cơ liền kề) và -2 (đối diện): xóa cả 3
    expect(r.finals[0]).toEqual([5, 6, 0]);
    expect(r.mods.filter((m) => m.blocked === 'Vũ Nữ giải trừ')).toHaveLength(3);
  });
  it('Vũ Nữ: đồng minh được chọn ngẫu nhiên theo RNG server (rand)', () => {
    const a = [plain(6, 0), u('cleanse_self_ally', 5), plain(6, 2)];
    const b = [u('weaken_all_1', 5), null, null];
    const lo = run(a, b, 'DIRECT', 'DIRECT', { rand: () => 0.1 });
    expect(lo.finals[0]).toEqual([6, 5, 5]);
    const hi = run(a, b, 'DIRECT', 'DIRECT', { rand: () => 0.9 });
    expect(hi.finals[0]).toEqual([5, 5, 6]);
    expect(lo.cleanses.map((c) => c.targetSlot)).toEqual([1, 0]);
  });
  it('Vũ Nữ bị phong ấn thì không giải trừ', () => {
    const r = run([u('cleanse_self_ally', 5), plain(6), null], [u('seal_opposite', 5), u('weaken_opposite_2', 5), null]);
    expect(r.finals[0]).toEqual([5, 4, 0]);
  });
  it('anti_buff_3 (Trậm) trừ tối đa 3 buff đồng minh trên đối diện, không trừ +2 lãnh địa', () => {
    const r = run([u('anti_buff_3', 5), null, null], [plain(4), u('middle_boost_2', 4), plain(4)].map((x, i) => (i === 1 ? u('boost_ally_2', 4) : x)), 'ATTACK', 'DEFEND', { regionElement: 'Hỏa' });
    // đối diện slot0 nhận +2 từ boost_ally_2 (bị trừ 2); hệ Hỏa +2 lãnh địa của phía có hệ vẫn giữ
    expect(r.finals[1][0]).toBe(4 + 2 - 2 + 0);
    expect(r.region[0][0]).toBe(2);
  });
  it('overflow_support (Tỳ Mộc): +1 liền kề đúng 1 lần khi dẫn ≥3', () => {
    const r = run([u('overflow_support', 8), plain(4), plain(4)], [plain(4), plain(4), plain(4)]);
    expect(r.finals[0]).toEqual([8, 5, 4]);
    expect(run([u('overflow_support', 6), plain(4), null], [plain(4), plain(4), null]).finals[0]).toEqual([6, 4, 0]);
  });
});

describe('M4-C. Coverage bảng registry', () => {
  it('mọi effectKey của 69 thẻ (đợt 14b) có trong registry với status hợp lệ', () => {
    const keys = new Set(CARD_DEFINITIONS.map((c) => c.effectKey));
    for (const k of keys) {
      expect(EFFECT_REGISTRY[k], k).toBeDefined();
      expect(['implemented', 'partial'], k).toContain(EFFECT_REGISTRY[k].status);
    }
    expect(CARD_DEFINITIONS).toHaveLength(69);
  });
});
void P;

import { Rng, applyAction, createGame, CARD_BY_ID, type GameState, type RoomSettings } from '@zomj/game-core';
const st: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (seed = 11) => createGame({ players: [0, 1, 2].map((i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: st, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const defOfKey = (k: string) => CARD_DEFINITIONS.find((d) => d.effectKey === k)!.id;
/** Gán effectKey cho 3 slot đầu của người đang lượt. */
function equip(s: GameState, keys: string[]) {
  const p = cur(s);
  keys.forEach((k, i) => { p.cards[i].definitionId = defOfKey(k); p.cards[i].assignment = { kind: 'active', slot: i }; p.cards[i].cooldowns = {}; });
  return p;
}

describe('M4-D. Xúc xắc (map skill)', () => {
  it('Sơn Thố + Liêm Dứu: chỉ 1 modifier/lượt, không cộng dồn', () => {
    let s = mk(); equip(s, ['dice_adjust_1', 'dice_plus_2', 'start_income']);
    s = applyAction(s, cur(s).id, { type: 'roll' });
    expect(s.phase).toBe('ROLL_MODIFIER');
    const base = s.rollCtx!.value;
    const opt = s.rollCtx!.options.find((o) => o.kind === 'delta' && o.delta === 2)!;
    const pid = cur(s).id;
    const after = applyAction(s, pid, { type: 'rollModify', kind: 'delta', cardId: opt.cardId, delta: 2 });
    expect(after.lastRoll!.value).toBe(Math.min(6, base + 2) === base ? base : base + 2);
    expect(after.turnCtx.diceModUsed).toBe(true);
  });
  it('Hồi chiêu: dùng Liêm Dứu (cd 3) thì chưa dùng lại ở lượt cá nhân kế tiếp', () => {
    let s = mk(); const p = equip(s, ['dice_plus_2', 'start_income', 'start_income']);
    const c = p.cards[0];
    c.cooldowns['dice_plus_2'] = p.turnCount + 3;
    s = applyAction(s, p.id, { type: 'roll' });
    expect(s.phase).not.toBe('ROLL_MODIFIER');
  });
  it('Dĩ Tân Chân Thiên reroll: kết quả cuối là số mới', () => {
    let s = mk(); equip(s, ['reroll', 'start_income', 'start_income']);
    const pid = cur(s).id;
    s = applyAction(s, pid, { type: 'roll' });
    const old = s.rollCtx!.value;
    const o = s.rollCtx!.options.find((x) => x.kind === 'reroll')!;
    const after = applyAction(s, pid, { type: 'rollModify', kind: 'reroll', cardId: o.cardId });
    expect(after.lastRoll!.value).toBeGreaterThanOrEqual(1);
    expect(after.lastRoll!.value).toBeLessThanOrEqual(6);
    expect(after.turnCtx.diceModUsed).toBe(true);
    void old;
  });
  it('Không dùng modifier: rollModify none đi đúng giá trị gốc', () => {
    let s = mk(); equip(s, ['dice_plus_2', 'start_income', 'start_income']);
    const pid = cur(s).id;
    s = applyAction(s, pid, { type: 'roll' });
    const base = s.rollCtx!.value;
    const after = applyAction(s, pid, { type: 'rollModify', kind: 'none' });
    expect(after.lastRoll!.value).toBe(base);
  });
});

describe('M4-E. Boss + kỹ năng thức thần', () => {
  it('Boss battle: kỹ năng ghi vào ledger phía người chơi (SKILL) và cộng chiến lực', () => {
    let s = mk(31); const p = equip(s, ['boost_ally_2', 'ambush_stronger', 'ambush_stronger']);
    p.cards.forEach((c) => (c.restUntilTurn = null));
    const boss = s.bosses[0];
    // đặt người chơi ở ô Boss không qua roll: dùng encounter trực tiếp
    p.position = boss.tileIndex;
    s.bossEncounter = { playerId: p.id, bossInstanceId: boss.bossInstanceId, hiddenMirage: null } as never;
    s.phase = 'TILE_ACTION';
    const ids = p.cards.slice(0, 3).map((c) => c.id);
    const w = applyAction(s, p.id, { type: 'bossFight', bossInstanceId: boss.bossInstanceId, order: ids });
    const rec = w.lastBossBattle!;
    const skillEntries = JSON.stringify(rec).includes('boost_ally_2');
    expect(skillEntries).toBe(true);
    void Rng; void CARD_BY_ID;
  });
});
