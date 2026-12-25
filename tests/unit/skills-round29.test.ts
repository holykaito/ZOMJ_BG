import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, COOLDOWNS, RULES, Rng, applyAction, createGame, merchantOffers, resolveSkills,
  type GameAction, type GameState, type Role, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';

/** Đợt 29 (Toàn, 2026-12-24): chỉnh 16 thức thần — phần hiệu ứng mới. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 2, seed = 51) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'toa-phu';
function team(s: GameState, id: string, defs: string[]) {
  const a = by(s, id).cards.slice(0, 3);
  a.forEach((c, i) => { c.definitionId = defs[i]; c.assignment = { kind: 'active', slot: i as 0 }; c.runtimePowerBonus = 0; });
  return a.map((c) => c.id);
}
const unit = (defId: string, i = 0, extra: Partial<SUnit> = {}): SUnit => {
  const d = CARD_BY_ID.get(defId)!;
  return { cardId: `${defId}#${i}`, defId, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements as string[], ...extra };
};
const side = (ids: (string | null)[], more: Partial<SSide> = {}): SSide => ({ units: ids.map((x, i) => (x ? unit(x, i) : null)), role: 'DIRECT' as Role, targets: {}, ...more });
const info = { regionId: null, regionElement: null, disableGuardBonus: false };

describe('Đợt 29 — số liệu', () => {
  it('chiến lực gốc và hồi chiêu mới', () => {
    expect(['bat-nha', 'di-tan-chan-thien', 'khieu-ca', 'khoi-loi-su'].map((id) => CARD_BY_ID.get(id)!.basePower)).toEqual([4, 5, 4, 5]);
    expect(COOLDOWNS.reroll).toBe(2);
    expect(RULES.skills).toMatchObject({ allyRetriggerChance: 0.4, dreamNullifyChance: 0.5, lossGrowthTotal: 7 });
  });
});

describe('Bạch Vô Thường — chặn tăng chiến lực', () => {
  it('chặn kỹ năng tự cộng và kỹ năng đồng minh của thẻ đối diện; ô khác vẫn được cộng', () => {
    // Bất Tri Hỏa (giữa) +2 hai bên; Tam Vỹ Hồ (3 < 4) tự +2 nhưng bị chặn.
    const r = resolveSkills([side(['bach-vo-thuong', null, null]), side(['tam-vy-ho', 'bat-tri-hoa', FILL])], info);
    expect(r.finals[1]).toEqual([1, 5, 4]);
    expect(r.mods.filter((m) => m.blocked?.includes('Bạch Vô Thường'))).toHaveLength(2);
  });
  it('chặn cả buff bước sau (Lưỡng Diện Phật); không chặn hệ lãnh địa, sự kiện, tích lũy', () => {
    const late = resolveSkills([side(['yeu-dao-co', 'bach-vo-thuong', null]), side(['luong-dien-phat', FILL, FILL])], info);
    expect(late.finals[1]).toEqual([6, 0, 4]);
    const d = side([null, null, null], { extra: [{ slot: 0, amount: 1, label: 'x' }] });
    d.units[0] = unit('khieu-de', 0, { runtime: 5 });
    const r = resolveSkills([side(['bach-vo-thuong', null, null]), d], { ...info, regionElement: 'Bách Tướng' });
    expect(r.finals[1][0]).toBe(2 + 5 + 2 + 1 - 2);
  });
  it('bị phong ấn thì không giảm, không chặn', () => {
    expect(resolveSkills([side(['bach-vo-thuong', null, null]), side(['bat-nha', 'bat-tri-hoa', null])], info).finals[1][0]).toBe(6);
  });
});

describe('Nhật Hòa Phường — thua 1-2 không mất VP / cấp lãnh địa', () => {
  /** p0 đánh lãnh địa 0 của p1 (trấn thủ g). */
  function war(atk: string[], g: string[], level: number, shield = false) {
    let s = mk();
    const [a, d] = [cur(s).id, s.players.find((x) => x.id !== cur(s).id)!.id];
    // Vùng hệ không trùng thẻ nào trong test.
    const t = s.territories[0];
    t.regionId = 'tuyet-vuc';
    Object.assign(t, { ownerId: d, level });
    team(s, a, atk);
    const ids = team(s, d, g);
    by(s, d).cards.slice(0, 3).forEach((c, i) => (c.assignment = { kind: 'garrison', territorySlot: 0, slot: i as 0 }));
    if (shield) t.shield = { ownerId: d, cardId: ids[0], definitionId: 'nhat-muc-lien' };
    const die = new Rng(s.rngState).die(6);
    by(s, a).position = (t.tileIndex - die + 28) % 28;
    s = act(s, { type: 'roll' });
    if (s.phase === 'ROLL_MODIFIER') s = act(s, { type: 'rollModify', kind: 'none' });
    for (const w of [a, d]) s = act(s, { type: 'lockLineup', order: (s.interrupt as { battle: { lineups: Record<string, string[]> } }).battle.lineups[w] }, w);
    return { s, r: s.lastPvpBattle!, t: s.territories[0], d };
  }
  const STRONG = 'hoang-xuyen-chu';
  it('thua 1-2: lãnh địa cấp 2 không bị hạ, cấp 1 không bị tiếp quản, không tốn lá chắn', () => {
    const lv2 = war([STRONG, STRONG, FILL], [FILL, FILL, 'nhat-hoa-phuong'], 2, true);
    expect([lv2.r.attackerWins, lv2.r.defenderWins, lv2.r.outcome, lv2.r.closeKept]).toEqual([2, 1, 'ATTACKER', true]);
    expect([lv2.t.level, lv2.t.ownerId]).toEqual([2, lv2.d]);
    expect(lv2.t.shield).toBeTruthy();
    const lv1 = war([STRONG, STRONG, FILL], [FILL, FILL, 'nhat-hoa-phuong'], 1);
    expect(lv1.s.pending?.kind).not.toBe('capture');
    expect(lv1.t.ownerId).toBe(lv1.d);
  });
  it('thua 0-3, không có thẻ, hoặc thẻ bị phong ấn: xử lý như thường', () => {
    expect(war([STRONG, STRONG, STRONG], [FILL, FILL, 'nhat-hoa-phuong'], 2).t.level).toBe(1);
    expect(war([STRONG, STRONG, FILL], [FILL, FILL, 'bach-lang'], 2).t.level).toBe(1);
    // Bát Nhã phong ấn Nhật Hòa Phường ở vị trí 0 (4-4 hòa); vị trí 2 thủ thắng, vị trí 1 công thắng.
    const sealed = war(['bat-nha', STRONG, STRONG], ['nhat-hoa-phuong', FILL, FILL], 1);
    expect(sealed.r.closeKept).toBeUndefined();
    expect(sealed.s.pending?.kind).toBe('capture');
  });
});

