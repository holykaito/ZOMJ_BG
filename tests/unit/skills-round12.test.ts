import { describe, expect, it } from 'vitest';
import {
  CARD_BY_ID, CARD_DEFINITIONS, COOLDOWNS, EFFECT_REGISTRY, RULES, Rng, applyAction, createGame, defaultTurnAction, nearestWarpTile, newCardInstance, resolveBossBattle, toGameView,
  type BossPlayerSlot, type GameAction, type GameState, type RoomSettings,
} from '@zomj/game-core';
import { legacyTier } from './_tiers';

/** Đợt 12 (Toàn, 2026-12-21): chỉnh kỹ năng 10 thức thần. */
const settings: RoomSettings = { maxPlayers: 8, mode: 'casual', restEnabled: false, manualRegionIds: null };
const mk = (n = 3, seed = 21) => createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `N${i}`, seat: i })), settings, seed });
const cur = (s: GameState) => s.players.find((p) => p.id === s.turnOrder[s.currentTurnIndex])!;
const by = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const act = (s: GameState, a: GameAction, who?: string) => applyAction(s, who ?? cur(s).id, a);
const FILL = 'toa-phu'; // Tọa Phu: R, Hỏa, 2 chiến lực, không có nhánh xúc xắc/battle
/** Đặt thẻ active slot 0..2 theo definitionId. */
function team(s: GameState, id: string, defs: string[]) {
  const p = by(s, id);
  const a = p.cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => (x.assignment as { slot: number }).slot - (y.assignment as { slot: number }).slot);
  a.forEach((c, i) => { c.definitionId = defs[i]; c.cooldowns = {}; c.restUntilTurn = null; });
  for (const c of p.cards) if (c.assignment.kind !== 'active') c.definitionId = FILL;
  return a.map((c) => c.id);
}
/** RNG sao cho lần gieo kế tiếp ra `face`. */
const rngFor = (face: number) => { for (let n = 1; ; n++) if (new Rng(n).die(6) === face) return n; };
const tileOf = (type: string) => RULES.board.tiles.find((t) => t.type === type)!.index;
/** Kết thúc lượt bằng hành động mặc định (kể cả giao tranh/Boss/tương tác chen ngang tùy RNG). */
const finishTurn = (s: GameState) => {
  const serial = s.turnSerial;
  for (let g = 0; g < 40 && s.turnSerial === serial && s.phase !== 'GAME_OVER'; g++) {
    const d = defaultTurnAction(s)!;
    s = applyAction(s, d.playerId, d.action);
  }
  return s;
};
/** Bỏ qua lượt của những người khác cho tới khi tới lượt `id`. */
const until = (s: GameState, id: string) => {
  for (let g = 0; g < 10 && cur(s).id !== id; g++) {
    team(s, cur(s).id, [FILL, FILL, FILL]);
    s = act(s, { type: 'roll' });
    s = finishTurn(s);
  }
  return s;
};

describe('Đợt 12 — dữ liệu thẻ', () => {
  const want: Record<string, { key: string; roles: string[] }> = {
    'son-dong': { key: 'upgrade_discount_50', roles: ['Xây dựng'] },
    'thiet-thu': { key: 'purchase_discount_50', roles: ['Thương mại', 'Xây dựng'] },
    'vu-nu': { key: 'cleanse_self_ally', roles: ['Giải trừ'] },
    'liem-diu': { key: 'dice_plus_2', roles: ['Di chuyển'] },
    'lang-da-xoa-co': { key: 'guard_seal', roles: ['Trấn thủ', 'Phong ấn', 'Miễn khống chế'] },
    'thien-chieu': { key: 'light_link', roles: ['Chiến đấu', 'Liên kết', 'Phá hòa'] },
    giac: { key: 'dice_flip', roles: ['Di chuyển'] },
    'quy-nu-hong-diep': { key: 'maple_stop_mark', roles: ['Khống chế', 'Bẫy'] },
    'hoa-dieu-quyen': { key: 'warp_shrine_spring', roles: ['Dịch chuyển', 'Hỗ trợ'] },
    'nhat-muc-lien': { key: 'territory_shield', roles: ['Bảo hộ', 'Lãnh địa'] },
  };
  it('10 thẻ có key/vai trò mới, key đã đăng ký; key cũ không còn', () => {
    for (const [id, w] of Object.entries(want)) {
      const d = CARD_BY_ID.get(id)!;
      expect(d.effectKey, id).toBe(w.key);
      expect(d.roles, id).toEqual(w.roles);
      expect(EFFECT_REGISTRY[w.key]?.status).toBe('implemented');
    }
    const keys = new Set(CARD_DEFINITIONS.map((d) => d.effectKey));
    for (const old of ['upgrade_discount_40', 'purchase_discount_40', 'cleanse_ally', 'guard_upgrade_discount_30', 'event_choose_2', 'summon_choose_2_protect', 'protect_adjacent']) expect(keys.has(old), old).toBe(false);
  });
  it('mô tả thẻ khớp số liệu mới; Tiểu Lộc Nam hồi chiêu 2', () => {
    expect(CARD_BY_ID.get('son-dong')!.effectText).toContain('50');
    expect(CARD_BY_ID.get('thiet-thu')!.effectText).toContain('50');
    expect(CARD_BY_ID.get('liem-diu')!.effectText).toContain('hồi chiêu 2');
    expect(CARD_BY_ID.get('tieu-loc-nam')!.effectKey).toBe('dice_adjust_2');
    expect(RULES.skills.purchaseDiscount).toBe(50);
    expect(RULES.skills.upgradeDiscount).toBe(50);
    expect(CARD_BY_ID.get('tieu-loc-nam')!.effectText).toContain('hồi chiêu 2');
    expect(COOLDOWNS).toMatchObject({ dice_adjust_2: 2, dice_plus_2: 2, dice_flip: 2, warp_shrine_spring: 2, maple_stop_mark: 3, territory_shield: 3 });
  });
});

