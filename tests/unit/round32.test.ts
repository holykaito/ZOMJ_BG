import { afterEach, describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, applyAction, botAction, createGame, defaultTurnAction, encounterTargets, newCardInstance, toGameView,
  type GameAction, type GameState,
} from '@zomj/game-core';
import { rollSkip } from './_roll';
import { legacyHands } from './_legacy';

/** Đợt 32 (Toàn): nhiều trận và nhiều lá sự kiện trong một lượt; bot biết đánh quái, xếp đội, trấn thủ. */
const mk = (n = 4, seed = 21) => legacyHands(createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings: { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null }, seed }));
const curId = (s: GameState) => s.turnOrder[s.currentTurnIndex];
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who = curId(s)) => applyAction(s, who, a);
const landOn = (s: GameState, tile: number) => {
  by(s, curId(s)).position = (tile - new Rng(s.rngState).die(6) + 28) % 28;
  return rollSkip(s, curId(s));
};
const give = (s: GameState, id: string, defIds: string[]) => { for (const d of defIds) by(s, id).cards.push(newCardInstance(s, d, id)); };
/** Trận với `foe`, cả hai để đội mặc định. */
const duel = (s: GameState, foe: string) => {
  let r = act(s, { type: 'challenge', targetId: foe });
  r = act(r, { type: 'respondChallenge', response: 'accept' }, foe);
  while (r.interrupt) { const d = defaultTurnAction(r)!; r = applyAction(r, d.playerId, d.action); }
  return r;
};
const meetThree = () => {
  const s = mk();
  for (const p of s.players) p.position = p.id === 'p3' ? 5 : 0;
  return landOn(s, 0);
};

afterEach(() => { RULES.combat.maxBattlesPerTurn = 0; });

describe('Nhiều trận trong một lượt', () => {
  it('đấu xong một người thì đấu tiếp được người khác cùng ô; cặp đã đấu không đấu lại', () => {
    let s = duel(meetThree(), 'p1');
    expect(s.phase).toBe('OPTIONAL_ENCOUNTER');
    expect(encounterTargets(s, by(s, 'p0'))).toEqual([{ id: 'p2', canChallenge: true }]);
    expect(() => act(s, { type: 'challenge', targetId: 'p1' })).toThrow();
    const first = s.lastPvpBattle!.battleId;
    s = duel(s, 'p2');
    expect(s.lastPvpBattle!.battleId).not.toBe(first);
    expect(s.phase).toBe('TURN_MANAGE');
  });

  it('bị từ chối thì không mời lại cùng người trong lần gặp đó (không vắt phí liên tục)', () => {
    let s = act(meetThree(), { type: 'challenge', targetId: 'p1' });
    s = act(s, { type: 'respondChallenge', response: 'decline' }, 'p1');
    expect(encounterTargets(s, by(s, 'p0')).map((t) => t.id)).toEqual(['p2']);
  });

  it('đã giao tranh vẫn đánh được Yêu quái; đặt trần 1 trận thì lại bị chặn', () => {
    const s = landOn(mk(), 4);
    s.battleUsed = true;
    s.turnCtx.battles = 1;
    const ids = by(s, 'p0').cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    expect(act(s, { type: 'monsterFight', order: ids }).lastMonsterBattle?.playerId).toBe('p0');
    RULES.combat.maxBattlesPerTurn = 1;
    expect(() => act(s, { type: 'monsterFight', order: ids })).toThrow(/Đã giao tranh/);
  });
});

describe('Nhiều lá sự kiện trong một lượt', () => {
  it('Thần Hành Chi Thuật đưa tới ô Sự kiện khác thì rút thêm lá, lá sau ghi nhận sau', () => {
    const s = mk();
    s.tiles[4] = { ...s.tiles[4], type: 'event' };
    s.eventDeck.drawPile = ['EVT05', 'EVT01', ...s.eventDeck.drawPile.filter((x) => x !== 'EVT05' && x !== 'EVT01')];
    let r = landOn(s, 2);
    expect(r.pending).toMatchObject({ kind: 'event', eventId: 'EVT05' });
    r = act(r, { type: 'eventChoose', choice: 2 });
    expect(r.recentEvents!.map((e) => e.eventId)).toEqual(['EVT05', 'EVT01']);
    expect(r.lastEvent!.eventId).toBe('EVT01');
    expect(r.eventDeck.discardPile).toEqual(['EVT05', 'EVT01']);
  });
});

