import { settleRaid } from './_raid';
import { rollSkip } from './_roll';
import { legacyTier } from './_tiers';
import { describe, expect, it } from 'vitest';
import {
  BOSS_CONFIG, CARD_DEFINITIONS, RULES, Rng, applyAction, bonusFor, bossUnits, createGame, overallOf, pickBossDefinitions, resolveBossBattle, tierFor, toGameView,
  type BossPlayerSlot, type GameState, type LedgerEntry, type RoomSettings, type SlotResult,
} from '@zomj/game-core';

const settings: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (n = 3, seed = 11) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const slot = (basePower: number, i = 0): BossPlayerSlot => ({ cardId: `c${i}`, definitionId: `d${i}`, basePower });
const run = (bossId: string, slots: (BossPlayerSlot | null)[], round = 13, extra: Partial<Parameters<typeof resolveBossBattle>[0]> = {}, seed = 5) =>
  resolveBossBattle({ tier: legacyTier(round), bossDefinitionId: bossId, slots: slots as never, rng: new Rng(seed), ...extra });
const finals = (r: ReturnType<typeof run>) => r.slots.map((s) => [s.playerFinal, s.bossFinal]);
const buff = (src: number, tgt: number, amount = 2, effectKey = 'boost_ally_2', sourceId = `def${src}`): LedgerEntry => ({
  id: 'x', sourceSide: 'PLAYER', sourceKind: 'SKILL', sourceId, sourceSlot: src, effectKey, targetSide: 'PLAYER', targetSlot: tgt, amount, stage: 'BASE_MODIFIERS',
});

/** Đặt người chơi hiện tại đúng ô `tile` bằng cách tính trước xúc xắc kế tiếp. */
function landOn(s: GameState, tile: number): GameState {
  const pid = s.turnOrder[s.currentTurnIndex];
  const p = s.players.find((x) => x.id === pid)!;
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  p.position = (tile - die + 28) % 28;
  return rollSkip(s, pid);
}
const bossAt = (s: GameState, tile: number) => s.bosses.find((b) => b.tileIndex === tile)!;
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const withBoss = (s: GameState, tile: number, defId: string) => { bossAt(s, tile).definitionId = defId; return s; };
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;
/** Gán thẻ có chiến lực xác định vào 3 slot active của người đang lượt. */
function setSquad(s: GameState, powers: number[]) {
  const p = cur(s);
  p.cards.forEach((c, i) => { c.definitionId = defOfPower(powers[i]); });
  return p.cards.map((c) => c.id);
}

describe('A. Tier, guard, spawn', () => {
  it('A01: 7 Boss, id/key duy nhất, ô Boss duy nhất (7) khớp board', () => {
    expect(BOSS_CONFIG.bosses.map((b) => b.id)).toEqual(['BOSS01', 'BOSS02', 'BOSS03', 'BOSS04', 'BOSS05', 'BOSS06', 'BOSS07']);
    expect(new Set(BOSS_CONFIG.bosses.map((b) => b.effectKey)).size).toBe(7);
    expect(BOSS_CONFIG.tileIndices).toEqual([7]);
    for (const seed of [1, 2, 3, 99, 12345]) {
      const s = mk(3, seed);
      expect(s.bosses.map((b) => b.tileIndex)).toEqual([7]);
      expect(s.bosses.length).toBe(1);
      expect(s.bosses.every((b) => b.state === 'AVAILABLE')).toBe(true);
    }
    const seen = new Set<string>();
    for (let seed = 1; seed < 300; seed++) mk(2, seed).bosses.forEach((b) => seen.add(b.definitionId));
    expect(seen.size).toBe(7);
  });
  it('A02: tier tuyệt đối theo vòng bàn, base slot [trái, chính, phải]', () => {
    const base = (r: number) => bossUnits(tierFor(r)).map((u) => u.basePower);
    for (const r of [1, 7]) expect(base(r)).toEqual([3, 6, 3]); // dễ (vòng 1-7); đợt 8: Boss 5
    for (const r of [8, 15]) expect(base(r)).toEqual([4, 9, 4]); // trung bình (8-15)
    for (const r of [16, 20, 25]) expect(base(r)).toEqual([5, 12, 5]); // đợt 8: hộ vệ [1,1] // khó (16-20)
    expect([1, 7, 8, 15, 16, 20].map((r) => tierFor(r).id)).toEqual(['EARLY', 'EARLY', 'MID', 'MID', 'LATE', 'LATE']);
  });
  it('A03: luôn 3 unit; guard = base + (n-1)*1; số hộ vệ 2/3/4', () => {
    for (const r of [1, 8, 16]) {
      const u = bossUnits(tierFor(r));
      expect(u).toHaveLength(3);
      expect(u[1].kind).toBe('CORE');
      expect(u[0].guardCount + u[2].guardCount).toBe(2) // đợt 8: mọi giai đoạn 1+1 hộ vệ;
    }
  });
  it('pickBossDefinitions loại trừ đúng', () => {
    for (let s = 1; s < 100; s++) {
      const picks = pickBossDefinitions(new Rng(s), 2, ['BOSS01', 'BOSS02']);
      expect(picks).not.toContain('BOSS01');
      expect(new Set(picks).size).toBe(2);
    }
  });
});

