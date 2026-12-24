import { CARD_BY_ID, EVENT_BY_ID, RULES } from './config';
import { GameError, fxCard, log } from './ctx';
import { TILE_META } from './board';
import { newCardInstance } from './cards';
import { applyStatus, consumeCharge, credit, debitAvailable, findStatus, isUsable, settleVault, validDefinitions } from './economy';
import { assignmentsOf, markOnDeploy, riftImmune, SPRING_PASS_KEY, activeSkillCards } from './mapskills';
import { pickDefinition } from './interactions';
import { saltedRand } from './skills';
import type { Rng } from './rng';
import type { Rarity } from './schemas';
import type { CardAssignment, CardInstance, EventStatusKey, GameState, PlayerState, Tile, TileType } from './types';

/**
 * Đợt 10 (Toàn): 6 ô mới thay các ô bị lặp nhiều.
 * - Điện Dung Hợp (fusion): ghép N thẻ cùng độ hiếm -> 1 thẻ độ hiếm cao hơn.
 * - Linh Khố (vault): gửi linh thạch, đáo hạn sau vài vòng bàn nhận gốc + lợi tức.
 * - Thần Xã (shrine): ngẫu nhiên linh thạch / thức thần / cường hóa trận kế tiếp.
 * - Suối Linh Tuyền (spring): làm mới hồi chiêu thức thần + xóa hiệu ứng sự kiện bất lợi của bản thân.
 * - Điện Hoán Linh (exchange): đổi 1 thẻ lấy 1 thẻ khác cùng độ hiếm (server chọn ngẫu nhiên).
 * - Khe Nứt Thời Không (rift): bị kẹt tới khi gieo ra 1/6 hoặc trả linh thạch để thoát.
 * Mọi số liệu ở rules.specialTiles.
 */

const ST = () => RULES.specialTiles;
const NEXT_RARITY: Partial<Record<Rarity, Rarity>> = { R: 'SR', SR: 'SSR' };

/** Thẻ có thể đem ghép/đổi: dự bị hoặc xuất chiến, không trấn thủ, không nghỉ/khóa. */
export const tradableCard = (state: GameState, c: CardInstance) => (c.assignment.kind === 'reserve' || c.assignment.kind === 'active') && isUsable(state, c);

function needPending<K extends 'fusion' | 'exchange' | 'vault'>(state: GameState, kind: K) {
  if (!state.pending || state.pending.kind !== kind) throw new GameError('NO_PENDING', 'Không có tương tác này lúc này');
  return state.pending as Extract<NonNullable<GameState['pending']>, { kind: K }>;
}

/** Bỏ dấu Bỉ Ngạn Hoa của thẻ đã rời khỏi tay. */
function dropMarks(state: GameState, ids: string[]) {
  if (state.tileMarks?.length) state.tileMarks = state.tileMarks.filter((m) => !ids.includes(m.cardId));
}

// ---------------------------------------------------------------------------
// Dừng tại ô
// ---------------------------------------------------------------------------

export function landSpecial(state: GameState, p: PlayerState, rng: Rng): void {
  const type = state.tiles[p.position].type;
  switch (type) {
    case 'fusion':
      state.pending = { kind: 'fusion', used: 0 };
      break;
    case 'exchange':
      state.pending = { kind: 'exchange', used: 0 };
      break;
    case 'vault':
      if ((p.vault?.length ?? 0) >= ST().vault.maxActiveDeposits) log(state, `${p.name} tới Linh Khố nhưng đã có ${ST().vault.maxActiveDeposits} khoản gửi chưa đáo hạn.`, p.id, true);
      else if (p.coins < Math.min(...ST().vault.amounts)) log(state, `${p.name} tới Linh Khố nhưng không đủ linh thạch để gửi.`, p.id, true);
      else state.pending = { kind: 'vault' };
      break;
    case 'shrine':
      landShrine(state, p, rng);
      break;
    case 'spring':
      landSpring(state, p);
      break;
    case 'rift':
      // Lang Dạ Xoa Cơ (đợt 12): ở đội xuất chiến thì bỏ qua giam cầm của Khe Nứt.
      if (riftImmune(state, p)) {
        log(state, `🕳️ ${p.name} rơi vào Khe Nứt Thời Không nhưng Lang Dạ Xoa Cơ phá giam cầm: không bị kẹt.`, p.id);
        break;
      }
      p.rift = { failedRolls: 0 };
      // Kẹt ngay: lần gieo thêm (ra 1/6) của lượt này bị hủy.
      state.turnCtx.bonusPending = false;
      log(state, `🕳️ ${p.name} rơi vào Khe Nứt Thời Không: bị kẹt cho tới khi gieo ra ${ST().rift.escapeFaces.join(' hoặc ')} hoặc trả ${ST().rift.escapeCost} linh thạch.`, p.id);
      break;
    default:
      break;
  }
}

