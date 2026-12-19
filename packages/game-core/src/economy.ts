import { CARD_BY_ID, CARD_DEFINITIONS, REGION_BY_ID, RULES } from './config';
import { fxCard, getPlayer } from './ctx';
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
  return rest;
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
 * Cấp 1 instance vào dự bị: rarity -> fallbackRarity (nếu có) -> fallbackCoins.
 * Chọn đều giữa definition hợp lệ (không trọng số vùng).
 */
export function grantCard(state: GameState, playerId: string, rng: Rng, rarity: Rarity, fallbackRarity: Rarity | null, fallbackCoins: number): GrantResult {
  for (const r of fallbackRarity ? [rarity, fallbackRarity] : [rarity]) {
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
  ex.sourceEventId = st.sourceEventId;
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
 * Thẻ bị khóa sự kiện không tính (EVENT §4.2). Kỹ năng kinh tế (Huy Dạ Cơ...) sẽ cộng ở M4.
 */
export function tollQuote(state: GameState, t: TerritoryState, extraMultiplier = 0): number {
  if (!t.ownerId || t.level < 1) return 0;
  const R = RULES.territory;
  const region = REGION_BY_ID.get(t.regionId)!;
  const matches = garrisonCards(state, t).filter((c) => isUsable(state, c) && CARD_BY_ID.get(c.definitionId)!.elements.some((e) => e === region.element)).length;
  // Huy Dạ Cơ: +25% khi là trấn thủ hợp lệ (không cộng dồn cùng tên).
  const huy = garrisonCards(state, t).some((c) => isUsable(state, c) && CARD_BY_ID.get(c.definitionId)!.effectKey === 'guard_toll_boost') ? 0.25 : 0;
  const mult = Math.min(R.maxTollMultiplier, 1 + Math.min(matches, 3) * R.matchingGarrisonTollBonus + huy + extraMultiplier);
  return Math.floor(R.tollByLevel[String(t.level)] * mult);
}

export const upgradeCost = (level: number) => RULES.territory.upgradeCosts[String(level + 1)];
