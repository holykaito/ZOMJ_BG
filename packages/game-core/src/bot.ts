import { CARD_BY_ID, CARD_DEFINITIONS, EVENT_BY_ID, REGION_BY_ID, RULES } from './config';
import { fusionNeed, isStuck, tradableCard } from './specialtiles';
import { battleLimitReached, canGrant, findStatus, hasGlobal, isUsable, justAcquired, rarityWeightsAt, territoryVP, tollQuote, upgradeBlocked, upgradeCost } from './economy';
import { merchantPrice, monsterRoundBonus } from './interactions';
import { encounterTargets, sideSetup, usableActive } from './pvp';
import { discountOptions, hasMerchantRefresh, mapleTargets, puppetTargets, runtimeOf, shieldTargets, SUMMON_STEP_KEY } from './mapskills';
import { bossUnits, tierFor } from './boss';
import { bossDefaultSupport, eligibleBossCards, type GameAction } from './engine';
import { hasDrawWin, resolveSkills, reviveFirstLoss, saltedRand, type Role, type SSide } from './skills';
import { Rng } from './rng';
import type { CardInstance, GameState, PlayerState, TerritoryState } from './types';

/**
 * Chính sách bot (server-side), đợt 32: chỉ chọn trong các hành động HỢP LỆ theo engine, không có đặc quyền.
 * Bot chỉ dùng thông tin mà một người chơi thật ở ghế đó cũng thấy: đội đối thủ, thẻ trấn thủ và Yêu quái đều là bí mật,
 * nên bot ước lượng bằng các đội ngẫu nhiên theo tỉ lệ độ hiếm của vòng hiện tại rồi thử trận với bộ giải kỹ năng thật.
 * Mọi phép thử dùng RNG riêng (muối theo lượt), không đụng RNG của ván: cùng trạng thái luôn ra cùng quyết định.
 *
 * Trả về `def` nếu không có gì tốt hơn. Người gọi phải bắt lỗi và dùng `def` khi hành động bị engine từ chối.
 * `away`: đang chơi thay người thật mất kết nối -> không đụng vào đội hình, trấn thủ và lời mời đấu/giao dịch của họ.
 */
export function botAction(state: GameState, playerId: string, def: GameAction, opts: { away?: boolean } = {}): GameAction {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return def;
  if (state.interrupt) return interruptAction(state, p, def, !!opts.away);
  switch (state.phase) {
    case 'WAIT_ROLL':
      // Kẹt ở Khe Nứt -> trả phí thoát nếu dư dả, còn lại thử vận may gieo 1/6.
      if (isStuck(state, p) && p.coins >= RULES.specialTiles.rift.escapeCost + 300) return { type: 'riftPay' };
      return (opts.away ? null : deployAction(state, p)) ?? mapSkillAction(state, p) ?? def;
    case 'ROLL_MODIFIER':
      return diceAction(state, p) ?? def;
    case 'TILE_ACTION':
      return tileAction(state, p, def) ?? def;
    case 'OPTIONAL_ENCOUNTER':
      return (state.pending ? tileAction(state, p, def) : challengeAction(state, p)) ?? def;
    case 'TURN_MANAGE':
      return upgradeHere(state, p) ?? (opts.away ? null : deployAction(state, p)) ?? mapSkillAction(state, p) ?? def;
    default:
      return def;
  }
}

// ---------------------------------------------------------------------------
// Đánh giá thẻ và thử trận
// ---------------------------------------------------------------------------

const MAX_ROUND = () => RULES.gameEnd.maxTableRounds;
/** Số đội đối thủ giả định cho mỗi quyết định. */
const SAMPLES = 14;
/** Lượt lọc thô các bộ 3 thẻ chỉ dùng chừng này đội; bộ tốt nhất mới được thử đủ. */
const ROUGH_SAMPLES = 6;
/** Chỉ xét chừng này thẻ mạnh nhất khi chọn 3 thẻ (giới hạn số tổ hợp phải thử). */
const POOL = 6;

