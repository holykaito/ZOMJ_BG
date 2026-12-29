import { legacyHands } from './_legacy';
import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, ENABLED_EVENT_IDS, EVENT_BY_ID, EVENT_CONFIG, REGION_BY_ID, RULES, Rng, applyAction, applyStatus, botAction, createGame, defaultTurnAction,
  encounterTargets, fusionNeed, newCardInstance, refundVaultAtEnd, regionElements, elementsOfRegion, toGameView, upgradeBlocked, rollSkillsBlocked, vaultRateFor,
  type CardInstance, type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** EVENT_SYSTEM_35 (phụ lục V0.4): EVT26–EVT35 + tích hợp 6 ô mới. */
const settings = (mode: 'casual' | 'challenge' = 'casual'): RoomSettings => ({ maxPlayers: 8, mode, restEnabled: false, manualRegionIds: null });
const mk = (n = 3, seed = 11, mode: 'casual' | 'challenge' = 'casual') =>
  legacyHands(createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: settings(mode), seed }));
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const tileOf = (type: string) => RULES.board.tiles.find((t) => t.type === type)!.index;

/** Người đang lượt dừng đúng ô `tile` (tính trước xúc xắc, bù thưởng START). */
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  p.position = (tile - die + 28) % 28;
  if (tile - die < 0) p.coins -= RULES.starting.passStartReward;
  return rollSkip(s, cur(s).id);
}
const stack = (s: GameState, id: string) => {
  s.eventDeck.drawPile = s.eventDeck.drawPile.filter((x) => x !== id);
  s.eventDeck.discardPile = s.eventDeck.discardPile.filter((x) => x !== id);
  s.eventDeck.drawPile.unshift(id);
  return s;
};
const trigger = (s: GameState, id: string) => landOn(stack(s, id), tileOf('event'));
/** Kết thúc lượt hiện tại bằng hành động mặc định của engine. */
function finishTurn(s: GameState): GameState {
  const who = cur(s).id;
  let guard = 0;
  while (s.phase !== 'GAME_OVER' && cur(s).id === who && guard++ < 50) {
    const d = defaultTurnAction(s)!;
    s = applyAction(s, d.playerId, d.action);
  }
  return s;
}
/** Bỏ qua tới lượt kế tiếp của `pid` (WAIT_ROLL / TURN_MANAGE). */
function toTurnOf(s: GameState, pid: string): GameState {
  s = finishTurn(s);
  let guard = 0;
  while (cur(s).id !== pid && guard++ < 20) s = finishTurn(s);
  return s;
}
const give = (s: GameState, pid: string, defId: string, assignment: CardInstance['assignment'] = { kind: 'reserve' }) => {
  const c = newCardInstance(s, defId, pid);
  c.assignment = assignment;
  by(s, pid).cards.push(c);
  return c;
};
const defs = (r: string) => CARD_DEFINITIONS.filter((d) => d.rarity === r);
const st = (s: GameState, key: string, target?: string) => s.statuses.find((x) => x.statusKey === key && (target === undefined || x.targetId === target));
const own = (s: GameState, slot: number, ownerId: string, level: number) => {
  const t = s.territories.find((x) => x.regionSlot === slot)!;
  t.ownerId = ownerId;
  t.level = level;
  return t;
};
const lock = (s: GameState, who: string) => act(s, { type: 'lockLineup', order: s.interrupt && s.interrupt.kind === 'arrange' ? s.interrupt.battle.lineups[who] : [null, null, null] }, who);
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;
function setPowers(s: GameState, id: string, powers: number[]) {
  const act3 = by(s, id).cards.filter((c) => c.assignment.kind === 'active').sort((a, b) => (a.assignment as { slot: number }).slot - (b.assignment as { slot: number }).slot);
  act3.forEach((c, i) => (c.definitionId = defOfPower(powers[i])));
}
const NEW = ['EVT26', 'EVT27', 'EVT28', 'EVT29', 'EVT30', 'EVT31', 'EVT32', 'EVT33', 'EVT34', 'EVT35'];

