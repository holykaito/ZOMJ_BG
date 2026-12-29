import { CARD_BY_ID, EVENT_BY_ID, REGION_BY_ID, RULES } from './config';
import { GameError, activePlayerId, fxCard, getPlayer, log } from './ctx';
import { traceFromSkills } from './trace';
import { CLOSE_LOSS_KEY, hasDrawWin, liveSlots, resolveSkills, reviveFirstLoss, saltedRand, type SSide, type SUnit } from './skills';
import { battleLimitReached, chargeMandatory, markBattle, consumeCharge, credit, debitAvailable, directPvpBlocked, findStatus, garrisonCards, hasGlobal, isLocked, isUsable, territoryOf, tollQuote, transferAvailable } from './economy';

import { battleEventEntries, consumeBattleStatuses, hasLossDraw } from './events';
import { shieldOf, logBattleDice, lossGrowth, consumeSong, consumePrime, foeSwap, runtimeOf, sealAttacker, skillLocked, victoryIncome } from './mapskills';
import type { BattleSetup, BattleSource, CardInstance, EncounterBlock, GameState, Interrupt, InterruptView, PlayerState, PvpRecap, PvpSlotRecap, TradeOffer } from './types';

/**
 * PvP 3v3 (trực tiếp / tuyên chiến lãnh địa / EVT18), gặp mặt, giao dịch, thẻ nghỉ.
 * Server tự tính toàn bộ; lineup là bí mật tới khi lật. Kỹ năng thức thần thuộc M4.
 */

export const INTERRUPT_SECONDS = 15;
const slotOfActive = (c: CardInstance) => (c.assignment.kind === 'active' ? c.assignment.slot : c.assignment.kind === 'garrison' ? c.assignment.slot : 9);
const bySlot = (a: CardInstance, b: CardInstance) => slotOfActive(a) - slotOfActive(b);

export const usableActive = (state: GameState, p: PlayerState) => p.cards.filter((c) => c.assignment.kind === 'active' && isUsable(state, c)).sort(bySlot);
export const usableGarrison = (state: GameState, slot: number, ownerId: string) =>
  garrisonCards(state, territoryOf(state, slot)).filter((c) => c.ownerId === ownerId && isUsable(state, c)).sort(bySlot);

export const pairKey = (state: GameState, a: string, b: string) => `${state.tableRound}:${[a, b].sort().join('|')}`;
export const pairUsed = (state: GameState, a: string, b: string) => state.pairLog.includes(pairKey(state, a, b));

const lineupOf = (pool: CardInstance[]): (string | null)[] => [0, 1, 2].map((i) => pool[i]?.id ?? null);

export function awaiting(state: GameState): string[] {
  const it = state.interrupt;
  if (!it) return [];
  switch (it.kind) {
    case 'challenge': return [it.defenderId];
    case 'arrange': return [it.battle.attackerId, it.battle.defenderId].filter((id) => !it.battle.locked.includes(id));
    case 'rest': return [it.playerId];
    case 'trade': return [it.offer.targetId];
    // Đợt 9: người tới Boss (nếu chưa đánh) + mọi người bị ép chưa đánh — tất cả xếp đội cùng lúc.
    case 'bossRaid': return [...(state.bossEncounter ? [state.bossEncounter.playerId] : []), ...it.queue];
  }
}

export const interruptSeconds = (state: GameState) => (state.interrupt?.kind === 'arrange' || state.interrupt?.kind === 'bossRaid' ? RULES.combat.battleSelectionTimeoutSeconds : INTERRUPT_SECONDS);

// ---------------------------------------------------------------------------
// Gặp mặt
// ---------------------------------------------------------------------------

/**
 * Đợt 24 (Toàn): dừng cùng ô với người khác thì LUÔN có gặp mặt, ở mọi loại ô, kể cả khi lượt này đã giao tranh
 * (ô Yêu quái/Boss/lãnh địa, hoặc lần gieo thêm) hay tới ô bằng dịch chuyển/sự kiện.
 * Đợt 32 (Toàn): một lượt được giao tranh nhiều lần. Mỗi lần gặp mặt, mỗi người chỉ được thách đấu/giao dịch 1 lần (`met`), xong người này
 * thì vẫn còn những người khác cùng ô; mỗi cặp vẫn chỉ đấu trực tiếp 1 trận mỗi vòng bàn (`block` nêu lý do không thách đấu được).
 */
export function encounterTargets(state: GameState, p: PlayerState): { id: string; canChallenge: boolean; block?: EncounterBlock }[] {
  if (state.turnCtx.encounterDone || state.turnCtx.skipMove) return [];
  return state.players
    .filter((o) => o.id !== p.id && o.position === p.position && !state.turnCtx.met?.includes(o.id))
    // EVT34 Bình An Đình Chiến: vẫn gặp mặt/giao dịch được, chỉ cấm thách đấu PvP trực tiếp.
    .map((o) => {
      const block: EncounterBlock | undefined = battleLimitReached(state) ? 'BATTLE_USED' : directPvpBlocked(state) ? 'CEASEFIRE' : pairUsed(state, p.id, o.id) ? 'PAIR_USED' : !usableActive(state, p).length ? 'NO_CARDS' : !usableActive(state, o).length ? 'FOE_NO_CARDS' : undefined;
      return { id: o.id, canChallenge: !block, ...(block ? { block } : {}) };
    });
}