/** Giá trị gần đúng của kỹ năng khi giao tranh, tính theo chiến lực (thẻ không có ở đây: 0). */
const SKILL_POWER: Record<string, number> = {
  revive_ally: 2, freeze_support: 1, ambush_stronger: 1.5, weaken_lock_2: 2.5, dominate_weaker: 1.5, weaken_all_1: 3, victory_growth: 1, overflow_support: 1,
  middle_link_1: 1.5, boost_ally_2: 2, ally_skill_growth: 2, seal_weaken_adjacent_2: 3, judge_skill_user_3: 2, weaken_two_1: 2, weaken_revive_reserve: 2,
  weaken_income: 2, ambush_stronger_3: 1.5, seal_opposite: 1, spring_pass_boost_2: 1, anti_buff_3: 0.5, middle_boost_2: 3, light_link: 1, weaken_dice_minus: 2, weaken_wood_2: 0.5,
  battle_dice_weaken_3: 3, surplus_transfer: 2,
};
/** Cộng thêm chỉ khi trấn thủ. */
const GUARD_POWER: Record<string, number> = { guard_ally_2: 2, guard_self_2: 2, guard_self_3: 3, step_coin_chance: 2, guard_seal: 3, guard_wood_chance_3: 1 };
/** Lợi ích trên bàn cờ khi ở đội xuất chiến, tính theo tỉ lệ thắng để so ngang với kết quả thử trận. */
const MAP_VALUE: Record<string, number> = {
  start_income: 0.08, territory_shield: 0.07, step_coin_chance: 0.05, puppet_move_1: 0.03, dice_adjust_2: 0.04, dice_adjust_1: 0.03, dice_plus_2: 0.02, dice_flip: 0.02, reroll: 0.02,
  upgrade_discount_100: 0.03, purchase_discount_100: 0.02, dice_face_coins: 0.04, mark_tile_vp: 0.04, merchant_refresh: 0.02, summon_step_1: 0.03,
};

const defOf = (c: CardInstance) => CARD_BY_ID.get(c.definitionId)!;
const definitionRating = (id: string) => {
  const d = CARD_BY_ID.get(id)!;
  return d.basePower + (SKILL_POWER[d.effectKey] ?? 0);
};
const rating = (c: CardInstance) => definitionRating(c.definitionId) + runtimeOf(c);
/** Sức thủ ở một lãnh địa: +2 khi cùng hệ, cộng kỹ năng trấn thủ. */
const guardRating = (state: GameState, c: CardInstance, t: TerritoryState) =>
  rating(c) + (GUARD_POWER[defOf(c).effectKey] ?? 0) + (defOf(c).elements.includes(REGION_BY_ID.get(t.regionId)!.element) ? RULES.combat.regionPowerBonus : 0);
const strongest = (cards: CardInstance[]) => cards.slice().sort((a, b) => rating(b) - rating(a) || a.id.localeCompare(b.id));
const vpOf = (state: GameState, id: string) => state.players.find((x) => x.id === id)!.achievementVP + state.territories.filter((t) => t.ownerId === id).reduce((a, t) => a + territoryVP(t.level), 0);

/** Mọi cách xếp `cards` vào 3 vị trí (thiếu thẻ thì có vị trí trống). */
function arrangements(cards: CardInstance[]): (string | null)[][] {
  const items: (string | null)[] = cards.map((c) => c.id);
  while (items.length < RULES.combat.slots) items.push(null);
  const out: (string | null)[][] = [];
  const seen = new Set<string>();
  const n = items.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    if (i === j || j === k || i === k) continue;
    const o = [items[i], items[j], items[k]];
    if (!seen.has(o.join())) { seen.add(o.join()); out.push(o); }
  }
  // Có đủ thẻ thì không bỏ trống vị trí nào.
  const filled = Math.min(cards.length, RULES.combat.slots);
  return out.filter((o) => o.filter(Boolean).length === filled);
}

const botRng = (state: GameState, salt: string) => new Rng(Math.floor(saltedRand(state.turnSerial * 7919 + state.tableRound, `bot:${salt}`)() * 0x7fffffff));

const plainSide = (powers: { base: number; defId?: string }[], role: Role): SSide => ({
  units: powers.map((x, i) => {
    const d = x.defId ? CARD_BY_ID.get(x.defId) : undefined;
    return { cardId: `f${i}`, defId: x.defId ?? '', key: '', base: x.base, runtime: 0, elements: (d?.elements ?? []) as string[] };
  }),
  role, targets: {}, sealImmune: true,
});

/** Đội giả định của một đối thủ có `held` thẻ: rút theo tỉ lệ độ hiếm của vòng này, giữ `slots` thẻ mạnh nhất, xếp ngẫu nhiên. */
function sampleFoes(state: GameState, held: number, slots: number, role: Role, salt: string): SSide[] {
  const rng = botRng(state, `foe:${salt}`);
  const w = rarityWeightsAt(state.tableRound);
  const byRarity = (r: string) => CARD_DEFINITIONS.filter((d) => d.rarity === r);
  const pools = { R: byRarity('R'), SR: byRarity('SR'), SSR: byRarity('SSR') };
  const draw = () => {
    const roll = rng.next() * (w.R + w.SR + w.SSR);
    const pool = roll < w.R ? pools.R : roll < w.R + w.SR ? pools.SR : pools.SSR;
    return pool[rng.int(pool.length)];
  };
  return Array.from({ length: SAMPLES }, () => {
    const picks = Array.from({ length: Math.min(12, Math.max(held, slots)) }, draw).sort((a, b) => definitionRating(b.id) - definitionRating(a.id)).slice(0, slots);
    const order = rng.shuffle([0, 1, 2]);
    const units: SSide['units'] = [null, null, null];
    picks.forEach((d, i) => { units[order[i]] = { cardId: `f${i}`, defId: d.id, key: d.effectKey, base: d.basePower, runtime: 0, elements: d.elements as string[] }; });
    return { units, role, targets: {} };
  });
}

