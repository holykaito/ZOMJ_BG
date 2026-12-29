import type { Element, Rarity, TileType } from './schemas';
import type { BattleTrace } from './trace';
import type { BossBattleRecapPublic, BossEncounterState, BossInstance, BossTierId } from './boss';

export type RoomMode = 'casual' | 'challenge';

/** Thứ tự trạng thái theo CLAUDE.md §5. */
/** Vì sao không thách đấu được người cùng ô (vẫn giao dịch được). */
export type EncounterBlock = 'BATTLE_USED' | 'CEASEFIRE' | 'PAIR_USED' | 'NO_CARDS' | 'FOE_NO_CARDS';
export type Phase =
  | 'LOBBY'
  | 'STARTING'
  | 'TURN_PREP'
  | 'WAIT_ROLL'
  | 'ROLL_MODIFIER'
  | 'MOVING'
  | 'TILE_ACTION'
  | 'OPTIONAL_ENCOUNTER'
  | 'TURN_MANAGE'
  | 'END_TURN'
  | 'ROUND_END'
  | 'GAME_OVER';

export interface Tile {
  index: number;
  type: TileType;
  /** Chỉ với ô lãnh địa: vị trí 0..3 trong 4 vùng của trận. */
  regionSlot?: number;
  /** Đợt 29: ô đang tạm là Suối Linh Tuyền do Hoa Điểu Quyển của `ownerId`, chỉ trong lượt người đó; `was` = loại ô gốc. */
  bloom?: { ownerId: string; was: TileType };
}

export type CardAssignment =
  | { kind: 'reserve' }
  | { kind: 'active'; slot: number }
  | { kind: 'garrison'; territorySlot: number; slot: number };

export interface CardInstance {
  id: string;
  definitionId: string;
  ownerId: string;
  assignment: CardAssignment;
  /** Thẻ nghỉ đến hết lượt cá nhân này của owner (null = không nghỉ). */
  restUntilTurn: number | null;
  /** Điểm tích lũy runtime của instance (Tửu Thôn Đồng Tử), tối đa +3. */
  runtimePowerBonus?: number;
  /** effectKey -> turnCount sớm nhất được dùng lại. */
  cooldowns: Record<string, number>;
  /** Đợt 14: điểm tích của Khiêu Ca (0..songChargeNeed). */
  songCharge?: number;
  /** Đợt 14b: Bì Sa Thiên Môn — linh thạch đã nhận chưa đủ 1 ấn ký, và số ấn ký. */
  sealProgress?: number;
  seals?: number;
  /** Hoa Điểu Quyển (đợt 23) / Truy Nguyệt Thần (đợt 37) đã được nạp, chờ trận kế tiếp. */
  primed?: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  seat: number;
  color: string;
  characterId: string | null;
  position: number;
  coins: number;
  achievementVP: number;
  turnCount: number;
  cards: CardInstance[];
  /** Nợ phí bắt buộc chưa trả (chủ nợ nhận lại khi người này có thu nhập). */
  debts: { creditorId: string; amount: number }[];
  /** Đợt 10: đang kẹt ở Khe Nứt Thời Không (failedRolls = số lượt đã gieo trượt); null/undefined = tự do. */
  rift?: { failedRolls: number } | null;
  /** Đợt 10: các khoản gửi Linh Khố đang chờ đáo hạn. */
  vault?: VaultDeposit[];
}

/** Khoản gửi Linh Khố: trả `payout` linh thạch ở đầu lượt cá nhân đầu tiên khi vòng bàn >= maturesAtRound. */
export interface VaultDeposit {
  amount: number;
  payout: number;
  depositedRound: number;
  maturesAtRound: number;
}

export interface OutPlayer {
  id: string;
  name: string;
  seat: number;
  color: string;
  characterId: string | null;
  reason: 'leave' | 'disconnect';
  /** Vòng bàn khi rời trận. */
  round: number;
}

