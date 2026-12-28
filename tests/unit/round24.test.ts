import { describe, expect, it } from 'vitest';
import { RULES, Rng, applyAction, createGame, defaultTurnAction, encounterTargets, toGameView, type GameAction, type GameState } from '@zomj/game-core';
import { rollSkip } from './_roll';
import { legacyHands } from './_legacy';

/** Đợt 24 (Toàn): dừng cùng ô với người khác thì luôn có gặp mặt, ở mọi loại ô. */
const mk = () => legacyHands(createGame({ players: [0, 1, 2].map((i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null }, seed: 21 }));
const curId = (s: GameState) => s.turnOrder[s.currentTurnIndex];
const cur = (s: GameState) => s.players.find((p) => p.id === curId(s))!;
const act = (s: GameState, a: GameAction) => applyAction(s, curId(s), a);
/** Người đang lượt gieo tới ô `tile`, nơi đã có người khác đứng; `used`: cặp này đã đấu trong vòng này. */
function meetAt(tile: number, used = false) {
  const s = mk();
  const other = s.players.find((p) => p.id !== curId(s))!;
  cur(s).position = (tile - new Rng(s.rngState).die(6) + 28) % 28;
  other.position = tile;
  if (used) s.pairLog.push(`${s.tableRound}:${[curId(s), other.id].sort().join('|')}`);
  let r = rollSkip(s, curId(s));
  for (let k = 0; k < 10 && r.phase === 'TILE_ACTION'; k++) {
    const d = defaultTurnAction(r)!;
    r = applyAction(r, d.playerId, d.action);
  }
  return { s: r, other: other.id };
}

describe('Gặp mặt ở mọi ô', () => {
  it.each(RULES.board.tiles.map((t) => [t.index, t.type] as const))('ô %i (%s): xử lý ô xong là gặp mặt', (tile) => {
    const { s, other } = meetAt(tile);
    expect(s.phase).toBe('OPTIONAL_ENCOUNTER');
    expect(toGameView(s, curId(s), new Set()).encounter!.targets.map((t) => t.id)).toContain(other);
  });

  it('Linh Khố: gửi tiền xong vẫn gặp mặt và thách đấu được', () => {
    const vault = RULES.board.tiles.find((t) => t.type === 'vault')!.index;
    const s = mk();
    const other = s.players.find((p) => p.id !== curId(s))!;
    cur(s).position = (vault - new Rng(s.rngState).die(6) + 28) % 28;
    other.position = vault;
    let r = act(rollSkip(s, curId(s)), { type: 'vaultDeposit', amount: 100 });
    expect(r.phase).toBe('OPTIONAL_ENCOUNTER');
    r = act(r, { type: 'challenge', targetId: other.id });
    expect(r.interrupt?.kind).toBe('challenge');
  });

  it('đã đấu với người này trong vòng: vẫn gặp mặt nhưng chỉ giao dịch, không thách đấu', () => {
    const { s, other } = meetAt(9, true);
    expect(s.phase).toBe('OPTIONAL_ENCOUNTER');
    expect(encounterTargets(s, cur(s))).toContainEqual({ id: other, canChallenge: false, block: 'PAIR_USED' });
    expect(() => act(s, { type: 'challenge', targetId: other })).toThrow();
    const t = act(s, { type: 'proposeTrade', targetId: other, giveCoins: 10, giveCardIds: [], wantCoins: 5, wantCardIds: [] });
    expect(t.interrupt?.kind).toBe('trade');
    expect(act(s, { type: 'encounterSkip' }).phase).toBe('TURN_MANAGE');
  });

  it('dịch chuyển tới lãnh địa có người đứng: vẫn gặp mặt', () => {
    const s = mk();
    const terr = s.territories[2];
    s.players.find((p) => p.id !== curId(s))!.position = terr.tileIndex;
    cur(s).position = (21 - new Rng(s.rngState).die(6) + 28) % 28;
    let r = act(rollSkip(s, curId(s)), { type: 'teleportTo', territorySlot: terr.regionSlot });
    r = act(r, { type: 'resolveTile' });
    expect(r.phase).toBe('OPTIONAL_ENCOUNTER');
  });

  it('người cùng ô rời trận: không kẹt ở bước gặp mặt', () => {
    const { s } = meetAt(0);
    for (const p of s.players) if (p.id !== curId(s)) p.position = 5;
    expect(act(s, { type: 'encounterSkip' }).phase).toBe('TURN_MANAGE');
  });
});
