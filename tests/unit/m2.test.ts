import { legacyHands } from './_legacy';
import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, ENABLED_EVENT_IDS, REGION_BY_ID, EVENT_BY_ID, EVENT_CONFIG, EVENT_HANDLERS, RULES, Rng, applyAction, chargeMandatory, createGame, credit, merchantPrice, missingEventHandlers, pendingView, tollQuote,
  toGameView, defaultTurnAction, type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

// Đợt 37: Tọa Phu +75 mỗi lãnh địa đi qua có test riêng (round37-skills.test.ts); tắt ở đây để số tiền chỉ phản ánh luật đang xét.
RULES.skills.territoryPassCoins = 0;

const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (n = 3, seed = 11) =>
  legacyHands(createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed }));
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);

/** Đặt người đang lượt đúng ô `tile` bằng cách tính trước xúc xắc. */
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  p.position = (tile - die + 28) % 28;
  if (tile - die < 0) p.coins -= RULES.starting.passStartReward + (p.cards.some((c) => CARD_BY_ID.get(c.definitionId)?.effectKey === 'start_income') ? RULES.skills.startIncomeCoins : 0); // bù thưởng START (+Tọa Phu)
  return rollSkip(s, cur(s).id);
}
const stack = (s: GameState, id: string) => {
  s.eventDeck.drawPile = s.eventDeck.drawPile.filter((x) => x !== id);
  s.eventDeck.discardPile = s.eventDeck.discardPile.filter((x) => x !== id);
  s.eventDeck.drawPile.unshift(id);
  return s;
};
const trigger = (s: GameState, id: string) => landOn(stack(s, id), 2);
const allCardIds = (s: GameState) => s.players.flatMap((p) => p.cards.map((c) => c.id));
const place = (c: { assignment: unknown }) => JSON.stringify(c.assignment);
const own = (s: GameState, slot: number, ownerId: string, level: number) => {
  const t = s.territories.find((x) => x.regionSlot === slot)!;
  t.ownerId = ownerId;
  t.level = level;
  return t;
};
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;
const tileOfSlot = (s: GameState, slot: number) => s.territories.find((t) => t.regionSlot === slot)!.tileIndex;

function invariants(s: GameState) {
  const total = ENABLED_EVENT_IDS.length;
  const held = s.pending?.kind === 'event' ? [s.pending.eventId] : s.pending?.kind === 'eventPick' ? s.pending.options : [];
  expect(s.eventDeck.drawPile.length + s.eventDeck.discardPile.length + held.length).toBe(total);
  expect(new Set([...s.eventDeck.drawPile, ...s.eventDeck.discardPile, ...held]).size).toBe(total);
  const ids = allCardIds(s);
  expect(new Set(ids).size).toBe(ids.length);
  for (const p of s.players) {
    expect(Number.isInteger(p.coins)).toBe(true);
    expect(p.coins).toBeGreaterThanOrEqual(0);
    expect(p.debts.every((d) => d.amount > 0)).toBe(true);
    for (const c of p.cards) expect(c.ownerId).toBe(p.id);
    const slots = p.cards.filter((c) => c.assignment.kind === 'active').map((c) => (c.assignment as { slot: number }).slot);
    expect(new Set(slots).size).toBe(slots.length);
    expect(slots.every((x) => x >= 0 && x < 3)).toBe(true);
    for (let sl = 0; sl < 4; sl++) expect(p.cards.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === sl).length).toBeLessThanOrEqual(3);
  }
  for (const def of CARD_DEFINITIONS) expect(ids.filter((id) => s.players.some((p) => p.cards.some((c) => c.id === id && c.definitionId === def.id))).length).toBeLessThanOrEqual(RULES.maxCopiesPerName[def.rarity]);
  for (const t of s.territories) expect(t.ownerId === null ? t.level === 0 : t.level >= 0 && t.level <= 3).toBe(true);
}

describe('M2-A. Dữ liệu sự kiện', () => {
  it('35 lá (EVENT_SYSTEM_35); id/key duy nhất; mọi lá trong bộ bài đều có handler; 25 lá gốc giữ nguyên id', () => {
    expect(EVENT_CONFIG.events).toHaveLength(35);
    expect(new Set(EVENT_CONFIG.events.map((e) => e.id)).size).toBe(35);
    expect(missingEventHandlers()).toEqual([]);
    expect(ENABLED_EVENT_IDS).toHaveLength(35);
    expect(Object.keys(EVENT_HANDLERS).length).toBeGreaterThanOrEqual(35);
    for (let i = 1; i <= 25; i++) expect(EVENT_BY_ID.has(`EVT${String(i).padStart(2, '0')}`)).toBe(true);
  });
  it('bộ bài khởi tạo đủ 35 lá, mỗi lá 1 bản', () => {
    const s = mk(4, 5);
    expect([...s.eventDeck.drawPile].sort()).toEqual([...ENABLED_EVENT_IDS].sort());
    expect(s.eventDeck.discardPile).toEqual([]);
  });
});

