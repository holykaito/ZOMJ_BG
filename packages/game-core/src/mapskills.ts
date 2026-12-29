import { CARD_BY_ID, RULES } from './config';
import { GameError, log } from './ctx';
import { applyStatus, credit, isUsable, territoryOf, findStatus, transferAvailable } from './economy';
import type { Rng } from './rng';
import { Rng as RngImpl } from './rng';
import type { CardInstance, DiceOption, GameState, PlayerState, TileMark } from './types';

/** Kỹ năng trên bản đồ (xúc xắc, giảm giá, thương hội, trộm gặp mặt...). Mọi số đọc từ bảng typed, không từ effectText. */

const keyOf = (c: CardInstance) => CARD_BY_ID.get(c.definitionId)!.effectKey;

/** Thẻ xuất chiến hợp lệ (không nghỉ/khóa) có effectKey. */
export const activeSkillCards = (state: GameState, p: PlayerState, key: string) => p.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c) && keyOf(c) === key);

/** Hồi chiêu theo lượt cá nhân của chủ thẻ: dùng ở lượt t thì sớm nhất dùng lại ở lượt t+N. */
export const COOLDOWNS: Record<string, number> = {
  dice_adjust_1: 2,
  dice_adjust_2: 2,
  dice_plus_2: 2, // Liêm Dứu (đợt 12: 3 -> 2)
  weaken_dice_minus: 2,
  reroll: 2, // Dĩ Tân Chân Thiên (đợt 29: 3 -> 2)
  dice_flip: 2, // Giác (đợt 12)
  maple_stop_mark: 3, // Quỷ Nữ Hồng Diệp (đợt 12)
  territory_shield: 3, // Nhất Mục Liên (đợt 12; đợt 37 thêm niêm phong)
  summon_step_1: 0, // Cổ Lung Hỏa (đợt 13): không hồi chiêu, chỉ giới hạn 1 lần chỉnh xúc xắc mỗi lượt
  dice_24_step_1: 0, // Yêu Cầm Sư (đợt 14): như Cổ Lung Hỏa
  puppet_move_1: 2, // Khôi Lỗi Sư (đợt 14; đợt 28, Toàn: 3 -> 2)
  foe_swap_2: 2, // Yên Yên La (đợt 14b; đợt 37, Toàn: 3 -> 2)
};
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
    // Giác (đợt 12): đổi kết quả sang mặt đối diện (1<->6, 2<->5, 3<->4).
    if (k === 'dice_flip') {
      const f = RULES.board.diceSides + 1 - value;
      if (f !== value) out.push({ cardId: c.id, kind: 'flip', delta: f - value });
    }
    // Cổ Lung Hỏa (đợt 13): ô ngay sau điểm đến dự kiến (theo kết quả gieo) là ô Triệu hồi -> được tiến thêm 1 ô.
    if (k === SUMMON_STEP_KEY && state.tiles[(p.position + value + RULES.skills.summonStepPlus) % state.tiles.length]?.type === 'summon')
      out.push({ cardId: c.id, kind: 'delta', delta: RULES.skills.summonStepPlus });
    // Yêu Cầm Sư (đợt 14): gieo ra 2 hoặc 4 -> được đi thêm 1 ô.
    if (k === DICE_STEP_KEY && RULES.skills.diceStepFaces.includes(value)) out.push({ cardId: c.id, kind: 'delta', delta: RULES.skills.diceStepPlus });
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
  // Đợt 29: Thiết Thử / Sơn Đồng giảm 100 (trước 50); Giác không còn giảm giá nâng cấp.
  if (kind === 'buy') for (const c of activeSkillCards(state, p, 'purchase_discount_100')) cut(c.id, RULES.skills.purchaseDiscount);
  if (kind === 'upgrade') {
    for (const c of activeSkillCards(state, p, 'upgrade_discount_100')) cut(c.id, RULES.skills.upgradeDiscount);
    for (const c of activeSkillCards(state, p, 'attack_upgrade')) cut(c.id, 60);
  }
  void territorySlot;
  return out;
}

export const hasMerchantRefresh = (state: GameState, p: PlayerState) => activeSkillCards(state, p, 'merchant_refresh').length > 0;
/** Đợt 12/23: Quỷ Nữ Hồng Diệp / Hoa Điểu Quyển đã đổi kỹ năng; không còn thẻ nào xem 2 lá sự kiện / rút 2 giữ 1. */
export const EVENT_PICK_KEY = 'event_choose_2';
export const SUMMON_PICK_KEY = 'summon_choose_2_protect';
export const MOVE_KEY = 'pvp_move_2';

