import { describe, expect, it } from 'vitest';
import { BOSS_CONFIG, TILE_META, createGame, defaultTurnAction, toGameView, type RoomSettings } from '@zomj/game-core';

/** Đợt 7b: trấn thủ bí mật trong view; Boss bắt buộc (mặc định hết giờ = đánh); cấu hình thua Boss. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 31) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });

describe('Đợt 7b: thức thần trấn thủ bí mật', () => {
  it('chỉ chủ lãnh địa nhận thẻ trấn thủ; người khác chỉ thấy vị trí có quân, không có definitionId/id thẻ', () => {
    const s = mk(3);
    const owner = s.players[0];
    const t = s.territories[1];
    t.ownerId = owner.id;
    t.level = 1;
    const c = owner.cards[0];
    c.assignment = { kind: 'garrison', territorySlot: t.regionSlot, slot: 1 };
    const mine = toGameView(s, owner.id, new Set()).players.find((p) => p.id === owner.id)!;
    expect(mine.garrison.map((x) => x.id)).toEqual([c.id]);
    for (const viewer of [s.players[1].id, null]) {
      const v = toGameView(s, viewer, new Set());
      const pub = v.players.find((p) => p.id === owner.id)!;
      expect(pub.garrison).toEqual([]);
      expect(pub.garrisonSlots).toEqual([{ territorySlot: t.regionSlot, slot: 1 }]);
      // không rò rỉ ở bất kỳ đâu trong payload
      expect(JSON.stringify(v)).not.toContain(c.id);
    }
  });
});

describe('Đợt 7b: Boss bắt buộc', () => {
  it('hết giờ khi gặp Boss = hành động resolveTile (engine tự đánh, không bỏ qua); thua mất lossCoins > 0', () => {
    expect(BOSS_CONFIG.lossCoins).toBeGreaterThan(0);
    expect(TILE_META.boss.description).toMatch(/Bắt buộc/);
    const s = mk(2);
    s.phase = 'TILE_ACTION';
    s.bossEncounter = { encounterId: 'e', bossInstanceId: s.bosses[0].bossInstanceId, playerId: s.turnOrder[0], tableRound: 1, tierId: 'EARLY' } as never;
    expect(defaultTurnAction(s)!.action).toEqual({ type: 'resolveTile' });
  });
});
