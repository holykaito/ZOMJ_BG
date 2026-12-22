import { rollSkip } from './_roll';
import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, RULES, Rng, TILE_META, applyAction, botAction, toGameView, createGame, newCardInstance, payMaturedVault, vaultPayout,
  type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';

/** Đợt 10 (Toàn): 6 ô mới — Điện Dung Hợp, Linh Khố, Thần Xã, Suối Linh Tuyền, Điện Hoán Linh, Khe Nứt Thời Không. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const act = (s: GameState, a: GameAction) => applyAction(s, cur(s).id, a);
const tileOf = (type: string) => RULES.board.tiles.find((t) => t.type === type)!.index;
function landOn(s: GameState, tile: number): GameState {
  const p = cur(s);
  const die = new Rng(s.rngState).die(RULES.board.diceSides);
  p.position = (tile - die + 28) % 28;
  return rollSkip(s, cur(s).id);
}
/** Trạng thái RNG sao cho lần gieo kế tiếp ra `face`. */
function rngFor(face: number): number {
  for (let n = 1; ; n++) if (new Rng(n).die(6) === face) return n;
}
const giveCard = (s: GameState, defId: string) => {
  const p = cur(s);
  const c = newCardInstance(s, defId, p.id);
  p.cards.push(c);
  return c;
};
const rOf = (r: string) => CARD_DEFINITIONS.filter((d) => d.rarity === r);

describe('Đợt 10: bố trí bàn cờ', () => {
  it('6 ô mới mỗi loại đúng 1 ô, Khe Nứt ở ô góc 14, có nhãn UI', () => {
    expect(tileOf('rift')).toBe(14);
    // Toàn chốt: Linh Khố +30%, Khe Nứt trả 150 để thoát, ra 1/6 thì thoát và đi luôn.
    expect(vaultPayout(200)).toBe(260);
    // Đợt 20: 6 bậc gửi 100/200/300/500/700/1000, lãi 30%, 3 vòng
    expect(RULES.specialTiles.vault.amounts).toEqual([100, 200, 300, 500, 700, 1000]);
    expect(RULES.specialTiles.vault.amounts.map((a) => vaultPayout(a))).toEqual([130, 260, 390, 650, 910, 1300]);
    expect(RULES.specialTiles.rift.escapeCost).toBe(150);
    expect(RULES.specialTiles.rift.escapeFaces).toEqual([1, 6]);
    for (const t of ['fusion', 'vault', 'shrine', 'spring', 'exchange', 'rift'] as const) {
      expect(RULES.board.tiles.filter((x) => x.type === t)).toHaveLength(1);
      expect(TILE_META[t].label.length).toBeGreaterThan(0);
    }
  });
});

describe('Điện Dung Hợp', () => {
  it('ghép 3 R thành 1 SR (đợt 24), mất 3 thẻ nhận 1 thẻ, chỉ 1 lần mỗi lần ghé', () => {
    let s = mk();
    expect(RULES.specialTiles.fusion.inputCount).toEqual({ R: 3, SR: 3 });
    const [a, b, c3] = [0, 1, 2].map((i) => giveCard(s, rOf('R')[i].id));
    s = landOn(s, tileOf('fusion'));
    expect(s.pending).toMatchObject({ kind: 'fusion' });
    expect(toGameView(s, cur(s).id, new Set()).pending?.fusionInputs).toEqual(RULES.specialTiles.fusion.inputCount);
    const n = cur(s).cards.length;
    expect(() => act(s, { type: 'fuse', cardIds: [a.id, b.id] })).toThrow(/Cần đúng 3/);
    s = act(s, { type: 'fuse', cardIds: [a.id, b.id, c3.id] });
    const p = cur(s);
    expect(p.cards.length).toBe(n - 2);
    expect(p.cards.some((c) => [a.id, b.id, c3.id].includes(c.id))).toBe(false);
    expect(CARD_BY_ID.get(p.cards[p.cards.length - 1].definitionId)!.rarity).toBe('SR');
    expect(s.pending).toBeNull();
    expect(s.phase).toBe('TURN_MANAGE');
  });

  it('từ chối: khác độ hiếm, sai số lượng, thẻ trấn thủ, SSR, còn dưới 3 thẻ', () => {
    let s = mk();
    const r = giveCard(s, rOf('R')[0].id);
    const sr = giveCard(s, rOf('SR')[0].id);
    const r2 = giveCard(s, rOf('R')[1].id);
    const r3 = giveCard(s, rOf('R')[2].id);
    s = landOn(s, tileOf('fusion'));
    expect(() => act(s, { type: 'fuse', cardIds: [r.id, sr.id] })).toThrow(/cùng độ hiếm/);
    expect(() => act(s, { type: 'fuse', cardIds: [r.id, r2.id] })).toThrow(/Cần đúng/);
    const g = structuredClone(s);
    cur(g).cards.find((c) => c.id === r.id)!.assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
    expect(() => act(g, { type: 'fuse', cardIds: [r.id, r2.id, r3.id] })).toThrow(/trấn thủ/);
    const few = structuredClone(s);
    cur(few).cards = cur(few).cards.filter((c) => [r.id, r2.id, r3.id].includes(c.id));
    expect(() => act(few, { type: 'fuse', cardIds: [r.id, r2.id, r3.id] })).toThrow(/tối thiểu/);
    // Bỏ qua được
    expect(act(s, { type: 'resolveTile' }).pending).toBeNull();
  });

  it('ghép thẻ đang xuất chiến: thẻ mới vào vị trí xuất chiến trống đầu tiên', () => {
    let s = mk();
    giveCard(s, rOf('SR')[0].id);
    const spare = [giveCard(s, rOf('R')[0].id), giveCard(s, rOf('SR')[1].id)][0];
    s = landOn(s, tileOf('fusion'));
    const p = cur(s);
    const actives = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
    const ids = [...actives.slice(1, 3).map((c) => c.id), spare.id]; // vị trí 1 và 2 (đều R) + 1 thẻ dự bị
    s = act(s, { type: 'fuse', cardIds: ids });
    const fresh = cur(s).cards[cur(s).cards.length - 1];
    expect(fresh.assignment).toEqual({ kind: 'active', slot: 1 });
  });
});

