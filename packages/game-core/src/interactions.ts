import { CARD_BY_ID, CARD_DEFINITIONS, EVENT_BY_ID, REGION_BY_ID, RULES } from './config';
import { GameError, fxCard, getPlayer, log } from './ctx';
import { TILE_META } from './board';
import { newCardInstance } from './cards';
import { battleLimitReached, canGrant, chargeMandatory, consumeCharge, credit, findStatus, hasGlobal, isLocked, isUsable, justAcquired, markBattle, rarityWeightsAt, territoryOf, tollQuote, upgradeBlocked, upgradeCost, validDefinitions } from './economy';
import { consumePrime, consumeSong, songOnPveLoss, lossGrowth, mapleStop, assignmentsOf, leaveTile, markOnDeploy, triggerMarks, activeSkillCards, discountOptions, hasMerchantRefresh, pvePostBattle } from './mapskills';
import { consumeBattleStatuses, drawAndResolveEvent, hasLossDraw } from './events';
import { capturePriceOf, sideSetup, startBattle, usableActive } from './pvp';
import { hasDrawWin, resolveSkills, reviveFirstLoss, saltedRand, type SSide } from './skills';
import { traceFromSkills } from './trace';
import { fusionNeed, landSpecial, springPass, vaultPayout, vaultRateFor } from './specialtiles';
import type { Rng } from './rng';
import type { Rarity } from './schemas';
import type { CardInstance, GameState, PendingActionView, PlayerState } from './types';

/** Tương tác ô M2: triệu hồi, thương hội, yêu quái, dịch chuyển, lãnh địa; đổi đội/trấn thủ. */

const TIERS: Rarity[] = ['R', 'SR', 'SSR'];

/** Chọn 1 definition hợp lệ: tier theo trọng số rồi tới thẻ (x2 hệ có mặt trong 4 vùng). Tier hết thì thử tier khác. */
export function pickDefinition(state: GameState, rng: Rng, exclude: ReadonlySet<string> = new Set(), bonus: { SR: number; SSR: number } = { SR: 0, SSR: 0 }): { id: string; rarity: Rarity } | null {
  const elements = new Set(state.regionIds.map((id) => REGION_BY_ID.get(id)!.element));
  const pools = TIERS.map((r) => ({ r, pool: validDefinitions(state, r).filter((d) => !exclude.has(d.id)) })).filter((x) => x.pool.length > 0);
  if (!pools.length) return null;
  const weights = rarityWeightsAt(state.tableRound, bonus);
  const tierW = pools.map((x) => weights[x.r as 'R' | 'SR' | 'SSR']);
  let t = rng.int(tierW.reduce((a, b) => a + b, 0));
  let chosen = pools[pools.length - 1];
  for (let i = 0; i < pools.length; i++) {
    if (t < tierW[i]) { chosen = pools[i]; break; }
    t -= tierW[i];
  }
  const w = chosen.pool.map((d) => (d.elements.some((e) => elements.has(e)) ? RULES.matchingRegionWeightMultiplier : 1));
  let k = rng.int(w.reduce((a, b) => a + b, 0));
  for (let i = 0; i < w.length; i++) {
    if (k < w[i]) return { id: chosen.pool[i].id, rarity: chosen.r };
    k -= w[i];
  }
  return { id: chosen.pool[0].id, rarity: chosen.r };
}

export const merchantPrice = (state: GameState, definitionId: string) => {
  const base = RULES.merchant.prices[CARD_BY_ID.get(definitionId)!.rarity as 'R'];
  return hasGlobal(state, 'MERCHANT_DISCOUNT') ? Math.floor(base / 2) : base;
};

export const purchaseQuote = (state: GameState, playerId: string, base: number) => {
  const disc = findStatus(state, 'TERRITORY_DISCOUNT', playerId) ? Math.floor(base / 2) : null;
  return { base, discounted: disc };
};