function sampleMonsters(state: GameState): SSide[] {
  const rng = botRng(state, 'monster');
  const pool = CARD_DEFINITIONS.filter((d) => d.rarity === 'R');
  const bonus = monsterRoundBonus(state.tableRound);
  return Array.from({ length: SAMPLES }, () => plainSide(rng.sample(pool, 3).map((d) => ({ base: d.basePower + bonus, defId: d.id })), 'PVE'));
}

interface Setting { role: Role; region?: TerritoryState | null }

/** Tỉ lệ thắng ước lượng (0..1; hòa tính nửa trận) và điểm dùng để so các đội (cộng thêm chút biên chiến lực). */
function evaluate(state: GameState, p: PlayerState, order: (string | null)[], foes: SSide[], set: Setting, supportPower = 0): { win: number; score: number } {
  // Thẻ nào sẽ bị khóa kỹ năng ở trận tới là điều người chơi không biết trước.
  const mine: SSide = { ...sideSetup(state, p, order, set.role, {}), locked: undefined };
  if (supportPower) mine.extra = [...(mine.extra ?? []), { slot: 1, amount: supportPower, label: 'support' }];
  const element = set.region && !hasGlobal(state, 'DISABLE_REGION_BONUS') ? REGION_BY_ID.get(set.region.regionId)!.element : null;
  const info = { regionId: set.region?.regionId ?? null, regionElement: element, disableGuardBonus: hasGlobal(state, 'DISABLE_GUARD_COMBAT_BONUS') };
  let win = 0;
  let margin = 0;
  foes.forEach((foe, n) => {
    const res = resolveSkills([mine, foe], { ...info, rand: saltedRand(n, 'bot-battle') });
    const lightWin = hasDrawWin(mine, res.sealed[0]);
    const out = [0, 1, 2].map((i) => {
      if (!mine.units[i] || !foe.units[i]) return mine.units[i] ? 1 : foe.units[i] ? -1 : 0;
      const d = res.finals[0][i] - res.finals[1][i];
      margin += Math.tanh(d / 2);
      return d === 0 && lightWin ? 1 : Math.sign(d);
    });
    const saved = reviveFirstLoss(mine, res.sealed[0], out.map((x) => x < 0));
    if (saved >= 0) out[saved] = 0;
    const total = out[0] + out[1] + out[2];
    win += total > 0 ? 1 : total === 0 ? 0.5 : 0;
  });
  return { win: win / foes.length, score: (win + margin * 0.05) / foes.length };
}

function bestOrder(state: GameState, p: PlayerState, orders: (string | null)[][], foes: SSide[], set: Setting) {
  let best = { order: orders[0], win: 0, score: -Infinity };
  for (const order of orders) {
    const r = evaluate(state, p, order, foes, set);
    if (r.score > best.score + 1e-9) best = { order, ...r };
  }
  return best;
}

const activeOrder = (cards: CardInstance[]): (string | null)[] => [0, 1, 2].map((i) => cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i)?.id ?? null);

/** Số thẻ đối thủ có thể đem ra ngoài lãnh địa (công khai: tổng số thẻ trừ số thẻ trấn thủ). */
const freeCards = (o: PlayerState) => o.cards.filter((c) => c.assignment.kind !== 'garrison').length;

function duelChance(state: GameState, p: PlayerState, foe: PlayerState): number {
  const order = activeOrder(usableActive(state, p));
  if (!order.some(Boolean)) return 0;
  const ids = usableActive(state, p);
  return bestOrder(state, p, arrangements(ids), sampleFoes(state, freeCards(foe), RULES.combat.slots, 'DIRECT', foe.id), { role: 'DIRECT' }).win;
}

// ---------------------------------------------------------------------------
// Đội hình và trấn thủ
// ---------------------------------------------------------------------------

