import { afterEach, describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, COOLDOWNS, RULES, Rng, applyAction, awaiting, botAction, createGame, defaultTurnAction, diceFaceCoins, forfeitPlayer, newCardInstance, pendingView, resolveSkills, stepCoinChanceFor, stepCoins, toGameView, traceFromSkills,
  type GameAction, type GameState, type Role, type RoomSettings, type SSide, type SUnit,
} from '@zomj/game-core';

/** Đợt 37 (Toàn, 2026-12-29): chỉnh 10 thức thần. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 41) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'son-tho'; // 2 chiến lực, chỉ có kỹ năng xúc xắc
const has = (s: GameState, text: string) => s.log.some((l) => l.text.includes(text));
function team(s: GameState, id: string, defs: (string | null)[]) {
  const p = by(s, id);
  p.cards = defs.flatMap((d, i) => (d ? [{ ...newCardInstance(s, d, id), assignment: { kind: 'active' as const, slot: i } }] : []));
  return p.cards.map((c) => c.id);
}
const seedFor = (face: number) => { for (let n = 1; ; n++) if (new Rng(n).die(6) === face) return n; };
const unit = (id: string, i = 0, extra: Partial<SUnit> = {}): SUnit => {
  const d = CARD_BY_ID.get(id)!;
  return { cardId: `${id}#${i}`, defId: id, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements as string[], ...extra };
};
const side = (ids: (string | null)[], role: Role = 'DIRECT', more: Partial<SSide> = {}): SSide => ({ units: ids.map((x, i) => (x ? unit(x, i) : null)), role, targets: {}, ...more });
const run = (a: SSide, b: SSide, rand?: () => number) => resolveSkills([a, b], { regionId: null, regionElement: null, disableGuardBonus: false, rand });
const face = (f: number) => () => (f - 0.5) / 6;

describe('Huy Dạ Cơ, Truy Nguyệt Thần, Tọa Phu — linh thạch', () => {
  it('Huy Dạ Cơ: tỉ lệ theo hạng linh thạch, 25% (nhiều nhất) tới 100% (ít nhất), mỗi ô 30', () => {
    const s = mk(4);
    const p = by(s, 'p0');
    team(s, 'p0', ['huy-da-co', FILL, FILL]);
    [300, 100, 200, 400].forEach((c, i) => (by(s, `p${i}`).coins = c));
    expect(['p3', 'p0', 'p2', 'p1'].map((id) => stepCoinChanceFor(s, by(s, id)))).toEqual([0.25, 0.5, 0.75, 1]);
    by(s, 'p1').coins = 500; by(s, 'p2').coins = 500;
    expect(stepCoinChanceFor(s, p)).toBe(1);
    stepCoins(s, p, { next: () => 0.999 } as unknown as Rng, 4);
    expect(p.coins).toBe(300 + 4 * 30);
  });

  it('Truy Nguyệt Thần: 1/6 -> +100 và +2 ở trận kế, không cộng dồn, dùng xong thì hết', () => {
    let s = mk(2);
    const a = cur(s).id;
    const ids = team(s, a, ['truy-nguyet-than', FILL, FILL]);
    const card = () => by(s, a).cards.find((c) => c.id === ids[0])!;
    const c0 = by(s, a).coins;
    diceFaceCoins(s, by(s, a), 3);
    expect([by(s, a).coins, !!card().primed]).toEqual([c0, false]);
    diceFaceCoins(s, by(s, a), 1);
    diceFaceCoins(s, by(s, a), 6);
    expect([by(s, a).coins, card().primed]).toEqual([c0 + 200, true]);
    expect(run({ ...side(['truy-nguyet-than', null, null]), units: [unit('truy-nguyet-than', 0, { primed: true }), null, null] }, side([FILL, null, null])).finals[0][0]).toBe(6);
    expect(run(side(['truy-nguyet-than', null, null]), side([FILL, null, null])).finals[0][0]).toBe(4);
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'monster', powers: [2, 2, 2], cardIds: [FILL, FILL, FILL] };
    s = act(s, { type: 'monsterFight', order: ids });
    expect(s.lastMonsterBattle!.slots[0].final).toBe(6);
    expect(card().primed).toBe(false);
  });

  it('Tọa Phu: +75 mỗi lãnh địa đi qua hoặc dừng lại, +100 khi qua Xuất phát; không tính khi dự bị', () => {
    for (const [from, roll, want] of [[2, 4, 75], [1, 2, 75], [5, 1, 0], [25, 6, 75 + 100 + RULES.starting.passStartReward]]) {
      const s = mk(2);
      const a = cur(s).id;
      team(s, a, ['toa-phu', FILL, FILL]);
      for (const c of by(s, a).cards) if (c.definitionId === FILL) c.cooldowns = { dice_adjust_1: 99, dice_adjust_2: 99 };
      by(s, a).position = from;
      s.players.find((p) => p.id !== a)!.position = 14;
      const c0 = by(s, a).coins;
      s.rngState = seedFor(roll);
      let r = act(s, { type: 'roll' });
      if (r.phase === 'ROLL_MODIFIER') r = act(r, { type: 'rollModify', kind: 'none' });
      expect(r.lastRoll!.to).toBe((from + roll) % 28);
      expect(by(r, a).coins - c0, `từ ô ${from}`).toBe(want);
      expect(has(r, 'khi đi qua lãnh địa')).toBe(want > 0);
    }
  });
});

describe('Kỹ năng trong trận', () => {
  it('Bất Tương Hồ Thiền: đầu trận ra 1/6 -> mọi đối thủ -3; mặt khác hoặc bị phong ấn thì không', () => {
    const foes = ['yeu-dao-co', 'hac-vo-thuong', 'ngoc-tao-tien'];
    for (const f of [1, 2, 3, 4, 5, 6]) {
      const r = run(side(['bat-tuong-ho-thien', null, null]), side(foes), face(f));
      const hit = f === 1 || f === 6;
      expect(r.battleDice).toEqual([{ side: 0, srcSlot: 0, face: f, hit }]);
      expect(r.mods.filter((m) => m.defId === 'bat-tuong-ho-thien').map((m) => m.amount)).toEqual(hit ? [-3, -3, -3] : []);
      expect(traceFromSkills([side(['bat-tuong-ho-thien', null, null]), side(foes)], r).steps.some((x) => x.label === 'Xúc xắc')).toBe(!hit);
    }
    expect(run(side(['bat-tuong-ho-thien', null, null]), side(['bat-nha', null, null]), face(1)).battleDice).toEqual([]);
    expect(run(side([null, null, null]), side(['bat-tuong-ho-thien', null, null], 'DEFEND'), face(6)).battleDice[0].side).toBe(1);
  });

  it('Bất Tương Hồ Thiền: áp dụng khi đánh Yêu quái, mặt xúc xắc có trong nhật ký', () => {
    const s = mk(2);
    const a = cur(s).id;
    const ids = team(s, a, ['bat-tuong-ho-thien', FILL, FILL]);
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'monster', powers: [5, 5, 5], cardIds: [FILL, FILL, FILL] };
    const seen = new Set<boolean>();
    for (let k = 1; k <= 40 && seen.size < 2; k++) {
      s.rngState = k * 7919;
      const r = act(s, { type: 'monsterFight', order: ids });
      const f = Number(/lắc ra (\d)/.exec(r.log.find((l) => l.text.includes('Bất Tương Hồ Thiền'))!.text)![1]);
      const hit = f === 1 || f === 6;
      expect(r.lastMonsterBattle!.slots.map((x) => x.monsterFinal)).toEqual(hit ? [2, 2, 2] : [5, 5, 5]);
      seen.add(hit);
    }
    expect(seen.size).toBe(2);
  });

  it('Ngọc Tảo Tiền: đồng minh nhận chênh lệch +2', () => {
    expect(run(side(['ngoc-tao-tien', FILL, null]), side(['hac-vo-thuong', 'yeu-dao-co', null])).finals[0]).toEqual([6, 2, 0]); // hòa 6-6: không chuyển
    expect(run(side(['ngoc-tao-tien', FILL, null]), side(['khoi-loi-su', 'yeu-dao-co', null])).finals[0]).toEqual([6, 2 + 1 + 2, 0]);
  });

  it('Yên Yên La: thẻ bị đổi chỗ không thuộc Quang/Hỏa -1, kể cả khi Yên Yên La bị phong ấn; hồi chiêu 2', () => {
    expect(COOLDOWNS.foe_swap_2).toBe(2);
    const sw = { swapped: { srcSlot: 0, targetSlots: [0, 1] } };
    const r = run(side(['yen-yen-la', null, null], 'DIRECT', sw), side([FILL, 'huy-da-co', FILL]));
    expect(r.finals[1]).toEqual([1, 5, 2]); // Sơn Thố (không Quang/Hỏa) -1; Huy Dạ Cơ (Quang) và thẻ không bị đổi giữ nguyên
    expect(run(side(['yen-yen-la', null, null], 'DIRECT', sw), side(['bat-nha', 'thanh-hanh-dang', null])).finals[1]).toEqual([3, 5, 0]); // Bát Nhã phong ấn đối diện vẫn -1; Hỏa miễn
  });

  it('Yên Yên La: trận thật, -1 rơi đúng 2 thẻ bị đổi', () => {
    let s = mk(2);
    const a = cur(s).id;
    const d = s.players.find((p) => p.id !== a)!.id;
    team(s, a, ['yen-yen-la', FILL, FILL]);
    team(s, d, [FILL, FILL, FILL]);
    by(s, a).position = by(s, d).position = 5;
    s.phase = 'OPTIONAL_ENCOUNTER';
    s = act(s, { type: 'challenge', targetId: d });
    s = act(s, { type: 'respondChallenge', response: 'accept' }, d);
    for (let k = 0; k < 3 && s.interrupt?.kind === 'arrange'; k++) s = act(s, { type: 'lockLineup', order: s.interrupt.battle.lineups[awaiting(s)[0]] }, awaiting(s)[0]);
    const rec = s.lastPvpBattle!;
    expect(Object.keys(rec.swaps![0]).sort()).toEqual(['side', 'slots']);
    expect(rec.slots.map((x) => x.defenderCard!.final)).toEqual([0, 1, 2].map((i) => (rec.swaps![0].slots.includes(i) ? 1 : 2)));
  });

  it('Thực Mộng Mô: tỉ lệ ban đầu 70%', () => {
    expect(run(side(['thuc-mong-mo', null, null]), side([FILL, null, null]), () => 0.69).sealed[1][0]).toBe(true);
    expect(run(side(['thuc-mong-mo', null, null]), side([FILL, null, null]), () => 0.7).sealed[1][0]).toBe(false);
  });
});

describe('Thanh Hành Đăng — +50 khi thắng trận bất kỳ', () => {
  const STRONG = ['thanh-hanh-dang', 'yeu-dao-co', 'yeu-dao-co'];
  it('Yêu quái: thắng +50, thua không', () => {
    for (const [powers, win] of [[[1, 1, 1], true], [[20, 20, 20], false]] as const) {
      const s = mk(2);
      const a = cur(s).id;
      const ids = team(s, a, STRONG);
      const c0 = by(s, a).coins;
      s.phase = 'TILE_ACTION';
      s.pending = { kind: 'monster', powers: [...powers], cardIds: [FILL, FILL, FILL] };
      const r = act(s, { type: 'monsterFight', order: ids });
      expect(by(r, a).coins - c0).toBe(win ? RULES.monster.winCoins + 50 : 0);
      expect(has(r, 'Thanh Hành Đăng +50')).toBe(win);
    }
  });
  it('lãnh địa: bên công thắng và bên thủ thắng đều nhận', () => {
    for (const attackerWins of [true, false]) {
      let s = mk(2);
      const a = cur(s).id;
      const d = s.players.find((p) => p.id !== a)!.id;
      team(s, a, attackerWins ? STRONG : [FILL, FILL, FILL]);
      team(s, d, [FILL, FILL, FILL]);
      Object.assign(s.territories[0], { ownerId: d, level: 2 });
      if (!attackerWins) STRONG.forEach((x, i) => by(s, d).cards.push({ ...newCardInstance(s, x, d), assignment: { kind: 'garrison', territorySlot: 0, slot: i } }));
      by(s, a).position = 2;
      s.rngState = seedFor(1);
      s = act(s, { type: 'roll' });
      if (s.phase === 'ROLL_MODIFIER') s = act(s, { type: 'rollModify', kind: 'none' });
      for (let k = 0; k < 3 && s.interrupt?.kind === 'arrange'; k++) s = act(s, { type: 'lockLineup', order: s.interrupt.battle.lineups[awaiting(s)[0]] }, awaiting(s)[0]);
      expect(s.lastPvpBattle!.outcome).toBe(attackerWins ? 'ATTACKER' : 'DEFENDER');
      expect(s.log.filter((l) => l.text.includes('Thanh Hành Đăng +50'))).toHaveLength(1);
    }
  });
  it('Boss: thắng +50', () => {
    const s = mk(2);
    const a = cur(s).id;
    const ids = team(s, a, STRONG);
    for (const c of by(s, a).cards) c.runtimePowerBonus = 0;
    for (const p of s.players) if (p.id !== a) p.cards = [];
    by(s, a).position = 4;
    let won = false;
    for (let k = 1; k < 60 && !won; k++) {
      const t = structuredClone(s);
      t.rngState = k;
      if (new Rng(k).die(6) !== 3) continue;
      let r = act(t, { type: 'roll' });
      if (!r.bossEncounter) continue;
      r = act(r, { type: 'bossFight', bossInstanceId: r.bossEncounter.bossInstanceId, order: ids, support: null });
      won = r.lastBossBattle!.overall === 'WIN';
      expect(has(r, 'Thanh Hành Đăng +50')).toBe(won);
    }
    expect(won).toBe(true);
  });
});

describe('Nhất Mục Liên — khóa 1 thẻ của đội tấn công lãnh địa', () => {
  /** b (đang lượt) sắp gieo 1 để vào lãnh địa ô 10 của a. */
  const setup = (aTeam = ['nhat-muc-lien', FILL, FILL], bTeam = ['yeu-dao-co', 'hac-vo-thuong', 'bat-nha']) => {
    const s = mk(3);
    const b = cur(s).id;
    const [a, c] = s.players.filter((p) => p.id !== b).map((p) => p.id);
    team(s, a, aTeam);
    team(s, b, bTeam);
    team(s, c, []);
    const guard = by(s, a).cards[2];
    guard.assignment = { kind: 'garrison', territorySlot: 1, slot: 0 };
    Object.assign(s.territories[1], { ownerId: a, level: 1 });
    by(s, b).position = 9;
    by(s, a).position = by(s, c).position = 20;
    s.rngState = seedFor(1);
    return { s, a, b, c };
  };
  const lockOf = (s: GameState) => s.statuses.find((x) => x.statusKey === 'EVENT_CARD_LOCK');
  it('vắng mặt ngay trận đó, chỉ người tấn công thấy tên; khóa tới hết lượt kế tiếp của họ', () => {
    const { s: s0, a, b, c } = setup();
    let s = act(s0, { type: 'roll' });
    expect(s.interrupt?.kind).toBe('arrange');
    const battle = (s.interrupt as Extract<GameState['interrupt'], { kind: 'arrange' }>).battle;
    const id = lockOf(s)!.targetId!;
    expect(battle.sealedCardId).toBe(id);
    expect(battle.pools[b]).toHaveLength(2);
    expect(battle.pools[b]).not.toContain(id);
    expect(battle.lineups[b].filter((x) => x === null)).toHaveLength(1);
    const name = CARD_BY_ID.get(by(s, b).cards.find((x) => x.id === id)!.definitionId)!.displayName;
    const sees = (v: string) => JSON.stringify(toGameView(s, v, new Set())).includes(`bị khóa: ${name}`);
    expect([sees(b), sees(a), sees(c)]).toEqual([true, false, false]);
    s = act(s, { type: 'lockLineup', order: battle.lineups[b] }, b);
    s = act(s, { type: 'lockLineup', order: battle.lineups[a] }, a);
    expect(s.lastPvpBattle!.sealedDefinitionId).toBe(by(s, b).cards.find((x) => x.id === id)!.definitionId);
    const locked: boolean[] = [];
    for (let k = 0; k < 30 && locked.length < 2; k++) {
      s.phase = 'TURN_MANAGE'; s.pending = null; s.interrupt = null; s.bossEncounter = null;
      s = act(s, { type: 'endTurn' });
      if (cur(s).id === b) locked.push(!!lockOf(s));
    }
    expect(locked).toEqual([true, false]);
  });
  it('không khóa khi Nhất Mục Liên không xuất chiến, hoặc đội tấn công chỉ có 1 thẻ', () => {
    for (const { s } of [setup([FILL, FILL, FILL]), setup(undefined, ['yeu-dao-co'])]) {
      const r = act(s, { type: 'roll' });
      expect(r.interrupt?.kind).toBe('arrange');
      expect(lockOf(r)).toBeUndefined();
    }
  });
  it('bị đẩy vào lãnh địa ngoài lượt mình: vẫn bị khóa đủ 2 lượt cá nhân sau đó', () => {
    const { s, a, b } = setup();
    s.currentTurnIndex = s.turnOrder.indexOf(a);
    team(s, a, ['nhat-muc-lien', 'khoi-loi-su', FILL]);
    by(s, a).position = 11;
    const r = act(s, { type: 'puppetMove', targetId: b, dir: 1 }, a);
    expect(lockOf(r)!.expiresAfterOwnTurn).toBe(by(r, b).turnCount + 2);
  });
  it('lá chắn: chỉ chọn lãnh địa, không khóa ai; bot dùng được', () => {
    const { s, a } = setup();
    s.currentTurnIndex = s.turnOrder.indexOf(a);
    team(s, a, ['nhat-muc-lien', FILL, FILL]);
    expect(toGameView(s, a, new Set()).mySkills!.shield).toMatchObject({ slots: [1] });
    expect(botAction(s, a, { type: 'roll' })).toEqual({ type: 'shieldTerritory', territorySlot: 1 });
    const r = act(s, { type: 'shieldTerritory', territorySlot: 1 }, a);
    expect(r.territories[1].shield?.ownerId).toBe(a);
    expect(r.statuses).toHaveLength(0);
    expect(() => act(r, { type: 'shieldTerritory', territorySlot: 1 }, a)).toThrow();
  });
});