export function doChallenge(state: GameState, p: PlayerState, targetId: string) {
  const t = encounterTargets(state, p).find((x) => x.id === targetId);
  if (!t || !t.canChallenge) throw new GameError('BAD_TARGET', 'Không thể thách đấu người này');
  (state.turnCtx.met ??= []).push(targetId);
  state.interrupt = { kind: 'challenge', challengerId: p.id, defenderId: targetId };
  log(state, `${p.name} thách đấu ${getPlayer(state, targetId).name}.`, p.id);
}

export function retreatFee() {
  return RULES.combat.retreatFee;
}

/** Phòng Giải trí: từ chối thách đấu phải trả phí cho người thách (thiếu tiền -> ghi nợ). */
export function declineFee() {
  return RULES.combat.declineFee;
}

export function doRespondChallenge(state: GameState, playerId: string, response: 'accept' | 'decline' | 'retreat') {
  const it = state.interrupt;
  if (!it || it.kind !== 'challenge') throw new GameError('NO_INTERRUPT', 'Không có lời thách đấu');
  const ch = getPlayer(state, it.challengerId);
  const df = getPlayer(state, it.defenderId);
  const challengeMode = state.settings.mode === 'challenge';
  if (response === 'accept') {
    state.interrupt = null;
    startBattle(state, 'ENCOUNTER', ch.id, df.id, null);
    return;
  }
  if (response === 'decline') {
    if (challengeMode) throw new GameError('BAD_RESPONSE', 'Phòng Tranh bá: chỉ có thể đánh hoặc rút lui trả phí');
    state.interrupt = null;
    const fee = declineFee();
    const { paid, debt } = chargeMandatory(state, df.id, ch.id, fee);
    log(state, `${df.name} từ chối lời thách đấu, trả ${paid} linh thạch cho ${ch.name}${debt > 0 ? ` (nợ ${debt})` : ''}.`, df.id);
    return;
  }
  if (!challengeMode) throw new GameError('BAD_RESPONSE', 'Phòng Giải trí: dùng "từ chối" (trả phí)');
  if (df.coins < retreatFee()) throw new GameError('NO_FUNDS', `Không đủ ${retreatFee()} linh thạch để rút lui — phải đánh`);
  debitAvailable(state, df.id, retreatFee());
  credit(state, ch.id, retreatFee());
  state.interrupt = null;
  log(state, `${df.name} trả ${retreatFee()} linh thạch cho ${ch.name} để rút lui.`, df.id);
}

export function defaultChallengeResponse(state: GameState): 'accept' | 'decline' | 'retreat' {
  const it = state.interrupt as Extract<Interrupt, { kind: 'challenge' }>;
  if (state.settings.mode !== 'challenge') return 'decline';
  return getPlayer(state, it.defenderId).coins >= retreatFee() ? 'retreat' : 'accept';
}

// ---------------------------------------------------------------------------
// Khởi tạo trận, sắp xếp, lật
// ---------------------------------------------------------------------------

export function startBattle(state: GameState, source: BattleSource, attackerId: string, defenderId: string, territorySlot: number | null) {
  const a = getPlayer(state, attackerId);
  const d = getPlayer(state, defenderId);
  markBattle(state);
  if (territorySlot === null) state.pairLog.push(pairKey(state, attackerId, defenderId));
  const squad = usableActive(state, a);
  const fullPool = territorySlot === null ? usableActive(state, d) : usableGarrison(state, territorySlot, defenderId);
  // EVT33 Hộ Vệ Ly Tán: 1 thẻ trấn thủ hợp lệ ngẫu nhiên vắng mặt (ô của nó tính là trống). Chỉ tiêu khi thực sự loại được 1 thẻ.
  const seq = state.nextBattleSeq;
  const absent = territorySlot !== null ? suppressGarrison(state, territorySlot, defenderId, fullPool, `pb${seq}`) : null;
  // Nhất Mục Liên (đợt 37): đội tấn công lãnh địa bị khóa 1 thẻ ngẫu nhiên (ô của nó tính là trống).
  const sealed = territorySlot !== null ? sealAttacker(state, a, d, squad, saltedRand(state.rngState, `pb${seq}:seal`)) : null;
  const aPool = squad.filter((c) => c !== sealed);
  const dPool = absent ? fullPool.filter((c) => c !== absent) : fullPool;
  const battle: BattleSetup = {
    battleId: `pb${state.nextBattleSeq++}`,
    source,
    attackerId,
    defenderId,
    territorySlot,
    lineups: { [attackerId]: lineupOf(squad).map((id) => (id === sealed?.id ? null : id)), [defenderId]: absent ? lineupOf(fullPool).map((id) => (id === absent.id ? null : id)) : lineupOf(dPool) },
    pools: { [attackerId]: aPool.map((c) => c.id), [defenderId]: dPool.map((c) => c.id) },
    locked: [],
    targets: {},
    ...(absent ? { absentCardId: absent.id } : {}),
    ...(sealed ? { sealedCardId: sealed.id } : {}),
  };
  const what = territorySlot !== null ? `tuyên chiến lãnh địa ${REGION_BY_ID.get(territoryOf(state, territorySlot).regionId)!.name} của ${d.name}` : source === 'EVT18' ? `bị ép giao tranh với ${d.name}` : `giao tranh với ${d.name}`;
  log(state, `${a.name} ${what}.`, a.id);
  if (absent) log(state, `🌫️ Hộ Vệ Ly Tán: ${CARD_BY_ID.get(absent.definitionId)!.displayName} của ${d.name} vắng mặt trong trận phòng thủ này.`, d.id);
  if (sealed) {
    log(state, `📿 Nhất Mục Liên của ${d.name} khóa ngẫu nhiên 1 thức thần tấn công của ${a.name} trong ${RULES.skills.sealFoeTurns} lượt.`, d.id);
    log(state, `📿 Thức thần của bạn bị khóa: ${CARD_BY_ID.get(sealed.definitionId)!.displayName}.`, a.id, true);
  }
  if (dPool.length === 0) {
    // Garrison rỗng: attacker (có ≥1 thẻ) thắng, không cần animation.
    state.interrupt = { kind: 'arrange', battle };
    resolveBattle(state, true);
    return;
  }
  state.interrupt = { kind: 'arrange', battle };
}