/** Gọi sau khi người chơi dừng ở 1 ô (gieo xúc xắc, EVT05, dịch chuyển). Không xử lý Boss (engine lo). */
export function landOn(state: GameState, p: PlayerState, rng: Rng, opts: { viaEvent?: boolean } = {}) {
  const tile = state.tiles[p.position];
  state.landing = { serial: (state.landing?.serial ?? 0) + 1, playerId: p.id, tile: p.position };
  triggerMarks(state, p);
  switch (tile.type) {
    case 'summon': {
      // Đợt 12: Hoa Điểu Quyển không còn "rút 2 giữ 1".
      // EVT35 Linh Khí Thịnh Thế: rút 1 + bonusChoices ứng viên khác tên (tối đa maxCandidates), giữ 1 (pending summonPick).
      const extra = hasGlobal(state, 'SUMMON_EXTRA_CHOICE') ? summonCandidates(state, rng) : null;
      if (extra && extra.length >= 2) {
        state.pending = { kind: 'summonPick', options: extra };
        log(state, `${p.name} triệu hồi (Linh Khí Thịnh Thế): chọn 1 trong ${extra.length} thức thần.`, p.id);
        break;
      }
      const pick = extra ? (extra.length ? { id: extra[0], rarity: CARD_BY_ID.get(extra[0])!.rarity } : null) : pickDefinition(state, rng);
      if (!pick) {
        credit(state, p.id, 50);
        log(state, `${p.name} triệu hồi: hết thẻ hợp lệ, nhận 50 linh thạch.`, p.id);
        break;
      }
      const inst = newCardInstance(state, pick.id, p.id);
      p.cards.push(inst);
      fxCard(state, 'summon', pick.id, p.id);
      log(state, `${p.name} triệu hồi được ${CARD_BY_ID.get(pick.id)!.displayName} (${pick.rarity}).`, p.id);
      break;
    }
    case 'event':
      drawAndResolveEvent(state, p, rng);
      break;
    case 'monster':
    {
      // 3 thức thần R ngẫu nhiên từ kho (nhẹ nhàng); chiến lực ẩn tới khi giao tranh.
      const pool = CARD_DEFINITIONS.filter((d) => d.rarity === 'R');
      const picks = rng.sample(pool, 3);
      // Đợt 19: quái mạnh dần theo vòng bàn (+bonus chiến lực mỗi thẻ, rules.monster.roundPowerBonus).
      const bonus = monsterRoundBonus(state.tableRound);
      state.pending = { kind: 'monster', powers: picks.map((d) => d.basePower + bonus), cardIds: picks.map((d) => d.id) };
      break;
    }
    case 'merchant': {
      const offers = merchantOffers(state, rng, p);
      if (!offers.length) log(state, 'Thương hội hết hàng hợp lệ.', p.id);
      else state.pending = { kind: 'merchant', offers, refreshed: false, bought: false };
      break;
    }
    case 'territory': {
      const t = territoryOf(state, tile.regionSlot!);
      if (!t.ownerId) state.pending = { kind: 'buy', territorySlot: t.regionSlot };
      else if (t.ownerId === p.id) {
        const c = RULES.territory.ownVisitCoins[String(t.level)] ?? 0;
        credit(state, p.id, c);
        log(state, `${p.name} về lãnh địa của mình${c ? `, nhận ${c} linh thạch` : ' (cấp 0)'}.`, p.id);
        // Đợt 9: hỏi nâng cấp ngay khi về (trước đây chỉ có trong bảng Lãnh địa ở bước quản lý, dễ bị bỏ lỡ).
        if (t.level < 3 && !justAcquired(state, t) && !state.turnCtx.upgradeUsed && !upgradeBlocked(state, p.id)) state.pending = { kind: 'upgrade', territorySlot: t.regionSlot };
      } else {
        // Lãnh địa đối thủ: tự động nộp phí trước, rồi giao tranh (không còn lựa chọn).
        payTollAuto(state, p, t);
        if (!battleLimitReached(state) && usableActive(state, p).length > 0) startBattle(state, 'WAR', p.id, t.ownerId!, t.regionSlot);
        else log(state, `${p.name} không thể giao tranh, chỉ nộp phí.`, p.id);
      }
      break;
    }
    case 'teleport':
      if (!opts.viaEvent) state.pending = { kind: 'teleport' };
      break;
    case 'fusion':
    case 'arena':
    case 'vault':
    case 'shrine':
    case 'spring':
    case 'rift':
      landSpecial(state, p, rng);
      break;
    default:
      break;
  }
}