describe('Điện Hoán Linh', () => {
  it('đổi 1 thẻ lấy thẻ khác cùng độ hiếm, giữ nguyên vị trí', () => {
    let s = mk();
    s = landOn(s, tileOf('exchange'));
    expect(s.pending).toMatchObject({ kind: 'exchange' });
    const old = cur(s).cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === 0)!;
    s = act(s, { type: 'exchangeCard', cardId: old.id });
    const p = cur(s);
    expect(p.cards.some((c) => c.id === old.id)).toBe(false);
    const neu = p.cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === 0)!;
    expect(neu.definitionId).not.toBe(old.definitionId);
    expect(CARD_BY_ID.get(neu.definitionId)!.rarity).toBe(CARD_BY_ID.get(old.definitionId)!.rarity);
    expect(s.pending).toBeNull();
    expect(() => act(s, { type: 'exchangeCard', cardId: neu.id })).toThrow();
  });
});

describe('Linh Khố', () => {
  it('gửi linh thạch, đáo hạn sau N vòng nhận gốc + lợi tức ở đầu lượt', () => {
    let s = mk();
    s = landOn(s, tileOf('vault'));
    expect(s.pending).toMatchObject({ kind: 'vault' });
    const coins = cur(s).coins;
    expect(() => act(s, { type: 'vaultDeposit', amount: 123 })).toThrow(/không hợp lệ/);
    s = act(s, { type: 'vaultDeposit', amount: 200 });
    const p = cur(s);
    expect(p.coins).toBe(coins - 200);
    expect(p.vault).toEqual([{ amount: 200, payout: vaultPayout(200), depositedRound: s.tableRound, maturesAtRound: s.tableRound + RULES.specialTiles.vault.roundsToMature }]);
    expect(toGameView(s, p.id, new Set()).players.find((x) => x.id === p.id)!.vault).toHaveLength(1);
    // Chưa tới hạn: không trả
    payMaturedVault(s, p);
    expect(p.coins).toBe(coins - 200);
    s.tableRound += RULES.specialTiles.vault.roundsToMature;
    payMaturedVault(s, p);
    expect(p.coins).toBe(coins - 200 + vaultPayout(200));
    expect(p.vault).toEqual([]);
    expect(vaultPayout(200)).toBe(200 + Math.floor(200 * RULES.specialTiles.vault.interestRate));
  });

  it('bậc 1000: log ghi rõ gốc, số nhận, vòng đáo hạn; log khi nhận ghi gốc + lãi; quote có đủ bậc', () => {
    let s = mk();
    cur(s).coins = 1200;
    s = landOn(s, tileOf('vault'));
    const view = toGameView(s, cur(s).id, new Set());
    expect(view.pending?.vaultQuote?.amounts).toEqual(RULES.specialTiles.vault.amounts);
    s = act(s, { type: 'vaultDeposit', amount: 1000 });
    const p = cur(s);
    const due = p.vault![0].maturesAtRound;
    expect(p.coins).toBe(200);
    expect(s.log.some((l) => l.text.includes('gửi 1000') && l.text.includes('nhận 1300 (+300)') && l.text.includes(`vòng bàn ${due}`))).toBe(true);
    s.tableRound = due;
    payMaturedVault(s, p);
    expect(p.coins).toBe(1500);
    expect(s.log.some((l) => l.text.includes('nhận 1300 linh thạch (gốc 1000 + lãi 300)'))).toBe(true);
  });

  it('đủ số khoản gửi hoặc thiếu tiền: không mở hộp thoại', () => {
    let s = mk();
    cur(s).vault = Array.from({ length: RULES.specialTiles.vault.maxActiveDeposits }, () => ({ amount: 100, payout: 150, depositedRound: 1, maturesAtRound: 99 }));
    expect(landOn(s, tileOf('vault')).pending).toBeNull();
    s = mk();
    cur(s).coins = 10;
    expect(landOn(s, tileOf('vault')).pending).toBeNull();
  });

  it('khoản đáo hạn được trả khi bắt đầu lượt của chủ', () => {
    let s = mk(2);
    const p0 = cur(s);
    p0.vault = [{ amount: 100, payout: 150, depositedRound: 1, maturesAtRound: 2 }];
    s = act(landOn(s, 1), { type: 'resolveTile' });
    s = act(s, { type: 'endTurn' });
    s = act(landOn(s, 1), { type: 'resolveTile' });
    const before = s.players.find((x) => x.id === 'p0')!.coins;
    s = act(s, { type: 'endTurn' }); // vòng 2, lượt p0
    expect(cur(s).id).toBe('p0');
    expect(cur(s).coins).toBe(before + 150);
    expect(cur(s).vault).toEqual([]);
  });
});