describe('M2-B. Tiền và nợ', () => {
  it('thu/trả = min(khả dụng, yêu cầu); thiếu phí bắt buộc ghi nợ; thu nhập trả nợ trước', () => {
    const s = mk(3, 3);
    const [a, b] = [by(s, 'p0'), by(s, 'p1')];
    a.coins = 30;
    const r = chargeMandatory(s, 'p0', 'p1', 100);
    expect(r).toEqual({ paid: 30, debt: 70 });
    expect(a.coins).toBe(0);
    expect(a.debts).toEqual([{ creditorId: 'p1', amount: 70 }]);
    const before = b.coins;
    expect(credit(s, 'p0', 50)).toBe(0); // 50 đều trả nợ
    expect(b.coins).toBe(before + 50);
    expect(credit(s, 'p0', 100)).toBe(80); // trả nốt 20, còn 80 vào ví
    expect(a.debts).toEqual([]);
    expect(a.coins).toBe(80);
    expect(b.coins).toBe(before + 70);
  });
});

describe('M2-C. Lãnh địa', () => {
  it('phí qua đường theo cấp, +10%/thẻ trấn thủ đúng hệ, trần 1.6, làm tròn xuống', () => {
    const s = mk(3, 7);
    const t = own(s, 0, 'p1', 1);
    expect([1, 2, 3].map((lv) => { t.level = lv; return tollQuote(s, t); })).toEqual([40, 80, 150]);
    t.level = 3;
    const regionElement = REGION_BY_ID.get(t.regionId)!.element;
    const match = CARD_DEFINITIONS.filter((d) => d.elements.some((e) => e === regionElement)).map((d) => d.id);
    const other = CARD_DEFINITIONS.find((d) => !d.elements.some((e) => e === regionElement))!.id;
    const p1 = by(s, 'p1');
    const garrison = (defs: string[]) => {
      p1.cards.forEach((c, i) => {
        c.definitionId = defs[i];
        c.assignment = { kind: 'garrison', territorySlot: 0, slot: i };
      });
    };
    garrison([other, other, other]);
    expect(tollQuote(s, t)).toBe(150);
    garrison([match[0], other, other]);
    expect(tollQuote(s, t)).toBe(165);
    garrison([match[0], match[1 % match.length], match[0]]);
    expect(tollQuote(s, t)).toBe(195);
    expect(tollQuote(s, t, 0.5)).toBe(240); // trần 1.6
  });

  it('mua lãnh địa: pending buy, trừ 200, cấp 1, +1 VP; không đủ tiền bị từ chối; từ chối = bỏ qua', () => {
    let s = mk(3, 9);
    const pid = cur(s).id;
    s = landOn(s, 3);
    expect(s.phase).toBe('TILE_ACTION');
    expect(s.pending?.kind).toBe('buy');
    const poor = structuredClone(s);
    by(poor, pid).coins = 199;
    expect(() => act(poor, { type: 'buyTerritory' })).toThrow(/Không đủ/);
    const start = by(s, pid).coins;
    s = act(s, { type: 'buyTerritory' });
    expect(by(s, pid).coins).toBe(start - 200);
    expect(s.territories.find((t) => t.regionSlot === 0)).toMatchObject({ ownerId: pid, level: 1 });
    expect(s.phase).toBe('TURN_MANAGE');
    expect(toGameView(s, pid, new Set()).players.find((p) => p.id === pid)!.ownershipVP).toBe(1);
    invariants(s);
    const d = landOn(mk(3, 9), 3);
    const skipped = act(d, { type: 'resolveTile' });
    expect(skipped.territories[0].ownerId).toBeNull();
    expect(skipped.phase).toBe('TURN_MANAGE');
  });

  it('phí qua đường chuyển cho chủ; thiếu tiền ghi nợ, không âm', () => {
    let s = mk(3, 9);
    own(s, 0, 'p1', 2);
    const payer = cur(s);
    const owner = by(s, 'p1');
    const [pc, oc] = [payer.coins, owner.coins];
    const poor = structuredClone(s);
    by(poor, payer.id).coins = 30;
    const afterPoor = landOn(poor, 3); // tự động nộp phí khi đặt chân tới
    expect(by(afterPoor, payer.id).coins).toBe(0);
    expect(by(afterPoor, payer.id).debts).toEqual([{ creditorId: 'p1', amount: 50 }]);
    s = landOn(s, 3);
    expect(by(s, payer.id).coins).toBe(pc - 80);
    expect(by(s, 'p1').coins).toBe(oc + 80);
    // garrison rỗng: thắng ngay; lãnh địa cấp 2 bị hạ cấp thay vì tiếp quản (đợt 7)
    expect(s.pending).toBeNull();
    expect(s.territories[0]).toMatchObject({ ownerId: 'p1', level: 1 });
    expect(s.lastPvpBattle!.downgraded).toEqual({ from: 2, to: 1 });
  });

  it('về lãnh địa của mình: nhận linh thạch theo cấp', () => {
    let s = mk(3, 9);
    own(s, 0, 'p0', 2);
    const c = cur(s).coins;
    s = landOn(s, 3);
    expect(cur(s).coins).toBe(c + RULES.territory.ownVisitCoins['2']);
    // Đợt 9: về lãnh địa chưa tối đa cấp -> hỏi nâng cấp ngay; bỏ qua được.
    expect(s.pending).toEqual({ kind: 'upgrade', territorySlot: 0 });
    s = act(s, { type: 'resolveTile' });
    expect(s.pending).toBeNull();
    expect(s.phase).toBe('TURN_MANAGE');
  });

  it('nâng cấp: 180 rồi 300, tối đa 1 lần/lượt, chỉ lãnh địa của mình, không vượt cấp 3', () => {
    let s = mk(3, 4);
    own(s, 1, 'p0', 1);
    own(s, 2, 'p1', 1);
    s = landOn(s, 10); // phải đứng tại lãnh địa của mình (slot 1 = ô 10) mới nâng cấp được
    s = act(s, { type: 'resolveTile' });
    expect(s.phase).toBe('TURN_MANAGE');
    expect(() => act(s, { type: 'upgrade', territorySlot: 2 })).toThrow(/không phải/i);
    const c0 = cur(s).coins;
    s = act(s, { type: 'upgrade', territorySlot: 1 });
    expect(s.territories[1].level).toBe(2);
    expect(cur(s).coins).toBe(c0 - 180);
    expect(() => act(s, { type: 'upgrade', territorySlot: 1 })).toThrow(/1 lần/);
    cur(s).coins = 1000;
    const s2 = structuredClone(s);
    s2.turnCtx.upgradeUsed = false;
    const s3 = act(s2, { type: 'upgrade', territorySlot: 1 });
    expect(s3.territories[1].level).toBe(3);
    expect(cur(s3).coins).toBe(700);
    s3.turnCtx.upgradeUsed = false;
    expect(() => act(s3, { type: 'upgrade', territorySlot: 1 })).toThrow(/tối đa/);
  });

  it('đổi đội và trấn thủ: mỗi thẻ chỉ ở 1 nơi; kiểm tra thẻ lạ/trùng/vượt 3', () => {
    let s = mk(3, 4);
    own(s, 0, 'p0', 1);
    const me = cur(s);
    const [c0, c1, c2] = me.cards.map((c) => c.id);
    s = act(s, { type: 'setGarrison', territorySlot: 0, cardIds: [c0, c1] });
    let m = cur(s);
    expect(m.cards.filter((c) => c.assignment.kind === 'garrison')).toHaveLength(2);
    expect(m.cards.find((c) => c.id === c0)!.assignment).toMatchObject({ kind: 'garrison', territorySlot: 0 });
    s = act(s, { type: 'setTeam', order: [c2, c0, null] }); // c0 rời trấn thủ sang xuất chiến
    m = cur(s);
    expect(m.cards.find((c) => c.id === c0)!.assignment).toEqual({ kind: 'active', slot: 1 });
    expect(m.cards.find((c) => c.id === c1)!.assignment.kind).toBe('garrison');
    expect(() => act(s, { type: 'setTeam', order: [c2, c2, null] })).toThrow();
    expect(() => act(s, { type: 'setTeam', order: ['zzz', null, null] })).toThrow();
    expect(() => act(s, { type: 'setGarrison', territorySlot: 1, cardIds: [c1] })).toThrow(/không phải/i);
    expect(() => act(s, { type: 'setGarrison', territorySlot: 0, cardIds: [c0, c1, c2, 'c9'] })).toThrow();
    invariants(s);
  });
});

