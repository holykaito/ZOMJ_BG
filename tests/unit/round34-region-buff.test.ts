import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, CARD_DEFINITIONS, REGIONS, REGION_BY_ID, boostedIn, elementsOfRegion, regionBonusOf, regionsBoosting, resolveSkills, sharesRegionElement, type SSide } from '@zomj/game-core';

const side = (ids: (string | null)[]): SSide => ({
  units: ids.map((id, i) => (id ? { cardId: `${id}${i}`, defId: id, key: 'none', base: 4, runtime: 0, elements: CARD_BY_ID.get(id)!.elements as string[] } : null)),
  role: 'ATTACK',
  targets: {},
});
const fight = (regionId: string, a: (string | null)[], b: (string | null)[]) =>
  resolveSkills([side(a), side(b)], { regionId, regionBoosted: boostedIn(REGION_BY_ID.get(regionId)!), disableGuardBonus: false });

describe('Đợt 34 — lãnh địa cộng chiến lực cho thẻ cùng hệ hoặc có tên', () => {
  it('danh sách: id có thật, không trùng; tên chờ thẻ thì chưa có trong dữ liệu', () => {
    const names = new Set(CARD_DEFINITIONS.map((d) => d.displayName));
    for (const r of REGIONS) {
      expect(r.favored.length, r.name).toBeGreaterThan(0);
      expect(new Set(r.favored).size, r.name).toBe(r.favored.length);
      for (const id of r.favored) expect(CARD_BY_ID.has(id), `${r.name}: ${id}`).toBe(true);
      // Thêm thẻ mới có tên ở đây thì phải chuyển id sang `favored`.
      for (const n of r.favoredPlanned) expect(names.has(n), `${r.name}: ${n} đã có thẻ`).toBe(false);
    }
  });
  it('cùng hệ thì +2; khác hệ mà có tên thì +2; không có cả hai thì 0', () => {
    const dgs = REGION_BY_ID.get('dai-giang-son')!;
    expect(sharesRegionElement(CARD_BY_ID.get('giac')!, dgs)).toBe(false);
    expect(regionBonusOf(dgs, 'giac')).toBe(2);
    expect(sharesRegionElement(CARD_BY_ID.get('bat-tri-hoa')!, dgs)).toBe(true);
    expect(dgs.favored).not.toContain('bat-tri-hoa');
    expect(regionBonusOf(dgs, 'bat-tri-hoa')).toBe(2);
    expect(regionBonusOf(dgs, 'tuyet-nu')).toBe(0);
  });
  it('không cộng dồn: vừa có tên vừa cùng hệ, hay nhiều thẻ cùng danh sách, mỗi thẻ vẫn đúng +2; áp dụng cả hai bên', () => {
    const r = fight('dai-giang-son', ['ty-moc-dong-tu', 'giac', 'son-dong'], ['quy-nu-hong-diep', 'tuyet-nu', 'bat-tri-hoa']);
    expect(r.region).toEqual([[2, 2, 2], [2, 0, 2]]);
    expect(r.finals).toEqual([[6, 6, 6], [6, 4, 6]]);
  });
  it('Tuyết Nữ được cộng ở cả Hắc Dạ Sơn và Tuyết Vực', () => {
    expect(regionsBoosting('tuyet-nu').map((r) => r.id).sort()).toEqual(['hac-da-son', 'tuyet-vuc']);
  });
  it('Nhật Luân Thành có hai hệ Kim và Quang', () => {
    const r = REGION_BY_ID.get('nhat-luan-thanh')!;
    expect(elementsOfRegion(r)).toEqual(['Kim', 'Quang']);
    expect(regionBonusOf(r, 'thien-chieu')).toBe(2);
    expect(regionBonusOf(r, 'yeu-dao-co')).toBe(2);
  });
});
