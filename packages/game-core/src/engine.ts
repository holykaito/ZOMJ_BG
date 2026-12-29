import { z } from 'zod';
import { CHARACTER_BY_ID } from './characters';
import { BOSS_BY_ID, BOSS_CONFIG, CARD_DEFINITIONS, CARD_BY_ID, REGIONS, REGION_BY_ID, RULES, SEAT_COLORS } from './config';
import { pickBossDefinitions, resolveBossBattle, tierFor, bossUnits, type BossInstance, type LedgerEntry } from './boss';
import { TILE_META, buildBoard, moveForward, pickRegions } from './board';
import { drawStartingDefinitions, newCardInstance } from './cards';
import { Rng } from './rng';
import type { Rules } from './schemas';
import { GameError, activePlayerId, fxCard, getPlayer, log } from './ctx';
import { battleLimitReached, credit, debitAvailable, grantCard, isUsable, markBattle, rollSkillsBlocked, territoryVP } from './economy';
import { battleEventEntries, consumeBattleStatuses, hasLossDraw, eventHooks, expireStatuses, initEventDeck, resolveEventChoice, resolveEventPick } from './events';
import { activeSkillCards, consumePrime, consumeSong, diceOptions, diceFaceCoins, doPlaceMaple, doPuppetMove, doShieldTerritory, leaveTile, logBattleDice, lossGrowth, mapleStop, passSteal, passStop, pvePostBattle, songOnPveLoss, startCooldown, stepCoins, runtimeOf, territoryPassCoins, victoryIncome } from './mapskills';
import { lockSteps } from './trace';
import { DRAW_WIN_KEY, resolveSkills, saltedRand, type SSide } from './skills';
import { doMerchantRefresh, doPostMove, doSummonChoose, doBuyTerritory, doMerchantBuy, doMerchantSell, doMonsterFight, doPayToll, doSetGarrison, doSetTeam, doTeleport, doUpgrade, landOn } from './interactions';
import { sideSetup, awaiting, defaultChallengeResponse, defaultLineup, doCapture, doChallenge, doChooseRest, doDeclareWar, doLockLineup, doProposeTrade, doRespondChallenge, doRespondTrade, encounterTargets, interruptSeconds, pairUsed, startBattle, usableActive } from './pvp';
import type { GameState, Phase, PlayerState, RoomSettings } from './types';
import { doExchange, doFuse, doRiftPay, doVaultDeposit, isStuck, payMaturedVault, refundVaultAtEnd, riftRollEscapes, springBloom, springPass } from './specialtiles';

export { GameError };

/** Intent client gửi lên. Server không tin số tiền/kết quả từ client. */
export const GameActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('roll') }).strict(),
  z.object({ type: z.literal('resolveTile') }).strict(),
  z.object({ type: z.literal('endTurn') }).strict(),
  /** Chấp nhận đánh Boss tại ô hiện tại; order = 3 slot [cardId|null] lấy từ đội xuất chiến. 'resolveTile' = bỏ qua. */
  z.object({ type: z.literal('buyTerritory'), useDiscount: z.boolean().optional(), discount: z.string().max(40).optional() }).strict(),
  z.object({ type: z.literal('payToll') }).strict(),
  z.object({ type: z.literal('merchantBuy'), offerIndex: z.number().int().min(0).max(5) }).strict(),
  z.object({ type: z.literal('monsterFight'), order: z.array(z.string().max(40).nullable()).length(3) }).strict(),
  z.object({ type: z.literal('teleportTo'), territorySlot: z.number().int().min(0).max(7) }).strict(),
  z.object({ type: z.literal('eventChoose'), choice: z.union([z.string().max(40), z.number().int()]) }).strict(),
  z.object({ type: z.literal('setTeam'), order: z.array(z.string().max(40).nullable()).length(3) }).strict(),
  z.object({ type: z.literal('setGarrison'), territorySlot: z.number().int().min(0).max(7), cardIds: z.array(z.string().max(40)).max(3) }).strict(),
  z.object({ type: z.literal('upgrade'), territorySlot: z.number().int().min(0).max(7), useDiscount: z.boolean().optional(), discount: z.string().max(40).optional() }).strict(),
  z.object({ type: z.literal('rollModify'), kind: z.enum(['none', 'delta', 'reroll', 'flip']), cardId: z.string().max(40).optional(), delta: z.number().int().min(-2).max(2).optional() }).strict(),
  /** Đợt 12: kỹ năng bản đồ chủ động (Quỷ Nữ Hồng Diệp, Nhất Mục Liên) trước khi gieo hoặc ở bước quản lý. */
  z.object({ type: z.literal('placeMaple'), tile: z.number().int().min(0).max(63) }).strict(),
  z.object({ type: z.literal('shieldTerritory'), territorySlot: z.number().int().min(0).max(7), targetId: z.string().min(1).max(64).optional() }).strict(),
  z.object({ type: z.literal('puppetMove'), targetId: z.string().min(1).max(64), dir: z.union([z.literal(1), z.literal(-1)]) }).strict(),
  z.object({ type: z.literal('summonChoose'), index: z.number().int().min(0).max(2) }).strict(),
  z.object({ type: z.literal('merchantRefresh') }).strict(),
  z.object({ type: z.literal('merchantSell'), cardId: z.string().max(40) }).strict(),
  z.object({ type: z.literal('postMove'), steps: z.number().int().min(0).max(2) }).strict(),
  z.object({ type: z.literal('declareWar') }).strict(),
  z.object({ type: z.literal('captureTerritory'), take: z.boolean() }).strict(),
  z.object({ type: z.literal('encounterSkip') }).strict(),
  z.object({ type: z.literal('challenge'), targetId: z.string().max(40) }).strict(),
  z.object({
    type: z.literal('proposeTrade'),
    targetId: z.string().max(40),
    giveCoins: z.number().int().min(0).max(100000),
    giveCardIds: z.array(z.string().max(40)).max(5),
    wantCoins: z.number().int().min(0).max(100000),
    wantCardIds: z.array(z.string().max(40)).max(5),
  }).strict(),
  z.object({ type: z.literal('respondChallenge'), response: z.enum(['accept', 'decline', 'retreat']) }).strict(),
  z.object({ type: z.literal('lockLineup'), order: z.array(z.string().max(40).nullable()).length(3), targets: z.record(z.string().max(40), z.number().int().min(0).max(2)).optional() }).strict(),
  z.object({ type: z.literal('chooseRest'), cardId: z.string().max(40) }).strict(),
  z.object({ type: z.literal('respondTrade'), accept: z.boolean() }).strict(),
  z.object({ type: z.literal('bossRaidFight'), order: z.array(z.string().max(40).nullable()).length(3), support: z.string().max(40).nullable().optional() }).strict(),
  /** Đợt 10: ô mới. */
  z.object({ type: z.literal('fuse'), cardIds: z.array(z.string().max(40)).min(2).max(5) }).strict(),
  z.object({ type: z.literal('exchangeCard'), cardId: z.string().max(40) }).strict(),
  z.object({ type: z.literal('vaultDeposit'), amount: z.number().int().positive().max(100000) }).strict(),
  z.object({ type: z.literal('riftPay') }).strict(),
  z.object({ type: z.literal('bossFight'), bossInstanceId: z.string().max(40), order: z.array(z.string().max(40).nullable()).length(3), support: z.string().max(40).nullable().optional() }).strict(),
]);
export type GameAction = z.infer<typeof GameActionSchema>;

/** Hành động do người bị chặn (không nhất thiết là người đang lượt) thực hiện trong interrupt. */
const INTERRUPT_ACTIONS = new Set<string>(['respondChallenge', 'lockLineup', 'chooseRest', 'respondTrade', 'bossRaidFight']);

export interface NewPlayer {
  id: string;
  name: string;
  seat: number;
  /** Nhân vật (quân cờ) đã chọn; quyết định màu người chơi. Bỏ trống = màu theo ghế. */
  characterId?: string;
}

export interface CreateGameOptions {
  players: NewPlayer[];
  settings: RoomSettings;
  seed: number;
  rules?: Rules;
}

/** Ngưỡng VP thắng sớm: ≤3 người dùng smallTable (15), còn lại targetVP (20). */
export function targetVPFor(playerCount: number, rules: Rules = RULES): number {
  return playerCount <= rules.gameEnd.smallTable.maxPlayers ? rules.gameEnd.smallTable.targetVP : rules.gameEnd.targetVP;
}

/** Người đang phải hành động (người bị Khôi Lỗi Sư đẩy khi đang xử lý ô, còn lại là chủ lượt). */
export const currentPlayerId = activePlayerId;

const player = getPlayer;

