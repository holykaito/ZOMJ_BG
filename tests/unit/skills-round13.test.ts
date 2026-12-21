import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, COOLDOWNS, EFFECT_REGISTRY, RULES, Rng, applyAction, botAction, createGame, defaultTurnAction, diceOptions, lossGrowth, resolveBossBattle, resolveSkills, toGameView,
  type BossPlayerSlot, type GameAction, type GameState, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';
import { legacyTier } from './_tiers';

/** Đợt 13 (Toàn, 2026-12-21): 10 thức thần mới. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 2, seed = 31) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'toa-phu'; // R, 2 chiến lực, chỉ có kỹ năng qua Xuất phát
function team(s: GameState, id: string, defs: string[]) {
  const p = by(s, id);
  const a = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defs[i]; c.cooldowns = {}; c.restUntilTurn = null; c.runtimePowerBonus = 0; });
  for (const c of p.cards) if (c.assignment.kind !== 'active') c.definitionId = FILL;
  return a.map((c) => c.id);
}
/** Seed RNG mà lần gieo kế ra `face` và lần rút [0,1) tiếp theo thỏa `pred`. */
const seedFor = (face: number, pred: (x: number) => boolean = () => true) => {
  for (let n = 1; ; n++) {
    const r = new Rng(n);
    if (r.die(6) === face && pred(r.next())) return n;
  }
};

const unit = (defId: string, i = 0): SUnit => {
  const d = CARD_BY_ID.get(defId)!;
  return { cardId: `${defId}#${i}`, defId, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements as string[] };
};
const side = (ids: (string | null)[]): SSide => ({ units: ids.map((x, i) => (x ? unit(x, i) : null)), role: 'DIRECT', targets: {} });
const run = (a: (string | null)[], b: (string | null)[], rand?: () => number) => resolveSkills([side(a), side(b)], { regionId: null, regionElement: null, disableGuardBonus: false, rand });

const NEW = {
  'co-lung-hoa': ['R', 2, 'summon_step_1'],
  'co-doc-su': ['SR', 4, 'weaken_ssr_1'],
  'ly-ngu-tinh': ['SR', 3, 'absorb_debuff_2'],
  'ha-dong': ['R', 2, 'water_foe_growth'],
  'khieu-de': ['R', 2, 'loss_growth'],
  'tho-hoan': ['R', 2, 'bad_event_dodge_50'],
  'cuu-menh-mieu': ['SR', 4, 'pass_steal_25'],
  'khieu-muoi': ['SR', 3, 'pass_stop_30'],
  'doc-nhan-tieu-tang': ['R', 3, 'mirror_debuff'],
  'ho-diep-tinh': ['SR', 3, 'ally_retrigger_25'],
} as const;

describe('Đợt 13 — dữ liệu 10 thẻ mới', () => {
  it('55 thẻ, 10 thẻ mới đúng độ hiếm/chiến lực/key, có trong registry, ảnh placeholder', () => {
    expect(CARD_DEFINITIONS).toHaveLength(55);
    for (const [id, [rarity, base, key]] of Object.entries(NEW)) {
      const d = CARD_BY_ID.get(id)!;
      expect(d, id).toBeDefined();
      expect([d.rarity, d.basePower, d.effectKey]).toEqual([rarity, base, key]);
      expect(EFFECT_REGISTRY[key].status).toBe('implemented');
      expect(d.imageUrl).toBe('assets/placeholders/shikigami.svg');
    }
    expect(COOLDOWNS.summon_step_1).toBe(0);
  });
});

