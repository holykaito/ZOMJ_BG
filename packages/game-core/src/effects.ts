import { CARD_DEFINITIONS } from './config';

export type EffectStatus = 'implemented' | 'partial' | 'disabled';

/**
 * Registry kỹ năng typed (CLAUDE.md §9-10). Milestone 1 chưa thực thi kỹ năng nào:
 * mọi effectKey được đăng ký ở trạng thái DISABLED rõ ràng. Milestone 4 sẽ
 * thay bằng handler thật — không có nút giả.
 */
/** Ghi chú phạm vi Boss (BOSS_SYSTEM_7 §7) — đều 'implemented'; Boss/Yêu quái miễn phong ấn, không có cường hóa đồng minh. */
const NOTES: Record<string, string> = {
  summon_step_1: 'Đợt 13. Sau gieo: ô ngay sau điểm đến dự kiến là Triệu hồi -> lựa chọn +1 bước (tính là lần chỉnh xúc xắc duy nhất của lượt, không hồi chiêu).',
  weaken_ssr_1: 'Đợt 13. -1 mỗi đối thủ SSR/SP có mặt (tối đa 3); "SS" hiểu là SSR. Gồm hộ vệ SSR của Boss khó; Boss chính/quái không có độ hiếm.',
  absorb_debuff_2: 'Đợt 13. Một thẻ, hai hiệu ứng: hấp thụ tối đa 2 điểm debuff kỹ năng đối phương/Boss trên cả đội; xuất chiến thì miễn cưỡng chế di chuyển (lá phong, Khiêu Muội, EVT14, EVT22).',
  water_foe_growth: 'Đợt 13. +1 mỗi đối thủ hệ Thủy có mặt (gồm quái/hộ vệ là thẻ), tối đa +3.',
  loss_growth: 'Đợt 13. Thua trận (PvP, lãnh địa, Yêu quái, Boss) khi có mặt và không bị phong ấn/ếch: +1 tích lũy, tối đa +3 (chung trần runtime).',
  bad_event_dodge_50: 'Đợt 13. Xuất chiến: 50% hóa giải sự kiện NEGATIVE tự rút, hoặc EVT13/15/16/17 đối thủ nhắm vào mình.',
  pass_steal_25: 'Đợt 13. Xuất chiến: gieo xúc xắc đi lướt qua người khác thì lấy 25 của mỗi người (không tạo nợ).',
  pass_stop_30: 'Đợt 13. Xuất chiến: đối thủ gieo xúc xắc đi lướt qua ô của chủ thẻ có 30% phải dừng tại đó (Lý Ngư Tinh miễn).',
  mirror_debuff: 'Đợt 13. Bị kỹ năng đối phương/Boss giảm X (tối đa 3) thì mọi đối thủ có mặt -X; không phản đòn dây chuyền.',
  ally_retrigger_25: 'Đợt 13. Mỗi đồng minh đã kích hoạt kỹ năng: 25% nhân đôi modifier cộng/trừ chiến lực của nó (không lặp lại phong ấn/giải trừ/hồi sinh).',
  cleanse_self_ally: 'Đợt 12. Xóa mọi debuff từ kỹ năng đối phương trên bản thân + 1 đồng minh ngẫu nhiên (server RNG); ở Boss xóa mọi debuff thường (BOSS_SKILL) trên 2 vị trí đó (không xóa ếch/event/trait).',
  light_link: 'Đợt 12: thêm "mọi vị trí hòa chiến lực của phe ta tính thắng" (PvP, lãnh địa, Yêu quái, Boss); hai bên cùng có thì giữ luật hòa thường.',
  guard_seal: 'Đợt 12: thêm — ở đội xuất chiến thì không bị Khe Nứt Thời Không giam (rơi vào không bị kẹt; đang kẹt thì được thả).',
  dice_flip: 'Đợt 12. Sau gieo đổi sang mặt đối diện (7 - x), hồi chiêu 2.',
  warp_shrine_spring: 'Đợt 12. Sau gieo dịch chuyển tới Thần Xã/Suối Linh Tuyền gần nhất (khoảng cách vòng), không thưởng Xuất phát, hồi chiêu 2.',
  maple_stop_mark: 'Đợt 12. Lá phong ở 1 ô phía trước (≤3 ô); đối thủ đầu tiên đi bộ qua phải dừng ở đó; hồi chiêu 3.',
  territory_shield: 'Đợt 12. Lá chắn 1 lãnh địa: lần phòng thủ thất bại kế tiếp không bị chiếm/hạ cấp; 1 lá chắn/người; hồi chiêu 3.',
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