describe('Nhật Hòa Phường — giao tranh trực tiếp (đợt 29b)', () => {
  function duel(atk: string[], def: string[]) {
    let s = mk();
    const [a, d] = [cur(s).id, s.players.find((x) => x.id !== cur(s).id)!.id];
    team(s, a, atk);
    team(s, d, def);
    by(s, a).position = by(s, d).position = 1;
    s.phase = 'OPTIONAL_ENCOUNTER';
    s = act(s, { type: 'challenge', targetId: d });
    s = act(s, { type: 'respondChallenge', response: 'accept' }, d);
    for (const w of [a, d]) s = act(s, { type: 'lockLineup', order: (s.interrupt as { battle: { lineups: Record<string, string[]> } }).battle.lineups[w] }, w);
    return { r: s.lastPvpBattle!, vp: [by(s, a).achievementVP, by(s, d).achievementVP] };
  }
  const S = 'hoang-xuyen-chu';
  it('thua 1-2 dù là bên bị thách hay bên thách: người thắng không được +1 VP, linh thạch vẫn chuyển', () => {
    const x = duel([S, S, FILL], [FILL, FILL, 'nhat-hoa-phuong']);
    expect([x.r.outcome, x.r.closeKept, x.r.vp, x.r.coinsMoved]).toEqual(['ATTACKER', true, 0, 100]);
    expect(x.vp).toEqual([0, 0]);
    const y = duel([FILL, FILL, 'nhat-hoa-phuong'], [S, S, FILL]);
    expect([y.r.outcome, y.r.closeKept, y.r.vp]).toEqual(['DEFENDER', true, 0]);
    expect(y.vp).toEqual([0, 0]);
  });
  it('thua 0-3 hoặc thẻ ở bên thắng: vẫn +1 VP', () => {
    expect(duel([S, S, S], [FILL, FILL, 'nhat-hoa-phuong']).vp).toEqual([1, 0]);
    const w = duel([S, 'nhat-hoa-phuong', FILL], [FILL, FILL, S]);
    expect([w.r.attackerWins, w.r.defenderWins, w.r.closeKept]).toEqual([2, 1, undefined]);
    expect(w.vp).toEqual([1, 0]);
  });
});