describe('Thần Xã', () => {
  it('ngẫu nhiên: linh thạch, thức thần hoặc cường hóa trận kế (đủ cả 3 loại qua nhiều seed)', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60 && seen.size < 3; seed++) {
      const s0 = mk(3, seed);
      const coins = cur(s0).coins;
      const cards = cur(s0).cards.length;
      const s = landOn(s0, tileOf('shrine'));
      const p = cur(s);
      if (s.statuses.some((x) => x.statusKey === 'NEXT_BATTLE_EVENT_BUFF' && x.targetId === p.id)) seen.add('buff');
      else if (p.cards.length > cards) seen.add('card');
      else if (p.coins > coins) seen.add('coins');
      expect(s.pending).toBeNull();
    }
    expect(seen).toEqual(new Set(['coins', 'card', 'buff']));
  });
});

describe('Suối Linh Tuyền', () => {
  it('xóa hiệu ứng bất lợi của bản thân + làm mới hồi chiêu; giữ hiệu ứng có lợi và của người khác', () => {
    const s0 = mk();
    const p = cur(s0);
    const card = p.cards[0];
    card.cooldowns = { dice_adjust_1: 99 };
    const base = { sourceEventId: 'EVT10', appliedTurnSerial: 1 } as const;
    s0.statuses.push(
      { ...base, statusKey: 'NEXT_BATTLE_EVENT_WEAKEN', scope: 'PLAYER', targetId: p.id, charges: 1 },
      { ...base, statusKey: 'SKIP_MOVE', scope: 'PLAYER', targetId: p.id, startsOnOwnTurn: 9, expiresAfterOwnTurn: 9 },
      { ...base, statusKey: 'EVENT_CARD_LOCK', scope: 'CARD', targetId: card.id, expiresAfterOwnTurn: 9 },
      { ...base, statusKey: 'NEXT_BATTLE_EVENT_BUFF', scope: 'PLAYER', targetId: p.id, charges: 1 },
      { ...base, statusKey: 'NEXT_BATTLE_EVENT_CURSE', scope: 'PLAYER', targetId: 'p1', charges: 1 },
    );
    const s = landOn(s0, tileOf('spring'));
    const keys = s.statuses.map((x) => `${x.statusKey}:${x.targetId}`);
    expect(keys).toEqual([`NEXT_BATTLE_EVENT_BUFF:${p.id}`, 'NEXT_BATTLE_EVENT_CURSE:p1']);
    expect(cur(s).cards.find((c) => c.id === card.id)!.cooldowns).toEqual({});
  });
});

