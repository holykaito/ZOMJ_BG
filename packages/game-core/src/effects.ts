import { CARD_DEFINITIONS } from './config';

export type EffectStatus = 'implemented' | 'partial' | 'disabled';

/**
 * Registry kỹ năng typed (CLAUDE.md §9-10). Milestone 1 chưa thực thi kỹ năng nào:
 * mọi effectKey được đăng ký ở trạng thái DISABLED rõ ràng. Milestone 4 sẽ
 * thay bằng handler thật — không có nút giả.
 */
/** Ghi chú phạm vi Boss (BOSS_SYSTEM_7 §7) — đều 'implemented'; Boss/Yêu quái miễn phong ấn, không có cường hóa đồng minh. */
const NOTES: Record<string, string> = {
  cleanse_ally: 'PvP/Yêu quái; ở Boss giải trừ debuff thường (BOSS_SKILL) lớn nhất trên đồng minh liền kề (không xóa ếch/event/trait).',
  anti_buff_3: 'PvP; ở Boss không có cường hóa đồng minh nên không trừ (đúng ma trận §7).',
  freeze_support: 'PvP; ở Boss không chặn trait/guard/echo (đúng ma trận §7).',
  seal_opposite: 'PvP; Boss/Yêu quái miễn phong ấn (sealImmune).',
  seal_weaken_adjacent_2: 'Phong ấn PvP; Boss miễn phong ấn nhưng nhánh -2 liền kề vẫn chạy.',
};
export const EFFECT_REGISTRY: Record<string, { status: EffectStatus; note: string }> = Object.fromEntries(
  Array.from(new Set(CARD_DEFINITIONS.map((c) => c.effectKey)))
    .sort()
    .map((key) => [key, { status: 'implemented' as EffectStatus, note: NOTES[key] ?? 'Đã triển khai (M4)' }]),
);

export function effectStatus(effectKey: string): EffectStatus | 'missing' {
  return EFFECT_REGISTRY[effectKey]?.status ?? 'missing';
}
