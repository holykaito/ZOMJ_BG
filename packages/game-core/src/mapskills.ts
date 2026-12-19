import { CARD_BY_ID, RULES } from './config';
import { credit, isUsable, territoryOf, findStatus } from './economy';
import type { CardInstance, DiceOption, GameState, PlayerState } from './types';

/** Kỹ năng trên bản đồ (xúc xắc, giảm giá, thương hội, trộm gặp mặt...). Mọi số đọc từ bảng typed, không từ effectText. */

const keyOf = (c: CardInstance) => CARD_BY_ID.get(c.definitionId)!.effectKey;

/** Thẻ xuất chiến hợp lệ (không nghỉ/khóa) có effectKey. */
export const activeSkillCards = (state: GameState, p: PlayerState, key: string) => p.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c) && keyOf(c) === key);

export const COOLDOWNS: Record<string, number> = { dice_adjust_1: 2, dice_adjust_2: 3, dice_plus_2: 3, weaken_dice_minus: 2, reroll: 3, encounter_steal_30: 2 };
export const cdReady = (c: CardInstance, p: PlayerState) => (c.cooldowns[keyOf(c)] ?? 0) <= p.turnCount;
export const startCooldown = (c: CardInstance, p: PlayerState) => {
  c.cooldowns[keyOf(c)] = p.turnCount + COOLDOWNS[keyOf(c)];
};

const DELTAS: Record<string, number[]> = { dice_adjust_1: [-1, 1], dice_adjust_2: [-2, -1, 1, 2], dice_plus_2: [2], weaken_dice_minus: [-1, -2] };

/** Lựa chọn modifier xúc xắc sau d6; clamp không đổi bước thì không phải lựa chọn (không tốn hồi chiêu). */
export function diceOptions(state: GameState, p: PlayerState, value: number): DiceOption[] {
  if (state.turnCtx.diceModUsed) return [];
  const out: DiceOption[] = [];
  for (const c of p.cards.filter((x) => x.assignment.kind === 'active' && isUsable(state, x) && cdReady(x, p))) {
    const k = keyOf(c);
    for (const d of DELTAS[k] ?? []) if (Math.max(1, value + d) !== value) out.push({ cardId: c.id, kind: 'delta', delta: d });
    if (k === 'reroll') out.push({ cardId: c.id, kind: 'reroll', delta: 0 });
  }
  return out;
}

export interface Discount {
  source: string;
  price: number;
}

/** Các nguồn giảm giá (mỗi giao dịch chọn tối đa 1; EVT04 và kỹ năng không cộng dồn). */
export function discountOptions(state: GameState, p: PlayerState, kind: 'buy' | 'upgrade', territorySlot: number, base: number): Discount[] {
  const out: Discount[] = [];
  if (findStatus(state, 'TERRITORY_DISCOUNT', p.id)) out.push({ source: 'EVT04', price: Math.floor(base / 2) });
  const cut = (id: string, n: number) => out.push({ source: id, price: Math.max(0, base - n) });
  if (kind === 'buy') for (const c of activeSkillCards(state, p, 'purchase_discount_40')) cut(c.id, 40);
  if (kind === 'upgrade') {
    for (const c of activeSkillCards(state, p, 'upgrade_discount_40')) cut(c.id, 40);
    for (const c of activeSkillCards(state, p, 'attack_upgrade')) cut(c.id, 60);
    const t = territoryOf(state, territorySlot);
    for (const c of p.cards) if (keyOf(c) === 'guard_upgrade_discount_30' && c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot && isUsable(state, c)) cut(c.id, 30);
  }
  return out;
}

export const hasMerchantRefresh = (state: GameState, p: PlayerState) => activeSkillCards(state, p, 'merchant_refresh').length > 0;
export const EVENT_PICK_KEY = 'event_choose_2';
export const SUMMON_PICK_KEY = 'summon_choose_2_protect';
export const STEAL_KEY = 'encounter_steal_30';
export const MOVE_KEY = 'pvp_move_2';
void RULES;

/**
 * Hậu chiến PvE (Yêu quái/Boss): Anh Hoa Yêu hồi 1 thẻ dự bị đang nghỉ khi thắng; Đào Hoa Yêu hồi đồng minh vừa nghỉ khi thua.
 * `skip` = slot nguồn không phát kỹ năng (bị ếch/phong ấn). Trả về ghi chú log.
 */
export const CONSOLATION_COINS = 30;

export function pvePostBattle(state: GameState, p: PlayerState, order: (string | null)[], won: boolean, restedCardId: string | null, skip: (slot: number) => boolean): string[] {
  const notes: string[] = [];
  void restedCardId;
  const srcs = (key: string) => order.map((id, i) => (id && !skip(i) && keyOf(p.cards.find((c) => c.id === id)!) === key ? id : null)).filter((x): x is string => !!x);
  // Đợt 5: Anh Hoa Yêu/Đào Hoa Yêu xử lý trong resolver (skills.ts) / trận; không còn hậu chiến.
  void won; void srcs;
  return notes;
}
