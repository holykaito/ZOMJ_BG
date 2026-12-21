import { CARD_BY_ID, RULES } from './config';
import { fusionNeed, isStuck, tradableCard } from './specialtiles';
import { upgradeBlocked } from './economy';
import { merchantPrice } from './interactions';
import { encounterTargets } from './pvp';
import { puppetTargets } from './mapskills';
import type { GameAction } from './engine';
import type { GameState, PlayerState } from './types';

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
  const ST = RULES.specialTiles;
  // Đợt 10: kẹt ở Khe Nứt -> trả phí thoát nếu dư dả, còn lại thử vận may gieo 1/6.
  if (state.phase === 'WAIT_ROLL' && isStuck(state, p) && p.coins >= ST.rift.escapeCost + 300) return { type: 'riftPay' };
  // Đợt 13: Cổ Lung Hỏa — luôn tiến thêm 1 ô tới ô Triệu hồi khi được.
  if (state.phase === 'ROLL_MODIFIER' && state.rollCtx) {
    const o = state.rollCtx.options.find((x) => x.kind === 'delta' && CARD_BY_ID.get(p.cards.find((c) => c.id === x.cardId)?.definitionId ?? '')?.effectKey === 'summon_step_1');
    if (o) return { type: 'rollModify', kind: 'delta', cardId: o.cardId, delta: o.delta };
  }
  // Đợt 14: Khôi Lỗi Sư — trước khi gieo, đẩy lùi 1 ô người có nhiều VP nhất trong phạm vi.
  if (state.phase === 'WAIT_ROLL' && !state.interrupt) {
    const pt = puppetTargets(state, p);
    if (pt) {
      const vp = (id: string) => {
        const q = state.players.find((x) => x.id === id)!;
        return q.achievementVP + state.territories.filter((t) => t.ownerId === id).reduce((a, t) => a + t.level, 0);
      };
      const t = pt.targets.slice().sort((a, b) => vp(b.id) - vp(a.id))[0];
      return { type: 'puppetMove', targetId: t.id, dir: -1 };
    }
  }
  if (state.phase === 'TILE_ACTION') {
    if (pd?.kind === 'fusion') {
      const ids = botFusionPick(state, p);
      if (ids) return { type: 'fuse', cardIds: ids };
    }
    if (pd?.kind === 'exchange') {
      // Đổi thẻ dự bị yếu nhất nếu nó yếu hơn hẳn mức trung bình cùng độ hiếm.
      const weak = p.cards.filter((c) => c.assignment.kind === 'reserve' && tradableCard(state, c)).map((c) => ({ c, d: CARD_BY_ID.get(c.definitionId)! })).sort((a, b) => a.d.basePower - b.d.basePower)[0];
      const best = weak ? Math.max(...[...CARD_BY_ID.values()].filter((d) => d.rarity === weak.d.rarity).map((d) => d.basePower)) : 0;
      if (weak && weak.d.basePower <= best - 2) return { type: 'exchangeCard', cardId: weak.c.id };
    }
    if (pd?.kind === 'vault') {
      const amt = ST.vault.amounts.filter((a) => p.coins - a >= 400).sort((a, b) => b - a)[0];
      if (amt) return { type: 'vaultDeposit', amount: amt };
    }
  }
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
  if (state.phase === 'TURN_MANAGE' && !state.turnCtx.upgradeUsed && !upgradeBlocked(state, p.id)) {
    const mine = state.territories.filter((t) => t.ownerId === p.id && t.level < 3 && t.tileIndex === p.position).sort((a, b) => a.level - b.level)[0];
    if (mine && p.coins >= RULES.territory.upgradeCosts[String(mine.level + 1)] + 250) return { type: 'upgrade', territorySlot: mine.regionSlot };
  }
  return def;
}

/** Bot dung hợp: ưu tiên thẻ DỰ BỊ yếu nhất cùng độ hiếm (R trước), giữ đủ số thẻ tối thiểu. */
function botFusionPick(state: GameState, p: PlayerState): string[] | null {
  for (const r of ['R', 'SR'] as const) {
    const need = fusionNeed(state, p, r); // EVT26: phiếu giảm nguyên liệu
    if (p.cards.length - need + 1 < RULES.merchant.minCardsAfterSell) continue;
    const pool = p.cards.filter((c) => c.assignment.kind === 'reserve' && tradableCard(state, c) && CARD_BY_ID.get(c.definitionId)!.rarity === r).sort((a, b) => CARD_BY_ID.get(a.definitionId)!.basePower - CARD_BY_ID.get(b.definitionId)!.basePower);
    if (pool.length >= need) return pool.slice(0, need).map((c) => c.id);
  }
  return null;
}