describe('B. Nội tại', () => {
  it('B01 Hoang Cốt Lâu: -1 cả đội, block lá cao nhất (tie -> slot thấp), không chặn event', () => {
    const r = run('BOSS01', [slot(7, 0), slot(5, 1), slot(7, 2)], 13, { playerSkillEntries: [buff(1, 0, 2), buff(0, 2, 2)] });
    expect(r.blockedSupportSlot).toBe(0);
    // Đợt 8: slot0: 7 -1, buff +2 từ slot1 chỉ còn +1 (Tử Vụ giới hạn); slot2: 7 -1 +2
    expect(r.slots.map((s) => s.playerFinal)).toEqual([7, 4, 8]);
    expect(r.slots[0].playerMods.find((m) => m.amount > 0)?.amount).toBe(1);
    const r4 = run('BOSS01', [slot(7, 0), slot(5, 1), slot(3, 2)], 13, { playerSkillEntries: [buff(1, 0, 1, 'a', 'A'), buff(2, 0, 1, 'b', 'B')] });
    expect(r4.slots[0].playerFinal).toBe(7); // 7 -1 +1, buff thứ hai bị chặn
    expect(r4.slots[0].playerMods.filter((m) => m.blocked).map((m) => m.blocked)).toEqual(['Không nhận thêm hỗ trợ (Tử Vụ)']);
    const ev: LedgerEntry = { ...buff(0, 0, 1, 'EVT06'), sourceKind: 'EVENT', sourceSide: 'PLAYER', targetSlot: 0 };
    const r2 = run('BOSS01', [slot(7, 0), slot(5, 1), null], 13, { eventEntries: [ev] });
    expect(r2.slots[0].playerFinal).toBe(7); // 7 - 1 + 1
    expect(r2.slots[2].playerFinal).toBe(0); // slot trống không nhận modifier
    // bảo hộ chặn -1 nhưng không chặn block
    const r3 = run('BOSS01', [slot(7, 0), slot(5, 1), slot(3, 2)], 13, { protectedPlayerSlots: [0], playerSkillEntries: [buff(1, 0, 2)] });
    expect(r3.slots[0].playerFinal).toBe(8); // -1 bị bảo hộ chặn, hỗ trợ +2 giới hạn còn +1
    expect(r3.slots[0].playerMods.filter((m) => m.blocked).map((m) => m.blocked)).toEqual(['Được bảo hộ']);
  });
  it('B02 Địa Thổ Chu: -2 lá thấp nhất; nhện chỉ cho guard đang thua sơ bộ; tối đa 2; hòa không', () => {
    // MID [6,7,5]
    const both = run('BOSS02', [slot(8, 0), slot(7, 1), slot(7, 2)], 6);
    expect(both.extraSpiders).toEqual([0, 2]);
    expect(finals(both)).toEqual([[8, 7], [5, 7], [7, 6]]); // lá thấp nhất (7 ở slot1, tie thấp) -2; guard +1
    const left = run('BOSS02', [slot(8, 0), slot(7, 1), slot(5, 2)], 6);
    expect(left.extraSpiders).toEqual([0]);
    const tie = run('BOSS02', [slot(6, 0), slot(9, 1), slot(5, 2)], 6);
    expect(tie.extraSpiders).toEqual([]); // hòa 6-6 và 5-5 không triệu nhện
    expect(run('BOSS02', [null, slot(9, 1), null], 6).extraSpiders).toEqual([]);
  });
  it('B02: Tỳ Mộc-like và nhện đọc cùng một snapshot, không trigger lần hai', () => {
    let calls = 0;
    const r = run('BOSS02', [slot(8, 0), slot(7, 1), slot(7, 2)], 6, {
      lateEntries: (snap) => { calls++; return snap.player[0] - snap.boss[0] >= 2 ? [buff(0, 1, 1, 'overflow_support')] : []; },
    });
    expect(calls).toBe(1);
    expect(r.extraSpiders).toEqual([0, 2]);
  });
  it('B03 Lung Xa: ếch chọn ngẫu nhiên thẻ có thật, -1, khóa skill của nguồn; ổn định theo seed', () => {
    for (let seed = 1; seed < 80; seed++) {
      const r = run('BOSS03', [slot(4, 0), null, slot(5, 2)], 13, {}, seed);
      expect([0, 2]).toContain(r.frogSlot);
      const f = r.slots[r.frogSlot!];
      expect(f.playerFinal).toBe(f.playerBase - 1);
    }
    expect(run('BOSS03', [slot(4), slot(5), slot(6)], 13, {}, 9).frogSlot).toBe(run('BOSS03', [slot(4), slot(5), slot(6)], 13, {}, 9).frogSlot);
    const rr = run('BOSS03', [slot(4, 0), slot(4, 1), slot(4, 2)], 13, { playerSkillEntries: [buff(0, 1, 2), buff(1, 2, 2), buff(2, 0, 2)] }, 3);
    expect(rr.ledger.filter((e) => e.blocked === 'Nguồn đang bị biến thành ếch')).toHaveLength(1);
    // bảo hộ xóa -1 nhưng ếch vẫn còn
    const pr = run('BOSS03', [slot(4, 0), null, null], 13, { protectedPlayerSlots: [0] });
    expect(pr.frogSlot).toBe(0);
    expect(pr.slots[0].playerFinal).toBe(4);
  });
  it('B04 Thận Khí Lâu: bonus ảo ảnh cộng đúng slot, không đổi base', () => {
    for (const amount of [0, 1, 2]) {
      const r = run('BOSS04', [slot(5), slot(5, 1), slot(5, 2)], 13, { mirage: { slot: 2, amount } });
      expect(r.slots[2].bossBase).toBe(7);
      expect(r.slots[2].bossFinal).toBe(7 + amount);
      expect(r.slots[0].bossFinal).toBe(7);
    }
  });
  it('B05 Địa Chấn Niêm: Boss +2, lá cao nhất -2 (đợt 8) ở bất kỳ lane, tie slot thấp', () => {
    const r = run('BOSS05', [slot(8, 0), slot(5, 1), slot(7, 2)], 13);
    expect(r.slots[1].bossFinal).toBe(11);
    expect(r.slots.map((s) => s.playerFinal)).toEqual([6, 5, 7]);
    const t = run('BOSS05', [slot(7, 0), slot(5, 1), slot(7, 2)], 13);
    expect(t.slots.map((s) => s.playerFinal)).toEqual([5, 5, 7]);
    const protectedR = run('BOSS05', [slot(8, 0), slot(5, 1), slot(7, 2)], 13, { protectedPlayerSlots: [0] });
    expect(protectedR.slots[0].playerFinal).toBe(8);
    expect(protectedR.slots[1].bossFinal).toBe(11);
  });
  it('B06 Quỷ Linh Ca Kỹ: guard +1 và miễn debuff skill ĐẦU TIÊN (đợt 8); Boss chính vẫn bị giảm; tự buff không bị chặn', () => {
    const debuff = (tgt: number, src = 0): LedgerEntry => ({ ...buff(src, 0, -2, `weaken_${src}`, `W${src}`), targetSide: 'BOSS', targetSlot: tgt });
    const r = run('BOSS06', [slot(5), slot(5, 1), slot(5, 2)], 6, { playerSkillEntries: [debuff(0), debuff(1), debuff(2)] });
    expect(r.slots.map((s) => s.bossFinal)).toEqual([7, 5, 6]); // MID [6,7,5] -> [7,7-2,6]
    expect(r.ledger.filter((e) => e.blocked)).toHaveLength(2);
    const two = run('BOSS06', [slot(5), slot(5, 1), slot(5, 2)], 6, { playerSkillEntries: [debuff(0, 0), debuff(0, 1)] });
    expect(two.slots[0].bossFinal).toBe(5); // 6 +1 -2 (debuff thứ hai lọt qua)
    const self: LedgerEntry = { ...buff(0, 0, 3, 'guard_self_3'), targetSlot: 0 };
    expect(run('BOSS06', [slot(5), null, null], 6, { playerSkillEntries: [self] }).slots[0].playerFinal).toBe(8);
  });
  it('B07 Dạ Hoang Thần: đếm modifier (không đếm điểm), cap 2/slot, bỏ qua tự buff/event/duplicate/blocked; late chỉ tính mới', () => {
    const one = run('BOSS07', [slot(5), slot(5, 1), slot(5, 2)], 13, { playerSkillEntries: [buff(1, 0, 2)] });
    expect(one.slots[0].bossFinal).toBe(8);
    const two = run('BOSS07', [slot(5), slot(5, 1), slot(5, 2)], 13, { playerSkillEntries: [buff(1, 0, 1, 'a', 'A'), buff(2, 0, 1, 'b', 'B')] });
    expect(two.slots[0].bossFinal).toBe(9);
    const three = run('BOSS07', [slot(5), slot(5, 1), slot(5, 2)], 13, { playerSkillEntries: [buff(1, 0, 1, 'a', 'A'), buff(2, 0, 1, 'b', 'B'), buff(1, 0, 1, 'c', 'C')] });
    expect(three.slots[0].bossFinal).toBe(9); // cap +2
    const nope = run('BOSS07', [slot(5), slot(5, 1), slot(5, 2)], 13, {
      playerSkillEntries: [buff(0, 0, 2, 'self_boost'), buff(1, 2, 2, 'dup', 'D'), buff(1, 2, 2, 'dup', 'D')],
      eventEntries: [{ ...buff(1, 1, 1, 'EVT06'), sourceKind: 'EVENT' }],
    });
    expect(nope.slots[0].bossFinal).toBe(7);
    expect(nope.slots[2].bossFinal).toBe(8); // chỉ 1 echo dù duplicate
    expect(nope.slots[1].bossFinal).toBe(9);
    const late = run('BOSS07', [slot(5), slot(5, 1), slot(5, 2)], 13, { playerSkillEntries: [buff(1, 0, 2, 'a', 'A')], lateEntries: () => [buff(1, 0, 2, 'a', 'A'), buff(2, 0, 1, 'late', 'L')] });
    expect(late.slots[0].bossFinal).toBe(9); // A đã tính, trùng bị bỏ; late L +1 => tổng 2
  });
  it('slot trống luôn thua và không bị modifier; đợt 8: nội tại Boss không đưa thẻ xuống dưới sàn 1', () => {
    const r = run('BOSS05', [null, slot(1, 1), null], 13);
    expect(r.slots[0].result).toBe('L');
    expect(r.slots[0].playerFinal).toBe(0);
    expect(r.slots[1].playerFinal).toBe(1); // 1 - 2 -> sàn 1
    const f = run('BOSS01', [slot(1, 0), slot(2, 1), slot(3, 2)], 13);
    expect(f.slots.map((s) => s.playerFinal)).toEqual([1, 1, 2]);
    const q = run('BOSS05', [slot(2, 0), null, null], 13);
    expect(q.slots[0].playerFinal).toBe(1); // 2 - 2 -> 1
  });
  it('đợt 8: thẻ hỗ trợ cộng chiến lực gốc vào vị trí giữa; không bị ếch/Tử Vụ/Thiên Âm; cần thẻ ở vị trí giữa', () => {
    const sup = { cardId: 's', definitionId: 'ds', basePower: 3 };
    const r = run('BOSS04', [slot(5, 0), slot(5, 1), slot(5, 2)], 13, { support: sup });
    expect(r.slots[1].playerFinal).toBe(8);
    expect(r.slots[1].supportCardId).toBe('s');
    expect(r.slots[1].supportBase).toBe(3);
    expect(r.trace.steps.find((x) => x.effectKey === 'boss_support')).toMatchObject({ stage: 'SUPPORT', amount: 3, targetSlot: 1 });
    expect(run('BOSS07', [slot(5, 0), slot(5, 1), slot(5, 2)], 13, { support: sup }).slots[1].bossFinal).toBe(run('BOSS07', [slot(5, 0), slot(5, 1), slot(5, 2)], 13).slots[1].bossFinal);
    const sm = run('BOSS01', [slot(3, 0), slot(7, 1), slot(3, 2)], 13, { support: sup });
    expect(sm.slots[1].playerFinal).toBe(9); // 7 -1 +3: hỗ trợ không phải buff kỹ năng
    const none = run('BOSS04', [slot(5, 0), null, slot(5, 2)], 13, { support: sup });
    expect(none.slots[1].playerFinal).toBe(0);
    expect(none.slots[1].supportCardId).toBeUndefined();
  });
});