/** Truy Nguyệt Thần: gieo ra 1/6 thì nhận linh thạch và được nạp cho trận kế (đợt 37). */
export const MOON_KEY = 'dice_face_coins';
/** Hoa Điểu Quyển (đợt 23): đi qua Suối Linh Tuyền hưởng hiệu ứng ô mà không cần dừng, bản thân được "nạp" +springPassBoost cho trận kế. */
export const SPRING_PASS_KEY = 'spring_pass_boost_2';
/** Kỹ năng có trạng thái "nạp" cho trận kế tiếp -> số chiến lực cộng thêm (client cũng đọc để hiện nhãn). */
export const primeBoostOf = (key: string): number => (key === MOON_KEY ? RULES.skills.diceFaceBoost : key === SPRING_PASS_KEY ? RULES.skills.springPassBoost : 0);

/** Truy Nguyệt Thần: mỗi lần lắc d6 trong lượt mình ra mặt 1/6 -> +diceFaceCoins (nhiều bản không cộng dồn) và bản thân +diceFaceBoost ở trận kế (đợt 37, không cộng dồn). */
export function diceFaceCoins(state: GameState, p: PlayerState, face: number) {
  const cards = RULES.skills.diceFaceCoinFaces.includes(face) ? activeSkillCards(state, p, MOON_KEY) : [];
  if (!cards.length) return;
  const n = credit(state, p.id, RULES.skills.diceFaceCoins);
  for (const c of cards) c.primed = true;
  log(state, `${p.name} lắc ra ${face}: Truy Nguyệt Thần +${RULES.skills.diceFaceCoins} linh thạch${n < RULES.skills.diceFaceCoins ? ' (một phần trả nợ)' : ''}, +${RULES.skills.diceFaceBoost} chiến lực ở trận kế tiếp.`, p.id);
}

/**
 * Huy Dạ Cơ (đợt 37): tỉ lệ mỗi ô theo hạng linh thạch hiện tại. Nhiều nhất bàn: stepCoinChance; ít nhất: stepCoinMaxChance; ở giữa chia đều.
 * Hạng = số người có nhiều linh thạch hơn (bằng nhau thì cùng hạng tốt hơn).
 */
export function stepCoinChanceFor(state: GameState, p: PlayerState): number {
  const { stepCoinChance: lo, stepCoinMaxChance: hi } = RULES.skills;
  const richer = state.players.filter((x) => x.coins > p.coins).length;
  return state.players.length < 2 ? lo : lo + ((hi - lo) * richer) / (state.players.length - 1);
}

/** Huy Dạ Cơ (đợt 9b): chỉ khi trong đội xuất chiến; mỗi ô đi qua bằng xúc xắc có cơ hội nhận stepCoinAmount (RNG server). */
export function stepCoins(state: GameState, p: PlayerState, rng: Rng, steps: number) {
  if (!activeSkillCards(state, p, 'step_coin_chance').length) return;
  const chance = stepCoinChanceFor(state, p);
  let hits = 0;
  for (let i = 0; i < steps; i++) if (rng.next() < chance) hits++;
  if (!hits) return;
  credit(state, p.id, hits * RULES.skills.stepCoinAmount);
  log(state, `${p.name}: Huy Dạ Cơ +${hits * RULES.skills.stepCoinAmount} linh thạch (${hits}/${steps} ô, tỉ lệ ${Math.round(chance * 100)}%).`, p.id);
}

/** Tọa Phu (đợt 37): đi bộ `steps` ô từ `from`, mỗi ô lãnh địa đi qua hoặc dừng lại (của bất kỳ ai) +territoryPassCoins. Nhiều bản không cộng dồn. */
export function territoryPassCoins(state: GameState, p: PlayerState, from: number, steps: number) {
  if (!activeSkillCards(state, p, 'start_income').length) return;
  let n = 0;
  for (let k = 1; k <= steps; k++) if (state.tiles[(from + k) % state.tiles.length].type === 'territory') n++;
  if (!n) return;
  credit(state, p.id, n * RULES.skills.territoryPassCoins);
  log(state, `${p.name}: ${NAME_OF('start_income')} +${n * RULES.skills.territoryPassCoins} linh thạch khi đi qua lãnh địa.`, p.id);
}

const NAME_OF = (key: string) => [...CARD_BY_ID.values()].find((d) => d.effectKey === key)?.displayName ?? key;