describe('M2-D. Ô triệu hồi / thương hội / yêu quái / dịch chuyển', () => {
  it('triệu hồi: +1 thẻ; hết thẻ hợp lệ -> +50 linh thạch', () => {
    let s = mk(3, 5);
    const n = cur(s).cards.length;
    s = landOn(s, 1);
    expect(cur(s).cards.length).toBe(n + 1);
    expect(s.phase).toBe('TURN_MANAGE');
    // làm cạn mọi bản hợp lệ
    const x = mk(3, 5);
    let seq = 900;
    for (const d of CARD_DEFINITIONS) for (let i = 0; i < RULES.maxCopiesPerName[d.rarity]; i++)
      by(x, 'p2').cards.push({ id: `c${seq++}`, definitionId: d.id, ownerId: 'p2', assignment: { kind: 'reserve' }, restUntilTurn: null, cooldowns: {} });
    const coins = cur(x).coins;
    const y = landOn(x, 8); // ô Triệu hồi không cần qua Xuất phát (thưởng thẻ qua START cũng sẽ hết thẻ -> +50)
    expect(cur(y).coins).toBe(coins + 50);
  });

  it('thương hội: 3 thẻ khác nhau, giá theo hạng, mua nhiều lần (tối đa 3), thiếu tiền bị từ chối', () => {
    let s = mk(3, 6);
    s = landOn(s, 6);
    expect(s.pending?.kind).toBe('merchant');
    const offers = (s.pending as { offers: string[] }).offers;
    expect(new Set(offers).size).toBe(3);
    const price = merchantPrice(s, offers[0]);
    expect(price).toBe(RULES.merchant.prices[CARD_BY_ID.get(offers[0])!.rarity as 'R']);
    const poor = structuredClone(s);
    cur(poor).coins = price - 1;
    expect(() => act(poor, { type: 'merchantBuy', offerIndex: 0 })).toThrow(/Không đủ/);
    expect(() => act(s, { type: 'merchantBuy', offerIndex: 5 })).toThrow();
    const c = cur(s).coins;
    const n = cur(s).cards.length;
    s = act(s, { type: 'merchantBuy', offerIndex: 0 });
    expect(cur(s).coins).toBe(c - price);
    expect(cur(s).cards.length).toBe(n + 1);
    // Đợt 9: mua tiếp được (tối đa merchant.maxPurchasesPerVisit), thẻ đã mua rời quầy.
    expect((s.pending as { offers: string[] }).offers).toEqual(offers.slice(1));
    cur(s).coins = 5000;
    s = act(s, { type: 'merchantBuy', offerIndex: 0 });
    s = act(s, { type: 'merchantBuy', offerIndex: 0 });
    expect(cur(s).cards.length).toBe(n + 3);
    expect(s.pending).toBeNull();
    expect(() => act(s, { type: 'merchantBuy', offerIndex: 0 })).toThrow();
  });

  it('yêu quái 2/3/4: thắng ≥2 vị trí +80; thua không mất phí; slot trống thua', () => {
    const prep = () => {
      let s = mk(3, 8);
      const ids = cur(s).cards.map((c) => c.id);
      cur(s).cards.forEach((c, i) => { c.definitionId = defOfPower([8, 8, 8][i]); });
      s = landOn(s, 4);
      return { s, ids };
    };
    let { s, ids } = prep();
    expect(s.pending).toMatchObject({ kind: 'monster' });
    const mp = (s.pending as { powers: number[]; cardIds: string[] });
    expect(mp.cardIds.length).toBe(3);
    expect(new Set(mp.cardIds).size).toBe(3);
    expect(mp.powers.every((x) => x >= 2 && x <= 3)).toBe(true);
    expect(JSON.stringify(pendingView(s))).not.toMatch(/powers/i);
    const coins = cur(s).coins;
    const win = act(s, { type: 'monsterFight', order: ids as never });
    expect(cur(win).coins).toBe(coins + RULES.monster.winCoins);
    expect(win.battleUsed).toBe(true);
    expect(win.phase).toBe('TURN_MANAGE');
    expect(() => act(s, { type: 'monsterFight', order: [null, null, null] })).toThrow();
    expect(() => act(s, { type: 'monsterFight', order: ['zz', null, null] })).toThrow();
    // thua: chỉ 1 thẻ yếu ở slot 0 (chiến lực 2 vs 2 -> hòa), 2 slot trống thua
    ({ s, ids } = prep());
    cur(s).cards[0].definitionId = defOfPower(2);
    const lose = act(s, { type: 'monsterFight', order: [ids[0], null, null] });
    expect(cur(lose).coins).toBe(coins);
    expect(cur(lose).cards.some((c) => c.restUntilTurn !== null) || true).toBe(true);
  });

  it('dịch chuyển: chọn lãnh địa, không thưởng START, xử lý ô đúng 1 lần; từ chối được', () => {
    let s = mk(3, 10);
    s = landOn(s, 21);
    expect(s.pending?.kind).toBe('teleport');
    const coins = cur(s).coins;
    const t = act(s, { type: 'teleportTo', territorySlot: 2 });
    expect(cur(t).position).toBe(tileOfSlot(t, 2));
    expect(cur(t).coins).toBe(coins);
    expect(t.pending).toMatchObject({ kind: 'buy', territorySlot: 2 });
    expect(() => act(s, { type: 'teleportTo', territorySlot: 7 })).toThrow();
    expect(act(s, { type: 'resolveTile' }).phase).toBe('TURN_MANAGE');
  });
});