export interface TerritoryState {
  regionSlot: number;
  regionId: string;
  tileIndex: number;
  ownerId: string | null;
  /** 0 = chưa có chủ, hoặc có chủ nhưng đã bị phá (đợt 33: không phí, không VP, thua thêm trận nữa là bị chiếm). */
  level: number;
  /** Đợt 33: turnSerial của lượt mua/tiếp quản; trong lượt đó không nâng cấp được. */
  acquiredTurn?: number;
  /** Đợt 12 — Nhất Mục Liên: lá chắn cho lần phòng thủ thất bại kế tiếp (chỉ hiệu lực khi ownerId === chủ hiện tại). */
  shield?: TerritoryShield | null;
}

export interface TerritoryShield {
  ownerId: string;
  cardId: string;
  definitionId: string;
}

export interface LogEntry {
  seq: number;
  round: number;
  text: string;
  playerId?: string;
  /** Đợt 23: chỉ `playerId` được thấy (Linh Khố). */
  secret?: boolean;
}

export interface RoomSettings {
  maxPlayers: number;
  mode: RoomMode;
  restEnabled: boolean;
  /** Host chọn thủ công 4 vùng (custom room); null = ngẫu nhiên. */
  manualRegionIds: string[] | null;
}

export interface LastRoll {
  playerId: string;
  value: number;
  from: number;
  to: number;
  passedStart: boolean;
  rollId: number;
  /** Đợt 10: gieo để thoát Khe Nứt Thời Không nhưng trượt (không di chuyển). */
  stuck?: boolean;
  /** Đợt 12 — Quỷ Nữ Hồng Diệp: bị lá phong chặn lại tại `to` (chủ dấu). */
  mapleBy?: string;
  /** Đợt 13: bị Khiêu Muội của người này giữ lại. */
  trapBy?: string;
}

export interface RecentEvent {
  eventId: string;
  playerId: string;
  note: string;
  serial: number;
  round: number;
}

export interface GameState {
  version: number;
  phase: Phase;
  settings: RoomSettings;
  /** Trạng thái RNG — bí mật, chỉ server giữ. */
  rngState: number;
  regionIds: string[];
  tiles: Tile[];
  territories: TerritoryState[];
  players: PlayerState[];
  /** Người đã bỏ cuộc/mất kết nối quá lâu: rời bàn, xếp cuối bảng (đợt 6). */
  out?: OutPlayer[];
  /** Thứ tự lượt (playerId theo seat). */
  turnOrder: string[];
  currentTurnIndex: number;
  tableRound: number;
  lastRoll: LastRoll | null;
  /** Hạn (epoch ms) của hành động hiện tại; server đặt. */
  deadline: number | null;
  log: LogEntry[];
  logSeq: number;
  winnerIds: string[] | null;
  nextCardSeq: number;
  /** 2 Boss tại 2 ô Boss (BOSS_SYSTEM_7). */
  bosses: BossInstance[];
  /** Lần tiếp cận Boss đang chờ quyết định (private: có hiddenMirage). */
  bossEncounter: BossEncounterState | null;
  /** Đã có giao tranh trong lượt này (giới hạn số trận: xem battleLimitReached, rules.combat.maxBattlesPerTurn). */
  battleUsed: boolean;
  lastBossBattle: BossBattleRecapPublic | null;
  /** Những người bị ép đánh cùng Boss trong lần đánh gần nhất (ô Boss kéo mọi người vào). */
  lastBossRaid: BossBattleRecapPublic[] | null;
  nextBossSeq: number;
  turnSerial: number;
  eventDeck: EventDeckState;
  statuses: EventStatus[];
  /** Một tương tác ô đang chờ người đang lượt (mua, phí, thương hội, sự kiện cần chọn...). */
  pending: PendingAction | null;
  turnCtx: TurnContext;
  lastEvent: { eventId: string; playerId: string; note: string; serial: number } | null;
  /** Đợt 21: lần đặt chân tới ô gần nhất (gieo, dịch chuyển, sự kiện) — chỉ để client hiện popup "đến ô" trước khi chiếu kết quả ô. */
  landing?: { serial: number; playerId: string; tile: number };
  /** Đợt 22: lần có chủ mới gần nhất của một lãnh địa (mua / tiếp quản) — công khai, chỉ để trình diễn. */
  claim?: { serial: number; playerId: string; regionSlot: number; kind: 'buy' | 'capture'; price: number };
  /** Đợt 8: các lá sự kiện gần nhất (công khai, chỉ hiển thị); optional để snapshot cũ vẫn nạp được. */
  recentEvents?: RecentEvent[];
  cardFx: CardFxEntry[];
  cardFxSeq: number;
  /** Tương tác ngoài lượt đang chặn game (thách đấu, sắp xếp đội, chọn thẻ nghỉ, giao dịch). */
  interrupt: Interrupt | null;
  /** Cặp đã giao tranh trực tiếp: "round:idA|idB". */
  pairLog: string[];
  lastPvpBattle: PvpRecap | null;
  lastMonsterBattle: MonsterRecap | null;
  nextBattleSeq: number;
  /** Sau khi gieo, chờ chọn modifier xúc xắc (ROLL_MODIFIER). */
  rollCtx: { value: number; options: DiceOption[] } | null;
  /** Bỉ Ngạn Hoa (đợt 9): ô đánh dấu; optional để snapshot cũ vẫn nạp được. */
  tileMarks?: TileMark[];
  /** Quỷ Nữ Hồng Diệp (đợt 12): ô có lá phong (đối thủ đầu tiên đi qua phải dừng). */
  mapleMarks?: TileMark[];
  /** Đợt 37: người vừa bị Khôi Lỗi Sư đẩy đang xử lý ô thay cho người đang lượt (`by`); xong thì khôi phục `resume`. */
  guest?: GuestTurn;
}