/** Thanh Hành Đăng (đợt 37): đội có thẻ (không bị phong ấn/ếch) thắng bất kỳ trận nào -> +victoryIncomeCoins, mỗi tên thẻ 1 lần. Trả về ghi chú nhật ký. */
export function victoryIncome(state: GameState, p: PlayerState, order: (string | null)[], skip: (slot: number) => boolean): string | null {
  const has = order.some((id, i) => {
    const c = id && !skip(i) ? p.cards.find((x) => x.id === id) : undefined;
    return !!c && keyOf(c) === 'weaken_income';
  });
  if (!has) return null;
  credit(state, p.id, RULES.skills.victoryIncomeCoins);
  return `Thanh Hành Đăng +${RULES.skills.victoryIncomeCoins}`;
}

/**
 * Bỉ Ngạn Hoa (đợt 11, Toàn): chỉ hoạt động khi thẻ ở đội xuất chiến.
 * - Khi chủ thẻ RỜI ô đang đứng (xúc xắc, sự kiện, dịch chuyển, Tu Tá, đảo vị trí...) thì ô vừa rời bị đánh dấu.
 * - Mỗi người chơi tối đa 1 dấu: đánh dấu mới thì dấu cũ của người đó bị dời đi.
 * - Đối thủ TIẾN VÀO (dừng tại) ô có dấu mất 1 VP thành tích (tối thiểu 0); người đã đứng sẵn ở ô không bị.
 *   Dấu KHÔNG biến mất sau khi kích hoạt.
 * - (Đợt 23) Người đó còn chịu NEXT_BATTLE_SKILL_LOCK: trận kế tiếp mỗi thẻ có 25% bị khóa kỹ năng (skillLocked).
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

/** Gọi khi người chơi tiến vào (dừng tại) 1 ô. Mỗi dấu của đối thủ tại ô này trừ 1 VP và gây nguy cơ khóa kỹ năng ở trận kế; dấu vẫn giữ nguyên. */
export function triggerMarks(state: GameState, p: PlayerState) {
  pruneMarks(state);
  for (const m of state.tileMarks ?? []) {
    if (m.tile !== p.position || m.ownerId === p.id) continue;
    const owner = state.players.find((x) => x.id === m.ownerId)!;
    const lost = Math.min(p.achievementVP, RULES.skills.markTileVpLoss);
    p.achievementVP -= lost;
    log(state, `${p.name} tiến vào ô có Bỉ Ngạn Hoa của ${owner.name}: ${lost ? `mất ${lost} VP` : 'không còn VP để mất'}, kỹ năng thức thần có thể bị khóa ở trận kế tiếp.`, p.id);
    applyStatus(state, { statusKey: 'NEXT_BATTLE_SKILL_LOCK', sourceEventId: MARK_SOURCE, scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: state.turnSerial });
  }
}
export const MARK_SOURCE = 'BI_NGAN';

/**
 * Bỉ Ngạn Hoa (đợt 23): người đã giẫm dấu bị rủi ro khóa kỹ năng ở trận kế tiếp — từng thẻ ra trận có markSkillLockChance.
 * RNG server có muối theo lượt + thẻ: gọi nhiều lần trong cùng trận luôn ra cùng kết quả (hoán đổi vị trí không đổi thẻ bị khóa).
 */
export const skillLocked = (state: GameState, p: PlayerState, cardId: string): boolean =>
  !!findStatus(state, 'NEXT_BATTLE_SKILL_LOCK', p.id) && saltRand(state.rngState, `lock:${state.turnSerial}:${cardId}`)() < RULES.skills.markSkillLockChance;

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

// ---------------------------------------------------------------------------
// Đợt 12 (Toàn): kỹ năng bản đồ chủ động
// ---------------------------------------------------------------------------

/** Lang Dạ Xoa Cơ: ở đội xuất chiến thì không bị Khe Nứt Thời Không giam. */
export const RIFT_IMMUNE_KEY = 'guard_seal';
export const riftImmune = (state: GameState, p: PlayerState) => activeSkillCards(state, p, RIFT_IMMUNE_KEY).length > 0;