/** EVT33: chọn (RNG muối theo battleId, tất định) và tiêu hiệu ứng; null nếu không có hiệu ứng/không có thẻ để loại (giữ charge). */
function suppressGarrison(state: GameState, slot: number, ownerId: string, pool: CardInstance[], battleId: string): CardInstance | null {
  const st = findStatus(state, 'NEXT_GARRISON_SUPPRESSION', String(slot));
  if (!st) return null;
  if (st.ownerId !== ownerId) {
    state.statuses = state.statuses.filter((x) => x !== st); // đổi chủ -> hết hiệu lực
    return null;
  }
  if (!pool.length) return null;
  const pick = pool[Math.floor(saltedRand(state.rngState, `${battleId}:evt33`)() * pool.length) % pool.length];
  consumeCharge(state, 'NEXT_GARRISON_SUPPRESSION', String(slot));
  return pick;
}

export function doLockLineup(state: GameState, playerId: string, order: (string | null)[], targets?: Record<string, number>) {
  const it = state.interrupt;
  if (!it || it.kind !== 'arrange') throw new GameError('NO_INTERRUPT', 'Không có trận đang sắp xếp');
  const b = it.battle;
  if (!awaiting(state).includes(playerId)) throw new GameError('NOT_YOUR_TURN', 'Bạn đã khóa hoặc không tham gia');
  const ids = order.filter((x): x is string => x !== null);
  if (new Set(ids).size !== ids.length) throw new GameError('BAD_SQUAD', 'Thẻ bị trùng');
  if (ids.some((id) => !b.pools[playerId].includes(id))) throw new GameError('BAD_SQUAD', 'Thẻ không nằm trong đội đã chốt khi thách đấu');
  if (ids.length === 0) throw new GameError('EMPTY_SQUAD', 'Cần ít nhất 1 thẻ');
  for (const [cid, slot] of Object.entries(targets ?? {})) {
    if (!ids.includes(cid) || !Number.isInteger(slot) || slot < 0 || slot > 2) throw new GameError('BAD_TARGET', 'Mục tiêu kỹ năng không hợp lệ');
  }
  b.lineups[playerId] = order.slice();
  b.targets[playerId] = { ...(targets ?? {}) };
  b.locked.push(playerId);
  if (b.locked.length === 2) afterLock(state);
}

function afterLock(state: GameState) {
  resolveBattle(state, false);
}

/** Mặc định khi hết giờ: giữ thứ tự hiện tại. */
export function defaultLineup(state: GameState, playerId: string): (string | null)[] {
  const it = state.interrupt as Extract<Interrupt, { kind: 'arrange' }>;
  return it.battle.lineups[playerId];
}

const regionBonusFor = (state: GameState, slot: number | null) => {
  if (slot === null || hasGlobal(state, 'DISABLE_REGION_BONUS')) return null;
  return REGION_BY_ID.get(territoryOf(state, slot).regionId)!.element;
};

export function unitOf(pl: PlayerState, cardId: string): SUnit {
  const c = pl.cards.find((x) => x.id === cardId)!;
  const def = CARD_BY_ID.get(c.definitionId)!;
  return { cardId: c.id, defId: c.definitionId, key: def.effectKey, base: def.basePower, runtime: runtimeOf(c), elements: def.elements as string[], ...(c.songCharge ? { charge: c.songCharge } : {}), ...(c.primed ? { primed: true } : {}) };
}