describe('C. Kết quả & thưởng', () => {
  it('C01: đủ 27 tổ hợp W/L/T', () => {
    const R: SlotResult[] = ['W', 'L', 'T'];
    let n = 0;
    for (const a of R) for (const b of R) for (const c of R) {
      n++;
      const w = [a, b, c].filter((x) => x === 'W').length;
      const l = [a, b, c].filter((x) => x === 'L').length;
      expect(overallOf([a, b, c])).toBe(w > l ? 'WIN' : l > w ? 'LOSS' : 'DRAW');
      if (overallOf([a, b, c]) === 'WIN') {
        const g = [a, c].filter((x) => x === 'W').length;
        const expected = b === 'W' && g === 2 ? BOSS_CONFIG.bonusSweep : b === 'W' && g === 1 ? BOSS_CONFIG.bonusCorePlusOneGuard : 0;
        expect(bonusFor([a, b, c])).toBe(expected);
      }
    }
    expect(n).toBe(27);
    expect(overallOf(['W', 'T', 'T'])).toBe('WIN'); // đợt 6
    expect(overallOf(['T', 'T', 'T'])).toBe('DRAW');
    expect(overallOf(['W', 'L', 'T'])).toBe('DRAW');
    expect(overallOf(['L', 'T', 'L'])).toBe('LOSS');
  });
  it('ví dụ spec §4.3 (LATE)', () => {
    const r = (ps: number[]) => run('BOSS06', ps.map((p, i) => slot(p, i)), 13);
    // dùng BOSS04 mirage=0 để không có nội tại số: kiểm tra riêng bằng BOSS04
    const e = (ps: number[]) => run('BOSS04', ps.map((p, i) => slot(p, i)), 13, { mirage: { slot: 0, amount: 0 } });
    expect(e([8, 8, 8]).overall).toBe('WIN');
    expect(e([8, 8, 8]).bonusCoins).toBe(0); // W/L/W
    expect(e([8, 10, 7]).bonusCoins).toBe(BOSS_CONFIG.bonusCorePlusOneGuard); // W/W/T
    expect(e([8, 10, 8]).bonusCoins).toBe(BOSS_CONFIG.bonusSweep);
    expect(e([8, 9, 7]).overall).toBe('WIN'); // đợt 6: thắng nhiều hơn thua
    void r;
  });
  const fightSetup = (round: number, bossId: string, powers: number[], seed = 21) => {
    const s = mk(3, seed);
    s.tableRound = round;
    withBoss(s, 7, bossId);
    const ids = setSquad(s, powers);
    const landed = landOn(s, 7);
    return { s: landed, ids };
  };
  it('C02: thắng -> coins tier + bonus, +2 VP, 1 SR, Boss DEFEATED_WAIT, respawn vòng sau', () => {
    const { s, ids } = fightSetup(1, 'BOSS04', [8, 8, 8]);
    expect(s.bossEncounter).not.toBeNull();
    const p = cur(s);
    const coins0 = p.coins, cards0 = p.cards.length;
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }));
    const rec = w.lastBossBattle!;
    const after = w.players.find((x) => x.id === p.id)!;
    expect(rec.overall).toBe('WIN');
    expect(after.achievementVP).toBe(RULES.gameEnd.bossWinVP);
    expect(after.coins - coins0).toBe(tierFor(1).coins + rec.reward!.bonusCoins);
    expect(after.cards.length).toBe(cards0 + 1);
    expect(rec.reward!.cardRarity).toBe('SR');
    expect(bossAt(w, 7).state).toBe('DEFEATED_WAIT');
    expect(bossAt(w, 7).respawnAtRound).toBe(2);
    expect(w.phase).toBe('TURN_MANAGE');
    expect(w.battleUsed).toBe(true);
  });
  it('C02: thắng chắc (thẻ mạnh vs EARLY) nhận đúng thưởng, không cộng dồn bonus', () => {
    const { s, ids } = fightSetup(1, 'BOSS06', [8, 8, 8]);
    const p = cur(s);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }));
    const rec = w.lastBossBattle!;
    expect(rec.overall).toBe('WIN');
    const results = rec.slots.map((x) => x.result);
    expect(rec.reward!.bonusCoins).toBe(bonusFor(results));
    expect(rec.reward!.coins).toBe(tierFor(1).coins + bonusFor(results));
    expect(w.players.find((x) => x.id === p.id)!.coins).toBe(RULES.starting.coins + rec.reward!.coins);
  });
  it('C02: hết SR -> nhận R; hết cả R -> +50 coins; không rút SSR', () => {
    for (const mode of ['noSR', 'none'] as const) {
      const { s, ids } = fightSetup(1, 'BOSS06', [8, 8, 8]);
      const p = cur(s);
      const other = s.players.find((x) => x.id !== p.id)!;
      for (const d of CARD_DEFINITIONS) {
        const cap = RULES.maxCopiesPerName[d.rarity];
        if (d.rarity === 'SR' || (mode === 'none' && d.rarity === 'R')) for (let i = 0; i < cap; i++) other.cards.push({ id: `x${d.id}${i}`, definitionId: d.id, ownerId: other.id, assignment: { kind: 'reserve' }, restUntilTurn: null, cooldowns: {} });
      }
      const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }));
      const r = w.lastBossBattle!.reward!;
      if (mode === 'noSR') { expect(r.cardRarity).toBe('R'); expect(r.fallbackCoins).toBe(0); }
      else { expect(r.cardDefinitionId).toBeNull(); expect(r.fallbackCoins).toBe(50); expect(r.coins).toBe(tierFor(1).coins + r.bonusCoins + 50); }
    }
  });
  it('C03: thua -> không thưởng, nghỉ 1 thẻ thua; phòng tắt nghỉ -> không nghỉ; hòa -> không nghỉ/thưởng', () => {
    for (const rest of [true, false]) {
      const s0 = mk(3, 21);
      s0.settings.restEnabled = rest;
      s0.tableRound = 13;
      withBoss(s0, 7, 'BOSS05');
      const ids = setSquad(s0, [2, 2, 2]);
      const s = landOn(s0, 7);
      const p = cur(s);
      const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }));
      expect(w.lastBossBattle!.overall).toBe('LOSS');
      const after = w.players.find((x) => x.id === p.id)!;
      expect(after.coins).toBe(RULES.starting.coins - BOSS_CONFIG.lossCoins); // đợt 7b: thua Boss mất linh thạch
      expect(after.achievementVP).toBe(0);
      expect(after.cards).toHaveLength(3);
      expect(bossAt(w, 7).state).toBe('AVAILABLE');
      const rested = after.cards.filter((c) => c.restUntilTurn !== null);
      expect(rested).toHaveLength(rest ? 1 : 0);
      if (rest) expect(rested[0].id).toBe(w.lastBossBattle!.restCardId);
    }
  });
  it('C07: 1 thẻ ở giữa: 2 slot trống tự thua => LOSS dù thắng Boss chính, không thưởng', () => {
    const s0 = mk(3, 21);
    withBoss(s0, 7, 'BOSS04');
    const [first] = setSquad(s0, [8, 2, 2]);
    const s = landOn(s0, 7);
    const p = cur(s);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: [null, first, null] }));
    expect(w.lastBossBattle!.slots[0].result).toBe('L');
    expect(w.lastBossBattle!.slots[2].result).toBe('L');
    expect(w.lastBossBattle!.overall).toBe('LOSS');
  });
});