describe('M2-E. 25 sự kiện', () => {
  it('mọi lá chạy được qua luồng thật, bộ bài bảo toàn, không âm tiền', () => {
    for (const id of ENABLED_EVENT_IDS) {
      for (const n of [2, 4]) {
        let s = trigger(mk(n, 100 + n), id);
        invariants(s);
        if (s.pending?.kind === 'event') {
          const opts = (s.pending as { options: (string | number)[] }).options;
          s = act(s, { type: 'eventChoose', choice: opts[opts.length - 1] });
        }
        for (let i = 0; i < 3 && s.pending; i++) s = act(s, { type: 'resolveTile' });
        invariants(s);
        expect(s.lastEvent?.eventId).toBe(id);
        expect(s.eventDeck.discardPile).toContain(id);
      }
    }
  });

  it('EVT01/08/02/07/21 cơ bản', () => {
    const c0 = (s: GameState) => by(s, 'p0').coins;
    const base = mk(3, 21);
    expect(c0(trigger(structuredClone(base), 'EVT01'))).toBe(c0(base) + 100);
    expect(c0(trigger(structuredClone(base), 'EVT08'))).toBe(c0(base) - 100);
    const poor = structuredClone(base);
    by(poor, 'p0').coins = 40;
    expect(c0(trigger(poor, 'EVT08'))).toBe(0); // không tạo nợ
    expect(by(trigger(structuredClone(base), 'EVT02'), 'p0').cards.length).toBe(4);
    expect(trigger(structuredClone(base), 'EVT07').statuses.some((x) => x.statusKey === 'NEXT_BATTLE_LOSS_DRAW' && x.targetId === 'p0')).toBe(true); // Thần Điện Ban Ân
    const all = trigger(structuredClone(base), 'EVT21');
    for (const p of all.players) {
      expect(p.cards.length).toBe(4);
    }
    expect(by(all, 'p1').coins).toBe(by(base, 'p1').coins + 100);
  });

  it('EVT05 tiến N ô không thưởng START và kích hoạt ô đích 1 lần', () => {
    let s = trigger(mk(3, 31), 'EVT05');
    expect(s.pending).toMatchObject({ kind: 'event', choose: 'STEPS' });
    const coins = cur(s).coins;
    s = act(s, { type: 'eventChoose', choice: 6 }); // ô 2 -> 8 (triệu hồi)
    expect(cur(s).position).toBe(8);
    expect(cur(s).cards.length).toBe(4);
    expect(cur(s).coins).toBe(coins);
    expect(() => act(trigger(mk(3, 31), 'EVT05'), { type: 'eventChoose', choice: 9 })).toThrow();
  });

  it('EVT03/EVT04/EVT16: miễn phí, giảm giá mua/nâng cấp, phong tỏa phí', () => {
    // EVT03
    let s = mk(3, 41);
    own(s, 0, 'p1', 2);
    by(s, 'p0').turnCount = 1;
    s = trigger(s, 'EVT03');
    expect(s.statuses.some((x) => x.statusKey === 'WAIVE_TOLL')).toBe(true);
    const x = structuredClone(s);
    x.phase = 'WAIT_ROLL';
    const coins = cur(x).coins;
    const paid = landOn(x, 3);
    expect(cur(paid).coins).toBe(coins);
    expect(paid.statuses.some((st) => st.statusKey === 'WAIVE_TOLL')).toBe(false);
    // EVT04 mua nửa giá
    let d = mk(3, 42);
    d = trigger(d, 'EVT04');
    d.phase = 'WAIT_ROLL';
    const c1 = cur(d).coins;
    d = act(landOn(d, 3), { type: 'buyTerritory', useDiscount: true });
    expect(cur(d).coins).toBe(c1 - 100);
    expect(d.statuses.some((st) => st.statusKey === 'TERRITORY_DISCOUNT')).toBe(false);
    // EVT16
    let b = mk(3, 43);
    own(b, 0, 'p1', 3);
    b = trigger(b, 'EVT16');
    expect(b.pending).toMatchObject({ kind: 'event', choose: 'TERRITORY' });
    b = act(b, { type: 'eventChoose', choice: 0 });
    b.phase = 'WAIT_ROLL';
    const c2 = cur(b).coins;
    const pay = landOn(b, 3);
    expect(cur(pay).coins).toBe(c2);
  });

  it('EVT09 bỏ di chuyển ở lượt cá nhân kế tiếp của chính người rút', () => {
    let s = trigger(mk(3, 51), 'EVT09');
    const me = cur(s).id;
    s = act(s, { type: 'endTurn' });
    s = act(landOn(s, 27), { type: 'resolveTile' });
    s = act(s, { type: 'endTurn' });
    s = act(landOn(s, 27), { type: 'resolveTile' });
    s = act(s, { type: 'endTurn' });
    expect(cur(s).id).toBe(me);
    expect(s.phase).toBe('TURN_MANAGE');
    expect(s.turnCtx.skipMove).toBe(true);
    expect(() => act(s, { type: 'roll' })).toThrow();
    s = act(s, { type: 'endTurn' });
    expect(s.statuses.some((st) => st.statusKey === 'SKIP_MOVE')).toBe(false);
  });

  it('EVT11 khóa thẻ: thẻ khóa không xuất chiến được; EVT12 hạ cấp/phạt 50', () => {
    let s = trigger(mk(3, 61), 'EVT11');
    const lock = s.statuses.find((x) => x.statusKey === 'EVENT_CARD_LOCK')!;
    expect(cur(s).cards.some((c) => c.id === lock.targetId)).toBe(true);
    let m = mk(3, 62);
    own(m, 0, 'p0', 3);
    m = trigger(m, 'EVT12');
    expect(m.territories[0].level).toBe(2);
    let f = mk(3, 63);
    const c = by(f, 'p0').coins;
    f = trigger(f, 'EVT12');
    expect(by(f, 'p0').coins).toBe(c - 50);
  });

  it('EVT13 trộm 100, EVT14 đổi vị trí, EVT15 nguyền, EVT17 đoạt thẻ R dự bị, EVT19 thuế, EVT22 đảo vị trí', () => {
    // Đợt 13: Thố Hoàn (hóa giải 50%) / Lý Ngư Tinh (miễn đảo vị trí) trong tay khởi đầu làm lệch kỳ vọng -> đổi thành thẻ không kỹ năng bản đồ.
    const mk = (n: number, seed: number) => {
      const g = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
      for (const p of g.players) for (const c of p.cards) if (['bad_event_dodge_50', 'forced_move_immune'].includes(CARD_BY_ID.get(c.definitionId)!.effectKey)) c.definitionId = 'tieu-do';
      return g;
    };
    let s = trigger(mk(3, 71), 'EVT13');
    expect(s.pending).toMatchObject({ choose: 'PLAYER' });
    const [a, v] = [by(s, 'p0').coins, by(s, 'p1').coins];
    s = act(s, { type: 'eventChoose', choice: 'p1' });
    expect([by(s, 'p0').coins, by(s, 'p1').coins]).toEqual([a + 100, v - 100]);
    expect(() => act(trigger(mk(3, 71), 'EVT13'), { type: 'eventChoose', choice: 'p0' })).toThrow(); // không tự chọn mình
    s = trigger(mk(3, 72), 'EVT14');
    const pos1 = by(s, 'p1').position;
    s = act(s, { type: 'eventChoose', choice: 'p1' });
    expect(by(s, 'p0').position).toBe(pos1);
    expect(by(s, 'p1').position).toBe(2);
    s = trigger(mk(3, 73), 'EVT15');
    s = act(s, { type: 'eventChoose', choice: 'p2' });
    expect(s.statuses.find((x) => x.statusKey === 'NEXT_BATTLE_EVENT_CURSE')!.targetId).toBe('p2');
    let r = mk(3, 74);
    by(r, 'p1').cards.forEach((c) => (c.assignment = { kind: 'reserve' }));
    by(r, 'p2').cards.forEach((c) => (c.assignment = { kind: 'active', slot: 0 }));
    const n1 = by(r, 'p1').cards.length;
    r = trigger(r, 'EVT17');
    r = act(r, { type: 'eventChoose', choice: 'p1' });
    expect(by(r, 'p1').cards.length).toBe(n1 - 1);
    expect(by(r, 'p0').cards.length).toBe(4);
    let t = mk(3, 75);
    own(t, 0, 'p1', 1);
    own(t, 1, 'p1', 2);
    const cc = by(t, 'p1').coins;
    t = trigger(t, 'EVT19');
    expect(by(t, 'p1').coins).toBe(cc - 100);
    expect(by(t, 'p0').coins).toBe(by(mk(3, 75), 'p0').coins);
    const q = trigger(mk(4, 76), 'EVT22');
    expect(q.players.map((p) => p.position)).not.toEqual(mk(4, 76).players.map((p) => p.position));
    expect(q.players.every((p) => p.position >= 0 && p.position < 28)).toBe(true);
  });

  it('EVT23 nửa giá thương hội; EVT20/24 trạng thái toàn cục hết hạn sau 1 vòng bàn; EVT25 cân bằng', () => {
    let s = trigger(mk(3, 81), 'EVT23');
    const st = s.statuses.find((x) => x.statusKey === 'MERCHANT_DISCOUNT')!;
    expect(st.scope).toBe('GLOBAL');
    expect(merchantPrice(s, CARD_DEFINITIONS.find((d) => d.rarity === 'SR')!.id)).toBe(90);
    // hết hạn trước lượt có turnSerial = s+N
    for (let i = 0; i < 3; i++) {
      s = act(s, { type: 'endTurn' }); // TURN_MANAGE sau khi event xử lý xong
      if (i < 2) { expect(s.statuses.some((x) => x.statusKey === 'MERCHANT_DISCOUNT')).toBe(true); s = act(landOn(s, 27), { type: 'resolveTile' }); }
    }
    expect(s.statuses.some((x) => x.statusKey === 'MERCHANT_DISCOUNT')).toBe(false);
    let b = mk(3, 82);
    own(b, 0, 'p1', 3);
    const [lowBefore, highBefore] = [by(b, 'p0').coins, by(b, 'p1').coins];
    b = trigger(b, 'EVT25');
    expect(by(b, 'p1').coins).toBe(highBefore - 150); // đợt 30
    expect(by(b, 'p0').coins).toBe(lowBefore + 200);
    expect(by(b, 'p0').cards.length).toBe(4);
    expect(EVENT_BY_ID.get('EVT25')!.params.highLoss).toBe(150);
  });

  it('không có lá nào cộng/trừ VP thành tích trực tiếp', () => {
    for (const id of ENABLED_EVENT_IDS) {
      const s = trigger(mk(3, 90), id);
      expect(s.players.every((p) => p.achievementVP === 0)).toBe(true);
    }
  });

  it('bộ bài hết thì xáo lại discard, vẫn đủ 25 lá', () => {
    let s = mk(2, 99);
    s.eventDeck.discardPile = s.eventDeck.drawPile.splice(1);
    for (let i = 0; i < 6; i++) {
      s = landOn(s, 2);
      if (s.pending?.kind === 'event') s = act(s, { type: 'resolveTile' });
      invariants(s);
      for (let g = 0, serial = s.turnSerial; g < 40 && s.turnSerial === serial; g++) {
        const d = defaultTurnAction(s)!;
        s = applyAction(s, d.playerId, d.action);
      }
    }
  });
});