describe('Bot', () => {
  const strong = CARD_DEFINITIONS.filter((d) => d.rarity === 'SSR').slice(0, 3).map((d) => d.id);
  const bot = (s: GameState, id = curId(s), opts = {}) => botAction(s, id, defaultTurnAction(s)!.action, opts);

  it('đánh Yêu quái, và quyết định không phụ thuộc thẻ quái đang ẩn', () => {
    const s = landOn(mk(), 4);
    const a = bot(s);
    expect(a.type).toBe('monsterFight');
    const t = structuredClone(s);
    if (t.pending?.kind !== 'monster') throw new Error('không phải ô Yêu quái');
    t.pending.powers = [9, 0, 9];
    t.pending.cardIds.reverse();
    expect(bot(t)).toEqual(a);
  });

  it('đưa thẻ mạnh vào đội, thẻ còn lại đi trấn thủ, rồi mới gieo; người mất kết nối thì giữ nguyên đội hình', () => {
    let s = mk();
    give(s, 'p0', strong);
    Object.assign(s.territories[1], { ownerId: 'p0', level: 2 });
    expect(bot(s, 'p0', { away: true })).toEqual({ type: 'roll' });
    const types: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = bot(s);
      types.push(a.type);
      if (a.type === 'roll') break;
      s = act(s, a);
    }
    expect(types).toEqual(['setTeam', 'setGarrison', 'roll']);
    const cards = by(s, 'p0').cards;
    expect(cards.filter((c) => c.assignment.kind === 'garrison')).toHaveLength(3);
    const base = (kind: string) => cards.filter((c) => c.assignment.kind === kind).reduce((a, c) => a + CARD_BY_ID.get(c.definitionId)!.basePower, 0);
    expect(base('active')).toBeGreaterThan(base('garrison'));
  });

  it('thắng trận lãnh địa thì tiếp quản', () => {
    const s = mk();
    Object.assign(s.territories[0], { ownerId: 'p1', level: 0 });
    const r = landOn(s, 3);
    expect(r.pending?.kind).toBe('capture');
    expect(bot(r)).toEqual({ type: 'captureTerritory', take: true });
  });

  it('nhận đấu khi đội mạnh, từ chối khi đội yếu; không nhìn đội của đối thủ', () => {
    const s = act(meetThree(), { type: 'challenge', targetId: 'p1' });
    const set = (id: string, defs: string[]) => { const t = structuredClone(s); by(t, id).cards.filter((c) => c.assignment.kind === 'active').forEach((c, i) => { c.definitionId = defs[i]; }); return t; };
    const weak = CARD_DEFINITIONS.filter((d) => d.basePower === 2).slice(0, 3).map((d) => d.id);
    expect(bot(set('p1', strong), 'p1')).toEqual({ type: 'respondChallenge', response: 'accept' });
    expect(bot(set('p1', weak), 'p1')).toMatchObject({ response: 'decline' });
    expect(bot(set('p0', strong), 'p1')).toEqual(bot(set('p0', weak), 'p1'));
  });

  it('4 bot chơi trọn ván: mọi hành động hợp lệ, có đánh quái, trấn thủ và tiếp quản', () => {
    RULES.board.maxBonusRollsPerTurn = 2;
    try {
      let s = mk(4, 77);
      const used = new Set<string>();
      for (let i = 0; i < 5000 && s.phase !== 'GAME_OVER'; i++) {
        const d = defaultTurnAction(s)!;
        const a = botAction(s, d.playerId, d.action);
        used.add(a.type);
        s = applyAction(s, d.playerId, a); // hành động sai luật sẽ ném lỗi ở đây
      }
      expect(s.phase).toBe('GAME_OVER');
      expect([...used]).toEqual(expect.arrayContaining(['monsterFight', 'setTeam', 'setGarrison', 'buyTerritory', 'captureTerritory']));
      expect(toGameView(s, 'p0', new Set()).winnerIds!.length).toBeGreaterThan(0);
    } finally {
      RULES.board.maxBonusRollsPerTurn = 0;
    }
  }, 30_000);
});
