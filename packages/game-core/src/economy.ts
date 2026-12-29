import { CARD_BY_ID, CARD_DEFINITIONS, REGION_BY_ID, RULES } from './config';
import { fxCard, getPlayer, log } from './ctx';
import { newCardInstance } from './cards';
import type { Rng } from './rng';
import type { CardInstance, EventStatus, EventStatusKey, GameState, PlayerState, TerritoryState } from './types';
import type { Rarity } from './schemas';

// ---------------------------------------------------------------------------
// Tiền: số nguyên không âm; thu/trả = min(khả dụng, yêu cầu); thiếu phí bắt buộc -> nợ chủ lãnh địa.
// ---------------------------------------------------------------------------

/** Thu nhập: trả nợ trước (chuyển cho chủ nợ), phần còn lại vào ví. Trả về số thực vào ví. */
export function credit(state: GameState, playerId: string, amount: number): number {
  let rest = Math.max(0, Math.floor(amount));
  const p = getPlayer(state, playerId);
  for (const d of p.debts) {
    if (rest <= 0) break;
    const pay = Math.min(rest, d.amount);
    d.amount -= pay;
    rest -= pay;
    // Chủ nợ nhận trực tiếp (không tạo nợ chéo vô hạn: nhận qua credit của chủ nợ).
    credit(state, d.creditorId, pay);
  }
  p.debts = p.debts.filter((d) => d.amount > 0);
  p.coins += rest;
  coinSeal(state, p, Math.max(0, Math.floor(amount)));
  return rest;
}

/**
 * Đợt 14b — Bì Sa Thiên Môn (`coin_seal_vp`): khi thẻ ở đội xuất chiến, mọi linh thạch NHẬN ĐƯỢC (qua credit, kể cả phần
 * dùng trả nợ) cộng vào tiến độ; mỗi coinSealStep -> 1 ấn ký; đủ coinSealNeed ấn ký -> +coinSealVp VP thành tích, ấn ký về 0.
 * Tiền nhận lúc thẻ không xuất chiến không tính; tiến độ/ấn ký lưu trên instance.
 */
function coinSeal(state: GameState, p: PlayerState, amount: number) {
  if (amount <= 0) return;
  const c = p.cards.find((x) => x.assignment.kind === 'active' && isUsable(state, x) && CARD_BY_ID.get(x.definitionId)?.effectKey === 'coin_seal_vp');
  if (!c) return;
  const S = RULES.skills;
  c.sealProgress = (c.sealProgress ?? 0) + amount;
  while (c.sealProgress >= S.coinSealStep) {
    c.sealProgress -= S.coinSealStep;
    c.seals = (c.seals ?? 0) + 1;
    if (c.seals >= S.coinSealNeed) {
      c.seals = 0;
      p.achievementVP += S.coinSealVp;
      log(state, `🏯 ${p.name}: Bì Sa Thiên Môn đủ ${S.coinSealNeed} ấn ký, +${S.coinSealVp} VP.`, p.id);
    } else log(state, `🏯 ${p.name}: Bì Sa Thiên Môn nhận 1 ấn ký (${c.seals}/${S.coinSealNeed}).`, p.id);
  }
}

/** Trừ tối đa `amount` từ số dư hiện có; không nợ. Trả về số thực trừ. */
export function debitAvailable(state: GameState, playerId: string, amount: number): number {
  const p = getPlayer(state, playerId);
  const pay = Math.min(p.coins, Math.max(0, Math.floor(amount)));
  p.coins -= pay;
  return pay;
}

/** Trộm/chuyển: lấy min(amount, số dư), credit cho bên nhận (qua pipeline nợ). */
export function transferAvailable(state: GameState, fromId: string, toId: string, amount: number): number {
  const taken = debitAvailable(state, fromId, amount);
  if (taken > 0) credit(state, toId, taken);
  return taken;
}