describe('E35-1. Schema & bộ bài', () => {
  it('35 id EVT01..EVT35, 35 key duy nhất, nhóm 10/7/9/9, deck version 3', () => {
    expect(EVENT_CONFIG.events.map((e) => e.id)).toEqual(Array.from({ length: 35 }, (_, i) => `EVT${String(i + 1).padStart(2, '0')}`));
    expect(new Set(EVENT_CONFIG.events.map((e) => e.effectKey)).size).toBe(35);
    const cnt = (c: string) => EVENT_CONFIG.events.filter((e) => e.category === c).length;
    expect([cnt('BENEFICIAL'), cnt('NEGATIVE'), cnt('INTERACTION'), cnt('GLOBAL')]).toEqual([10, 7, 9, 9]);
    expect(NEW.map((id) => EVENT_BY_ID.get(id)!.effectKey)).toEqual([
      'fusion_material_discount', 'grant_region_element_sr', 'vault_mature_or_interest', 'block_next_roll_skills', 'block_upgrade_next_turn',
      'swap_random_same_rarity_reserve', 'mark_pvp_bounty', 'suppress_next_garrison_card', 'block_direct_pvp', 'summon_extra_choice',
    ]);
    const s = mk(4, 5);
    expect(s.eventDeck.version).toBe(3);
    expect([...s.eventDeck.drawPile].sort()).toEqual([...ENABLED_EVENT_IDS].sort());
  });

  it('trận cũ (bộ 25 lá, không version) không bị trộn thêm lá mới khi xáo lại', () => {
    let s = mk(3, 7);
    const old = ENABLED_EVENT_IDS.filter((id) => Number(id.slice(3)) <= 25);
    s.eventDeck = { drawPile: [], discardPile: old.slice() };
    s = trigger(s, 'EVT01');
    const all = [...s.eventDeck.drawPile, ...s.eventDeck.discardPile];
    expect(all.sort()).toEqual(old.slice().sort());
    expect(all.some((id) => NEW.includes(id))).toBe(false);
  });
});

describe('E35-2. EVT26 Linh Hợp Thiên Cơ (dung hợp)', () => {
  it('2 SR -> SSR với phiếu, tiêu phiếu khi commit; R cũng chỉ còn 2 thẻ (đợt 24); không cộng dồn', () => {
    let s = trigger(mk(3, 21), 'EVT26');
    const p = cur(s);
    expect(st(s, 'FUSION_REDUCED_MATERIALS', p.id)?.charges).toBe(1);
    s = toTurnOf(s, p.id);
    s = trigger(s, 'EVT26'); // rút lại: không cộng dồn
    expect(s.statuses.filter((x) => x.statusKey === 'FUSION_REDUCED_MATERIALS').length).toBe(1);
    expect(st(s, 'FUSION_REDUCED_MATERIALS', p.id)?.charges).toBe(1);
    expect(fusionNeed(s, by(s, p.id), 'SR')).toBe(2);
    expect(fusionNeed(s, by(s, p.id), 'R')).toBe(2);
    s = toTurnOf(s, p.id);
    const r = defs('R').slice(0, 3).map((d) => give(s, p.id, d.id).id);
    const sr = defs('SR').slice(0, 2).map((d) => give(s, p.id, d.id).id);
    s = landOn(s, tileOf('fusion'));
    expect(toGameView(s, p.id, new Set()).pending?.fusionInputs).toEqual({ R: 2, SR: 2 });
    // Đủ 3 R -> dùng công thức thường, phiếu còn; 2 R -> tiêu phiếu.
    const s1 = act(structuredClone(s), { type: 'fuse', cardIds: r });
    expect(st(s1, 'FUSION_REDUCED_MATERIALS', p.id)).toBeDefined();
    expect(st(act(structuredClone(s), { type: 'fuse', cardIds: r.slice(0, 2) }), 'FUSION_REDUCED_MATERIALS', p.id)).toBeUndefined();
    // SR: 2 thẻ + phiếu -> SSR, phiếu bị tiêu.
    const coins = by(s, p.id).coins;
    const s2 = act(structuredClone(s), { type: 'fuse', cardIds: sr });
    expect(st(s2, 'FUSION_REDUCED_MATERIALS', p.id)).toBeUndefined();
    expect(by(s2, p.id).cards.filter((c) => CARD_BY_ID.get(c.definitionId)!.rarity === 'SSR').length).toBeGreaterThan(by(s, p.id).cards.filter((c) => CARD_BY_ID.get(c.definitionId)!.rarity === 'SSR').length);
    expect(by(s2, p.id).coins).toBe(coins); // phí giữ nguyên (ô không thu phí)
    // 1 thẻ hoặc trùng thẻ: từ chối, không tiêu phiếu.
    expect(() => act(structuredClone(s), { type: 'fuse', cardIds: [sr[0]] })).toThrow();
    expect(() => act(structuredClone(s), { type: 'fuse', cardIds: [sr[0], sr[0]] })).toThrow();
    // Hết SSR hợp lệ: từ chối, giữ phiếu.
    const cap = RULES.maxCopiesPerName.SSR;
    RULES.maxCopiesPerName.SSR = 0;
    try {
      expect(() => act(structuredClone(s), { type: 'fuse', cardIds: sr })).toThrow(/Hết/);
    } finally {
      RULES.maxCopiesPerName.SSR = cap;
    }
    expect(st(s, 'FUSION_REDUCED_MATERIALS', p.id)).toBeDefined();
  });
});