describe('Hoa Điểu Quyển — 2 ô ngẫu nhiên thành Suối', () => {
  /** Kết thúc lượt hiện tại mà không gieo. */
  const pass = (s: GameState) => {
    s.phase = 'TURN_MANAGE';
    s.pending = null;
    return act(s, { type: 'endTurn' });
  };
  const blooms = (s: GameState) => s.tiles.filter((t) => t.bloom);
  it('đầu lượt chủ: đúng 2 ô, không đụng Xuất phát/lãnh địa/Boss; hết lượt trả ô cũ, lượt sau chọn lại; rời đội thì hết', () => {
    let s = mk();
    const original = s.tiles.map((t) => t.type);
    const me = cur(s).id;
    team(s, me, ['hoa-dieu-quyen', FILL, FILL]);
    s = pass(s);
    expect(blooms(s)).toHaveLength(0); // lượt đối thủ
    const seen = new Set<string>();
    for (let k = 0; k < 6; k++) {
      s = pass(s);
      expect(cur(s).id).toBe(me);
      const b = blooms(s);
      expect(b).toHaveLength(2);
      for (const t of b) {
        expect(t.type).toBe('spring');
        expect(['start', 'territory', 'boss', 'spring']).not.toContain(original[t.index]);
      }
      expect(s.tiles.filter((t) => !t.bloom).every((t) => t.type === original[t.index])).toBe(true);
      seen.add(b.map((t) => t.index).join());
      s = pass(s);
      expect(s.tiles.map((t) => t.type)).toEqual(original); // hết lượt mình là trở lại
      expect(blooms(s)).toHaveLength(0);
    }
    expect(seen.size).toBeGreaterThan(1);
    by(s, me).cards[0].assignment = { kind: 'reserve' };
    s = pass(s);
    expect(s.tiles.map((t) => t.type)).toEqual(original);
  });
  it('không chọn Khe Nứt đang giam người', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let s = mk(2, seed);
      team(s, cur(s).id, ['hoa-dieu-quyen', FILL, FILL]);
      s = pass(s);
      cur(s).position = 14;
      cur(s).rift = { failedRolls: 0 };
      s = pass(s);
      expect(s.tiles[14].type).toBe('rift');
    }
  });
});

describe('Thanh Oa Từ Khí — Thương hội dễ có SR/SSR', () => {
  it('tỉ lệ thẻ R giảm, SR và SSR tăng khi thẻ xuất chiến', () => {
    const s = mk();
    const p = cur(s);
    const count = (defs: string[]) => {
      team(s, p.id, defs);
      const rng = new Rng(7);
      const n: Record<string, number> = { R: 0, SR: 0, SSR: 0 };
      for (let i = 0; i < 3000; i++) for (const id of merchantOffers(s, rng, p)) n[CARD_BY_ID.get(id)!.rarity]++;
      return { SR: n.SR / 9000, SSR: n.SSR / 9000 };
    };
    const off = count([FILL, FILL, FILL]);
    const on = count(['thanh-oa-tu-khi', FILL, FILL]);
    expect(off.SR).toBeCloseTo(0.3, 1);
    expect(on.SR - off.SR).toBeGreaterThan(0.03);
    expect(on.SSR - off.SSR).toBeGreaterThan(0.01); // vòng 1: 2,2% -> 3,7% (đợt 31)
  });
});