/** EVT35: k ứng viên khác definition, cùng RNG triệu hồi gốc (tier + x2 hệ vùng), không cấp thẻ. */
function summonCandidates(state: GameState, rng: Rng): string[] {
  const st = state.statuses.find((x) => x.statusKey === 'SUMMON_EXTRA_CHOICE' && x.scope === 'GLOBAL');
  const params = st ? EVENT_BY_ID.get(st.sourceEventId)?.params : undefined;
  const k = Math.min(Number(params?.maxCandidates ?? 3), 1 + Number(params?.bonusChoices ?? 1));
  const out: string[] = [];
  const ex = new Set<string>();
  for (let i = 0; i < k; i++) {
    const pick = pickDefinition(state, rng, ex);
    if (!pick) break;
    ex.add(pick.id);
    out.push(pick.id);
  }
  return out;
}

/** Thanh Oa Từ Khí xuất chiến (đợt 29): cộng trọng số SR/SSR cho hàng chào bán (nhiều bản không cộng dồn). */
export function merchantOffers(state: GameState, rng: Rng, p?: PlayerState): string[] {
  const bonus = p && hasMerchantRefresh(state, p) ? RULES.skills.merchantRarityBonus : undefined;
  const offers: string[] = [];
  const ex = new Set<string>();
  for (let i = 0; i < RULES.merchant.offerCount; i++) {
    const pick = pickDefinition(state, rng, ex, bonus);
    if (!pick) break;
    ex.add(pick.id);
    offers.push(pick.id);
  }
  return offers;
}

export function doMerchantRefresh(state: GameState, p: PlayerState, rng: Rng) {
  const pend = needPending(state, 'merchant');
  if (!hasMerchantRefresh(state, p)) throw new GameError('NO_SKILL', 'Cần Thanh Oa Từ Khí xuất chiến');
  if (pend.refreshed) throw new GameError('REFRESHED', 'Chỉ làm mới 1 lần mỗi lần ghé');
  if (pend.bought) throw new GameError('ALREADY_BOUGHT', 'Đã mua, không làm mới được');
  const offers = merchantOffers(state, rng, p);
  pend.offers = offers;
  pend.refreshed = true;
  log(state, `${p.name} làm mới danh sách thương hội.`, p.id);
}

export function doSummonChoose(state: GameState, p: PlayerState, index: number) {
  const pend = needPending(state, 'summonPick');
  let defId = pend.options[index];
  if (!defId) throw new GameError('BAD_OFFER', 'Lựa chọn không hợp lệ');
  state.pending = null;
  // EVT35: hết bản lúc xác nhận -> lấy ứng viên hợp lệ khác trong cùng lựa chọn (không rút lại), hết hẳn mới 50 linh thạch.
  if (!canGrant(state, defId)) defId = pend.options.find((o) => canGrant(state, o)) ?? defId;
  if (!canGrant(state, defId)) {
    credit(state, p.id, 50);
    log(state, `${p.name} triệu hồi: thẻ đã hết bản, nhận 50 linh thạch.`, p.id);
    return;
  }
  p.cards.push(newCardInstance(state, defId, p.id));
  fxCard(state, 'summon', defId, p.id);
  log(state, `${p.name} chọn triệu hồi ${CARD_BY_ID.get(defId)!.displayName} (${CARD_BY_ID.get(defId)!.rarity}).`, p.id);
}

/** Tu Tá Chi Nam: tiến 0–2 ô, không kích hoạt ô mới. Trả về số lần qua/dừng Xuất phát (engine trao thưởng START, đợt 9). */
export function doPostMove(state: GameState, p: PlayerState, steps: number): number {
  needPending(state, 'postMove');
  state.pending = null;
  if (steps > 0 && !state.turnCtx.postMoveUsed) {
    const from = p.position;
    steps = mapleStop(state, p, from, steps).steps; // Quỷ Nữ Hồng Diệp: đi bộ qua lá phong phải dừng
    const raw = p.position + steps;
    p.position = raw % state.tiles.length; // không kích hoạt ô
    leaveTile(state, p, from);
    springPass(state, p, from, steps, true); // Hoa Điểu Quyển (đợt 23): bước tiến không xử lý ô nên ô cuối cũng tính
    triggerMarks(state, p); // Bỉ Ngạn Hoa: tiến vào ô có dấu vẫn tính
    state.turnCtx.postMoveUsed = true;
    if (state.turnCtx.met?.length) state.turnCtx.encounterDone = true; // vừa thách đấu xong mà rời ô: không mở gặp mặt mới ở ô đến
    log(state, `${p.name} tiến thêm ${steps} ô sau chiến thắng (không kích hoạt ô).`, p.id);
    return Math.floor(raw / state.tiles.length);
  }
  return 0;
}

