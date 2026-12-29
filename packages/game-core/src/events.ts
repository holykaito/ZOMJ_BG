import { CARD_BY_ID, ENABLED_EVENT_IDS, EVENT_BY_ID, EVENT_CONFIG, REGION_BY_ID, RULES } from './config';
import { GameError, fxCard, getPlayer, log } from './ctx';
import { canGrant, applyStatus, consumeCharge, copiesOf, credit, debitAvailable, directPvpBlocked, findStatus, grantCard, isLocked, isUsable, settleVault, ssrScaleAt, territoryVP, transferAvailable } from './economy';
import { elementsOfRegion, newCardInstance } from './cards';
import { Rng } from './rng';
import { dodgeBadEvent, forcedMoveImmune, leaveTile, triggerMarks } from './mapskills';
import type { LedgerEntry } from './boss';
import type { SSide } from './skills';
import type { CardInstance, EventChoiceKind, EventDeckState, GameState, PendingAction, PlayerState } from './types';
import type { Rarity } from './schemas';

/** Đợt 23: chi tiết Linh Khố là riêng tư — ghi chú công khai của EVT28 không nói số tiền hay có khoản gửi hay không. */
const VAULT_NOTE = (name: string) => `Linh Khố của ${name} được chúc phúc.`;

/** Đợt 8: số sự kiện gần nhất giữ lại cho bảng Sự kiện. */
export const RECENT_EVENTS_MAX = 8;

/**
 * 35 sự kiện (V0.2 EVT01–25 + phụ lục V0.4 EVT26–35). Handler typed theo effectKey (không phân tích mô tả).
 * Bộ bài: mỗi lá 1 bản, mỗi lá luôn ở đúng 1 nơi: drawPile / discardPile / đang resolve (pending.event).
 */

export interface EventHooks {
  /** Xử lý ô đích sau khi event di chuyển (EVT05). Do engine đăng ký để tránh import vòng. */
  enterTile?: (state: GameState, p: PlayerState, rng: Rng, opts: { viaEvent: true }) => void;
  /** EVT18: bắt đầu trận PvP cưỡng bức (do pvp.ts/engine đăng ký). */
  startForcedPvp?: (state: GameState, p: PlayerState, targetId: string) => void;
  /** Mục tiêu hợp lệ cho EVT18. */
  forcedPvpTargets?: (state: GameState, p: PlayerState) => string[];
}
export const eventHooks: EventHooks = {};

export function initEventDeck(rng: Rng): EventDeckState {
  return { drawPile: rng.shuffle(ENABLED_EVENT_IDS), discardPile: [], version: EVENT_CONFIG.eventDeckVersion };
}

/** Rút lá đầu; hết bài thì xáo discard (không chứa lá đang resolve). */
function drawTop(state: GameState, rng: Rng): string {
  const d = state.eventDeck;
  if (d.drawPile.length === 0) {
    d.drawPile = rng.shuffle(d.discardPile);
    d.discardPile = [];
  }
  const id = d.drawPile.shift();
  if (!id) throw new GameError('DECK_EMPTY', 'Bộ bài sự kiện rỗng');
  return id;
}

interface Choice {
  choose: EventChoiceKind;
  options: (string | number)[];
}
interface Ctx {
  state: GameState;
  p: PlayerState;
  rng: Rng;
  params: Record<string, number | string | boolean>;
  eventId: string;
}
interface Handler {
  /** Trả null nếu không có mục tiêu hợp lệ (no-op, không rút lại). */
  prepare?: (c: Ctx) => Choice | null;
  apply: (c: Ctx, choice?: string | number) => string;
  /** Chạy sau khi lá đã ghi nhận xong (EVT05: ô đích có thể rút thêm lá khác, phải ghi sau lá này). */
  after?: (c: Ctx) => void;
}

const others = (c: Ctx) => c.state.players.filter((x) => x.id !== c.p.id).sort((a, b) => a.seat - b.seat);
const N = (c: Ctx) => c.state.players.length;
const cycle = (c: Ctx) => c.state.turnSerial + N(c);
const num = (c: Ctx, k: string) => c.params[k] as number;
/** Đợt 30: mức linh thạch theo vòng bàn = gốc + `<k>PerRound` × (vòng - 1), tối đa `<k>Max`. */
export function amountAtRound(params: Record<string, number | string | boolean>, k: string, round: number): number {
  return Math.min(Number(params[`${k}Max`] ?? Infinity), Number(params[k]) + Number(params[`${k}PerRound`] ?? 0) * (round - 1));
}
const scaled = (c: Ctx, k: string) => amountAtRound(c.params, k, c.state.tableRound);
/** Đợt 30: độ hiếm cao nhất theo vòng bàn (`srFromRound` / `ssrFromRound`), chưa tới mốc thì là `rarity`. */
function rarityAtRound(c: Ctx): Rarity {
  const from = (k: string) => c.state.tableRound >= Number(c.params[k] ?? Infinity);
  return from('ssrFromRound') ? 'SSR' : from('srFromRound') ? 'SR' : (c.params.rarity as Rarity);
}
/** Độ hiếm `r` và các bậc thấp hơn, từ cao xuống thấp. */
const downFrom = (r: Rarity) => (['SSR', 'SR', 'R'] as Rarity[]).slice((['SSR', 'SR', 'R'] as Rarity[]).indexOf(r));
/** Cấp thẻ theo mốc vòng; hết thẻ thì hạ bậc, hết nữa thì nhận linh thạch. */
const grantByRound = (c: Ctx, playerId: string) => {
  const [top, ...rest] = downFrom(rarityAtRound(c));
  return grantCard(c.state, playerId, c.rng, top, rest, num(c, 'fallbackCoins'));
};
const nameOf = (c: Ctx, id: string) => getPlayer(c.state, id).name;

