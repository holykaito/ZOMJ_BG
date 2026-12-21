import { CARD_DEFINITIONS, type GameState } from '@zomj/game-core';

/**
 * Đợt 13: 10 thức thần mới (đều R) có kỹ năng bản đồ (giữ chân, trộm khi đi qua, hóa giải sự kiện, +1 bước...)
 * có thể xuất hiện trong tay khởi đầu và làm lệch các test cơ chế cũ viết cho bộ 45 thẻ.
 * Thay các thẻ mới trong tay khởi đầu bằng thẻ R cũ chưa có trong tay (tất định). Chỉ dùng trong test cơ chế cũ.
 */
const NEW_IDS = new Set(CARD_DEFINITIONS.slice(45).map((d) => d.id));
const OLD_R = CARD_DEFINITIONS.slice(0, 45).filter((d) => d.rarity === 'R').map((d) => d.id);
export function legacyHands(s: GameState): GameState {
  for (const p of s.players) {
    const have = new Set(p.cards.map((c) => c.definitionId));
    for (const c of p.cards) {
      if (!NEW_IDS.has(c.definitionId)) continue;
      const pick = OLD_R.find((id) => !have.has(id))!;
      have.add(pick);
      c.definitionId = pick;
    }
  }
  return s;
}
