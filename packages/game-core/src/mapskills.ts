import { CARD_BY_ID, RULES } from './config';
import { log } from './ctx';
import { credit, isUsable, territoryOf, findStatus } from './economy';
import type { Rng } from './rng';
import type { CardInstance, DiceOption, GameState, PlayerState, TileMark } from './types';

/** Kỹ năng trên bản đồ (xúc xắc, giảm giá, thương hội, trộm gặp mặt...). Mọi số đọc từ bảng typed, không từ effectText. */

const keyOf = (c: CardInstance) => CARD_BY_ID.get(c.definitionId)!.effectKey;

/** Thẻ xuất chiến hợp lệ (không nghỉ/khóa) có effectKey. */
export const activeSkillCards = (state: GameState, p: PlayerState, key: string) => p.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c) && keyOf(c) === key);

export const COOLDOWNS: Record<string, number> = { dice_adjust_1: 2, dice_adjust_2: 3, dice_plus_2: 3, weaken_dice_minus: 2, reroll: 3 };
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
export const MOVE_KEY = 'pvp_move_2';

/** Truy Nguyệt Thần (đợt 9): mỗi lần lắc d6 trong lượt mình ra mặt 1/6 -> +50 (nhiều bản không cộng dồn). */
export function diceFaceCoins(state: GameState, p: PlayerState, face: number) {
  if (!RULES.skills.diceFaceCoinFaces.includes(face) || !activeSkillCards(state, p, 'dice_face_coins').length) return;
  const n = credit(state, p.id, RULES.skills.diceFaceCoins);
  log(state, `${p.name} lắc ra ${face}: Truy Nguyệt Thần +${RULES.skills.diceFaceCoins} linh thạch${n < RULES.skills.diceFaceCoins ? ' (một phần trả nợ)' : ''}.`, p.id);
}

/** Huy Dạ Cơ (đợt 9b): chỉ khi trong đội xuất chiến; mỗi ô đi qua bằng xúc xắc có 25% nhận 10 (RNG server). */
export function stepCoins(state: GameState, p: PlayerState, rng: Rng, steps: number) {
  if (!activeSkillCards(state, p, 'step_coin_chance').length) return;
  let hits = 0;
  for (let i = 0; i < steps; i++) if (rng.next() < RULES.skills.stepCoinChance) hits++;
  if (!hits) return;
  credit(state, p.id, hits * RULES.skills.stepCoinAmount);
  log(state, `${p.name}: Huy Dạ Cơ +${hits * RULES.skills.stepCoinAmount} linh thạch (${hits}/${steps} ô).`, p.id);
}

/**
 * Bỉ Ngạn Hoa (đợt 11, Toàn): chỉ hoạt động khi thẻ ở đội xuất chiến.
 * - Khi chủ thẻ RỜI ô đang đứng (xúc xắc, sự kiện, dịch chuyển, Tu Tá, đảo vị trí...) thì ô vừa rời bị đánh dấu.
 * - Mỗi người chơi tối đa 1 dấu: đánh dấu mới thì dấu cũ của người đó bị dời đi.
 * - Đối thủ TIẾN VÀO (dừng tại) ô có dấu mất 1 VP thành tích (tối thiểu 0); người đã đứng sẵn ở ô không bị.
 *   Dấu KHÔNG biến mất sau khi kích hoạt.
 * - Thẻ rời đội xuất chiến (về dự bị/trấn thủ) hoặc rời chủ (bán, giao dịch, bỏ cuộc) thì dấu mất.
 */
export const MARK_KEY = 'mark_tile_vp';

/** Dấu còn hiệu lực: thẻ nguồn vẫn thuộc chủ và đang ở đội xuất chiến. */
const markAlive = (state: GameState, m: TileMark) => {
  const owner = state.players.find((x) => x.id === m.ownerId);
  return !!owner && owner.cards.some((c) => c.id === m.cardId && c.assignment.kind === 'active');
};
export const liveMarks = (state: GameState): TileMark[] => (state.tileMarks ?? []).filter((m) => markAlive(state, m));
const pruneMarks = (state: GameState) => {
  if (state.tileMarks?.length) state.tileMarks = liveMarks(state);
};

/** Gọi sau khi đổi đội/trấn thủ: thẻ Bỉ Ngạn không còn ở đội xuất chiến thì dấu mất. */
export function markOnDeploy(state: GameState, p: PlayerState, before: Map<string, string>) {
  void p;
  void before;
  pruneMarks(state);
}

/** Gọi khi người chơi rời ô `from` (trước hoặc sau khi đổi vị trí). Đặt/dời dấu của người đó về ô vừa rời. */
export function leaveTile(state: GameState, p: PlayerState, from: number) {
  if (from === p.position) return;
  const c = activeSkillCards(state, p, MARK_KEY)[0];
  if (!c) return;
  state.tileMarks = (state.tileMarks ?? []).filter((m) => m.ownerId !== p.id && markAlive(state, m));
  state.tileMarks.push({ tile: from, ownerId: p.id, cardId: c.id, definitionId: c.definitionId });
  log(state, `${p.name}: Bỉ Ngạn Hoa nở tại ô ${from}.`, p.id);
}
export const assignmentsOf = (p: PlayerState) => new Map(p.cards.map((c) => [c.id, c.assignment.kind]));

/** Gọi khi người chơi tiến vào (dừng tại) 1 ô. Mỗi dấu của đối thủ tại ô này trừ 1 VP; dấu vẫn giữ nguyên. */
export function triggerMarks(state: GameState, p: PlayerState) {
  pruneMarks(state);
  for (const m of state.tileMarks ?? []) {
    if (m.tile !== p.position || m.ownerId === p.id) continue;
    const owner = state.players.find((x) => x.id === m.ownerId)!;
    const lost = Math.min(p.achievementVP, RULES.skills.markTileVpLoss);
    p.achievementVP -= lost;
    log(state, `${p.name} tiến vào ô có Bỉ Ngạn Hoa của ${owner.name}: ${lost ? `mất ${lost} VP` : 'không còn VP để mất'}.`, p.id);
  }
}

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