const self = (key: Parameters<typeof applyStatus>[1]['statusKey'], charges: number) => (c: Ctx) =>
  applyStatus(c.state, { statusKey: key, sourceEventId: c.eventId, scope: 'PLAYER', targetId: c.p.id, charges, amount: c.params.amount as number | undefined, appliedTurnSerial: c.state.turnSerial });
const globalCycle = (key: Parameters<typeof applyStatus>[1]['statusKey']) => (c: Ctx) =>
  applyStatus(c.state, { statusKey: key, sourceEventId: c.eventId, scope: 'GLOBAL', targetId: 'GLOBAL', appliedTurnSerial: c.state.turnSerial, expiresBeforeTurnSerial: cycle(c) });

const cardTxt = (r: ReturnType<typeof grantCard>) => (r.card ? `thẻ ${CARD_BY_ID.get(r.card.definitionId)!.displayName} (${r.rarity})` : `+${r.fallbackCoins} linh thạch (hết thẻ hợp lệ)`);

/** Thẻ dự bị hợp lệ để bị đoạt (EVT17): từ R tới độ hiếm cao nhất của vòng hiện tại. */
const stealable = (c: Ctx, owner: PlayerState) => {
  const ok = downFrom(rarityAtRound(c));
  return owner.cards.filter((x) => ok.includes(CARD_BY_ID.get(x.definitionId)!.rarity) && x.assignment.kind === 'reserve' && isUsable(c.state, x));
};