export function ownershipVP(state: GameState, playerId: string): number {
  return state.territories.filter((t) => t.ownerId === playerId).reduce((s, t) => s + territoryVP(t.level), 0);
}

export function totalVP(state: GameState, playerId: string): number {
  return player(state, playerId).achievementVP + ownershipVP(state, playerId);
}

/** STARTING: tạo trận — board, 4 vùng, tay bài khởi đầu, thứ tự seat. */
export function createGame(opts: CreateGameOptions): GameState {
  const rules = opts.rules ?? RULES;
  const n = opts.players.length;
  if (n < rules.players.min || n > rules.players.max) throw new GameError('PLAYER_COUNT', `Cần ${rules.players.min}–${rules.players.max} người chơi`);
  const rng = new Rng(opts.seed);
  const tiles = buildBoard(rules);
  const regionIds = pickRegions(rng, REGIONS, rules.board.regionsPerGame, opts.settings.manualRegionIds);
  const sorted = opts.players.slice().sort((a, b) => a.seat - b.seat);

  const state: GameState = {
    version: 0,
    phase: 'STARTING',
    settings: { ...structuredClone(opts.settings), restEnabled: false },
    rngState: 0,
    regionIds,
    tiles,
    territories: tiles
      .filter((t) => t.type === 'territory')
      .map((t) => ({ regionSlot: t.regionSlot!, regionId: regionIds[t.regionSlot!], tileIndex: t.index, ownerId: null, level: 0 })),
    players: [],
    turnOrder: sorted.map((p) => p.id),
    currentTurnIndex: 0,
    tableRound: 1,
    lastRoll: null,
    deadline: null,
    log: [],
    logSeq: 0,
    winnerIds: null,
    nextCardSeq: 1,
    bosses: [],
    bossEncounter: null,
    lastBossRaid: null,
    lastMonsterBattle: null,
    battleUsed: false,
    lastBossBattle: null,
    nextBossSeq: 1,
    turnSerial: 0,
    eventDeck: { drawPile: [], discardPile: [] },
    statuses: [],
    pending: null,
    turnCtx: freshTurnCtx(),
    lastEvent: null,
    cardFx: [],
    cardFxSeq: 1,
    interrupt: null,
    pairLog: [],
    lastPvpBattle: null,
    nextBattleSeq: 1,
    rollCtx: null,
  };

  for (const p of sorted) {
    const ps: PlayerState = {
      id: p.id,
      name: p.name,
      seat: p.seat,
      characterId: p.characterId && CHARACTER_BY_ID.has(p.characterId) ? p.characterId : null,
      color: (p.characterId && CHARACTER_BY_ID.get(p.characterId)?.color) || SEAT_COLORS[p.seat % SEAT_COLORS.length],
      position: 0,
      coins: rules.starting.coins,
      achievementVP: 0,
      turnCount: 0,
      cards: [],
      debts: [],
    };
    drawStartingDefinitions(rng, undefined, rules.starting.distinctR).forEach((defId, i) => {
      const c = newCardInstance(state, defId, p.id);
      c.assignment = i < rules.combat.slots ? { kind: 'active', slot: i } : { kind: 'reserve' };
      ps.cards.push(c);
    });
    state.players.push(ps);
  }
  // Spawn 2 Boss khác nhau, gán theo thứ tự ô Boss.
  const bossTiles = tiles.filter((t) => t.type === 'boss').map((t) => t.index);
  pickBossDefinitions(rng, bossTiles.length).forEach((defId, i) => state.bosses.push(newBoss(state, defId, bossTiles[i])));
  state.eventDeck = initEventDeck(rng);
  state.rngState = rng.state;
  log(state, `Trận bắt đầu. Vùng: ${regionIds.map((id) => REGION_BY_ID.get(id)?.name ?? id).join(', ')}.`);
  beginTurn(state);
  return state;
}

/** TURN_PREP: hồi phục thẻ, hết hạn trạng thái sự kiện, rồi WAIT_ROLL (hoặc bỏ di chuyển nếu EVT08). */
function beginTurn(state: GameState, rng?: Rng) {
  state.phase = 'TURN_PREP';
  delete state.guest;
  const p = player(state, currentPlayerId(state)!);
  p.turnCount += 1;
  state.turnSerial += 1;
  state.battleUsed = false;
  state.bossEncounter = null;
  state.pending = null;
  state.interrupt = null;
  state.rollCtx = null;
  state.pairLog = state.pairLog.filter((k) => k.startsWith(`${state.tableRound}:`));
  state.turnCtx = freshTurnCtx();
  for (const c of p.cards) {
    if (c.restUntilTurn !== null && c.restUntilTurn < p.turnCount) c.restUntilTurn = null;
  }
  const skip = state.statuses.find((s) => s.statusKey === 'SKIP_MOVE' && s.targetId === p.id && s.startsOnOwnTurn === p.turnCount);
  expireStatuses(state, p);
  log(state, `Lượt của ${p.name} (vòng ${state.tableRound}).`, p.id);
  payMaturedVault(state, p);
  springBloom(state, p);
  if (skip) {
    state.statuses = state.statuses.filter((x) => x !== skip);
    state.turnCtx.skipMove = true;
    log(state, `${p.name} bỏ gieo và di chuyển ở lượt này (sự kiện).`, p.id);
    state.phase = 'TURN_MANAGE';
    return;
  }
  state.phase = 'WAIT_ROLL';
}

function doRoll(state: GameState, rules: Rules, rng: Rng) {
  const p = player(state, currentPlayerId(state)!);
  const value = rng.die(rules.board.diceSides);
  diceFaceCoins(state, p, value);
  // Đợt 10: kẹt ở Khe Nứt Thời Không -> phải ra mặt thoát (1/6) mới đi được (không dùng kỹ năng xúc xắc khi trượt).
  if (isStuck(state, p) && !riftRollEscapes(state, p, value)) {
    state.lastRoll = { playerId: p.id, value, from: p.position, to: p.position, passedStart: false, rollId: (state.lastRoll?.rollId ?? 0) + 1, stuck: true };
    state.turnCtx.bonusPending = false;
    state.phase = 'TURN_MANAGE';
    return;
  }
  // EVT29 Linh Mạch Nghịch Chuyển: chặn mọi kỹ năng ROLL_MODIFIER (sau cổng thoát Khe Nứt dùng mặt thô ở trên).
  const blocked = rollSkillsBlocked(state, p);
  const options = blocked ? [] : diceOptions(state, p, value);
  if (blocked && diceOptions(state, p, value).length) log(state, `${p.name}: Linh Mạch Nghịch Chuyển — không dùng được kỹ năng xúc xắc lượt này.`, p.id);
  if (options.length) {
    state.rollCtx = { value, options };
    state.phase = 'ROLL_MODIFIER';
    log(state, `${p.name} gieo ${value} và có thể dùng kỹ năng xúc xắc.`, p.id);
    return;
  }
  movePlayer(state, rules, rng, value, value);
}

/** ROLL_MODIFIER: chọn tối đa 1 modifier (hoặc không); kết quả mới là số bước thực. */
function doRollModify(state: GameState, rules: Rules, rng: Rng, a: Extract<GameAction, { type: 'rollModify' }>) {
  const ctx = state.rollCtx!;
  const p = player(state, currentPlayerId(state)!);
  let value = ctx.value;
  let face = ctx.value;
  state.rollCtx = null;
  if (a.kind !== 'none') {
    const opt = ctx.options.find((o) => o.cardId === a.cardId && o.kind === a.kind && (a.kind !== 'delta' || o.delta === a.delta));
    if (!opt) throw new GameError('BAD_OPTION', 'Lựa chọn xúc xắc không hợp lệ');
    const card = p.cards.find((c) => c.id === opt.cardId)!;
    startCooldown(card, p);
    state.turnCtx.diceModUsed = true;
    if (opt.kind === 'reroll') {
      value = rng.die(rules.board.diceSides);
      face = value;
      log(state, `${p.name} gieo lại: ${ctx.value} → ${value}.`, p.id);
      diceFaceCoins(state, p, value);
    } else if (opt.kind === 'flip') {
      // Giác: kết quả mới là mặt đối diện (tính là mặt thật cho gieo thêm 1/6).
      value = rules.board.diceSides + 1 - ctx.value;
      face = value;
      log(state, `${p.name}: Giác đổi xúc xắc ${ctx.value} → mặt đối diện ${value}.`, p.id);
    } else {
      value = Math.max(1, ctx.value + opt.delta);
      log(state, `${p.name} chỉnh xúc xắc ${ctx.value} → ${value}.`, p.id);
    }
  }
  movePlayer(state, rules, rng, value, face);
}