describe('Liêm Dứu — hồi chiêu 2 lượt cá nhân', () => {
  it('dùng ở lượt t -> lượt t+1 không có lựa chọn, lượt t+2 có lại', () => {
    let s = mk(2);
    const me = cur(s).id;
    team(s, me, ['liem-diu', FILL, FILL]);
    s.rngState = rngFor(3);
    s = act(s, { type: 'roll' });
    expect(s.phase).toBe('ROLL_MODIFIER');
    const t0 = cur(s).turnCount;
    s = act(s, { type: 'rollModify', kind: 'delta', cardId: s.rollCtx!.options[0].cardId, delta: 2 });
    expect(by(s, me).cards.find((c) => CARD_BY_ID.get(c.definitionId)!.id === 'liem-diu')!.cooldowns.dice_plus_2).toBe(t0 + 2);
    s = finishTurn(s);
    s = until(s, me);
    s = act(s, { type: 'roll' });
    expect(s.phase).not.toBe('ROLL_MODIFIER');
    s = finishTurn(s);
    s = until(s, me);
    s = act(s, { type: 'roll' });
    expect(s.phase).toBe('ROLL_MODIFIER');
  });
});

describe('Giác — đổi sang mặt đối diện', () => {
  it('gieo 2 -> chọn đổi -> đi 5 ô; hồi chiêu 2', () => {
    let s = mk(2);
    const me = cur(s);
    team(s, me.id, ['giac', FILL, FILL]);
    me.position = 0;
    s.rngState = rngFor(2);
    s = act(s, { type: 'roll' });
    const o = s.rollCtx!.options.find((x) => x.kind === 'flip')!;
    expect(o.delta).toBe(3);
    s = act(s, { type: 'rollModify', kind: 'flip', cardId: o.cardId });
    expect(by(s, me.id).position).toBe(5);
    expect(s.lastRoll).toMatchObject({ value: 5, from: 0, to: 5 });
    expect(by(s, me.id).cards.find((c) => c.id === o.cardId)!.cooldowns.dice_flip).toBe(by(s, me.id).turnCount + 2);
  });
  it('mọi mặt đều có cặp đối diện 1↔6, 2↔5, 3↔4', () => {
    for (const face of [1, 2, 3, 4, 5, 6]) {
      const s = mk(2);
      team(s, cur(s).id, ['giac', FILL, FILL]);
      s.rngState = rngFor(face);
      const r = act(s, { type: 'roll' });
      const o = r.rollCtx!.options.find((x) => x.kind === 'flip')!;
      expect(face + o.delta).toBe(7 - face);
    }
  });
});

