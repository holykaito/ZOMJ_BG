import { tierFor } from '@zomj/game-core';

/** Bảng chỉ số tier CŨ (trước đợt 5) để các test cơ chế nội tại Boss giữ nguyên số liệu; số tier thật kiểm ở A02/rules2. */
export function legacyTier(round: number) {
  const t = tierFor(round >= 13 ? 16 : round >= 6 ? 8 : 1);
  if (round >= 13) return { ...t, bossBasePower: 9, guardBasePower: 6, guards: [2, 2] as [number, number] };
  if (round >= 6) return { ...t, bossBasePower: 7, guardBasePower: 5, guards: [2, 1] as [number, number] };
  return { ...t, bossBasePower: 5, guardBasePower: 4, guards: [1, 1] as [number, number] };
}
