import { legacyHands } from './_legacy';
import { settleRaid } from './_raid';
import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  BOSS_CONFIG, CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, applyAction, bossUnits, capturePriceOf, createGame, monsterRoundBonus, guardCardsFor, pickDefinition, sellPrice, tierFor,
  type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt đổi luật theo yêu cầu của chủ dự án (chiếm đất, nâng cấp, kinh tế, Boss, triệu hồi). */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: true, manualRegionIds: null };
const mk = (n = 3, seed = 21) =>
  legacyHands(createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed }));
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  p.position = (tile - die + 28) % 28;
  return rollSkip(s, cur(s).id);
}
const defOfPower = (n: number) => CARD_DEFINITIONS.find((d) => d.basePower === n)!.id;

describe('Đổi luật đợt 3', () => {
  it('nâng cấp chỉ khi đứng tại lãnh địa của mình', () => {
    let s = mk();
    const t = s.territories.find((x) => x.regionSlot === 1)!;
    t.ownerId = cur(s).id;
    t.level = 1;
    s = act(landOn(s, 27), { type: 'resolveTile' });
    expect(s.phase).toBe('TURN_MANAGE');
    expect(() => act(s, { type: 'upgrade', territorySlot: 1 })).toThrow(/đứng tại/);
  });

  it('giá tiếp quản tăng theo cấp lãnh địa', () => {
    expect([0, 1, 2, 3].map(capturePriceOf)).toEqual([100, 100, 150, 250]);
  });

  it('qua Xuất phát: thưởng tăng dần theo vòng, có trần', () => {
    const reward = (round: number) => {
      let s = mk();
      s.tableRound = round;
      const p = cur(s);
      p.position = 27;
      const c0 = p.coins;
      s = rollSkip(s, p.id);
      return cur(s).coins - c0 + (s.lastRoll!.passedStart ? 0 : 0);
    };
    const r1 = reward(1);
    const r6 = reward(6);
    expect(r6 - r1).toBe(Math.min(RULES.starting.passStartMaxBonus, RULES.starting.passStartRoundBonus * 5));
    expect(reward(60) - r1).toBe(RULES.starting.passStartMaxBonus);
  });

  it('thương hội: bán thẻ dự bị lấy linh thạch; không bán thẻ xuất chiến; giữ tối thiểu số thẻ', () => {
    let s = mk();
    const p = cur(s);
    const extra = { id: 'sellme', definitionId: CARD_DEFINITIONS.find((d) => d.rarity === 'SR')!.id, ownerId: p.id, assignment: { kind: 'reserve' as const }, restUntilTurn: null, cooldowns: {} };
    p.cards.push(extra);
    s = landOn(s, 6);
    expect(s.pending?.kind).toBe('merchant');
    const active = cur(s).cards.find((c) => c.assignment.kind === 'active')!;
    expect(() => act(s, { type: 'merchantSell', cardId: active.id })).toThrow(/dự bị/);
    const c0 = cur(s).coins;
    const sold = act(s, { type: 'merchantSell', cardId: 'sellme' });
    expect(cur(sold).coins).toBe(c0 + sellPrice(extra.definitionId));
    expect(sellPrice(extra.definitionId)).toBe(Math.floor(RULES.merchant.prices.SR * RULES.merchant.sellRatio));
    expect(cur(sold).cards.some((c) => c.id === 'sellme')).toBe(false);
    expect(sold.pending?.kind).toBe('merchant'); // vẫn có thể mua tiếp
    // chỉ còn đúng số thẻ tối thiểu -> không bán
    const few = structuredClone(s);
    cur(few).cards = cur(few).cards.slice(0, RULES.merchant.minCardsAfterSell);
    cur(few).cards[0].assignment = { kind: 'reserve' };
    expect(() => act(few, { type: 'merchantSell', cardId: cur(few).cards[0].id })).toThrow(/tối thiểu/);
  });

  it('hộ vệ Boss dùng thức thần theo độ khó: R / SR / SSR, tất định, chiến lực = thẻ', () => {
    const seed = { bossInstanceId: 'b1', round: 3 };
    for (const [round, rarity] of [[1, 'R'], [8, 'SR'], [16, 'SSR']] as const) {
      const tier = tierFor(round);
      const [a, b] = guardCardsFor(tier, seed);
      expect(CARD_BY_ID.get(a)!.rarity).toBe(rarity);
      expect(CARD_BY_ID.get(b)!.rarity).toBe(rarity);
      expect(guardCardsFor(tier, seed)).toEqual([a, b]);
      const u = bossUnits(tier, seed);
      expect(u[0].basePower).toBe(CARD_BY_ID.get(a)!.basePower + (tier.guards[0] - 1) * BOSS_CONFIG.extraGuardPower);
      expect(u[2].guardCardId).toBe(b);
    }
  });

  it('độ khó Boss tier 1-2 đã hạ; thưởng Boss tăng', () => {
    expect(tierFor(1)).toMatchObject({ bossBasePower: 6, coins: 200 });
    expect(tierFor(7)).toMatchObject({ id: 'EARLY' });
    expect(tierFor(8)).toMatchObject({ bossBasePower: 9, coins: 300 });
    expect(tierFor(15)).toMatchObject({ id: 'MID' });
    expect(tierFor(16)).toMatchObject({ bossBasePower: 12, coins: 400 });
  });

  it('tỉ lệ triệu hồi hiếm tăng ở vòng sau', () => {
    const share = (round: number) => {
      const s = mk();
      s.tableRound = round;
      let hi = 0;
      for (let i = 1; i <= 1500; i++) {
        const d = pickDefinition(s, new Rng(i * 7919));
        if (d && d.rarity !== 'R') hi++;
      }
      return hi / 1500;
    };
    expect(share(14)).toBeGreaterThan(share(1) + 0.04);
  });

  it('ô Boss: khi có người đánh Boss, mọi người chơi khác bị ép đánh luôn', () => {
    let s = mk(4);
    const boss = s.bosses.find((b) => b.tileIndex === 7)!;
    boss.definitionId = 'BOSS06';
    const p = cur(s);
    p.cards.forEach((c, i) => { c.definitionId = defOfPower([8, 8, 8][i]); });
    const ids = p.cards.map((c) => c.id);
    s = landOn(s, 7);
    expect(s.bossEncounter).not.toBeNull();
    const w = settleRaid(act(s, { type: 'bossFight', bossInstanceId: boss.bossInstanceId, order: ids as never }));
    expect(w.lastBossRaid).toHaveLength(3);
    expect(new Set(w.lastBossRaid!.map((r) => r.playerId)).size).toBe(3);
    expect(w.lastBossRaid!.every((r) => r.playerId !== p.id)).toBe(true);
    expect(w.lastBossBattle!.playerId).toBe(p.id);
    expect(w.phase).toBe('TURN_MANAGE');
    expect(w.bosses.find((b) => b.tileIndex === 7)!.state).toBe('DEFEATED_WAIT');
  });

  it('trace trận: Yêu quái và Boss có chuỗi bước; cộng bước vào base khớp chiến lực cuối', () => {
    const replay = (t: import('@zomj/game-core').BattleTrace) => {
      const x: [number[], number[]] = [t.base[0].slice(), t.base[1].slice()];
      for (const st of t.steps) if (!st.blocked && !st.seal) x[st.targetSide][st.targetSlot] = Math.max(0, x[st.targetSide][st.targetSlot] + st.amount);
      return x;
    };
    let s = mk();
    cur(s).cards.forEach((c, i) => { c.definitionId = defOfPower([8, 8, 8][i]); });
    const ids = cur(s).cards.map((c) => c.id);
    s = landOn(s, 4);
    const w = act(s, { type: 'monsterFight', order: ids as never });
    const m = w.lastMonsterBattle!;
    expect(m.playerId).toBe(cur(s).id);
    expect(m.slots).toHaveLength(3);
    expect(replay(m.trace)).toEqual(m.trace.finals);
    expect(m.trace.finals[0]).toEqual(m.slots.map((x) => x.final));
    // Boss
    let b = mk(3, 21);
    b.bosses.find((x) => x.tileIndex === 7)!.definitionId = 'BOSS01';
    cur(b).cards.forEach((c, i) => { c.definitionId = defOfPower([8, 8, 8][i]); });
    const bids = cur(b).cards.map((c) => c.id);
    b = landOn(b, 7);
    const bw = settleRaid(act(b, { type: 'bossFight', bossInstanceId: b.bosses.find((x) => x.tileIndex === 7)!.bossInstanceId, order: bids as never }));
    const tr = bw.lastBossBattle!.trace!;
    expect(replay(tr)).toEqual(tr.finals);
    expect(tr.steps.some((x) => x.stage === 'BOSS')).toBe(true);
  });
});