describe('Hoa Điểu Quyển — dịch chuyển tới Thần Xã / Suối Linh Tuyền gần nhất', () => {
  it('chọn ô gần nhất theo khoảng cách vòng, không tính ô đang đứng', () => {
    const s = mk(2);
    const shrine = tileOf('shrine');
    const spring = tileOf('spring');
    expect(nearestWarpTile(s, shrine - 1)).toBe(shrine);
    expect(nearestWarpTile(s, shrine + 1)).toBe(shrine); // đi lùi 1 ô vẫn gần hơn
    expect(nearestWarpTile(s, spring - 1)).toBe(spring);
    expect(nearestWarpTile(s, shrine)).toBe(spring);
  });
  it('sau gieo chọn dịch chuyển: tới ô, không thưởng Xuất phát, hồi chiêu 2, lastRoll.warp', () => {
    let s = mk(2);
    const me = cur(s);
    team(s, me.id, ['hoa-dieu-quyen', FILL, FILL]);
    me.position = 25; // ô Suối (20) cách 5 lùi, Thần Xã (5) cách 8 xuôi qua Xuất phát
    s.rngState = rngFor(4);
    const coins = me.coins;
    s = act(s, { type: 'roll' });
    const o = s.rollCtx!.options.find((x) => x.kind === 'warp')!;
    expect(o.to).toBe(tileOf('spring'));
    s = act(s, { type: 'rollModify', kind: 'warp', cardId: o.cardId });
    expect(by(s, me.id).position).toBe(tileOf('spring'));
    expect(s.lastRoll).toMatchObject({ warp: true, passedStart: false, to: tileOf('spring') });
    expect(by(s, me.id).coins).toBe(coins);
    // Suối Linh Tuyền làm mới hồi chiêu ngay khi tới.
    expect(by(s, me.id).cards.find((c) => c.id === o.cardId)!.cooldowns.warp_shrine_spring ?? 0).toBeLessThanOrEqual(by(s, me.id).turnCount);
  });
  it('tới Thần Xã thì giữ hồi chiêu 2', () => {
    let s = mk(2);
    const me = cur(s);
    team(s, me.id, ['hoa-dieu-quyen', FILL, FILL]);
    me.position = 3;
    s.rngState = rngFor(6);
    s = act(s, { type: 'roll' });
    const o = s.rollCtx!.options.find((x) => x.kind === 'warp')!;
    expect(o.to).toBe(tileOf('shrine'));
    s = act(s, { type: 'rollModify', kind: 'warp', cardId: o.cardId });
    expect(by(s, me.id).position).toBe(tileOf('shrine'));
    expect(by(s, me.id).cards.find((c) => c.id === o.cardId)!.cooldowns.warp_shrine_spring).toBe(by(s, me.id).turnCount + 2);
  });
});

describe('Quỷ Nữ Hồng Diệp — lá phong chặn đường', () => {
  it('chỉ đặt ở 1–3 ô phía trước; đối thủ đầu tiên đi qua phải dừng; dấu mất sau khi chặn; hồi chiêu 3', () => {
    let s = mk(2);
    const a = cur(s);
    const b = s.players.find((x) => x.id !== a.id)!;
    team(s, a.id, ['quy-nu-hong-diep', FILL, FILL]);
    a.position = 8;
    const view = toGameView(s, a.id, new Set());
    expect(view.mySkills?.maple?.tiles).toEqual([9, 10, 11]);
    expect(toGameView(s, b.id, new Set()).mySkills).toBeUndefined();
    expect(() => act(s, { type: 'placeMaple', tile: 12 })).toThrow(/phạm vi/);
    s = act(s, { type: 'placeMaple', tile: 10 });
    expect(s.mapleMarks).toEqual([expect.objectContaining({ tile: 10, ownerId: a.id })]);
    expect(() => act(s, { type: 'placeMaple', tile: 9 })).toThrow(/Quỷ Nữ/); // đang hồi chiêu
    expect(by(s, a.id).cards.find((c) => c.definitionId === 'quy-nu-hong-diep')!.cooldowns.maple_stop_mark).toBe(by(s, a.id).turnCount + 3);
    // Chủ dấu đi qua không bị chặn.
    s.rngState = rngFor(5);
    s = act(s, { type: 'roll' });
    expect(by(s, a.id).position).toBe(13);
    s = finishTurn(s);
    // Đối thủ gieo 6 từ ô 7 -> bị chặn ở ô 10.
    team(s, b.id, [FILL, FILL, FILL]);
    by(s, b.id).position = 7;
    s.rngState = rngFor(6);
    s = act(s, { type: 'roll' }, b.id);
    expect(by(s, b.id).position).toBe(10);
    expect(s.lastRoll).toMatchObject({ value: 6, to: 10, mapleBy: a.id });
    expect(s.mapleMarks).toEqual([]);
  });
  it('dịch chuyển không bị chặn; dừng đúng ô cũng tiêu dấu', () => {
    let s = mk(2);
    const a = cur(s);
    const b = s.players.find((x) => x.id !== a.id)!;
    s.mapleMarks = [{ tile: 4, ownerId: b.id, cardId: 'x', definitionId: 'quy-nu-hong-diep' }];
    team(s, a.id, [FILL, FILL, FILL]);
    a.position = 1;
    s.rngState = rngFor(3);
    s = act(s, { type: 'roll' });
    expect(by(s, a.id).position).toBe(4);
    expect(s.mapleMarks).toEqual([]);
  });
});

