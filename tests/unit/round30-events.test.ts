import { legacyHands } from './_legacy';
import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, applyAction, applyStatus, battleEventEntries, createGame, newCardInstance, regionElements,
  type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt 30: 13 lá sự kiện tăng theo vòng bàn. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (round: number, seed = 11, n = 3) => {
  const s = legacyHands(createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed }));
  s.tableRound = round;
  for (const p of s.players) p.coins = 2000;
  return s;
};
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);
const choose = (s: GameState, choice: string) => act(s, { type: 'eventChoose', choice });
/** Dừng ở ô Sự kiện 13 (không qua Xuất phát) và rút đúng lá `id`. */
function trigger(s: GameState, id: string): GameState {
  s.eventDeck.drawPile = [id, ...s.eventDeck.drawPile.filter((x) => x !== id)];
  cur(s).position = 13 - new Rng(s.rngState).die(RULES.board.diceSides);
  return rollSkip(s, cur(s).id);
}
const give = (s: GameState, pid: string, rarity: string, i = 0) => {
  const c = newCardInstance(s, CARD_DEFINITIONS.filter((d) => d.rarity === rarity)[i].id, pid);
  by(s, pid).cards.push(c);
  return c;
};
const own = (s: GameState, slot: number, ownerId: string, level = 1) => Object.assign(s.territories.find((x) => x.regionSlot === slot)!, { ownerId, level });
const rarityOf = (defId: string) => CARD_BY_ID.get(defId)!.rarity;
const newest = (s: GameState, id: string) => rarityOf(by(s, id).cards.at(-1)!.definitionId);

describe('Đợt 30 — linh thạch theo vòng', () => {
  it.each([[1, 100], [2, 125], [10, 325], [17, 500], [20, 500]])('EVT01/EVT08 vòng %i: %i', (round, n) => {
    expect(cur(trigger(mk(round), 'EVT01')).coins).toBe(2000 + n);
    expect(cur(trigger(mk(round), 'EVT08')).coins).toBe(2000 - n);
  });
  it.each([[1, 100], [10, 235], [20, 300]])('EVT13 vòng %i lấy %i', (round, n) => {
    const s = choose(trigger(mk(round), 'EVT13'), 'p1');
    expect([by(s, 'p0').coins, by(s, 'p1').coins]).toEqual([2000 + n, 2000 - n]);
  });
  it.each([[1, 50], [10, 140], [16, 200], [20, 200]])('EVT19 vòng %i: %i mỗi lãnh địa', (round, n) => {
    const s = mk(round);
    own(s, 0, 'p1');
    own(s, 1, 'p1', 3);
    own(s, 2, 'p2');
    const r = trigger(s, 'EVT19');
    expect(r.players.map((p) => p.coins)).toEqual([2000, 2000 - 2 * n, 2000 - n]);
  });
  it('không đủ linh thạch thì mất hết số đang có, không ghi nợ', () => {
    const s = mk(20);
    cur(s).coins = 120;
    const r = trigger(s, 'EVT08');
    expect(cur(r).coins).toBe(0);
    expect(cur(r).debts ?? []).toEqual([]);
  });
  it('EVT32: tiền truy nã chốt theo vòng ra lệnh; lệnh yếu hơn không ghi đè', () => {
    const s = choose(trigger(mk(9), 'EVT32'), 'p1');
    const b = s.statuses.find((x) => x.statusKey === 'PVP_BOUNTY')!;
    expect(b.amount).toBe(350);
    expect(choose(trigger(mk(20), 'EVT32'), 'p1').statuses.find((x) => x.statusKey === 'PVP_BOUNTY')!.amount).toBe(500);
  });
});