export interface GuestTurn {
  playerId: string;
  by: string;
  resume: { phase: Phase; turnCtx: TurnContext };
}

export interface DiceOption {
  cardId: string;
  /** flip = Giác (đổi sang mặt đối diện). */
  kind: 'delta' | 'reroll' | 'flip';
  delta: number;
}

export type BattleSource = 'ENCOUNTER' | 'WAR' | 'EVT18';

export interface BattleSetup {
  battleId: string;
  source: BattleSource;
  attackerId: string;
  defenderId: string;
  territorySlot: number | null;
  /** playerId -> 3 slot cardId|null (bí mật tới khi lật). */
  lineups: Record<string, (string | null)[]>;
  /** playerId -> thẻ hợp lệ được phép xếp (khóa từ lúc thách đấu). */
  pools: Record<string, string[]>;
  locked: string[];
  /** playerId -> cardId -> slot mục tiêu kỹ năng (bí mật). */
  targets: Record<string, Record<string, number>>;
  /** EVT33: thẻ trấn thủ vắng mặt (không tham chiến) ở trận phòng thủ này. */
  absentCardId?: string;
  /** Nhất Mục Liên (đợt 37): thẻ tấn công bị khóa, không ra trận. */
  sealedCardId?: string;
}

export interface TradeOffer {
  proposerId: string;
  targetId: string;
  giveCoins: number;
  giveCardIds: string[];
  wantCoins: number;
  wantCardIds: string[];
}

/** Dấu Bỉ Ngạn Hoa (đợt 11): ô chủ thẻ vừa rời; đối thủ tiến vào `tile` mất VP, dấu giữ nguyên. Tối đa 1 dấu/người. */
export interface TileMark {
  tile: number;
  ownerId: string;
  cardId: string;
  definitionId: string;
}

export type Interrupt =
  | { kind: 'challenge'; challengerId: string; defenderId: string }
  | { kind: 'arrange'; battle: BattleSetup }
  | { kind: 'rest'; playerId: string; candidates: string[]; reviverIds: string[] }
  | { kind: 'trade'; offer: TradeOffer }
  /** Đợt 9: queue = những người bị ép CHƯA đánh (cùng lúc, không theo thứ tự); mirages = ảo ảnh BOSS04 riêng từng người. */
  | { kind: 'bossRaid'; bossInstanceId: string; queue: string[]; anyWin: boolean; mirages: Record<string, { slot: 0 | 2; amount: number } | null> };

