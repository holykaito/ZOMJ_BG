import { applyAction, defaultTurnAction, type GameState } from '@zomj/game-core';

/** Đợt 8c: người bị ép đánh Boss tự xếp đội; test dùng hành động mặc định (hết giờ) cho từng người. */
export function settleRaid(s: GameState): GameState {
  let w = s;
  for (let i = 0; i < 10 && w.interrupt?.kind === 'bossRaid'; i++) {
    const d = defaultTurnAction(w)!;
    w = applyAction(w, d.playerId, d.action);
  }
  return w;
}
