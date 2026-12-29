import { CARD_DEFINITIONS } from './config';

export type EffectStatus = 'implemented' | 'partial' | 'disabled';

/**
 * Registry kỹ năng typed (CLAUDE.md §9-10). Milestone 1 chưa thực thi kỹ năng nào:
 * mọi effectKey được đăng ký ở trạng thái DISABLED rõ ràng. Milestone 4 sẽ
 * thay bằng handler thật — không có nút giả.
 */
/** Ghi chú phạm vi Boss (BOSS_SYSTEM_7 §7) — đều 'implemented'; Boss/Yêu quái miễn phong ấn, không có cường hóa đồng minh. */
const NOTES: Record<string, string> = {
  weaken_lock_2: 'Đợt 29: -2 đối diện và chặn mọi chiến lực cộng từ kỹ năng thức thần trên thẻ đó (của chính nó lẫn đồng minh); không chặn hệ lãnh địa, sự kiện, tích lũy, thẻ hỗ trợ Boss.',
  merchant_refresh: 'Làm mới hàng 1 lần mỗi lần ghé. Đợt 29: trọng số SR +15, SSR +10 khi Thương hội chọn hàng cho chủ thẻ.',
  fox_chain_7: 'Đợt 14. Tung liên tiếp 50% (RNG server), mỗi lần thành công +1; dừng khi trượt hoặc base + tích lũy + phần cộng đạt 7. Mọi loại trận.',
  guard_wood_chance_3: 'Đợt 14. Chỉ khi phòng thủ lãnh địa (trấn thủ): 30% + 10%/thẻ hệ Mộc khác có mặt (cả hai phe) để +3. EVT24 tắt.',
  foe_swap_2: 'Đợt 14b. PvP (gặp mặt, EVT18, tranh lãnh địa): sau khi công khai đội hình, đổi chỗ ngẫu nhiên 2 thẻ có mặt bên đối phương (RNG server); đợt 37: thẻ bị đổi không thuộc Quang/Hỏa -1, kể cả khi Yên Yên La bị phong ấn sau đó; hồi chiêu 2. Không áp Yêu quái/Boss.',
  surplus_transfer: 'Đợt 14b (đợt 37: thêm +2). Bước POST_COMPARE: thắng đối diện -> 1 đồng minh khác (đang không thắng, gần thắng nhất) +chênh lệch +2; bản thân giữ nguyên. Boss: so với chiến lực gốc Boss/hộ vệ.',
  duality_2: 'Đợt 14b. Bước POST_COMPARE: thắng cặp -> 2 đối thủ còn lại -2; thua -> 2 đồng minh còn lại +2; hòa không gì.',
  coin_seal_vp: 'Đợt 14b. Xuất chiến: mỗi 200 linh thạch nhận được (credit) -> 1 ấn ký; 3 ấn ký -> +1 VP.',
  battle_dice_weaken_3: 'Đợt 37 (thay kỹ năng cũ). Đầu mỗi trận (mọi loại, cả khi trấn thủ), nếu không bị khóa kỹ năng: lắc 1 xúc xắc (RNG server), ra 1/6 -> mọi đối thủ -3.',
  weaken_income: 'Đợt 37: đội có thẻ thắng bất kỳ trận nào (người chơi, lãnh địa công/thủ, Yêu quái, Boss) -> +50 linh thạch, mỗi trận 1 lần.',
  start_income: 'Đợt 29: +200 mỗi lần qua Xuất phát; đợt 37: +75 mỗi ô lãnh địa đi bộ qua hoặc dừng lại, của bất kỳ ai.',
  dice_24_step_1: 'Đợt 14. Sau gieo ra 2 hoặc 4: lựa chọn +1 bước (lần chỉnh xúc xắc duy nhất của lượt, không hồi chiêu).',
  pve_boost_2: 'Đợt 14. +2 bản thân khi đánh Yêu quái/Boss (kể cả bị ép đánh Boss).',
  poor_pvp_3: 'Đợt 14. PvP (gặp mặt, EVT18, tranh lãnh địa công/thủ): linh thạch của chủ ít hơn đối thủ lúc giao tranh -> +3.',
  close_loss_keep: 'Đợt 29. Đội có thẻ này (không bị phong ấn) thua đúng tỉ số 1-2: giao tranh trực tiếp thì người thắng không được cộng VP; lãnh địa không bị hạ cấp hay tiếp quản. Không hồi chiêu.',
  pve_loss_song_3: 'Đợt 14. Xuất chiến: mỗi người chơi thua Yêu quái/Boss -> +1 điểm (tối đa 3). Đủ 3: trận kế tiếp có mặt +3, dùng hết điểm.',
  puppet_move_1: 'Đợt 14. Trước gieo / bước quản lý: đẩy 1 người chơi khác trong 3 ô tiến/lùi 1 ô; đợt 37: người bị đẩy tự xử lý ô mới (GameState.guest) rồi lượt của chủ thẻ tiếp tục; hồi chiêu 2. Lý Ngư Tinh miễn.',
  dream_nullify: 'Đợt 14 (đợt 37: 70%). Cùng bước phong ấn: 70% vô hiệu hóa từng thẻ đối thủ (trái->phải), mỗi lần thành công tỉ lệ /2. Yêu quái/Boss miễn.',
  summon_step_1: 'Đợt 13. Sau gieo: ô ngay sau điểm đến dự kiến là Triệu hồi -> lựa chọn +1 bước (tính là lần chỉnh xúc xắc duy nhất của lượt, không hồi chiêu).',
  weaken_wood_2: 'Đợt 29 (Toàn). -2 mỗi đối thủ hệ Mộc có mặt (gồm quái/hộ vệ là thẻ hệ Mộc); Boss chính không có hệ nên không bị.',
  forced_move_immune: 'Đợt 13 (Toàn: chỉ hiệu ứng thứ 2). Xuất chiến: miễn cưỡng chế di chuyển (lá phong, Khiêu Muội, bị chọn trong EVT14, EVT22). Không có kỹ năng trong trận.',
  water_foe_growth: 'Đợt 13. +1 mỗi đối thủ hệ Thủy có mặt (gồm quái/hộ vệ là thẻ), tối đa +3.',
  loss_growth: 'Đợt 13. Thua trận (PvP, lãnh địa, Yêu quái, Boss) khi có mặt và không bị phong ấn/ếch: +1 tích lũy, tới khi thẻ đạt 7 chiến lực (đợt 29b, gồm chiến lực gốc).',
  bad_event_dodge_50: 'Đợt 13. Xuất chiến: 50% hóa giải sự kiện NEGATIVE tự rút, hoặc EVT13/15/16/17 đối thủ nhắm vào mình.',
  pass_steal_25: 'Đợt 13. Xuất chiến: gieo xúc xắc đi lướt qua người khác thì lấy 25 của mỗi người (không tạo nợ).',
  pass_stop_30: 'Đợt 13. Xuất chiến: đối thủ gieo xúc xắc đi lướt qua ô của chủ thẻ có 30% phải dừng tại đó (Lý Ngư Tinh miễn).',
  mirror_debuff: 'Đợt 13. Bị kỹ năng đối phương/Boss giảm X (tối đa 3) thì mọi đối thủ có mặt -X; không phản đòn dây chuyền.',
  ally_retrigger_40: 'Đợt 13 (đợt 29: 25% -> 40%). Mỗi đồng minh đã kích hoạt kỹ năng: 40% nhân đôi modifier cộng/trừ chiến lực của nó (không lặp lại phong ấn/giải trừ/hồi sinh).',
  cleanse_self_ally: 'Đợt 12. Xóa mọi debuff từ kỹ năng đối phương trên bản thân + 1 đồng minh ngẫu nhiên (server RNG); ở Boss xóa mọi debuff thường (BOSS_SKILL) trên 2 vị trí đó (không xóa ếch/event/trait).',
  light_link: 'Đợt 12: thêm "mọi vị trí hòa chiến lực của phe ta tính thắng" (PvP, lãnh địa, Yêu quái, Boss); hai bên cùng có thì giữ luật hòa thường.',
  guard_seal: 'Đợt 12: thêm — ở đội xuất chiến thì không bị Khe Nứt Thời Không giam (rơi vào không bị kẹt; đang kẹt thì được thả).',
  dice_flip: 'Đợt 12. Sau gieo đổi sang mặt đối diện (7 - x), hồi chiêu 2.',
  spring_pass_boost_2: 'Đợt 23. Xuất chiến: đi bộ qua Suối Linh Tuyền hưởng hiệu ứng ô mà không cần dừng (dừng tại ô cũng tính) và bản thân +2 ở trận kế tiếp (không cộng dồn). Đợt 29: đầu lượt của chủ, 2 ô ngẫu nhiên thành Suối tới đầu lượt sau (trừ Xuất phát, lãnh địa, Boss).',
  maple_stop_mark: 'Đợt 12. Lá phong ở 1 ô phía trước (≤3 ô); đối thủ đầu tiên đi bộ qua phải dừng ở đó; hồi chiêu 3.',
  territory_shield: 'Đợt 12. Lá chắn 1 lãnh địa: lần phòng thủ thất bại kế tiếp không bị chiếm/hạ cấp; 1 lá chắn/người. Đợt 37: đồng thời khóa 1 thẻ xuất chiến ngẫu nhiên của đối thủ đã chọn tới hết 2 lượt cá nhân của họ (EVENT_CARD_LOCK). Hồi chiêu 3.',
  anti_buff_3: 'PvP; ở Boss không có cường hóa đồng minh nên không trừ (đúng ma trận §7).',
  freeze_support: 'PvP; ở Boss không chặn trait/guard/echo (đúng ma trận §7).',
  seal_opposite: 'PvP; Boss/Yêu quái miễn phong ấn (sealImmune).',
  seal_weaken_adjacent_2: 'Phong ấn PvP; Boss miễn phong ấn nhưng nhánh -2 liền kề vẫn chạy.',
  judge_skill_user_3: 'Đợt 9. Yêu quái/Boss không có kỹ năng thẻ nên không bị trừ.',
  ally_skill_growth: 'Đợt 9. Đếm đồng minh khác kích hoạt kỹ năng; trận Boss tính thêm thẻ vị trí 4.',
  mark_tile_vp: 'Đợt 11. Rời ô thì đánh dấu ô vừa rời (1 dấu/người), đối thủ tiến vào mất 1 VP, dấu giữ nguyên.',
  dice_face_coins: 'Đợt 9 (đợt 37: +100). Mỗi lần lắc d6 ra 1/6 trong lượt mình +100 và bản thân +2 ở trận kế tiếp (không cộng dồn).',
  step_coin_chance: 'Đợt 9 (đợt 37: 30 linh thạch). Xuất chiến: mỗi ô đi qua bằng xúc xắc có 25% (nhiều linh thạch nhất) tới 100% (ít nhất) nhận 30; trấn thủ: +2 khi phòng thủ lãnh địa.',
};
/** Hiệu ứng chỉ triển khai một phần (hiện không có). */
const PARTIAL = new Set<string>([]);
export const EFFECT_REGISTRY: Record<string, { status: EffectStatus; note: string }> = Object.fromEntries(
  Array.from(new Set(CARD_DEFINITIONS.map((c) => c.effectKey)))
    .sort()
    .map((key) => [key, { status: (PARTIAL.has(key) ? 'partial' : 'implemented') as EffectStatus, note: NOTES[key] ?? 'Đã triển khai (M4)' }]),
);

export function effectStatus(effectKey: string): EffectStatus | 'missing' {
  return EFFECT_REGISTRY[effectKey]?.status ?? 'missing';
}
