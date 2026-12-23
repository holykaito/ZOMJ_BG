import { EVENT_BY_ID, type GameView } from '@zomj/game-core';

export type EventTone = 'good' | 'bad' | 'plain';

/** Sự kiện nhắm vào đối thủ mà người rút chỉ có lợi (cướp, nguyền, phong tỏa…). */
const DRAWER_GAINS = new Set(['EVT13', 'EVT15', 'EVT16', 'EVT17', 'EVT32', 'EVT33']);
/** Sự kiện toàn bàn mà ai cũng có lợi. */
const ALL_GAIN = new Set(['EVT21', 'EVT23', 'EVT35']);

/**
 * Đợt 28: sự kiện vừa rút có lợi, có hại hay bình thường VỚI NGƯỜI ĐANG XEM (chỉ để chọn âm thanh).
 * Người khác rút lá riêng của họ thì với mình là bình thường; lá toàn bàn thì xét theo tình trạng của mình.
 */
export function eventTone(eventId: string, playerId: string, game: Pick<GameView, 'myId' | 'players' | 'territories'>): EventTone {
  if (ALL_GAIN.has(eventId)) return 'good';
  if (eventId === 'EVT19') return game.territories.some((t) => t.ownerId === game.myId) ? 'bad' : 'plain';
  if (eventId === 'EVT25') {
    // Nhóm VP thấp nhất được thưởng, cao nhất bị phạt; mọi người bằng nhau thì không có gì.
    const vps = game.players.map((p) => p.totalVP);
    const mine = game.players.find((p) => p.id === game.myId)?.totalVP;
    const lo = Math.min(...vps), hi = Math.max(...vps);
    return mine === undefined || lo === hi ? 'plain' : mine === lo ? 'good' : mine === hi ? 'bad' : 'plain';
  }
  if (playerId !== game.myId) return 'plain';
  const category = EVENT_BY_ID.get(eventId)?.category;
  if (category === 'BENEFICIAL' || DRAWER_GAINS.has(eventId)) return 'good';
  return category === 'NEGATIVE' ? 'bad' : 'plain';
}
