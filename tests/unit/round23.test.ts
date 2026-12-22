import { describe, expect, it } from 'vitest';
import {
  BOSS_BY_ID, BOSS_CONFIG, CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, applyAction, applyStatus, createGame, defaultTurnAction, favoredBonusOf, leaveTile, payMaturedVault,
  resolveBossBattle, resolveSkills, skillLocked, springPass, toGameView, traceFromSkills, triggerMarks,
  type BossPlayerSlot, type GameAction, type GameState, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';
import { legacyTier } from './_tiers';

/** Đợt 23 (Toàn, 2026-12-22): Boss cộng hệ, Hoa Điểu Quyển, Bỉ Ngạn Hoa, Linh Khố riêng tư. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const other = (s: GameState) => s.players.find((p) => p.id !== cur(s).id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'toa-phu';
function team(s: GameState, id: string, defs: string[]) {
  const a = by(s, id).cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defs[i]; c.cooldowns = {}; });
  return a;
}
const rngFor = (face: number) => { for (let n = 1; ; n++) if (new Rng(n).die(6) === face) return n; };
const SPRING = RULES.board.tiles.find((t) => t.type === 'spring')!.index;
const card = (id: string): BossPlayerSlot => ({ cardId: `c-${id}`, definitionId: id, basePower: CARD_BY_ID.get(id)!.basePower });
const unit = (defId: string, extra: Partial<SUnit> = {}): SUnit => {
  const d = CARD_BY_ID.get(defId)!;
  return { cardId: `u-${defId}`, defId, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements, ...extra };
};
const side = (units: (SUnit | null)[], extra: Partial<SSide> = {}): SSide => ({ units, role: 'DIRECT', targets: {}, ...extra });
const info = { regionId: null, regionElement: null, disableGuardBonus: false };

describe('Boss cộng +1 cho hệ được ưu ái', () => {
  it('bảng hệ theo Toàn', () => {
    const want = { BOSS01: ['Quang', 'Thổ'], BOSS02: ['Hỏa', 'Thủy'], BOSS03: ['Bách Tướng', 'Lôi'], BOSS04: ['Mộc', 'Thổ'], BOSS05: ['Mộc', 'Kim'], BOSS06: ['Ám', 'Kim'], BOSS07: ['Quang', 'Lôi'] };
    const names = { BOSS01: 'Hoang Cốt Lâu', BOSS02: 'Địa Thổ Chu', BOSS03: 'Lung Xa', BOSS04: 'Thận Khí Lâu', BOSS05: 'Địa Chấn Niêm', BOSS06: 'Quỷ Linh Ca Kỹ', BOSS07: 'Dạ Hoang Thần' };
    for (const [id, els] of Object.entries(want)) {
      expect(BOSS_BY_ID.get(id)!.name).toBe(names[id as keyof typeof names]);
      expect(BOSS_BY_ID.get(id)!.favoredElements).toEqual(els);
    }
    expect(BOSS_CONFIG.favoredBonus).toBe(1);
  });
  it('mỗi thẻ đúng hệ +1 (kể cả thẻ thứ hai), thẻ khác hệ không; chuỗi xử lý khớp kết quả', () => {
    const hoa = CARD_DEFINITIONS.find((d) => d.elements.includes('Hỏa'))!.id;
    const kim = CARD_DEFINITIONS.find((d) => d.elements.every((e) => e === 'Kim'))!.id;
    const thuy = CARD_DEFINITIONS.find((d) => d.elements.includes('Thủy'))!.id;
    const fight = (boss: string) => resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: boss, slots: [card(kim), card(hoa), card(kim)], support: card(thuy), rng: new Rng(3) });
    const r = fight('BOSS02');
    expect(r.ledger.filter((e) => e.effectKey.startsWith('boss_element'))).toMatchObject([{ targetSlot: 1, amount: 1 }, { targetSlot: 1, amount: 1 }]);
    const sum = r.trace.steps.filter((t) => t.targetSide === 0 && t.targetSlot === 1 && !t.blocked).reduce((a, t) => a + t.amount, r.trace.base[0][1]);
    expect(sum).toBe(r.trace.finals[0][1]);
    expect(fight('BOSS07').ledger.filter((e) => e.effectKey.startsWith('boss_element')).length).toBe([kim, hoa, kim, thuy].filter((c) => favoredBonusOf('BOSS07', c)).length);
  });
  it('thẻ trùng cả hai hệ chỉ +1', () => {
    for (const b of BOSS_CONFIG.bosses) for (const d of CARD_DEFINITIONS) expect(favoredBonusOf(b.id, d.id)).toBe(d.elements.some((e) => b.favoredElements.includes(e)) ? 1 : 0);
  });
});

describe('Hoa Điểu Quyển — đi qua Suối Linh Tuyền', () => {
  it('đi qua không dừng: hưởng hiệu ứng ô và được nạp +2; không có thẻ thì không', () => {
    for (const has of [true, false]) {
      let s = mk(2);
      const me = cur(s);
      const [a, b] = team(s, me.id, [has ? 'hoa-dieu-quyen' : FILL, 'son-tho', FILL]);
      b.cooldowns = { dice_adjust_1: 99 };
      me.position = SPRING - 2;
      applyStatus(s, { statusKey: 'NEXT_BATTLE_EVENT_WEAKEN', sourceEventId: 'EVT10', scope: 'PLAYER', targetId: me.id, charges: 1, appliedTurnSerial: s.turnSerial });
      s.rngState = rngFor(5);
      s = act(s, { type: 'roll' });
      const p = by(s, me.id);
      expect(p.position).not.toBe(SPRING);
      expect(p.cards.find((c) => c.id === b.id)!.cooldowns.dice_adjust_1 ?? 0).toBe(has ? 0 : 99);
      expect(s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_EVENT_WEAKEN')).toBe(!has);
      expect(!!p.cards.find((c) => c.id === a.id)!.primed).toBe(has);
    }
  });
  it('không đi tới suối thì không được nạp; dừng đúng ô suối vẫn được nạp', () => {
    const s = mk(2);
    const [a] = team(s, cur(s).id, ['hoa-dieu-quyen', FILL, FILL]);
    springPass(s, cur(s), SPRING - 4, 3, false);
    expect(a.primed).toBeFalsy();
    springPass(s, cur(s), SPRING - 3, 3, false);
    expect(a.primed).toBe(true);
  });
  it('trận kế +2 rồi hết', () => {
    const boosted = resolveSkills([side([unit('hoa-dieu-quyen', { primed: true }), null, null]), side([unit(FILL), null, null])], info);
    expect(boosted.finals[0][0]).toBe(5 + RULES.skills.springPassBoost);
    let s = mk(2);
    const me = cur(s);
    const [a] = team(s, me.id, ['hoa-dieu-quyen', FILL, FILL]);
    a.primed = true;
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'monster', powers: [2, 2, 2], cardIds: [FILL, FILL, FILL] };
    s = act(s, { type: 'monsterFight', order: me.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id) });
    expect(s.lastMonsterBattle!.slots[0].final).toBe(7);
    expect(by(s, me.id).cards.find((c) => c.id === a.id)!.primed).toBe(false);
  });
});

describe('Bỉ Ngạn Hoa — khóa kỹ năng ở trận kế tiếp', () => {
  const step = (s: GameState) => {
    const owner = cur(s);
    const foe = other(s);
    team(s, owner.id, ['bi-ngan-hoa', FILL, FILL]);
    owner.position = 3;
    leaveTile(s, owner, 2);
    foe.position = 2;
    foe.achievementVP = 0;
    triggerMarks(s, foe);
    return foe;
  };
  it('giẫm dấu (kể cả hết VP) nhận trạng thái, không cộng dồn', () => {
    const s = mk(2);
    const foe = step(s);
    triggerMarks(s, foe);
    expect(s.statuses.filter((x) => x.statusKey === 'NEXT_BATTLE_SKILL_LOCK')).toMatchObject([{ targetId: foe.id, charges: 1 }]);
  });
  it('mỗi thẻ khoảng 25%, độc lập, tất định trong cùng trận', () => {
    let hit = 0;
    let multi = 0;
    const N = 3000;
    const s = mk(2);
    const foe = step(s);
    for (let i = 0; i < N; i++) {
      s.rngState = i * 7919 + 13;
      const l = foe.cards.slice(0, 3).map((c) => skillLocked(s, foe, c.id));
      expect(foe.cards.slice(0, 3).map((c) => skillLocked(s, foe, c.id))).toEqual(l);
      const n = l.filter(Boolean).length;
      hit += n;
      if (n > 1) multi++;
    }
    expect(hit / (N * 3)).toBeGreaterThan(0.22);
    expect(hit / (N * 3)).toBeLessThan(0.28);
    expect(multi / N).toBeGreaterThan(0.11); // độc lập: 15,6%
    expect(multi / N).toBeLessThan(0.2);
  });
  it('thẻ bị khóa mất kỹ năng, không phong ấn được đối phương; hiện trong chuỗi xử lý', () => {
    const seal = CARD_DEFINITIONS.find((d) => d.effectKey === 'seal_opposite')!.id;
    const A = side([unit(seal), unit('hoa-dieu-quyen', { primed: true }), null], { locked: [true, true, false] });
    const B = side([unit('thanh-co'), unit(FILL), null]);
    const r = resolveSkills([A, B], info);
    expect(r.sealed[0]).toEqual([true, true, false]);
    expect(r.sealed[1]).toEqual([false, false, false]);
    expect(r.finals[0][1]).toBeLessThanOrEqual(5);
    expect(traceFromSkills([A, B], r).steps.filter((x) => x.effectKey === 'mark_tile_vp')).toMatchObject([{ seal: true, targetSide: 0, targetSlot: 0 }, { seal: true, targetSide: 0, targetSlot: 1 }]);
  });
  it('trận Yêu quái và trận Boss đều áp khóa rồi tiêu trạng thái', () => {
    for (const kind of ['monster', 'boss'] as const) {
      let s = mk(2);
      const me = cur(s);
      team(s, me.id, ['hai-phuong-chu', 'hai-phuong-chu', 'hai-phuong-chu']);
      applyStatus(s, { statusKey: 'NEXT_BATTLE_SKILL_LOCK', sourceEventId: 'BI_NGAN', scope: 'PLAYER', targetId: me.id, charges: 1, appliedTurnSerial: s.turnSerial });
      const order = me.cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
      while (order.filter((id) => skillLocked(s, me, id)).length !== 1) s.rngState = (s.rngState + 101) >>> 0;
      const at = order.findIndex((id) => skillLocked(s, me, id));
      let trace;
      if (kind === 'monster') {
        s.phase = 'TILE_ACTION';
        s.pending = { kind: 'monster', powers: [2, 2, 2], cardIds: [FILL, FILL, FILL] };
        s = act(s, { type: 'monsterFight', order });
        trace = s.lastMonsterBattle!.trace!;
        expect(s.lastMonsterBattle!.slots.map((x) => x.final - x.base)).toEqual([0, 1, 2].map((i) => (i === at ? 0 : 2)));
      } else {
        const b = s.bosses[0];
        b.definitionId = 'BOSS03';
        me.position = b.tileIndex;
        s.phase = 'TILE_ACTION';
        s.bossEncounter = { encounterId: 'e', bossInstanceId: b.bossInstanceId, playerId: me.id, tableRound: 1, tierId: 'EARLY' };
        s = act(s, { type: 'bossFight', bossInstanceId: b.bossInstanceId, order });
        trace = s.lastBossBattle!.trace!;
        expect(s.lastBossBattle!.slots[at].playerMods.some((m) => m.effectKey === 'pve_boost_2')).toBe(false);
      }
      expect(trace.steps.filter((x) => x.effectKey === 'mark_tile_vp').map((x) => x.targetSlot)).toEqual([at]);
      expect(s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_SKILL_LOCK')).toBe(false);
    }
  });
});

describe('Linh Khố chỉ chính chủ thấy', () => {
  it('người khác không thấy khoản gửi, nhật ký, số khoản còn gửi được, phiếu lãi', () => {
    let s = mk(3);
    const me = cur(s);
    const foe = other(s);
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'vault' };
    const pub = toGameView(s, foe.id, new Set());
    expect(pub.pending).toEqual({ kind: 'vault' });
    expect(toGameView(s, me.id, new Set()).pending!.vaultQuote).toBeTruthy();
    s = act(s, { type: 'vaultDeposit', amount: 100 });
    applyStatus(s, { statusKey: 'VAULT_NEXT_RATE', sourceEventId: 'EVT28', scope: 'PLAYER', targetId: me.id, charges: 1, appliedTurnSerial: s.turnSerial });
    const mine = toGameView(s, me.id, new Set());
    const theirs = toGameView(s, foe.id, new Set());
    expect(mine.players.find((p) => p.id === me.id)!.vault).toHaveLength(1);
    expect(mine.log.some((l) => l.text.includes('gửi 100'))).toBe(true);
    expect(theirs.players.every((p) => p.vault.length === 0)).toBe(true);
    expect(JSON.stringify(theirs)).not.toMatch(/gửi 100|VAULT_NEXT_RATE|payout/);
    s.tableRound += RULES.specialTiles.vault.roundsToMature;
    payMaturedVault(s, by(s, me.id));
    expect(toGameView(s, me.id, new Set()).log.some((l) => l.text.includes('Linh Khố đáo hạn'))).toBe(true);
    expect(toGameView(s, foe.id, new Set()).log.some((l) => l.text.includes('Linh Khố đáo hạn'))).toBe(false);
    expect(toGameView(s, null, new Set()).log.some((l) => l.secret)).toBe(false);
  });
});

describe('Từ chối thách đấu', () => {
  it('trả đúng 50 linh thạch cho người thách, kể cả khi hết giờ', () => {
    for (const timeout of [false, true]) {
      let s = mk(2);
      const a = cur(s);
      const d = other(s);
      a.coins = d.coins = 500;
      s.interrupt = { kind: 'challenge', challengerId: a.id, defenderId: d.id };
      const t = defaultTurnAction(s)!;
      s = timeout ? applyAction(s, t.playerId, t.action) : act(s, { type: 'respondChallenge', response: 'decline' }, d.id);
      expect([by(s, a.id).coins, by(s, d.id).coins]).toEqual([550, 450]);
    }
  });
});
