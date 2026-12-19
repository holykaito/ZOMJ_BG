import { applyAction, type GameState } from '@zomj/game-core';

/**
 * Gieo xúc xắc và bỏ qua lựa chọn modifier (nếu có thẻ kỹ năng xúc xắc).
 * Mặc định gỡ thức thần thưởng khi qua Xuất phát (đợt 5) để các test cũ giữ số thẻ ban đầu; keepStartCard=true để giữ.
 */
export function rollSkip(s: GameState, pid: string, keepStartCard = false): GameState {
  const before = s.players.find((p) => p.id === pid)!.cards.length;
  let r = applyAction(s, pid, { type: 'roll' });
  if (r.phase === 'ROLL_MODIFIER') r = applyAction(r, pid, { type: 'rollModify', kind: 'none' });
  if (!keepStartCard && r.lastRoll?.passedStart) {
    const p = r.players.find((x) => x.id === pid)!;
    if (p.cards.length > before) p.cards.splice(before, 1);
  }
  return r;
}