/**
 * Quỷ Nữ Hồng Diệp: đánh dấu 1 ô phía trước trong phạm vi RULES.skills.mapleRange ô (lá phong cam).
 * Đối thủ ĐẦU TIÊN đi bộ qua (hoặc dừng đúng) ô đó phải dừng lại tại ô đó; dấu biến mất sau khi chặn.
 * Mỗi người tối đa 1 dấu (đặt dấu mới thì dấu cũ mất). Dấu không mất khi thẻ rời đội xuất chiến.
 * Chỉ chặn di chuyển bằng xúc xắc và bước tiến của Tu Tá Chi Nam (đi bộ); dịch chuyển/sự kiện nhảy ô không bị chặn.
 */
export const MAPLE_KEY = 'maple_stop_mark';
/** Nhất Mục Liên: đặt lá chắn cho 1 lãnh địa đang sở hữu; lần phòng thủ thất bại kế tiếp không bị chiếm/hạ cấp. Đợt 37: đồng thời niêm phong 1 thức thần địch. */
export const SHIELD_KEY = 'territory_shield';

const readyCard = (state: GameState, p: PlayerState, key: string) => activeSkillCards(state, p, key).find((c) => cdReady(c, p));

export const liveMaples = (state: GameState): TileMark[] => (state.mapleMarks ?? []).filter((m) => state.players.some((x) => x.id === m.ownerId));

/** Ô có thể đặt lá phong lúc này (rỗng nếu không dùng được). */
export function mapleTargets(state: GameState, p: PlayerState): { cardId: string; tiles: number[] } | null {
  const c = readyCard(state, p, MAPLE_KEY);
  if (!c) return null;
  const n = state.tiles.length;
  const tiles: number[] = [];
  for (let k = 1; k <= RULES.skills.mapleRange; k++) tiles.push((p.position + k) % n);
  return { cardId: c.id, tiles };
}

export function doPlaceMaple(state: GameState, p: PlayerState, tile: number) {
  const t = mapleTargets(state, p);
  if (!t) throw new GameError('SKILL_UNAVAILABLE', 'Không có Quỷ Nữ Hồng Diệp sẵn sàng trong đội xuất chiến');
  if (!t.tiles.includes(tile)) throw new GameError('BAD_TARGET', `Chỉ đánh dấu ô phía trước trong phạm vi ${RULES.skills.mapleRange} ô`);
  const c = p.cards.find((x) => x.id === t.cardId)!;
  startCooldown(c, p);
  state.mapleMarks = liveMaples(state).filter((m) => m.ownerId !== p.id);
  state.mapleMarks.push({ tile, ownerId: p.id, cardId: c.id, definitionId: c.definitionId });
  log(state, `🍁 ${p.name}: Quỷ Nữ Hồng Diệp đặt lá phong tại ô ${tile}.`, p.id);
}

/**
 * Đi bộ `steps` ô từ `from`: trả về số bước thực (dừng tại ô có lá phong của đối thủ đầu tiên trên đường, gồm cả ô cuối)
 * và chủ dấu. Dấu bị tiêu thụ.
 */
export function mapleStop(state: GameState, p: PlayerState, from: number, steps: number): { steps: number; by: string | null } {
  const marks = liveMaples(state).filter((m) => m.ownerId !== p.id);
  if (!marks.length || steps <= 0) return { steps, by: null };
  // Lý Ngư Tinh (đợt 13): miễn cưỡng chế di chuyển -> đi xuyên lá phong, lá phong không bị tiêu.
  if (forcedMoveImmune(state, p)) return { steps, by: null };
  const n = state.tiles.length;
  for (let k = 1; k <= steps; k++) {
    const tile = (from + k) % n;
    const m = marks.find((x) => x.tile === tile);
    if (!m) continue;
    state.mapleMarks = (state.mapleMarks ?? []).filter((x) => x !== m);
    const owner = state.players.find((x) => x.id === m.ownerId)!;
    log(state, `🍁 ${p.name} bị lá phong của ${owner.name} chặn lại tại ô ${tile}.`, p.id);
    return { steps: k, by: m.ownerId };
  }
  return { steps, by: null };
}

/** Lá chắn còn hiệu lực (đúng chủ hiện tại). */
export const shieldOf = (state: GameState, regionSlot: number) => {
  const t = state.territories.find((x) => x.regionSlot === regionSlot);
  return t?.shield && t.ownerId && t.shield.ownerId === t.ownerId ? t.shield : null;
};

/** Đối thủ có thể bị niêm phong: còn ít nhất 1 thẻ xuất chiến dùng được (đội hình là bí mật nên chỉ chọn người, server chọn thẻ). */
const sealableCards = (state: GameState, q: PlayerState) => q.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c));

