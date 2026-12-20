import { RULES } from './config';
import { merchantPrice } from './interactions';
import { encounterTargets } from './pvp';
import type { GameAction } from './engine';
import type { GameState } from './types';

/**
 * Chính sách bot (server-side): chỉ chọn trong các hành động HỢP LỆ theo engine, không có đặc quyền.
 * Nhận hành động mặc định của engine (`def`) và thay bằng lựa chọn tốt hơn một chút nếu có (mua đất, mua thẻ, nâng cấp, thách đấu).
 * Trả về `def.action` nếu không có gì tốt hơn. Người gọi phải bắt lỗi và dùng `def.action` khi hành động bị engine từ chối.
 */
export function botAction(state: GameState, playerId: string, def: GameAction): GameAction {
  if (state.interrupt) return def;
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return def;
  const pd = state.pending;
  if (state.phase === 'TILE_ACTION' || state.phase === 'OPTIONAL_ENCOUNTER') {
    if (pd?.kind === 'buy' && p.coins >= RULES.territory.purchasePrice + 150) return { type: 'buyTerritory' };
    if (pd?.kind === 'upgrade') {
      const t = state.territories.find((x) => x.regionSlot === pd.territorySlot);
      if (t && p.coins >= RULES.territory.upgradeCosts[String(t.level + 1)] + 250) return { type: 'upgrade', territorySlot: pd.territorySlot };
    }
    if (pd?.kind === 'merchant' && !pd.bought) {
      let best = -1;
      let bestPrice = Infinity;
      pd.offers.forEach((id, i) => {
        const price = merchantPrice(state, id);
        if (price + 200 <= p.coins && price < bestPrice) { best = i; bestPrice = price; }
      });
      if (best >= 0) return { type: 'merchantBuy', offerIndex: best };
    }
  }
  if (state.phase === 'OPTIONAL_ENCOUNTER' && !state.battleUsed) {
    const t = encounterTargets(state, p).find((x) => x.canChallenge);
    if (t && state.version % 3 === 0) return { type: 'challenge', targetId: t.id };
  }
  if (state.phase === 'TURN_MANAGE' && !state.turnCtx.upgradeUsed) {
    const mine = state.territories.filter((t) => t.ownerId === p.id && t.level < 3 && t.tileIndex === p.position).sort((a, b) => a.level - b.level)[0];
    if (mine && p.coins >= RULES.territory.upgradeCosts[String(mine.level + 1)] + 250) return { type: 'upgrade', territorySlot: mine.regionSlot };
  }
  return def;
}
