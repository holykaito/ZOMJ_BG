import { describe, expect, it } from 'vitest';
import { CARD_DEFINITIONS, EFFECT_REGISTRY, RULES, Rng, drawStartingDefinitions, effectStatus, matchesRegionElement } from '@zomj/game-core';

describe('seed thức thần', () => {
  it('69 mẫu (đợt 14: +10 SR, +4 SSR), id duy nhất, đúng 21 R + 26 SR + 22 SSR, không SP', () => {
    expect(CARD_DEFINITIONS).toHaveLength(69);
    expect(new Set(CARD_DEFINITIONS.map((c) => c.id)).size).toBe(69);
    const by = (r: string) => CARD_DEFINITIONS.filter((c) => c.rarity === r).length;
    expect([by('R'), by('SR'), by('SSR'), by('SP')]).toEqual([21, 26, 22, 0]);
    expect(RULES.rarityWeights.SP).toBe(0);
  });
  it('mọi effectKey có trong registry (implemented hoặc disabled rõ ràng)', () => {
    for (const c of CARD_DEFINITIONS) expect(effectStatus(c.effectKey)).not.toBe('missing');
    expect(Object.keys(EFFECT_REGISTRY).length).toBeGreaterThan(0);
  });
  it('thẻ 2 hệ khớp vùng chỉ tính một lần', () => {
    const dual = CARD_DEFINITIONS.find((c) => c.elements.length === 2);
    if (dual) expect(matchesRegionElement(dual, dual.elements[0])).toBe(true);
  });
  it('tay khởi đầu: 3 thẻ R khác tên', () => {
    for (let s = 1; s < 500; s++) {
      const ids = drawStartingDefinitions(new Rng(s));
      expect(ids).toHaveLength(3);
      expect(new Set(ids).size).toBe(3);
      for (const id of ids) expect(CARD_DEFINITIONS.find((c) => c.id === id)!.rarity).toBe('R');
    }
  });
});