/**
 * Lãnh địa đặt được lá chắn và đối thủ niêm phong được. Lãnh địa đang có lá chắn chỉ chọn lại được khi còn đối thủ để niêm phong
 * (làm mới lá chắn), nếu không thì dùng chỉ phí hồi chiêu.
 */
export function shieldTargets(state: GameState, p: PlayerState): { cardId: string; slots: number[]; foes: string[] } | null {
  const c = readyCard(state, p, SHIELD_KEY);
  if (!c) return null;
  const foes = state.players.filter((q) => q.id !== p.id && sealableCards(state, q).length > 0).map((q) => q.id);
  const slots = state.territories.filter((t) => t.ownerId === p.id && (foes.length > 0 || !shieldOf(state, t.regionSlot))).map((t) => t.regionSlot);
  return slots.length ? { cardId: c.id, slots, foes } : null;
}

export const SEAL_SOURCE = 'NHAT_MUC_LIEN';

export function doShieldTerritory(state: GameState, p: PlayerState, slot: number, targetId: string | undefined, rng: Rng) {
  const t = shieldTargets(state, p);
  if (!t) throw new GameError('SKILL_UNAVAILABLE', 'Không có Nhất Mục Liên sẵn sàng hoặc không còn lãnh địa để bảo vệ');
  if (!t.slots.includes(slot)) throw new GameError('BAD_TARGET', 'Chỉ bảo vệ lãnh địa của mình');
  if (t.foes.length ? !targetId || !t.foes.includes(targetId) : targetId !== undefined) throw new GameError('BAD_TARGET', 'Cần chọn một đối thủ còn thức thần xuất chiến để niêm phong');
  const c = p.cards.find((x) => x.id === t.cardId)!;
  startCooldown(c, p);
  // Mỗi người tối đa 1 lá chắn: đặt mới thì lá chắn cũ (nếu có) mất.
  for (const x of state.territories) if (x.shield?.ownerId === p.id) x.shield = null;
  const terr = territoryOf(state, slot);
  terr.shield = { ownerId: p.id, cardId: c.id, definitionId: c.definitionId };
  log(state, `🛡️ ${p.name}: Nhất Mục Liên bảo vệ lãnh địa ô ${terr.tileIndex} cho lần phòng thủ thất bại kế tiếp.`, p.id);
  if (!targetId) return;
  // Đợt 37: khóa hẳn 1 thẻ xuất chiến ngẫu nhiên (như Phong Ấn Linh Khế) tới hết sealFoeTurns lượt cá nhân của đối thủ. Không nêu tên thẻ trong nhật ký chung.
  const q = state.players.find((x) => x.id === targetId)!;
  const pool = sealableCards(state, q);
  const hit = pool[rng.int(pool.length)];
  const turns = RULES.skills.sealFoeTurns;
  applyStatus(state, { statusKey: 'EVENT_CARD_LOCK', sourceEventId: SEAL_SOURCE, scope: 'CARD', targetId: hit.id, appliedTurnSerial: state.turnSerial, expiresAfterOwnTurn: q.turnCount + turns });
  log(state, `📿 ${p.name}: Nhất Mục Liên niêm phong 1 thức thần xuất chiến của ${q.name} trong ${turns} lượt.`, p.id);
  log(state, `📿 Thức thần của bạn bị niêm phong: ${CARD_BY_ID.get(hit.definitionId)!.displayName}.`, q.id, true);
}

// ---------------------------------------------------------------------------
// Đợt 13 (Toàn): 10 thức thần mới — phần bản đồ / hậu chiến
// ---------------------------------------------------------------------------

export const SUMMON_STEP_KEY = 'summon_step_1';
/** Lý Ngư Tinh: ở đội xuất chiến thì miễn hiệu ứng cưỡng chế di chuyển. */
export const FORCED_MOVE_IMMUNE_KEY = 'forced_move_immune';
export const forcedMoveImmune = (state: GameState, p: PlayerState) => activeSkillCards(state, p, FORCED_MOVE_IMMUNE_KEY).length > 0;
export const PASS_STEAL_KEY = 'pass_steal_25';
export const PASS_STOP_KEY = 'pass_stop_30';
export const DODGE_KEY = 'bad_event_dodge_50';
export const LOSS_GROWTH_KEY = 'loss_growth';
/** Trần tích lũy của 1 thẻ: Khiêu Đệ tới khi gốc + tích lũy = lossGrowthTotal (đợt 29b), còn lại (Tửu Thôn) +3. */
const growthCap = (c: CardInstance) => (keyOf(c) === LOSS_GROWTH_KEY ? Math.max(0, RULES.skills.lossGrowthTotal - CARD_BY_ID.get(c.definitionId)!.basePower) : 3);
/** Chiến lực tích lũy đang có của 1 thẻ, đã áp trần riêng. */
export const runtimeOf = (c: CardInstance) => Math.min(growthCap(c), c.runtimePowerBonus ?? 0);