export const EVENT_HANDLERS: Record<string, Handler> = {
  grant_coins: { apply: (c) => {
      const amount = scaled(c, 'amount');
      credit(c.state, c.p.id, amount);
      return `${c.p.name} nhận ${amount} linh thạch.`;
    },
  },
  grant_sr: { apply: (c) => `${c.p.name} nhận ${cardTxt(grantByRound(c, c.p.id))}.` },
  waive_next_toll: { apply: (c) => (self('WAIVE_TOLL', 1)(c), `${c.p.name} được miễn 1 lần phí qua đường thông thường.`) },
  territory_discount_half: { apply: (c) => (self('TERRITORY_DISCOUNT', 1)(c), `${c.p.name} có ưu đãi -50% cho lần mua/nâng cấp lãnh địa kế tiếp.`) },
  advance_activate: {
    prepare: () => ({ choose: 'STEPS', options: [1, 2, 3, 4, 5, 6] }),
    apply: (c, choice) => {
      const steps = Number(choice);
      const to = (c.p.position + steps) % c.state.tiles.length;
      const from = c.p.position;
      c.p.position = to; // không thưởng START
      leaveTile(c.state, c.p, from);
      c.state.turnCtx.displaced = true;
      return `${c.p.name} tiến ${steps} ô tới ô ${to}.`;
    },
    after: (c) => eventHooks.enterTile?.(c.state, c.p, c.rng, { viaEvent: true }),
  },
  next_battle_boost: { apply: (c) => (self('NEXT_BATTLE_EVENT_BUFF', 1)(c), `${c.p.name}: mỗi thẻ +${num(c, 'amount')} chiến lực ở trận thực sự kế tiếp.`) },
  next_battle_loss_draw: {
    apply: (c) => (self('NEXT_BATTLE_LOSS_DRAW', 1)(c), `${c.p.name}: ở trận giao tranh kế tiếp, mọi vị trí thua tính là hòa.`),
  },
  lose_coins: { apply: (c) => `${c.p.name} mất ${debitAvailable(c.state, c.p.id, scaled(c, 'amount'))} linh thạch.` },
  skip_next_movement: {
    apply: (c) => {
      const t = c.p.turnCount + 1;
      applyStatus(c.state, { statusKey: 'SKIP_MOVE', sourceEventId: c.eventId, scope: 'PLAYER', targetId: c.p.id, appliedTurnSerial: c.state.turnSerial, startsOnOwnTurn: t, expiresAfterOwnTurn: t });
      return `${c.p.name} sẽ bỏ gieo và di chuyển ở lượt cá nhân kế tiếp.`;
    },
  },
  next_battle_weaken: { apply: (c) => (self('NEXT_BATTLE_EVENT_WEAKEN', 1)(c), `${c.p.name}: mỗi thẻ ${num(c, 'amount')} chiến lực ở trận thực sự kế tiếp.`) },
  lock_random_card: {
    apply: (c) => {
      const until = c.p.turnCount + 2;
      const existing = c.p.cards.find((x) => isLocked(c.state, x.id));
      let target = existing;
      if (!target) {
        const pool = c.p.cards.filter((x) => x.restUntilTurn === null);
        if (!pool.length) return `${c.p.name} không có thẻ hợp lệ để khóa.`;
        target = pool[c.rng.int(pool.length)];
      }
      applyStatus(c.state, { statusKey: 'EVENT_CARD_LOCK', sourceEventId: c.eventId, scope: 'CARD', targetId: target.id, appliedTurnSerial: c.state.turnSerial, expiresAfterOwnTurn: until });
      return `${c.p.name}: 1 thức thần bị khóa đến hết 2 lượt cá nhân tiếp theo.`;
    },
  },
  downgrade_territory: {
    apply: (c) => {
      const owned = c.state.territories.filter((t) => t.ownerId === c.p.id && t.level >= 2).sort((a, b) => b.level - a.level || a.tileIndex - b.tileIndex);
      if (owned.length) {
        owned[0].level -= 1;
        return `Lãnh địa ô ${owned[0].tileIndex} của ${c.p.name} bị giảm xuống cấp ${owned[0].level}.`;
      }
      return `${c.p.name} mất ${debitAvailable(c.state, c.p.id, num(c, 'fallbackLoss'))} linh thạch (không có đất cấp ≥2).`;
    },
  },
  steal_coins: {
    prepare: (c) => {
      const o = others(c).filter((x) => x.coins > 0);
      return o.length ? { choose: 'PLAYER', options: o.map((x) => x.id) } : null;
    },
    apply: (c, choice) => `${c.p.name} lấy ${transferAvailable(c.state, String(choice), c.p.id, scaled(c, 'amount'))} linh thạch từ ${nameOf(c, String(choice))}.`,
  },
  swap_positions: {
    prepare: (c) => {
      // Lý Ngư Tinh (đợt 13): người có thẻ ở đội xuất chiến không thể bị chọn để hoán đổi.
      const o = others(c).filter((x) => x.position !== c.p.position && !forcedMoveImmune(c.state, x));
      return o.length ? { choose: 'PLAYER', options: o.map((x) => x.id) } : null;
    },
    apply: (c, choice) => {
      const t = getPlayer(c.state, String(choice));
      [c.p.position, t.position] = [t.position, c.p.position];
      c.state.turnCtx.displaced = true;
      return `${c.p.name} hoán đổi vị trí với ${t.name}.`;
    },
  },
  curse_next_battle: {
    prepare: (c) => ({ choose: 'PLAYER', options: others(c).map((x) => x.id) }),
    apply: (c, choice) => {
      applyStatus(c.state, { statusKey: 'NEXT_BATTLE_EVENT_CURSE', sourceEventId: c.eventId, scope: 'PLAYER', targetId: String(choice), charges: 1, amount: num(c, 'amount'), appliedTurnSerial: c.state.turnSerial });
      return `${nameOf(c, String(choice))} bị nguyền: mỗi thẻ ${num(c, 'amount')} chiến lực ở trận thực sự kế tiếp.`;
    },
  },
  block_territory_toll: {
    prepare: (c) => {
      const t = c.state.territories.filter((x) => x.ownerId && x.ownerId !== c.p.id);
      return t.length ? { choose: 'TERRITORY', options: t.map((x) => x.regionSlot) } : null;
    },
    apply: (c, choice) => {
      applyStatus(c.state, { statusKey: 'BLOCK_TERRITORY_TOLL', sourceEventId: c.eventId, scope: 'TERRITORY', targetId: String(choice), appliedTurnSerial: c.state.turnSerial, expiresBeforeTurnSerial: cycle(c) });
      return `Lãnh địa (vùng ${Number(choice) + 1}) bị phong tỏa thu phí trong 1 vòng.`;
    },
  },
  steal_reserve_r: {
    prepare: (c) => {
      const o = others(c).filter((x) => stealable(c, x).length > 0);
      return o.length ? { choose: 'PLAYER', options: o.map((x) => x.id) } : null;
    },
    apply: (c, choice) => {
      const victim = getPlayer(c.state, String(choice));
      const pool = stealable(c, victim);
      const card = pool[c.rng.int(pool.length)];
      victim.cards = victim.cards.filter((x) => x !== card);
      card.ownerId = c.p.id;
      card.assignment = { kind: 'reserve' };
      card.cooldowns = {};
      c.p.cards.push(card);
      fxCard(c.state, 'steal', card.definitionId, c.p.id, victim.id);
      return `${c.p.name} đoạt 1 thẻ ${CARD_BY_ID.get(card.definitionId)!.rarity} dự bị (${CARD_BY_ID.get(card.definitionId)!.displayName}) của ${victim.name}.`;
    },
  },
  tax_owned_territories: {
    apply: (c) => {
      const counts = c.state.players.map((x) => [x, c.state.territories.filter((t) => t.ownerId === x.id).length] as const);
      const parts = counts.filter(([, n]) => n > 0).map(([x, n]) => `${x.name} -${debitAvailable(c.state, x.id, n * scaled(c, 'amountPerOwnedTerritory'))}`);
      return parts.length ? `Bách Quỷ Đại Náo: ${parts.join(', ')}.` : 'Không ai có lãnh địa: không phạt.';
    },
  },
  disable_region_bonus: { apply: (c) => (globalCycle('DISABLE_REGION_BONUS')(c), 'Lãnh địa ngừng cộng chiến lực cho thức thần trong 1 vòng.') },
  grant_all_coins_r: {
    apply: (c) => {
      const parts = c.state.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((x) => {
          credit(c.state, x.id, num(c, 'coins'));
          const r = grantByRound(c, x.id);
          return `${x.name}: +${num(c, 'coins')}, ${cardTxt(r)}`;
        });
      return `Bình An Đại Hội — ${parts.join('; ')}.`;
    },
  },
  teleport_all_random: {
    apply: (c) => {
      const n = c.state.tiles.length;
      // Lý Ngư Tinh (đợt 13): người miễn cưỡng chế di chuyển đứng yên (vẫn tung RNG như cũ để không lệch luồng).
      const immune = c.state.players.map((x) => forcedMoveImmune(c.state, x));
      const dest = c.state.players.map((x, i) => {
        const t = c.rng.int(n - 1);
        return immune[i] ? x.position : t >= x.position ? t + 1 : t;
      });
      const from = c.state.players.map((x) => x.position);
      c.state.players.forEach((x, i) => (x.position = dest[i]));
      c.state.players.forEach((x, i) => leaveTile(c.state, x, from[i]));
      c.state.players.forEach((x, i) => { if (!immune[i]) triggerMarks(c.state, x); }); // Bỉ Ngạn Hoa: bị đưa vào ô có dấu cũng tính
      if (!immune[c.state.players.indexOf(c.p)]) c.state.turnCtx.displaced = true;
      const stay = c.state.players.filter((_, i) => immune[i]).map((x) => x.name);
      return `Mọi người bị đảo vị trí ngẫu nhiên (không kích hoạt ô).${stay.length ? ` ${stay.join(', ')} đứng yên nhờ Lý Ngư Tinh.` : ''}`;
    },
  },
  force_direct_pvp: {
    prepare: (c) => {
      if (directPvpBlocked(c.state)) return null; // EVT34: đình chiến -> no-op trước khi chọn mục tiêu (runEvent ghi lý do)
      const t = eventHooks.forcedPvpTargets?.(c.state, c.p) ?? [];
      return t.length ? { choose: 'PLAYER', options: t } : null;
    },
    apply: (c, choice) => {
      eventHooks.startForcedPvp?.(c.state, c.p, String(choice));
      return `${c.p.name} khiêu chiến ${nameOf(c, String(choice))}: giao tranh 3v3 ngay.`;
    },
  },
  merchant_discount_half: { apply: (c) => (globalCycle('MERCHANT_DISCOUNT')(c), 'Thương hội giảm 50% giá thức thần trong 1 vòng.') },
  disable_guard_bonuses: { apply: (c) => (globalCycle('DISABLE_GUARD_COMBAT_BONUS')(c), 'Buff chiến lực có điều kiện trấn thủ bị tắt trong 1 vòng.') },
  balance_by_vp: {
    apply: (c) => {
      const vp = (x: PlayerState) => x.achievementVP + c.state.territories.filter((t) => t.ownerId === x.id).reduce((s, t) => s + territoryVP(t.level), 0);
      const snap = c.state.players.map((x) => [x, vp(x)] as const);
      const min = Math.min(...snap.map((s) => s[1]));
      const max = Math.max(...snap.map((s) => s[1]));
      if (min === max) return 'Thế cân bằng.';
      const lows = snap.filter((s) => s[1] === min).map((s) => s[0]);
      const highs = snap.filter((s) => s[1] === max).map((s) => s[0]);
      const [gain, loss] = [scaled(c, 'lowCoins'), scaled(c, 'highLoss')];
      const lowTxt = lows.map((x) => {
        credit(c.state, x.id, gain);
        return `${x.name} +${gain} & ${cardTxt(grantByRound(c, x.id))}`;
      });
      const highTxt = highs.map((x) => `${x.name} -${debitAvailable(c.state, x.id, loss)}`);
      return `Phán Quyết — thấp nhất: ${lowTxt.join('; ')}. Cao nhất: ${highTxt.join(', ')}.`;
    },
  },

  // -------------------------------------------------------------------------
  // EVENT_SYSTEM_35 — EVT26–EVT35
  // -------------------------------------------------------------------------
  fusion_material_discount: {
    apply: (c) => (self('FUSION_REDUCED_MATERIALS', 1)(c), `${c.p.name}: lần dung hợp tiếp theo chỉ cần ${num(c, 'requiredCount')} thẻ cùng độ hiếm.`),
  },
  grant_region_element_sr: {
    prepare: (c) => {
      const els = regionElements(c.state);
      return els.length ? { choose: 'ELEMENT', options: els } : null;
    },
    apply: (c, choice) => {
      const el = String(choice);
      const top: Rarity = c.rng.next() < num(c, 'ssrChance') * ssrScaleAt(c.state.tableRound) ? 'SSR' : (c.params.rarity as Rarity);
      for (const r of downFrom(top)) {
        const pool = CARD_DEFS_BY_RARITY(c.state, r).filter((d) => (d.elements as string[]).includes(el));
        if (!pool.length) continue;
        const def = pool[c.rng.int(pool.length)];
        c.p.cards.push(newCardInstance(c.state, def.id, c.p.id));
        fxCard(c.state, 'summon', def.id, c.p.id);
        return `${c.p.name} chọn hệ ${el}, nhận ${def.displayName} (${r}).`;
      }
      credit(c.state, c.p.id, num(c, 'fallbackCoins'));
      return `${c.p.name} chọn hệ ${el}: hết thức thần hợp lệ, nhận ${num(c, 'fallbackCoins')} linh thạch.`;
    },
  },
  vault_mature_or_interest: {
    apply: (c) => {
      const deps = c.p.vault ?? [];
      if (deps.length) {
        const principal = deps.reduce((a, v) => a + v.amount, 0);
        const total = settleVault(c.state, c.p, deps.slice());
        log(c.state, `Linh Khố của ${c.p.name} đáo hạn sớm: nhận ${total} linh thạch (gốc ${principal}).`, c.p.id, true);
        return VAULT_NOTE(c.p.name);
      }
      self('VAULT_NEXT_RATE', 1)(c);
      log(c.state, `${c.p.name}: lần gửi Linh Khố kế tiếp hưởng lãi ${num(c, 'rateBasisPoints') / 100}% (thay mức thường).`, c.p.id, true);
      return VAULT_NOTE(c.p.name);
    },
  },
  block_next_roll_skills: {
    apply: (c) => {
      const t = c.p.turnCount + 1;
      applyStatus(c.state, { statusKey: 'BLOCK_ROLL_SKILLS', sourceEventId: c.eventId, scope: 'PLAYER', targetId: c.p.id, appliedTurnSerial: c.state.turnSerial, startsOnOwnTurn: t, expiresAfterOwnTurn: t });
      return `${c.p.name} không dùng được kỹ năng điều chỉnh xúc xắc ở lượt cá nhân kế tiếp.`;
    },
  },
  block_upgrade_next_turn: {
    apply: (c) => {
      applyStatus(c.state, { statusKey: 'BLOCK_TERRITORY_UPGRADE', sourceEventId: c.eventId, scope: 'PLAYER', targetId: c.p.id, appliedTurnSerial: c.state.turnSerial, expiresAfterOwnTurn: c.p.turnCount + 1 });
      return `${c.p.name} không thể nâng cấp lãnh địa từ bây giờ tới hết lượt cá nhân kế tiếp.`;
    },
  },
  swap_random_same_rarity_reserve: {
    prepare: (c) => {
      const opts = swapOptions(c);
      return opts.length ? { choose: 'SWAP', options: opts } : null;
    },
    apply: (c, choice) => {
      const [oppId, myCardId] = String(choice).split(':');
      const opp = getPlayer(c.state, oppId);
      const mine = c.p.cards.find((x) => x.id === myCardId);
      const cands = mine ? swapCounterparts(c, mine, opp) : [];
      if (!mine || !cands.length) return 'Không còn thẻ hợp lệ để hoán đổi — bỏ qua.';
      const theirs = cands[c.rng.int(cands.length)];
      moveCard(c.state, mine, c.p, opp);
      moveCard(c.state, theirs, opp, c.p);
      fxCard(c.state, 'trade', theirs.definitionId, c.p.id, opp.id);
      fxCard(c.state, 'trade', mine.definitionId, opp.id, c.p.id);
      return `${c.p.name} hoán đổi ${CARD_BY_ID.get(mine.definitionId)!.displayName} lấy ${CARD_BY_ID.get(theirs.definitionId)!.displayName} (${CARD_BY_ID.get(theirs.definitionId)!.rarity}) của ${opp.name}.`;
    },
  },
  mark_pvp_bounty: {
    prepare: (c) => {
      const o = others(c);
      return o.length ? { choose: 'PLAYER', options: o.map((x) => x.id) } : null;
    },
    apply: (c, choice) => {
      const amount = scaled(c, 'rewardCoins');
      applyStatus(c.state, { statusKey: 'PVP_BOUNTY', sourceEventId: c.eventId, scope: 'PLAYER', targetId: String(choice), charges: 1, amount, appliedTurnSerial: c.state.turnSerial, expiresBeforeTurnSerial: c.state.turnSerial + 2 * N(c) });
      return `${nameOf(c, String(choice))} bị truy nã trong 2 vòng: ai thắng PvP trực tiếp người này đầu tiên nhận thêm ${amount} linh thạch.`;
    },
  },
  suppress_next_garrison_card: {
    prepare: (c) => {
      const t = c.state.territories.filter((x) => x.ownerId && x.ownerId !== c.p.id);
      return t.length ? { choose: 'TERRITORY', options: t.map((x) => x.regionSlot) } : null;
    },
    apply: (c, choice) => {
      const t = c.state.territories.find((x) => x.regionSlot === Number(choice))!;
      applyStatus(c.state, { statusKey: 'NEXT_GARRISON_SUPPRESSION', sourceEventId: c.eventId, scope: 'TERRITORY', targetId: String(t.regionSlot), charges: 1, appliedTurnSerial: c.state.turnSerial, ownerId: t.ownerId! });
      const ex = findStatus(c.state, 'NEXT_GARRISON_SUPPRESSION', String(t.regionSlot));
      if (ex) ex.ownerId = t.ownerId!;
      return `Lãnh địa ${REGION_BY_ID.get(t.regionId)!.name} của ${nameOf(c, t.ownerId!)}: 1 thức thần trấn thủ ngẫu nhiên sẽ vắng mặt ở lần phòng thủ kế tiếp.`;
    },
  },
  block_direct_pvp: { apply: (c) => (globalCycle('BLOCK_DIRECT_PVP')(c), 'Bình An Đình Chiến: cấm PvP trực tiếp toàn bàn trong 1 vòng (tranh lãnh địa, Yêu quái, Boss vẫn diễn ra).') },
  summon_extra_choice: { apply: (c) => (globalCycle('SUMMON_EXTRA_CHOICE')(c), `Linh Khí Thịnh Thế: trong 1 vòng, ô Triệu hồi cho chọn 1 trong ${Math.min(num(c, 'maxCandidates'), 1 + num(c, 'bonusChoices'))} thức thần.`) },
};