describe('E35-3. EVT27 Thần Vực Triệu Linh', () => {
  it('chọn hệ của lãnh địa trên bàn; nhận SR đúng hệ; hệ khác bị từ chối; fallback R cùng hệ rồi 50', () => {
    let s = trigger(mk(3, 31), 'EVT27');
    const p = cur(s);
    const els = regionElements(s);
    expect(els.length).toBeGreaterThan(0);
    expect(s.pending).toMatchObject({ kind: 'event', eventId: 'EVT27', choose: 'ELEMENT', options: els });
    const regionEls = new Set(s.territories.flatMap((t) => elementsOfRegion(REGION_BY_ID.get(t.regionId)!)));
    expect(els.every((e) => regionEls.has(e as never))).toBe(true);
    const bad = ['Hỏa', 'Thủy', 'Mộc', 'Kim', 'Thổ', 'Phong', 'Lôi', 'Hàn', 'Ám', 'Quang', 'Bách Tướng'].find((e) => !els.includes(e))!;
    expect(() => act(s, { type: 'eventChoose', choice: bad })).toThrow();
    const n = by(s, p.id).cards.length;
    const el = els.find((e) => defs('SR').some((d) => (d.elements as string[]).includes(e))) ?? els[0];
    const r = act(structuredClone(s), { type: 'eventChoose', choice: el });
    const got = by(r, p.id).cards.slice(n);
    expect(got).toHaveLength(1);
    expect((CARD_BY_ID.get(got[0].definitionId)!.elements as string[]).includes(el)).toBe(true);
    expect(got[0].assignment.kind).toBe('reserve');
    // Hết SR và R -> 50 linh thạch, không đổi hệ.
    const cap = { ...RULES.maxCopiesPerName };
    RULES.maxCopiesPerName.SR = 0;
    RULES.maxCopiesPerName.R = 0;
    try {
      const c0 = by(s, p.id).coins;
      const f = act(structuredClone(s), { type: 'eventChoose', choice: el });
      expect(by(f, p.id).cards).toHaveLength(n);
      expect(by(f, p.id).coins).toBe(c0 + 50);
    } finally {
      Object.assign(RULES.maxCopiesPerName, cap);
    }
    // Timeout = hệ đầu tiên theo thứ tự vùng.
    const d = defaultTurnAction(s)!;
    expect(d.action).toEqual({ type: 'resolveTile' });
  });
});

describe('E35-4. EVT28 Linh Khố Sinh Lộc', () => {
  it('có khoản gửi -> đáo hạn ngay với lãi đã khóa, không tạo phiếu; tự đáo hạn sau đó không trả lại', () => {
    let s = mk(3, 41);
    const p = cur(s);
    p.vault = [{ amount: 200, payout: 240, depositedRound: 1, maturesAtRound: 4 }];
    const c0 = p.coins;
    s = trigger(s, 'EVT28');
    expect(by(s, p.id).coins).toBe(c0 + 240);
    expect(by(s, p.id).vault).toEqual([]);
    expect(st(s, 'VAULT_NEXT_RATE', p.id)).toBeUndefined();
  });
  it('không có khoản gửi -> phiếu; lần gửi kế tiếp dùng lãi ưu đãi (lấy mức cao hơn, không cộng), tiêu phiếu', () => {
    const base = RULES.specialTiles.vault.interestRate;
    RULES.specialTiles.vault.interestRate = 0.2; // mức thường bất kỳ thấp hơn phiếu
    try {
      let s = trigger(mk(3, 42), 'EVT28');
      const p = cur(s);
      expect(st(s, 'VAULT_NEXT_RATE', p.id)?.charges).toBe(1);
      expect(vaultRateFor(s, by(s, p.id))).toEqual({ rate: 0.5, token: true });
      s = toTurnOf(s, p.id);
      by(s, p.id).coins = 1000;
      s = landOn(s, tileOf('vault'));
      s = act(s, { type: 'vaultDeposit', amount: 300 });
      expect(by(s, p.id).vault![0].payout).toBe(450);
      expect(st(s, 'VAULT_NEXT_RATE', p.id)).toBeUndefined();
    } finally {
      RULES.specialTiles.vault.interestRate = base;
    }
    // Toàn chốt: phiếu = 50% (thay mức thường 30%, không cộng thành 80%).
    const s = trigger(mk(3, 42), 'EVT28');
    expect(vaultRateFor(s, cur(s)).rate).toBe(0.5);
  });
  it('kết thúc trận trước hạn: hoàn gốc không lãi, không sinh VP', () => {
    const s = mk(3, 43);
    const p = cur(s);
    p.vault = [{ amount: 300, payout: 390, depositedRound: 19, maturesAtRound: 22 }];
    const c0 = p.coins;
    const vp = p.achievementVP;
    refundVaultAtEnd(s);
    expect(p.coins).toBe(c0 + 300);
    expect(p.vault).toEqual([]);
    expect(p.achievementVP).toBe(vp);
  });
});