export interface PvpSlotRecap {
  attackerCard: { definitionId: string; base: number; mods: { label: string; amount: number }[]; final: number; sealed?: boolean } | null;
  defenderCard: { definitionId: string; base: number; mods: { label: string; amount: number }[]; final: number; sealed?: boolean } | null;
  result: 'A' | 'D' | 'T';
  /** Vị trí thua được cứu thành hòa: phía nào, bởi Đào Hoa Yêu hay sự kiện EVT07. */
  saved?: { side: 'A' | 'D'; by: 'revive' | 'event' };
  /** Đợt 12 — Thiên Chiếu: vị trí hòa chiến lực được tính thắng cho phía này. */
  lightWin?: 'A' | 'D';
}

export interface PvpRecap {
  /** Chuỗi xử lý hiệu ứng/chiến lực để trình diễn (không ảnh hưởng kết quả). */
  trace?: BattleTrace;
  battleId: string;
  source: BattleSource;
  attackerId: string;
  defenderId: string;
  territorySlot: number | null;
  tableRound: number;
  slots: PvpSlotRecap[];
  attackerWins: number;
  defenderWins: number;
  outcome: 'ATTACKER' | 'DEFENDER' | 'DRAW';
  coinsMoved: number;
  vp: number;
  tollPaid: number;
  tollDebt: number;
  autoWin: boolean;
  /** Đợt 7: lãnh địa đã nâng cấp bị hạ cấp thay vì cho tiếp quản (from -> to). */
  downgraded?: { from: number; to: number };
  /** Đợt 12: lãnh địa thua nhưng được lá chắn Nhất Mục Liên giữ nguyên (không bị chiếm/hạ cấp). */
  shielded?: boolean;
  /** Đợt 29: Nhật Hòa Phường của bên thua 1-2: lãnh địa giữ nguyên, hoặc (PvP trực tiếp) người thắng không được cộng VP. */
  closeKept?: boolean;
  /** EVT33 Hộ Vệ Ly Tán: definition của thẻ trấn thủ vắng mặt (tính là ô trống). */
  absentDefinitionId?: string;
  /** Nhất Mục Liên (đợt 37): thẻ tấn công bị khóa (tính là ô trống). */
  sealedDefinitionId?: string;
  /** EVT32 Bách Quỷ Truy Nã: tiền thưởng truy nã người thắng nhận thêm. */
  bounty?: number;
  /** Đợt 14b: Yên Yên La hoán đổi 2 vị trí của phe kia (side = phe BỊ đổi). */
  swaps?: { side: 'A' | 'D'; slots: [number, number] }[];
}

export interface CardFxEntry {
  seq: number;
  kind: 'summon' | 'steal' | 'trade' | 'buy' | 'reward';
  definitionId: string;
  toId: string;
  fromId: string | null;
}

/** Kết quả trận Yêu quái, công khai cho mọi người xem. */
export interface MonsterRecap {
  battleId: string;
  playerId: string;
  powers: number[];
  monsterCardIds: string[];
  slots: { definitionId: string | null; base: number; final: number; monsterFinal: number; result: 'W' | 'L' | 'T'; saved?: 'revive' | 'event'; lightWin?: boolean }[];
  wins: number;
  losses: number;
  outcome: 'WIN' | 'LOSS' | 'DRAW';
  coins: number;
  restCardId: string | null;
  trace: BattleTrace;
}

export interface EventDeckState {
  drawPile: string[];
  discardPile: string[];
  /** Phiên bản bộ bài lúc tạo trận (3 = 35 lá). Trận cũ (không có trường này) giữ nguyên bộ 25 lá đã xáo. */
  version?: number;
}