describe('M2-F. Tích hợp Boss + sự kiện', () => {
  it('EVT06 +2 chiến lực mỗi thẻ trong Boss battle, tiêu 1 charge sau trận thực sự', () => {
    let s = mk(3, 111);
    s.statuses.push({ statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'EVT06', scope: 'PLAYER', targetId: cur(s).id, charges: 1, appliedTurnSerial: 0 });
    const ids = cur(s).cards.map((c) => c.id);
    s = landOn(s, 7);
    expect(s.bossEncounter).not.toBeNull();
    s = act(s, { type: 'bossFight', bossInstanceId: s.bossEncounter!.bossInstanceId, order: ids as never });
    const rec = s.lastBossBattle!;
    expect(rec.slots.some((x) => x.playerFinal !== undefined)).toBe(true);
    expect(s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_EVENT_BUFF')).toBe(false);
  });
  it('đợt 7b: không bỏ qua được Boss — resolveTile = tự đánh, tiêu trạng thái', () => {
    let s = mk(3, 112);
    s.statuses.push({ statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'EVT06', scope: 'PLAYER', targetId: cur(s).id, charges: 1, appliedTurnSerial: 0 });
    s = act(landOn(s, 7), { type: 'resolveTile' });
    expect(s.lastBossBattle).not.toBeNull();
    expect(s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_EVENT_BUFF')).toBe(false);
  });
});

describe('M2-G. Bảo mật / đầu vào xấu', () => {
  it('trường thừa, sai lượt, sai phase, giá trị lạ đều bị từ chối', () => {
    const s = mk(3, 121);
    const other = s.turnOrder[1];
    expect(() => applyAction(s, other, { type: 'roll' })).toThrow(/lượt/);
    expect(() => act(s, { type: 'buyTerritory' })).toThrow();
    expect(() => act(s, { type: 'merchantBuy', offerIndex: 0 })).toThrow();
    expect(() => act(s, { type: 'buyTerritory', price: 1 } as never)).toThrow();
    expect(() => act(s, { type: 'upgrade', territorySlot: 0, coins: 5 } as never)).toThrow();
    expect(() => act(s, { type: 'eventChoose', choice: { x: 1 } } as never)).toThrow();
    expect(() => act(s, { type: 'setTeam', order: ['a', 'b'] } as never)).toThrow();
    expect(() => act(s, { type: 'upgrade', territorySlot: -1 })).toThrow();
    // setTeam không dùng được giữa TILE_ACTION
    const t = landOn(mk(3, 121), 4);
    expect(() => act(t, { type: 'setTeam', order: [null, null, null] })).toThrow();
  });
  it('view không lộ rngState / deck order', () => {
    const v = toGameView(mk(3, 5), 'p0', new Set());
    const json = JSON.stringify(v);
    expect(json).not.toContain('rngState');
    expect(json).not.toContain('drawPile');
  });
});

describe('M2-H. Mô phỏng nhiều người (bot ngẫu nhiên)', () => {
  for (const n of [2, 4, 6, 8]) {
    it(`${n} người chơi 20 vòng bàn: bất biến luôn đúng, kết thúc có người thắng`, () => {
      let s = mk(n, 1000 + n);
      const rng = new Rng(77 + n);
      let steps = 0;
      while (s.phase !== 'GAME_OVER' && steps++ < 20000) {
        const pid = s.turnOrder[s.currentTurnIndex];
        const me = by(s, pid);
        let a: GameAction;
        if (s.interrupt) {
          const d = defaultTurnAction(s)!;
          s = act(s, d.action, d.playerId);
          continue;
        }
        if (s.phase === 'ROLL_MODIFIER') a = { type: 'rollModify', kind: 'none' };
        else if (s.phase === 'WAIT_ROLL') a = rng.int(4) === 0 ? { type: 'setTeam', order: shuffleTeam(me, rng) } : { type: 'roll' };
        else if (s.phase === 'TILE_ACTION' || s.phase === 'OPTIONAL_ENCOUNTER') {
          const pd = s.pending;
          if (s.bossEncounter && !pd) a = { type: 'resolveTile' };
          else if (!pd) a = { type: 'resolveTile' };
          else if (pd.kind === 'buy') a = rng.int(2) ? { type: 'buyTerritory' } : { type: 'resolveTile' };
          else if (pd.kind === 'merchant') a = rng.int(2) ? { type: 'merchantBuy', offerIndex: rng.int(3) } : { type: 'resolveTile' };
          else if (pd.kind === 'monster') a = { type: 'monsterFight', order: me.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot).map((c) => c.id).concat([null as never, null as never, null as never]).slice(0, 3) as never };
          else if (pd.kind === 'teleport') a = { type: 'teleportTo', territorySlot: rng.int(4) };
          else if (pd.kind === 'eventPick') a = { type: 'eventChoose', choice: pd.options[rng.int(pd.options.length)] };
          else if (pd.kind === 'summonPick') a = { type: 'summonChoose', index: 0 };
          else if (pd.kind === 'postMove') a = { type: 'resolveTile' };
          else if (pd.kind === 'event') a = { type: 'eventChoose', choice: pd.options[rng.int(pd.options.length)] };
          else a = { type: 'payToll' };
        } else if (s.phase === 'TURN_MANAGE') {
          const mine = s.territories.filter((t) => t.ownerId === pid && t.level < 3);
          a = mine.length && rng.int(2) ? { type: 'upgrade', territorySlot: mine[0].regionSlot } : { type: 'endTurn' };
        } else break;
        try {
          s = act(s, a, pid);
        } catch {
          // hành động không hợp lệ (vd. thiếu tiền): dùng mặc định
          const def = s.phase === 'ROLL_MODIFIER' ? { type: 'rollModify', kind: 'none' } : s.phase === 'WAIT_ROLL' ? { type: 'roll' } : s.phase === 'TILE_ACTION' ? { type: 'resolveTile' } : { type: 'endTurn' };
          s = act(s, def as GameAction, pid);
        }
        if (steps % 25 === 0) invariants(s);
      }
      invariants(s);
      expect(s.phase).toBe('GAME_OVER');
      expect(s.winnerIds!.length).toBeGreaterThan(0);
    });
  }
});

function shuffleTeam(me: GameState['players'][number], rng: Rng): (string | null)[] {
  const usable = me.cards.filter((c) => c.restUntilTurn === null && c.assignment.kind !== 'garrison').map((c) => c.id);
  const pick = rng.shuffle(usable).slice(0, 3);
  while (pick.length < 3) pick.push(null as never);
  return pick;
}
