/** Board 8×8 viền ngoài = 28 ô, index chạy theo chiều kim đồng hồ từ góc trên-trái. */
export const GRID = 8;

export function tileCell(index: number): { row: number; col: number } {
  const side = GRID - 1; // 7
  if (index <= side) return { row: 0, col: index };
  if (index <= side * 2) return { row: index - side, col: side };
  if (index <= side * 3) return { row: side, col: side - (index - side * 2) };
  return { row: side - (index - side * 3), col: 0 };
}

/** Tâm ô theo % của board (để đặt token, animation). */
export function tileCenterPct(index: number) {
  const { row, col } = tileCell(index);
  return { x: ((col + 0.5) / GRID) * 100, y: ((row + 0.5) / GRID) * 100 };
}