describe('Đợt 30 — độ hiếm theo vòng', () => {
  it.each([[9, 'SR'], [10, 'SSR']])('EVT02 vòng %i: %s', (round, r) => expect(newest(trigger(mk(round), 'EVT02'), 'p0')).toBe(r));
  it('EVT02 hết SSR thì hạ xuống SR', () => {
    const cap = RULES.maxCopiesPerName.SSR;
    RULES.maxCopiesPerName.SSR = 0;
    try {
      expect(newest(trigger(mk(12), 'EVT02'), 'p0')).toBe('SR');
    } finally {
      RULES.maxCopiesPerName.SSR = cap;
    }
  });
  it.each([[6, 'R'], [7, 'SR'], [13, 'SR'], [14, 'SSR']])('EVT21 vòng %i: %s cho mọi người', (round, r) => {
    const s = trigger(mk(round), 'EVT21');
    expect(s.players.map((p) => newest(s, p.id))).toEqual([r, r, r]);
    expect(s.players.map((p) => p.coins)).toEqual([2100, 2100, 2100]);
  });
  it.each([[1, 200, 150, 'SR'], [10, 380, 285, 'SSR'], [20, 500, 400, 'SSR']])('EVT25 vòng %i: +%i / -%i, %s', (round, gain, loss, r) => {
    const s = mk(round);
    own(s, 0, 'p1', 3);
    const e = trigger(s, 'EVT25');
    expect(e.players.map((p) => p.coins)).toEqual([2000 + gain, 2000 - loss, 2000 + gain]);
    expect(newest(e, 'p0')).toBe(r);
  });
  it('EVT17: SR từ vòng 7, SSR từ vòng 14; chưa tới mốc thì không có mục tiêu', () => {
    const only = (round: number, rarity: string) => {
      const s = mk(round);
      const c = give(s, 'p1', rarity);
      return { s: trigger(s, 'EVT17'), id: c.id };
    };
    expect([only(6, 'SR').s.pending, only(13, 'SSR').s.pending]).toEqual([null, null]);
    for (const [round, r] of [[7, 'SR'], [14, 'SSR'], [14, 'SR'], [14, 'R']] as const) {
      const { s, id } = only(round, r);
      expect(by(choose(s, 'p1'), 'p0').cards.some((c) => c.id === id && c.ownerId === 'p0')).toBe(true);
    }
  });
  it.each([[1, 0.02, 0.11], [10, 0.2, 0.4]])('EVT27 vòng %i: tỉ lệ SSR trong khoảng %d-%d, luôn đúng hệ đã chọn', (round, lo, hi) => {
    let ssr = 0, all = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const s = trigger(mk(round, seed), 'EVT27');
      const el = regionElements(s).find((e) => ['SR', 'SSR'].every((r) => CARD_DEFINITIONS.some((d) => d.rarity === r && (d.elements as string[]).includes(e))));
      if (!el) continue;
      const got = CARD_BY_ID.get(by(choose(s, el), 'p0').cards.at(-1)!.definitionId)!;
      expect(got.elements as string[]).toContain(el);
      all++;
      if (got.rarity === 'SSR') ssr++;
    }
    expect(all).toBeGreaterThan(200);
    expect(ssr / all).toBeGreaterThan(lo);
    expect(ssr / all).toBeLessThan(hi);
  });
  it('EVT31: đổi được SSR lấy SSR', () => {
    const s = mk(1);
    const [mine, theirs] = [give(s, 'p0', 'SSR', 0), give(s, 'p1', 'SSR', 1)];
    const r = choose(trigger(s, 'EVT31'), `p1:${mine.id}`);
    expect(by(r, 'p0').cards.some((c) => c.id === theirs.id)).toBe(true);
    expect(by(r, 'p1').cards.some((c) => c.id === mine.id)).toBe(true);
  });
});

describe('Đợt 30 — chiến lực trận kế tiếp', () => {
  const amounts = (s: GameState) => battleEventEntries(s, 'p0', [true, false, true]).map((x) => [x.effectKey, x.targetSlot, x.amount]);
  it('EVT06 +2, EVT10 -2 cho từng thẻ có mặt', () => {
    expect(amounts(trigger(mk(1), 'EVT06'))).toEqual([['EVT06', 0, 2], ['EVT06', 2, 2]]);
    expect(amounts(trigger(mk(1), 'EVT10'))).toEqual([['EVT10', 0, -2], ['EVT10', 2, -2]]);
  });
  it('Thần Xã vẫn +1; có cả hai thì giữ +2, thứ tự nào cũng vậy; suy kiệt và nguyền không cộng dồn', () => {
    const base = { scope: 'PLAYER', targetId: 'p0', charges: 1, appliedTurnSerial: 1 } as const;
    const buff = (s: GameState, src: string, amount: number) => applyStatus(s, { ...base, statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: src, amount });
    const a = mk(1), b = mk(1), c = mk(1);
    buff(a, 'SHRINE', 1);
    expect(amounts(a)[0][2]).toBe(1);
    buff(a, 'EVT06', 2);
    buff(b, 'EVT06', 2);
    buff(b, 'SHRINE', 1);
    expect([amounts(a)[0][2], amounts(b)[0][2]]).toEqual([2, 2]);
    applyStatus(c, { ...base, statusKey: 'NEXT_BATTLE_EVENT_WEAKEN', sourceEventId: 'EVT10', amount: -2 });
    applyStatus(c, { ...base, statusKey: 'NEXT_BATTLE_EVENT_CURSE', sourceEventId: 'EVT15', amount: -2 });
    expect(amounts(c)).toEqual([['EVT15', 0, -2], ['EVT15', 2, -2]]);
  });
});
