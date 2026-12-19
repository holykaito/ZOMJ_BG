import rulesJson from '../../../data/rules.json';
import regionsJson from '../../../data/regions.json';
import seedJson from '../../../data/shikigami.seed.json';
import { z } from 'zod';
import bossesJson from '../../../data/bosses.json';
import eventsJson from '../../../data/events.json';
import { BossConfigSchema, EventConfigSchema, CardDefinitionSchema, RegionSchema, RulesSchema, type CardDefinition, type Region, type Rules } from './schemas';

/**
 * Cấu hình chung. Mọi số liệu luật lấy từ data/rules.json (giá trị chơi thử),
 * không hardcode rải rác (CLAUDE.md §1).
 */
export const RULES: Rules = RulesSchema.parse(rulesJson);
export const REGIONS: Region[] = z.array(RegionSchema).parse(regionsJson);
export const CARD_DEFINITIONS: CardDefinition[] = z.array(CardDefinitionSchema).parse(seedJson);

/** Hệ thống 7 Boss V0.3 (thay Boss cố định cũ). VP thắng lấy từ RULES.gameEnd.bossWinVP (một nguồn duy nhất). */
export const BOSS_CONFIG = BossConfigSchema.parse(bossesJson);
export const BOSS_BY_ID: ReadonlyMap<string, import('./schemas').BossDefinition> = new Map(BOSS_CONFIG.bosses.map((b) => [b.id, b]));

/** 25 sự kiện V0.2 (EVENT_SYSTEM_25.md) thay bộ 12 lá cũ. */
export const EVENT_CONFIG = EventConfigSchema.parse(eventsJson);
export const EVENT_BY_ID: ReadonlyMap<string, import('./schemas').EventDefinition> = new Map(EVENT_CONFIG.events.map((e) => [e.id, e]));
/** Lá nào vào bộ bài: bỏ 'disabled' (chưa có handler thật) để không có lá "giả" (CLAUDE.md §10). */
export const ENABLED_EVENT_IDS: string[] = EVENT_CONFIG.events.filter((e) => e.status !== 'disabled').map((e) => e.id);

export const CARD_BY_ID: ReadonlyMap<string, CardDefinition> = new Map(CARD_DEFINITIONS.map((c) => [c.id, c]));
export const REGION_BY_ID: ReadonlyMap<string, Region> = new Map(REGIONS.map((r) => [r.id, r]));

/** Ảnh nền trung tính dùng khi thiếu ảnh vùng. */
export const NEUTRAL_REGION_IMAGE = 'assets/regions/neutral-road.webp';
export const PLACEHOLDER_SHIKIGAMI_IMAGE = 'assets/placeholders/shikigami.svg';
export const PLACEHOLDER_PAWN_IMAGE = 'assets/placeholders/pawn.svg';

/** Màu seat cho quân Âm Dương Sư (UI, không phải luật). */
export const SEAT_COLORS = ['#d9534f', '#3e8ed0', '#e0b13a', '#4caf7a', '#a067c9', '#e07b39', '#2fb5b0', '#d96fa6'] as const;