describe('Nhất Mục Liên — lá chắn lãnh địa', () => {
  const setup = (level: number) => {
    let s = mk(2);
    const a = cur(s);
    const d = s.players.find((x) => x.id !== a.id)!;
    const t = s.territories[0];
    Object.assign(t, { ownerId: d.id, level });
    const nml = newCardInstance(s, 'nhat-muc-lien', d.id);
    d.cards.push(nml);
    team(s, a.id, [FILL, FILL, FILL]);
    return { s, a, d, t, nml };
  };
  it('đặt lá chắn trong lượt mình; phòng thủ thua lần kế tiếp không bị chiếm, lá chắn mất', () => {
    let { s, a, d, t, nml } = setup(1);
    // Cho người phòng thủ đặt lá chắn ở lượt của họ.
    s.currentTurnIndex = s.turnOrder.indexOf(d.id);
    nml.assignment = { kind: 'active', slot: 0 };
    by(s, d.id).cards.filter((c) => c.assignment.kind === 'active' && c.id !== nml.id && (c.assignment as { slot: number }).slot === 0).forEach((c) => (c.assignment = { kind: 'reserve' }));
    expect(toGameView(s, d.id, new Set()).mySkills?.shield?.slots).toEqual([t.regionSlot]);
    s = act(s, { type: 'shieldTerritory', territorySlot: t.regionSlot }, d.id);
    expect(s.territories[0].shield).toMatchObject({ ownerId: d.id });
    expect(by(s, d.id).cards.find((c) => c.id === nml.id)!.cooldowns.territory_shield).toBe(by(s, d.id).turnCount + 3);
    // Người tấn công tới lãnh địa không trấn thủ -> thắng ngay, nhưng không có quyền tiếp quản.
    s.currentTurnIndex = s.turnOrder.indexOf(a.id);
    s.phase = 'WAIT_ROLL';
    by(s, a.id).position = (t.tileIndex - 3 + 28) % 28;
    s.rngState = rngFor(3);
    s = act(s, { type: 'roll' }, a.id);
    expect(s.lastPvpBattle).toMatchObject({ outcome: 'ATTACKER', shielded: true });
    expect(s.pending?.kind).not.toBe('capture');
    expect(s.territories[0]).toMatchObject({ ownerId: d.id, level: 1, shield: null });
  });
  it('lãnh địa cấp 2 được bảo vệ không bị hạ cấp', () => {
    let { s, a, d, t } = setup(2);
    s.territories[0].shield = { ownerId: d.id, cardId: 'x', definitionId: 'nhat-muc-lien' };
    by(s, a.id).position = (t.tileIndex - 2 + 28) % 28;
    s.rngState = rngFor(2);
    s = act(s, { type: 'roll' }, a.id);
    expect(s.lastPvpBattle?.shielded).toBe(true);
    expect(s.territories[0]).toMatchObject({ ownerId: d.id, level: 2 });
  });
  it('lá chắn của chủ cũ không còn hiệu lực khi lãnh địa đổi chủ', () => {
    const { s, a, t } = setup(1);
    s.territories[0].shield = { ownerId: a.id, cardId: 'x', definitionId: 'nhat-muc-lien' };
    expect(toGameView(s, a.id, new Set()).territories.find((x) => x.regionSlot === t.regionSlot)!.shield).toBeNull();
  });
});

