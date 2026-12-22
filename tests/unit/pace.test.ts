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
    expect(battleReplayMs({ steps: [{}, {}] } as never)).toBe(PACE.battleIntroMs + PACE.battleBaseMs + 2 * PACE.battleStepMs + 3 * PACE.battleCmpMs + PACE.battleVerdictMs + PACE.battleCloseMs);
  });

  it('recentEvents có trong view (mảng rỗng khi chưa có sự kiện)', () => {
    expect(toGameView(mk(), 'p0', new Set()).recentEvents).toEqual([]);
  });

  it('đợt 21: thẻ bay xếp hàng, tới ô không bằng xúc xắc và màn xâm nhập đều được cộng giờ', () => {
    const s0 = mk();
    const m = paceMarks(s0);
    expect(presentationMs({ ...m, cardFxSeq: m.cardFxSeq - 2 }, s0)).toBe(2 * PACE.cardFxMs);
    expect(presentationMs({ ...m, cardFxSeq: m.cardFxSeq - 9 }, s0)).toBe(PACE.cardFxMax * PACE.cardFxMs);
    const moved: GameState = { ...s0, landing: { serial: 1, playerId: cur(s0), tile: 3 } };
    expect(presentationMs(m, moved)).toBe(PACE.arriveMs);
    const war: GameState = { ...s0, log: [...s0.log, { ...s0.log[0], seq: 9999, text: 'A tuyên chiến lãnh địa X của B.' }] };
    expect(presentationMs(m, war)).toBe(PACE.warIntroMs);
  });

  it('đợt 21: gieo xong ghi nhận landing đúng ô để client hiện popup trước khi ô kích hoạt', () => {
    let s = mk();
    s = applyAction(s, cur(s), { type: 'roll' });
    for (let i = 0; i < 3 && s.phase === 'ROLL_MODIFIER'; i++) s = applyAction(s, cur(s), { type: 'rollModify', kind: 'none' });
    expect(s.landing?.serial).toBeGreaterThanOrEqual(1);
    expect(toGameView(s, cur(s), new Set()).landing).toEqual(s.landing);
  });

  it('đợt 22: mua lãnh địa ghi mốc claim (công khai) và cộng thời gian màn "có chủ mới"', () => {
    const s = mk();
    const id = cur(s);
    const t = s.territories[0];
    const p = s.players.find((x) => x.id === id)!;
    p.position = t.tileIndex;
    s.phase = 'TILE_ACTION';
    s.pending = { kind: 'buy', territorySlot: t.regionSlot };
    const n = applyAction(s, id, { type: 'buyTerritory' });
    expect(n.claim).toEqual({ serial: 1, playerId: id, regionSlot: t.regionSlot, kind: 'buy', price: 200 });
    expect(toGameView(n, 'p0', new Set()).claim).toEqual(n.claim);
    expect(presentationMs(paceMarks(s), n)).toBe(PACE.claimMs);
  });
});