export const sideSetup = (state: GameState, pl: PlayerState, ids: (string | null)[], role: SSide['role'], targets: Record<string, number>): SSide => ({
  units: ids.map((id) => (id ? unitOf(pl, id) : null)),
  role,
  targets,
  extra: battleEventEntries(state, pl.id, ids.map((x) => x !== null)).map((m) => ({ slot: m.targetSlot, amount: m.amount, label: `Sự kiện ${m.effectKey}` })),
  coins: pl.coins,
  // Bỉ Ngạn Hoa (đợt 23): thẻ bị khóa kỹ năng trong trận này.
  locked: ids.map((id) => !!id && skillLocked(state, pl, id)),
});

function resolveBattle(state: GameState, autoWin: boolean) {
  const it = state.interrupt as Extract<Interrupt, { kind: 'arrange' }>;
  const b = it.battle;
  state.interrupt = null;
  const A = getPlayer(state, b.attackerId);
  const D = getPlayer(state, b.defenderId);
  const war = b.territorySlot !== null;
  const elem = regionBonusFor(state, b.territorySlot);
  // Đợt 14b: Yên Yên La hoán đổi 2 thẻ bên đối phương ngay sau khi công khai đội hình (trước mọi kỹ năng).
  const swaps = foeSwap(state, b, A, D);
  const sa = sideSetup(state, A, b.lineups[A.id], war ? 'ATTACK' : 'DIRECT', b.targets[A.id] ?? {});
  const sd = sideSetup(state, D, b.lineups[D.id], war ? 'DEFEND' : 'DIRECT', b.targets[D.id] ?? {});
  for (const w of swaps) {
    const [src, own] = w.side === 'D' ? [sa, b.lineups[A.id]] : [sd, b.lineups[D.id]];
    src.swapped = { srcSlot: own.indexOf(w.cardId), targetSlots: w.slots };
  }
  if (autoWin) sa.locked = sd.locked = undefined; // không giao tranh thật: hiệu ứng "trận kế tiếp" giữ nguyên
  const regionId = war ? territoryOf(state, b.territorySlot!).regionId : null;
  const res = resolveSkills([sa, sd], { regionId, regionElement: elem, disableGuardBonus: hasGlobal(state, 'DISABLE_GUARD_COMBAT_BONUS'), rand: saltedRand(state.rngState, b.battleId) });
  // Thiên Chiếu (đợt 12): vị trí hòa chiến lực (hai bên đều có thẻ) tính thắng cho phe có Thiên Chiếu; cả hai cùng có thì như thường.
  const drawWin: [boolean, boolean] = [hasDrawWin(sa, res.sealed[0]), hasDrawWin(sd, res.sealed[1])];
  const lossDraw: [boolean, boolean] = [hasLossDraw(state, A.id), hasLossDraw(state, D.id)];
  // Trận thật mới tiêu trạng thái "trận kế tiếp" (EVENT_SYSTEM_35 §3.3: thắng tự động do trấn thủ rỗng thì không tiêu).
  if (!autoWin) {
    consumeBattleStatuses(state, A.id, sa);
    consumeBattleStatuses(state, D.id, sd);
  }
  const names = [A, D];
  const card = (s: 0 | 1, i: number): PvpSlotRecap['attackerCard'] => {
    const u = (s === 0 ? sa : sd).units[i];
    if (!u) return null;
    const mods: { label: string; amount: number }[] = [];
    if (res.region[s][i]) mods.push({ label: `Hệ ${elem} (lãnh địa)`, amount: res.region[s][i] });
    if (u.runtime) mods.push({ label: 'Tích lũy runtime', amount: u.runtime });
    for (const m of res.mods.filter((x) => x.targetSide === s && x.targetSlot === i)) {
      const who = m.defId ? CARD_BY_ID.get(m.defId)!.displayName : m.label;
      mods.push(m.blocked ? { label: `${who} (${m.blocked})`, amount: 0 } : { label: m.defId ? `${who}: ${m.effectKey}` : m.label, amount: m.amount });
    }
    return { definitionId: u.defId, base: u.base, mods, final: res.finals[s][i], sealed: res.sealed[s][i] || undefined };
  };
  const ac = [0, 1, 2].map((i) => card(0, i));
  const dc = [0, 1, 2].map((i) => card(1, i));
  const slots: PvpSlotRecap[] = [0, 1, 2].map((i) => {
    const x = ac[i];
    const y = dc[i];
    let result: 'A' | 'D' | 'T';
    if (!x && !y) result = 'T';
    else if (!x) result = 'D';
    else if (!y) result = 'A';
    else if (x.final !== y.final) result = x.final > y.final ? 'A' : 'D';
    else if (drawWin[0] !== drawWin[1]) {
      result = drawWin[0] ? 'A' : 'D';
      return { attackerCard: x, defenderCard: y, result, lightWin: result } as PvpSlotRecap;
    } else result = 'T'; // Đợt 28 (Toàn): bằng chiến lực là Hòa ở mọi loại trận; tổng số vị trí thắng bằng nhau thì phe thủ vẫn giữ lãnh địa (bên dưới).
    return { attackerCard: x, defenderCard: y, result } as PvpSlotRecap;
  });
  // Cứu vị trí thua → hòa: EVT07 (mọi vị trí thua) rồi Đào Hoa Yêu (1 lần/trận, vị trí thua đầu tiên).
  for (const s of [0, 1] as const) {
    const lostRes = s === 0 ? 'D' : 'A';
    if (lossDraw[s])
      slots.forEach((sl) => {
        if (sl.result === lostRes && (s === 0 ? sl.attackerCard : sl.defenderCard)) { sl.result = 'T'; sl.saved = { side: s === 0 ? 'A' : 'D', by: 'event' }; }
      });
    const r = reviveFirstLoss(s === 0 ? sa : sd, res.sealed[s], slots.map((sl) => sl.result === lostRes));
    if (r >= 0) { slots[r].result = 'T'; slots[r].saved = { side: s === 0 ? 'A' : 'D', by: 'revive' }; }
  }
  const aW = slots.filter((x) => x.result === 'A').length;
  const dW = slots.filter((x) => x.result === 'D').length;
  const outcome: PvpRecap['outcome'] = autoWin ? 'ATTACKER' : aW > dW ? 'ATTACKER' : dW > aW ? 'DEFENDER' : war ? 'DEFENDER' : 'DRAW';
  const rec: PvpRecap = { trace: traceFromSkills([sa, sd], res, elem ? `Hệ ${elem} (lãnh địa)` : null), battleId: b.battleId, source: b.source, attackerId: A.id, defenderId: D.id, territorySlot: b.territorySlot, tableRound: state.tableRound, slots, attackerWins: aW, defenderWins: dW, outcome, coinsMoved: 0, vp: 0, tollPaid: 0, tollDebt: 0, autoWin, ...(swaps.length ? { swaps: swaps.map(({ side, slots: at }) => ({ side, slots: at })) } : {}), ...(b.absentCardId ? { absentDefinitionId: D.cards.find((c) => c.id === b.absentCardId)?.definitionId } : {}), ...(b.sealedCardId ? { sealedDefinitionId: A.cards.find((c) => c.id === b.sealedCardId)?.definitionId } : {}) };
  const winner = outcome === 'ATTACKER' ? A : outcome === 'DEFENDER' ? D : null;
  const loser = outcome === 'ATTACKER' ? D : outcome === 'DEFENDER' ? A : null;
  const ws: 0 | 1 = outcome === 'ATTACKER' ? 0 : 1;
  let note = '';
  // Nhật Hòa Phường (đợt 29b): bên thua sát nút đúng 1-2 mà thẻ có mặt, không bị phong ấn. Trực tiếp: người thắng không được cộng VP.
  // Lãnh địa: chỉ khi phe thủ thua, giữ nguyên chủ/cấp (không tốn lá chắn).
  const ls: 0 | 1 = ws === 0 ? 1 : 0;
  const closeLoss = !!loser && Math.max(aW, dW) === 2 && Math.min(aW, dW) === 1 && liveSlots(ls === 0 ? sa : sd, res.sealed[ls], CLOSE_LOSS_KEY).length > 0;
  if (!war && winner && loser) {
    rec.coinsMoved = transferAvailable(state, loser.id, winner.id, RULES.combat.pvpDirectReward);
    rec.vp = closeLoss ? 0 : RULES.gameEnd.pvpWinVP;
    if (closeLoss) rec.closeKept = true;
    winner.achievementVP += rec.vp;
    const gains = [rec.coinsMoved ? `+${rec.coinsMoved} linh thạch` : '', rec.vp ? `+${rec.vp} VP` : ''].filter(Boolean).join(', ');
    note = `${gains ? ` ${winner.name}: ${gains}.` : ''}${closeLoss ? ` Nhật Hòa Phường của ${loser.name}: thua 1-2 nên ${winner.name} không được cộng VP.` : ''}`;
    // EVT32 Bách Quỷ Truy Nã: thắng PvP trực tiếp thật sự người bị truy nã -> +rewardCoins từ hệ thống, tiêu lệnh truy nã.
    const bounty = findStatus(state, 'PVP_BOUNTY', loser.id);
    if (bounty && !autoWin) {
      const amount = bounty.amount ?? Number(EVENT_BY_ID.get(bounty.sourceEventId)?.params.rewardCoins ?? 0);
      consumeCharge(state, 'PVP_BOUNTY', loser.id);
      credit(state, winner.id, amount);
      rec.bounty = amount;
      note += ` Truy nã ${loser.name}: ${winner.name} nhận thêm ${amount} linh thạch.`;
    }
  } else if (war && outcome === 'ATTACKER') {
    const t = territoryOf(state, b.territorySlot!);
    const from = RULES.territory.warLossDowngradeFromLevel;
    if (closeLoss) {
      rec.closeKept = true;
      note = ` Nhật Hòa Phường giữ ${REGION_BY_ID.get(t.regionId)!.name} cho ${D.name} (thua 1-2, không mất VP hay cấp lãnh địa).`;
    } else if (shieldOf(state, t.regionSlot)) {
      // Nhất Mục Liên (đợt 12): lá chắn tiêu hao, lãnh địa giữ nguyên chủ/cấp/trấn thủ; người thắng không phải nộp thêm.
      t.shield = null;
      rec.shielded = true;
      note = ` Lá chắn Nhất Mục Liên giữ ${REGION_BY_ID.get(t.regionId)!.name} cho ${D.name} (không bị chiếm/hạ cấp).`;
    } else if (from > 0 && t.level >= from) {
      // Đợt 7, 33: thua thì hạ 1 cấp, chủ và trấn thủ giữ nguyên; chỉ lãnh địa đã về cấp 0 mới bị chiếm.
      rec.downgraded = { from: t.level, to: t.level - 1 };
      t.level -= 1;
      note = ` ${REGION_BY_ID.get(t.regionId)!.name} của ${D.name} bị hạ xuống cấp ${t.level}.`;
    } else {
      state.pending = { kind: 'capture', territorySlot: b.territorySlot! };
      note = ` ${A.name} có thể tiếp quản (${capturePriceOf(t.level)} linh thạch).`;
    }
  } else if (war) {
    const t = territoryOf(state, b.territorySlot!);
    // Phí cơ bản đã tự nộp khi đặt chân tới; thua phải nộp thêm (hệ số-1) lần.
    const toll = findStatus(state, 'BLOCK_TERRITORY_TOLL', String(t.regionSlot)) ? 0 : tollQuote(state, t) * Math.max(0, RULES.territory.lossTollMultiplier - 1);
    const r = chargeMandatory(state, A.id, D.id, toll);
    rec.tollPaid = r.paid;
    rec.tollDebt = r.debt;
    note = toll ? ` ${A.name} nộp thêm ${toll} linh thạch${r.debt ? ` (ghi nợ ${r.debt})` : ''}.` : '';
  }

  if (!autoWin) logBattleDice(state, res.battleDice, [A, D]);
  // Hậu chiến (POST_RESULT / POST_REWARD): chỉ thẻ có mặt, không bị phong ấn.
  const lineupSet = (s: 0 | 1) => (s === 0 ? sa : sd);
  const liveKeys = (s: 0 | 1, key: string) => [0, 1, 2].filter((i) => lineupSet(s).units[i]?.key === key && !res.sealed[s][i]);
  if (winner && loser) {
    const won = (i: number) => (ws === 0 ? slots[i].result === 'A' : slots[i].result === 'D');
    const extra: string[] = [];
    for (const i of liveKeys(ws, 'victory_growth')) {
      const opp = (ws === 0 ? slots[i].defenderCard : slots[i].attackerCard);
      if (won(i) && opp) {
        const c = winner.cards.find((x) => x.id === lineupSet(ws).units[i]!.cardId)!;
        c.runtimePowerBonus = Math.min(3, (c.runtimePowerBonus ?? 0) + 1);
        extra.push('Tửu Thôn +1 runtime');
      }
    }
    const income = victoryIncome(state, winner, b.lineups[winner.id], (i) => res.sealed[ws][i]);
    if (income) extra.push(income);
    for (const sl of slots) if (sl.saved) extra.push(sl.saved.by === 'revive' ? 'Đào Hoa Yêu hồi sinh 1 vị trí → hòa' : 'Thần Điện Ban Ân: vị trí thua → hòa');
    if (!war && winner.id === A.id && activePlayerId(state) === A.id && !state.turnCtx.postMoveUsed && liveKeys(0, 'pvp_move_2').length) state.pending = { kind: 'postMove' };
    if (extra.length) note += ` (${extra.join('; ')})`;
  }
  // Đợt 13: Khiêu Đệ của bên thua (có mặt, không bị phong ấn) +1 tích lũy.
  if (winner && loser) {
    const ls: 0 | 1 = loser.id === A.id ? 0 : 1;
    lossGrowth(state, loser, b.lineups[loser.id], (i) => res.sealed[ls][i]);
  }
  // Đợt 14: Khiêu Ca đủ điểm đã tham chiến (không bị phong ấn) dùng hết điểm.
  consumeSong(state, A, b.lineups[A.id], (i) => res.sealed[0][i]);
  consumeSong(state, D, b.lineups[D.id], (i) => res.sealed[1][i]);
  consumePrime(state, A, b.lineups[A.id], (i) => res.sealed[0][i]);
  consumePrime(state, D, b.lineups[D.id], (i) => res.sealed[1][i]);
  state.lastPvpBattle = rec;
  log(state, `⚔️ ${A.name} vs ${D.name}: ${slots.map((x) => (x.result === 'A' ? 'W' : x.result === 'D' ? 'L' : 'T')).join('/')} → ${outcome === 'DRAW' ? 'HÒA' : `${outcome === 'ATTACKER' ? A.name : D.name} THẮNG`}.${note}`, A.id);
  // Thẻ nghỉ: bên thua chọn 1 thẻ thất bại.
  if (loser && state.settings.restEnabled) {
    const ls: 0 | 1 = loser.id === A.id ? 0 : 1;
    const lostSide = loser.id === A.id ? 'D' : 'A';
    const cands = slots.map((x, i) => (x.result === lostSide && (ls === 0 ? x.attackerCard : x.defenderCard) ? b.lineups[loser.id][i] : null)).filter((x): x is string => !!x);
    const reviverIds = liveKeys(ls, 'revive_ally').map((i) => lineupSet(ls).units[i]!.cardId);
    if (cands.length) state.interrupt = { kind: 'rest', playerId: loser.id, candidates: cands, reviverIds };
  }
  void names;
}