function landShrine(state: GameState, p: PlayerState, rng: Rng) {
  const cfg = ST().shrine;
  const opts = [['coins', cfg.weights.coins], ['card', cfg.weights.card], ['buff', cfg.weights.buff]] as const;
  const total = opts.reduce((s, [, w]) => s + w, 0);
  let roll = total > 0 ? rng.int(total) : 0;
  let pick: 'coins' | 'card' | 'buff' = 'coins';
  for (const [k, w] of opts) {
    if (roll < w) { pick = k; break; }
    roll -= w;
  }
  if (pick === 'card') {
    const d = pickDefinition(state, rng);
    if (d) {
      p.cards.push(newCardInstance(state, d.id, p.id));
      fxCard(state, 'reward', d.id, p.id);
      log(state, `⛩️ Thần Xã ban phúc: ${p.name} nhận thức thần ${CARD_BY_ID.get(d.id)!.displayName} (${d.rarity}).`, p.id);
      return;
    }
    credit(state, p.id, cfg.cardFallbackCoins);
    log(state, `⛩️ Thần Xã ban phúc: hết thức thần hợp lệ, ${p.name} nhận ${cfg.cardFallbackCoins} linh thạch.`, p.id);
    return;
  }
  if (pick === 'buff') {
    applyStatus(state, { statusKey: 'NEXT_BATTLE_EVENT_BUFF', sourceEventId: 'SHRINE', scope: 'PLAYER', targetId: p.id, charges: 1, appliedTurnSerial: state.turnSerial });
    log(state, `⛩️ Thần Xã ban phúc: ${p.name} được cường hóa — trận giao tranh kế tiếp mỗi thẻ +1 chiến lực.`, p.id);
    return;
  }
  const coins = cfg.coins[rng.int(cfg.coins.length)];
  credit(state, p.id, coins);
  log(state, `⛩️ Thần Xã ban phúc: ${p.name} nhận ${coins} linh thạch.`, p.id);
}

/** Hiệu ứng sự kiện bất lợi CỦA BẢN THÂN (người chơi hoặc thẻ của mình). */
export function adverseStatusesOf(state: GameState, p: PlayerState) {
  const keys = new Set(ST().spring.cleanseStatuses as EventStatusKey[]);
  const own = new Set(p.cards.map((c) => c.id));
  return state.statuses.filter((s) => keys.has(s.statusKey) && ((s.scope === 'PLAYER' && s.targetId === p.id) || (s.scope === 'CARD' && own.has(s.targetId))));
}

function landSpring(state: GameState, p: PlayerState) {
  const bad = adverseStatusesOf(state, p);
  state.statuses = state.statuses.filter((s) => !bad.includes(s));
  let reset = 0;
  if (ST().spring.resetCooldowns) {
    for (const c of p.cards) {
      if (Object.values(c.cooldowns).some((t) => t > p.turnCount)) reset++;
      c.cooldowns = {};
    }
  }
  const parts: string[] = [];
  if (reset) parts.push(`làm mới hồi chiêu ${reset} thức thần`);
  if (bad.length) parts.push(`xóa ${bad.length} hiệu ứng bất lợi`);
  log(state, parts.length ? `💧 Suối Linh Tuyền: ${p.name} ${parts.join(', ')}.` : `💧 Suối Linh Tuyền: ${p.name} không có hiệu ứng nào cần thanh tẩy.`, p.id);
}