// ---------------------------------------------------------------------------
// Trợ giúp EVT27/EVT31
// ---------------------------------------------------------------------------

const CARD_DEFS_BY_RARITY = (state: GameState, r: Rarity) => [...CARD_BY_ID.values()].filter((d) => d.rarity === r && canGrant(state, d.id));

/** EVT27: các hệ (không trùng) của 4 lãnh địa đang có trên bàn, theo thứ tự regionSlot. */
export function regionElements(state: GameState): string[] {
  const out: string[] = [];
  for (const t of state.territories.slice().sort((a, b) => a.regionSlot - b.regionSlot)) {
    for (const el of elementsOfRegion(REGION_BY_ID.get(t.regionId)!)) if (!out.includes(el)) out.push(el);
  }
  return out;
}

/** EVT31: thẻ có thể bị đổi — DỰ BỊ, dùng được (không nghỉ/khóa), độ hiếm thuộc params.rarities. */
const swapEligible = (c: Ctx, x: CardInstance) =>
  x.assignment.kind === 'reserve' && isUsable(c.state, x) && String(c.params.rarities).split(',').includes(CARD_BY_ID.get(x.definitionId)!.rarity);

/** Thẻ đối thủ có thể nhận về: cùng độ hiếm, khác definition, và sau khi đổi mỗi bên không vượt giới hạn bản sao. */
function swapCounterparts(c: Ctx, mine: CardInstance, opp: PlayerState): CardInstance[] {
  const r = CARD_BY_ID.get(mine.definitionId)!.rarity;
  // Giới hạn bản sao trong engine là toàn bàn -> hoán đổi giữ nguyên tổng; vẫn kiểm tra để an toàn khi cấu hình đổi.
  const capOk = (defId: string) => copiesOf(c.state, defId) <= (RULES.maxCopiesPerName as Record<string, number>)[r];
  return opp.cards.filter((x) => swapEligible(c, x) && CARD_BY_ID.get(x.definitionId)!.rarity === r && x.definitionId !== mine.definitionId && capOk(x.definitionId) && capOk(mine.definitionId));
}

