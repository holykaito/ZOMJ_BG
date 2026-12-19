import { REGION_BY_ID, type CardView, type GameView } from '@zomj/game-core';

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