/** Chọn giá theo nguồn giảm giá (tối đa 1). source undefined = không giảm. */
export function priceWith(state: GameState, p: PlayerState, kind: 'buy' | 'upgrade', slot: number, base: number, source: string | undefined): { price: number; source: string | null } {
  if (!source) return { price: base, source: null };
  const d = discountOptions(state, p, kind, slot, base).find((x) => x.source === source);
  if (!d) throw new GameError('BAD_DISCOUNT', 'Nguồn giảm giá không hợp lệ');
  return { price: d.price, source };
}

export function summaryOfTile(state: GameState, p: PlayerState) {
  return TILE_META[state.tiles[p.position].type].label;
}

function needPending<K extends NonNullable<GameState['pending']>['kind']>(state: GameState, kind: K) {
  if (!state.pending || state.pending.kind !== kind) throw new GameError('NO_PENDING', 'Không có tương tác này lúc này');
  return state.pending as Extract<NonNullable<GameState['pending']>, { kind: K }>;
}

export function doBuyTerritory(state: GameState, p: PlayerState, discount?: string) {
  const pend = needPending(state, 'buy');
  const t = territoryOf(state, pend.territorySlot);
  if (t.ownerId) throw new GameError('OWNED', 'Lãnh địa đã có chủ');
  const { price, source } = priceWith(state, p, 'buy', t.regionSlot, RULES.territory.purchasePrice, discount);
  if (p.coins < price) throw new GameError('NO_FUNDS', 'Không đủ linh thạch');
  if (source === 'EVT04') consumeCharge(state, 'TERRITORY_DISCOUNT', p.id);
  p.coins -= price;
  t.ownerId = p.id;
  t.level = 1;
  t.acquiredTurn = state.turnSerial;
  state.pending = null;
  state.claim = { serial: (state.claim?.serial ?? 0) + 1, playerId: p.id, regionSlot: t.regionSlot, kind: 'buy', price };
  log(state, `${p.name} mua lãnh địa ${REGION_BY_ID.get(t.regionId)!.name} với ${price} linh thạch.${p.cards.some((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot) ? '' : ' (Chưa có trấn thủ)'}`, p.id);
}

export function doPayToll(state: GameState, p: PlayerState) {
  const pend = needPending(state, 'toll');
  const t = territoryOf(state, pend.territorySlot);
  state.pending = null;
  payTollAuto(state, p, t);
}

export function payTollAuto(state: GameState, p: PlayerState, t: ReturnType<typeof territoryOf>) {
  if (!t.ownerId || t.ownerId === p.id) return;
  const owner = getPlayer(state, t.ownerId);
  if (findStatus(state, 'BLOCK_TERRITORY_TOLL', String(t.regionSlot))) {
    log(state, `${owner.name} bị phong tỏa thu phí: ${p.name} không phải trả.`, p.id);
    return;
  }
  if (consumeCharge(state, 'WAIVE_TOLL', p.id)) {
    log(state, `${p.name} dùng ưu đãi miễn phí qua đường tại lãnh địa của ${owner.name}.`, p.id);
    return;
  }
  const toll = tollQuote(state, t);
  const r = chargeMandatory(state, p.id, owner.id, toll);
  log(state, `${p.name} nộp phí ${toll} cho ${owner.name}${r.debt ? ` (trả ${r.paid}, ghi nợ ${r.debt})` : ''}.`, p.id);
}