/** EVT31: danh sách "đối thủ:thẻ của mình" có ít nhất 1 thẻ đối ứng hợp lệ (không lộ thẻ cụ thể của đối thủ). */
function swapOptions(c: Ctx): string[] {
  const mine = c.p.cards.filter((x) => swapEligible(c, x));
  const out: string[] = [];
  for (const o of others(c)) for (const m of mine) if (swapCounterparts(c, m, o).length) out.push(`${o.id}:${m.id}`);
  return out;
}

/** Chuyển instance thật sang chủ mới: về dự bị, giữ runtime; hồi chiêu còn lại tính theo lượt cá nhân của chủ mới (như EVT17 không âm). */
function moveCard(state: GameState, card: CardInstance, from: PlayerState, to: PlayerState) {
  from.cards = from.cards.filter((x) => x !== card);
  const cd: Record<string, number> = {};
  for (const [k, t] of Object.entries(card.cooldowns)) {
    const left = t - from.turnCount;
    if (left > 0) cd[k] = to.turnCount + left;
  }
  card.cooldowns = cd;
  card.ownerId = to.id;
  card.assignment = { kind: 'reserve' };
  if (state.tileMarks?.length) state.tileMarks = state.tileMarks.filter((m) => m.cardId !== card.id);
  to.cards.push(card);
}