/** Các người chơi khác đứng ở ô bị ĐI LƯỚT QUA (không tính ô xuất phát và ô dừng) khi đi bộ `steps` ô từ `from`. */
function passedPlayers(state: GameState, p: PlayerState, from: number, steps: number): { k: number; q: PlayerState }[] {
  const n = state.tiles.length;
  const out: { k: number; q: PlayerState }[] = [];
  for (let k = 1; k < steps; k++) {
    const tile = (from + k) % n;
    for (const q of state.players) if (q.id !== p.id && q.position === tile) out.push({ k, q });
  }
  return out;
}

/**
 * Khiêu Muội: đối thủ đi lướt qua ô chủ thẻ đang đứng (thẻ ở đội xuất chiến) có passStopChance (RNG server) phải dừng tại đó.
 * Chỉ tung RNG khi thật sự đi qua một chủ Khiêu Muội (không làm lệch RNG ván không có thẻ này). Lý Ngư Tinh miễn.
 */
export function passStop(state: GameState, p: PlayerState, rng: Rng, from: number, steps: number): { steps: number; by: string | null } {
  if (forcedMoveImmune(state, p)) return { steps, by: null };
  for (const { k, q } of passedPlayers(state, p, from, steps)) {
    if (!activeSkillCards(state, q, PASS_STOP_KEY).length) continue;
    if (rng.next() >= RULES.skills.passStopChance) continue;
    log(state, `🐇 ${p.name} bị Khiêu Muội của ${q.name} giữ lại tại ô ${(from + k) % state.tiles.length}.`, p.id);
    return { steps: k, by: q.id };
  }
  return { steps, by: null };
}

/** Cửu Mệnh Miêu: đi lướt qua (bằng xúc xắc) ô có người chơi khác -> lấy passStealCoins của mỗi người (1 lần/người/lần đi, không tạo nợ). */
export function passSteal(state: GameState, p: PlayerState, from: number, steps: number) {
  if (!activeSkillCards(state, p, PASS_STEAL_KEY).length) return;
  const seen = new Set<string>();
  for (const { q } of passedPlayers(state, p, from, steps)) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    const got = transferAvailable(state, q.id, p.id, RULES.skills.passStealCoins);
    log(state, `🐈‍⬛ ${p.name}: Cửu Mệnh Miêu lấy ${got} linh thạch của ${q.name} khi đi ngang.`, p.id);
  }
}

/** Thố Hoàn: chủ thẻ (thẻ ở đội xuất chiến) có badEventDodgeChance hóa giải 1 sự kiện bất lợi. RNG chỉ tung khi có thẻ. */
export function dodgeBadEvent(state: GameState, p: PlayerState, rng: Rng): boolean {
  if (!activeSkillCards(state, p, DODGE_KEY).length) return false;
  return rng.next() < RULES.skills.badEventDodgeChance;
}

/** Khiêu Đệ: đội có Khiêu Đệ (có mặt, không bị phong ấn/ếch) thua trận -> mỗi bản +1 tích lũy, tới khi thẻ đạt lossGrowthTotal chiến lực. */
export function lossGrowth(state: GameState, p: PlayerState, order: (string | null)[], skip: (slot: number) => boolean) {
  order.forEach((id, i) => {
    if (!id || skip(i)) return;
    const c = p.cards.find((x) => x.id === id);
    if (!c || keyOf(c) !== LOSS_GROWTH_KEY || (c.runtimePowerBonus ?? 0) >= growthCap(c)) return;
    c.runtimePowerBonus = (c.runtimePowerBonus ?? 0) + 1;
    log(state, `${p.name}: Khiêu Đệ thua trận, +1 chiến lực tích lũy (+${c.runtimePowerBonus}, tối đa +${growthCap(c)}).`, p.id);
  });
}

// ---------------------------------------------------------------------------
// Đợt 14 (Toàn): 10 thức thần SR mới — phần bản đồ / sau trận
// ---------------------------------------------------------------------------

export const DICE_STEP_KEY = 'dice_24_step_1';
export const SONG_KEY = 'pve_loss_song_3';
export const PUPPET_KEY = 'puppet_move_1';