export function doChooseRest(state: GameState, playerId: string, cardId: string | null) {
  const it = state.interrupt;
  if (!it || it.kind !== 'rest' || it.playerId !== playerId) throw new GameError('NO_INTERRUPT', 'Không có lựa chọn thẻ nghỉ');
  const pick = cardId ?? it.candidates[0];
  if (!it.candidates.includes(pick)) throw new GameError('BAD_CARD', 'Thẻ không nằm trong các vị trí thua');
  const p = getPlayer(state, playerId);
  const card = p.cards.find((c) => c.id === pick)!;
  card.restUntilTurn = p.turnCount + 1;
  state.interrupt = null;
  if (it.reviverIds.some((id) => id !== pick)) {
    card.restUntilTurn = null;
    log(state, `Đào Hoa Yêu phục hồi ngay thức thần vừa nghỉ.`, p.id);
    return;
  }
  log(state, `${p.name} cho 1 thức thần nghỉ đến hết lượt cá nhân kế tiếp.`, p.id);
}

// ---------------------------------------------------------------------------
// Tuyên chiến / tiếp quản lãnh địa
// ---------------------------------------------------------------------------

export function doDeclareWar(state: GameState, p: PlayerState) {
  const pd = state.pending;
  if (!pd || pd.kind !== 'toll') throw new GameError('NO_PENDING', 'Không ở lãnh địa đối thủ');
  if (battleLimitReached(state)) throw new GameError('BATTLE_USED', 'Đã giao tranh trong lượt này');
  if (usableActive(state, p).length === 0) throw new GameError('EMPTY_SQUAD', 'Cần ít nhất 1 thẻ xuất chiến hợp lệ');
  const t = territoryOf(state, pd.territorySlot);
  if (!t.ownerId || t.ownerId === p.id) throw new GameError('BAD_TARGET', 'Lãnh địa không hợp lệ');
  state.pending = null;
  startBattle(state, 'WAR', p.id, t.ownerId, t.regionSlot);
}