describe('Đợt 13 — kỹ năng giao tranh', () => {
  it('Cổ Độc Sư: -1 mỗi đối thủ SSR có mặt', () => {
    const r = run(['co-doc-su', null, null], ['yeu-dao-co', FILL, 'hoang-xuyen-chu']);
    const m = r.mods.filter((x) => x.defId === 'co-doc-su' && !x.blocked);
    expect(m.map((x) => [x.targetSlot, x.amount])).toEqual([[0, -1], [2, -1]]);
    expect(r.finals[1]).toEqual([6, 2, 6]);
  });
  it('Hà Đồng: +1 mỗi đối thủ hệ Thủy, tối đa +3', () => {
    expect(run(['ha-dong', null, null], ['vu-nu', 'tieu-do', FILL]).finals[0][0]).toBe(4);
    expect(run(['ha-dong', null, null], ['vu-nu', 'tieu-do', 'hoang-xuyen-chu']).finals[0][0]).toBe(5);
    expect(run(['ha-dong', null, null], [FILL, FILL, FILL]).finals[0][0]).toBe(2);
  });
  it('Độc Nhãn Tiểu Tăng: bị giảm X thì mọi đối thủ -X (tối đa 3), không phản đòn dây chuyền', () => {
    // Bạch Vô Thường -2 lên Độc Nhãn -> cả 3 đối thủ -2.
    const r = run([null, 'doc-nhan-tieu-tang', null], [FILL, 'bach-vo-thuong', FILL]);
    expect(r.finals[0][1]).toBe(1);
    expect(r.finals[1]).toEqual([0, 2, 0]);
    // Đại Thiên Cẩu -1, Bạch Vô Thường -2, Thanh Cơ -1 (liền kề) = -4 -> phản đòn tối đa 3.
    const c = run([null, 'doc-nhan-tieu-tang', null], ['dai-thien-cau', 'bach-vo-thuong', 'thanh-co']);
    const mir = c.mods.filter((x) => x.defId === 'doc-nhan-tieu-tang');
    expect(mir).toHaveLength(3);
    expect(mir.every((x) => x.amount === -3)).toBe(true);
    // Hai Độc Nhãn đối diện nhau: không ai bị giảm từ kỹ năng -> không phản đòn.
    expect(run(['doc-nhan-tieu-tang', null, null], ['doc-nhan-tieu-tang', null, null]).mods).toHaveLength(0);
  });
  it('Lý Ngư Tinh: hấp thụ tối đa 2 điểm giảm trên cả đội; hấp thụ một phần giữ phần còn lại', () => {
    const r = run([FILL, 'ly-ngu-tinh', FILL], ['dai-thien-cau', FILL, FILL]);
    expect(r.finals[0]).toEqual([2, 3, 1]);
    expect(r.mods.filter((x) => x.blocked === 'Lý Ngư Tinh hấp thụ')).toHaveLength(2);
    // Đại Thiên Cẩu -1 ×3 + Bạch Vô Thường -2 ở giữa: slot 0 hấp thụ 1, slot 1 hấp thụ 1/2.
    const p = run([FILL, 'ly-ngu-tinh', FILL], [FILL, 'bach-vo-thuong', 'dai-thien-cau']);
    expect(p.finals[0]).toEqual([2, 1, 1]);
    expect(p.absorbs.reduce((a, x) => a + x.amount, 0)).toBe(2);
    // Lý Ngư Tinh bị phong ấn (Bát Nhã đối diện) -> không hấp thụ.
    expect(run([FILL, 'ly-ngu-tinh', FILL], ['dai-thien-cau', 'bat-nha', FILL]).finals[0]).toEqual([1, 2, 1]);
  });
  it('Lý Ngư Tinh hấp thụ cả phản đòn của Độc Nhãn Tiểu Tăng phía đối phương', () => {
    const r = run([null, 'doc-nhan-tieu-tang', null], ['ly-ngu-tinh', 'bach-vo-thuong', FILL]);
    // Phản đòn -2 lên cả 3: Lý Ngư hấp thụ 2 điểm đầu (slot 0) -> slot 1, 2 vẫn -2.
    expect(r.finals[1]).toEqual([3, 2, 0]);
  });
  it('Hồ Điệp Tinh: 25% (RNG server) tái kích hoạt modifier của đồng minh; không RNG -> không kích hoạt', () => {
    // Huỳnh Thảo ở slot 0 +2 cho đồng minh liền kề (slot 1 = Hồ Điệp Tinh).
    expect(run(['huynh-thao', 'ho-diep-tinh', FILL], [null, null, null], () => 0).finals[0][1]).toBe(7);
    expect(run(['huynh-thao', 'ho-diep-tinh', FILL], [null, null, null], () => 0.99).finals[0][1]).toBe(5);
    expect(run(['huynh-thao', 'ho-diep-tinh', FILL], [null, null, null]).finals[0][1]).toBe(5);
    // Tái kích hoạt debuff: Bạch Vô Thường -2 -> thêm -2 (đối diện còn 0).
    const d = run(['bach-vo-thuong', 'ho-diep-tinh', null], ['yeu-dao-co', null, null], () => 0);
    expect(d.finals[1][0]).toBe(3);
    expect(d.mods.filter((x) => x.echo)).toHaveLength(1);
  });
  it('Boss: Lý Ngư Tinh hấp thụ, Độc Nhãn phản đòn debuff thường của Boss', () => {
    const slot = (defId: string, i: number): BossPlayerSlot => ({ cardId: `c${i}`, definitionId: defId, basePower: CARD_BY_ID.get(defId)!.basePower });
    // BOSS05 Địa Chấn: -2 lên thẻ chiến lực gốc cao nhất (Độc Nhãn 3 ở slot 1).
    const slots: [BossPlayerSlot, BossPlayerSlot, BossPlayerSlot] = [slot(FILL, 0), slot('doc-nhan-tieu-tang', 1), slot(FILL, 2)];
    const base = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS05', slots, rng: new Rng(3) });
    const mir = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS05', slots, rng: new Rng(3), mirrorSrc: [1], mirrorMax: 3 });
    expect(mir.slots.map((x) => x.bossFinal)).toEqual(base.slots.map((x) => Math.max(0, x.bossFinal - 2)));
    const abs = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS05', slots, rng: new Rng(3), absorbSrc: [0], absorbMax: 2 });
    expect(abs.slots[1].playerFinal).toBe(3);
    expect(base.slots[1].playerFinal).toBeLessThan(3);
  });
});