/**
 * Khiêu Ca: mỗi lần một người chơi (bất kỳ, kể cả chủ thẻ) thua Yêu quái/Boss, mọi Khiêu Ca đang ở đội xuất chiến
 * (của mọi người chơi) +1 điểm tích, tối đa songChargeNeed.
 */
export function songOnPveLoss(state: GameState) {
  const need = RULES.skills.songChargeNeed;
  for (const p of state.players)
    for (const c of activeSkillCards(state, p, SONG_KEY)) {
      if ((c.songCharge ?? 0) >= need) continue;
      c.songCharge = (c.songCharge ?? 0) + 1;
      log(state, `🎶 ${p.name}: Khiêu Ca tích ${c.songCharge}/${need} điểm.`, p.id);
    }
}

/** Khiêu Ca: sau mỗi trận, bản đủ điểm có mặt trong đội và không bị phong ấn/ếch (đã nhận +3) dùng hết điểm. */
export function consumeSong(state: GameState, p: PlayerState, order: (string | null)[], skip: (slot: number) => boolean) {
  order.forEach((id, i) => {
    if (!id || skip(i)) return;
    const c = p.cards.find((x) => x.id === id);
    if (!c || keyOf(c) !== SONG_KEY || (c.songCharge ?? 0) < RULES.skills.songChargeNeed) return;
    c.songCharge = 0;
    log(state, `🎶 ${p.name}: Khiêu Ca dùng ${RULES.skills.songChargeNeed} điểm tích trong trận này.`, p.id);
  });
}

const ringDist = (n: number, a: number, b: number) => Math.min((a - b + n) % n, (b - a + n) % n);
/** Đang bị Khe Nứt giam (không đổi trạng thái, khác isStuck). */
const riftHeld = (state: GameState, q: PlayerState) => !!q.rift && state.tiles[q.position]?.type === 'rift' && !riftImmune(state, q);

/**
 * Khôi Lỗi Sư: người chơi KHÁC trong phạm vi puppetRange ô (khoảng cách vòng, cả hai chiều) có thể bị chọn.
 * Không chọn được: người có Lý Ngư Tinh xuất chiến (miễn cưỡng chế di chuyển), người đang bị Khe Nứt giam.
 */
export function puppetTargets(state: GameState, p: PlayerState): { cardId: string; targets: { id: string; tiles: [number, number] }[] } | null {
  const c = readyCard(state, p, PUPPET_KEY);
  if (!c) return null;
  const n = state.tiles.length;
  const targets = state.players
    .filter((q) => q.id !== p.id && ringDist(n, p.position, q.position) <= RULES.skills.puppetRange && !forcedMoveImmune(state, q) && !riftHeld(state, q))
    .map((q) => ({ id: q.id, tiles: [(q.position + 1) % n, (q.position - 1 + n) % n] as [number, number] }));
  return targets.length ? { cardId: c.id, targets } : null;
}

/**
 * Khôi Lỗi Sư: đẩy người chơi đã chọn tiến (+1) hoặc lùi (-1) 1 ô. Trả về người bị đẩy: engine cho họ xử lý ô mới
 * (đợt 37, engine.startGuest), không mở gặp mặt.
 */
export function doPuppetMove(state: GameState, p: PlayerState, targetId: string, dir: 1 | -1): PlayerState {
  const t = puppetTargets(state, p);
  if (!t) throw new GameError('SKILL_UNAVAILABLE', 'Không có Khôi Lỗi Sư sẵn sàng hoặc không có người chơi trong phạm vi');
  const tg = t.targets.find((x) => x.id === targetId);
  if (!tg) throw new GameError('BAD_TARGET', `Chỉ chọn người chơi khác trong phạm vi ${RULES.skills.puppetRange} ô (không bị miễn)`);
  const q = state.players.find((x) => x.id === targetId)!;
  const c = p.cards.find((x) => x.id === t.cardId)!;
  startCooldown(c, p);
  const from = q.position;
  q.position = dir === 1 ? tg.tiles[0] : tg.tiles[1];
  leaveTile(state, q, from);
  log(state, `🎎 ${p.name}: Khôi Lỗi Sư đẩy ${q.name} ${dir === 1 ? 'tiến' : 'lùi'} 1 ô (ô ${from} → ${q.position}).`, p.id);
  return q;
}