/**
 * Hoa Điểu Quyển (đợt 23): đi bộ `steps` ô từ `from` khi thẻ ở đội xuất chiến. Mỗi lần gặp Suối Linh Tuyền: hưởng hiệu ứng ô
 * mà không cần dừng, và thẻ được nạp +springPassBoost cho trận kế tiếp (không cộng dồn). Dừng đúng ô cũng được nạp;
 * `lastTile` = true khi ô cuối không được xử lý ở nơi khác (bước tiến của Tu Tá Chi Nam).
 */
export function springPass(state: GameState, p: PlayerState, from: number, steps: number, lastTile: boolean) {
  const cards = activeSkillCards(state, p, SPRING_PASS_KEY);
  if (!cards.length) return;
  for (let k = 1; k <= steps; k++) {
    if (state.tiles[(from + k) % state.tiles.length].type !== 'spring') continue;
    if (k < steps || lastTile) landSpring(state, p);
    for (const c of cards) c.primed = true;
    log(state, `🌸 ${p.name}: Hoa Điểu Quyển hấp thụ Suối Linh Tuyền, +${RULES.skills.springPassBoost} chiến lực ở trận kế tiếp.`, p.id);
  }
}

/** Ô không bao giờ bị Hoa Điểu Quyển biến đổi: Xuất phát, lãnh địa, Boss và ô đang là suối. */
const BLOOM_EXCLUDED = new Set<TileType>(['start', 'territory', 'boss', 'spring']);

/**
 * Hoa Điểu Quyển (đợt 29): đầu lượt của chủ thẻ (thẻ ở đội xuất chiến), RULES.skills.springBloomTiles ô ngẫu nhiên tạm thành
 * Suối Linh Tuyền cho mọi người, tới đầu lượt kế tiếp của chủ thì trở lại ô cũ rồi mới chọn ô mới (không tích lũy cả bàn cờ).
 * Chủ đã bỏ cuộc thì ô cũng trở lại. Khe Nứt đang giam người thì không chọn. RNG server có muối, không lệch luồng chính.
 */
export function springBloom(state: GameState, p: PlayerState) {
  for (const t of state.tiles) {
    if (!t.bloom || (t.bloom.ownerId !== p.id && state.players.some((x) => x.id === t.bloom!.ownerId))) continue;
    t.type = t.bloom.was;
    delete t.bloom;
  }
  if (!activeSkillCards(state, p, SPRING_PASS_KEY).length) return;
  const held = new Set(state.players.filter((x) => x.rift).map((x) => x.position));
  const pool = state.tiles.filter((t) => !BLOOM_EXCLUDED.has(t.type) && !(t.type === 'rift' && held.has(t.index)));
  const rand = saltedRand(state.rngState, `bloom:${state.turnSerial}:${p.id}`);
  const picked: Tile[] = [];
  while (picked.length < RULES.skills.springBloomTiles && pool.length) picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  if (!picked.length) return;
  picked.sort((a, b) => a.index - b.index);
  const names = picked.map((t) => `ô ${t.index} (${TILE_META[t.type].label})`).join(' và ');
  for (const t of picked) {
    t.bloom = { ownerId: p.id, was: t.type };
    t.type = 'spring';
  }
  log(state, `🌸 ${p.name}: Hoa Điểu Quyển biến ${names} thành Suối Linh Tuyền tới lượt sau.`, p.id);
}

// ---------------------------------------------------------------------------
// Hành động
// ---------------------------------------------------------------------------