describe('Đợt 13 — kỹ năng bản đồ', () => {
  it('Cổ Lung Hỏa: chỉ khi ô sau điểm đến là Triệu hồi; chọn +1 thì dừng ở Triệu hồi; bot luôn chọn', () => {
    let s = mk();
    const me = cur(s).id;
    team(s, me, ['co-lung-hoa', FILL, FILL]);
    by(s, me).position = 3;
    expect(diceOptions(s, by(s, me), 4)).toEqual([expect.objectContaining({ kind: 'delta', delta: 1 })]); // 3+4=7, ô 8 Triệu hồi
    expect(diceOptions(s, by(s, me), 3)).toEqual([]);
    s.rngState = seedFor(4);
    s = act(s, { type: 'roll' });
    expect(s.phase).toBe('ROLL_MODIFIER');
    expect(botAction(s, me, { type: 'rollModify', kind: 'none' })).toMatchObject({ type: 'rollModify', kind: 'delta', delta: 1 });
    const n = by(s, me).cards.length;
    s = act(s, { type: 'rollModify', kind: 'delta', cardId: s.rollCtx!.options[0].cardId, delta: 1 });
    expect(by(s, me).position).toBe(8);
    expect(by(s, me).cards.length).toBe(n + 1);
  });

  it('Khiêu Muội: đối thủ đi lướt qua có 30% dừng lại; Lý Ngư Tinh miễn', () => {
    const setup = (seed: number, mover: string[]) => {
      const s = mk();
      const a = cur(s).id;
      const b = s.players.find((x) => x.id !== a)!.id;
      team(s, a, mover);
      team(s, b, ['khieu-muoi', FILL, FILL]);
      by(s, a).position = 8;
      by(s, b).position = 10;
      s.rngState = seed;
      return { s: act(s, { type: 'roll' }), a, b };
    };
    const hit = setup(seedFor(5, (x) => x < RULES.skills.passStopChance), [FILL, FILL, FILL]);
    expect(by(hit.s, hit.a).position).toBe(10);
    expect(hit.s.lastRoll!.trapBy).toBe(hit.b);
    const miss = setup(seedFor(5, (x) => x >= RULES.skills.passStopChance), [FILL, FILL, FILL]);
    expect(by(miss.s, miss.a).position).toBe(13);
    const immune = setup(seedFor(5, (x) => x < RULES.skills.passStopChance), ['ly-ngu-tinh', FILL, FILL]);
    expect(by(immune.s, immune.a).position).toBe(13);
  });

  it('Lý Ngư Tinh: đi xuyên lá phong; không bị chọn hoán đổi vị trí (EVT14)', () => {
    let s = mk();
    const a = cur(s).id;
    const b = s.players.find((x) => x.id !== a)!.id;
    team(s, a, ['ly-ngu-tinh', FILL, FILL]);
    s.mapleMarks = [{ tile: 10, ownerId: b, cardId: 'x', definitionId: 'quy-nu-hong-diep' }];
    by(s, a).position = 8;
    s.rngState = seedFor(5);
    s = act(s, { type: 'roll' });
    expect(by(s, a).position).toBe(13);
    expect(s.mapleMarks).toHaveLength(1); // lá phong không bị tiêu
    // EVT14 do b rút: a (có Lý Ngư Tinh) không nằm trong danh sách mục tiêu.
    let e = mk(3);
    const drawer = cur(e).id;
    const victim = e.players.find((x) => x.id !== drawer)!.id;
    team(e, victim, ['ly-ngu-tinh', FILL, FILL]);
    team(e, drawer, [FILL, FILL, FILL]);
    for (const p of e.players) if (p.id !== drawer) p.position = 20 + p.seat;
    e.eventDeck.drawPile = ['EVT14', ...e.eventDeck.drawPile.filter((x) => x !== 'EVT14')];
    by(e, drawer).position = 0;
    e.rngState = seedFor(2);
    e = act(e, { type: 'roll' });
    expect(e.pending, JSON.stringify(e.log.slice(-3))).toMatchObject({ kind: 'event' });
    expect((e.pending as { options: string[] }).options).not.toContain(victim);
  });

  it('Cửu Mệnh Miêu: đi lướt qua người khác lấy 25 linh thạch; dừng cùng ô thì không', () => {
    const go = (bPos: number) => {
      let s = mk();
      const a = cur(s).id;
      const b = s.players.find((x) => x.id !== a)!.id;
      team(s, a, ['cuu-menh-mieu', FILL, FILL]);
      team(s, b, [FILL, FILL, FILL]);
      by(s, a).position = 8;
      by(s, b).position = bPos;
      const coins = [by(s, a).coins, by(s, b).coins];
      s.rngState = seedFor(5);
      s = act(s, { type: 'roll' });
      return { s, a, b, coins };
    };
    const r = go(10);
    expect(by(r.s, r.b).coins).toBe(r.coins[1] - RULES.skills.passStealCoins);
    const land = go(13);
    expect(by(land.s, land.b).coins).toBe(land.coins[1]);
  });

  it('Thố Hoàn: sự kiện bất lợi (EVT08) có thể bị hóa giải 50%', () => {
    let dodged = 0;
    let hit = 0;
    for (let n = 1; n < 400 && (dodged < 2 || hit < 2); n++) {
      const r = new Rng(n);
      if (r.die(6) !== 2) continue;
      let s = mk();
      const me = cur(s).id;
      team(s, me, ['tho-hoan', FILL, FILL]);
      by(s, me).position = 0;
      s.eventDeck.drawPile = ['EVT08', ...s.eventDeck.drawPile.filter((x) => x !== 'EVT08')];
      const coins = by(s, me).coins;
      s.rngState = n;
      s = act(s, { type: 'roll' });
      if (by(s, me).coins === coins) {
        dodged++;
        expect(s.lastEvent!.note).toMatch(/Thố Hoàn/);
      } else {
        hit++;
        expect(by(s, me).coins).toBe(coins - 100);
      }
    }
    expect(dodged).toBeGreaterThan(0);
    expect(hit).toBeGreaterThan(0);
  });

  it('Khiêu Đệ: thua trận +1 tích lũy (tối đa 3), hiển thị trong view; thua Yêu quái cũng tính', () => {
    let s = mk();
    const me = cur(s).id;
    const ids = team(s, me, ['khieu-de', FILL, FILL]);
    const p = by(s, me);
    for (let k = 0; k < 5; k++) lossGrowth(s, p, ids, () => false);
    expect(p.cards.find((c) => c.id === ids[0])!.runtimePowerBonus).toBe(3);
    expect(toGameView(s, me, new Set()).myCards.find((c) => c.id === ids[0])!.runtimeBonus).toBe(3);
    lossGrowth(s, p, ids, (i) => i === 0); // bị phong ấn -> không tăng (đã max vẫn giữ)
    // Thua Yêu quái.
    s = mk();
    const me2 = cur(s).id;
    const t2 = team(s, me2, ['khieu-de', FILL, FILL]);
    by(s, me2).position = 1;
    s.rngState = seedFor(3); // 1 -> 4 (Yêu quái)
    s = act(s, { type: 'roll' });
    expect(s.pending).toMatchObject({ kind: 'monster' });
    (s.pending as { powers: number[] }).powers = [9, 9, 9];
    s = act(s, { type: 'monsterFight', order: t2 as never });
    expect(by(s, me2).cards.find((c) => c.id === t2[0])!.runtimePowerBonus).toBe(1);
    void defaultTurnAction;
  });
});
