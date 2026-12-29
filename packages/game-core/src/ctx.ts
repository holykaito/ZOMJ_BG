import type { GameState, PlayerState } from './types';

export class GameError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const MAX_LOG = 200;

/** `secret`: chỉ `playerId` thấy dòng này (vd. Linh Khố, đợt 23); view lọc bỏ với người khác. */
export function log(state: GameState, text: string, playerId?: string, secret = false) {
  state.log.push({ seq: state.logSeq++, round: state.tableRound, text, playerId, ...(secret ? { secret: true } : {}) });
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}

/** Ghi nhận 1 lần thẻ đổi chủ/triệu hồi để client chiếu hoạt ảnh (không ảnh hưởng luật). */
export function fxCard(state: GameState, kind: 'summon' | 'steal' | 'trade' | 'buy' | 'reward', definitionId: string, toId: string, fromId: string | null = null) {
  state.cardFx.push({ seq: state.cardFxSeq++, kind, definitionId, toId, fromId });
  if (state.cardFx.length > 8) state.cardFx.splice(0, state.cardFx.length - 8);
}

export function getPlayer(state: GameState, id: string): PlayerState {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new GameError('NO_PLAYER', 'Người chơi không tồn tại');
  return p;
}

/** Người đang phải hành động: người bị Khôi Lỗi Sư đẩy (đợt 37) nếu có, còn lại là chủ lượt. */
export function activePlayerId(state: GameState): string | null {
  if (state.phase === 'GAME_OVER' || state.phase === 'LOBBY') return null;
  return state.guest?.playerId ?? state.turnOrder[state.currentTurnIndex] ?? null;
}