/** Giá tiếp quản theo cấp lãnh địa hiện tại (cấp càng cao càng đắt). */
export const capturePriceOf = (level: number) => RULES.territory.capturePriceByLevel[String(Math.min(3, Math.max(0, level)))] ?? RULES.territory.capturePrice;

export function doCapture(state: GameState, p: PlayerState, take: boolean) {
  const pd = state.pending;
  if (!pd || pd.kind !== 'capture') throw new GameError('NO_PENDING', 'Không có quyền tiếp quản');
  const t = territoryOf(state, pd.territorySlot);
  if (!take) {
    state.pending = null;
    log(state, `${p.name} không tiếp quản.`, p.id);
    return;
  }
  const price = capturePriceOf(t.level);
  const old = t.ownerId ? getPlayer(state, t.ownerId) : null;
  if (p.coins < price) {
    // Không đủ tiền: không chiếm được, lãnh địa thành vô chủ (trấn thủ cũ về dự bị).
    if (old) for (const c of old.cards) if (c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot) c.assignment = { kind: 'reserve' };
    t.ownerId = null;
    t.level = 0;
    state.pending = null;
    log(state, `${p.name} không đủ ${price} linh thạch để tiếp quản: ${REGION_BY_ID.get(t.regionId)!.name} trở thành lãnh địa vô chủ.`, p.id);
    return;
  }
  debitAvailable(state, p.id, price);
  if (old) {
    credit(state, old.id, price);
    for (const c of old.cards) if (c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot) c.assignment = { kind: 'reserve' };
  }
  t.ownerId = p.id;
  t.level = 1;
  t.acquiredTurn = state.turnSerial;
  state.pending = null;
  state.claim = { serial: (state.claim?.serial ?? 0) + 1, playerId: p.id, regionSlot: t.regionSlot, kind: 'capture', price };
  log(state, `${p.name} tiếp quản ${REGION_BY_ID.get(t.regionId)!.name} (trả ${price}), lãnh địa lên cấp 1.`, p.id);
}