/** Mọi effectKey của 35 lá (trừ 'disabled') phải có handler. */
export function missingEventHandlers(): string[] {
  return ENABLED_EVENT_IDS.map((id) => EVENT_BY_ID.get(id)!.effectKey).filter((k) => !EVENT_HANDLERS[k]);
}

const finalize = (state: GameState, eventId: string, note: string, playerId: string) => {
  state.eventDeck.discardPile.push(eventId);
  state.lastEvent = { eventId, playerId, note, serial: (state.lastEvent?.serial ?? 0) + 1 };
  // Đợt 8: lịch sử ngắn (công khai) cho bảng "Sự kiện" ở client; chỉ để hiển thị.
  state.recentEvents = [...(state.recentEvents ?? []), { ...state.lastEvent, round: state.tableRound }].slice(-RECENT_EVENTS_MAX);
  log(state, `📜 ${EVENT_BY_ID.get(eventId)!.name}: ${note}`, playerId);
};

/** Rút 1 lá (đợt 32: mỗi lần tới ô Sự kiện đều rút, không giới hạn số lá mỗi lượt) và resolve; nếu cần chọn mục tiêu thì tạo pending. */
export function drawAndResolveEvent(state: GameState, p: PlayerState, rng: Rng): void {
  // Đợt 12: Quỷ Nữ Hồng Diệp đổi kỹ năng (lá phong) -> không còn xem 2 lá; pending eventPick chỉ còn cho snapshot cũ.
  runEvent(state, p, rng, drawTop(state, rng));
}