describe('Đổi luật đợt 4', () => {
  it('chỉ còn 1 ô Boss (7); ô 20 không còn là Boss', () => {
    const s = mk();
    expect(s.tiles.filter((t) => t.type === 'boss').map((t) => t.index)).toEqual([7]);
    expect(s.tiles[20].type).not.toBe('boss');
    expect(s.bosses).toHaveLength(1);
  });
  it('yêu quái: 3 thức thần R ngẫu nhiên, chiến lực ẩn khỏi view, recap lộ thẻ', () => {
    let s = mk(3, 8);
    const ids = cur(s).cards.map((c) => c.id);
    s = landOn(s, 4);
    const pd = s.pending as { kind: string; powers: number[]; cardIds: string[] };
    expect(pd.kind).toBe('monster');
    expect(pd.cardIds).toHaveLength(3);
    expect(new Set(pd.cardIds).size).toBe(3);
    expect(pd.cardIds.every((id) => CARD_BY_ID.get(id)!.rarity === 'R')).toBe(true);
    expect(pd.powers).toEqual(pd.cardIds.map((id) => CARD_BY_ID.get(id)!.basePower));
    const out = act(s, { type: 'monsterFight', order: ids as never });
    expect(out.lastMonsterBattle!.monsterCardIds).toEqual(pd.cardIds);
  });
  it('đợt 19: Yêu quái mạnh dần theo vòng bàn (+1 từ vòng 7, +2 từ vòng 14)', () => {
    expect([1, 6, 7, 13, 14, 20].map((r) => monsterRoundBonus(r))).toEqual([0, 0, 1, 1, 2, 2]);
    for (const [round, bonus] of [[1, 0], [7, 1], [14, 2]] as const) {
      let s = mk(3, 8);
      s.tableRound = round;
      s = landOn(s, 4);
      const pd = s.pending as { kind: string; powers: number[]; cardIds: string[] };
      expect(pd.kind).toBe('monster');
      expect(pd.powers).toEqual(pd.cardIds.map((id) => CARD_BY_ID.get(id)!.basePower + bonus));
    }
  });
  it('về lãnh địa của mình: nhận linh thạch; ghi nhận hiệu ứng thẻ khi triệu hồi', () => {
    let s = mk(3, 5);
    const sum = landOn(s, 8); // không qua Xuất phát (qua START cũng tặng thẻ)
    expect(sum.cardFx.length).toBe(1);
    expect(sum.cardFx[0]).toMatchObject({ kind: 'summon', toId: cur(s).id });
    s = mk(3, 5);
    const t = s.territories.find((x) => x.regionSlot === 2)!; // ô 17: không qua Xuất phát
    t.ownerId = cur(s).id;
    t.level = 3;
    const c = cur(s).coins;
    s = landOn(s, t.tileIndex);
    expect(cur(s).coins).toBe(c + RULES.territory.ownVisitCoins['3']);
  });
});

describe('Đợt 5', () => {
  it('về Xuất phát nhận 1 thức thần: R (<7), SR (>=7), SSR (>=14)', () => {
    for (const [round, rarity] of [[1, 'R'], [7, 'SR'], [14, 'SSR']] as const) {
      const s = mk(3, 9);
      s.tableRound = round;
      cur(s).position = 27;
      const n = cur(s).cards.length;
      const out = rollSkip(s, cur(s).id, true);
      const got = cur(out).cards[n];
      expect(CARD_BY_ID.get(got.definitionId)!.rarity).toBe(rarity);
      expect(out.cardFx.some((f) => f.definitionId === got.definitionId)).toBe(true);
    }
  });
  it('không còn cơ chế nghỉ: thua không tạo thẻ nghỉ', () => {
    expect(mk().settings.restEnabled).toBe(false);
  });
});