export function doMerchantBuy(state: GameState, p: PlayerState, offerIndex: number) {
  const pend = needPending(state, 'merchant');
  const max = RULES.merchant.maxPurchasesPerVisit;
  if ((pend.boughtCount ?? (pend.bought ? 1 : 0)) >= max) throw new GameError('ALREADY_BOUGHT', `Chỉ được mua tối đa ${max} thẻ mỗi lần ghé`);
  const defId = pend.offers[offerIndex];
  if (!defId) throw new GameError('BAD_OFFER', 'Thẻ chào bán không tồn tại');
  if (!canGrant(state, defId)) throw new GameError('SOLD_OUT', 'Thẻ đã hết bản hợp lệ');
  const price = merchantPrice(state, defId);
  if (p.coins < price) throw new GameError('NO_FUNDS', 'Không đủ linh thạch');
  p.coins -= price;
  p.cards.push(newCardInstance(state, defId, p.id));
  fxCard(state, 'buy', defId, p.id);
  // Đợt 9 (Toàn): mua được nhiều thẻ mỗi lần ghé (tối đa merchant.maxPurchasesPerVisit); thẻ đã mua rời quầy.
  pend.bought = true;
  pend.boughtCount = (pend.boughtCount ?? 0) + 1;
  pend.offers = pend.offers.filter((_, i) => i !== offerIndex);
  log(state, `${p.name} mua ${CARD_BY_ID.get(defId)!.displayName} với ${price} linh thạch.`, p.id);
  if (!pend.offers.length || pend.boughtCount >= RULES.merchant.maxPurchasesPerVisit) state.pending = null;
}

export const sellPrice = (defId: string) => Math.floor(RULES.merchant.prices[CARD_BY_ID.get(defId)!.rarity as 'R'] * RULES.merchant.sellRatio);

/** Thương hội: bán thẻ dự bị lấy linh thạch (không bán thẻ đang xuất chiến/trấn thủ/khóa; giữ tối thiểu số thẻ). */
export function doMerchantSell(state: GameState, p: PlayerState, cardId: string) {
  needPending(state, 'merchant');
  const c = p.cards.find((x) => x.id === cardId);
  if (!c) throw new GameError('BAD_CARD', 'Thẻ không thuộc về bạn');
  if (c.assignment.kind !== 'reserve') throw new GameError('BAD_CARD', 'Chỉ bán thẻ dự bị (không xuất chiến/trấn thủ)');
  if (isLocked(state, c.id)) throw new GameError('BAD_CARD', 'Thẻ đang bị khóa');
  if (p.cards.length <= RULES.merchant.minCardsAfterSell) throw new GameError('TOO_FEW_CARDS', `Phải giữ tối thiểu ${RULES.merchant.minCardsAfterSell} thức thần`);
  const price = sellPrice(c.definitionId);
  p.cards = p.cards.filter((x) => x.id !== cardId);
  credit(state, p.id, price);
  log(state, `${p.name} bán ${CARD_BY_ID.get(c.definitionId)!.displayName} cho Thương hội, nhận ${price} linh thạch.`, p.id);
}

export function teleportSlots(state: GameState): number[] {
  return state.territories.map((t) => t.regionSlot);
}

export function doTeleport(state: GameState, p: PlayerState, slot: number): void {
  needPending(state, 'teleport');
  const t = state.territories.find((x) => x.regionSlot === slot);
  if (!t) throw new GameError('BAD_TARGET', 'Lãnh địa không hợp lệ');
  state.pending = null;
  p.position = t.tileIndex; // không thưởng START
  state.turnCtx.displaced = true;
  log(state, `${p.name} dịch chuyển tới ${REGION_BY_ID.get(t.regionId)!.name}.`, p.id);
}

const allowedMonsterCards = (state: GameState, p: PlayerState) => new Map(p.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c)).map((c) => [c.id, c]));

export interface MonsterResult {
  results: ('W' | 'L' | 'T')[];
  coins: number;
}

/** Chiến lực cộng thêm cho mỗi thẻ Yêu quái theo vòng bàn. */
export function monsterRoundBonus(tableRound: number): number {
  let b = 0;
  for (const t of RULES.monster.roundPowerBonus) if (tableRound >= t.fromRound) b = Math.max(b, t.bonus);
  return b;
}

/** Đợt 35: thưởng thắng Yêu quái tăng dần theo vòng bàn, có trần. */
export function monsterWinCoins(tableRound: number): number {
  const m = RULES.monster;
  return Math.min(Math.max(m.winCoins, m.winCoinsMax), m.winCoins + m.winCoinsPerRound * Math.max(0, tableRound - 1));
}

