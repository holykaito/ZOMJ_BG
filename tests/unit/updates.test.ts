import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, EVENT_BY_ID } from '@zomj/game-core';
import { UPDATES } from '../../apps/client/src/features/updates/changelog';

describe('Thông tin cập nhật', () => {
  it('đợt gần nhất: thẻ có thật, không trùng, có nội dung, chiến lực khớp dữ liệu', () => {
    const { cards, events } = UPDATES[0];
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    for (const e of events) expect(EVENT_BY_ID.has(e.id), e.id).toBe(true);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const c of cards) {
      const def = CARD_BY_ID.get(c.id);
      expect(def, c.id).toBeDefined();
      expect(!!(c.power || c.skill), c.id).toBe(true);
      if (c.power) expect(c.power[1], c.id).toBe(def!.basePower);
    }
  });
});