describe('E35-5. EVT29/EVT30 — thời hạn lượt', () => {
  it('EVT29: chỉ lượt cá nhân kế tiếp bị khóa kỹ năng xúc xắc, lượt sau mở lại', () => {
    let s = trigger(mk(3, 51), 'EVT29');
    const p = cur(s);
    const liem = CARD_DEFINITIONS.find((d) => d.effectKey === 'dice_plus_2')!;
    const c = by(s, p.id).cards.find((x) => x.assignment.kind === 'active' && (x.assignment as { slot: number }).slot === 0)!;
    c.definitionId = liem.id;
    c.cooldowns = {};
    expect(rollSkillsBlocked(s, by(s, p.id))).toBe(false); // lượt rút chưa bị
    s = toTurnOf(s, p.id);
    expect(rollSkillsBlocked(s, by(s, p.id))).toBe(true);
    s = applyAction(s, p.id, { type: 'roll' });
    expect(s.phase).not.toBe('ROLL_MODIFIER');
    expect(() => applyAction(s, p.id, { type: 'rollModify', kind: 'delta', cardId: c.id, delta: 2 })).toThrow();
    expect(by(s, p.id).cards.find((x) => x.id === c.id)!.cooldowns).toEqual({}); // không tiêu hồi chiêu
    s = toTurnOf(s, p.id);
    expect(rollSkillsBlocked(s, by(s, p.id))).toBe(false);
    expect(st(s, 'BLOCK_ROLL_SKILLS', p.id)).toBeUndefined();
  });
  it('EVT29 + Khe Nứt: cổng thoát dùng mặt thô (1/6 thoát), sau khi thoát vẫn không có kỹ năng xúc xắc', () => {
    let s = trigger(mk(3, 54), 'EVT29');
    const p = cur(s);
    const c = by(s, p.id).cards.find((x) => x.assignment.kind === 'active')!;
    c.definitionId = CARD_DEFINITIONS.find((d) => d.effectKey === 'dice_plus_2')!.id;
    c.cooldowns = {};
    s = toTurnOf(s, p.id);
    by(s, p.id).position = tileOf('rift');
    by(s, p.id).rift = { failedRolls: 0 };
    let n = 1;
    while (new Rng(n).die(6) !== 6) n++;
    s.rngState = n;
    s = applyAction(s, p.id, { type: 'roll' });
    expect(by(s, p.id).rift).toBeNull();
    expect(s.phase).not.toBe('ROLL_MODIFIER');
    expect(by(s, p.id).position).toBe((tileOf('rift') + 6) % 28);
  });
  it('EVT29 + EVT09 (bỏ di chuyển) ở lượt t+1: vẫn hết sau t+1', () => {
    let s = trigger(mk(3, 52), 'EVT29');
    const p = cur(s);
    applyStatus(s, { statusKey: 'SKIP_MOVE', sourceEventId: 'EVT09', scope: 'PLAYER', targetId: p.id, appliedTurnSerial: s.turnSerial, startsOnOwnTurn: p.turnCount + 1, expiresAfterOwnTurn: p.turnCount + 1 });
    s = toTurnOf(s, p.id);
    expect(s.phase).toBe('TURN_MANAGE');
    s = toTurnOf(s, p.id);
    expect(st(s, 'BLOCK_ROLL_SKILLS', p.id)).toBeUndefined();
  });
  it('EVT30: chặn ngay lượt rút và lượt kế; lượt sau nâng cấp được; mua đất vẫn được; EVT04 không bị tiêu', () => {
    let s = mk(3, 53);
    const p = cur(s);
    const t = own(s, 0, p.id, 1);
    by(s, p.id).coins = 2000;
    s = trigger(s, 'EVT30');
    expect(upgradeBlocked(s, p.id)).toBe(true);
    applyStatus(s, { statusKey: 'TERRITORY_DISCOUNT', sourceEventId: 'EVT04', scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: s.turnSerial });
    by(s, p.id).position = t.tileIndex;
    s.phase = 'TURN_MANAGE';
    expect(() => act(s, { type: 'upgrade', territorySlot: 0, discount: 'EVT04' })).toThrow(/Thiên Công/);
    expect(st(s, 'TERRITORY_DISCOUNT', p.id)).toBeDefined();
    s = toTurnOf(s, p.id);
    expect(upgradeBlocked(s, p.id)).toBe(true);
    // Về lãnh địa của mình khi bị chặn: không mở hộp thoại nâng cấp.
    const s1 = landOn(structuredClone(s), t.tileIndex);
    expect(s1.pending?.kind).not.toBe('upgrade');
    // Mua đất vô chủ vẫn được.
    const free = s.territories.find((x) => !x.ownerId)!;
    const s2 = landOn(structuredClone(s), free.tileIndex);
    expect(s2.pending).toMatchObject({ kind: 'buy' });
    expect(by(act(s2, { type: 'buyTerritory' }), p.id).coins).toBeLessThan(by(s2, p.id).coins);
    s = toTurnOf(s, p.id);
    expect(upgradeBlocked(s, p.id)).toBe(false);
  });
});