/** 3 thẻ xuất chiến tốt nhất; giữ đội hiện tại nếu đội mới không hơn rõ rệt (không đổi qua đổi lại). */
function chooseTeam(state: GameState, p: PlayerState, usable: CardInstance[]): (string | null)[] {
  const foes = sampleFoes(state, 4 + Math.floor(state.tableRound / 2), RULES.combat.slots, 'DIRECT', 'team');
  const mapValue = (order: (string | null)[]) => order.reduce((a, id) => a + (id ? MAP_VALUE[defOf(p.cards.find((c) => c.id === id)!).effectKey] ?? 0 : 0), 0);
  const scoreOf = (order: (string | null)[], against = foes) => evaluate(state, p, order, against, { role: 'DIRECT' }).score + mapValue(order);
  const pool = strongest(usable).slice(0, POOL);
  type Pick = { order: (string | null)[]; score: number } | null;
  let rough: Pick = null;
  // Chọn bộ 3 trước (thẻ mạnh nhất đứng giữa), rồi mới thử các cách xếp của bộ tốt nhất.
  if (pool.length > RULES.combat.slots) {
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) {
      const order = [pool[j].id, pool[i].id, pool[k].id];
      const score = scoreOf(order, foes.slice(0, ROUGH_SAMPLES));
      if (!rough || score > (rough as NonNullable<Pick>).score + 1e-9) rough = { order, score };
    }
  }
  const trio = rough ? pool.filter((c) => (rough as NonNullable<Pick>).order.includes(c.id)) : pool;
  let best: Pick = null;
  for (const order of arrangements(trio)) {
    const score = scoreOf(order);
    if (!best || score > best.score + 1e-9) best = { order, score };
  }
  const current = activeOrder(usable);
  const size = Math.min(RULES.combat.slots, usable.length);
  if (current.filter(Boolean).length === size && scoreOf(current) >= best!.score - 0.04) return current;
  return best!.order;
}

/**
 * Xếp đội xuất chiến rồi chia thẻ còn lại đi trấn thủ, mỗi lần gọi trả về 1 thay đổi (null = đã ổn).
 * Lãnh địa cấp cao được lấp đủ 3 vị trí trước: thủ 1-2 vị trí ở nhiều nơi thì nơi nào cũng thua.
 */
function deployAction(state: GameState, p: PlayerState): GameAction | null {
  const usable = p.cards.filter((c) => isUsable(state, c));
  if (!usable.length) return null;
  const team = chooseTeam(state, p, usable);
  if (team.join() !== activeOrder(usable).join()) return { type: 'setTeam', order: team };

  const free = new Set(usable.filter((c) => !team.includes(c.id)));
  const mine = state.territories.filter((t) => t.ownerId === p.id).sort((a, b) => b.level - a.level || a.regionSlot - b.regionSlot);
  for (const t of mine) {
    const want = [...free].sort((a, b) => guardRating(state, b, t) - guardRating(state, a, t) || a.id.localeCompare(b.id)).slice(0, RULES.territory.garrisonSlots);
    want.forEach((c) => free.delete(c));
    const here = p.cards.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot && isUsable(state, c));
    if (want.length === here.length && want.every((c) => here.includes(c))) continue;
    if (!want.length) continue;
    const orders = arrangements(want).map((o) => o.filter((x): x is string => !!x));
    const foes = sampleFoes(state, 4 + Math.floor(state.tableRound / 2), RULES.combat.slots, 'ATTACK', `guard${t.regionSlot}`);
    let best = { ids: orders[0], score: -Infinity };
    for (const ids of orders) {
      const { score } = evaluate(state, p, [0, 1, 2].map((i) => ids[i] ?? null), foes, { role: 'DEFEND', region: t });
      if (score > best.score + 1e-9) best = { ids, score };
    }
    return { type: 'setGarrison', territorySlot: t.regionSlot, cardIds: best.ids };
  }
  return null;
}

/** Kỹ năng chủ động trên bàn: lá chắn cho lãnh địa cấp cao nhất, lá phong trước lãnh địa của mình, đẩy lùi người dẫn đầu. */
/** Ô `tile` hại đối thủ `foe` tới đâu nếu bị đẩy vào (âm = có lợi cho họ). Chỉ dùng thông tin công khai. */
function pushHarm(state: GameState, p: PlayerState, foe: string, tile: number): number {
  const terr = state.territories.find((t) => t.tileIndex === tile);
  if (terr) {
    // Cấp 0 không thu phí và thắng là bị chiếm: đẩy họ vào chỉ có hại.
    if (!terr.ownerId || terr.ownerId === foe || terr.level === 0) return -1;
    return terr.ownerId === p.id ? 2 : 1;
  }
  return state.tiles[tile].type === 'rift' ? 3 : -1;
}