/** Phí bắt buộc: trả tối đa số dư, thiếu ghi nợ chủ lãnh địa. */
export function chargeMandatory(state: GameState, payerId: string, receiverId: string, amount: number): { paid: number; debt: number } {
  const paid = debitAvailable(state, payerId, amount);
  const debt = Math.max(0, Math.floor(amount) - paid);
  if (paid > 0) credit(state, receiverId, paid);
  if (debt > 0) {
    const p = getPlayer(state, payerId);
    const ex = p.debts.find((d) => d.creditorId === receiverId);
    if (ex) ex.amount += debt;
    else p.debts.push({ creditorId: receiverId, amount: debt });
  }
  return { paid, debt };
}

export const debtTotal = (p: PlayerState) => p.debts.reduce((s, d) => s + d.amount, 0);

// ---------------------------------------------------------------------------
// Thẻ: số bản sao, khóa sự kiện, cấp thẻ có fallback
// ---------------------------------------------------------------------------

export function copiesOf(state: GameState, definitionId: string): number {
  return state.players.reduce((n, p) => n + p.cards.filter((c) => c.definitionId === definitionId).length, 0);
}

export function canGrant(state: GameState, definitionId: string): boolean {
  const d = CARD_BY_ID.get(definitionId)!;
  return copiesOf(state, definitionId) < RULES.maxCopiesPerName[d.rarity];
}

export function validDefinitions(state: GameState, rarity: Rarity) {
  return CARD_DEFINITIONS.filter((d) => d.rarity === rarity && canGrant(state, d.id));
}

export interface GrantResult {
  card: CardInstance | null;
  rarity: Rarity | null;
  fallbackCoins: number;
}

/**
 * Cấp 1 instance vào dự bị: rarity -> fallbackRarity (nếu có; nhiều bậc thì thử lần lượt) -> fallbackCoins.
 * Chọn đều giữa definition hợp lệ (không trọng số vùng).
 */
export function grantCard(state: GameState, playerId: string, rng: Rng, rarity: Rarity, fallbackRarity: Rarity | readonly Rarity[] | null, fallbackCoins: number): GrantResult {
  for (const r of [rarity, ...(fallbackRarity ? [fallbackRarity].flat() : [])] as Rarity[]) {
    const pool = validDefinitions(state, r);
    if (pool.length) {
      const def = pool[rng.int(pool.length)];
      const inst = newCardInstance(state, def.id, playerId);
      getPlayer(state, playerId).cards.push(inst);
      fxCard(state, 'summon', def.id, playerId);
      return { card: inst, rarity: r, fallbackCoins: 0 };
    }
  }
  credit(state, playerId, fallbackCoins);
  return { card: null, rarity: null, fallbackCoins };
}

// ---------------------------------------------------------------------------
// Trạng thái sự kiện (status)
// ---------------------------------------------------------------------------

export function findStatus(state: GameState, key: EventStatusKey, targetId?: string): EventStatus | undefined {
  return state.statuses.find((s) => s.statusKey === key && (targetId === undefined || s.targetId === targetId));
}

export function hasGlobal(state: GameState, key: EventStatusKey) {
  return state.statuses.some((s) => s.statusKey === key && s.scope === 'GLOBAL');
}

/** Cùng key+scope+target: không cộng dồn, refresh hạn nếu dài hơn, giữ tối đa 1 charge. */
export function applyStatus(state: GameState, st: EventStatus) {
  const ex = state.statuses.find((s) => s.statusKey === st.statusKey && s.scope === st.scope && s.targetId === st.targetId);
  if (!ex) {
    state.statuses.push(st);
    return;
  }
  // Cùng loại nhưng khác mức (EVT06 +2 / Thần Xã +1; truy nã ở vòng khác nhau): giữ mức mạnh hơn cùng nguồn của nó.
  if (Math.abs(st.amount ?? 0) >= Math.abs(ex.amount ?? 0)) {
    ex.sourceEventId = st.sourceEventId;
    if (st.amount !== undefined) ex.amount = st.amount;
  }
  ex.appliedTurnSerial = st.appliedTurnSerial;
  ex.charges = Math.max(ex.charges ?? 0, st.charges ?? 0) || undefined;
  if (st.expiresBeforeTurnSerial !== undefined) ex.expiresBeforeTurnSerial = Math.max(ex.expiresBeforeTurnSerial ?? 0, st.expiresBeforeTurnSerial);
  if (st.expiresAfterOwnTurn !== undefined) ex.expiresAfterOwnTurn = Math.max(ex.expiresAfterOwnTurn ?? 0, st.expiresAfterOwnTurn);
  if (st.startsOnOwnTurn !== undefined) ex.startsOnOwnTurn = st.startsOnOwnTurn;
}