describe('E35-6. EVT31 Linh Hồn Hoán Đổi', () => {
  it('đổi thẻ dự bị cùng độ hiếm khác tên; không lấy thẻ xuất chiến; chuyển instance thật, số thẻ hai bên giữ nguyên', () => {
    let s = mk(3, 61);
    const p0 = cur(s);
    const [x, y, z] = defs('SR');
    const mine = give(s, p0.id, x.id);
    const theirs = give(s, 'p1', y.id);
    const active = by(s, 'p1').cards.find((c) => c.assignment.kind === 'active')!;
    active.definitionId = z.id;
    theirs.cooldowns = { k: by(s, 'p1').turnCount + 2 };
    const n0 = by(s, p0.id).cards.length;
    const n1 = by(s, 'p1').cards.length;
    s = trigger(s, 'EVT31');
    expect(s.pending).toMatchObject({ kind: 'event', choose: 'SWAP' });
    const opt = `p1:${mine.id}`;
    expect((s.pending as { options: string[] }).options).toContain(opt);
    // Người khác chỉ thấy (đối thủ, thẻ CỦA NGƯỜI RÚT), không lộ thẻ đối thủ.
    expect(JSON.stringify(toGameView(s, 'p2', new Set()).pending)).not.toContain(theirs.id);
    s = act(s, { type: 'eventChoose', choice: opt });
    expect(by(s, p0.id).cards.some((c) => c.id === theirs.id && c.ownerId === p0.id && c.assignment.kind === 'reserve')).toBe(true);
    expect(by(s, 'p1').cards.some((c) => c.id === mine.id && c.ownerId === 'p1')).toBe(true);
    expect(by(s, 'p1').cards.some((c) => c.id === active.id)).toBe(true);
    expect([by(s, p0.id).cards.length, by(s, 'p1').cards.length]).toEqual([n0, n1]);
    const moved = by(s, p0.id).cards.find((c) => c.id === theirs.id)!;
    expect(moved.cooldowns.k - by(s, p0.id).turnCount).toBe(2); // hồi chiêu còn 2 lượt cá nhân của chủ mới
  });
  it('chỉ có thẻ cùng tên / không có đối ứng -> no-op, không mất tài sản', () => {
    let s = mk(3, 62);
    const p0 = cur(s);
    for (const pl of s.players) for (const c of pl.cards) if (c.assignment.kind === 'reserve') c.assignment = { kind: 'garrison', territorySlot: 3, slot: 0 };
    const [x] = defs('SR');
    give(s, p0.id, x.id);
    give(s, 'p1', x.id); // cùng definition
    give(s, 'p2', defs('SSR')[0].id); // người rút không có SSR để đổi
    const before = JSON.stringify(s.players.map((pl) => pl.cards.map((c) => c.id).sort()));
    s = trigger(s, 'EVT31');
    expect(s.pending).toBeNull();
    expect(s.lastEvent?.note).toMatch(/không có mục tiêu/);
    expect(JSON.stringify(s.players.map((pl) => pl.cards.map((c) => c.id).sort()))).toBe(before);
  });
});