export function doMonsterFight(state: GameState, p: PlayerState, order: (string | null)[]): MonsterResult {
  const pend = needPending(state, 'monster');
  if (battleLimitReached(state)) throw new GameError('BATTLE_USED', 'Đã giao tranh trong lượt này');
  const ids = order.filter((x): x is string => x !== null);
  if (new Set(ids).size !== ids.length) throw new GameError('BAD_SQUAD', 'Thẻ bị trùng');
  const elig = allowedMonsterCards(state, p);
  if (ids.some((id) => !elig.has(id))) throw new GameError('BAD_SQUAD', 'Thẻ không hợp lệ (nghỉ/khóa/dự bị/trấn thủ)');
  if (ids.length === 0) throw new GameError('EMPTY_SQUAD', 'Cần ít nhất 1 thẻ xuất chiến');
  markBattle(state);
  const side = sideSetup(state, p, order, 'PVE', {});
  // Đợt 13: quái là thẻ R -> lộ hệ cho Hà Đồng (không có kỹ năng thẻ).
  const monster: SSide = { units: pend.powers.map((mp, k) => ({ cardId: `m${k}`, defId: '', key: '', base: mp, runtime: 0, elements: (CARD_BY_ID.get(pend.cardIds[k] ?? '')?.elements ?? []) as string[] })), role: 'PVE', targets: {}, sealImmune: true };
  const res = resolveSkills([side, monster], { regionId: null, regionElement: null, disableGuardBonus: false, rand: saltedRand(state.rngState, `mon${state.turnSerial}`) });
  const drawWin = hasDrawWin(side, res.sealed[0]);
  const lossDraw = hasLossDraw(state, p.id);
  consumeBattleStatuses(state, p.id, side);
  const results = pend.powers.map((_, k) => {
    if (!order[k]) return 'L' as const;
    const a = res.finals[0][k];
    const b = res.finals[1][k];
    return a > b ? ('W' as const) : a === b ? (drawWin ? ('W' as const) : ('T' as const)) : ('L' as const);
  });
  const lightWin = pend.powers.map((_, k) => !!order[k] && drawWin && res.finals[0][k] === res.finals[1][k]);
  const savedBy: (('revive' | 'event') | undefined)[] = [undefined, undefined, undefined];
  if (lossDraw) results.forEach((r, k) => { if (r === 'L' && order[k]) { results[k] = 'T'; savedBy[k] = 'event'; } });
  const rv = reviveFirstLoss(side, res.sealed[0], results.map((r, k) => r === 'L' && !!order[k]));
  if (rv >= 0) { results[rv] = 'T'; savedBy[rv] = 'revive'; }
  const wins = results.filter((r) => r === 'W').length;
  const losses = results.filter((r) => r === 'L').length;
  let coins = 0;
  let rested: string | null = null;
  // Đợt 6: thắng nhiều vị trí hơn thua là thắng (vd 1 thắng 2 hòa).
  const won = wins > losses;
  const lost = losses > wins;
  if (won) {
    coins = monsterWinCoins(state.tableRound);
    credit(state, p.id, coins);
  } else if (lost && state.settings.restEnabled) {
    const lostSlot = results.map((r, k) => (r === 'L' && order[k] ? k : -1)).find((k) => k >= 0);
    if (lostSlot !== undefined && lostSlot >= 0) {
      rested = order[lostSlot]!;
      elig.get(rested)!.restUntilTurn = p.turnCount + 1;
    }
  }
  if (lost) lossGrowth(state, p, order, (i) => res.sealed[0][i]);
  // Đợt 14: Khiêu Ca.
  consumeSong(state, p, order, (i) => res.sealed[0][i]);
  consumePrime(state, p, order, (i) => res.sealed[0][i]);
  if (lost) songOnPveLoss(state);
  const post = won || lost ? pvePostBattle(state, p, order, won, rested, (i) => res.sealed[0][i]) : [];
  state.lastMonsterBattle = {
    battleId: `mb${state.nextBossSeq++}`,
    playerId: p.id,
    powers: pend.powers.slice(),
    monsterCardIds: pend.cardIds.slice(),
    slots: pend.powers.map((_, k) => {
      const card = order[k] ? p.cards.find((c) => c.id === order[k]) : undefined;
      return { definitionId: card?.definitionId ?? null, base: side.units[k]?.base ?? 0, final: res.finals[0][k], monsterFinal: res.finals[1][k], result: results[k], saved: savedBy[k], ...(lightWin[k] ? { lightWin: true } : {}) };
    }),
    wins,
    losses,
    outcome: won ? 'WIN' : lost ? 'LOSS' : 'DRAW',
    coins,
    restCardId: rested,
    trace: traceFromSkills([side, monster], res),
  };
  state.pending = null;
  log(state, `${p.name} đánh Yêu quái (${pend.powers.join('/')}): ${results.join('/')} → ${won ? `THẮNG +${coins} linh thạch` : lost ? 'THUA' : 'HÒA'}.${post.length ? ` (${post.join('; ')})` : ''}`, p.id);
  return { results, coins };
}