/** Chọn 1 trong 2 lá (Hồng Diệp). choice null = lá đầu (hết giờ). */
export function resolveEventPick(state: GameState, p: PlayerState, rng: Rng, choice: string | null): void {
  const pend = state.pending;
  if (!pend || pend.kind !== 'eventPick') throw new GameError('NO_PENDING', 'Không có lựa chọn lá sự kiện');
  const picked = choice ?? pend.options[0];
  if (!pend.options.includes(picked)) throw new GameError('BAD_TARGET', 'Lá không hợp lệ');
  state.pending = null;
  for (const o of pend.options) if (o !== picked) state.eventDeck.drawPile.push(o);
  runEvent(state, p, rng, picked);
}

/** Bảo đảm chồng bài còn lá (xáo discard) — dùng cho Phán Quan xem trước. */
export function ensureDeck(state: GameState, rng: Rng) {
  const d = state.eventDeck;
  if (d.drawPile.length === 0 && d.discardPile.length) {
    d.drawPile = rng.shuffle(d.discardPile);
    d.discardPile = [];
  }
}

function runEvent(state: GameState, p: PlayerState, rng: Rng, eventId: string): void {
  const def = EVENT_BY_ID.get(eventId)!;
  const h = EVENT_HANDLERS[def.effectKey];
  const c: Ctx = { state, p, rng, params: def.params, eventId };
  log(state, `${p.name} rút sự kiện: ${def.name} — ${def.description}`, p.id);
  // Thố Hoàn (đợt 13): sự kiện bất lợi (NEGATIVE) bạn rút phải có 50% bị hóa giải.
  if (def.category === 'NEGATIVE' && dodgeBadEvent(state, p, rng)) return finalize(state, eventId, `Thố Hoàn của ${p.name} hóa giải — không có hiệu lực.`, p.id);
  if (h.prepare) {
    const ch = h.prepare(c);
    if (!ch) return finalize(state, eventId, def.effectKey === 'force_direct_pvp' && directPvpBlocked(state) ? 'Bình An Đình Chiến đang có hiệu lực — không có giao tranh.' : 'không có mục tiêu hợp lệ — bỏ qua.', p.id);
    state.pending = { kind: 'event', eventId, choose: ch.choose, options: ch.options };
    return;
  }
  finalize(state, eventId, h.apply(c), p.id);
}

/** Đợt 13: sự kiện tương tác nhắm vào người chơi gây bất lợi -> người bị hại (Thố Hoàn có thể hóa giải). */
// EVENT_SYSTEM_35: truy nã (EVT32) và hộ vệ ly tán (EVT33) cũng là sự kiện nhắm vào đối thủ gây bất lợi.
const HARMFUL_TARGETED = new Set(['steal_coins', 'curse_next_battle', 'steal_reserve_r', 'block_territory_toll', 'mark_pvp_bounty', 'suppress_next_garrison_card']);
const TERRITORY_TARGETED = new Set(['block_territory_toll', 'suppress_next_garrison_card']);
function harmedPlayer(state: GameState, effectKey: string, picked: string | number): PlayerState | null {
  if (!HARMFUL_TARGETED.has(effectKey)) return null;
  const id = TERRITORY_TARGETED.has(effectKey) ? state.territories.find((t) => t.regionSlot === Number(picked))?.ownerId : String(picked);
  return state.players.find((x) => x.id === id) ?? null;
}

/** Hoàn tất lá đang chờ chọn. `choice` null = mặc định (hết giờ): mục tiêu đầu tiên / 1 bước. */
export function resolveEventChoice(state: GameState, p: PlayerState, rng: Rng, choice: string | number | null): void {
  const pend = state.pending;
  if (!pend || pend.kind !== 'event') throw new GameError('NO_PENDING', 'Không có sự kiện cần chọn');
  const picked = choice ?? pend.options[0];
  if (!pend.options.includes(picked)) throw new GameError('BAD_TARGET', 'Mục tiêu không hợp lệ');
  const def = EVENT_BY_ID.get(pend.eventId)!;
  state.pending = null;
  // Thố Hoàn (đợt 13): sự kiện đối thủ nhắm vào bạn gây bất lợi (cướp linh thạch, nguyền, phong tỏa lãnh địa, đoạt thẻ) có 50% bị hóa giải.
  const victim = harmedPlayer(state, def.effectKey, picked);
  if (victim && dodgeBadEvent(state, victim, rng)) return finalize(state, pend.eventId, `Thố Hoàn của ${victim.name} hóa giải — không có hiệu lực.`, p.id);
  const h = EVENT_HANDLERS[def.effectKey];
  const c: Ctx = { state, p, rng, params: def.params, eventId: pend.eventId };
  finalize(state, pend.eventId, h.apply(c, picked), p.id);
  h.after?.(c);
}