describe('E35-7. EVT32 Bách Quỷ Truy Nã', () => {
  it('hạn 2 vòng (2N lượt); người thắng PvP trực tiếp người bị truy nã nhận thêm 150, tiêu lệnh; người bị truy nã thắng thì còn', () => {
    let s = trigger(mk(4, 71), 'EVT32');
    expect(s.pending).toMatchObject({ kind: 'event', choose: 'PLAYER' });
    const serial = s.turnSerial;
    s = act(s, { type: 'eventChoose', choice: 'p1' });
    const b = st(s, 'PVP_BOUNTY', 'p1')!;
    expect(b.expiresBeforeTurnSerial).toBe(serial + 2 * 4);
    expect(b.charges).toBe(1);

    // p2 (không phải người đặt) thắng p1 bằng gặp mặt.
    let t = mk(3, 21);
    applyStatus(t, { statusKey: 'PVP_BOUNTY', sourceEventId: 'EVT32', scope: 'PLAYER', targetId: 'p1', charges: 1, appliedTurnSerial: 0, expiresBeforeTurnSerial: 99 });
    by(t, 'p1').position = 0;
    setPowers(t, 'p0', [6, 6, 6]);
    setPowers(t, 'p1', [2, 2, 2]);
    t = landOn(t, 0);
    t = act(t, { type: 'challenge', targetId: 'p1' });
    t = act(t, { type: 'respondChallenge', response: 'accept' }, 'p1');
    const c0 = by(t, 'p0').coins;
    const c1 = by(t, 'p1').coins;
    t = lock(lock(t, 'p0'), 'p1');
    expect(t.lastPvpBattle!.outcome).toBe('ATTACKER');
    expect(t.lastPvpBattle!.bounty).toBe(150);
    expect(by(t, 'p0').coins).toBe(c0 + t.lastPvpBattle!.coinsMoved + 150);
    expect(by(t, 'p1').coins).toBe(c1 - t.lastPvpBattle!.coinsMoved); // không lấy thêm từ người thua
    expect(st(t, 'PVP_BOUNTY', 'p1')).toBeUndefined();

    // Người bị truy nã thắng -> lệnh còn.
    let u = mk(3, 21);
    applyStatus(u, { statusKey: 'PVP_BOUNTY', sourceEventId: 'EVT32', scope: 'PLAYER', targetId: 'p1', charges: 1, appliedTurnSerial: 0, expiresBeforeTurnSerial: 99 });
    by(u, 'p1').position = 0;
    setPowers(u, 'p0', [2, 2, 2]);
    setPowers(u, 'p1', [6, 6, 6]);
    u = act(landOn(u, 0), { type: 'challenge', targetId: 'p1' });
    u = lock(lock(act(u, { type: 'respondChallenge', response: 'accept' }, 'p1'), 'p0'), 'p1');
    expect(u.lastPvpBattle!.outcome).toBe('DEFENDER');
    expect(u.lastPvpBattle!.bounty).toBeUndefined();
    expect(st(u, 'PVP_BOUNTY', 'p1')).toBeDefined();
  });
  it('tranh lãnh địa thắng người bị truy nã: không thưởng truy nã', () => {
    let s = mk(3, 72);
    const p = cur(s);
    const t = own(s, 1, 'p1', 1);
    applyStatus(s, { statusKey: 'PVP_BOUNTY', sourceEventId: 'EVT32', scope: 'PLAYER', targetId: 'p1', charges: 1, appliedTurnSerial: 0, expiresBeforeTurnSerial: 99 });
    s = landOn(s, t.tileIndex); // trấn thủ rỗng -> thắng tự động
    expect(s.lastPvpBattle!.outcome).toBe('ATTACKER');
    expect(s.lastPvpBattle!.bounty).toBeUndefined();
    expect(st(s, 'PVP_BOUNTY', 'p1')).toBeDefined();
    void p;
  });
});

describe('E35-8. EVT33 Hộ Vệ Ly Tán', () => {
  const setup = (garrison: number) => {
    let s = mk(3, 81);
    const p = cur(s);
    const t = own(s, 1, 'p1', 1);
    for (let i = 0; i < garrison; i++) give(s, 'p1', defs('R')[i].id, { kind: 'garrison', territorySlot: 1, slot: i });
    s = trigger(s, 'EVT33');
    expect(s.pending).toMatchObject({ kind: 'event', choose: 'TERRITORY' });
    s = act(s, { type: 'eventChoose', choice: 1 });
    expect(st(s, 'NEXT_GARRISON_SUPPRESSION', '1')).toMatchObject({ ownerId: 'p1', charges: 1 });
    s = toTurnOf(s, p.id);
    return { s, p, t };
  };
  it('3 -> 2: một thẻ vắng mặt (ô trống), tiêu hiệu ứng; thẻ vẫn trấn thủ sau trận', () => {
    const { s: s0, p, t } = setup(3);
    const toll0 = by(s0, 'p1').coins;
    const s = landOn(s0, t.tileIndex);
    expect(s.interrupt?.kind).toBe('arrange');
    const b = (s.interrupt as { battle: { absentCardId?: string; lineups: Record<string, (string | null)[]>; pools: Record<string, string[]> } }).battle;
    expect(b.absentCardId).toBeDefined();
    expect(b.lineups.p1.filter((x) => x === null)).toHaveLength(1);
    expect(b.pools.p1).not.toContain(b.absentCardId);
    expect(st(s, 'NEXT_GARRISON_SUPPRESSION', '1')).toBeUndefined();
    expect(by(s, 'p1').cards.find((c) => c.id === b.absentCardId)!.assignment.kind).toBe('garrison');
    expect(by(s, 'p1').coins).toBeGreaterThan(toll0); // phí qua đường vẫn nộp bình thường
    void p;
  });
  it('1 -> 0: thắng tự động, tiêu EVT33 nhưng KHÔNG tiêu buff trận kế (EVT06/Thần Xã)', () => {
    const { s: s0, p, t } = setup(1);
    applyStatus(s0, { statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'EVT06', scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: s0.turnSerial });
    const s = landOn(s0, t.tileIndex);
    expect(s.lastPvpBattle?.autoWin).toBe(true);
    expect(s.lastPvpBattle?.absentDefinitionId).toBe(defs('R')[0].id);
    expect(st(s, 'NEXT_GARRISON_SUPPRESSION', '1')).toBeUndefined();
    expect(st(s, 'NEXT_BATTLE_EVENT_BUFF', p.id)).toBeDefined();
  });
  it('trấn thủ rỗng từ trước: giữ hiệu ứng; đổi chủ: hiệu ứng mất', () => {
    const { s: s0, t } = setup(0);
    const s = landOn(s0, t.tileIndex);
    expect(st(s, 'NEXT_GARRISON_SUPPRESSION', '1')).toBeDefined();
    const x = structuredClone(s0);
    own(x, 1, 'p2', 1);
    const y = toTurnOf(x, 'p0');
    expect(st(y, 'NEXT_GARRISON_SUPPRESSION', '1')).toBeUndefined();
  });
});

