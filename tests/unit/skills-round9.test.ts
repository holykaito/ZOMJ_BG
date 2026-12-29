import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, applyAction, defaultTurnAction, assignmentsOf, createGame, diceFaceCoins, effectStatus, markOnDeploy, leaveTile, resolveSkills, stepCoins, toGameView, tollQuote, triggerMarks,
  type GameAction, type GameState, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';

/** Đợt 9 (2026-12-20): chỉnh 7 thức thần theo yêu cầu của Toàn. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const defOfKey = (k: string) => CARD_DEFINITIONS.find((d) => d.effectKey === k)!.id;
const PLAIN = 'ambush_stronger'; // không có nhánh bản đồ
function keys(s: GameState, id: string, ks: string[]) {
  const p = by(s, id);
  const a = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defOfKey(ks[i]); c.cooldowns = {}; });
  return a.map((c) => c.id);
}
const u = (key: string, base: number, id?: string): SUnit => ({ cardId: id ?? `${key}-${base}`, defId: key, key, base, runtime: 0, elements: [] });
const plain = (base: number, i = 0): SUnit => u('', base, `x${i}-${base}`);
const side = (units: (SUnit | null)[], targets: Record<string, number> = {}, role: SSide['role'] = 'DIRECT'): SSide => ({ units, role, targets });
const run = (a: SSide, b: SSide) => resolveSkills([a, b], { regionId: null, regionElement: null, disableGuardBonus: false });
const fixedRng = (v: number) => ({ next: () => v }) as unknown as Rng;

describe('Đợt 9 — dữ liệu', () => {
  it('7 thẻ có key mới đã đăng ký, key cũ không còn', () => {
    const want: Record<string, string> = {
      'huy-da-co': 'step_coin_chance', 'toa-phu': 'start_income', 'truy-nguyet-than': 'dice_face_coins', 'tu-ta-chi-nam': 'pvp_move_2',
      'phan-quan': 'judge_skill_user_3', 'bi-ngan-hoa': 'mark_tile_vp', 'co-hoach-dieu': 'ally_skill_growth',
    };
    for (const [id, k] of Object.entries(want)) {
      expect(CARD_BY_ID.get(id)!.effectKey).toBe(k);
      expect(effectStatus(k)).toBe('implemented');
    }
    for (const k of ['guard_toll_boost', 'encounter_steal_30', 'event_preview_1', 'preview_swap_steal', 'adjacency_self_boost']) expect(effectStatus(k)).toBe('missing');
    expect(RULES.skills).toMatchObject({ startIncomeCoins: 100, stepCoinChance: 0.25, stepCoinAmount: 30, diceFaceCoins: 100, judgePenalty: 3, allySkillGrowthMax: 3, markTileVpLoss: 1 });
  });
});

describe('Huy Dạ Cơ — linh thạch theo bước đi', () => {
  it('không còn +25% phí qua đường', () => {
    const s = mk();
    const t = Object.assign(s.territories[0], { ownerId: 'p1', level: 1 });
    const base = tollQuote(s, t);
    const c = by(s, 'p1').cards[0];
    c.definitionId = 'huy-da-co';
    c.assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    // Huy Dạ Cơ hệ Quang: chỉ tính +10% nếu đúng hệ vùng; so với thẻ cùng hệ không có kỹ năng kinh tế.
    const same = CARD_DEFINITIONS.find((d) => d.elements.join() === CARD_BY_ID.get('huy-da-co')!.elements.join() && d.id !== 'huy-da-co')!;
    const withHuy = tollQuote(s, t);
    c.definitionId = same.id;
    expect(withHuy).toBe(tollQuote(s, t));
  });
  it('mỗi ô 25% (khi không ai giàu hơn) nhận 30; chỉ khi trong đội xuất chiến (trấn thủ/dự bị không)', () => {
    const s = mk();
    const p = by(s, 'p0');
    const c = p.cards[0];
    c.definitionId = 'huy-da-co';
    const c0 = p.coins;
    stepCoins(s, p, fixedRng(0.1), 4);
    expect(p.coins).toBe(c0 + 120);
    stepCoins(s, p, fixedRng(0.3), 4);
    expect(p.coins).toBe(c0 + 120);
    c.assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    stepCoins(s, p, fixedRng(0.2), 2);
    expect(p.coins).toBe(c0 + 120);
    c.assignment = { kind: 'reserve' };
    stepCoins(s, p, fixedRng(0.1), 6);
    expect(p.coins).toBe(c0 + 120);
  });
  it('gieo xúc xắc thật: thưởng là bội của 30, tối đa 30 × số bước', () => {
    let s = mk(3, 5);
    const pid = cur(s).id;
    keys(s, pid, ['step_coin_chance', PLAIN, PLAIN]);
    cur(s).position = 6; // không qua Xuất phát
    s = act(s, { type: 'roll' });
    const line = s.log.find((l) => l.text.includes('Huy Dạ Cơ'));
    const steps = s.lastRoll!.value;
    if (line) {
      const n = Number(/\+(\d+)/.exec(line.text)![1]);
      expect(n % 30).toBe(0);
      expect(n).toBeLessThanOrEqual(30 * steps);
    }
  });
});

describe('Tọa Phu — +100 khi qua Xuất phát', () => {
  it('chênh đúng 100 so với thẻ không kỹ năng (cùng RNG)', () => {
    const base = mk(3, 9);
    const pid = cur(base).id;
    cur(base).position = 27;
    const a = structuredClone(base);
    const b = structuredClone(base);
    keys(a, pid, ['start_income', PLAIN, PLAIN]);
    keys(b, pid, [PLAIN, PLAIN, PLAIN]);
    const ra = act(a, { type: 'roll' });
    const rb = act(b, { type: 'roll' });
    expect(ra.lastRoll!.passedStart).toBe(true);
    expect(by(ra, pid).coins - by(rb, pid).coins).toBe(100);
  });
});

describe('Truy Nguyệt Thần — lắc ra 1 hoặc 6 nhận 100', () => {
  it('mặt 1/6 +100, mặt khác 0, 2 bản không cộng dồn, dự bị không kích hoạt', () => {
    const s = mk();
    const p = by(s, 'p0');
    keys(s, 'p0', ['dice_face_coins', 'dice_face_coins', PLAIN]);
    const c0 = p.coins;
    diceFaceCoins(s, p, 1);
    expect(p.coins).toBe(c0 + 100);
    diceFaceCoins(s, p, 6);
    expect(p.coins).toBe(c0 + 200);
    for (const f of [2, 3, 4, 5]) diceFaceCoins(s, p, f);
    expect(p.coins).toBe(c0 + 200);
    for (const c of p.cards) c.assignment = { kind: 'reserve' };
    diceFaceCoins(s, p, 6);
    expect(p.coins).toBe(c0 + 200);
  });
  it('gieo thật: thưởng xuất hiện đúng khi mặt xúc xắc là 1 hoặc 6', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = mk(3, seed);
      const pid = cur(s).id;
      keys(s, pid, ['dice_face_coins', PLAIN, PLAIN]);
      cur(s).position = 6;
      const r = act(s, { type: 'roll' });
      const v = r.lastRoll!.value;
      expect(r.log.some((l) => l.text.includes('Truy Nguyệt Thần +100'))).toBe(v === 1 || v === 6);
    }
  });
});

describe('Tu Tá Chi Nam — bước tiến vẫn nhận thưởng Xuất phát', () => {
  function duel() {
    let s = mk();
    by(s, 'p1').position = 0;
    keys(s, 'p0', ['pvp_move_2', 'pvp_move_2', 'pvp_move_2']);
    keys(s, 'p1', [PLAIN, PLAIN, PLAIN]);
    for (const c of by(s, 'p1').cards) if (c.assignment.kind === 'active') c.definitionId = 'tieu-do';
    const p = cur(s);
    const die = new Rng(s.rngState).die(RULES.board.diceSides);
    p.position = (28 - die) % 28;
    s = act(s, { type: 'roll' });
    s = act(s, { type: 'challenge', targetId: 'p1' });
    s = act(s, { type: 'respondChallenge', response: 'accept' }, 'p1');
    const lk = (st: GameState, w: string) => act(st, { type: 'lockLineup', order: st.interrupt!.kind === 'arrange' ? st.interrupt!.battle.lineups[w] : [null, null, null] }, w);
    return lk(lk(s, 'p0'), 'p1');
  }
  it('qua START: +thưởng linh thạch và +1 thức thần; không qua: không thưởng', () => {
    const s = duel();
    expect(s.lastPvpBattle!.outcome).toBe('ATTACKER');
    expect(s.pending?.kind).toBe('postMove');
    const a = structuredClone(s);
    by(a, 'p0').position = 27;
    const coins = by(a, 'p0').coins;
    const n = by(a, 'p0').cards.length;
    const r = act(a, { type: 'postMove', steps: 2 });
    expect(by(r, 'p0').position).toBe(1);
    expect(by(r, 'p0').coins).toBe(coins + RULES.starting.passStartReward);
    expect(by(r, 'p0').cards.length).toBe(n + 1);
    const b = structuredClone(s);
    by(b, 'p0').position = 10;
    const cb = by(b, 'p0').coins;
    const r2 = act(b, { type: 'postMove', steps: 2 });
    expect(by(r2, 'p0').position).toBe(12);
    expect(by(r2, 'p0').coins).toBe(cb);
    expect(r2.pending).toBeNull();
  });
});

describe('Phán Quan — chọn vị trí đối phương, kích hoạt kỹ năng thì -3', () => {
  const pq = u('judge_skill_user_3', 4, 'pq');
  it('mặc định nhắm đối diện; mục tiêu có kỹ năng kích hoạt bị -3', () => {
    const r = run(side([pq, null, null]), side([u('weaken_all_1', 6), null, null]));
    expect(r.finals[1][0]).toBe(3);
    expect(r.mods.some((m) => m.effectKey === 'judge_skill_user_3' && m.amount === -3)).toBe(true);
  });
  it('mục tiêu không kích hoạt (không kỹ năng hoặc điều kiện không đạt) thì không trừ', () => {
    expect(run(side([pq, null, null]), side([plain(6), null, null])).finals[1][0]).toBe(6);
    // Phục Kích (+2 khi đối diện mạnh hơn) gặp Phán Quan 4 < 6: không kích hoạt.
    expect(run(side([pq, null, null]), side([u('ambush_stronger', 6), null, null])).finals[1][0]).toBe(6);
  });
  it('chọn vị trí khác đối diện', () => {
    const r = run(side([pq, null, null], { pq: 2 }), side([u('weaken_lock_2', 5), null, u('weaken_all_1', 6)]));
    expect(r.finals[1]).toEqual([5, 0, 3]);
  });
  it('Phán Quan bị phong ấn thì không phán xét; thẻ phong ấn tính là đã kích hoạt', () => {
    const r = run(side([pq, null, null]), side([u('seal_opposite', 6), null, null]));
    expect(r.sealed[0][0]).toBe(true);
    expect(r.finals[1][0]).toBe(6);
    const pq2 = u('judge_skill_user_3', 4, 'pq2');
    const t = run(side([plain(3), pq2, null], { pq2: 0 }), side([u('seal_opposite', 6), null, null]));
    expect(t.finals[1][0]).toBe(3);
  });
  it('Vũ Nữ không xóa được -3 (Phán Quan xử lý sau bước giải trừ; đợt 12 không còn thẻ bảo hộ)', () => {
    const r = run(side([pq, null, null]), side([u('weaken_all_1', 6), u('cleanse_self_ally', 3), null]));
    expect(r.finals[1][0]).toBe(3);
  });
  it('Yêu quái/Boss (không kỹ năng thẻ) không bao giờ bị trừ', () => {
    const r = resolveSkills([side([pq, null, null], {}, 'PVE'), { units: [plain(6), null, null], role: 'PVE', targets: {}, sealImmune: true }], { regionId: null, regionElement: null, disableGuardBonus: false });
    expect(r.finals[1][0]).toBe(6);
  });
});

describe('Cô Hoạch Điểu — +1 mỗi đồng minh khác kích hoạt kỹ năng, tối đa +3', () => {
  const ch = u('ally_skill_growth', 5, 'ch');
  it('0/1/2 đồng minh kích hoạt', () => {
    expect(run(side([ch, plain(4), plain(4)]), side([plain(1), plain(1), plain(1)])).finals[0][0]).toBe(5);
    expect(run(side([ch, u('weaken_lock_2', 4), plain(4)]), side([plain(1), plain(1), plain(1)])).finals[0][0]).toBe(6);
    expect(run(side([ch, u('weaken_lock_2', 4), u('weaken_all_1', 4)]), side([plain(1), plain(1), plain(1)])).finals[0][0]).toBe(7);
  });
  it('đồng minh bị phong ấn / bị Vũ Nữ giải trừ hết thì không tính', () => {
    expect(run(side([ch, u('weaken_lock_2', 4), null]), side([plain(1), u('seal_opposite', 1), null])).finals[0][0]).toBe(5);
    expect(run(side([ch, u('weaken_lock_2', 4), null]), side([u('cleanse_self_ally', 1), plain(5), null])).finals[0][0]).toBe(5);
  });
  it('trận Boss: thẻ hỗ trợ vị trí 4 tính là 1 đồng minh -> đạt được +3', () => {
    const sides = (extra: number): [SSide, SSide] => [
      { units: [ch, u('weaken_lock_2', 4), u('weaken_all_1', 4)], role: 'PVE', targets: {}, extraAllyActivations: extra },
      { units: [plain(1), plain(5), plain(5)], role: 'PVE', targets: {}, sealImmune: true },
    ];
    const info = { regionId: null, regionElement: null, disableGuardBonus: false };
    expect(resolveSkills(sides(0), info).finals[0][0]).toBe(7);
    expect(resolveSkills(sides(1), info).finals[0][0]).toBe(8);
  });
  it('trần +3 đọc từ cấu hình và Phán Quan đối phương phạt Cô Hoạch Điểu đã tăng', () => {
    expect(RULES.skills.allySkillGrowthMax).toBe(3);
    const r = run(side([ch, u('weaken_lock_2', 4), u('weaken_all_1', 4)]), side([u('judge_skill_user_3', 4, 'pq'), plain(1), plain(1)]));
    expect(r.finals[0][0]).toBe(5 + 2 - 3);
  });
});

describe('Bỉ Ngạn Hoa — rời ô thì đánh dấu ô vừa rời, đối thủ tiến vào mất 1 VP, dấu giữ nguyên', () => {
  function setup() {
    const s = mk();
    const p = by(s, 'p0');
    const c = p.cards[0];
    c.definitionId = 'bi-ngan-hoa';
    c.assignment = { kind: 'active', slot: 0 };
    p.position = 9;
    return { s, p, c };
  }
  const move = (s: ReturnType<typeof mk>, p: ReturnType<typeof by>, to: number) => {
    const from = p.position;
    p.position = to;
    leaveTile(s, p, from);
  };
  it('vào đội không đánh dấu; rời ô thì đánh dấu ô vừa rời; mỗi người tối đa 1 dấu (dời theo)', () => {
    const { s, p, c } = setup();
    markOnDeploy(s, p, new Map([[c.id, 'reserve']]));
    expect(s.tileMarks ?? []).toHaveLength(0);
    move(s, p, 12);
    expect(s.tileMarks).toEqual([{ tile: 9, ownerId: 'p0', cardId: c.id, definitionId: 'bi-ngan-hoa' }]);
    move(s, p, 15);
    expect(s.tileMarks).toEqual([{ tile: 12, ownerId: 'p0', cardId: c.id, definitionId: 'bi-ngan-hoa' }]);
    expect(toGameView(s, 'p1', new Set()).tileMarks).toHaveLength(1);
  });
  it('thẻ không ở đội xuất chiến thì rời ô không đánh dấu', () => {
    const { s, p, c } = setup();
    c.assignment = { kind: 'reserve' };
    move(s, p, 12);
    expect(s.tileMarks ?? []).toHaveLength(0);
  });
  it('về dự bị / đi trấn thủ / rời chủ -> dấu mất', () => {
    const { s, p, c } = setup();
    move(s, p, 12);
    let before = assignmentsOf(p);
    c.assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    markOnDeploy(s, p, before);
    expect(s.tileMarks).toHaveLength(0);
    c.assignment = { kind: 'active', slot: 0 };
    move(s, p, 14);
    before = assignmentsOf(p);
    c.assignment = { kind: 'reserve' };
    markOnDeploy(s, p, before);
    expect(s.tileMarks).toHaveLength(0);
    c.assignment = { kind: 'active', slot: 0 };
    move(s, p, 16);
    expect(s.tileMarks).toHaveLength(1);
    p.cards = p.cards.filter((x) => x.id !== c.id); // bán/giao dịch
    expect(toGameView(s, 'p1', new Set()).tileMarks).toHaveLength(0);
    const q = by(s, 'p1');
    q.achievementVP = 2;
    q.position = 14;
    triggerMarks(s, q);
    expect(q.achievementVP).toBe(2);
    expect(s.tileMarks).toHaveLength(0);
  });
  it('đối thủ tiến vào mất 1 VP mỗi lần, dấu không mất; chủ thẻ và người đứng sẵn không bị; VP không âm', () => {
    const { s, p } = setup();
    const q = by(s, 'p1');
    q.position = 9; // đứng sẵn
    q.achievementVP = 2;
    move(s, p, 12);
    expect(q.achievementVP).toBe(2);
    q.position = 10;
    q.position = 9;
    triggerMarks(s, q);
    expect(q.achievementVP).toBe(1);
    expect(s.tileMarks).toHaveLength(1);
    q.position = 9;
    triggerMarks(s, q);
    expect(q.achievementVP).toBe(0);
    triggerMarks(s, q);
    expect(q.achievementVP).toBe(0);
    expect(s.tileMarks).toHaveLength(1);
    p.position = 9;
    p.achievementVP = 3;
    triggerMarks(s, p);
    expect(p.achievementVP).toBe(3);
  });
  it('qua engine: chủ thẻ gieo rời ô -> ô cũ có dấu; đối thủ gieo tới đó mất VP, dấu vẫn còn', () => {
    let s = mk(2, 3);
    const a = cur(s);
    const other = s.players.find((x) => x.id !== a.id)!;
    a.cards[0].definitionId = 'bi-ngan-hoa';
    expect(a.cards[0].assignment.kind).toBe('active');
    a.position = 6;
    s = act(s, { type: 'roll' });
    if (s.phase === 'ROLL_MODIFIER') s = act(s, { type: 'rollModify', kind: 'none' });
    expect(s.tileMarks).toEqual([expect.objectContaining({ tile: 6, ownerId: a.id })]);
    // Kết thúc lượt bằng hành động mặc định (giao tranh/Boss chen ngang tùy RNG cũng được xử lý).
    for (let g = 0, serial = s.turnSerial; g < 40 && s.turnSerial === serial; g++) {
      const d = defaultTurnAction(s)!;
      s = applyAction(s, d.playerId, d.action);
    }
    by(s, other.id).achievementVP = 3;
    const die = new Rng(s.rngState).die(RULES.board.diceSides);
    by(s, other.id).position = (6 - die + 28) % 28;
    s = act(s, { type: 'roll' }, other.id);
    if (s.phase === 'ROLL_MODIFIER') s = act(s, { type: 'rollModify', kind: 'none' }, other.id);
    expect(by(s, other.id).achievementVP).toBe(2);
    expect(s.tileMarks).toHaveLength(1);
  });
});