export type EventStatusKey =
  | 'WAIVE_TOLL' | 'TERRITORY_DISCOUNT' | 'NEXT_BATTLE_EVENT_BUFF' | 'NEXT_BATTLE_EVENT_WEAKEN' | 'NEXT_BATTLE_EVENT_CURSE' | 'NEXT_BATTLE_LOSS_DRAW'
  // Đợt 23: đã giẫm dấu Bỉ Ngạn Hoa (không phải lá sự kiện)
  | 'NEXT_BATTLE_SKILL_LOCK'
  | 'SKIP_MOVE' | 'EVENT_CARD_LOCK' | 'BLOCK_TERRITORY_TOLL' | 'DISABLE_REGION_BONUS' | 'MERCHANT_DISCOUNT' | 'DISABLE_GUARD_COMBAT_BONUS'
  // EVENT_SYSTEM_35 (EVT26–EVT35)
  | 'FUSION_REDUCED_MATERIALS' | 'VAULT_NEXT_RATE' | 'BLOCK_ROLL_SKILLS' | 'BLOCK_TERRITORY_UPGRADE' | 'PVP_BOUNTY'
  | 'NEXT_GARRISON_SUPPRESSION' | 'BLOCK_DIRECT_PVP' | 'SUMMON_EXTRA_CHOICE';

/** Loại lựa chọn của lá sự kiện: ELEMENT (EVT27), SWAP = "đối thủ:thẻ của mình" (EVT31). */
export type EventChoiceKind = 'PLAYER' | 'TERRITORY' | 'STEPS' | 'ELEMENT' | 'SWAP';

export interface EventStatus {
  statusKey: EventStatusKey;
  sourceEventId: string;
  scope: 'PLAYER' | 'CARD' | 'TERRITORY' | 'GLOBAL';
  /** playerId | cardInstanceId | territorySlot (chuỗi) | 'GLOBAL'. */
  targetId: string;
  charges?: number;
  appliedTurnSerial: number;
  /** Hết hạn ngay TRƯỚC khi bắt đầu lượt có turnSerial này. */
  expiresBeforeTurnSerial?: number;
  /** Hết sau khi owner kết thúc lượt cá nhân thứ N. */
  expiresAfterOwnTurn?: number;
  /** Chỉ có hiệu lực ở đúng lượt cá nhân thứ N của owner. */
  startsOnOwnTurn?: number;
  /** Mức của hiệu ứng, chốt lúc đặt: chiến lực mỗi thẻ (EVT06/EVT10/EVT15/Thần Xã) hoặc tiền truy nã (EVT32). */
  amount?: number;
  /** EVT33: chủ lãnh địa lúc đặt hiệu ứng (đổi chủ -> hiệu ứng mất). */
  ownerId?: string;
}

export interface TurnContext {
  /** Đợt 32: số trận đã đánh trong lượt (kể cả Boss); optional cho snapshot cũ. */
  battles?: number;
  upgradeUsed: boolean;
  skipMove: boolean;
  /** Đã dùng 1 modifier xúc xắc trong lượt. */
  diceModUsed: boolean;
  stealUsed: string[];
  stolenFrom: string[];
  postMoveUsed: boolean;
  encounterDone: boolean;
  /** Đợt 32: người đã thách đấu/giao dịch ở lần gặp mặt này (mỗi người 1 lần, vẫn gặp được những người còn lại). */
  met?: string[];
  /** Đợt 9: số lần đã gieo thêm (ra 1/6) trong lượt; optional cho snapshot cũ. */
  bonusRolls?: number;
  /** Đợt 9: lần gieo vừa rồi ra mặt thưởng -> sau khi xử lý ô quay lại WAIT_ROLL. */
  bonusPending?: boolean;
  /** Đã bị dịch chuyển trong lượt (đợt 24: không còn chặn gặp mặt, chỉ để ghi nhận). */
  displaced: boolean;
}

export type PendingAction =
  | { kind: 'monster'; powers: number[]; cardIds: string[] }
  | { kind: 'merchant'; offers: string[]; refreshed: boolean; bought: boolean; boughtCount?: number }
  | { kind: 'upgrade'; territorySlot: number }
  | { kind: 'buy'; territorySlot: number }
  | { kind: 'toll'; territorySlot: number }
  | { kind: 'capture'; territorySlot: number }
  | { kind: 'eventPick'; options: string[] }
  | { kind: 'summonPick'; options: string[] }
  | { kind: 'postMove' }
  | { kind: 'teleport' }
  /** Đợt 10: ô mới. used = số lần đã thực hiện trong lần ghé này. */
  | { kind: 'fusion'; used: number }
  | { kind: 'exchange'; used: number }
  | { kind: 'vault' }
  | { kind: 'event'; eventId: string; choose: EventChoiceKind; options: (string | number)[] };