function mapSkillAction(state: GameState, p: PlayerState): GameAction | null {
  const shield = shieldTargets(state, p);
  // Đặt lá chắn mới thì lá chắn cũ mất: chỉ đặt khi chưa có cái nào đang dùng được.
  const shielded = state.territories.find((t) => t.shield?.ownerId === p.id && t.ownerId === p.id);
  if (shield && (shield.foes.length || !shielded)) {
    // Còn lá chắn thì làm mới đúng chỗ đó, chỉ để niêm phong; niêm phong người nhiều VP nhất.
    const targetId = shield.foes.slice().sort((a, b) => vpOf(state, b) - vpOf(state, a))[0];
    const slot = shielded?.regionSlot ?? shield.slots.slice().sort((a, b) => state.territories.find((t) => t.regionSlot === b)!.level - state.territories.find((t) => t.regionSlot === a)!.level)[0];
    return { type: 'shieldTerritory', territorySlot: slot, ...(targetId ? { targetId } : {}) };
  }
  const own = mapleTargets(state, p)?.tiles.find((i) => state.territories.some((t) => t.tileIndex === i && t.ownerId === p.id));
  if (own !== undefined) return { type: 'placeMaple', tile: own };
  if (state.phase === 'WAIT_ROLL') {
    // Đợt 37: người bị đẩy phải xử lý ô mới -> chỉ đẩy khi ô đó bất lợi cho họ.
    const pushes = (puppetTargets(state, p)?.targets ?? []).flatMap((t) => ([1, -1] as const).map((dir) => ({ id: t.id, dir, harm: pushHarm(state, p, t.id, t.tiles[dir === 1 ? 0 : 1]) })));
    const best = pushes.filter((x) => x.harm > 0).sort((a, b) => b.harm - a.harm || vpOf(state, b.id) - vpOf(state, a.id))[0];
    if (best) return { type: 'puppetMove', targetId: best.id, dir: best.dir };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Giao tranh
// ---------------------------------------------------------------------------

function bossSquad(state: GameState, p: PlayerState, bossInstanceId: string) {
  const units = bossUnits(tierFor(state.tableRound), { bossInstanceId, round: state.tableRound });
  const foes = [plainSide(units.map((u) => ({ base: u.basePower, defId: u.guardCardId })), 'PVE')];
  const pool = strongest(eligibleBossCards(p, state)).slice(0, POOL);
  if (!pool.length) return null;
  let best: { order: (string | null)[]; support: string | null; score: number } | null = null;
  for (const order of arrangements(pool)) {
    const support = bossDefaultSupport(state, p, order);
    const sc = support ? p.cards.find((c) => c.id === support)! : null;
    const { score } = evaluate(state, p, order, foes, { role: 'PVE' }, sc ? defOf(sc).basePower : 0);
    if (!best || score > best.score + 1e-9) best = { order, support, score };
  }
  return best;
}

function interruptAction(state: GameState, p: PlayerState, def: GameAction, away: boolean): GameAction {
  const it = state.interrupt!;
  if (it.kind === 'bossRaid') {
    const squad = bossSquad(state, p, it.bossInstanceId);
    if (!squad) return def;
    if (def.type === 'bossFight') return { ...def, order: squad.order, support: squad.support };
    if (def.type === 'bossRaidFight') return { type: 'bossRaidFight', order: squad.order, support: squad.support };
  }
  if (away) return def;
  if (it.kind === 'challenge' && it.defenderId === p.id) {
    const foe = state.players.find((x) => x.id === it.challengerId);
    if (foe && duelChance(state, p, foe) >= 0.5) return { type: 'respondChallenge', response: 'accept' };
  }
  if (it.kind === 'arrange') {
    const b = it.battle;
    const attacking = b.attackerId === p.id;
    const foe = state.players.find((x) => x.id === (attacking ? b.defenderId : b.attackerId));
    const cards = p.cards.filter((c) => b.pools[p.id].includes(c.id));
    if (!foe || !cards.length) return def;
    const region = b.territorySlot === null ? null : state.territories.find((t) => t.regionSlot === b.territorySlot)!;
    const foeRole: Role = !region ? 'DIRECT' : attacking ? 'DEFEND' : 'ATTACK';
    // Số quân trấn thủ là công khai, thẻ nào thì không.
    const slots = region && attacking ? Math.max(1, b.pools[foe.id].length) : RULES.combat.slots;
    const foes = sampleFoes(state, region && attacking ? slots : freeCards(foe), slots, foeRole, foe.id);
    return { type: 'lockLineup', order: bestOrder(state, p, arrangements(cards), foes, { role: !region ? 'DIRECT' : attacking ? 'ATTACK' : 'DEFEND', region }).order };
  }
  if (it.kind === 'trade' && it.offer.targetId === p.id) {
    const worth = (owner: string, ids: string[]) => ids.reduce((a, id) => {
      const c = state.players.find((x) => x.id === owner)?.cards.find((x) => x.id === id);
      return a + (c ? RULES.merchant.prices[defOf(c).rarity as 'R'] + rating(c) * 10 : 0);
    }, 0);
    const o = it.offer;
    const gain = o.giveCoins + worth(o.proposerId, o.giveCardIds);
    const cost = o.wantCoins + worth(p.id, o.wantCardIds);
    const left = p.cards.length - o.wantCardIds.length + o.giveCardIds.length;
    if (gain >= cost * 1.15 && left >= RULES.combat.slots) return { type: 'respondTrade', accept: true };
  }
  return def;
}

function challengeAction(state: GameState, p: PlayerState): GameAction | null {
  const targets = encounterTargets(state, p).filter((t) => t.canChallenge).map((t) => state.players.find((x) => x.id === t.id)!);
  const prize = (o: PlayerState) => vpOf(state, o.id) + (findStatus(state, 'PVP_BOUNTY', o.id) ? 10 : 0);
  for (const o of targets.sort((a, b) => prize(b) - prize(a))) if (duelChance(state, p, o) >= 0.5) return { type: 'challenge', targetId: o.id };
  return null;
}

// ---------------------------------------------------------------------------
// Kinh tế và ô
// ---------------------------------------------------------------------------

/** Giá rẻ nhất có thể trả và nguồn giảm giá tương ứng. */
function bestPrice(state: GameState, p: PlayerState, kind: 'buy' | 'upgrade', slot: number, base: number): { price: number; discount?: string } {
  const d = discountOptions(state, p, kind, slot, base).sort((a, b) => a.price - b.price)[0];
  return d && d.price < base ? { price: d.price, discount: d.source } : { price: base };
}

/** Linh thạch giữ lại sau khi mua/nâng cấp lãnh địa. */
const SAFETY = 40;

function upgradeOffer(state: GameState, p: PlayerState, t: TerritoryState): GameAction | null {
  if (t.ownerId !== p.id || t.level >= 3 || justAcquired(state, t) || state.turnCtx.upgradeUsed || upgradeBlocked(state, p.id)) return null;
  const { price, discount } = bestPrice(state, p, 'upgrade', t.regionSlot, upgradeCost(t.level));
  return p.coins >= price + SAFETY ? { type: 'upgrade', territorySlot: t.regionSlot, ...(discount ? { discount } : {}) } : null;
}

function upgradeHere(state: GameState, p: PlayerState): GameAction | null {
  const t = state.territories.find((x) => x.tileIndex === p.position);
  return t ? upgradeOffer(state, p, t) : null;
}

/** Mua thẻ đáng giá nhất: mạnh hơn thẻ yếu nhất trong đội, hoặc lấp vị trí trấn thủ còn trống. */
function merchantAction(state: GameState, p: PlayerState, pd: Extract<NonNullable<GameState['pending']>, { kind: 'merchant' }>): GameAction | null {
  const wantsLand = state.territories.some((t) => !t.ownerId) || state.territories.some((t) => t.ownerId === p.id && t.level < 3);
  const keep = state.tableRound >= MAX_ROUND() - 1 ? 0 : wantsLand ? RULES.territory.purchasePrice : 80;
  const team = strongest(p.cards).slice(0, RULES.combat.slots);
  const weakest = team.length < RULES.combat.slots ? 0 : rating(team[team.length - 1]);
  const posts = state.territories.filter((t) => t.ownerId === p.id).length * RULES.territory.garrisonSlots;
  const short = p.cards.length < RULES.combat.slots + posts;
  let best = { i: -1, value: 0 };
  pd.offers.forEach((id, i) => {
    const price = merchantPrice(state, id);
    if (price + keep > p.coins || !canGrant(state, id)) return;
    const r = definitionRating(id);
    const value = Math.max(0, r - weakest) * 70 + (short ? r * 25 : 0) - price * 0.8;
    if (value > best.value) best = { i, value };
  });
  if (best.i >= 0) return { type: 'merchantBuy', offerIndex: best.i };
  if (!pd.refreshed && !pd.bought && hasMerchantRefresh(state, p) && p.coins >= keep + RULES.merchant.prices.R) return { type: 'merchantRefresh' };
  return null;
}

/** Giá trị ước lượng (linh thạch) khi dừng ở một ô. */
function tileValue(state: GameState, p: PlayerState, index: number): number {
  const tile = state.tiles[index];
  const marked = (state.tileMarks ?? []).some((m) => m.tile === index && m.ownerId !== p.id) ? -80 : 0;
  const value = (): number => {
    switch (tile.type) {
      case 'summon': return 90;
      case 'shrine': return 80;
      case 'monster': return usableActive(state, p).length ? RULES.monster.winCoins * 0.6 : 0;
      case 'merchant': return p.coins >= 280 ? 60 : 15;
      case 'teleport': return 60;
      case 'vault': return p.coins >= 500 ? 45 : 5;
      case 'fusion': return 30;
      case 'event': return 30;
      case 'rift': return -90;
      case 'boss': {
        const boss = state.bosses.find((b) => b.tileIndex === index && b.state === 'AVAILABLE');
        const squad = boss ? bossSquad(state, p, boss.bossInstanceId) : null;
        // Nội tại Boss làm trận khó hơn ước lượng một chút nên không coi là thắng chắc.
        return squad ? (squad.score >= 0.9 ? 220 : squad.score >= 0.5 ? 40 : -40) : 0;
      }
      case 'territory': {
        const t = state.territories.find((x) => x.tileIndex === index)!;
        if (!t.ownerId) return p.coins >= bestPrice(state, p, 'buy', t.regionSlot, RULES.territory.purchasePrice).price + SAFETY ? 170 : 0;
        if (t.ownerId === p.id) return (RULES.territory.ownVisitCoins[String(t.level)] ?? 0) + (upgradeOffer(state, p, t) ? 130 : 0);
        const guards = state.players.find((x) => x.id === t.ownerId)!.cards.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot).length;
        const toll = findStatus(state, 'WAIVE_TOLL', p.id) ? 0 : tollQuote(state, t);
        if (!usableActive(state, p).length || battleLimitReached(state)) return -toll;
        return guards < 2 ? 150 - toll : 40 - toll * 1.5;
      }
      default: return 10;
    }
  };
  return value() + marked;
}

/** Giá trị khi đi bộ `steps` ô: ô đến cộng thưởng qua Xuất phát. */
function walkValue(state: GameState, p: PlayerState, steps: number): number {
  const to = p.position + steps;
  return tileValue(state, p, to % state.tiles.length) + (to >= state.tiles.length ? RULES.starting.passStartReward : 0);
}

function diceAction(state: GameState, p: PlayerState): GameAction | null {
  const ctx = state.rollCtx;
  if (!ctx) return null;
  const bonus = (face: number) => (RULES.board.bonusRollFaces.includes(face) && (state.turnCtx.bonusRolls ?? 0) < RULES.board.maxBonusRollsPerTurn ? 60 : 0);
  const faces = Array.from({ length: RULES.board.diceSides }, (_, i) => i + 1);
  // Dùng kỹ năng thì phải chờ hồi chiêu nên chỉ dùng khi hơn rõ.
  let best: { action: GameAction | null; value: number } = { action: null, value: walkValue(state, p, ctx.value) + bonus(ctx.value) + 25 };
  for (const o of ctx.options) {
    const key = defOf(p.cards.find((c) => c.id === o.cardId)!).effectKey;
    const flipped = RULES.board.diceSides + 1 - ctx.value;
    let value: number;
    if (o.kind === 'delta') value = walkValue(state, p, Math.max(1, ctx.value + o.delta)) + bonus(ctx.value) + (key === SUMMON_STEP_KEY ? 25 : 0);
    else if (o.kind === 'flip') value = walkValue(state, p, flipped) + bonus(flipped);
    else value = faces.reduce((a, f) => a + walkValue(state, p, f) + bonus(f), 0) / faces.length;
    if (value > best.value) best = { value, action: o.kind === 'delta' ? { type: 'rollModify', kind: 'delta', cardId: o.cardId, delta: o.delta } : { type: 'rollModify', kind: o.kind, cardId: o.cardId } };
  }
  return best.action;
}

function tileAction(state: GameState, p: PlayerState, def: GameAction): GameAction | null {
  if (state.bossEncounter?.playerId === p.id) {
    const squad = bossSquad(state, p, state.bossEncounter.bossInstanceId);
    return squad ? { type: 'bossFight', bossInstanceId: state.bossEncounter.bossInstanceId, order: squad.order, support: squad.support } : null;
  }
  const pd = state.pending;
  if (!pd) return null;
  switch (pd.kind) {
    case 'monster': {
      // Thua Yêu quái không mất gì nên có thẻ là đánh.
      const cards = usableActive(state, p);
      if (!cards.length || battleLimitReached(state)) return null;
      return { type: 'monsterFight', order: bestOrder(state, p, arrangements(cards), sampleMonsters(state), { role: 'PVE' }).order };
    }
    case 'buy': {
      const { price, discount } = bestPrice(state, p, 'buy', pd.territorySlot, RULES.territory.purchasePrice);
      return p.coins >= price + SAFETY ? { type: 'buyTerritory', ...(discount ? { discount } : {}) } : null;
    }
    case 'upgrade':
      return upgradeOffer(state, p, state.territories.find((x) => x.regionSlot === pd.territorySlot)!);
    // Đủ tiền thì chiếm; thiếu tiền thì đối thủ vẫn mất lãnh địa (thành vô chủ).
    case 'capture':
      return { type: 'captureTerritory', take: true };
    case 'merchant':
      return merchantAction(state, p, pd);
    case 'teleport': {
      const best = state.territories.map((t) => ({ slot: t.regionSlot, v: tileValue(state, p, t.tileIndex) })).sort((a, b) => b.v - a.v)[0];
      return best && best.v > 20 ? { type: 'teleportTo', territorySlot: best.slot } : null;
    }
    case 'summonPick': {
      const best = pd.options.map((id, index) => ({ index, r: definitionRating(id) })).sort((a, b) => b.r - a.r)[0];
      return { type: 'summonChoose', index: best.index };
    }
    case 'postMove': {
      const steps = state.tiles.length - p.position;
      return steps <= 2 ? { type: 'postMove', steps } : null;
    }
    case 'fusion': {
      const ids = botFusionPick(state, p);
      return ids ? { type: 'fuse', cardIds: ids } : null;
    }
    case 'exchange': {
      // Đổi thẻ dự bị yếu nhất nếu nó yếu hơn hẳn thẻ tốt nhất cùng độ hiếm.
      const weak = p.cards.filter((c) => c.assignment.kind === 'reserve' && tradableCard(state, c)).sort((a, b) => defOf(a).basePower - defOf(b).basePower)[0];
      const best = weak ? Math.max(...CARD_DEFINITIONS.filter((d) => d.rarity === defOf(weak).rarity).map((d) => d.basePower)) : 0;
      return weak && defOf(weak).basePower <= best - 2 ? { type: 'exchangeCard', cardId: weak.id } : null;
    }
    case 'vault': {
      const ST = RULES.specialTiles;
      if (state.tableRound + ST.vault.roundsToMature > MAX_ROUND()) return null;
      const amt = ST.vault.amounts.filter((a) => p.coins - a >= 400).sort((a, b) => b - a)[0];
      return amt ? { type: 'vaultDeposit', amount: amt } : null;
    }
    case 'event': {
      const choice = eventChoice(state, p, pd);
      return choice === null ? null : { type: 'eventChoose', choice };
    }
    default:
      return def;
  }
}

/** Mục tiêu của lá sự kiện: nhắm người dẫn điểm, lãnh địa cấp cao nhất, hoặc phương án lợi nhất cho mình. */
function eventChoice(state: GameState, p: PlayerState, pd: Extract<NonNullable<GameState['pending']>, { kind: 'event' }>): string | number | null {
  const top = <T extends string | number>(options: T[], value: (o: T) => number): T => options.slice().sort((a, b) => value(b) - value(a))[0];
  const options = pd.options;
  const pl = (o: string | number) => state.players.find((x) => x.id === o)!;
  if (!options.length) return null;
  switch (pd.choose) {
    case 'STEPS':
      return top(options, (o) => tileValue(state, p, (p.position + Number(o)) % state.tiles.length)); // sự kiện không thưởng Xuất phát
    case 'TERRITORY':
      return top(options, (o) => {
        const t = state.territories.find((x) => x.regionSlot === Number(o))!;
        return t.level * 100 + (t.ownerId ? vpOf(state, t.ownerId) : 0);
      });
    case 'ELEMENT': {
      const owned = (o: string | number) => state.territories.filter((t) => t.ownerId === p.id && REGION_BY_ID.get(t.regionId)!.element === o).length;
      return top(options, owned);
    }
    case 'SWAP':
      // "đối thủ:thẻ của mình" -> đưa thẻ yếu nhất.
      return top(options, (o) => -rating(p.cards.find((c) => c.id === String(o).split(':')[1])!));
    case 'PLAYER':
      switch (EVENT_BY_ID.get(pd.eventId)?.effectKey) {
        case 'steal_coins': return top(options, (o) => pl(o).coins);
        case 'swap_positions': return top(options, (o) => pl(o).position); // gần Xuất phát nhất theo chiều đi
        case 'force_direct_pvp': return top(options, (o) => -freeCards(pl(o)));
        default: return top(options, (o) => vpOf(state, String(o)));
      }
    default:
      return null;
  }
}

/** Bot dung hợp: ưu tiên thẻ DỰ BỊ yếu nhất cùng độ hiếm (R trước), giữ đủ số thẻ tối thiểu. */
function botFusionPick(state: GameState, p: PlayerState): string[] | null {
  for (const r of ['R', 'SR'] as const) {
    const need = fusionNeed(state, p, r); // EVT26: phiếu giảm nguyên liệu
    if (p.cards.length - need + 1 < RULES.merchant.minCardsAfterSell) continue;
    const pool = p.cards.filter((c) => c.assignment.kind === 'reserve' && tradableCard(state, c) && defOf(c).rarity === r).sort((a, b) => defOf(a).basePower - defOf(b).basePower);
    if (pool.length >= need) return pool.slice(0, need).map((c) => c.id);
  }
  return null;
}