describe('Lang Dạ Xoa Cơ — bỏ qua giam cầm Khe Nứt Thời Không', () => {
  const rift = tileOf('rift');
  it('ở đội xuất chiến: rơi vào Khe Nứt không bị kẹt', () => {
    let s = mk(2);
    const me = cur(s);
    team(s, me.id, ['lang-da-xoa-co', FILL, FILL]);
    me.position = rift - 4;
    s.rngState = rngFor(4);
    s = act(s, { type: 'roll' });
    expect(by(s, me.id).position).toBe(rift);
    expect(by(s, me.id).rift ?? null).toBeNull();
  });
  it('không có thì bị kẹt; đưa vào đội xuất chiến lúc chờ gieo thì được thả', () => {
    let s = mk(2);
    const me = cur(s);
    team(s, me.id, [FILL, FILL, FILL]);
    me.position = rift - 4;
    s.rngState = rngFor(4);
    s = act(s, { type: 'roll' });
    expect(by(s, me.id).rift).toEqual({ failedRolls: 0 });
    const ldxc = newCardInstance(s, 'lang-da-xoa-co', me.id);
    by(s, me.id).cards.push(ldxc);
    const order = by(s, me.id).cards.filter((c) => c.assignment.kind === 'active').map((c) => c.id);
    s = act(s, { type: 'setTeam', order: [ldxc.id, order[1], order[2]] });
    expect(by(s, me.id).rift ?? null).toBeNull();
  });
});

describe('Thiên Chiếu — mọi vị trí hòa của phe ta tính thắng', () => {
  const duel = (aDefs: string[], bDefs: string[]) => {
    let s = mk(2);
    const a = cur(s);
    const b = s.players.find((x) => x.id !== a.id)!;
    team(s, a.id, aDefs);
    team(s, b.id, bDefs);
    b.position = 0;
    a.position = 22;
    s.rngState = rngFor(6);
    s = act(s, { type: 'roll' });
    s = act(s, { type: 'challenge', targetId: b.id });
    s = act(s, { type: 'respondChallenge', response: 'accept' }, b.id);
    for (const w of [a.id, b.id]) s = act(s, { type: 'lockLineup', order: s.interrupt!.kind === 'arrange' ? s.interrupt!.battle.lineups[w] : [null, null, null] }, w);
    return s.lastPvpBattle!;
  };
  it('PvP trực tiếp: 3 vị trí hòa -> phe có Thiên Chiếu thắng cả 3', () => {
    const r = duel(['thien-chieu', FILL, FILL], ['hoang-xuyen-chu', FILL, FILL]);
    expect(r.slots.map((x) => x.result)).toEqual(['A', 'A', 'A']);
    expect(r.slots.every((x) => x.lightWin === 'A')).toBe(true);
    expect(r.outcome).toBe('ATTACKER');
  });
  it('không có Thiên Chiếu thì hòa; cả hai cùng có thì giữ hòa', () => {
    expect(duel(['hoang-xuyen-chu', FILL, FILL], ['hoang-xuyen-chu', FILL, FILL]).outcome).toBe('DRAW');
    expect(duel(['thien-chieu', FILL, FILL], ['thien-chieu', FILL, FILL]).outcome).toBe('DRAW');
  });
  it('Thiên Chiếu bị phong ấn (Bát Nhã) thì không đổi hòa thành thắng', () => {
    // Bát Nhã (5) đối diện Thiên Chiếu (7): slot 0 attacker thắng nhưng hai slot hòa còn lại không đổi.
    const r = duel(['thien-chieu', FILL, FILL], ['bat-nha', FILL, FILL]);
    expect(r.slots.map((x) => x.result)).toEqual(['A', 'T', 'T']);
  });
  it('Boss: hòa chiến lực -> thắng khi có Thiên Chiếu (nguồn không bị ếch)', () => {
    const slot = (basePower: number, i: number): BossPlayerSlot => ({ cardId: `c${i}`, definitionId: `d${i}`, basePower });
    let bases = [5, 5, 5];
    let res = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS02', slots: [slot(bases[0], 0), slot(bases[1], 1), slot(bases[2], 2)], rng: new Rng(3) });
    for (let k = 0; k < 4; k++) {
      bases = res.slots.map((x, i) => bases[i] + (x.bossFinal - x.playerFinal));
      res = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS02', slots: [slot(bases[0], 0), slot(bases[1], 1), slot(bases[2], 2)], rng: new Rng(3) });
    }
    const ties = res.slots.map((x) => x.result === 'T');
    expect(ties.some(Boolean)).toBe(true);
    const tc = resolveBossBattle({ tier: legacyTier(1), bossDefinitionId: 'BOSS02', slots: [slot(bases[0], 0), slot(bases[1], 1), slot(bases[2], 2)], rng: new Rng(3), drawWinSrc: [0] });
    tc.slots.forEach((x, i) => {
      expect(x.result).toBe(ties[i] ? 'W' : res.slots[i].result);
      expect(!!x.lightWin).toBe(ties[i]);
    });
  });
});
