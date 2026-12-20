import { currentPlayerId, ownershipVP } from './engine';
import { debtTotal } from './economy';
import { pendingView } from './interactions';
import { encounterTargets, interruptView } from './pvp';
import { CARD_BY_ID, RULES } from './config';
import { isUsable } from './economy';
import { bossUnits, tierFor } from './boss';
import type { CardInstance, CardView, GameState, GameView } from './types';
import { activeSkillCards, cdReady, STEAL_KEY } from './mapskills';

const toCardView = (c: CardInstance, turnCount: number): CardView => ({ id: c.id, definitionId: c.definitionId, assignment: c.assignment, restUntilTurn: c.restUntilTurn, restTurns: c.restUntilTurn === null ? null : Math.max(1, c.restUntilTurn - turnCount) });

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
    territories: state.territories,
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
      };
    }),
    turnOrder: state.turnOrder,
    currentPlayerId: currentPlayerId(state),
    tableRound: state.tableRound,
    maxTableRounds: RULES.gameEnd.maxTableRounds,
    lastRoll: state.lastRoll,
    deadline: state.deadline,
    log: state.log.slice(-60),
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
    bossEncounter: state.bossEncounter
      ? {
          encounterId: state.bossEncounter.encounterId,
          bossInstanceId: state.bossEncounter.bossInstanceId,
          playerId: state.bossEncounter.playerId,
          tierId: state.bossEncounter.tierId,
          maskedGuardSlot: state.bossEncounter.hiddenMirage?.slot ?? null,
        }
      : state.interrupt?.kind === 'bossRaid' && viewerId === state.interrupt.queue[0]
        ? {
            encounterId: 'raid',
            bossInstanceId: state.interrupt.bossInstanceId,
            playerId: viewerId,
            tierId: tierFor(state.tableRound).id,
            maskedGuardSlot: state.interrupt.mirage?.slot ?? null,
            forced: true,
          }
        : null,
    lastBossBattle: state.lastBossBattle,
    lastBossRaid: state.lastBossRaid,
    lastMonsterBattle: state.lastMonsterBattle,
    turnSerial: state.turnSerial,
    statuses: state.statuses,
    eventDeckCounts: { draw: state.eventDeck.drawPile.length, discard: state.eventDeck.discardPile.length },
    pending: pendingView(state),
    lastEvent: state.lastEvent,
    cardFx: state.cardFx,
    myDebts: me ? me.debts : [],
    interrupt: interruptView(state, viewerId),
    encounter:
      state.phase === 'OPTIONAL_ENCOUNTER'
        ? {
            stealCards: viewerId && viewerId === currentPlayerId(state) && me ? activeSkillCards(state, me, STEAL_KEY).filter((c) => cdReady(c, me) && !state.turnCtx.stealUsed.includes(c.id)).map((c) => c.id) : [],
            targets: encounterTargets(state, state.players.find((p) => p.id === currentPlayerId(state))!).map((t) => ({
              ...t,
              // Để đề nghị giao dịch, người đang lượt thấy thẻ dự bị (không khóa) của người cùng ô.
              ...(viewerId === currentPlayerId(state) ? { reserve: state.players.find((p) => p.id === t.id)!.cards.filter((c) => c.assignment.kind === 'reserve').map(toCardView) } : {}),
            })),
          }
        : null,
    lastPvpBattle: state.lastPvpBattle,
    roll: state.rollCtx,
    eventPreview: viewerId && viewerId === currentPlayerId(state) && state.phase === 'WAIT_ROLL' && me && me.cards.some((c) => c.assignment.kind === 'active' && isUsable(state, c) && CARD_BY_ID.get(c.definitionId)!.effectKey === 'event_preview_1') ? (state.eventDeck.drawPile[0] ?? null) : null,
  };
}
