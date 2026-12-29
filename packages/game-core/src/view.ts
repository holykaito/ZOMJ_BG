import { currentPlayerId, ownershipVP } from './engine';
import { debtTotal } from './economy';
import { pendingView } from './interactions';
import { encounterTargets, interruptView } from './pvp';
import { CARD_BY_ID, RULES } from './config';
import { isUsable } from './economy';
import { bossUnits, tierFor } from './boss';
import { liveMaples, liveMarks, mapleTargets, puppetTargets, runtimeOf, shieldOf, shieldTargets } from './mapskills';
import type { CardInstance, CardView, GameState, GameView } from './types';

const toCardView = (c: CardInstance, turnCount: number): CardView => ({ id: c.id, definitionId: c.definitionId, assignment: c.assignment, restUntilTurn: c.restUntilTurn, restTurns: c.restUntilTurn === null ? null : Math.max(1, c.restUntilTurn - turnCount), ...(c.runtimePowerBonus ? { runtimeBonus: runtimeOf(c) } : {}), ...(c.songCharge ? { songCharge: c.songCharge } : {}), ...(c.seals ? { seals: c.seals } : {}), ...(c.primed ? { primed: true } : {}) });

/**
 * Projection gửi cho từng client: loại bỏ rngState, chỉ gửi thẻ của chính
 * người xem; đối thủ chỉ có số lượng thẻ + vị trí trấn thủ (không lộ thẻ trấn thủ).
 */
