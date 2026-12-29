import { CARD_DEFINITIONS, REGIONS, RULES } from './config';
import type { CardDefinition, Element, Region } from './schemas';
import type { Rng } from './rng';
import type { CardInstance, GameState } from './types';

export function newCardInstance(state: Pick<GameState, 'nextCardSeq'>, definitionId: string, ownerId: string): CardInstance {
  const id = `c${state.nextCardSeq++}`;
  return { id, definitionId, ownerId, assignment: { kind: 'reserve' }, restUntilTurn: null, runtimePowerBonus: 0, cooldowns: {} };
}

/**
 * Tay bài khởi đầu: `distinctR` thẻ R ngẫu nhiên khác tên nếu khả thi
 * (CLAUDE.md §5). Nếu seed không đủ R khác tên thì cho phép trùng.
 */
export function drawStartingDefinitions(rng: Rng, defs: readonly CardDefinition[] = CARD_DEFINITIONS, count = RULES.starting.distinctR): string[] {
  const rIds = defs.filter((d) => d.rarity === 'R').map((d) => d.id);
  if (rIds.length === 0) throw new Error('Seed không có thẻ R');
  if (rIds.length >= count) return rng.sample(rIds, count);
  const picks = rng.shuffle(rIds);
  while (picks.length < count) picks.push(rIds[rng.int(rIds.length)]);
  return picks;
}

/** Các hệ của lãnh địa (Nhật Luân Thành có hai). */
export const elementsOfRegion = (r: Region): Element[] => (r.element2 ? [r.element, r.element2] : [r.element]);

/** Thẻ cùng hệ với lãnh địa: dùng cho +2 chiến lực, phí qua đường, trọng số triệu hồi. */
export const sharesRegionElement = (def: CardDefinition, r: Region): boolean => elementsOfRegion(r).some((e) => def.elements.includes(e));

/** Đợt 34: lãnh địa cộng chiến lực cho thẻ cùng hệ HOẶC có tên trong `favored`; mỗi thẻ đúng một lần. */
const isBoosted = (def: CardDefinition, r: Region): boolean => sharesRegionElement(def, r) || r.favored.includes(def.id);

const BOOSTED: ReadonlyMap<string, readonly string[]> = new Map(REGIONS.map((r) => [r.id, CARD_DEFINITIONS.filter((d) => isBoosted(d, r)).map((d) => d.id)]));

/** Id mọi thức thần được lãnh địa cộng chiến lực. */
export const boostedIn = (r: Region): readonly string[] => BOOSTED.get(r.id)!;

/** Các lãnh địa cộng chiến lực cho thức thần này. */
export const regionsBoosting = (definitionId: string): Region[] => REGIONS.filter((r) => boostedIn(r).includes(definitionId));

/** Thức thần được cộng nhờ có tên, dù khác hệ (để hiển thị kèm "cùng hệ"). */
export const namedOutsideElement = (r: Region): CardDefinition[] => CARD_DEFINITIONS.filter((d) => r.favored.includes(d.id) && !sharesRegionElement(d, r));

export const regionBonusOf = (r: Region | undefined, definitionId: string): number => (r && boostedIn(r).includes(definitionId) ? RULES.combat.regionPowerBonus : 0);