export interface CardView {
  id: string;
  definitionId: string;
  assignment: CardAssignment;
  restUntilTurn: number | null;
  /** Số lượt (của chủ thẻ) còn phải nghỉ; chỉ để hiển thị. */
  restTurns?: number | null;
  /** Đợt 13: chiến lực tích lũy của instance (Tửu Thôn tối đa +3, Khiêu Đệ tới tổng lossGrowthTotal); chỉ để hiển thị. */
  runtimeBonus?: number;
  /** Đợt 14: điểm tích Khiêu Ca; chỉ để hiển thị. */
  songCharge?: number;
  /** Ấn ký Bì Sa Thiên Môn / thẻ đã được nạp cho trận kế; chỉ để hiển thị. */
  seals?: number;
  primed?: boolean;
}

/** Thông tin public của người chơi; thẻ của đối thủ chỉ hiện số lượng. */
export interface PlayerPublicView {
  id: string;
  name: string;
  seat: number;
  color: string;
  characterId: string | null;
  position: number;
  coins: number;
  achievementVP: number;
  ownershipVP: number;
  totalVP: number;
  turnCount: number;
  cardCount: number;
  /** Đợt 7b: thẻ trấn thủ chỉ gửi cho chính chủ (người khác nhận mảng rỗng). */
  garrison: CardView[];
  /** Vị trí trấn thủ có quân (công khai, không lộ thẻ). */
  garrisonSlots: { territorySlot: number; slot: number }[];
  online: boolean;
  debtTotal: number;
  /** Đợt 10: số lượt đã gieo trượt ở Khe Nứt (null = không kẹt). */
  riftFailed: number | null;
  /** Đợt 10: các khoản gửi Linh Khố (công khai). */
  /** Đợt 23: chỉ chính chủ nhận được; người khác luôn thấy []. */
  vault: VaultDeposit[];
}

export interface GameView {
  version: number;
  phase: Phase;
  settings: RoomSettings;
  regionIds: string[];
  tiles: Tile[];
  territories: TerritoryState[];
  players: PlayerPublicView[];
  outPlayers: OutPlayer[];
  turnOrder: string[];
  /** Người đang phải hành động trong lượt; khác chủ lượt khi có `guest`. */
  currentPlayerId: string | null;
  /** Đợt 37: người bị Khôi Lỗi Sư đẩy đang xử lý ô trong lượt của `by`. */
  guest: { playerId: string; by: string } | null;
  tableRound: number;
  maxTableRounds: number;
  lastRoll: LastRoll | null;
  deadline: number | null;
  log: LogEntry[];
  winnerIds: string[] | null;
  /** Thẻ của chính người xem (private). */
  myCards: CardView[];
  myId: string | null;
  bosses: BossView[];
  /** Công khai; BOSS04 chỉ lộ slot bị ẩn + dải 0–2, không lộ giá trị thật. */
  bossEncounter: BossEncounterView | null;
  lastBossBattle: BossBattleRecapPublic | null;
  /** Những người bị ép đánh cùng Boss trong lần đánh gần nhất (ô Boss kéo mọi người vào). */
  lastBossRaid: BossBattleRecapPublic[] | null;
  turnSerial: number;
  statuses: EventStatus[];
  eventDeckCounts: { draw: number; discard: number };
  pending: PendingActionView | null;
  lastEvent: GameState['lastEvent'];
  landing: GameState['landing'] | null;
  claim: GameState['claim'] | null;
  recentEvents: RecentEvent[];
  cardFx: CardFxEntry[];
  myDebts: { creditorId: string; amount: number }[];
  interrupt: InterruptView | null;
  encounter: { targets: { id: string; canChallenge: boolean; block?: EncounterBlock; reserve?: CardView[] }[] } | null;
  lastPvpBattle: PvpRecap | null;
  lastMonsterBattle: MonsterRecap | null;
  roll: { value: number; options: DiceOption[] } | null;
  /** Đợt 9: gieo thêm khi ra 1/6 (used = số lần đã gieo thêm; waiting = đang chờ lần gieo thêm). */
  bonusRoll?: { used: number; pending: boolean; waiting: boolean };
  /** Ô bị Bỉ Ngạn Hoa đánh dấu (công khai). */
  tileMarks: TileMark[];
  /** Ô có lá phong Quỷ Nữ Hồng Diệp (công khai). */
  mapleMarks: TileMark[];
  /** Kỹ năng bản đồ chủ động người xem dùng được ngay lúc này (chỉ người đang lượt). */
  mySkills?: { maple?: { cardId: string; tiles: number[] }; shield?: { cardId: string; slots: number[] }; puppet?: { cardId: string; targets: { id: string; tiles: [number, number] }[] } };
}