export function doFuse(state: GameState, p: PlayerState, cardIds: string[], rng: Rng) {
  const pend = needPending(state, 'fusion');
  const cfg = ST().fusion;
  if (pend.used >= cfg.maxPerVisit) throw new GameError('FUSION_USED', 'Đã dung hợp ở lần ghé này');
  if (new Set(cardIds).size !== cardIds.length) throw new GameError('BAD_CARD', 'Thẻ bị trùng');
  const cards = cardIds.map((id) => {
    const c = p.cards.find((x) => x.id === id);
    if (!c) throw new GameError('BAD_CARD', 'Thẻ không thuộc về bạn');
    if (!tradableCard(state, c)) throw new GameError('BAD_CARD', 'Chỉ dùng thẻ dự bị/xuất chiến, không trấn thủ hoặc bị khóa');
    return c;
  });
  const rarity = cards.length ? CARD_BY_ID.get(cards[0].definitionId)!.rarity : null;
  if (!rarity || cards.some((c) => CARD_BY_ID.get(c.definitionId)!.rarity !== rarity)) throw new GameError('BAD_CARD', 'Các thẻ phải cùng độ hiếm');
  const next = NEXT_RARITY[rarity];
  if (!next) throw new GameError('BAD_CARD', 'Độ hiếm này không thể dung hợp');
  const base = cfg.inputCount[rarity as 'R' | 'SR'];
  // EVT26 Linh Hợp Thiên Cơ: phiếu giảm nguyên liệu (không giảm dưới requiredCount, không cộng dồn). Chỉ tiêu khi dùng thật.
  const reduced = fusionNeed(state, p, rarity as 'R' | 'SR');
  const useCoupon = reduced < base && cards.length === reduced;
  const need = useCoupon ? reduced : base;
  if (cards.length !== need) throw new GameError('BAD_COUNT', reduced < base ? `Cần ${reduced} (phiếu Linh Hợp) hoặc ${base} thẻ ${rarity}` : `Cần đúng ${need} thẻ ${rarity}`);
  if (p.cards.length - need + 1 < RULES.merchant.minCardsAfterSell) throw new GameError('TOO_FEW_CARDS', `Phải giữ tối thiểu ${RULES.merchant.minCardsAfterSell} thức thần`);
  const pool = validDefinitions(state, next);
  if (!pool.length) throw new GameError('SOLD_OUT', `Hết thức thần ${next} hợp lệ`);
  const def = pool[rng.int(pool.length)];
  const before = assignmentsOf(p);
  const freedActive = cards.filter((c) => c.assignment.kind === 'active').map((c) => (c.assignment as { slot: number }).slot).sort((a, b) => a - b);
  p.cards = p.cards.filter((c) => !cardIds.includes(c.id));
  dropMarks(state, cardIds);
  const inst = newCardInstance(state, def.id, p.id);
  if (freedActive.length) inst.assignment = { kind: 'active', slot: freedActive[0] };
  p.cards.push(inst);
  markOnDeploy(state, p, before);
  fxCard(state, 'reward', def.id, p.id);
  if (useCoupon) consumeCharge(state, 'FUSION_REDUCED_MATERIALS', p.id);
  pend.used += 1;
  if (pend.used >= cfg.maxPerVisit) state.pending = null;
  log(state, `🔥 ${p.name} dung hợp ${need} thẻ ${rarity}${useCoupon ? ' (phiếu Linh Hợp Thiên Cơ)' : ''} (${cards.map((c) => CARD_BY_ID.get(c.definitionId)!.displayName).join(', ')}) thành ${def.displayName} (${next}).`, p.id);
}

/** Số nguyên liệu cần cho 1 lần dung hợp (có tính phiếu EVT26 nếu đang giữ). */
export function fusionNeed(state: GameState, p: PlayerState, rarity: 'R' | 'SR'): number {
  const base = ST().fusion.inputCount[rarity];
  const st = findStatus(state, 'FUSION_REDUCED_MATERIALS', p.id);
  if (!st) return base;
  const min = Number(EVENT_BY_ID.get(st.sourceEventId)?.params.requiredCount ?? 2);
  return Math.max(2, Math.min(base, min));
}