describe('A04–A06. Luồng encounter, respawn', () => {
  it('chỉ mở encounter khi DỪNG ở ô Boss; resolveTile = bắt buộc đánh bằng đội hiện tại; đi ngang không mở', () => {
    const s0 = mk(3, 21);
    const pid = s0.turnOrder[0];
    const die = new Rng(s0.rngState).die(6);
    s0.players[0].position = (7 - die - 1 + 28) % 28; // đi ngang ô 6 -> dừng ở 6+... không phải 7
    s0.players[0].position = (6 - die + 28) % 28; // dừng tại 6 (Thương hội)
    const passed = rollSkip(s0, pid);
    expect(passed.bossEncounter).toBeNull();
    const s = landOn(mk(3, 21), 7);
    expect(s.bossEncounter).not.toBeNull();
    const forced = settleRaid(applyAction(s, cur(s).id, { type: 'resolveTile' }));
    expect(forced.bossEncounter).toBeNull();
    expect(forced.phase).toBe('TURN_MANAGE');
    expect(forced.battleUsed).toBe(true);
    expect(forced.lastBossBattle!.playerId).toBe(cur(s).id);
    // mọi người khác bị ép đánh
    expect(forced.lastBossRaid!.map((r) => r.playerId).sort()).toEqual(s.turnOrder.filter((x) => x !== cur(s).id).sort());
  });
  it('đợt 7b: thua Boss mất BOSS_CONFIG.lossCoins linh thạch (tối đa số dư, không nợ)', () => {
    const s = landOn(mk(3, 21), 7);
    const me = cur(s).id;
    // đội yếu: chỉ 1 thẻ -> gần như chắc thua
    const ids = cur(s).cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    const before = Object.fromEntries(s.players.map((p) => [p.id, p.coins]));
    const r = settleRaid(applyAction(s, me, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: [ids[0], null, null] }));
    const all = [r.lastBossBattle!, ...(r.lastBossRaid ?? [])];
    for (const rec of all) {
      const p = r.players.find((x) => x.id === rec.playerId)!;
      if (rec.overall === 'LOSS') {
        expect(rec.lossCoins).toBe(Math.min(BOSS_CONFIG.lossCoins, before[p.id]));
        expect(p.coins).toBe(before[p.id] - rec.lossCoins!);
      } else expect(rec.lossCoins ?? 0).toBe(0);
    }
    expect(r.lastBossBattle!.overall).toBe('LOSS');
    expect(BOSS_CONFIG.lossCoins).toBeGreaterThan(0);
  });
  it('A06: thẻ nghỉ/trấn thủ không đủ điều kiện (đợt 8b: dự bị ĐƯỢC dùng); 1 thẻ hợp lệ vẫn đánh được; 0 thẻ -> không có encounter', () => {
    const s0 = mk(3, 21);
    cur(s0).cards[0].restUntilTurn = 5;
    cur(s0).cards[1].assignment = { kind: 'garrison', territorySlot: 0, slot: 1 };
    cur(s0).cards[2].assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    expect(landOn(s0, 7).bossEncounter).toBeNull();
    const s1 = mk(3, 21);
    cur(s1).cards[0].restUntilTurn = 5;
    cur(s1).cards[1].assignment = { kind: 'reserve' };
    const e = landOn(s1, 7);
    expect(e.bossEncounter).not.toBeNull();
    const bad = e.players[0].cards[0].id;
    expect(() => applyAction(e, cur(e).id, { type: 'bossFight', bossInstanceId: bossAt(e, 7).bossInstanceId, order: [bad, null, null] })).toThrow(/không hợp lệ/);
    const ok = e.players[0].cards[2].id;
    const w = settleRaid(applyAction(e, cur(e).id, { type: 'bossFight', bossInstanceId: bossAt(e, 7).bossInstanceId, order: [null, null, ok] }));
    expect(w.lastBossBattle).not.toBeNull();
  });
  it('validate: sai Boss/stale instance, squad rỗng/trùng/thẻ người khác, client không gửi được tier/coins', () => {
    const s = landOn(mk(3, 21), 7);
    const p = cur(s);
    const id = bossAt(s, 7).bossInstanceId;
    const mine = p.cards.map((c) => c.id);
    expect(() => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: 'b999', order: [mine[0], null, null] })).toThrow();
    expect(() => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: id, order: [null, null, null] })).toThrow(/ít nhất/);
    expect(() => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: id, order: [mine[0], mine[0], null] })).toThrow(/trùng/);
    const theirs = s.players.find((x) => x.id !== p.id)!.cards[0].id;
    expect(() => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: id, order: [theirs, null, null] })).toThrow();
    expect(() => applyAction(s, p.id, { type: 'bossFight', bossInstanceId: id, order: mine, tier: 'EARLY', coins: 9999, vp: 5 } as never)).toThrow();
    expect(() => applyAction(s, s.players.find((x) => x.id !== p.id)!.id, { type: 'bossFight', bossInstanceId: id, order: mine })).toThrow(/lượt|chờ/);
    const w = settleRaid(applyAction(s, p.id, { type: 'bossFight', bossInstanceId: id, order: mine }));
    expect(() => applyAction(w, p.id, { type: 'bossFight', bossInstanceId: id, order: mine })).toThrow();
  });
  it('A04: thắng -> người khác tới ô không đánh được trong cùng vòng; vòng sau hồi sinh Boss KHÁC cả hai Boss cũ', () => {
    let s = mk(3, 21);
    s.tableRound = 1;
    withBoss(s, 7, 'BOSS06');
    const before = s.bosses.map((b) => b.definitionId);
    const ids = setSquad(s, [8, 8, 8]);
    s = landOn(s, 7);
    s = settleRaid(applyAction(s, cur(s).id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }));
    expect(bossAt(s, 7).state).toBe('DEFEATED_WAIT');
    s = applyAction(s, cur(s).id, { type: 'endTurn' });
    s = landOn(s, 7); // người kế tiếp cùng vòng
    expect(s.bossEncounter).toBeNull();
    expect(s.log[s.log.length - 1].text).toContain('chưa hồi sinh');
    const deadId = bossAt(s, 7).bossInstanceId;
    // kết thúc nốt vòng
    s = applyAction(s, cur(s).id, { type: 'resolveTile' });
    s = applyAction(s, cur(s).id, { type: 'endTurn' });
    for (let i = 0; i < 1 && s.tableRound === 1; i++) {
      s = rollSkip(s, cur(s).id);
      s = applyAction(s, cur(s).id, { type: 'resolveTile' });
      s = applyAction(s, cur(s).id, { type: 'endTurn' });
    }
    expect(s.tableRound).toBe(2);
    const fresh = bossAt(s, 7);
    expect(fresh.state).toBe('AVAILABLE');
    expect(fresh.bossInstanceId).not.toBe(deadId);
    expect(before).not.toContain(fresh.definitionId);
    expect(s.bosses.length).toBe(1);
  });
  it('A04: Boss chết -> Boss mới hồi sinh khác Boss cũ', () => {
    for (let seed = 1; seed < 40; seed++) {
      let s = mk(2, seed);
      s.bosses.forEach((b) => { b.state = 'DEFEATED_WAIT'; b.respawnAtRound = 2; });
      const old = s.bosses.map((b) => b.definitionId);
      for (let i = 0; i < 2; i++) {
        s = rollSkip(s, cur(s).id);
        s = applyAction(s, cur(s).id, { type: 'resolveTile' });
        s = applyAction(s, cur(s).id, { type: 'endTurn' });
      }
      expect(s.bosses.every((b) => b.state === 'AVAILABLE')).toBe(true);
      const ids = s.bosses.map((b) => b.definitionId);
      for (const id of ids) expect(old).not.toContain(id);
    }
  });
  it('game kết thúc -> không respawn', () => {
    let s = mk(2, 3);
    s.tableRound = RULES.gameEnd.maxTableRounds;
    s.bosses[0].state = 'DEFEATED_WAIT';
    s.bosses[0].respawnAtRound = s.tableRound + 1;
    for (let i = 0; i < 2; i++) {
      s = rollSkip(s, cur(s).id);
      s = applyAction(s, cur(s).id, { type: 'resolveTile' });
      s = applyAction(s, cur(s).id, { type: 'endTurn' });
    }
    expect(s.phase).toBe('GAME_OVER');
    expect(s.bosses[0].state).toBe('DEFEATED_WAIT');
  });
  it('tier tăng theo vòng bàn, không theo số người/lượt cá nhân', () => {
    for (const n of [2, 4, 6]) {
      const s = mk(n, 5);
      s.tableRound = 8;
      expect(toGameView(s, 'p0', new Set()).bosses[0].tierId).toBe('MID');
      s.tableRound = 16;
      expect(toGameView(s, 'p0', new Set()).bosses[0].tierId).toBe('LATE');
    }
  });
});