export function toGameView(state: GameState, viewerId: string | null, onlineIds: ReadonlySet<string>): GameView {
  const me = viewerId ? state.players.find((p) => p.id === viewerId) : undefined;
  return {
    version: state.version,
    phase: state.phase,
    settings: state.settings,
    regionIds: state.regionIds,
    tiles: state.tiles,
    // Lá chắn Nhất Mục Liên công khai, chỉ khi còn hiệu lực (đúng chủ hiện tại).
    territories: state.territories.map((t) => ({ ...t, shield: shieldOf(state, t.regionSlot) })),
    outPlayers: state.out ?? [],
    players: state.players.map((p) => {
      const own = ownershipVP(state, p.id);
      return {
        id: p.id,
        name: p.name,
        seat: p.seat,
        color: p.color,
        characterId: p.characterId ?? null,
        position: p.position,
        coins: p.coins,
        achievementVP: p.achievementVP,
        ownershipVP: own,
        totalVP: p.achievementVP + own,
        turnCount: p.turnCount,
        cardCount: p.cards.length,
        // Đợt 7b: thẻ trấn thủ là BÍ MẬT — chỉ chủ lãnh địa nhận thẻ; người khác chỉ biết vị trí nào có quân.
        garrison: p.id === viewerId ? p.cards.filter((c) => c.assignment.kind === 'garrison').map((c) => toCardView(c, p.turnCount)) : [],
        garrisonSlots: p.cards.flatMap((c) => (c.assignment.kind === 'garrison' ? [{ territorySlot: c.assignment.territorySlot, slot: c.assignment.slot }] : [])),
        online: onlineIds.has(p.id),
        debtTotal: debtTotal(p),
        riftFailed: p.rift ? p.rift.failedRolls : null,
        // Đợt 23: Linh Khố là chuyện riêng — chỉ chính chủ thấy các khoản gửi.
        vault: p.id === viewerId ? (p.vault ?? []).map((v) => ({ ...v })) : [],
      };
    }),
    turnOrder: state.turnOrder,
    currentPlayerId: currentPlayerId(state),
    guest: state.guest ? { playerId: state.guest.playerId, by: state.guest.by } : null,
    tableRound: state.tableRound,
    maxTableRounds: RULES.gameEnd.maxTableRounds,
    lastRoll: state.lastRoll,
    deadline: state.deadline,
    log: state.log.filter((l) => !l.secret || l.playerId === viewerId).slice(-60),
    winnerIds: state.winnerIds,
    myCards: me ? me.cards.map((c) => toCardView(c, me.turnCount)) : [],
    myId: me ? me.id : null,
    bosses: state.bosses.map((b) => {
      const tier = tierFor(state.tableRound);
      const u = bossUnits(tier, { bossInstanceId: b.bossInstanceId, round: state.tableRound });
      return {
        bossInstanceId: b.bossInstanceId,
        definitionId: b.definitionId,
        tileIndex: b.tileIndex,
        state: b.state,
        respawnAtRound: b.respawnAtRound ?? null,
        tierId: tier.id,
        basePowers: [u[0].basePower, u[1].basePower, u[2].basePower] as [number, number, number],
        guardCounts: [u[0].guardCount, u[2].guardCount] as [number, number],
        guardCards: [u[0].guardCardId!, u[2].guardCardId!] as [string, string],
        coins: tier.coins,
      };
    }),
    // hiddenMirage KHÔNG bao giờ có trong view: chỉ lộ slot bị ẩn.
    // Đợt 9: người bị ép (đang xếp đội) thấy encounter của chính mình, kể cả khi người tới Boss chưa đánh xong.
    bossEncounter:
      state.interrupt?.kind === 'bossRaid' && !!viewerId && state.interrupt.queue.includes(viewerId)
        ? {
            encounterId: `raid-${state.interrupt.bossInstanceId}-${state.turnSerial}`,
            bossInstanceId: state.interrupt.bossInstanceId,
            playerId: viewerId,
            tierId: tierFor(state.tableRound).id,
            maskedGuardSlot: state.interrupt.mirages[viewerId]?.slot ?? null,
            forced: true,
          }
        : state.bossEncounter
          ? {
              encounterId: state.bossEncounter.encounterId,
              bossInstanceId: state.bossEncounter.bossInstanceId,
              playerId: state.bossEncounter.playerId,
              tierId: state.bossEncounter.tierId,
              maskedGuardSlot: state.bossEncounter.hiddenMirage?.slot ?? null,
            }
          : null,
    lastBossBattle: state.lastBossBattle,
    lastBossRaid: state.lastBossRaid,
    lastMonsterBattle: state.lastMonsterBattle,
    turnSerial: state.turnSerial,
    // Phiếu lãi Linh Khố (EVT28) cũng chỉ chính chủ thấy.
    statuses: state.statuses.filter((s) => s.statusKey !== 'VAULT_NEXT_RATE' || s.targetId === viewerId),
    eventDeckCounts: { draw: state.eventDeck.drawPile.length, discard: state.eventDeck.discardPile.length },
    pending: pendingView(state, viewerId),
    lastEvent: state.lastEvent,
    landing: state.landing ?? null,
    claim: state.claim ?? null,
    recentEvents: state.recentEvents ?? [],
    cardFx: state.cardFx,
    myDebts: me ? me.debts : [],
    interrupt: interruptView(state, viewerId),
    encounter:
      state.phase === 'OPTIONAL_ENCOUNTER'
        ? {
            targets: encounterTargets(state, state.players.find((p) => p.id === currentPlayerId(state))!).map((t) => ({
              ...t,
              // Để đề nghị giao dịch, người đang lượt thấy thẻ dự bị (không khóa) của người cùng ô.
              ...(viewerId === currentPlayerId(state) ? { reserve: state.players.find((p) => p.id === t.id)!.cards.filter((c) => c.assignment.kind === 'reserve').map(toCardView) } : {}),
            })),
          }
        : null,
    lastPvpBattle: state.lastPvpBattle,
    roll: state.rollCtx,
    bonusRoll: { used: state.turnCtx.bonusRolls ?? 0, pending: !!state.turnCtx.bonusPending, waiting: state.phase === 'WAIT_ROLL' && (state.turnCtx.bonusRolls ?? 0) > 0 },
    tileMarks: liveMarks(state),
    mapleMarks: liveMaples(state),
    mySkills: mySkills(state, viewerId),
  };
}

/** Đợt 12: kỹ năng bản đồ chủ động (lá phong, lá chắn) người xem dùng được ngay (lượt mình, trước gieo / bước quản lý). */
function mySkills(state: GameState, viewerId: string | null): GameView['mySkills'] {
  if (!viewerId || currentPlayerId(state) !== viewerId || state.interrupt || (state.phase !== 'WAIT_ROLL' && state.phase !== 'TURN_MANAGE')) return undefined;
  const p = state.players.find((x) => x.id === viewerId);
  if (!p) return undefined;
  const maple = mapleTargets(state, p) ?? undefined;
  const shield = shieldTargets(state, p) ?? undefined;
  const puppet = puppetTargets(state, p) ?? undefined;
  return maple || shield || puppet ? { maple, shield, puppet } : undefined;
}