/**
 * Đợt 9 (Toàn): mặt xúc xắc thật (sau gieo lại, trước +/-) thuộc rules.board.bonusRollFaces (1 hoặc 6) thì
 * được gieo thêm 1 lần sau khi xử lý xong ô, tối đa rules.board.maxBonusRollsPerTurn lần/lượt (không chuỗi vô hạn).
 */
function markBonusRoll(state: GameState, rules: Rules, p: PlayerState, face: number) {
  const used = state.turnCtx.bonusRolls ?? 0;
  if (!rules.board.bonusRollFaces.includes(face) || used >= rules.board.maxBonusRollsPerTurn) return;
  state.turnCtx.bonusPending = true;
  log(state, `🎲 ${p.name} gieo ra ${face}: được gieo thêm 1 lần sau khi xử lý ô.`, p.id);
}

function movePlayer(state: GameState, rules: Rules, rng: Rng, rolled: number, face: number) {
  const p = player(state, currentPlayerId(state)!);
  state.phase = 'MOVING';
  const from = p.position;
  // Quỷ Nữ Hồng Diệp: lá phong của đối thủ trên đường đi buộc dừng lại tại ô đó.
  // Khiêu Muội (đợt 13): đi lướt qua ô của chủ thẻ có thể bị giữ lại; lá phong gặp trước vẫn chặn trước.
  const trap = passStop(state, p, rng, from, rolled);
  const stop = mapleStop(state, p, from, trap.steps);
  const value = stop.steps;
  // Cửu Mệnh Miêu (đợt 13): lấy linh thạch người bị đi lướt qua trên đoạn đường thực đi.
  passSteal(state, p, from, value);
  const mv = moveForward(from, value, rules.board.tileCount);
  p.position = mv.to;
  leaveTile(state, p, from);
  const { reward, startCards } = grantStartPasses(state, rules, rng, p, mv.startPasses);
  // Huy Dạ Cơ: mỗi ô đi qua có cơ hội nhận linh thạch (chỉ di chuyển bằng xúc xắc).
  stepCoins(state, p, rng, Math.max(1, Math.floor(value)));
  territoryPassCoins(state, p, from, value);
  state.lastRoll = { playerId: p.id, value: rolled, from, to: mv.to, passedStart: mv.startPasses > 0, rollId: (state.lastRoll?.rollId ?? 0) + 1, ...(stop.by ? { mapleBy: stop.by } : trap.by ? { trapBy: trap.by } : {}) };
  const tile = state.tiles[mv.to];
  markBonusRoll(state, rules, p, face);
  log(state, `${p.name} gieo ${rolled}, tới ô ${mv.to} (${TILE_META[tile.type].label}).${reward ? ` Qua Xuất phát +${reward} linh thạch.` : ''}${startCards.length ? ` Nhận thức thần ${startCards.join(', ')}.` : ''}`, p.id);
  // Hoa Điểu Quyển (đợt 23): đi qua Suối Linh Tuyền (ô dừng để enterTile xử lý).
  springPass(state, p, from, value, false);
  state.phase = 'TILE_ACTION';
  enterTile(state, p, rng);
}

/** Thẻ thưởng khi qua Xuất phát: từ vòng bàn này là SR / SSR, trước đó là R (trang Hướng dẫn cũng đọc). */
export const START_CARD_ROUNDS = { SR: 7, SSR: 14 } as const;

/**
 * Thưởng qua Xuất phát (di chuyển thường và bước tiến của Tu Tá Chi Nam): linh thạch tăng theo vòng bàn (có trần),
 * Tọa Phu +RULES.skills.startIncomeCoins mỗi lần (không cộng dồn nhiều bản), và 1 thức thần ngẫu nhiên mỗi lần.
 */
function grantStartPasses(state: GameState, rules: Rules, rng: Rng, p: PlayerState, passes: number): { reward: number; startCards: string[] } {
  if (passes <= 0) return { reward: 0, startCards: [] };
  const passBonus = Math.min(rules.starting.passStartMaxBonus, rules.starting.passStartRoundBonus * (state.tableRound - 1));
  let reward = passes * (rules.starting.passStartReward + passBonus);
  if (activeSkillCards(state, p, 'start_income').length) reward += passes * rules.skills.startIncomeCoins;
  if (reward > 0) credit(state, p.id, reward);
  // Mỗi lần về Xuất phát: 1 thức thần ngẫu nhiên, độ hiếm theo START_CARD_ROUNDS.
  const startRar = state.tableRound >= START_CARD_ROUNDS.SSR ? 'SSR' : state.tableRound >= START_CARD_ROUNDS.SR ? 'SR' : 'R';
  const startFallback = startRar === 'SSR' ? 'SR' : startRar === 'SR' ? 'R' : null;
  const startCards: string[] = [];
  for (let i = 0; i < passes; i++) {
    const g = grantCard(state, p.id, rng, startRar, startFallback, 50);
    if (g.card) startCards.push(CARD_BY_ID.get(g.card.definitionId)!.displayName);
  }
  return { reward, startCards };
}

/** Xử lý ô đang đứng (Boss + tương tác ô); nếu không còn gì chờ thì sang TURN_MANAGE. */
function enterTile(state: GameState, p: PlayerState, rng: Rng, opts: { viaEvent?: boolean } = {}) {
  landOn(state, p, rng, opts);
  maybeStartBossEncounter(state, p, p.position, rng);
  settle(state);
}

/**
 * Đợt 37 (Toàn): người bị Khôi Lỗi Sư đẩy (`q`) xử lý ô mới như chính họ dừng ở đó: tự chọn mua, thương hội, sự kiện, bị thu phí và giao tranh...
 * Lượt của người đẩy (`by`) tạm dừng (giữ phase + turnCtx) rồi tiếp tục ở settle(). Ô Xuất phát trao thưởng như khi đi tới. Không mở gặp mặt.
 */
function startGuest(state: GameState, rules: Rules, by: PlayerState, q: PlayerState, rng: Rng) {
  state.guest = { playerId: q.id, by: by.id, resume: { phase: state.phase, turnCtx: state.turnCtx } };
  state.turnCtx = { ...freshTurnCtx(), encounterDone: true, displaced: true };
  if (state.tiles[q.position].type === 'start') {
    const { reward, startCards } = grantStartPasses(state, rules, rng, q, 1);
    log(state, `${q.name} tới Xuất phát: +${reward} linh thạch${startCards.length ? `, nhận thức thần ${startCards.join(', ')}` : ''}.`, q.id);
  }
  state.phase = 'TILE_ACTION';
  enterTile(state, q, rng);
}

/** Người bị đẩy đã xong ô (hoặc rời trận): trả lượt về cho người đẩy. */
function endGuest(state: GameState) {
  if (!state.guest) return;
  state.phase = state.guest.resume.phase;
  state.turnCtx = state.guest.resume.turnCtx;
  delete state.guest;
}

const freshTurnCtx = (): GameState['turnCtx'] => ({ upgradeUsed: false, skipMove: false, encounterDone: false, displaced: false, diceModUsed: false, stealUsed: [], stolenFrom: [], postMoveUsed: false, bonusRolls: 0, bonusPending: false });

/** Không còn pending/encounter/interrupt -> (gặp mặt tùy chọn) -> TURN_MANAGE. */
function settle(state: GameState) {
  if (state.interrupt) return;
  const ph = state.phase as Phase;
  if (ph === 'TILE_ACTION' && !state.pending && !state.bossEncounter) {
    const p = player(state, currentPlayerId(state)!);
    state.phase = encounterTargets(state, p).length ? 'OPTIONAL_ENCOUNTER' : 'TURN_MANAGE';
  } else if (ph === 'OPTIONAL_ENCOUNTER' && !state.pending && !encounterTargets(state, player(state, currentPlayerId(state)!)).length) state.phase = 'TURN_MANAGE'; // đã xong, hoặc không còn ai cùng ô
  if (state.guest && (state.phase as Phase) === 'TURN_MANAGE' && !state.pending && !state.bossEncounter) return endGuest(state);
  // Đợt 9: ra 1/6 -> xử lý ô xong thì gieo thêm (cùng lượt: vẫn tối đa 1 nâng cấp, 1 chỉnh xúc xắc).
  if ((state.phase as Phase) === 'TURN_MANAGE' && state.turnCtx.bonusPending && !state.pending && !state.bossEncounter) {
    state.turnCtx.bonusPending = false;
    state.turnCtx.bonusRolls = (state.turnCtx.bonusRolls ?? 0) + 1;
    state.turnCtx.encounterDone = false;
    state.turnCtx.met = [];
    state.turnCtx.displaced = false;
    state.phase = 'WAIT_ROLL';
  }
}