// ---------------------------------------------------------------------------
// Hạn trạng thái
// ---------------------------------------------------------------------------

/** Gọi đầu mỗi lượt (sau khi tăng turnSerial và turnCount của người sắp đi). */
export function expireStatuses(state: GameState, current: PlayerState) {
  state.statuses = state.statuses.filter((s) => {
    if (s.expiresBeforeTurnSerial !== undefined && state.turnSerial >= s.expiresBeforeTurnSerial) return false;
    if (s.expiresAfterOwnTurn !== undefined) {
      const owner = s.scope === 'PLAYER' ? s.targetId : s.scope === 'CARD' ? state.players.find((x) => x.cards.some((cd) => cd.id === s.targetId))?.id : undefined;
      if (owner === current.id && current.turnCount > s.expiresAfterOwnTurn) return false;
    }
    // EVT33: gắn với chủ lãnh địa lúc đặt; đổi chủ / vô chủ -> hết hiệu lực.
    if (s.scope === 'TERRITORY' && s.ownerId !== undefined && state.territories.find((t) => String(t.regionSlot) === s.targetId)?.ownerId !== s.ownerId) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Hook battle (dùng chung Boss / Yêu quái / PvP sau này)
// ---------------------------------------------------------------------------

/**
 * Modifier EVENT cho người chơi trong 1 trận thực sự: EVT06 +2 / Thần Xã +1 (lấy mạnh hơn); EVT10 -2 / EVT15 -2 (lấy mạnh hơn, tiêu cả hai).
 * Không tiêu khi chưa có trận; gọi `consumeBattleStatuses` ngay sau khi khóa đội.
 */
export function battleEventEntries(state: GameState, playerId: string, present: boolean[]): LedgerEntry[] {
  const amountOf = (key: 'NEXT_BATTLE_EVENT_BUFF' | 'NEXT_BATTLE_EVENT_CURSE' | 'NEXT_BATTLE_EVENT_WEAKEN') => {
    const s = findStatus(state, key, playerId);
    return s ? s.amount ?? Number(EVENT_BY_ID.get(s.sourceEventId)?.params.amount ?? (key === 'NEXT_BATTLE_EVENT_BUFF' ? 1 : -1)) : 0;
  };
  const buff = amountOf('NEXT_BATTLE_EVENT_BUFF');
  const curse = amountOf('NEXT_BATTLE_EVENT_CURSE');
  const weaken = amountOf('NEXT_BATTLE_EVENT_WEAKEN');
  const pen = Math.min(curse, weaken);
  const out: LedgerEntry[] = [];
  present.forEach((here, i) => {
    if (!here) return;
    for (const [amount, effectKey] of [[buff, 'EVT06'], [pen, curse && curse <= weaken ? 'EVT15' : 'EVT10']] as const)
      if (amount !== 0) out.push({ id: `ev${i}${effectKey}`, sourceSide: 'PLAYER', sourceKind: 'EVENT', sourceId: effectKey, sourceSlot: i, effectKey, targetSide: 'PLAYER', targetSlot: i, amount, stage: 'BASE_MODIFIERS' });
  });
  return out;
}

/** EVT07: trận kế tiếp, mọi vị trí thua tính là hòa (đọc TRƯỚC khi consumeBattleStatuses). */
export const hasLossDraw = (state: GameState, playerId: string) => !!findStatus(state, 'NEXT_BATTLE_LOSS_DRAW', playerId);

/** `side`: đội đã ra trận, để ghi nhật ký thẻ bị Bỉ Ngạn Hoa khóa kỹ năng (đợt 23). */
export function consumeBattleStatuses(state: GameState, playerId: string, side: SSide) {
  if (consumeCharge(state, 'NEXT_BATTLE_SKILL_LOCK', playerId)) {
    const names = side.units.filter((u, i) => u && side.locked?.[i]).map((u) => CARD_BY_ID.get(u!.defId)!.displayName);
    log(state, `Bỉ Ngạn Hoa: ${getPlayer(state, playerId).name} ${names.length ? `bị khóa kỹ năng ${names.join(', ')} trong trận này` : 'không có thẻ nào bị khóa kỹ năng'}.`, playerId);
  }
  for (const k of ['NEXT_BATTLE_EVENT_BUFF', 'NEXT_BATTLE_EVENT_WEAKEN', 'NEXT_BATTLE_EVENT_CURSE', 'NEXT_BATTLE_LOSS_DRAW'] as const) consumeCharge(state, k, playerId);
}

export { canGrant };
