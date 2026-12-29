import { REGION_BY_ID, regionBonusOf, type CardView, type GameView } from '@zomj/game-core';

/** Nhãn "đang được dùng ở đâu" của một thức thần (chỉ hiển thị; không đổi luật chọn). */
export function cardUsage(game: GameView, c: CardView): string | undefined {
  if (c.restUntilTurn !== null) return undefined;
  if (c.assignment.kind === 'active') return `Xuất chiến ${c.assignment.slot + 1}`;
  if (c.assignment.kind === 'garrison') {
    const slot = c.assignment.territorySlot;
    const t = game.territories.find((x) => x.regionSlot === slot);
    return `Trấn thủ ${t ? REGION_BY_ID.get(t.regionId)?.name ?? `vùng ${slot + 1}` : `vùng ${slot + 1}`}`;
  }
  return undefined;
}

/** Đợt 34: chiến lực lãnh địa cộng cho thẻ (0 nếu không thuộc danh sách hoặc đang có Thiên Địa Dị Biến). */
export const territoryBonus = (game: GameView, regionId: string | undefined, definitionId: string): number =>
  !regionId || game.statuses.some((s) => s.statusKey === 'DISABLE_REGION_BONUS') ? 0 : regionBonusOf(REGION_BY_ID.get(regionId), definitionId);

/** Đợt 7c: thông tin nơi dùng có phân loại để hiện băng nhãn rõ trên thẻ (xuất chiến đỏ / trấn thủ xanh). */
export interface UsageInfo {
  kind: 'active' | 'garrison';
  title: string;
  detail: string;
}
export function cardUsageInfo(game: GameView, c: CardView): UsageInfo | undefined {
  if (c.assignment.kind === 'active') return { kind: 'active', title: 'Xuất chiến', detail: `Vị trí ${c.assignment.slot + 1}` };
  if (c.assignment.kind === 'garrison') {
    const slot = c.assignment.territorySlot;
    const t = game.territories.find((x) => x.regionSlot === slot);
    return { kind: 'garrison', title: 'Trấn thủ', detail: t ? REGION_BY_ID.get(t.regionId)?.name ?? `Vùng ${slot + 1}` : `Vùng ${slot + 1}` };
  }
  return undefined;
}