/** Bỏ qua / hành động mặc định cho tương tác đang chờ. */
function doResolveTile(state: GameState, rng: Rng) {
  const p = player(state, currentPlayerId(state)!);
  // Lặp vì mặc định của sự kiện có thể sinh tương tác mới (EVT05); tối đa vài lần.
  for (let guard = 0; guard < 4 && (state.bossEncounter || state.pending); guard++) {
    if (state.bossEncounter) {
      // Đợt 7b: Boss bắt buộc đánh, không có bỏ qua -> hết giờ/bấm tiếp tục = đánh bằng đội xuất chiến hiện tại.
      doBossFight(state, state.bossEncounter.bossInstanceId, bossDefaultLineup(state, p), rng, bossDefaultSupport(state, p, bossDefaultLineup(state, p)));
      break;
    }
    const pend = state.pending;
    if (!pend) break;
    if (pend.kind === 'toll') doPayToll(state, p);
    else if (pend.kind === 'capture') doCapture(state, p, false);
    else if (pend.kind === 'event') resolveEventChoice(state, p, rng, null);
    else if (pend.kind === 'eventPick') resolveEventPick(state, p, rng, null);
    else if (pend.kind === 'summonPick') doSummonChoose(state, p, 0);
    else {
      state.pending = null;
      log(state, `${p.name} bỏ qua.`, p.id);
    }
  }
  settle(state);
}

function doEndTurn(state: GameState, rules: Rules, rng: Rng) {
  state.phase = 'END_TURN';
  state.currentTurnIndex += 1;
  if (state.currentTurnIndex >= state.turnOrder.length) {
    state.currentTurnIndex = 0;
    roundEnd(state, rules);
    if ((state.phase as Phase) === 'GAME_OVER') return;
    state.tableRound += 1;
    respawnBosses(state, rng);
  }
  beginTurn(state, rng);
}

/** ROUND_END: tính VP, kiểm tra điều kiện thắng (CLAUDE.md §5). */
function roundEnd(state: GameState, rules: Rules) {
  state.phase = 'ROUND_END';
  const scores = state.players.map((p) => ({ p, vp: totalVP(state, p.id) }));
  const reachedTarget = scores.some((s) => s.vp >= targetVPFor(state.players.length + (state.out?.length ?? 0), rules));
  if (state.tableRound >= rules.gameEnd.maxTableRounds || reachedTarget) {
    refundVaultAtEnd(state);
    state.winnerIds = decideWinners(state);
    state.phase = 'GAME_OVER';
    state.deadline = null;
    const names = state.winnerIds.map((id) => player(state, id).name).join(', ');
    log(state, `Kết thúc trận sau vòng ${state.tableRound}. Thắng: ${names}.`);
  }
}