export function doExchange(state: GameState, p: PlayerState, cardId: string, rng: Rng) {
  const pend = needPending(state, 'exchange');
  const cfg = ST().exchange;
  if (pend.used >= cfg.maxPerVisit) throw new GameError('EXCHANGE_USED', 'Đã hoán linh ở lần ghé này');
  const c = p.cards.find((x) => x.id === cardId);
  if (!c) throw new GameError('BAD_CARD', 'Thẻ không thuộc về bạn');
  if (!tradableCard(state, c)) throw new GameError('BAD_CARD', 'Chỉ dùng thẻ dự bị/xuất chiến, không trấn thủ hoặc bị khóa');
  const old = CARD_BY_ID.get(c.definitionId)!;
  const pool = validDefinitions(state, old.rarity).filter((d) => d.id !== old.id);
  if (!pool.length) throw new GameError('SOLD_OUT', `Không còn thức thần ${old.rarity} khác để đổi`);
  const def = pool[rng.int(pool.length)];
  const before = assignmentsOf(p);
  const assignment: CardAssignment = structuredClone(c.assignment);
  p.cards = p.cards.filter((x) => x.id !== cardId);
  dropMarks(state, [cardId]);
  const inst = newCardInstance(state, def.id, p.id);
  inst.assignment = assignment;
  p.cards.push(inst);
  markOnDeploy(state, p, before);
  fxCard(state, 'trade', def.id, p.id);
  pend.used += 1;
  if (pend.used >= cfg.maxPerVisit) state.pending = null;
  log(state, `🔁 ${p.name} hoán linh ${old.displayName} lấy ${def.displayName} (${def.rarity}).`, p.id);
}

export function vaultPayout(amount: number, rate = ST().vault.interestRate) {
  return amount + Math.floor(amount * rate);
}

/** Lãi suất cho lần gửi kế tiếp: EVT28 (phiếu VAULT_NEXT_RATE) nâng lên rateBasisPoints nếu cao hơn mức cơ bản (không cộng dồn). */
export function vaultRateFor(state: GameState, p: PlayerState): { rate: number; token: boolean } {
  const base = ST().vault.interestRate;
  const st = findStatus(state, 'VAULT_NEXT_RATE', p.id);
  if (!st) return { rate: base, token: false };
  const bp = Number(EVENT_BY_ID.get(st.sourceEventId)?.params.rateBasisPoints ?? 0);
  return { rate: Math.max(base, bp / 10000), token: true };
}

export function doVaultDeposit(state: GameState, p: PlayerState, amount: number) {
  needPending(state, 'vault');
  const cfg = ST().vault;
  if (!cfg.amounts.includes(amount)) throw new GameError('BAD_AMOUNT', 'Mức gửi không hợp lệ');
  if ((p.vault?.length ?? 0) >= cfg.maxActiveDeposits) throw new GameError('VAULT_FULL', `Tối đa ${cfg.maxActiveDeposits} khoản gửi chưa đáo hạn`);
  if (p.coins < amount) throw new GameError('NO_FUNDS', 'Không đủ linh thạch');
  p.coins -= amount;
  const { rate, token } = vaultRateFor(state, p);
  if (token) consumeCharge(state, 'VAULT_NEXT_RATE', p.id);
  const dep = { amount, payout: vaultPayout(amount, rate), depositedRound: state.tableRound, maturesAtRound: state.tableRound + cfg.roundsToMature };
  (p.vault ??= []).push(dep);
  state.pending = null;
  const late = dep.maturesAtRound > RULES.gameEnd.maxTableRounds;
  log(
    state,
    `🏦 ${p.name} gửi ${amount} linh thạch vào Linh Khố (lãi ${Math.round(rate * 100)}%): nhận ${dep.payout} (+${dep.payout - amount}) đầu lượt ở vòng bàn ${dep.maturesAtRound}` +
      (late ? ` — sau vòng cuối ${RULES.gameEnd.maxTableRounds}, nếu trận kết thúc trước chỉ hoàn gốc ${amount}.` : '.'),
    p.id,
    true,
  );
}

