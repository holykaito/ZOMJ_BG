import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, CARD_DEFINITIONS, REGIONS, REGION_BY_ID, elementsOfRegion, regionBonusOf, regionsFavoring, resolveSkills, sharesRegionElement, type SSide } from '@zomj/game-core';

const side = (ids: (string | null)[]): SSide => ({
  units: ids.map((id, i) => (id ? { cardId: `${id}${i}`, defId: id, key: 'none', base: 4, runtime: 0, elements: CARD_BY_ID.get(id)!.elements as string[] } : null)),
  role: 'ATTACK',
  targets: {},
});
const fight = (regionId: string, a: (string | null)[], b: (string | null)[]) =>
  resolveSkills([side(a), side(b)], { regionId, regionFavored: REGION_BY_ID.get(regionId)!.favored, disableGuardBonus: false });

describe('Đợt 34 — lãnh địa cộng chiến lực cho thức thần riêng', () => {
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
  it('không xét hệ: khác hệ mà có tên thì +2, cùng hệ mà không có tên thì 0', () => {
    const dgs = REGION_BY_ID.get('dai-giang-son')!;
    expect(sharesRegionElement(CARD_BY_ID.get('giac')!, dgs)).toBe(false);
    expect(regionBonusOf(dgs, 'giac')).toBe(2);
    expect(sharesRegionElement(CARD_BY_ID.get('bat-tri-hoa')!, dgs)).toBe(true);
    expect(regionBonusOf(dgs, 'bat-tri-hoa')).toBe(0);
  });
  it('không cộng dồn: vừa có tên vừa cùng hệ, hay nhiều thẻ cùng danh sách, mỗi thẻ vẫn đúng +2; áp dụng cả hai bên', () => {
    const r = fight('dai-giang-son', ['ty-moc-dong-tu', 'giac', 'son-dong'], ['quy-nu-hong-diep', 'bat-tri-hoa', null]);
    expect(r.region).toEqual([[2, 2, 2], [2, 0, 0]]);
    expect(r.finals).toEqual([[6, 6, 6], [6, 4, 0]]);
  });
  it('Tuyết Nữ được cộng ở cả Hắc Dạ Sơn và Tuyết Vực', () => {
    expect(regionsFavoring('tuyet-nu').map((r) => r.id).sort()).toEqual(['hac-da-son', 'tuyet-vuc']);
  });
  it('Nhật Luân Thành có hai hệ Kim và Quang', () => {
    const r = REGION_BY_ID.get('nhat-luan-thanh')!;
    expect(elementsOfRegion(r)).toEqual(['Kim', 'Quang']);
    expect(sharesRegionElement(CARD_BY_ID.get('thien-chieu')!, r)).toBe(true);
    expect(sharesRegionElement(CARD_BY_ID.get('yeu-dao-co')!, r)).toBe(true);
  });
});