describe('E35-9. EVT34 Bình An Đình Chiến', () => {
  it('cấm thách đấu gặp mặt (vẫn gặp/giao dịch), EVT18 no-op; tranh lãnh địa vẫn đánh; hết hạn sau N lượt', () => {
    let s = trigger(mk(3, 91), 'EVT34');
    const g = st(s, 'BLOCK_DIRECT_PVP', 'GLOBAL')!;
    expect(g.expiresBeforeTurnSerial).toBe(s.turnSerial + 3);
    // Gặp mặt: có mục tiêu nhưng không thể thách đấu.
    s = finishTurn(s);
    const p = cur(s);
    const other = s.players.find((x) => x.id !== p.id)!;
    other.position = 0;
    let e = landOn(s, 0);
    expect(e.phase).toBe('OPTIONAL_ENCOUNTER');
    expect(encounterTargets(e, by(e, p.id)).every((x) => !x.canChallenge)).toBe(true);
    expect(() => act(e, { type: 'challenge', targetId: other.id })).toThrow();
    // EVT18 rút trong đình chiến: công khai, no-op, về discard, không tiêu lượt giao tranh.
    e = trigger(structuredClone(s), 'EVT18');
    expect(e.lastEvent).toMatchObject({ eventId: 'EVT18' });
    expect(e.lastEvent!.note).toMatch(/Đình Chiến/);
    expect(e.battleUsed).toBe(false);
    expect(e.eventDeck.discardPile).toContain('EVT18');
    // Tranh lãnh địa vẫn diễn ra.
    const w = structuredClone(s);
    const t = own(w, 1, other.id, 1);
    const ww = landOn(w, t.tileIndex);
    expect(ww.lastPvpBattle?.territorySlot).toBe(1);
    // Hết hạn: trước lượt serial s+N.
    let z = s;
    for (let i = 0; i < 3; i++) z = finishTurn(z);
    expect(st(z, 'BLOCK_DIRECT_PVP')).toBeUndefined();
  });
});

describe('E35-10. EVT35 Linh Khí Thịnh Thế', () => {
  it('ô Triệu hồi: 2 ứng viên khác tên, giữ đúng 1; hết hiệu lực thì như cũ', () => {
    let s = trigger(mk(3, 101), 'EVT35');
    expect(st(s, 'SUMMON_EXTRA_CHOICE', 'GLOBAL')).toBeDefined();
    s = finishTurn(s);
    const p = cur(s);
    const n = p.cards.length;
    s = landOn(s, tileOf('summon'));
    expect(s.pending).toMatchObject({ kind: 'summonPick' });
    const opts = (s.pending as { options: string[] }).options;
    expect(opts).toHaveLength(2);
    expect(new Set(opts).size).toBe(2);
    const r = act(s, { type: 'summonChoose', index: 1 });
    expect(by(r, p.id).cards).toHaveLength(n + 1);
    expect(by(r, p.id).cards[n].definitionId).toBe(opts[1]);
    expect(() => act(r, { type: 'summonChoose', index: 0 })).toThrow(); // không cấp lần 2
    // Hết giờ: giữ ứng viên đầu.
    const d = defaultTurnAction(s)!;
    const r2 = applyAction(s, d.playerId, d.action);
    expect(by(r2, p.id).cards).toHaveLength(n + 1);
    // Ứng viên đã hết bản lúc xác nhận -> lấy ứng viên còn hợp lệ, không rút lại.
    const x = structuredClone(s);
    const def = CARD_BY_ID.get(opts[0])!;
    const cap = RULES.maxCopiesPerName[def.rarity];
    RULES.maxCopiesPerName[def.rarity] = 0;
    try {
      const y = act(x, { type: 'summonChoose', index: 0 });
      const got = by(y, p.id).cards[n]?.definitionId;
      if (CARD_BY_ID.get(opts[1])!.rarity === def.rarity) expect(by(y, p.id).cards).toHaveLength(n);
      else expect(got).toBe(opts[1]);
    } finally {
      RULES.maxCopiesPerName[def.rarity] = cap;
    }
    // Không áp dụng ngoài ô Triệu hồi (EVT02 vẫn 1 thẻ).
    const e = trigger(structuredClone(s0Of(s)), 'EVT02');
    expect(e.pending).toBeNull();
  });
});
const s0Of = (s: GameState) => {
  const x = structuredClone(s);
  x.pending = null;
  x.phase = 'TURN_MANAGE';
  return toTurnOf(x, cur(x).id === 'p0' ? 'p1' : 'p0');
};

