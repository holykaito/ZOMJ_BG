import { describe, expect, it } from 'vitest';
import { PACE, applyAction, battleReplayMs, createGame, paceMarks, presentationMs, toGameView, type GameState, type RoomSettings } from '@zomj/game-core';

const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = () => createGame({ players: [0, 1, 2].map((i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed: 5 });
const cur = (s: GameState) => s.turnOrder[s.currentTurnIndex];

describe('Đợt 8 — nhịp trình diễn (server chờ client chiếu xong)', () => {
  it('không có mốc trước -> 0; trạng thái không đổi -> 0', () => {
    const s = mk();
    expect(presentationMs(null, s)).toBe(0);
    expect(presentationMs(paceMarks(s), s)).toBe(0);
  });

  it('gieo xúc xắc: xúc xắc + từng bước + popup đến ô', () => {
    const s0 = mk();
    const m = paceMarks(s0);
    let s1 = applyAction(s0, cur(s0), { type: 'roll' });
    if (s1.phase === 'ROLL_MODIFIER') s1 = applyAction(s1, cur(s1), { type: 'rollModify', kind: 'none' });
    const v = s1.lastRoll!.value;
    expect(presentationMs(m, s1)).toBeGreaterThanOrEqual(PACE.diceMs + v * PACE.stepMs + PACE.arriveMs);
  });

  it('đổi lượt có banner; trận mới cộng thời gian màn chiến đấu theo số bước', () => {
    const s0 = mk();
    const m = { ...paceMarks(s0), currentPlayerId: 'khác' };
    expect(presentationMs(m, s0)).toBe(PACE.turnBannerMs);
    expect(battleReplayMs({ steps: [{}, {}] } as never)).toBe(PACE.battleIntroMs + PACE.battleBaseMs + 2 * PACE.battleStepMs + 2 * PACE.battleCmpMs + PACE.battleCloseMs);
  });

  it('recentEvents có trong view (mảng rỗng khi chưa có sự kiện)', () => {
    expect(toGameView(mk(), 'p0', new Set()).recentEvents).toEqual([]);
  });
});
