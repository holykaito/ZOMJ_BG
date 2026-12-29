import { z } from 'zod';

/** 11 hệ. Không có tương sinh / tương khắc (CLAUDE.md §1). */
export const ELEMENTS = ['Bách Tướng', 'Hỏa', 'Phong', 'Thủy', 'Mộc', 'Thổ', 'Kim', 'Lôi', 'Hàn', 'Ám', 'Quang'] as const;
export const ElementSchema = z.enum(ELEMENTS);
export type Element = z.infer<typeof ElementSchema>;

export const RARITIES = ['R', 'SR', 'SSR', 'SP'] as const;
export const RaritySchema = z.enum(RARITIES);
export type Rarity = z.infer<typeof RaritySchema>;

export const TILE_TYPES = ['start', 'summon', 'event', 'territory', 'monster', 'merchant', 'boss', 'teleport', 'fusion', 'vault', 'shrine', 'spring', 'exchange', 'rift'] as const;
export const TileTypeSchema = z.enum(TILE_TYPES);
export type TileType = z.infer<typeof TileTypeSchema>;

const rarityRecord = <T extends z.ZodTypeAny>(v: T) => z.object({ R: v, SR: v, SSR: v, SP: v });

export const RulesSchema = z.object({
  version: z.string(),
  status: z.string(),
  players: z.object({ min: z.number().int().min(2), max: z.number().int().max(8), default: z.number().int() }),
  board: z.object({
    tileCount: z.number().int(),
    regionsPerGame: z.number().int(),
    diceSides: z.number().int().min(2),
    /** Đợt 9 (Toàn): gieo ra các mặt này thì được gieo thêm 1 lần trong cùng lượt (sau khi xử lý ô). */
    bonusRollFaces: z.array(z.number().int()).default([]),
    /** Trần số lần gieo thêm mỗi lượt (chống chuỗi vô hạn). */
    maxBonusRollsPerTurn: z.number().int().nonnegative().default(0),
    tiles: z.array(z.object({ index: z.number().int(), type: TileTypeSchema, regionSlot: z.number().int().optional() })),
  }),
  starting: z.object({ coins: z.number().int().nonnegative(), distinctR: z.number().int(), passStartReward: z.number().int(), passStartRoundBonus: z.number().int().nonnegative(), passStartMaxBonus: z.number().int().nonnegative() }),
  combat: z.object({
    slots: z.number().int(),
    regionPowerBonus: z.number().int(),
    restEnabledDefault: z.boolean(),
    restPersonalTurns: z.number().int(),
    battleSelectionTimeoutSeconds: z.number().int(),
    animationMaxSeconds: z.number(),
    pvpDirectReward: z.number().int(),
    retreatFee: z.number().int(),
    declineFee: z.number().int().nonnegative(),
    /** Số trận tối đa mỗi lượt (không tính Boss); 0 = không giới hạn. */
    maxBattlesPerTurn: z.number().int().nonnegative(),
  }),
  gameEnd: z.object({ maxTableRounds: z.number().int(), targetVP: z.number().int(), smallTable: z.object({ maxPlayers: z.number().int(), targetVP: z.number().int() }), pvpWinVP: z.number().int(), bossWinVP: z.number().int() }),
  rarityWeights: rarityRecord(z.number().nonnegative()),
  rarityRoundBonus: z.object({ startRound: z.number().int(), maxRound: z.number().int(), perRound: z.object({ SR: z.number().nonnegative(), SSR: z.number().nonnegative() }) }),
  /** Các vòng đầu ra ít SSR: tới hết vòng `untilRound` thì tỉ lệ SSR nhân `scale` (xếp vòng tăng dần); sau mốc cuối giữ nguyên. */
  ssrEarlyScale: z.array(z.object({ untilRound: z.number().int().positive(), scale: z.number().positive().max(1) })),
  maxCopiesPerName: rarityRecord(z.number().int().nonnegative()),
  matchingRegionWeightMultiplier: z.number(),
  merchant: z.object({
    offerCount: z.number().int(),
    maxPurchasesPerVisit: z.number().int(),
    prices: z.object({ R: z.number().int(), SR: z.number().int(), SSR: z.number().int() }),
    sellRatio: z.number().min(0).max(1),
    minCardsAfterSell: z.number().int().nonnegative(),
  }),
  territory: z.object({
    purchasePrice: z.number().int(),
    capturePrice: z.number().int(),
    capturePriceByLevel: z.record(z.string(), z.number().int()),
    garrisonSlots: z.number().int(),
    upgradeCosts: z.record(z.string(), z.number().int()),
    tollByLevel: z.record(z.string(), z.number().int()),
    /** Đợt 33: VP sở hữu theo cấp (mỗi lần nâng cấp +2). */
    vpByLevel: z.record(z.string(), z.number().int().nonnegative()),
    ownVisitCoins: z.record(z.string(), z.number().int()),
    matchingGarrisonTollBonus: z.number(),
    maxTollMultiplier: z.number(),
    lossTollMultiplier: z.number(),
    /** Đợt 7: lãnh địa cấp >= giá trị này thua tuyên chiến thì hạ 1 cấp, không bị tiếp quản (0 = tắt). Đợt 33: 1, chỉ lãnh địa cấp 0 mới bị chiếm. */
    warLossDowngradeFromLevel: z.number().int().nonnegative().default(1),
  }),
  monster: z.object({ powers: z.array(z.number().int()), winCoins: z.number().int(), roundPowerBonus: z.array(z.object({ fromRound: z.number().int().positive(), bonus: z.number().int().nonnegative() })).default([]) }),
  roomModes: z.array(z.enum(['casual', 'challenge'])),
  defaultRoomMode: z.enum(['casual', 'challenge']),
  maxActionSeconds: z.number().int().positive(),
  /** Số liệu kỹ năng thức thần chỉnh theo yêu cầu chủ dự án (đợt 9, 2026-12-20). */
  skills: z
    .object({
      startIncomeCoins: z.number().int().nonnegative(),
      stepCoinChance: z.number().min(0).max(1),
      stepCoinAmount: z.number().int().nonnegative(),
      diceFaceCoinFaces: z.array(z.number().int().min(1)),
      diceFaceCoins: z.number().int().nonnegative(),
      judgePenalty: z.number().int().nonnegative(),
      allySkillGrowthMax: z.number().int().nonnegative(),
      markTileVpLoss: z.number().int().nonnegative(),
      /** Đợt 12: Thiết Thử giảm giá mua, Sơn Đồng giảm giá nâng cấp, phạm vi lá phong Quỷ Nữ Hồng Diệp. */
      purchaseDiscount: z.number().int().nonnegative().default(100),
      upgradeDiscount: z.number().int().nonnegative().default(100),
      mapleRange: z.number().int().min(1).default(3),
      /** Đợt 13: 10 thức thần mới (Cổ Lung Hỏa, Cổ Độc Sư, Lý Ngư Tinh, Hà Đồng, Khiêu Đệ, Thố Hoàn, Cửu Mệnh Miêu, Khiêu Muội, Độc Nhãn Tiểu Tăng, Hồ Điệp Tinh). */
      summonStepPlus: z.number().int().min(1).default(1),
      waterFoeGrowthMax: z.number().int().nonnegative().default(3),
      lossGrowthTotal: z.number().int().nonnegative().default(7),
      badEventDodgeChance: z.number().min(0).max(1).default(0.5),
      passStealCoins: z.number().int().nonnegative().default(25),
      passStopChance: z.number().min(0).max(1).default(0.3),
      mirrorDebuffMax: z.number().int().nonnegative().default(3),
      allyRetriggerChance: z.number().min(0).max(1).default(0.4),
      /** Đợt 29: Cổ Độc Sư giảm chiến lực mỗi đối thủ hệ Mộc. */
      woodWeakenAmount: z.number().int().nonnegative().default(2),
      /** Đợt 14 (Toàn): 10 thức thần SR mới (Yêu Hồ, Vạn Niên Trúc, Yên Yên La, Yêu Cầm Sư, Hải Phường Chủ, Hấp Huyết Cơ, Nhật Hòa Phường, Khiêu Ca, Khôi Lỗi Sư, Thực Mộng Mô). */
      foxChainChance: z.number().min(0).max(0.95).default(0.5),
      foxChainMaxPower: z.number().int().nonnegative().default(7),
      bambooGuardChance: z.number().min(0).max(1).default(0.3),
      bambooWoodBonusChance: z.number().min(0).max(1).default(0.1),
      bambooBoost: z.number().int().nonnegative().default(3),
      diceStepFaces: z.array(z.number().int().min(1)).default([2, 4]),
      diceStepPlus: z.number().int().min(1).default(1),
      pveBoost: z.number().int().nonnegative().default(2),
      poorPvpBoost: z.number().int().nonnegative().default(3),
      songChargeNeed: z.number().int().min(1).default(3),
      songBoost: z.number().int().nonnegative().default(3),
      puppetRange: z.number().int().min(1).default(3),
      dreamNullifyChance: z.number().min(0).max(1).default(0.7),
      /** Đợt 14b: 4 thức thần SSR (Ngọc Tảo Tiền, Lưỡng Diện Phật, Bì Sa Thiên Môn, Bất Tương Hồ Thiền). */
      dualityAmount: z.number().int().nonnegative().default(2),
      coinSealStep: z.number().int().min(1).default(200),
      coinSealNeed: z.number().int().min(1).default(3),
      coinSealVp: z.number().int().nonnegative().default(1),
      battleDiceFaces: z.array(z.number().int().min(1)).default([1, 6]),
      battleDiceWeaken: z.number().int().nonnegative().default(3),
      /** Đợt 37 (Toàn): Huy Dạ Cơ tối đa khi ít linh thạch nhất bàn; Truy Nguyệt Thần cộng chiến lực trận kế; Tọa Phu qua lãnh địa; Thanh Hành Đăng thắng trận; Nhất Mục Liên niêm phong; Ngọc Tảo Tiền cộng thêm ngoài phần chênh lệch; Yên Yên La trừ thẻ bị đổi chỗ trừ các hệ miễn. */
      stepCoinMaxChance: z.number().min(0).max(1).default(1),
      diceFaceBoost: z.number().int().nonnegative().default(2),
      territoryPassCoins: z.number().int().nonnegative().default(75),
      victoryIncomeCoins: z.number().int().nonnegative().default(50),
      sealFoeTurns: z.number().int().min(1).default(2),
      surplusBonus: z.number().int().nonnegative().default(2),
      foeSwapWeaken: z.number().int().nonnegative().default(1),
      foeSwapSafeElements: z.array(ElementSchema).default(['Quang', 'Hỏa']),
      /** Đợt 23: Bỉ Ngạn Hoa khóa kỹ năng từng thẻ ở trận kế; Hoa Điểu Quyển qua Suối Linh Tuyền. */
      markSkillLockChance: z.number().min(0).max(1).default(0.25),
      springPassBoost: z.number().int().nonnegative().default(2),
      /** Đợt 29: số ô Hoa Điểu Quyển hóa thành Suối Linh Tuyền mỗi lượt; Thanh Oa Từ Khí cộng trọng số độ hiếm ở Thương hội. */
      springBloomTiles: z.number().int().nonnegative().default(2),
      merchantRarityBonus: z.object({ SR: z.number().int().nonnegative(), SSR: z.number().int().nonnegative() }).default({ SR: 15, SSR: 10 }),
    })
    .default({ startIncomeCoins: 100, stepCoinChance: 0.25, stepCoinMaxChance: 1, stepCoinAmount: 30, diceFaceCoinFaces: [1, 6], diceFaceCoins: 100, diceFaceBoost: 2, territoryPassCoins: 75, victoryIncomeCoins: 50, sealFoeTurns: 2, surplusBonus: 2, foeSwapWeaken: 1, foeSwapSafeElements: ['Quang', 'Hỏa'], judgePenalty: 3, allySkillGrowthMax: 3, markTileVpLoss: 1, purchaseDiscount: 100, upgradeDiscount: 100, mapleRange: 3,
      summonStepPlus: 1, waterFoeGrowthMax: 3, lossGrowthTotal: 7, badEventDodgeChance: 0.5, passStealCoins: 25, passStopChance: 0.3, mirrorDebuffMax: 3, allyRetriggerChance: 0.4, woodWeakenAmount: 2,
      foxChainChance: 0.5, foxChainMaxPower: 7, bambooGuardChance: 0.3, bambooWoodBonusChance: 0.1, bambooBoost: 3, diceStepFaces: [2, 4], diceStepPlus: 1, pveBoost: 2, poorPvpBoost: 3, songChargeNeed: 3, songBoost: 3, puppetRange: 3, dreamNullifyChance: 0.7,
      dualityAmount: 2, coinSealStep: 200, coinSealNeed: 3, coinSealVp: 1, battleDiceFaces: [1, 6], battleDiceWeaken: 3, markSkillLockChance: 0.25, springPassBoost: 2, springBloomTiles: 2, merchantRarityBonus: { SR: 15, SSR: 10 } }),
  /** Đợt 10 (Toàn): 6 ô mới — Điện Dung Hợp, Linh Khố, Thần Xã, Suối Linh Tuyền, Điện Hoán Linh, Khe Nứt Thời Không. */
  specialTiles: z
    .object({
      fusion: z.object({ inputCount: z.object({ R: z.number().int().min(2), SR: z.number().int().min(2) }), maxPerVisit: z.number().int().min(1) }),
      vault: z.object({ amounts: z.array(z.number().int().positive()).min(1), roundsToMature: z.number().int().min(1), interestRate: z.number().min(0), maxActiveDeposits: z.number().int().min(1) }),
      shrine: z.object({ weights: z.object({ coins: z.number().nonnegative(), card: z.number().nonnegative(), buff: z.number().nonnegative() }), coins: z.array(z.number().int().positive()).min(1), cardFallbackCoins: z.number().int().nonnegative() }),
      spring: z.object({ resetCooldowns: z.boolean(), cleanseStatuses: z.array(z.string()) }),
      exchange: z.object({ maxPerVisit: z.number().int().min(1) }),
      rift: z.object({ escapeFaces: z.array(z.number().int().min(1)).min(1), escapeCost: z.number().int().nonnegative(), maxStuckTurns: z.number().int().min(1) }),
    })
    .default({
      fusion: { inputCount: { R: 3, SR: 3 }, maxPerVisit: 1 },
      vault: { amounts: [100, 200, 300, 500, 700, 1000], roundsToMature: 2, interestRate: 0.3, maxActiveDeposits: 2 },
      shrine: { weights: { coins: 40, card: 30, buff: 30 }, coins: [60, 100, 150], cardFallbackCoins: 50 },
      spring: { resetCooldowns: true, cleanseStatuses: ['SKIP_MOVE', 'NEXT_BATTLE_EVENT_WEAKEN', 'NEXT_BATTLE_EVENT_CURSE', 'EVENT_CARD_LOCK', 'BLOCK_ROLL_SKILLS', 'BLOCK_TERRITORY_UPGRADE', 'PVP_BOUNTY'] },
      exchange: { maxPerVisit: 1 },
      rift: { escapeFaces: [1, 6], escapeCost: 150, maxStuckTurns: 3 },
    }),
});
export type Rules = z.infer<typeof RulesSchema>;