describe('E35-11. Tích hợp ô: Suối Linh Tuyền, Thần Xã', () => {
  it('Suối Linh Tuyền xóa EVT29/30/32 trên chính mình; giữ toàn cục, lãnh địa, có lợi', () => {
    let s = mk(3, 111);
    const p = cur(s);
    const base = { sourceEventId: 'X', appliedTurnSerial: s.turnSerial };
    applyStatus(s, { ...base, statusKey: 'BLOCK_ROLL_SKILLS', scope: 'PLAYER', targetId: p.id, startsOnOwnTurn: p.turnCount + 1, expiresAfterOwnTurn: p.turnCount + 1 });
    applyStatus(s, { ...base, statusKey: 'BLOCK_TERRITORY_UPGRADE', scope: 'PLAYER', targetId: p.id, expiresAfterOwnTurn: p.turnCount + 1 });
    applyStatus(s, { ...base, statusKey: 'PVP_BOUNTY', scope: 'PLAYER', targetId: p.id, charges: 1, expiresBeforeTurnSerial: 99 });
    applyStatus(s, { ...base, statusKey: 'PVP_BOUNTY', scope: 'PLAYER', targetId: 'p2', charges: 1, expiresBeforeTurnSerial: 99 });
    applyStatus(s, { ...base, statusKey: 'BLOCK_DIRECT_PVP', scope: 'GLOBAL', targetId: 'GLOBAL', expiresBeforeTurnSerial: 99 });
    applyStatus(s, { ...base, statusKey: 'SUMMON_EXTRA_CHOICE', scope: 'GLOBAL', targetId: 'GLOBAL', expiresBeforeTurnSerial: 99 });
    applyStatus(s, { ...base, statusKey: 'NEXT_GARRISON_SUPPRESSION', scope: 'TERRITORY', targetId: '0', charges: 1, ownerId: p.id });
    own(s, 0, p.id, 1);
    applyStatus(s, { ...base, statusKey: 'FUSION_REDUCED_MATERIALS', scope: 'PLAYER', targetId: p.id, charges: 1 });
    applyStatus(s, { ...base, statusKey: 'VAULT_NEXT_RATE', scope: 'PLAYER', targetId: p.id, charges: 1 });
    s = landOn(s, tileOf('spring'));
    const keys = s.statuses.map((x) => `${x.statusKey}@${x.targetId}`).sort();
    expect(keys).toEqual([`BLOCK_DIRECT_PVP@GLOBAL`, `FUSION_REDUCED_MATERIALS@${p.id}`, `NEXT_GARRISON_SUPPRESSION@0`, `PVP_BOUNTY@p2`, `SUMMON_EXTRA_CHOICE@GLOBAL`, `VAULT_NEXT_RATE@${p.id}`].sort());
  });
  it('Thần Xã +1 và EVT06 cùng một trạng thái, không cộng dồn', () => {
    const s = mk(3, 112);
    const p = cur(s);
    applyStatus(s, { statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'SHRINE', scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: 1 });
    applyStatus(s, { statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'EVT06', scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: 1 });
    expect(s.statuses.filter((x) => x.statusKey === 'NEXT_BATTLE_EVENT_BUFF')).toHaveLength(1);
    expect(s.statuses[0].charges).toBe(1);
  });
});

describe('E35-12. Mô phỏng bot 4/6 người với bộ 35 lá', () => {
  for (const n of [4, 6]) {
    it(`${n} bot x 15 trận: kết thúc, không action bị từ chối, bất biến bộ bài/tiền`, () => {
      const drawn = new Set<string>();
      let rejected = 0;
      for (let g = 0; g < 15; g++) {
        let s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `B${i}`, seat: i })), settings: settings(g % 2 ? 'challenge' : 'casual'), seed: 500 + g * 7 + n });
        let steps = 0;
        while (s.phase !== 'GAME_OVER' && steps++ < 20000) {
          const d = defaultTurnAction(s)!;
          const a = botAction(s, d.playerId, d.action);
          try {
            s = applyAction(s, d.playerId, a);
          } catch {
            rejected++;
            s = applyAction(s, d.playerId, d.action);
          }
          if (s.lastEvent) drawn.add(s.lastEvent.eventId);
          const held = s.pending?.kind === 'event' ? 1 : 0;
          expect(s.eventDeck.drawPile.length + s.eventDeck.discardPile.length + held).toBe(35);
          for (const p of s.players) expect(p.coins).toBeGreaterThanOrEqual(0);
        }
        expect(s.phase).toBe('GAME_OVER');
        expect(s.winnerIds?.length ?? 0).toBeGreaterThan(0);
      }
      expect(rejected).toBe(0);
      expect([...drawn].filter((id) => NEW.includes(id)).length).toBeGreaterThanOrEqual(8);
    }, 120000);
  }
});