// ---------------------------------------------------------------------------
// Giao dịch
// ---------------------------------------------------------------------------

function checkTrade(state: GameState, o: TradeOffer) {
  const a = getPlayer(state, o.proposerId);
  const b = getPlayer(state, o.targetId);
  if (a.id === b.id) throw new GameError('BAD_TRADE', 'Không thể tự giao dịch');
  const side = (p: PlayerState, ids: string[], coins: number) => {
    if (new Set(ids).size !== ids.length) throw new GameError('BAD_TRADE', 'Thẻ bị trùng');
    for (const id of ids) {
      const c = p.cards.find((x) => x.id === id);
      if (!c) throw new GameError('BAD_TRADE', 'Thẻ không thuộc người này');
      if (c.assignment.kind !== 'reserve') throw new GameError('BAD_TRADE', 'Chỉ giao dịch thẻ dự bị (không trấn thủ/xuất chiến)');
      if (isLocked(state, c.id)) throw new GameError('BAD_TRADE', 'Thẻ đang bị khóa');
    }
    if (coins > p.coins) throw new GameError('NO_FUNDS', `${p.name} không đủ linh thạch`);
  };
  side(a, o.giveCardIds, o.giveCoins);
  side(b, o.wantCardIds, o.wantCoins);
  if (o.giveCoins + o.giveCardIds.length === 0 || o.wantCoins + o.wantCardIds.length === 0) throw new GameError('BAD_TRADE', 'Giao dịch phải có đối ứng hai phía');
}

