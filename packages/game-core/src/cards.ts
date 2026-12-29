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

/** Thẻ cùng hệ với lãnh địa: chỉ còn dùng cho phí qua đường, trọng số triệu hồi, EVT27 (không cộng chiến lực từ đợt 34). */
export const sharesRegionElement = (def: CardDefinition, r: Region): boolean => elementsOfRegion(r).some((e) => def.elements.includes(e));

/** Các lãnh địa cộng chiến lực cho thức thần này. */
export const regionsFavoring = (definitionId: string): Region[] => REGIONS.filter((r) => r.favored.includes(definitionId));

/** Đợt 34: lãnh địa cộng chiến lực cho danh sách thức thần riêng, không xét hệ; mỗi thẻ nhận đúng một lần. */
export const regionBonusOf = (r: Region | undefined, definitionId: string): number => (r?.favored.includes(definitionId) ? RULES.combat.regionPowerBonus : 0);
