import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, COOLDOWNS, EFFECT_REGISTRY, RULES, Rng, applyAction, botAction, createGame, diceOptions, puppetTargets, resolveSkills, songOnPveLoss, credit, dicePrime, consumePrime, foeSwap, toGameView, traceFromSkills, vpRestore, vpSnapshot,
  type GameAction, type GameState, type Role, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';

/** Đợt 14 (Toàn, 2026-12-21): 10 thức thần SR mới. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 2, seed = 41) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'toa-phu'; // R, 2 chiến lực, chỉ có kỹ năng qua Xuất phát
function team(s: GameState, id: string, defs: string[]) {
  const p = by(s, id);
  const a = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defs[i]; c.cooldowns = {}; c.restUntilTurn = null; c.runtimePowerBonus = 0; c.songCharge = 0; });
  for (const c of p.cards) if (c.assignment.kind !== 'active') c.definitionId = FILL;
  return a.map((c) => c.id);
}
const seedFor = (face: number, pred: (x: number) => boolean = () => true) => {
  for (let n = 1; ; n++) {
    const r = new Rng(n);
    if (r.die(6) === face && pred(r.next())) return n;
  }
};
const unit = (defId: string, i = 0, extra: Partial<SUnit> = {}): SUnit => {
  const d = CARD_BY_ID.get(defId)!;
  return { cardId: `${defId}#${i}`, defId, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements as string[], ...extra };
};
const side = (ids: (string | null)[], role: Role = 'DIRECT', more: Partial<SSide> = {}): SSide => ({ units: ids.map((x, i) => (x ? unit(x, i) : null)), role, targets: {}, ...more });
const seq = (...xs: number[]) => {
  let k = 0;
  return () => xs[Math.min(k++, xs.length - 1)];
};
const run = (a: SSide, b: SSide, rand?: () => number, disableGuardBonus = false) => resolveSkills([a, b], { regionId: null, regionElement: null, disableGuardBonus, rand });

const NEW = {
  'yeu-ho': ['Phong', 3, 'fox_chain_7'],
  'van-nien-truc': ['Mộc', 4, 'guard_wood_chance_3'],
  'yen-yen-la': ['Hỏa', 5, 'foe_swap_2'],
  'yeu-cam-su': ['Bách Tướng', 4, 'dice_24_step_1'],
  'hai-phuong-chu': ['Thủy', 4, 'pve_boost_2'],
  'hap-huyet-co': ['Ám', 4, 'poor_pvp_3'],
  'nhat-hoa-phuong': ['Quang', 4, 'vp_restore_1'],
  'khieu-ca': ['Bách Tướng', 3, 'pve_loss_song_3'],
  'khoi-loi-su': ['Kim', 4, 'puppet_move_1'], // đợt 19: 3 -> 4
  'thuc-mong-mo': ['Bách Tướng', 3, 'dream_nullify_40'],
} as const;

describe('Đợt 14 — dữ liệu 10 thẻ SR mới', () => {
  it('65 thẻ; 10 thẻ mới là SR, đúng hệ/chiến lực/key, có handler; Khôi Lỗi Sư hai hệ Kim + Mộc', () => {
    expect(CARD_DEFINITIONS).toHaveLength(69);
    for (const [id, [el, base, key]] of Object.entries(NEW)) {
      const d = CARD_BY_ID.get(id)!;
      expect(d, id).toBeDefined();
      expect([d.rarity, d.elements[0], d.basePower, d.effectKey]).toEqual(['SR', el, base, key]);
      expect(EFFECT_REGISTRY[key].status).toBe('implemented');
      expect(d.imageUrl).toBe(`assets/cards/${d.id}.webp`);
    }
    expect(CARD_BY_ID.get('khoi-loi-su')!.elements).toEqual(['Kim', 'Mộc']);
    expect(CARD_BY_ID.get('linh-loc-ngu-tien')!.elements).toEqual(['Thủy', 'Lôi']); // đợt 19
    expect([COOLDOWNS.vp_restore_1, COOLDOWNS.puppet_move_1, COOLDOWNS.dice_24_step_1]).toEqual([3, 2, 0]);
  });
});

describe('Đợt 14 — kỹ năng giao tranh', () => {
  it('Yêu Hồ: mỗi lần 50% thành công +1, dừng khi trượt hoặc chiến lực đạt 7; không RNG -> không cộng', () => {
    expect(run(side(['yeu-ho', null, null]), side([null, null, null]), seq(0.1, 0.4, 0.9)).finals[0][0]).toBe(5);
    expect(run(side(['yeu-ho', null, null]), side([null, null, null]), seq(0.6)).finals[0][0]).toBe(3);
    // Luôn thành công: dừng ở 7 (3 + 4).
    expect(run(side(['yeu-ho', null, null]), side([null, null, null]), () => 0).finals[0][0]).toBe(7);
    // Tích lũy runtime tính vào mốc 7.
    const rt = side([null, null, null]);
    rt.units[0] = unit('yeu-ho', 0, { runtime: 2 });
    expect(run(rt, side([null, null, null]), () => 0).finals[0][0]).toBe(7);
    expect(run(side(['yeu-ho', null, null]), side([null, null, null])).finals[0][0]).toBe(3);
  });

  it('Vạn Niên Trúc: chỉ khi phòng thủ lãnh địa; 30% + 10%/thẻ Mộc khác; EVT24 tắt', () => {
    const def = (ids: (string | null)[]) => side(ids, 'DEFEND');
    // 0.35: không có Mộc khác (30%) -> trượt; có Đào Hoa Yêu (Mộc) phe mình -> 40% -> trúng.
    expect(run(side([FILL, null, null], 'ATTACK'), def(['van-nien-truc', null, null]), () => 0.35).finals[1][0]).toBe(4);
    expect(run(side([FILL, null, null], 'ATTACK'), def(['van-nien-truc', 'dao-hoa-yeu', null]), () => 0.35).finals[1][0]).toBe(7);
    // Thẻ Mộc phe đối phương cũng tính (Anh Hoa Yêu + Khôi Lỗi Sư) -> 50%.
    expect(run(side(['anh-hoa-yeu', 'khoi-loi-su', null], 'ATTACK'), def(['van-nien-truc', null, null]), () => 0.45).finals[1][0]).toBeGreaterThanOrEqual(6);
    // Tấn công / gặp mặt: không có tác dụng.
    expect(run(side(['van-nien-truc', null, null], 'ATTACK'), def([FILL, null, null]), () => 0).finals[0][0]).toBe(4);
    expect(run(side(['van-nien-truc', null, null]), side([FILL, null, null]), () => 0).finals[0][0]).toBe(4);
    // EVT24 Loạn Thế Tranh Hùng tắt buff trấn thủ.
    expect(run(side([FILL, null, null], 'ATTACK'), def(['van-nien-truc', null, null]), () => 0, true).finals[1][0]).toBe(4);
  });

  it('Hải Phường Chủ: +2 chỉ khi đánh Yêu quái/Boss', () => {
    expect(run(side(['hai-phuong-chu', null, null], 'PVE'), side([FILL, null, null], 'PVE', { sealImmune: true })).finals[0][0]).toBe(6);
    expect(run(side(['hai-phuong-chu', null, null]), side([FILL, null, null])).finals[0][0]).toBe(4);
  });

  it('Hấp Huyết Cơ: PvP, ít linh thạch hơn đối thủ -> +3; bằng/nhiều hơn hoặc PvE -> không', () => {
    const a = (coins: number, role: Role = 'DIRECT') => side(['hap-huyet-co', null, null], role, { coins });
    const b = (coins: number, role: Role = 'DIRECT') => side([FILL, null, null], role, { coins });
    expect(run(a(100), b(200)).finals[0][0]).toBe(7);
    expect(run(a(200, 'DEFEND'), b(201, 'ATTACK')).finals[0][0]).toBe(7);
    expect(run(a(200), b(200)).finals[0][0]).toBe(4);
    expect(run(a(300), b(200)).finals[0][0]).toBe(4);
    expect(run(side(['hap-huyet-co', null, null], 'PVE'), side([FILL, null, null], 'PVE')).finals[0][0]).toBe(4);
  });

  it('Khiêu Ca: đủ 3 điểm tích -> +3 trận này; chưa đủ -> không', () => {
    const s3 = side([null, null, null]);
    s3.units[0] = unit('khieu-ca', 0, { charge: 3 });
    expect(run(s3, side([FILL, null, null])).finals[0][0]).toBe(6);
    const s2 = side([null, null, null]);
    s2.units[0] = unit('khieu-ca', 0, { charge: 2 });
    expect(run(s2, side([FILL, null, null])).finals[0][0]).toBe(3);
  });

  it('Thực Mộng Mô: 40% vô hiệu từng thẻ đối thủ, thành công thì tỉ lệ còn một nửa; Yêu quái/Boss miễn', () => {
    // RNG 0.3: slot 0 (0.3 < 0.4) bị vô hiệu; slot 1 (0.3 < 0.2? không); slot 2 (0.3 < 0.2? không).
    const r = run(side(['thuc-mong-mo', null, null]), side(['bach-vo-thuong', 'huynh-thao', FILL]), () => 0.3);
    expect(r.sealed[1]).toEqual([true, false, false]);
    expect(r.mods.filter((m) => m.defId === 'bach-vo-thuong')).toHaveLength(0); // -2 của Bạch Vô Thường không phát
    expect(r.finals[0][0]).toBe(3);
    // RNG 0.15: slot 0 trúng (40%), slot 1 trúng (20%), slot 2 trượt (10%).
    expect(run(side(['thuc-mong-mo', null, null]), side(['bach-vo-thuong', 'huynh-thao', FILL]), () => 0.15).sealed[1]).toEqual([true, true, false]);
    // Không RNG / phe đối phương miễn phong ấn -> không vô hiệu.
    expect(run(side(['thuc-mong-mo', null, null]), side(['bach-vo-thuong', null, null])).sealed[1]).toEqual([false, false, false]);
    expect(run(side(['thuc-mong-mo', null, null], 'PVE'), side([FILL, null, null], 'PVE', { sealImmune: true }), () => 0).sealed[1]).toEqual([false, false, false]);
    // Đã bị phong ấn bởi Bát Nhã thì không tốn lượt tung: slot 1 dùng tỉ lệ 40%.
    const both = run(side(['bat-nha', 'thuc-mong-mo', null]), side(['bach-vo-thuong', 'huynh-thao', null]), () => 0.3);
    expect(both.sealed[1]).toEqual([true, true, false]);
    expect(both.nullified.map((x) => x.targetSlot)).toEqual([1]);
    // Tính là đã kích hoạt kỹ năng (Cô Hoạch Điểu +1); trace có bước "Vô hiệu hóa".
    const a = side(['co-hoach-dieu', 'thuc-mong-mo', null]);
    const b = side([null, 'bach-vo-thuong', null]);
    const g = run(a, b, () => 0);
    expect(g.finals[0][0]).toBe(6);
    expect(traceFromSkills([a, b], g).steps.some((st) => st.label === 'Vô hiệu hóa' && st.targetSlot === 1)).toBe(true);
  });

});

describe('Đợt 14 — kỹ năng bản đồ', () => {
  it('Yêu Cầm Sư: gieo 2 hoặc 4 -> lựa chọn +1 ô; số khác không có; tính là lần chỉnh xúc xắc', () => {
    let s = mk();
    const me = cur(s).id;
    team(s, me, ['yeu-cam-su', FILL, FILL]);
    by(s, me).position = 0;
    expect(diceOptions(s, by(s, me), 2)).toEqual([expect.objectContaining({ kind: 'delta', delta: 1 })]);
    expect(diceOptions(s, by(s, me), 4)).toEqual([expect.objectContaining({ kind: 'delta', delta: 1 })]);
    for (const v of [1, 3, 5, 6]) expect(diceOptions(s, by(s, me), v)).toEqual([]);
    s.rngState = seedFor(4);
    s = act(s, { type: 'roll' });
    expect(s.phase).toBe('ROLL_MODIFIER');
    s = act(s, { type: 'rollModify', kind: 'delta', cardId: s.rollCtx!.options[0].cardId, delta: 1 });
    expect(by(s, me).position).toBe(5);
    expect(s.turnCtx.diceModUsed).toBe(true);
  });

  it('Nhật Hòa Phường: mất VP do dấu Bỉ Ngạn -> hồi 1; hồi chiêu 3 lượt', () => {
    let s = mk();
    const a = cur(s).id;
    const b = s.players.find((x) => x.id !== a)!.id;
    team(s, a, ['nhat-hoa-phuong', FILL, FILL]);
    const bc = team(s, b, ['bi-ngan-hoa', FILL, FILL]);
    by(s, a).achievementVP = 3;
    by(s, a).position = 3;
    s.tileMarks = [{ tile: 8, ownerId: b, cardId: bc[0], definitionId: 'bi-ngan-hoa' }];
    s.rngState = seedFor(5);
    s = act(s, { type: 'roll' });
    expect(by(s, a).position).toBe(8);
    expect(by(s, a).achievementVP).toBe(3); // -1 rồi +1
    const card = by(s, a).cards.find((c) => c.definitionId === 'nhat-hoa-phuong')!;
    expect(card.cooldowns.vp_restore_1).toBe(by(s, a).turnCount + 3);
    // Đang hồi chiêu: mất lãnh địa không được hồi.
    const t = s.territories[0];
    t.ownerId = a;
    t.level = 1;
    const before = vpSnapshot(s);
    t.ownerId = null;
    t.level = 0;
    vpRestore(s, before);
    expect(by(s, a).achievementVP).toBe(3);
    // Hết hồi chiêu: mất lãnh địa (VP sở hữu) cũng được hồi 1.
    card.cooldowns = {};
    t.ownerId = a;
    t.level = 2;
    const b2 = vpSnapshot(s);
    t.ownerId = null;
    vpRestore(s, b2);
    expect(by(s, a).achievementVP).toBe(4);
    // Thẻ ở dự bị: không có tác dụng.
    card.cooldowns = {};
    card.assignment = { kind: 'reserve' };
    t.ownerId = a;
    const b3 = vpSnapshot(s);
    t.ownerId = null;
    vpRestore(s, b3);
    expect(by(s, a).achievementVP).toBe(4);
  });

  it('Khiêu Ca: người chơi bất kỳ thua Yêu quái -> mọi Khiêu Ca xuất chiến +1 (tối đa 3); trận kế +3 rồi dùng hết điểm', () => {
    let s = mk();
    const a = cur(s).id;
    const b = s.players.find((x) => x.id !== a)!.id;
    const ids = team(s, a, [FILL, FILL, FILL]);
    team(s, b, ['khieu-ca', FILL, FILL]);
    const song = () => by(s, b).cards.find((c) => c.definitionId === 'khieu-ca')!;
    // a thua Yêu quái (quái 9/9/9).
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'monster', powers: [9, 9, 9], cardIds: ['tieu-do', 'son-tho', 'huynh-thao'] };
    s = act(s, { type: 'monsterFight', order: ids as never });
    expect(s.lastMonsterBattle).toBeTruthy();
    expect(song().songCharge).toBe(1);
    songOnPveLoss(s);
    songOnPveLoss(s);
    songOnPveLoss(s);
    expect(song().songCharge).toBe(3);
    expect(toGameView(s, b, new Set()).myCards.find((c) => c.definitionId === 'khieu-ca')!.songCharge).toBe(3);
    // b đánh Yêu quái với Khiêu Ca (3 + 3 = 6 vs 2): thắng slot đó, điểm về 0.
    s = structuredClone(s);
    s.currentTurnIndex = s.turnOrder.indexOf(b);
    s.phase = 'TILE_ACTION';
    s.battleUsed = false;
    s.pending = { kind: 'monster', powers: [2, 2, 2], cardIds: ['tieu-do', 'son-tho', 'huynh-thao'] };
    const bIds = by(s, b).cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot).map((c) => c.id);
    s = act(s, { type: 'monsterFight', order: bIds as never });
    expect(song().songCharge).toBe(0);
    expect(s.lastMonsterBattle!.trace!.steps.some((st) => st.defId === 'khieu-ca' && st.amount === RULES.skills.songBoost)).toBe(true);
  });

  it('Khôi Lỗi Sư: đẩy người trong 3 ô tiến/lùi 1, không kích hoạt ô; ngoài tầm/Lý Ngư Tinh không chọn được; hồi chiêu 2', () => {
    let s = mk(3);
    const a = cur(s).id;
    const [b, c] = s.players.filter((x) => x.id !== a).map((x) => x.id);
    team(s, a, ['khoi-loi-su', FILL, FILL]);
    team(s, b, [FILL, FILL, FILL]);
    team(s, c, ['ly-ngu-tinh', FILL, FILL]);
    by(s, a).position = 26;
    by(s, b).position = 1; // cách 3 ô (qua ô 0)
    by(s, c).position = 27;
    const pt = puppetTargets(s, by(s, a))!;
    expect(pt.targets.map((x) => x.id)).toEqual([b]);
    by(s, b).position = 3; // cách 5 ô
    expect(puppetTargets(s, by(s, a))).toBeNull();
    expect(() => act(s, { type: 'puppetMove', targetId: b, dir: 1 })).toThrow(/Khôi Lỗi Sư/);
    by(s, b).position = 1;
    const coins = by(s, b).coins;
    const n = by(s, b).cards.length;
    s = act(s, { type: 'puppetMove', targetId: b, dir: -1 });
    expect(by(s, b).position).toBe(0); // lùi về Xuất phát: không thưởng, không kích hoạt ô
    expect(by(s, b).coins).toBe(coins);
    expect(() => act(s, { type: 'puppetMove', targetId: b, dir: 1 })).toThrow(); // đang hồi chiêu
    expect(by(s, b).cards.length).toBe(n);
    expect(s.pending).toBeNull();
    expect(s.phase).toBe('WAIT_ROLL');
    const card = by(s, a).cards.find((x) => x.definitionId === 'khoi-loi-su')!;
    expect(card.cooldowns.puppet_move_1).toBe(by(s, a).turnCount + 2);
    expect(() => act(s, { type: 'puppetMove', targetId: c, dir: 1 })).toThrow();
  });

  it('Khôi Lỗi Sư: bot dùng trước khi gieo, đẩy lùi người nhiều VP nhất; GameView có mySkills.puppet', () => {
    const s = mk(3);
    const a = cur(s).id;
    const [b, c] = s.players.filter((x) => x.id !== a).map((x) => x.id);
    team(s, a, ['khoi-loi-su', FILL, FILL]);
    by(s, a).position = 5;
    by(s, b).position = 4;
    by(s, c).position = 7;
    by(s, c).achievementVP = 4;
    expect(toGameView(s, a, new Set()).mySkills?.puppet?.targets.map((x) => x.id).sort()).toEqual([b, c].sort());
    expect(botAction(s, a, { type: 'roll' })).toEqual({ type: 'puppetMove', targetId: c, dir: -1 });
  });
});

/** Đợt 14b (Toàn): 4 thức thần SSR + Yên Yên La đổi kỹ năng. */
describe('Đợt 14b — 4 thức thần SSR, Yên Yên La mới', () => {
  it('dữ liệu: 4 thẻ SSR đúng hệ/chiến lực/key; 21 R + 26 SR + 22 SSR', () => {
    const SSR = { 'ngoc-tao-tien': [['Hỏa'], 6, 'surplus_transfer'], 'luong-dien-phat': [['Lôi', 'Phong'], 6, 'duality_2'], 'bi-sa-thien-mon': [['Bách Tướng'], 5, 'coin_seal_vp'], 'bat-tuong-ho-thien': [['Bách Tướng'], 5, 'dice_face_power_3'] } as const;
    for (const [id, [el, base, key]] of Object.entries(SSR)) {
      const d = CARD_BY_ID.get(id)!;
      expect([d.rarity, d.elements, d.basePower, d.effectKey]).toEqual(['SSR', el, base, key]);
      expect(EFFECT_REGISTRY[key].status).toBe('implemented');
    }
    const n = (r: string) => CARD_DEFINITIONS.filter((c) => c.rarity === r).length;
    expect([n('R'), n('SR'), n('SSR')]).toEqual([21, 26, 22]);
    expect(COOLDOWNS.foe_swap_2).toBe(3);
  });

  it('Ngọc Tảo Tiền: thắng đối diện -> đồng minh đang không thắng gần thắng nhất +chênh lệch; thua/hòa -> không', () => {
    // Ngọc 6 vs 2 (chênh 4). Đồng minh: slot 1 thua 2 vs 7, slot 2 hòa 2 vs 2 -> slot 2 nhận +4.
    const r = run(side(['ngoc-tao-tien', FILL, FILL]), side([FILL, 'yeu-dao-co', FILL]));
    expect(r.finals[0]).toEqual([6, 2, 6]);
    // Mọi đồng minh đang thắng -> đồng minh hiệu số thấp nhất.
    expect(run(side(['ngoc-tao-tien', 'yeu-dao-co', 'hac-vo-thuong']), side([FILL, FILL, 'tieu-do'])).finals[0]).toEqual([6, 11, 8]); // Hắc Vô Thường 8 (hiệu số 6) > Yêu Đao Cơ 7 (5) -> Yêu Đao Cơ nhận +4
    expect(run(side(['ngoc-tao-tien', FILL, FILL]), side(['yeu-dao-co', FILL, null])).finals[0]).toEqual([6, 2, 2]);
  });

  it('Lưỡng Diện Phật: thắng -> 2 đối thủ còn lại -2; thua -> 2 đồng minh còn lại +2; hòa -> không', () => {
    expect(run(side(['luong-dien-phat', FILL, FILL]), side([FILL, FILL, FILL])).finals[1]).toEqual([2, 0, 0]);
    expect(run(side(['luong-dien-phat', FILL, FILL]), side(['yeu-dao-co', FILL, FILL])).finals[0]).toEqual([6, 4, 4]);
    const draw = run(side(['luong-dien-phat', FILL, FILL]), side(['hac-vo-thuong', FILL, FILL]));
    expect([draw.finals[0], draw.finals[1]]).toEqual([[6, 2, 2], [6, 2, 2]]);
    // Bị Bát Nhã phong ấn -> không phát.
    expect(run(side(['luong-dien-phat', FILL, FILL]), side(['bat-nha', FILL, FILL])).finals[1]).toEqual([3, 2, 2]);
  });

  it('Bì Sa Thiên Môn: xuất chiến, mỗi 200 linh thạch nhận được -> 1 ấn ký; 3 ấn ký -> +1 VP; dự bị không tính', () => {
    const s = mk();
    const a = cur(s).id;
    team(s, a, ['bi-sa-thien-mon', FILL, FILL]);
    const c = by(s, a).cards.find((x) => x.definitionId === 'bi-sa-thien-mon')!;
    const vp = by(s, a).achievementVP;
    credit(s, a, 450);
    expect([c.seals, c.sealProgress, by(s, a).achievementVP]).toEqual([2, 50, vp]);
    credit(s, a, 150);
    expect([c.seals, c.sealProgress, by(s, a).achievementVP]).toEqual([0, 0, vp + 1]);
    c.assignment = { kind: 'reserve' };
    credit(s, a, 500);
    expect([c.seals, c.sealProgress]).toEqual([0, 0]);
  });

  it('Bất Tương Hồ Thiền: lắc ra 1/6 -> trận kế +3 rồi hết; mặt khác không', () => {
    let s = mk();
    const a = cur(s).id;
    team(s, a, ['bat-tuong-ho-thien', FILL, FILL]);
    const c = () => by(s, a).cards.find((x) => x.definitionId === 'bat-tuong-ho-thien')!;
    dicePrime(s, by(s, a), 3);
    expect(c().primed).toBeFalsy();
    s.rngState = seedFor(6);
    s = act(s, { type: 'roll' });
    expect(c().primed).toBe(true);
    const u = side([null, null, null]);
    u.units[0] = unit('bat-tuong-ho-thien', 0, { primed: true });
    expect(run(u, side([FILL, null, null])).finals[0][0]).toBe(8);
    expect(run(side(['bat-tuong-ho-thien', null, null]), side([FILL, null, null])).finals[0][0]).toBe(5);
    consumePrime(s, by(s, a), [c().id, null, null], () => false);
    expect(c().primed).toBe(false);
  });

  it('Yên Yên La: sau khi công khai, đổi chỗ 2 thẻ có mặt bên đối phương; hồi chiêu 3; đối phương < 2 thẻ thì không', () => {
    const s = mk();
    const a = cur(s).id;
    const d = s.players.find((x) => x.id !== a)!.id;
    const ai = team(s, a, ['yen-yen-la', FILL, FILL]);
    const di = team(s, d, ['huynh-thao', 'tieu-do', 'son-tho']);
    const b = { battleId: 'pb1', lineups: { [a]: ai.slice(), [d]: di.slice() } as Record<string, (string | null)[]> };
    const sw = foeSwap(s, b, by(s, a), by(s, d));
    expect(sw).toHaveLength(1);
    expect(sw[0].side).toBe('D');
    const [x, y] = sw[0].slots;
    expect(b.lineups[d][x]).toBe(di[y]);
    expect(b.lineups[d][y]).toBe(di[x]);
    expect(b.lineups[a]).toEqual(ai);
    const card = by(s, a).cards.find((c) => c.definitionId === 'yen-yen-la')!;
    expect(card.cooldowns.foe_swap_2).toBe(by(s, a).turnCount + 3);
    expect(foeSwap(s, { battleId: 'pb2', lineups: { [a]: ai, [d]: di.slice() } }, by(s, a), by(s, d))).toHaveLength(0); // hồi chiêu
    card.cooldowns = {};
    expect(foeSwap(s, { battleId: 'pb3', lineups: { [a]: ai, [d]: [di[0], null, null] } }, by(s, a), by(s, d))).toHaveLength(0);
  });
});
