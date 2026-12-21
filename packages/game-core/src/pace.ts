import type { BattleTrace } from './trace';
import type { GameState } from './types';

/**
 * Đợt 8 (nhịp game): ước lượng thời gian client cần để TRÌNH DIỄN một thay đổi trạng thái ở tốc độ hoạt ảnh
 * mặc định (chậm). Server dùng để bot không hành động chồng lên hoạt ảnh và để cộng thêm vào hạn chờ của người chơi.
 * Chỉ ảnh hưởng thời gian chờ, không ảnh hưởng luật. Các hằng số phải khớp với client
 * (Dice.tsx, Board.tsx, Flow.tsx, BattleReplay.tsx, AutoClose.tsx).
 */
export const PACE = {
  /** Xúc xắc quay trước khi quân cờ bắt đầu đi. */
  diceMs: 900,
  stepMs: 260,
  /** Từ lúc quân tới ô đến lúc popup "đến ô" bật lên. */
  arriveLeadMs: 450,
  arriveMs: 3400,
  eventMs: 5200,
  turnBannerMs: 2000,
  /** Trình diễn trận: dạo đầu + chiến lực gốc + từng bước + 2 nhịp so sánh, rồi tự đóng sau 6 giây. */
  battleIntroMs: 2400,
  battleBaseMs: 1500,
  battleStepMs: 2100,
  battleCmpMs: 1900,
  battleCloseMs: 6000,
  /** Trận không có trace (cũ): bảng kết quả hiện ngay, chỉ chờ tự đóng. */
  battleNoTraceMs: 6000,
  /** Hoạt ảnh thẻ bay / linh thạch bay. */
  cardFxMs: 1800,
} as const;

/** Mốc để so sánh trạng thái trước/sau (lưu ở server, không gửi client). */
export interface PaceMarks {
  rollId: number;
  eventSerial: number;
  battles: string[];
  currentPlayerId: string | null;
  cardFxSeq: number;
}

export function paceMarks(g: GameState): PaceMarks {
  return {
    rollId: g.lastRoll?.rollId ?? 0,
    eventSerial: g.lastEvent?.serial ?? 0,
    battles: battleIds(g),
    currentPlayerId: g.currentTurnIndex >= 0 ? g.turnOrder[g.currentTurnIndex] ?? null : null,
    cardFxSeq: g.cardFxSeq ?? 0,
  };
}

function battleIds(g: GameState): string[] {
  return [g.lastMonsterBattle?.battleId, g.lastPvpBattle?.battleId, g.lastBossBattle?.battleId].filter((x): x is string => !!x);
}

export function battleReplayMs(trace: BattleTrace | undefined): number {
  if (!trace) return PACE.battleNoTraceMs;
  return PACE.battleIntroMs + PACE.battleBaseMs + trace.steps.length * PACE.battleStepMs + 2 * PACE.battleCmpMs + PACE.battleCloseMs;
}

/**
 * Thời gian trình diễn (ms) của các thay đổi từ `prev` sang `g`, theo thứ tự client chiếu tuần tự:
 * lượt mới → xúc xắc + đi + popup ô → popup sự kiện → màn chiến đấu.
 */
export function presentationMs(prev: PaceMarks | null, g: GameState): number {
  if (!prev) return 0;
  let ms = 0;
  const cur = paceMarks(g);
  if (cur.currentPlayerId !== prev.currentPlayerId && cur.currentPlayerId) ms += PACE.turnBannerMs;
  // Đợt 10: gieo trượt ở Khe Nứt -> không di chuyển, không popup đến ô.
  if (cur.rollId !== prev.rollId && g.lastRoll) ms += g.lastRoll.stuck ? PACE.diceMs : PACE.diceMs + g.lastRoll.value * PACE.stepMs + PACE.arriveLeadMs + PACE.arriveMs;
  if (cur.eventSerial !== prev.eventSerial) ms += PACE.eventMs;
  const fresh = (b: { battleId: string } | null) => !!b && !prev.battles.includes(b.battleId);
  if (fresh(g.lastMonsterBattle)) ms += battleReplayMs(g.lastMonsterBattle!.trace);
  if (fresh(g.lastPvpBattle)) ms += battleReplayMs(g.lastPvpBattle!.trace);
  if (fresh(g.lastBossBattle)) {
    ms += battleReplayMs(g.lastBossBattle!.trace);
    for (const r of g.lastBossRaid ?? []) ms += battleReplayMs(r.trace);
  }
  if (ms === 0 && cur.cardFxSeq !== prev.cardFxSeq) ms += PACE.cardFxMs;
  return ms;
}