/** Đầu lượt cá nhân: trả các khoản Linh Khố đã đáo hạn (qua credit: trả nợ trước). */
export function payMaturedVault(state: GameState, p: PlayerState) {
  if (!p.vault?.length) return;
  const due = p.vault.filter((v) => state.tableRound >= v.maturesAtRound);
  if (!due.length) return;
  const total = settleVault(state, p, due);
  const principal = due.reduce((s, v) => s + v.amount, 0);
  log(state, `🏦 Linh Khố đáo hạn: ${p.name} nhận ${total} linh thạch (gốc ${principal} + lãi ${total - principal}).`, p.id, true);
}

/**
 * EVENT_SYSTEM_35 §3.2: trận kết thúc trước hạn -> hoàn GỐC (không lãi) các khoản chưa đáo hạn trước khi xét linh thạch
 * ở tie-break. Không tạo lượt/VP mới.
 */
export function refundVaultAtEnd(state: GameState) {
  const vp = state.players.map((x) => x.achievementVP); // hoàn gốc không được sinh VP (vd. Bì Sa Thiên Môn)
  for (const p of state.players) {
    if (!p.vault?.length) continue;
    const principal = p.vault.reduce((s, v) => s + v.amount, 0);
    p.vault = [];
    credit(state, p.id, principal);
    log(state, `🏦 Kết thúc trận: Linh Khố hoàn gốc ${principal} linh thạch cho ${p.name} (chưa đáo hạn, không lãi).`, p.id, true);
  }
  state.players.forEach((x, i) => (x.achievementVP = vp[i]));
}

// ---------------------------------------------------------------------------
// Khe Nứt Thời Không
// ---------------------------------------------------------------------------

/** Kẹt thật sự: có cờ kẹt VÀ vẫn đứng trên ô Khe Nứt (bị hoán đổi/dịch chuyển đi chỗ khác thì hết kẹt). */
export function isStuck(state: GameState, p: PlayerState): boolean {
  if (!p.rift) return false;
  if (state.tiles[p.position]?.type !== 'rift') {
    p.rift = null;
    return false;
  }
  // Lang Dạ Xoa Cơ (đợt 12): đưa vào đội xuất chiến khi đang kẹt -> được thả ngay.
  if (riftImmune(state, p)) {
    p.rift = null;
    log(state, `🕳️ Lang Dạ Xoa Cơ phá giam cầm: ${p.name} thoát Khe Nứt Thời Không.`, p.id);
    return false;
  }
  return true;
}

export function doRiftPay(state: GameState, p: PlayerState) {
  if (!isStuck(state, p)) throw new GameError('NOT_STUCK', 'Bạn không bị kẹt');
  const cost = ST().rift.escapeCost;
  if (p.coins < cost) throw new GameError('NO_FUNDS', 'Không đủ linh thạch');
  debitAvailable(state, p.id, cost);
  p.rift = null;
  log(state, `🕳️ ${p.name} trả ${cost} linh thạch để thoát Khe Nứt Thời Không.`, p.id);
}

/**
 * Gieo khi đang kẹt: ra mặt thoát -> thoát và đi bình thường (true).
 * Trượt -> đứng yên (false); lần trượt thứ maxStuckTurns thì được thả và đi luôn theo số vừa gieo (true).
 */
export function riftRollEscapes(state: GameState, p: PlayerState, face: number): boolean {
  const cfg = ST().rift;
  if (cfg.escapeFaces.includes(face)) {
    p.rift = null;
    log(state, `🕳️ ${p.name} gieo ra ${face}: thoát khỏi Khe Nứt Thời Không!`, p.id);
    return true;
  }
  const failed = (p.rift?.failedRolls ?? 0) + 1;
  if (failed >= cfg.maxStuckTurns) {
    p.rift = null;
    log(state, `🕳️ ${p.name} gieo ${face}, đã kẹt ${failed} lượt: khe nứt khép lại, được đi tiếp.`, p.id);
    return true;
  }
  p.rift = { failedRolls: failed };
  log(state, `🕳️ ${p.name} gieo ${face}: vẫn kẹt trong Khe Nứt Thời Không (${failed}/${cfg.maxStuckTurns}).`, p.id);
  return false;
}