/** Điểm cao nhất; hòa -> nhiều lãnh địa hơn -> nhiều linh thạch hơn -> đồng thắng. */
export function decideWinners(state: GameState): string[] {
  const key = (p: PlayerState) => [totalVP(state, p.id), state.territories.filter((t) => t.ownerId === p.id).length, p.coins];
  let best: PlayerState[] = [];
  let bestKey: number[] | null = null;
  for (const p of state.players) {
    const k = key(p);
    const cmp = bestKey ? compareKeys(k, bestKey) : 1;
    if (cmp > 0) {
      best = [p];
      bestKey = k;
    } else if (cmp === 0) best.push(p);
  }
  return best.map((p) => p.id);
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * Áp dụng intent của người chơi. Pure: trả state mới, không sửa state cũ.
 * Kiểm tra lượt + phase. Tăng version mỗi lần thành công.
 */
export function applyAction(prev: GameState, playerId: string, action: GameAction, rules: Rules = RULES): GameState {
  const parsed = GameActionSchema.safeParse(action);
  if (!parsed.success) throw new GameError('BAD_ACTION', 'Hành động không hợp lệ');
  if (prev.phase === 'GAME_OVER') throw new GameError('GAME_OVER', 'Trận đã kết thúc');
  const a = parsed.data;
  // Đợt 9: trong đợt đánh Boss cùng lúc, người tới Boss vẫn gửi bossFight của mình như bình thường.
  const raidLander = prev.interrupt?.kind === 'bossRaid' && (a.type === 'bossFight' || a.type === 'resolveTile') && prev.bossEncounter?.playerId === playerId && currentPlayerId(prev) === playerId;
  if (raidLander) {
    /* hợp lệ: kiểm tra chi tiết trong doBossFight */
  } else if (prev.interrupt) {
    if (!INTERRUPT_ACTIONS.has(a.type)) throw new GameError('BUSY', 'Đang chờ phản hồi của người chơi khác');
    if (!awaiting(prev).includes(playerId)) throw new GameError('NOT_YOUR_TURN', 'Chưa tới lượt bạn phản hồi');
  } else {
    if (INTERRUPT_ACTIONS.has(a.type)) throw new GameError('BAD_PHASE', 'Không có yêu cầu phản hồi');
    if (currentPlayerId(prev) !== playerId) throw new GameError('NOT_YOUR_TURN', 'Chưa tới lượt bạn');
  }
  const state = structuredClone(prev);
  const rng = new Rng(state.rngState);
  const me = () => player(state, playerId);
  const inTile = () => {
    if (state.phase !== 'TILE_ACTION') throw new GameError('BAD_PHASE', 'Không có tương tác ô lúc này');
  };
  const inManage = () => {
    if (state.phase !== 'TURN_MANAGE' && state.phase !== 'WAIT_ROLL') throw new GameError('BAD_PHASE', 'Chỉ đổi đội/trấn thủ trước khi gieo hoặc sau khi xử lý ô');
  };
  switch (a.type) {
    case 'bossRaidFight':
      doBossRaidFight(state, me(), a.order, a.support ?? null, rng);
      break;
    case 'roll':
      if (state.phase !== 'WAIT_ROLL') throw new GameError('BAD_PHASE', 'Không thể gieo xúc xắc lúc này');
      doRoll(state, rules, rng);
      break;
    case 'riftPay':
      if (state.phase !== 'WAIT_ROLL') throw new GameError('BAD_PHASE', 'Chỉ trả phí thoát trước khi gieo');
      doRiftPay(state, me());
      break;
    case 'fuse':
      inTile();
      doFuse(state, me(), a.cardIds, rng);
      settle(state);
      break;
    case 'exchangeCard':
      inTile();
      doExchange(state, me(), a.cardId, rng);
      settle(state);
      break;
    case 'vaultDeposit':
      inTile();
      doVaultDeposit(state, me(), a.amount);
      settle(state);
      break;
    case 'rollModify':
      if (state.phase !== 'ROLL_MODIFIER' || !state.rollCtx) throw new GameError('BAD_PHASE', 'Không có lựa chọn xúc xắc');
      doRollModify(state, rules, rng, a);
      break;
    case 'placeMaple':
      inManage();
      doPlaceMaple(state, me(), a.tile);
      break;
    case 'shieldTerritory':
      inManage();
      doShieldTerritory(state, me(), a.territorySlot, a.targetId, rng);
      break;
    case 'puppetMove':
      inManage();
      startGuest(state, rules, me(), doPuppetMove(state, me(), a.targetId, a.dir), rng);
      break;
    case 'summonChoose':
      inTile();
      doSummonChoose(state, me(), a.index);
      settle(state);
      break;
    case 'merchantSell':
      inTile();
      doMerchantSell(state, me(), a.cardId);
      break;
    case 'merchantRefresh':
      inTile();
      doMerchantRefresh(state, me(), rng);
      break;
    case 'postMove':
      if (state.phase !== 'TILE_ACTION' && state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Không thể di chuyển lúc này');
      {
        const p = me();
        const passes = doPostMove(state, p, a.steps);
        // Đợt 9: bước tiến của Tu Tá Chi Nam vẫn kích hoạt hiệu ứng ô Xuất phát nếu đi qua/dừng tại START.
        const { reward, startCards } = grantStartPasses(state, rules, rng, p, passes);
        if (passes) log(state, `${p.name} qua Xuất phát nhờ Tu Tá Chi Nam: +${reward} linh thạch${startCards.length ? `, nhận thức thần ${startCards.join(', ')}` : ''}.`, p.id);
      }
      settle(state);
      break;
    case 'resolveTile':
      // "Tiếp tục": nếu ô đã tự xử lý xong (TURN_MANAGE) thì là no-op vô hại.
      if (state.phase === 'OPTIONAL_ENCOUNTER') {
        state.turnCtx.encounterDone = true; // bỏ qua gặp mặt
        doResolveTile(state, rng);
      } else if (state.phase !== 'TURN_MANAGE') {
        inTile();
        doResolveTile(state, rng);
      }
      break;
    case 'buyTerritory':
      inTile();
      doBuyTerritory(state, me(), a.discount ?? (a.useDiscount ? 'EVT04' : undefined));
      settle(state);
      break;
    case 'payToll':
      inTile();
      doPayToll(state, me());
      settle(state);
      break;
    case 'merchantBuy':
      inTile();
      doMerchantBuy(state, me(), a.offerIndex);
      settle(state);
      break;
    case 'monsterFight':
      inTile();
      doMonsterFight(state, me(), a.order);
      settle(state);
      break;
    case 'teleportTo':
      inTile();
      {
        const from = me().position;
        doTeleport(state, me(), a.territorySlot);
        leaveTile(state, me(), from);
      }
      enterTile(state, me(), rng, { viaEvent: true });
      break;
    case 'eventChoose':
      inTile();
      if (state.pending?.kind === 'eventPick') resolveEventPick(state, me(), rng, String(a.choice));
      else resolveEventChoice(state, me(), rng, a.choice);
      settle(state);
      break;
    case 'setTeam':
      inManage();
      doSetTeam(state, me(), a.order);
      isStuck(state, me()); // Lang Dạ Xoa Cơ vào đội xuất chiến -> thoát Khe Nứt ngay
      break;
    case 'setGarrison':
      inManage();
      doSetGarrison(state, me(), a.territorySlot, a.cardIds);
      break;
    case 'upgrade': {
      // Đợt 9: nâng cấp được ngay khi dừng ở lãnh địa của mình (hộp thoại ô), ở bước quản lý/gặp mặt,
      // hoặc lúc chờ gieo thêm (ra 1/6) — luôn phải đứng tại lãnh địa đó, tối đa 1 lần/lượt (doUpgrade kiểm tra).
      const offer = state.phase === 'TILE_ACTION' && state.pending?.kind === 'upgrade' && state.pending.territorySlot === a.territorySlot;
      const bonusWait = state.phase === 'WAIT_ROLL' && (state.turnCtx.bonusRolls ?? 0) > 0;
      if (!offer && !bonusWait && state.phase !== 'TURN_MANAGE' && state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Chỉ nâng cấp khi đang đứng tại lãnh địa của mình');
      doUpgrade(state, me(), a.territorySlot, a.discount ?? (a.useDiscount ? 'EVT04' : undefined));
      if (offer) state.pending = null;
      settle(state);
      break;
    }
    case 'declareWar':
      inTile();
      doDeclareWar(state, me());
      break;
    case 'captureTerritory':
      inTile();
      doCapture(state, me(), a.take);
      settle(state);
      break;
    case 'encounterSkip':
      if (state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Không có gặp mặt');
      state.turnCtx.encounterDone = true;
      break;
    case 'challenge':
      if (state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Không có gặp mặt');
      doChallenge(state, me(), a.targetId);
      break;
    case 'proposeTrade':
      if (state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Không có gặp mặt');
      doProposeTrade(state, me(), a.targetId, { giveCoins: a.giveCoins, giveCardIds: a.giveCardIds, wantCoins: a.wantCoins, wantCardIds: a.wantCardIds });
      break;
    case 'respondChallenge':
      doRespondChallenge(state, playerId, a.response);
      break;
    case 'lockLineup':
      doLockLineup(state, playerId, a.order, a.targets);
      break;
    case 'chooseRest':
      doChooseRest(state, playerId, a.cardId);
      break;
    case 'respondTrade':
      doRespondTrade(state, playerId, a.accept);
      break;
    case 'bossFight':
      if (state.phase !== 'TILE_ACTION') throw new GameError('BAD_PHASE', 'Không thể đánh Boss lúc này');
      doBossFight(state, a.bossInstanceId, a.order, rng, a.support ?? null);
      break;
    case 'endTurn':
      if (state.phase !== 'TURN_MANAGE' && state.phase !== 'OPTIONAL_ENCOUNTER') throw new GameError('BAD_PHASE', 'Chưa thể kết thúc lượt'); // kết thúc lượt = bỏ qua gặp mặt
      doEndTurn(state, rules, rng);
      break;
  }
  state.rngState = rng.state;
  settle(state);
  state.version = prev.version + 1;
  return state;
}

function newBoss(state: GameState, definitionId: string, tileIndex: number): BossInstance {
  return { bossInstanceId: `b${state.nextBossSeq++}`, definitionId, tileIndex, spawnedAtRound: state.tableRound, state: 'AVAILABLE' };
}

/** Thẻ đủ điều kiện đánh Boss: đợt 8b — xuất chiến HOẶC dự bị (đội Boss chọn tự do), không nghỉ/khóa; trấn thủ không dùng được. */
export function eligibleBossCards(p: PlayerState, state?: GameState) {
  return p.cards.filter((c) => (c.assignment.kind === 'active' || (BOSS_CONFIG.supportSlotEnabled && c.assignment.kind === 'reserve')) && c.restUntilTurn === null && (!state || isUsable(state, c)));
}

/** Dừng thật ở ô Boss, Boss còn sống, chưa battle, có ≥1 thẻ hợp lệ -> mở encounter (BOSS04 sinh bí mật ở đây). */
function maybeStartBossEncounter(state: GameState, p: PlayerState, tileIndex: number, rng: Rng) {
  state.bossEncounter = null;
  const boss = state.bosses.find((b) => b.tileIndex === tileIndex);
  if (!boss) return;
  if (boss.state !== 'AVAILABLE') {
    log(state, `Boss tại ô ${tileIndex} chưa hồi sinh (vòng ${boss.respawnAtRound}).`, p.id);
    return;
  }
  // Đợt 9b (Toàn): tới Boss là BẮT BUỘC đánh, kể cả khi lượt này đã giao tranh (vd. lần gieo thêm sau trận lãnh địa):
  // Boss không bị giới hạn số trận mỗi lượt. Chỉ không đánh khi không có thẻ nào dùng được.
  if (eligibleBossCards(p, state).length === 0) {
    log(state, `${p.name} tới Boss nhưng không có thức thần nào dùng được để giao chiến.`, p.id);
    return;
  }
  const tier = tierFor(state.tableRound);
  const enc = { encounterId: `e${state.nextBossSeq++}`, bossInstanceId: boss.bossInstanceId, playerId: p.id, tableRound: state.tableRound, tierId: tier.id } as NonNullable<GameState['bossEncounter']>;
  if (BOSS_BY_ID.get(boss.definitionId)!.effectKey === 'mirage_guard') {
    const d = BOSS_BY_ID.get(boss.definitionId)!.params;
    enc.hiddenMirage = { slot: rng.int(2) === 0 ? 0 : 2, amount: (d.extraPowerMin as number) + rng.int((d.extraPowerMax as number) - (d.extraPowerMin as number) + 1) };
  }
  state.bossEncounter = enc;
  log(state, `${p.name} gặp Boss ${BOSS_BY_ID.get(boss.definitionId)!.name} (${tier.id}). Bắt buộc giao chiến.`, p.id);
  startBossRaid(state, p, boss, rng);
}

/**
 * Đợt 9 (Toàn): có người tới Boss thì MỌI người chơi khác vào màn đánh Boss NGAY, CÙNG LÚC với người tới Boss
 * (không chờ lần lượt). Mỗi người tự xếp đội, gửi lúc nào xong thì trận của người đó được xử lý ngay; hết giờ thì
 * server tự xếp cho những ai chưa gửi. Mỗi người một ảo ảnh BOSS04 riêng. Boss chết nếu có ai thắng.
 */
function startBossRaid(state: GameState, p: PlayerState, boss: BossInstance, rng: Rng) {
  state.lastBossRaid = null;
  const def = BOSS_BY_ID.get(boss.definitionId)!;
  const queue: string[] = [];
  const start = state.turnOrder.indexOf(p.id);
  for (let k = 1; k < state.turnOrder.length; k++) {
    const other = player(state, state.turnOrder[(start + k) % state.turnOrder.length]);
    if (bossDefaultLineup(state, other).every((x) => x === null)) {
      log(state, `${other.name} bị ép đánh Boss nhưng không có thẻ xuất chiến hợp lệ.`, other.id);
      continue;
    }
    queue.push(other.id);
  }
  if (!queue.length) return;
  boss.state = 'IN_BATTLE';
  const mirages: Record<string, { slot: 0 | 2; amount: number } | null> = {};
  for (const id of queue) mirages[id] = rollMirage(def, rng);
  state.interrupt = { kind: 'bossRaid', bossInstanceId: boss.bossInstanceId, queue, anyWin: false, mirages };
  log(state, `Boss ${def.name}: ${queue.map((id) => player(state, id).name).join(', ')} bị ép đánh cùng lúc.`, p.id);
}

function pickRewardCard(state: GameState, rng: Rng) {
  const count = (id: string) => state.players.reduce((n, pl) => n + pl.cards.filter((c) => c.definitionId === id).length, 0);
  const valid = (rarity: string) => CARD_DEFINITIONS.filter((d) => d.rarity === rarity && count(d.id) < RULES.maxCopiesPerName[rarity as 'R']);
  for (const rarity of [RULES_BOSS_CARD_RARITY, BOSS_CONFIG.fallbackRarity]) {
    const pool = valid(rarity);
    if (pool.length) return pool[rng.int(pool.length)];
  }
  return null;
}
const RULES_BOSS_CARD_RARITY = 'SR';

const sideUnits = <T,>(u: (T | null)[]) => u;

/** Đội xuất chiến hiện tại theo slot (dùng cho người bị ép đánh Boss và mặc định khi hết giờ). */
export function bossDefaultLineup(state: GameState, p: PlayerState): (string | null)[] {
  const elig = eligibleBossCards(p, state);
  return [0, 1, 2].map((i) => elig.find((x) => x.assignment.kind === 'active' && x.assignment.slot === i)?.id ?? null);
}

/** Đợt 8: thẻ có thể đứng vị trí 4 (cùng vị trí giữa đấu Boss chính): như thẻ đánh Boss (xuất chiến/dự bị). */
export function eligibleBossSupport(p: PlayerState, state?: GameState) {
  if (!BOSS_CONFIG.supportSlotEnabled) return [];
  return eligibleBossCards(p, state);
}

/** Vị trí 4 mặc định (hết giờ / người bị ép / bot): thẻ mạnh nhất còn lại ngoài 3 vị trí, chỉ khi vị trí giữa có thẻ. */
export function bossDefaultSupport(state: GameState, p: PlayerState, order: (string | null)[]): string | null {
  if (!order[1]) return null;
  const pool = eligibleBossSupport(p, state)
    .filter((c) => !order.includes(c.id))
    .map((c) => ({ id: c.id, pw: CARD_BY_ID.get(c.definitionId)!.basePower }))
    .sort((a, b) => b.pw - a.pw || a.id.localeCompare(b.id));
  return pool[0]?.id ?? null;
}

function validateBossSquad(state: GameState, p: PlayerState, order: (string | null)[], support: string | null) {
  const ids = order.filter((x): x is string => x !== null);
  if (ids.length === 0) throw new GameError('EMPTY_SQUAD', 'Cần ít nhất 1 thẻ xuất chiến');
  if (new Set(ids).size !== ids.length) throw new GameError('BAD_SQUAD', 'Thẻ bị trùng');
  const elig = new Map(eligibleBossCards(p, state).map((c) => [c.id, c]));
  if (ids.some((id) => !elig.has(id))) throw new GameError('BAD_SQUAD', 'Thẻ không hợp lệ (nghỉ/trấn thủ/khóa)');
  if (support !== null) {
    if (!order[1]) throw new GameError('BAD_SQUAD', 'Vị trí 4 cần có thẻ ở vị trí giữa');
    if (ids.includes(support)) throw new GameError('BAD_SQUAD', 'Thẻ bị trùng');
    if (!eligibleBossSupport(p, state).some((c) => c.id === support)) throw new GameError('BAD_SQUAD', 'Thẻ vị trí 4 không hợp lệ (trấn thủ/nghỉ/khóa)');
  }
}

const rollMirage = (def: { effectKey: string; params: Record<string, unknown> }, rng: Rng) =>
  def.effectKey === 'mirage_guard' ? { slot: (rng.int(2) === 0 ? 0 : 2) as 0 | 2, amount: (def.params.extraPowerMin as number) + rng.int((def.params.extraPowerMax as number) - (def.params.extraPowerMin as number) + 1) } : null;

function finishBossRaid(state: GameState) {
  const it = state.interrupt;
  if (!it || it.kind !== 'bossRaid') return;
  const boss = state.bosses.find((b) => b.bossInstanceId === it.bossInstanceId);
  if (boss) {
    boss.state = it.anyWin ? 'DEFEATED_WAIT' : 'AVAILABLE';
    if (it.anyWin) boss.respawnAtRound = state.tableRound + 1;
  }
  state.interrupt = null;
  state.bossEncounter = null;
  state.phase = 'TILE_ACTION'; // settle(): còn người cùng ô thì gặp mặt, không thì TURN_MANAGE
}

/** Kết thúc đợt đánh Boss khi người tới Boss đã đánh và mọi người bị ép đã xong. */
function maybeFinishBossRaid(state: GameState) {
  const it = state.interrupt;
  if (it?.kind === 'bossRaid' && !it.queue.length && !state.bossEncounter) finishBossRaid(state);
}

/** Người bị ép đánh Boss tự xếp đội (đợt 8c); đợt 9: mọi người xếp cùng lúc, ai gửi trước xử lý trước. */
function doBossRaidFight(state: GameState, p: PlayerState, order: (string | null)[], support: string | null, rng: Rng) {
  const it = state.interrupt;
  if (!it || it.kind !== 'bossRaid' || !it.queue.includes(p.id)) throw new GameError('NOT_YOUR_TURN', 'Bạn không trong đợt đánh Boss này (hoặc đã đánh)');
  const boss = state.bosses.find((b) => b.bossInstanceId === it.bossInstanceId)!;
  validateBossSquad(state, p, order, support);
  const def = BOSS_BY_ID.get(boss.definitionId)!;
  log(state, `${p.name} bị ép đánh Boss ${def.name}.`, p.id);
  const r = fightBossCore(state, p, boss, order, rng, it.mirages[p.id] ?? null, support);
  (state.lastBossRaid ??= []).push(r.recap);
  if (r.res.overall === 'WIN') it.anyWin = true;
  it.queue = it.queue.filter((x) => x !== p.id);
  delete it.mirages[p.id];
  maybeFinishBossRaid(state);
}

function doBossFight(state: GameState, bossInstanceId: string, order: (string | null)[], rng: Rng, support: string | null = null) {
  const p = player(state, currentPlayerId(state)!);
  const enc = state.bossEncounter;
  if (!enc || enc.playerId !== p.id || enc.bossInstanceId !== bossInstanceId) throw new GameError('NO_ENCOUNTER', 'Không có Boss để đánh (có thể đã hồi sinh/đổi)');
  const boss = state.bosses.find((b) => b.bossInstanceId === bossInstanceId);
  const raid = state.interrupt?.kind === 'bossRaid' && state.interrupt.bossInstanceId === bossInstanceId ? state.interrupt : null;
  if (!boss || (boss.state !== 'AVAILABLE' && !(raid && boss.state === 'IN_BATTLE')) || boss.tileIndex !== p.position) throw new GameError('BOSS_UNAVAILABLE', 'Boss không còn khả dụng');
  validateBossSquad(state, p, order, support);

  markBattle(state);
  boss.state = 'IN_BATTLE';
  const first = fightBossCore(state, p, boss, order, rng, enc.hiddenMirage ?? null, support);
  const win = first.res.overall === 'WIN';
  state.bossEncounter = null;
  state.lastBossBattle = first.recap;
  if (raid) {
    // Những người bị ép đánh cùng lúc vẫn đang xếp đội: chờ họ xong mới chốt Boss.
    if (win) raid.anyWin = true;
    maybeFinishBossRaid(state);
    return;
  }
  boss.state = win ? 'DEFEATED_WAIT' : 'AVAILABLE';
  if (win) boss.respawnAtRound = state.tableRound + 1;
  state.phase = 'TILE_ACTION'; // như finishBossRaid
}

/** Một trận người-với-Boss (dùng cho người đánh chính và người bị ép). Không đổi trạng thái Boss/phase. */
function fightBossCore(state: GameState, p: PlayerState, boss: BossInstance, order: (string | null)[], rng: Rng, hiddenMirage: { slot: 0 | 2; amount: number } | null, supportId: string | null = null) {
  const def = BOSS_BY_ID.get(boss.definitionId)!;
  const tier = tierFor(state.tableRound);
  const guardSeed = { bossInstanceId: boss.bossInstanceId, round: state.tableRound };
  const elig = new Map(eligibleBossCards(p, state).map((c) => [c.id, c]));
  const slots = order.map((id) => {
    if (!id) return null;
    const c = elig.get(id)!;
    return { cardId: c.id, definitionId: c.definitionId, basePower: CARD_BY_ID.get(c.definitionId)!.basePower, runtimePowerBonus: runtimeOf(c) };
  }) as Parameters<typeof resolveBossBattle>[0]['slots'];
  const sc = supportId ? p.cards.find((c) => c.id === supportId) : undefined;
  const support = sc ? { cardId: sc.id, definitionId: sc.definitionId, basePower: CARD_BY_ID.get(sc.definitionId)!.basePower, runtimePowerBonus: runtimeOf(sc) } : null;
  // Kỹ năng thức thần phía người chơi: chạy resolver với đội Boss giả (không kỹ năng), chuyển thành ledger entry.
  const bu = bossUnits(tier, guardSeed);
  // Đợt 13: hộ vệ là thức thần -> lộ độ hiếm/hệ cho Cổ Độc Sư, Hà Đồng (không có kỹ năng). Boss chính không có hệ.
  const bossSide = { units: bu.map((u) => ({ cardId: `boss${u.slot}`, defId: u.guardCardId ?? '', key: '', base: u.basePower, runtime: 0, elements: (u.guardCardId ? CARD_BY_ID.get(u.guardCardId)?.elements ?? [] : []) as string[] })), role: 'PVE' as const, targets: {}, sealImmune: true };
  const playerSide = sideSetup(state, p, order, 'PVE', {});
  const sk = resolveSkills([{ ...playerSide, extra: undefined, extraAllyActivations: support ? 1 : 0 }, bossSide], { regionId: null, regionElement: null, disableGuardBonus: false, rand: saltedRand(state.rngState, `boss${boss.bossInstanceId}:${p.id}:${state.turnSerial}`) });
  const playerSkillEntries: LedgerEntry[] = sk.mods
    .filter((m) => m.side === 0 && (m.kind === 'SELF' || m.kind === 'ALLY_BUFF' || m.kind === 'ENEMY_DEBUFF') && !m.blocked)
    .map((m, i) => ({ id: `S${i}`, sourceSide: 'PLAYER' as const, sourceKind: 'SKILL' as const, sourceId: m.defId, sourceSlot: m.srcSlot, effectKey: m.effectKey, targetSide: (m.targetSide === 0 ? 'PLAYER' : 'BOSS') as 'PLAYER' | 'BOSS', targetSlot: m.targetSlot, amount: m.amount, stage: 'BASE_MODIFIERS' as const }));
  const tyMoc = sideUnits(playerSide.units);
  const lateEntries = (snap: { player: number[]; boss: number[] }): LedgerEntry[] => {
    const out: LedgerEntry[] = [];
    tyMoc.forEach((u, i) => {
      if (!u || u.key !== 'overflow_support' || sk.sealed[0][i]) return;
      if (snap.player[i] - snap.boss[i] < 3) return;
      for (const t of [i - 1, i + 1]) {
        if (t < 0 || t > 2 || !tyMoc[t]) continue;
        out.push({ id: `T${i}_${t}`, sourceSide: 'PLAYER', sourceKind: 'SKILL', sourceId: u.defId, sourceSlot: i, effectKey: 'overflow_support', targetSide: 'PLAYER', targetSlot: t, amount: 1, stage: 'PRELIMINARY_TRIGGER' });
      }
    });
    return out;
  };
  const lossDraw = hasLossDraw(state, p.id);
  const res = resolveBossBattle({ tier, guardSeed, bossDefinitionId: boss.definitionId, slots, support, rng, mirage: hiddenMirage, eventEntries: battleEventEntries(state, p.id, order.map((x) => x !== null)), playerSkillEntries, playerProtections: sk.protections.filter((x) => x.side === 0).map((x) => ({ sourceSlot: x.srcSlot, targetSlot: x.targetSlot })),
    playerCleanses: sk.cleanses.filter((x) => x.side === 0).map((x) => ({ sourceSlot: x.srcSlot, targetSlot: x.targetSlot })), lateEntries,
    lossDraw, reviveSrc: [0, 1, 2].filter((i) => playerSide.units[i]?.key === 'revive_ally' && !sk.sealed[0][i]),
    drawWinSrc: [0, 1, 2].filter((i) => playerSide.units[i]?.key === DRAW_WIN_KEY && !sk.sealed[0][i]),
    mirrorSrc: [0, 1, 2].filter((i) => playerSide.units[i]?.key === 'mirror_debuff' && !sk.sealed[0][i]), mirrorMax: RULES.skills.mirrorDebuffMax });
  // Bỉ Ngạn Hoa (đợt 23): thẻ bị khóa kỹ năng hiện ở đầu chuỗi xử lý.
  res.trace.steps.unshift(...lockSteps(playerSide, 0));
  consumeBattleStatuses(state, p.id, playerSide);

  let reward: NonNullable<GameState['lastBossBattle']>['reward'] = null;
  let restCardId: string | null = null;
  let lossCoins = 0;
  if (res.overall === 'LOSS' && BOSS_CONFIG.lossCoins > 0) lossCoins = debitAvailable(state, p.id, BOSS_CONFIG.lossCoins);
  if (res.overall === 'WIN') {
    const rewardCard = pickRewardCard(state, rng);
    const fallbackCoins = rewardCard ? 0 : BOSS_CONFIG.fallbackCoins;
    let rewardInst = null as string | null;
    if (rewardCard) {
      const inst = newCardInstance(state, rewardCard.id, p.id);
      p.cards.push(inst);
      fxCard(state, 'reward', rewardCard.id, p.id);
      rewardInst = rewardCard.id;
    }
    const coins = tier.coins + res.bonusCoins + fallbackCoins;
    credit(state, p.id, coins);
    p.achievementVP += RULES.gameEnd.bossWinVP;
    reward = { coins, baseCoins: tier.coins, bonusCoins: res.bonusCoins, fallbackCoins, vp: RULES.gameEnd.bossWinVP, cardDefinitionId: rewardInst, cardRarity: rewardCard?.rarity ?? null };
  } else if (res.overall === 'LOSS' && state.settings.restEnabled) {
    const lost = res.slots.find((s) => s.result === 'L' && s.playerCardId);
    if (lost) {
      const c = elig.get(lost.playerCardId!)!;
      c.restUntilTurn = p.turnCount + 1;
      restCardId = c.id;
    }
  }
  // Đợt 13: Khiêu Đệ +1 tích lũy khi thua Boss (nguồn bị ếch/phong ấn không phát).
  if (res.overall === 'LOSS') lossGrowth(state, p, order, (i) => i === res.frogSlot || sk.sealed[0][i]);
  // Đợt 14: Khiêu Ca — bản đủ điểm đã tham chiến dùng hết điểm; thua Boss thì mọi Khiêu Ca xuất chiến +1 điểm.
  consumeSong(state, p, order, (i) => i === res.frogSlot || sk.sealed[0][i]);
  consumePrime(state, p, order, (i) => i === res.frogSlot || sk.sealed[0][i]);
  if (res.overall === 'LOSS') songOnPveLoss(state);
  // Hậu chiến PvE: Anh Hoa (thắng) / Đào Hoa (thua); nguồn bị ếch không phát.
  const post = res.overall === 'DRAW' ? [] : pvePostBattle(state, p, order, res.overall === 'WIN', restCardId, (i) => i === res.frogSlot || sk.sealed[0][i]);
  const income = res.overall === 'WIN' ? victoryIncome(state, p, order, (i) => i === res.frogSlot || sk.sealed[0][i]) : null;
  if (income) post.push(income);
  logBattleDice(state, sk.battleDice, [p, null]);
  if (post.length) log(state, `${p.name}: ${post.join('; ')}.`, p.id);
  const recap = {
    battleId: `bb${state.nextBossSeq++}`,
    bossInstanceId: boss.bossInstanceId,
    bossDefinitionId: boss.definitionId,
    playerId: p.id,
    tableRound: state.tableRound,
    tierId: tier.id,
    slots: res.slots,
    overall: res.overall,
    frogSlot: res.frogSlot,
    blockedSupportSlot: res.blockedSupportSlot,
    extraSpiders: res.extraSpiders,
    mirage: res.mirage,
    trace: res.trace,
    reward,
    restCardId,
    lossCoins,
  };
  const label = { WIN: 'THẮNG', LOSS: 'THUA', DRAW: 'HÒA' }[res.overall];
  log(state, `${p.name} đánh ${def.name}: ${res.slots.map((s) => s.result).join('/')} → ${label}.${reward ? ` +${reward.coins} linh thạch, +${reward.vp} VP${reward.cardDefinitionId ? `, nhận thẻ ${CARD_BY_ID.get(reward.cardDefinitionId)!.displayName}` : ''}.` : ''}${lossCoins ? ` Mất ${lossCoins} linh thạch.` : ''}`, p.id);
  return { res, recap };
}

/** Đầu vòng bàn mới: Boss đã chết đến hạn hồi sinh; Boss mới khác cả hai Boss hiện có (trước hồi sinh) và nhau. */
function respawnBosses(state: GameState, rng: Rng) {
  const due = state.bosses.filter((b) => b.state === 'DEFEATED_WAIT' && (b.respawnAtRound ?? Infinity) <= state.tableRound).sort((a, b) => a.tileIndex - b.tileIndex);
  if (!due.length) return;
  const exclude = state.bosses.map((b) => b.definitionId);
  const picks = pickBossDefinitions(rng, due.length, exclude);
  due.forEach((old, i) => {
    const fresh = newBoss(state, picks[i], old.tileIndex);
    state.bosses[state.bosses.indexOf(old)] = fresh;
    log(state, `Boss ${BOSS_BY_ID.get(fresh.definitionId)!.name} xuất hiện tại ô ${fresh.tileIndex}.`);
  });
}

/** Hết giờ: server thực hiện hành động mặc định cho phase hiện tại. */
export function defaultActionForPhase(state: GameState): GameAction | null {
  switch (state.phase) {
    case 'WAIT_ROLL':
      return { type: 'roll' };
    case 'TILE_ACTION':
      return { type: 'resolveTile' };
    case 'OPTIONAL_ENCOUNTER':
      return state.pending ? { type: 'resolveTile' } : { type: 'encounterSkip' };
    case 'ROLL_MODIFIER':
      return { type: 'rollModify', kind: 'none' };
    case 'TURN_MANAGE':
      return { type: 'endTurn' };
    default:
      return null;
  }
}

/** Đợt 9: hành động mặc định (tự xếp đội) cho 1 người trong đợt đánh Boss cùng lúc (người tới Boss hoặc người bị ép). */
export function bossRaidDefault(state: GameState, pid: string): { playerId: string; action: GameAction } {
  const pl = player(state, pid);
  const order = bossDefaultLineup(state, pl);
  const support = bossDefaultSupport(state, pl, order);
  const enc = state.bossEncounter;
  if (enc && enc.playerId === pid) return { playerId: pid, action: { type: 'bossFight', bossInstanceId: enc.bossInstanceId, order, support } };
  return { playerId: pid, action: { type: 'bossRaidFight', order, support } };
}

/** Người cần hành động tiếp theo (interrupt trước, rồi người đang lượt). */
export function actorId(state: GameState): string | null {
  if (state.interrupt) return awaiting(state)[0] ?? null;
  return currentPlayerId(state);
}

/** Hành động mặc định khi hết giờ + số giây tối đa cho bước này. */
export function defaultTurnAction(state: GameState): { playerId: string; action: GameAction; seconds: number } | null {
  const it = state.interrupt;
  if (it) {
    const pid = awaiting(state)[0];
    if (!pid) return null;
    const seconds = interruptSeconds(state);
    switch (it.kind) {
      case 'challenge': return { playerId: pid, action: { type: 'respondChallenge', response: defaultChallengeResponse(state) }, seconds };
      case 'arrange': return { playerId: pid, action: { type: 'lockLineup', order: defaultLineup(state, pid) }, seconds };
      case 'rest': return { playerId: pid, action: { type: 'chooseRest', cardId: it.candidates[0] }, seconds };
      case 'trade': return { playerId: pid, action: { type: 'respondTrade', accept: false }, seconds };
      case 'bossRaid': return { ...bossRaidDefault(state, pid), seconds };
    }
  }
  const pid = currentPlayerId(state);
  const action = defaultActionForPhase(state);
  return pid && action ? { playerId: pid, action, seconds: RULES.maxActionSeconds } : null;
}

// Event EVT05 kích hoạt ô đích đúng một lần (không thưởng START).
eventHooks.enterTile = (state, p, rng) => enterTile(state, p, rng, { viaEvent: true });
eventHooks.forcedPvpTargets = (state, p) => {
  if (battleLimitReached(state) || usableActive(state, p).length === 0) return [];
  return state.players.filter((o) => o.id !== p.id && usableActive(state, o).length > 0 && !pairUsed(state, p.id, o.id)).sort((x, y) => x.seat - y.seat).map((o) => o.id);
};
eventHooks.startForcedPvp = (state, p, targetId) => startBattle(state, 'EVT18', p.id, targetId, null);

/**
 * Đợt 6: xử thua 1 người chơi (bấm "Thoát trận" hoặc mất kết nối quá hạn). Không qua kiểm tra lượt.
 * Tài sản: lãnh địa về trạng thái chưa có chủ (cấp 0), thức thần trả về kho chung, linh thạch/VP mất;
 * nợ giữa người này và người khác được xóa. Người bị loại ra khỏi thứ tự lượt và xếp cuối bảng.
 * Còn 1 người thì người đó thắng ngay.
 */
export function forfeitPlayer(prev: GameState, playerId: string, reason: 'leave' | 'disconnect', rules: Rules = RULES): GameState {
  if (prev.phase === 'GAME_OVER') return prev;
  const idx = prev.turnOrder.indexOf(playerId);
  const pi = prev.players.findIndex((x) => x.id === playerId);
  if (idx < 0 || pi < 0) return prev;
  const state = structuredClone(prev);
  const rng = new Rng(state.rngState);
  const p = state.players[pi];
  const wasCurrent = idx === state.currentTurnIndex;
  const wasGuest = state.guest?.playerId === p.id;
  log(state, reason === 'leave' ? `🏳️ ${p.name} thoát trận: bị xử thua, rời bàn cờ.` : `🏳️ ${p.name} mất kết nối quá lâu: bị xử thua, rời bàn cờ.`, p.id);
  for (const t of state.territories) if (t.ownerId === p.id) { t.ownerId = null; t.level = 0; }
  state.players.splice(pi, 1);
  for (const o of state.players) o.debts = o.debts.filter((d) => d.creditorId !== p.id);
  (state.out ??= []).push({ id: p.id, name: p.name, seat: p.seat, color: p.color, characterId: p.characterId, reason, round: state.tableRound });
  state.statuses = state.statuses.filter((s) => s.targetId !== p.id);
  state.winnerIds = state.winnerIds?.filter((x) => x !== p.id) ?? state.winnerIds;

  // Tương tác đang chờ có dính tới người này thì hủy (không tính kết quả).
  const it = state.interrupt;
  const involved = !!it && (
    (it.kind === 'challenge' && (it.challengerId === p.id || it.defenderId === p.id)) ||
    (it.kind === 'arrange' && (it.battle.attackerId === p.id || it.battle.defenderId === p.id)) ||
    (it.kind === 'trade' && (it.offer.proposerId === p.id || it.offer.targetId === p.id)) ||
    (it.kind === 'rest' && it.playerId === p.id));
  if (involved) {
    state.interrupt = null;
    state.turnCtx.encounterDone = true;
  }
  if (state.interrupt?.kind === 'bossRaid') {
    const br = state.interrupt;
    if (wasCurrent || wasGuest) finishBossRaid(state);
    else if (br.queue.includes(p.id)) {
      br.queue = br.queue.filter((x) => x !== p.id);
      delete br.mirages[p.id];
      maybeFinishBossRaid(state);
    }
  }
  const pend = state.pending;
  if (pend?.kind === 'capture' && !state.territories.find((t) => t.regionSlot === pend.territorySlot)?.ownerId) state.pending = null;
  if (pend?.kind === 'event' && pend.choose === 'PLAYER') {
    pend.options = pend.options.filter((o) => o !== p.id);
    if (!pend.options.length) state.pending = null;
  }
  if (state.bossEncounter?.playerId === p.id) state.bossEncounter = null;
  if (wasGuest) {
    // Người bị đẩy rời trận giữa chừng: bỏ ô của họ, trả lượt về cho người đẩy.
    state.pending = null;
    endGuest(state);
  }

  state.turnOrder.splice(idx, 1);
  if (state.turnOrder.length <= 1) {
    state.winnerIds = state.turnOrder.slice();
    state.phase = 'GAME_OVER';
    state.deadline = null;
    state.interrupt = null;
    log(state, `Kết thúc trận: chỉ còn ${state.players.map((x) => x.name).join(', ') || 'không ai'} trên bàn.`);
  } else if (wasCurrent) {
    state.interrupt = null;
    state.currentTurnIndex = idx - 1;
    doEndTurn(state, rules, rng);
  } else {
    if (idx < state.currentTurnIndex) state.currentTurnIndex -= 1;
    settle(state);
  }
  state.rngState = rng.state;
  state.version = prev.version + 1;
  return state;
}