export function consumeCharge(state: GameState, key: EventStatusKey, targetId: string): boolean {
  const s = findStatus(state, key, targetId);
  if (!s) return false;
  s.charges = (s.charges ?? 1) - 1;
  if (s.charges <= 0) state.statuses = state.statuses.filter((x) => x !== s);
  return true;
}

// ---------------------------------------------------------------------------
// EVENT_SYSTEM_35: trạng thái chặn (dùng chung engine/interactions/pvp/bot/view)
// ---------------------------------------------------------------------------

/** EVT29: lượt cá nhân hiện tại của p bị chặn kỹ năng điều chỉnh xúc xắc (ROLL_MODIFIER). */
export const rollSkillsBlocked = (state: GameState, p: PlayerState) =>
  state.statuses.some((s) => s.statusKey === 'BLOCK_ROLL_SKILLS' && s.targetId === p.id && (s.startsOnOwnTurn ?? 0) <= p.turnCount && p.turnCount <= (s.expiresAfterOwnTurn ?? Infinity));

/** EVT30: không được nâng cấp lãnh địa (từ lúc rút tới hết lượt cá nhân kế tiếp). */
export const upgradeBlocked = (state: GameState, playerId: string) => !!findStatus(state, 'BLOCK_TERRITORY_UPGRADE', playerId);

/** EVT34: đình chiến — cấm mở PvP trực tiếp (gặp mặt + EVT18). */
/** Đợt 32 (Toàn): không giới hạn số trận mỗi lượt. rules.combat.maxBattlesPerTurn = 0 là không giới hạn, >0 là trần (Boss luôn đánh được). */
export const battleLimitReached = (state: GameState) => RULES.combat.maxBattlesPerTurn > 0 && (state.turnCtx.battles ?? 0) >= RULES.combat.maxBattlesPerTurn;
export const markBattle = (state: GameState) => {
  state.battleUsed = true;
  state.turnCtx.battles = (state.turnCtx.battles ?? 0) + 1;
};

export const directPvpBlocked = (state: GameState) => hasGlobal(state, 'BLOCK_DIRECT_PVP');

/**
 * Linh Khố: tất toán các khoản gửi (gốc + lãi đã khóa lúc gửi) qua credit (trả nợ trước). Dùng chung cho
 * đáo hạn tự động đầu lượt và EVT28 (đáo hạn sớm). Trả về tổng đã trả.
 */
export function settleVault(state: GameState, p: PlayerState, due: NonNullable<PlayerState['vault']>): number {
  if (!due.length || !p.vault) return 0;
  p.vault = p.vault.filter((v) => !due.includes(v));
  const total = due.reduce((s, v) => s + v.payout, 0);
  credit(state, p.id, total);
  return total;
}

export const isLocked = (state: GameState, cardId: string) => state.statuses.some((s) => s.statusKey === 'EVENT_CARD_LOCK' && s.targetId === cardId);

/** Thẻ có thể xuất chiến/trấn thủ: không nghỉ, không bị khóa sự kiện. */
export const isUsable = (state: GameState, c: CardInstance) => c.restUntilTurn === null && !isLocked(state, c.id);

// ---------------------------------------------------------------------------
// Lãnh địa: báo giá mua/nâng cấp/phí qua đường
// ---------------------------------------------------------------------------

export function territoryOf(state: GameState, slot: number): TerritoryState {
  const t = state.territories.find((x) => x.regionSlot === slot);
  if (!t) throw new Error('Lãnh địa không tồn tại');
  return t;
}

