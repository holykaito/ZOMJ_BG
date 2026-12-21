import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import { RULES, applyAction, createGame, defaultActionForPhase, defaultTurnAction, toGameView, type GameState, type RoomSettings } from '@zomj/game-core';

const settings: RoomSettings = { maxPlayers: 4, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (n: number, seed = 7) =>
  createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Người ${i}`, seat: i })), settings, seed });

/** Chơi hết 1 lượt bằng hành động mặc định (kể cả giao tranh/Boss/tương tác chen ngang tùy RNG). */
function playTurn(s: GameState): GameState {
  const serial = s.turnSerial;
  for (let k = 0; k < 60 && s.turnSerial === serial && s.phase !== 'GAME_OVER'; k++) {
    const pid = s.turnOrder[s.currentTurnIndex];
    if (!s.interrupt && s.phase === 'WAIT_ROLL') {
      s = rollSkip(s, pid);
      continue;
    }
    const d = defaultTurnAction(s)!;
    s = applyAction(s, d.playerId, d.action);
  }
  return s;
}

describe('engine', () => {
  it('khởi tạo: 500 linh thạch, 3 thẻ R ở 3 slot active, 4 lãnh địa chưa chủ, WAIT_ROLL', () => {
    const s = mk(4);
    expect(s.phase).toBe('WAIT_ROLL');
    expect(s.regionIds).toHaveLength(4);
    expect(s.territories.map((t) => t.tileIndex)).toEqual([3, 10, 17, 24]);
    for (const p of s.players) {
      expect(p.coins).toBe(RULES.starting.coins);
      expect(p.position).toBe(0);
      expect(p.cards.map((c) => c.assignment)).toEqual([0, 1, 2].map((slot) => ({ kind: 'active', slot })));
    }
    expect(new Set(s.players.flatMap((p) => p.cards.map((c) => c.id))).size).toBe(12);
  });

  it('từ chối sai lượt, sai phase; state cũ không bị sửa', () => {
    const s = mk(2);
    expect(() => applyAction(s, 'p1', { type: 'roll' })).toThrow(/lượt/);
    expect(() => applyAction(s, 'p0', { type: 'endTurn' })).toThrow();
    const s2 = applyAction(s, 'p0', { type: 'roll' });
    expect(s.phase).toBe('WAIT_ROLL');
    expect(s.version).toBe(0);
    expect(s2.version).toBe(1);
    expect(() => applyAction(s2, 'p0', { type: 'roll' })).toThrow();
    expect(() => applyAction(s, 'p0', { type: 'hack' } as never)).toThrow();
  });

  it('gieo xúc xắc: di chuyển đúng, thưởng START khi vượt', () => {
    let s = mk(2, 124);
    let rewarded = 0;
    for (let i = 0; i < 60 && s.phase !== 'GAME_OVER'; i++) {
      const pid = s.turnOrder[s.currentTurnIndex];
      if (s.phase !== 'WAIT_ROLL') {
        s = playTurn(s); // bỏ di chuyển do sự kiện / đang chờ tương tác
        continue;
      }
      const before = s.players.find((p) => p.id === pid)!;
      const next = rollSkip(s, pid);
      const r = next.lastRoll!;
      if (r.stuck) {
        // Kẹt Khe Nứt Thời Không (đợt 10): không di chuyển.
        s = playTurn(next);
        continue;
      }
      expect(r.value).toBeGreaterThanOrEqual(1);
      expect(r.value).toBeLessThanOrEqual(6);
      expect(r.to).toBe((before.position + r.value) % 28);
      const after = next.players.find((p) => p.id === pid)!;
      const bonus = Math.min(RULES.starting.passStartMaxBonus, RULES.starting.passStartRoundBonus * (s.tableRound - 1));
      if (r.passedStart) expect(after.coins - before.coins).toBeGreaterThanOrEqual(RULES.starting.passStartReward + bonus - 200); // tile effects (event, tolls...) may shift coins
      if (r.passedStart) rewarded++;
      s = playTurn(next);
    }
    expect(rewarded).toBeGreaterThan(0);
  });

  it('vòng bàn tăng sau khi mọi người có 1 lượt; kết thúc sau 20 vòng có winner', () => {
    let s = mk(3);
    for (let i = 0; i < 3; i++) s = playTurn(s);
    expect(s.tableRound).toBe(2);
    expect(s.players.every((p) => p.turnCount === 1 || p.id === s.turnOrder[0])).toBe(true);
    while (s.phase !== 'GAME_OVER') s = playTurn(s);
    expect(s.tableRound).toBe(RULES.gameEnd.maxTableRounds);
    expect(s.winnerIds!.length).toBeGreaterThan(0);
    // hòa VP & lãnh địa -> nhiều linh thạch hơn thắng
    const maxCoins = Math.max(...s.players.map((p) => p.coins));
    for (const id of s.winnerIds!) expect(s.players.find((p) => p.id === id)!.coins).toBe(maxCoins);
    expect(() => applyAction(s, s.turnOrder[0], { type: 'roll' })).toThrow();
  });

  it('hành động mặc định theo phase cho timeout', () => {
    const s = mk(2);
    expect(defaultActionForPhase(s)).toEqual({ type: 'roll' });
  });

  it('view không lộ rngState và thẻ đối thủ', () => {
    const s = mk(3);
    const v = toGameView(s, 'p1', new Set(['p1']));
    const json = JSON.stringify(v);
    expect(json).not.toContain('rngState');
    expect(v.myCards).toHaveLength(3);
    expect(v.myCards.every((c) => s.players[1].cards.some((x) => x.id === c.id))).toBe(true);
    for (const id of s.players[0].cards.map((c) => c.id)) expect(json).not.toContain(`"${id}"`);
    expect(v.players[0].cardCount).toBe(3);
    expect(v.players.find((p) => p.id === 'p1')!.online).toBe(true);
  });

  it('deterministic: cùng seed cho cùng kết quả', () => {
    const a = playTurn(mk(4, 99));
    const b = playTurn(mk(4, 99));
    expect(a).toEqual(b);
  });
});

describe('ngưỡng thắng theo số người', () => {
  it('≤3 người: 15 VP; ≥4 người: 20 VP; hỗ trợ 8 người', async () => {
    const { targetVPFor } = await import('@zomj/game-core');
    expect([2, 3].map((n) => targetVPFor(n))).toEqual([15, 15]);
    expect([4, 6, 8].map((n) => targetVPFor(n))).toEqual([20, 20, 20]);
    expect(RULES.players.max).toBe(8);
  });
  it('kết thúc sớm đúng ngưỡng: 3 người đạt 15 VP thắng, 4 người 15 VP chưa thắng', () => {
    for (const [n, ends] of [[3, true], [4, false]] as const) {
      let s = mk(n);
      s.territories[0].ownerId = 'p0';
      s.territories[0].level = 3;
      s.territories[1].ownerId = 'p0';
      s.territories[1].level = 3;
      s.players[0].achievementVP = 9; // 6 + 9 = 15
      for (let i = 0; i < n; i++) if (s.phase !== 'GAME_OVER') s = playTurn(s);
      expect(s.phase === 'GAME_OVER').toBe(ends);
    }
  });
  it('8 người tạo trận được, màu ghế khác nhau', () => {
    const s = mk(8);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(8);
  });
});