export interface InterruptView {
  kind: Interrupt['kind'];
  awaiting: string[];
  retreatFee?: number;
  challengerId?: string;
  defenderId?: string;
  source?: BattleSource;
  territorySlot?: number | null;
  attackerId?: string;
  locked?: string[];
  /** Riêng người xem. */
  myPool?: string[];
  myLineup?: (string | null)[];
  restPlayerId?: string;
  /** Hàng đợi người bị ép đánh Boss (đầu hàng = đang xếp đội). */
  bossRaidQueue?: string[];
  bossInstanceId?: string;
  restCandidates?: string[];
  /** Đợt 8: definitionId của thẻ trong giao dịch (cùng thứ tự với giveCardIds/wantCardIds) để hiện hình thẻ. */
  trade?: TradeOffer & { giveDefinitionIds?: string[]; wantDefinitionIds?: string[] };
}

export interface PendingActionView {
  kind: PendingAction['kind'];
  merchantOffers?: { definitionId: string; price: number }[];
  merchantRefreshed?: boolean;
  merchantBought?: boolean;
  /** Đợt 9: số thẻ đã mua trong lần ghé này. */
  merchantBoughtCount?: number;
  /** Đợt 9: hỏi nâng cấp khi về lãnh địa của mình. */
  upgradeQuote?: { level: number; price: number };
  captureQuote?: { price: number };
  pickOptions?: string[];
  /** Giá & nguồn giảm giá cho mua/nâng cấp. */
  discounts?: { source: string; price: number }[];
  canRefresh?: boolean;
  warAvailable?: boolean;
  territorySlot?: number;
  buyQuote?: { base: number; discounted: number | null };
  tollQuote?: { toll: number; blocked: boolean; waiveAvailable: boolean };
  eventId?: string;
  choose?: EventChoiceKind;
  options?: (string | number)[];
  teleportSlots?: number[];
  /** Đợt 10: Điện Dung Hợp — số thẻ cần cho mỗi độ hiếm. */
  fusionInputs?: { R: number; SR: number };
  /** Đợt 10: Linh Khố — các mức gửi hợp lệ, lợi tức, số vòng. */
  vaultQuote?: { amounts: number[]; interestRate: number; rounds: number; slotsLeft: number };
}

export interface BossView {
  bossInstanceId: string;
  definitionId: string;
  tileIndex: number;
  state: BossInstance['state'];
  respawnAtRound: number | null;
  tierId: BossTierId;
  /** Chiến lực gốc 3 slot [trái, chính, phải] và số hộ vệ mỗi cánh. */
  basePowers: [number, number, number];
  guardCounts: [number, number];
  /** Thức thần hộ vệ cánh trái/phải (độ hiếm theo độ khó). */
  guardCards: [string, string];
  coins: number;
}

export interface BossEncounterView {
  encounterId: string;
  bossInstanceId: string;
  playerId: string;
  tierId: BossTierId;
  maskedGuardSlot: 0 | 2 | null;
  /** Đợt 8c: người bị ép đánh cùng Boss (tự xếp đội, bắt buộc). */
  forced?: boolean;
}

export type { Element, Rarity, TileType };
