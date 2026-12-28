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
  /** Trình diễn trận: dạo đầu + chiến lực gốc + từng bước + 3 nhịp so sánh + phán quyết, rồi mới hiện thưởng và tự đóng sau 6 giây. */
  battleIntroMs: 2400,
  battleBaseMs: 1500,
  battleStepMs: 2100,
  battleCmpMs: 1900,
  battleVerdictMs: 3200,
  /** Màn "xâm nhập lãnh địa" trước khi giao tranh. */
  warIntroMs: 3200,
  /** Đợt 22: màn "có chủ mới" khi mua / tiếp quản lãnh địa (Claim.tsx). */
  claimMs: 4200,
  battleCloseMs: 6000,
  /** Trận không có trace (cũ): bảng kết quả hiện ngay, chỉ chờ tự đóng. */
  battleNoTraceMs: 6000,
  /** Hoạt ảnh mỗi thẻ bay (chiếu lần lượt, tối đa 4 thẻ mỗi lần). */
  cardFxMs: 3400,
  cardFxMax: 4,
} as const;

/** Mốc để so sánh trạng thái trước/sau (lưu ở server, không gửi client). */
export interface PaceMarks {
  rollId: number;
  eventSerial: number;
  battles: string[];
  currentPlayerId: string | null;
  cardFxSeq: number;
  landingSerial: number;
  warSeq: number;
  claimSerial: number;
}

export function paceMarks(g: GameState): PaceMarks {
  return {
    rollId: g.lastRoll?.rollId ?? 0,
    eventSerial: g.lastEvent?.serial ?? 0,
    battles: battleIds(g),
    currentPlayerId: g.currentTurnIndex >= 0 ? g.turnOrder[g.currentTurnIndex] ?? null : null,
    cardFxSeq: g.cardFxSeq ?? 0,
    landingSerial: g.landing?.serial ?? 0,
    warSeq: lastWarLog(g.log)?.seq ?? 0,
    claimSerial: g.claim?.serial ?? 0,
  };
}

/** Dòng nhật ký tuyên chiến lãnh địa gần nhất (mốc để chiếu màn "xâm nhập lãnh địa"). */
export function lastWarLog<T extends { seq: number; text: string }>(log: readonly T[]): T | undefined {
  for (let i = log.length - 1; i >= 0; i--) if (log[i].text.includes('tuyên chiến lãnh địa')) return log[i];
  return undefined;
}

function battleIds(g: GameState): string[] {
  return [g.lastMonsterBattle?.battleId, g.lastPvpBattle?.battleId, g.lastBossBattle?.battleId].filter((x): x is string => !!x);
}

export function battleReplayMs(trace: BattleTrace | undefined): number {
  if (!trace) return PACE.battleNoTraceMs;
  return PACE.battleIntroMs + PACE.battleBaseMs + trace.steps.length * PACE.battleStepMs + 3 * PACE.battleCmpMs + PACE.battleVerdictMs + PACE.battleCloseMs;
}

/**
 * Thời gian trình diễn (ms) của các thay đổi từ `prev` sang `g`, theo thứ tự client chiếu tuần tự:
 * lượt mới → xúc xắc + đi + popup ô → popup sự kiện → (popup ô mới nếu bị dịch chuyển) → màn chiến đấu → thẻ bay.
 */
export function presentationMs(prev: PaceMarks | null, g: GameState): number {
  if (!prev) return 0;
  let ms = 0;
  const cur = paceMarks(g);
  if (cur.currentPlayerId !== prev.currentPlayerId && cur.currentPlayerId) ms += PACE.turnBannerMs;
  // Đợt 10: gieo trượt ở Khe Nứt -> không di chuyển, không popup đến ô.
  if (cur.rollId !== prev.rollId && g.lastRoll) ms += g.lastRoll.stuck ? PACE.diceMs : PACE.diceMs + g.lastRoll.value * PACE.stepMs + PACE.arriveLeadMs + PACE.arriveMs;
  ms += Math.max(0, cur.eventSerial - prev.eventSerial) * PACE.eventMs; // đợt 32: một hành động có thể ra nhiều lá
  const rolled = cur.rollId !== prev.rollId;
  if (cur.landingSerial !== prev.landingSerial && g.landing && !(rolled && g.lastRoll?.to === g.landing.tile)) ms += PACE.arriveMs;
  if (cur.warSeq > prev.warSeq) ms += PACE.warIntroMs;
  if (cur.claimSerial > prev.claimSerial) ms += PACE.claimMs;
  const fresh = (b: { battleId: string } | null) => !!b && !prev.battles.includes(b.battleId);
  if (fresh(g.lastMonsterBattle)) ms += battleReplayMs(g.lastMonsterBattle!.trace);
  if (fresh(g.lastPvpBattle)) ms += battleReplayMs(g.lastPvpBattle!.trace);
  if (fresh(g.lastBossBattle)) {
    // Mỗi người chỉ xem trận Boss của mình, cùng lúc -> chờ trận dài nhất.
    ms += Math.max(battleReplayMs(g.lastBossBattle!.trace), ...(g.lastBossRaid ?? []).map((r) => battleReplayMs(r.trace)));
  }
  ms += Math.min(PACE.cardFxMax, Math.max(0, cur.cardFxSeq - prev.cardFxSeq)) * PACE.cardFxMs;
  return ms;
}