export const RegionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  element: ElementSchema,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  icon: z.string(),
  artBrief: z.string(),
  atlas: z.string(),
  panelIndex: z.number().int(),
  imagePath: z.string(),
});
export type Region = z.infer<typeof RegionSchema>;

export const CardDefinitionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  displayName: z.string().min(1),
  rarity: RaritySchema,
  elements: z.array(ElementSchema).min(1).max(2),
  basePower: z.number().int().nonnegative(),
  roles: z.array(z.string()),
  effectKey: z.string().min(1),
  effectText: z.string(),
  imageUrl: z.string().nullable(),
});
export type CardDefinition = z.infer<typeof CardDefinitionSchema>;

export const BossTierSchema = z.object({
  id: z.enum(['EARLY', 'MID', 'LATE']),
  startRound: z.number().int().min(1),
  bossBasePower: z.number().int(),
  guardBasePower: z.number().int(),
  guards: z.tuple([z.number().int().min(1).max(2), z.number().int().min(1).max(2)]),
  coins: z.number().int(),
});
export const BossDefinitionSchema = z.object({
  id: z.string().regex(/^BOSS0[1-7]$/),
  name: z.string(),
  element: ElementSchema,
  guardName: z.string(),
  effectKey: z.string(),
  traitName: z.string(),
  description: z.string(),
  /** Đợt 23: thẻ có ít nhất 1 trong các hệ này +favoredBonus chiến lực khi đánh Boss. */
  favoredElements: z.array(ElementSchema).min(1),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
});
export const BossConfigSchema = z.object({
  bossSystemVersion: z.number().int(),
  tileIndices: z.array(z.number().int()).min(1),
  tiers: z.array(BossTierSchema).min(1),
  extraGuardPower: z.number().int(),
  guardRarityByTier: z.record(z.enum(['EARLY', 'MID', 'LATE']), RaritySchema),
  fallbackRarity: RaritySchema,
  fallbackCoins: z.number().int(),
  /** Đợt 7b: thua Boss mất tối đa chừng này linh thạch (không nợ). */
  lossCoins: z.number().int().min(0),
  /** Đợt 8: cho phép thẻ hỗ trợ (vị trí thứ 4, lấy từ dự bị) đứng cùng thẻ ở vị trí giữa đối đầu Boss chính. */
  supportSlotEnabled: z.boolean(),
  /** Đợt 8: debuff từ nội tại Boss không đưa chiến lực một thẻ xuống dưới mức này (thẻ vốn đã thấp hơn thì giữ nguyên). */
  bossDebuffFloor: z.number().int().min(0),
  /** Đợt 23: điểm cộng cho thẻ thuộc hệ được Boss ưu ái (mỗi thẻ 1 lần dù trùng cả hai hệ). */
  favoredBonus: z.number().int().min(0),
  bonusCorePlusOneGuard: z.number().int(),
  bonusSweep: z.number().int(),
  minWinningSlots: z.number().int(),
  bossSelectionTimeoutSeconds: z.number().int(),
  respawnPolicy: z.literal('NEXT_TABLE_ROUND'),
  bosses: z.array(BossDefinitionSchema).length(7),
});
export type BossTier = z.infer<typeof BossTierSchema>;
export type BossDefinition = z.infer<typeof BossDefinitionSchema>;
export type BossConfig = z.infer<typeof BossConfigSchema>;

export const EVENT_CATEGORIES = ['BENEFICIAL', 'NEGATIVE', 'INTERACTION', 'GLOBAL'] as const;
export const EventDefinitionSchema = z.object({
  id: z.string().regex(/^EVT\d{2}$/),
  category: z.enum(EVENT_CATEGORIES),
  name: z.string(),
  effectKey: z.string(),
  targetType: z.enum(['SELF', 'OPPONENT', 'OPPONENT_TERRITORY', 'ALL', 'VP_GROUP']),
  duration: z.enum(['INSTANT', 'UNTIL_USE', 'NEXT_BATTLE', 'NEXT_OWN_TURN', 'TWO_OWN_TURNS', 'ONE_TABLE_CYCLE', 'NOW_THROUGH_NEXT_OWN_TURN', 'TWO_TABLE_CYCLES']),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
  description: z.string(),
  /** implemented | partial (hiệu lực đầy đủ khi có battle PvP/kỹ năng) | disabled (không vào bộ bài). */
  status: z.enum(['implemented', 'partial', 'disabled']),
});
export const EventConfigSchema = z.object({ eventDeckVersion: z.number().int(), events: z.array(EventDefinitionSchema).length(35) });
export type EventDefinition = z.infer<typeof EventDefinitionSchema>;