describe('D. Bí mật & multiplayer', () => {
  it('view không lộ bonus ảo ảnh/giá trị RNG trước khi khóa; recap có sau trận', () => {
    let hits = 0;
    for (let seed = 1; seed < 60; seed++) {
      const s0 = mk(3, seed);
      withBoss(s0, 7, 'BOSS04');
      const s = landOn(s0, 7);
      if (!s.bossEncounter) continue;
      hits++;
      const secret = s.bossEncounter.hiddenMirage!;
      expect([0, 2]).toContain(secret.slot);
      expect([0, 1, 2]).toContain(secret.amount);
      const v = toGameView(s, cur(s).id, new Set());
      const json = JSON.stringify(v);
      expect(json).not.toContain('hiddenMirage');
      expect(json).not.toContain('rngState');
      expect(v.bossEncounter!.maskedGuardSlot).toBe(secret.slot);
      expect(v.bossEncounter).not.toHaveProperty('amount');
    }
    expect(hits).toBeGreaterThan(30);
  });
  it('BOSS04: bonus 0/1/2 và slot 0/2 đều có thể xuất hiện; deterministic theo seed', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 200; seed++) {
      const s0 = mk(2, seed);
      withBoss(s0, 7, 'BOSS04');
      const s = landOn(s0, 7);
      if (s.bossEncounter?.hiddenMirage) seen.add(`${s.bossEncounter.hiddenMirage.slot}:${s.bossEncounter.hiddenMirage.amount}`);
    }
    expect(seen.size).toBe(6);
  });
  it('kết quả deterministic theo state (replay/reconnect không đổi RNG)', () => {
    const run1 = () => {
      const s0 = mk(3, 21);
      withBoss(s0, 7, 'BOSS03');
      const ids = setSquad(s0, [5, 5, 5]);
      const s = landOn(s0, 7);
      return applyAction(s, cur(s).id, { type: 'bossFight', bossInstanceId: bossAt(s, 7).bossInstanceId, order: ids }).lastBossBattle;
    };
    expect(run1()).toEqual(run1());
  });
});
