import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, Rng, createGame, merchantOffers, pickDefinition, rarityWeightsAt, type RoomSettings } from '@zomj/game-core';

const settings: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: true, manualRegionIds: null };
const share = (round: number, bonus?: { SR: number; SSR: number }) => {
  const w = rarityWeightsAt(round, bonus);
  return w.SSR / (w.R + w.SR + w.SSR);
};

describe('Đợt 31 — ít SSR ở các vòng đầu', () => {
  it('trọng số theo vòng: giảm tới hết vòng 9, từ vòng 10 như cũ', () => {
    expect([1, 3, 4, 6, 7, 9].map((r) => rarityWeightsAt(r).SSR)).toEqual([2, 2, 6, 7, 11, 13]);
    expect(rarityWeightsAt(10)).toEqual({ R: 60, SR: 42, SSR: 18 });
    expect(rarityWeightsAt(20)).toEqual({ R: 60, SR: 50, SSR: 23 });
  });
  it('tỉ lệ SSR không giảm đáng kể (chỉ lệch do làm tròn) khi vòng tăng, kể cả có Thanh Oa Từ Khí', () => {
    for (const b of [undefined, { SR: 15, SSR: 10 }]) for (let r = 2; r <= 20; r++) expect(share(r, b)).toBeGreaterThanOrEqual(share(r - 1, b) - 0.003);
  });
  it('rút thật: triệu hồi và Thương hội ở vòng 1 khoảng 2% SSR', () => {
    const s = createGame({ players: [0, 1].map((i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed: 5 });
    s.tableRound = 1;
    const rng = new Rng(11);
    const isSsr = (id: string) => CARD_BY_ID.get(id)!.rarity === 'SSR';
    let summon = 0, shop = 0;
    for (let i = 0; i < 6000; i++) {
      if (isSsr(pickDefinition(s, rng)!.id)) summon++;
      shop += merchantOffers(s, rng).filter(isSsr).length;
    }
    for (const x of [summon / 6000, shop / 18000]) { expect(x).toBeGreaterThan(0.012); expect(x).toBeLessThan(0.032); }
  });
});