export function doUpgrade(state: GameState, p: PlayerState, slot: number, discount?: string) {
  const t = territoryOf(state, slot);
  if (t.ownerId !== p.id) throw new GameError('NOT_OWNER', 'Không phải lãnh địa của bạn');
  if (p.position !== t.tileIndex) throw new GameError('NOT_HERE', 'Phải đứng tại lãnh địa của mình mới nâng cấp được');
  if (justAcquired(state, t)) throw new GameError('JUST_ACQUIRED', 'Lãnh địa vừa sở hữu trong lượt này, lượt sau mới nâng cấp được');
  if (state.turnCtx.upgradeUsed) throw new GameError('UPGRADE_USED', 'Mỗi lượt chỉ nâng cấp 1 lần');
  // EVT30 Thiên Công Đình Trệ: chặn trước khi báo giá -> không tiêu EVT04/giảm giá kỹ năng.
  if (upgradeBlocked(state, p.id)) throw new GameError('UPGRADE_BLOCKED', 'Thiên Công Đình Trệ: không thể nâng cấp lãnh địa tới hết lượt cá nhân kế tiếp');
  if (t.level >= 3) throw new GameError('MAX_LEVEL', 'Đã đạt cấp tối đa');
  const { price, source } = priceWith(state, p, 'upgrade', slot, upgradeCost(t.level), discount);
  if (p.coins < price) throw new GameError('NO_FUNDS', 'Không đủ linh thạch');
  if (source === 'EVT04') consumeCharge(state, 'TERRITORY_DISCOUNT', p.id);
  p.coins -= price;
  t.level += 1;
  state.turnCtx.upgradeUsed = true;
  log(state, `${p.name} nâng lãnh địa ${REGION_BY_ID.get(t.regionId)!.name} lên cấp ${t.level} (${price} linh thạch).`, p.id);
}

// ---------------------------------------------------------------------------
// Đội xuất chiến & trấn thủ (mỗi thẻ chỉ ở 1 nơi)
// ---------------------------------------------------------------------------

function ownCards(p: PlayerState, ids: string[]): CardInstance[] {
  if (new Set(ids).size !== ids.length) throw new GameError('BAD_SQUAD', 'Thẻ bị trùng');
  return ids.map((id) => {
    const c = p.cards.find((x) => x.id === id);
    if (!c) throw new GameError('BAD_CARD', 'Thẻ không thuộc về bạn');
    return c;
  });
}

export function doSetTeam(state: GameState, p: PlayerState, order: (string | null)[]) {
  const ids = order.filter((x): x is string => x !== null);
  const cards = ownCards(p, ids);
  for (const c of cards) {
    if (c.assignment.kind !== 'active' && !isUsable(state, c)) throw new GameError('BAD_CARD', 'Thẻ đang nghỉ hoặc bị khóa');
    if (isLocked(state, c.id) && c.assignment.kind !== 'active') throw new GameError('BAD_CARD', 'Thẻ bị khóa');
  }
  const before = assignmentsOf(p);
  for (const c of p.cards) if (c.assignment.kind === 'active' && !ids.includes(c.id)) c.assignment = { kind: 'reserve' };
  order.forEach((id, slot) => {
    if (id) ownCards(p, [id])[0].assignment = { kind: 'active', slot };
  });
  markOnDeploy(state, p, before);
}