// ---------------------------------------------------------------------------
// Trạng thái nạp cho trận kế; đợt 14b (Toàn): Yên Yên La hoán đổi đội hình đối phương
// ---------------------------------------------------------------------------

/** Bất Tương Hồ Thiền (đợt 37): ghi mặt xúc xắc đầu trận vào nhật ký. `names` theo phe 0/1. */
export function logBattleDice(state: GameState, dice: { side: 0 | 1; face: number; hit: boolean }[], owners: [PlayerState, PlayerState | null]) {
  for (const d of dice) {
    const o = owners[d.side];
    log(state, `🎲 Bất Tương Hồ Thiền${o ? ` của ${o.name}` : ''} lắc ra ${d.face}${d.hit ? `: mọi đối thủ -${RULES.skills.battleDiceWeaken} chiến lực` : ', không kích hoạt'}.`, o?.id);
  }
}

/** Truy Nguyệt Thần / Hoa Điểu Quyển: sau mỗi trận, bản đã nạp có mặt và không bị phong ấn/ếch (đã nhận điểm cộng) mất trạng thái nạp. */
export function consumePrime(state: GameState, p: PlayerState, order: (string | null)[], skip: (slot: number) => boolean) {
  order.forEach((id, i) => {
    if (!id || skip(i)) return;
    const c = p.cards.find((x) => x.id === id);
    if (!c || !c.primed || !primeBoostOf(keyOf(c))) return;
    c.primed = false;
  });
}

export const FOE_SWAP_KEY = 'foe_swap_2';
type SwapBattle = { battleId: string; lineups: Record<string, (string | null)[]> };
/**
 * Yên Yên La (PvP gặp mặt / EVT18 / tranh lãnh địa): ngay sau khi hai đội công khai, mỗi phe có Yên Yên La trong đội
 * (hết hồi chiêu) đổi chỗ ngẫu nhiên 2 thẻ có mặt bên kia (RNG server, muối theo battleId); cần đối phương có ≥ 2 thẻ.
 * Hai phe cùng có thì đều áp (theo đội đã công khai). Dùng thì hồi chiêu theo lượt cá nhân của chủ. Trước phong ấn nên không bị chặn.
 * `cardId` = Yên Yên La đã phát: bộ giải kỹ năng trừ chiến lực các thẻ bị đổi (đợt 37).
 */
export function foeSwap(state: GameState, b: SwapBattle, A: PlayerState, D: PlayerState): { side: 'A' | 'D'; slots: [number, number]; cardId: string }[] {
  const out: { side: 'A' | 'D'; slots: [number, number]; cardId: string }[] = [];
  const plans: { cardId: string; src: PlayerState; foe: PlayerState; side: 'A' | 'D'; slots: [number, number] }[] = [];
  for (const [src, foe, side] of [[A, D, 'D'], [D, A, 'A']] as const) {
    const ids = b.lineups[src.id] ?? [];
    const c = src.cards.find((x) => ids.includes(x.id) && keyOf(x) === FOE_SWAP_KEY && cdReady(x, src) && !skillLocked(state, src, x.id));
    if (!c) continue;
    const occ = [0, 1, 2].filter((i) => (b.lineups[foe.id] ?? [])[i]);
    if (occ.length < 2) continue;
    const r = saltRand(state.rngState, `${b.battleId}:swap:${src.id}`);
    const x = occ.splice(Math.floor(r() * occ.length), 1)[0];
    const y = occ[Math.floor(r() * occ.length)];
    startCooldown(c, src);
    plans.push({ cardId: c.id, src, foe, side, slots: [Math.min(x, y), Math.max(x, y)] as [number, number] });
  }
  for (const pl of plans) {
    const l = b.lineups[pl.foe.id].slice();
    [l[pl.slots[0]], l[pl.slots[1]]] = [l[pl.slots[1]], l[pl.slots[0]]];
    b.lineups[pl.foe.id] = l;
    out.push({ side: pl.side, slots: pl.slots, cardId: pl.cardId });
    log(state, `🌫️ ${pl.src.name}: Yên Yên La đổi chỗ vị trí ${pl.slots[0] + 1} và ${pl.slots[1] + 1} của ${pl.foe.name}.`, pl.src.id);
  }
  return out;
}

function saltRand(rngState: number, salt: string): () => number {
  let h = rngState >>> 0;
  for (let k = 0; k < salt.length; k++) h = Math.imul(h ^ salt.charCodeAt(k), 0x9e3779b1) >>> 0;
  const r = new RngImpl(h);
  return () => r.next();
}
