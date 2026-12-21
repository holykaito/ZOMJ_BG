import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, CARD_DEFINITIONS, EFFECT_REGISTRY, effectStatus } from '@zomj/game-core';

describe('Diêm Ma & Truy Nguyệt Thần (điều chỉnh 2026-12-19)', () => {
  it('Diêm Ma: SSR, Ám, 5 chiến lực, vai trò Phong Ấn + Khống chế, key mới', () => {
    const c = CARD_BY_ID.get('diem-ma')!;
    expect([c.rarity, c.elements, c.basePower]).toEqual(['SSR', ['Ám'], 5]);
    expect(c.roles).toEqual(['Phong Ấn', 'Khống chế']);
    expect(c.effectKey).toBe('seal_weaken_adjacent_2');
    expect(c.effectText).not.toMatch(/sự kiện|xem 3/i);
  });
  it('Truy Nguyệt Thần: SR, Quang, 4 chiến lực, vai trò Kinh tế + Trộm cắp, key mới', () => {
    const c = CARD_BY_ID.get('truy-nguyet-than')!;
    expect([c.rarity, c.elements, c.basePower]).toEqual(['SR', ['Quang'], 4]);
    expect(c.roles).toEqual(['Kinh tế', 'Trộm cắp']);
    expect(c.effectKey).toBe('dice_face_coins'); // đợt 9 (2026-12-20)
    expect(c.effectText).not.toMatch(/PvP|40/);
  });
  it('registry có key mới, không còn key cũ; đợt 14b: 69 thẻ và mọi key có trong registry', () => {
    expect(effectStatus('seal_weaken_adjacent_2')).toBe('implemented'); expect(effectStatus('dice_face_coins')).toBe('implemented');
    for (const k of ['seal_event_choose_3', 'pvp_steal_40', 'encounter_steal_30']) expect(EFFECT_REGISTRY[k]).toBeUndefined();
    expect(CARD_DEFINITIONS).toHaveLength(69);
    for (const c of CARD_DEFINITIONS) expect(effectStatus(c.effectKey)).not.toBe('missing');
  });
  it('không thẻ nào khác bị đổi: đợt 14b: 21 R + 26 SR + 22 SSR, id duy nhất', () => {
    const n = (r: string) => CARD_DEFINITIONS.filter((c) => c.rarity === r).length;
    expect([n('R'), n('SR'), n('SSR')]).toEqual([21, 26, 22]);
    expect(new Set(CARD_DEFINITIONS.map((c) => c.id)).size).toBe(69);
  });
});