describe('Khe Nứt Thời Không', () => {
  const stuckAt = () => {
    let s = mk();
    s = landOn(s, 14);
    expect(cur(s).rift).toEqual({ failedRolls: 0 });
    expect(s.phase).toBe('TURN_MANAGE');
    s.phase = 'WAIT_ROLL'; // giả lập lượt kế tiếp của cùng người
    return s;
  };

  it('gieo trượt: đứng yên, hết lượt; ra 1 hoặc 6 thì thoát và đi', () => {
    let s = stuckAt();
    s.rngState = rngFor(3);
    s = act(s, { type: 'roll' });
    expect(cur(s).position).toBe(14);
    expect(cur(s).rift).toEqual({ failedRolls: 1 });
    expect(s.lastRoll).toMatchObject({ value: 3, from: 14, to: 14, stuck: true });
    expect(s.phase).toBe('TURN_MANAGE');
    for (const face of RULES.specialTiles.rift.escapeFaces) {
      let e = stuckAt();
      e.rngState = rngFor(face);
      e = rollSkip(e, cur(e).id);
      expect(cur(e).rift ?? null).toBeNull();
      expect(cur(e).position).toBe((14 + face) % 28);
    }
  });

  it('trượt đủ maxStuckTurns lần thì được thả và đi theo số vừa gieo', () => {
    let s = stuckAt();
    cur(s).rift = { failedRolls: RULES.specialTiles.rift.maxStuckTurns - 1 };
    s.rngState = rngFor(4);
    s = rollSkip(s, cur(s).id);
    expect(cur(s).rift ?? null).toBeNull();
    expect(cur(s).position).toBe(18);
  });

  it('trả linh thạch để thoát rồi gieo bình thường; không kẹt/thiếu tiền thì từ chối', () => {
    let s = stuckAt();
    const coins = cur(s).coins;
    s = act(s, { type: 'riftPay' });
    expect(cur(s).coins).toBe(coins - RULES.specialTiles.rift.escapeCost);
    expect(cur(s).rift ?? null).toBeNull();
    expect(s.phase).toBe('WAIT_ROLL');
    expect(() => act(s, { type: 'riftPay' })).toThrow(/không bị kẹt/);
    s.rngState = rngFor(3);
    s = rollSkip(s, cur(s).id);
    expect(cur(s).position).toBe(17);
    const poor = stuckAt();
    cur(poor).coins = 5;
    expect(() => act(poor, { type: 'riftPay' })).toThrow(/Không đủ/);
  });

  it('bị dời khỏi ô Khe Nứt (hoán đổi/dịch chuyển) thì hết kẹt', () => {
    let s = stuckAt();
    cur(s).position = 13;
    s.rngState = rngFor(3);
    s = rollSkip(s, cur(s).id);
    expect(cur(s).position).toBe(16);
  });

  it('rơi vào Khe Nứt hủy lần gieo thêm (ra 1/6) của lượt đó', () => {
    const saved = RULES.board.maxBonusRollsPerTurn;
    RULES.board.maxBonusRollsPerTurn = 2;
    try {
      let s = mk();
      cur(s).position = 8; // 8 + 6 = 14
      s.rngState = rngFor(6);
      s = rollSkip(s, cur(s).id);
      expect(cur(s).position).toBe(14);
      expect(s.phase).toBe('TURN_MANAGE');
      expect(s.turnCtx.bonusPending).toBe(false);
    } finally {
      RULES.board.maxBonusRollsPerTurn = saved;
    }
  });
});

describe('Bot với ô mới', () => {
  it('trả phí thoát Khe Nứt khi dư dả, dung hợp thẻ dự bị, gửi Linh Khố khi giàu', () => {
    const def: GameAction = { type: 'resolveTile' };
    let s = mk();
    s = landOn(s, 14);
    s.phase = 'WAIT_ROLL';
    cur(s).coins = 1000;
    expect(botAction(s, cur(s).id, { type: 'roll' })).toEqual({ type: 'riftPay' });
    cur(s).coins = 50;
    expect(botAction(s, cur(s).id, { type: 'roll' })).toEqual({ type: 'roll' });

    let f = mk();
    const a = giveCard(f, rOf('R')[0].id);
    const b = giveCard(f, rOf('R')[1].id);
    const c3 = giveCard(f, rOf('R')[2].id);
    f = landOn(f, tileOf('fusion'));
    const fa = botAction(f, cur(f).id, def);
    expect(fa).toMatchObject({ type: 'fuse' });
    expect(new Set((fa as { cardIds: string[] }).cardIds)).toEqual(new Set([a.id, b.id, c3.id]));
    expect(() => applyAction(f, cur(f).id, fa)).not.toThrow();

    let v = mk();
    cur(v).coins = 900;
    v = landOn(v, tileOf('vault'));
    const va = botAction(v, cur(v).id, def);
    expect(va).toMatchObject({ type: 'vaultDeposit' });
    expect(() => applyAction(v, cur(v).id, va)).not.toThrow();
  });
});