export function doSetGarrison(state: GameState, p: PlayerState, slot: number, cardIds: string[]) {
  const t = territoryOf(state, slot);
  if (t.ownerId !== p.id) throw new GameError('NOT_OWNER', 'Không phải lãnh địa của bạn');
  if (cardIds.length > RULES.territory.garrisonSlots) throw new GameError('TOO_MANY', 'Tối đa 3 thẻ trấn thủ');
  const cards = ownCards(p, cardIds);
  for (const c of cards) {
    const here = c.assignment.kind === 'garrison' && c.assignment.territorySlot === slot;
    if (!here && !isUsable(state, c)) throw new GameError('BAD_CARD', 'Thẻ đang nghỉ hoặc bị khóa');
  }
  const before = assignmentsOf(p);
  for (const c of p.cards) if (c.assignment.kind === 'garrison' && c.assignment.territorySlot === slot && !cardIds.includes(c.id)) c.assignment = { kind: 'reserve' };
  cards.forEach((c, i) => (c.assignment = { kind: 'garrison', territorySlot: slot, slot: i }));
  markOnDeploy(state, p, before);
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

export function pendingView(state: GameState, viewerId?: string | null): PendingActionView | null {
  const pd = state.pending;
  if (!pd) return null;
  const cur = state.turnOrder[state.currentTurnIndex];
  switch (pd.kind) {
    case 'monster':
      return { kind: 'monster' };
    case 'eventPick':
      return { kind: 'eventPick', pickOptions: pd.options };
    case 'summonPick':
      return { kind: 'summonPick', pickOptions: pd.options };
    case 'postMove':
      return { kind: 'postMove' };
    case 'merchant':
      return { kind: 'merchant', merchantOffers: pd.offers.map((definitionId) => ({ definitionId, price: merchantPrice(state, definitionId) })), merchantRefreshed: pd.refreshed, merchantBought: pd.bought, merchantBoughtCount: pd.boughtCount ?? (pd.bought ? 1 : 0), canRefresh: !pd.refreshed && !pd.bought && hasMerchantRefresh(state, getPlayer(state, cur)) };
    case 'upgrade': {
      const t = territoryOf(state, pd.territorySlot);
      const cost = upgradeCost(t.level);
      return { kind: 'upgrade', territorySlot: pd.territorySlot, upgradeQuote: { level: t.level, price: cost }, discounts: discountOptions(state, getPlayer(state, cur), 'upgrade', pd.territorySlot, cost) };
    }
    case 'buy':
      return { kind: 'buy', territorySlot: pd.territorySlot, buyQuote: purchaseQuote(state, cur, RULES.territory.purchasePrice), discounts: discountOptions(state, getPlayer(state, cur), 'buy', pd.territorySlot, RULES.territory.purchasePrice) };
    case 'toll': {
      const t = territoryOf(state, pd.territorySlot);
      return {
        kind: 'toll',
        warAvailable: !battleLimitReached(state),
        territorySlot: pd.territorySlot,
        tollQuote: { toll: tollQuote(state, t), blocked: !!findStatus(state, 'BLOCK_TERRITORY_TOLL', String(t.regionSlot)), waiveAvailable: !!findStatus(state, 'WAIVE_TOLL', cur) },
      };
    }
    case 'teleport':
      return { kind: 'teleport', teleportSlots: teleportSlots(state) };
    case 'capture':
      return { kind: 'capture', territorySlot: pd.territorySlot, captureQuote: { price: capturePriceOf(territoryOf(state, pd.territorySlot).level) } };
    case 'event':
      return { kind: 'event', eventId: pd.eventId, choose: pd.choose, options: pd.options };
    case 'fusion':
      // EVT26: hiển thị số nguyên liệu thực tế (phiếu Linh Hợp Thiên Cơ).
      return { kind: 'fusion', fusionInputs: { R: fusionNeed(state, getPlayer(state, cur), 'R'), SR: fusionNeed(state, getPlayer(state, cur), 'SR') } };
    case 'arena':
      return { kind: 'arena', arenaTargets: pd.options };
    case 'vault': {
      const v = RULES.specialTiles.vault;
      if (viewerId !== undefined && viewerId !== cur) return { kind: 'vault' }; // đợt 23: số khoản gửi/lãi riêng chỉ người đang gửi thấy
      const me = getPlayer(state, cur);
      return { kind: 'vault', vaultQuote: { amounts: v.amounts.filter((a) => vaultPayout(a) > 0), interestRate: vaultRateFor(state, me).rate, rounds: v.roundsToMature, slotsLeft: Math.max(0, v.maxActiveDeposits - (me.vault?.length ?? 0)) } };
    }
  }
}
