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
  judge_skill_user_3: 'Đợt 9. Yêu quái/Boss không có kỹ năng thẻ nên không bị trừ.',
  ally_skill_growth: 'Đợt 9. Đếm đồng minh khác kích hoạt kỹ năng; trận Boss tính thêm thẻ vị trí 4.',
  mark_tile_vp: 'Đợt 11. Rời ô thì đánh dấu ô vừa rời (1 dấu/người), đối thủ tiến vào mất 1 VP, dấu giữ nguyên.',
  dice_face_coins: 'Đợt 9. Mỗi lần lắc d6 ra 1/6 trong lượt mình +50.',
  step_coin_chance: 'Đợt 9. Xuất chiến: 25%/ô đi qua bằng xúc xắc nhận 10; trấn thủ: +2 khi phòng thủ lãnh địa.',
};
export const EFFECT_REGISTRY: Record<string, { status: EffectStatus; note: string }> = Object.fromEntries(
  Array.from(new Set(CARD_DEFINITIONS.map((c) => c.effectKey)))
    .sort()
    .map((key) => [key, { status: 'implemented' as EffectStatus, note: NOTES[key] ?? 'Đã triển khai (M4)' }]),
);

export function effectStatus(effectKey: string): EffectStatus | 'missing' {
  return EFFECT_REGISTRY[effectKey]?.status ?? 'missing';
}