export function garrisonCards(state: GameState, t: TerritoryState): CardInstance[] {
  if (!t.ownerId) return [];
  return getPlayer(state, t.ownerId).cards.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot);
}

/**
 * Phí qua đường: cấp -> +10%/thẻ trấn thủ đúng hệ (tối đa +30%) -> trần multiplier -> làm tròn xuống.
 * Thẻ bị khóa sự kiện không tính (EVENT §4.2). extraMultiplier: hiệu ứng khác (sự kiện).
 */
export function tollQuote(state: GameState, t: TerritoryState, extraMultiplier = 0): number {
  if (!t.ownerId || t.level < 1) return 0;
  const R = RULES.territory;
  const region = REGION_BY_ID.get(t.regionId)!;
  const matches = garrisonCards(state, t).filter((c) => isUsable(state, c) && CARD_BY_ID.get(c.definitionId)!.elements.some((e) => e === region.element)).length;
  // Đợt 9: Huy Dạ Cơ không còn tăng phí qua đường (đổi sang linh thạch theo bước đi, xem engine.movePlayer).
  const mult = Math.min(R.maxTollMultiplier, 1 + Math.min(matches, 3) * R.matchingGarrisonTollBonus + extraMultiplier);
  return Math.floor(R.tollByLevel[String(t.level)] * mult);
}

/** VP sở hữu của một lãnh địa theo cấp. */
export const territoryVP = (level: number) => RULES.territory.vpByLevel[String(level)] ?? 0;

/** Đợt 33: vừa mua hoặc tiếp quản trong lượt này thì chưa nâng cấp được. */
export const justAcquired = (state: Pick<GameState, 'turnSerial'>, t: TerritoryState) => t.acquiredTurn === state.turnSerial;

export const upgradeCost = (level: number) => RULES.territory.upgradeCosts[String(level + 1)];

/** VP hiện tại: thành tích + sở hữu lãnh địa. */
const currentVP = (state: GameState, p: PlayerState) => p.achievementVP + state.territories.reduce((s, t) => s + (t.ownerId === p.id ? territoryVP(t.level) : 0), 0);

/**
 * Người yếu thế được hỗ trợ ngầm (`rules.underdog`): từ vòng `fromRound`, kém người dẫn đầu ít nhất `minVpGap` VP
 * và có ít nhất nửa bàn đang hơn điểm. Không ghi log, không gửi cho client.
 */
export function isUnderdog(state: GameState, p: PlayerState): boolean {
  if (state.tableRound < RULES.underdog.fromRound) return false;
  const mine = currentVP(state, p);
  const all = state.players.map((x) => currentVP(state, x));
  return Math.max(...all) - mine >= RULES.underdog.minVpGap && all.filter((v) => v > mine).length >= state.players.length / 2;
}

/** Hệ số giảm tỉ lệ SSR ở các vòng đầu (`rules.ssrEarlyScale`); 1 = không giảm. */
export const ssrScaleAt = (round: number): number => RULES.ssrEarlyScale.find((x) => round <= x.untilRound)?.scale ?? 1;

/** Trọng số độ hiếm khi rút ngẫu nhiên ở vòng bàn `round` (triệu hồi, Thương hội, Thần Xã; trang Hướng dẫn cũng đọc). */
export function rarityWeightsAt(round: number, bonus: { SR: number; SSR: number } = { SR: 0, SSR: 0 }): Record<'R' | 'SR' | 'SSR', number> {
  const { startRound, maxRound, perRound } = RULES.rarityRoundBonus;
  const extra = Math.max(0, Math.min(round, maxRound) - startRound + 1);
  const ssr = RULES.rarityWeights.SSR + Math.round(perRound.SSR * extra) + bonus.SSR;
  return {
    R: RULES.rarityWeights.R,
    SR: RULES.rarityWeights.SR + Math.round(perRound.SR * extra) + bonus.SR,
    SSR: ssr > 0 ? Math.max(1, Math.round(ssr * ssrScaleAt(round))) : 0,
  };
}
