import { CARD_DEFINITIONS, RULES } from './config';
import type { CardDefinition } from './schemas';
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

/** Hai hệ trùng vùng vẫn chỉ +2 một lần (CLAUDE.md §7). */
export function matchesRegionElement(def: CardDefinition, regionElement: string): boolean {
  return def.elements.some((e) => e === regionElement);
}