describe('Khôi Lỗi Sư — người bị đẩy xử lý ô mới', () => {
  const bonus = RULES.board.maxBonusRollsPerTurn;
  afterEach(() => { RULES.board.maxBonusRollsPerTurn = bonus; });
  /** a (đang lượt) đẩy b vào `tile` từ ô liền trước. */
  function push(tile: number, prep: (s: GameState, a: string, b: string, c: string) => void = () => {}, phase: 'WAIT_ROLL' | 'TURN_MANAGE' = 'WAIT_ROLL') {
    const s = mk(3);
    const a = cur(s).id;
    const [b, c] = s.players.filter((p) => p.id !== a).map((p) => p.id);
    team(s, a, ['khoi-loi-su', FILL, FILL]);
    team(s, b, [FILL, FILL, FILL]);
    team(s, c, [FILL, FILL, FILL]);
    by(s, a).position = (tile + 26) % 28;
    by(s, b).position = (tile + 27) % 28;
    by(s, c).position = (tile + 14) % 28;
    s.phase = phase;
    s.turnCtx.upgradeUsed = true;
    prep(s, a, b, c);
    return { before: s, s: act(s, { type: 'puppetMove', targetId: b, dir: 1 }), a, b, c };
  }
  const back = (s: GameState, a: string, phase = 'WAIT_ROLL') => {
    expect(s.guest).toBeUndefined();
    expect([toGameView(s, a, new Set()).currentPlayerId, s.phase, s.turnCtx.upgradeUsed, s.pending]).toEqual([a, phase, true, null]);
  };

  it('Thương hội: chính người bị đẩy chọn; xong thì trả lượt về đúng bước cũ', () => {
    for (const phase of ['WAIT_ROLL', 'TURN_MANAGE'] as const) {
      let { s, a, b } = push(6, () => {}, phase); // eslint-disable-line prefer-const
      expect(s.pending?.kind).toBe('merchant');
      expect(toGameView(s, a, new Set())).toMatchObject({ currentPlayerId: b, guest: { playerId: b, by: a } });
      expect(pendingView(s, b)).toEqual(pendingView(s, b));
      expect(() => act(s, { type: 'resolveTile' }, a)).toThrow();
      expect(() => act(s, { type: 'roll' }, b)).toThrow();
      expect(() => act(s, { type: 'endTurn' }, b)).toThrow();
      by(s, b).coins = 900;
      const n = by(s, b).cards.length;
      s = act(s, { type: 'merchantBuy', offerIndex: 0 }, b);
      expect(by(s, b).cards).toHaveLength(n + 1);
      if (s.guest) s = act(s, { type: 'resolveTile' }, b);
      back(s, a, phase);
    }
  });
  it('hết giờ: hành động mặc định là của người bị đẩy', () => {
    const { s, a, b } = push(6);
    const def = defaultTurnAction(s)!;
    expect(def.playerId).toBe(b);
    back(act(s, def.action, b), a);
  });
  it('Triệu hồi: nhận thẻ rồi trả lượt ngay; không mở gặp mặt dù cùng ô', () => {
    const { before, s, a, b } = push(1, (x, a1) => { by(x, a1).position = 1; });
    expect(by(s, b).cards.length).toBe(by(before, b).cards.length + 1);
    expect(by(s, b).position).toBe(1);
    back(s, a);
  });
  it('Xuất phát: nhận thưởng và thức thần', () => {
    const { before, s, a, b } = push(0);
    expect(by(s, b).coins - by(before, b).coins).toBe(RULES.starting.passStartReward);
    expect(by(s, b).cards.length).toBe(by(before, b).cards.length + 1);
    back(s, a);
  });
  it('lãnh địa vô chủ: được mua; lãnh địa của người đẩy: nộp phí rồi giao tranh', () => {
    const free = push(3);
    by(free.s, free.b).coins = 500;
    const bought = act(free.s, { type: 'buyTerritory' }, free.b);
    expect(bought.territories[0].ownerId).toBe(free.b);
    back(bought.guest ? act(bought, { type: 'resolveTile' }, free.b) : bought, free.a);

    let { before, s, a, b } = push(3, (x, a1) => { // eslint-disable-line prefer-const
      Object.assign(x.territories[0], { ownerId: a1, level: 1 });
      by(x, a1).cards.push({ ...newCardInstance(x, 'yeu-dao-co', a1), assignment: { kind: 'garrison', territorySlot: 0, slot: 0 } });
    });
    expect(by(s, b).coins).toBeLessThan(by(before, b).coins);
    for (let k = 0; k < 3 && s.interrupt?.kind === 'arrange'; k++) s = act(s, { type: 'lockLineup', order: s.interrupt.battle.lineups[awaiting(s)[0]] }, awaiting(s)[0]);
    expect(s.lastPvpBattle).toMatchObject({ attackerId: b, defenderId: a });
    for (let k = 0; k < 3 && s.guest; k++) s = act(s, { type: 'resolveTile' }, b);
    back(s, a);
  });
  it('Boss: mọi người vào đánh như thường, xong trả lượt', () => {
    let { s, a, b } = push(7); // eslint-disable-line prefer-const
    expect(s.interrupt?.kind).toBe('bossRaid');
    expect(s.bossEncounter?.playerId).toBe(b);
    for (let k = 0; k < 8 && s.interrupt; k++) { const d = defaultTurnAction(s)!; s = act(s, d.action, d.playerId); }
    expect(s.lastBossBattle!.playerId).toBe(b);
    back(s, a);
  });
  it('Khe Nứt: người bị đẩy bị kẹt', () => {
    const { s, a, b } = push(14);
    expect(toGameView(s, a, new Set()).players.find((p) => p.id === b)!.riftFailed).toBe(0);
    back(s, a);
  });
  it('mọi ô còn lại và mọi lá sự kiện: bot xử lý xong thì luôn trả lượt', () => {
    const cases: { tile: number; ev?: string }[] = Array.from({ length: 28 }, (_, tile) => ({ tile }));
    for (const ev of mk().eventDeck.drawPile) cases.push({ tile: 2, ev });
    for (const { tile, ev } of cases) {
      let { s, a } = push(tile, (x) => { // eslint-disable-line prefer-const
        for (const p of x.players) p.coins = 900;
        if (ev) x.eventDeck.drawPile = [ev, ...x.eventDeck.drawPile.filter((e) => e !== ev)];
      });
      let k = 0;
      for (; k < 25 && (s.guest || s.interrupt) && s.phase !== 'GAME_OVER'; k++) {
        const d = defaultTurnAction(s)!;
        s = applyAction(s, d.playerId, botAction(s, d.playerId, d.action));
      }
      expect(s.guest, `ô ${tile} ${ev ?? ''}`).toBeUndefined();
      expect([cur(s).id, s.phase], `ô ${tile} ${ev ?? ''}`).toEqual([a, 'WAIT_ROLL']);
    }
  });
  it('bỏ cuộc: người bị đẩy rời thì lượt về người đẩy; người đẩy rời thì sang lượt kế', () => {
    const { s, a, b } = push(6);
    const x = forfeitPlayer(s, b, 'leave');
    back(x, a);
    act(x, { type: 'roll' }, a);
    const y = forfeitPlayer(s, a, 'leave');
    expect([y.guest, y.pending, y.phase]).toEqual([undefined, null, 'WAIT_ROLL']);
    const boss = push(7);
    back(forfeitPlayer(boss.s, boss.b, 'disconnect'), boss.a);
    expect(forfeitPlayer(boss.s, boss.a, 'disconnect').guest).toBeUndefined();
    const third = forfeitPlayer(s, push(6).c, 'leave');
    expect(third.guest?.playerId).toBe(b);
    expect(third.pending?.kind).toBe('merchant');
  });
  it('đang được gieo thêm: đẩy người khác không làm mất lần gieo thêm', () => {
    RULES.board.maxBonusRollsPerTurn = 2;
    const { s, a } = push(1, (x) => { x.turnCtx.bonusRolls = 1; });
    expect(s.turnCtx.bonusRolls).toBe(1);
    back(s, a);
  });
});