export function doProposeTrade(state: GameState, p: PlayerState, targetId: string, o: Omit<TradeOffer, 'proposerId' | 'targetId'>) {
  if (!encounterTargets(state, p).some((t) => t.id === targetId)) throw new GameError('BAD_TARGET', 'Người này không cùng ô');
  const offer: TradeOffer = { proposerId: p.id, targetId, ...o };
  checkTrade(state, offer);
  (state.turnCtx.met ??= []).push(targetId);
  state.interrupt = { kind: 'trade', offer };
  log(state, `${p.name} đề nghị giao dịch với ${getPlayer(state, targetId).name}.`, p.id);
}

export function doRespondTrade(state: GameState, playerId: string, accept: boolean) {
  const it = state.interrupt;
  if (!it || it.kind !== 'trade' || it.offer.targetId !== playerId) throw new GameError('NO_INTERRUPT', 'Không có đề nghị giao dịch');
  const o = it.offer;
  state.interrupt = null;
  const a = getPlayer(state, o.proposerId);
  const b = getPlayer(state, o.targetId);
  if (!accept) {
    log(state, `${b.name} từ chối giao dịch.`, b.id);
    return;
  }
  try {
    checkTrade(state, o); // kiểm tra lại, atomic
  } catch {
    log(state, 'Giao dịch bị hủy: điều kiện đã thay đổi.', b.id);
    return;
  }
  const move = (from: PlayerState, to: PlayerState, ids: string[]) => {
    for (const id of ids) {
      const c = from.cards.find((x) => x.id === id)!;
      from.cards = from.cards.filter((x) => x !== c);
      c.ownerId = to.id;
      c.assignment = { kind: 'reserve' };
      c.cooldowns = {};
      to.cards.push(c);
      fxCard(state, 'trade', c.definitionId, to.id, from.id);
    }
  };
  move(a, b, o.giveCardIds);
  move(b, a, o.wantCardIds);
  if (o.giveCoins) { debitAvailable(state, a.id, o.giveCoins); credit(state, b.id, o.giveCoins); }
  if (o.wantCoins) { debitAvailable(state, b.id, o.wantCoins); credit(state, a.id, o.wantCoins); }
  log(state, `🤝 ${a.name} và ${b.name} giao dịch: ${a.name} đưa ${o.giveCardIds.length} thẻ + ${o.giveCoins}, nhận ${o.wantCardIds.length} thẻ + ${o.wantCoins}.`, a.id);
}

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

export function interruptView(state: GameState, viewerId: string | null): InterruptView | null {
  const it = state.interrupt;
  if (!it) return null;
  const base = { kind: it.kind, awaiting: awaiting(state) } as InterruptView;
  switch (it.kind) {
    case 'challenge':
      return { ...base, challengerId: it.challengerId, defenderId: it.defenderId, retreatFee: state.settings.mode === 'challenge' ? retreatFee() : undefined };
    case 'arrange': {
      const b = it.battle;
      const mine = viewerId && b.pools[viewerId] ? { myPool: b.pools[viewerId], myLineup: b.lineups[viewerId] } : {};
      return { ...base, source: b.source, attackerId: b.attackerId, defenderId: b.defenderId, territorySlot: b.territorySlot, locked: b.locked, ...mine };
    }
    case 'rest':
      return { ...base, restPlayerId: it.playerId, ...(viewerId === it.playerId ? { restCandidates: it.candidates } : {}) };
    case 'bossRaid':
      return { ...base, bossInstanceId: it.bossInstanceId, bossRaidQueue: it.queue };
    case 'trade':
      if (viewerId !== it.offer.proposerId && viewerId !== it.offer.targetId) return base;
      {
        // Đợt 8: kèm definitionId để hai bên thấy hình thẻ trong giao dịch (chỉ 2 người trong cuộc).
        const defsOf = (pid: string, ids: string[]) => ids.map((id) => state.players.find((p) => p.id === pid)?.cards.find((c) => c.id === id)?.definitionId ?? '');
        return { ...base, trade: { ...it.offer, giveDefinitionIds: defsOf(it.offer.proposerId, it.offer.giveCardIds), wantDefinitionIds: defsOf(it.offer.targetId, it.offer.wantCardIds) } };
      }
  }
}
