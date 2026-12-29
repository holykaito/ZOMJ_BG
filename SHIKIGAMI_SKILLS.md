# SHIKIGAMI_SKILLS.md — Đặc tả triển khai 69 thức thần (V0.1.7)

> Cập nhật 2026-12-29 (đợt 37, Toàn): chỉnh 10 thức thần — Huy Dạ Cơ, Ngọc Tảo Tiền, Bất Tương Hồ Thiền, Nhất Mục Liên, Thanh Hành Đăng, Yên Yên La, Khôi Lỗi Sư, Truy Nguyệt Thần, Thực Mộng Mô, Tọa Phu. Chi tiết ở từng mục.
>
> Cập nhật 2026-12-24 (đợt 29, Toàn): chỉnh 16 thức thần — Cổ Độc Sư, Hồ Điệp Tinh, Khiêu Đệ, Sơn Đồng, Thanh Oa Từ Khí, Thiết Thử, Tọa Phu, Bạch Vô Thường, Bát Nhã, Dĩ Tân Chân Thiên, Khiêu Ca, Khôi Lỗi Sư, Nhật Hòa Phường, Thực Mộng Mô, Truy Nguyệt Thần, Hoa Điểu Quyển. Chi tiết ở từng mục.
>
> Cập nhật 2026-12-23 (đợt 27, Toàn): viết lại mô tả trên thẻ cho ngắn và đúng luật đang chạy; đổi vai trò Phán Quan, Bỉ Ngạn Hoa, Anh Hoa Yêu, Hoa Điểu Quyển, Truy Nguyệt Thần. Kỹ năng không đổi.
>
> Cập nhật 2026-12-21 (đợt 19, Toàn): Linh Lộc Ngự Tiền đổi hệ thành Thủy + Lôi; Khôi Lỗi Sư chiến lực 3 → 4. Kỹ năng không đổi.
>
> Cập nhật 2026-12-21 (đợt 14b): thêm 4 thức thần SSR #66–#69 (Ngọc Tảo Tiền, Lưỡng Diện Phật, Bì Sa Thiên Môn, Bất Tương Hồ Thiền) và đổi kỹ năng Yên Yên La (#58, nay `foe_swap_2`, đã triển khai). Tên, hạng SSR, hệ và hiệu ứng do Toàn gửi; chiến lực/vai trò/ID và cách hiểu do Claude đặt. Bộ thẻ 65 → 69 (21 R + 26 SR + 22 SSR). Ảnh thật cho cả 14 thẻ đợt 14/14b (`assets/cards/<id>.webp`).
>
> Cập nhật 2026-12-21 (đợt 14): thêm 10 thức thần SR #56–#65 (Yêu Hồ, Vạn Niên Trúc, Yên Yên La, Yêu Cầm Sư, Hải Phường Chủ, Hấp Huyết Cơ, Nhật Hòa Phường, Khiêu Ca, Khôi Lỗi Sư, Thực Mộng Mô). Tên, hạng SR, hệ và hiệu ứng do Toàn gửi; chiến lực/vai trò/ID và cách hiểu chỗ mơ hồ do Claude đặt (ghi ở từng mục). Bộ thẻ 55 → 65 (21 R + 26 SR + 18 SSR). Số liệu ở `rules.json skills`.
>
> Đợt 13: thêm 10 thức thần mới #46–#55 (Cổ Lung Hỏa, Cổ Độc Sư, Lý Ngư Tinh, Hà Đồng, Khiêu Đệ, Thố Hoàn, Cửu Mệnh Miêu, Khiêu Muội, Độc Nhãn Tiểu Tăng, Hồ Điệp Tinh). Hiệu ứng, hạng R và hệ do Toàn chốt; chiến lực/vai trò/ID do Claude đặt. Bộ thẻ 45 → 55 (21 R + 16 SR + 18 SSR). Số liệu ở `rules.json skills`.
>
> Đợt 23 (2026-12-22): Hoa Điểu Quyển (#34) và Bỉ Ngạn Hoa (#38) đổi hiệu ứng theo Toàn; đánh Boss thì hệ hợp Boss +1 chiến lực (xem BOSS_SYSTEM_7.md §0.1).
>
> Đợt 12 (2026-12-21): chỉnh 11 thức thần theo Toàn — Sơn Đồng, Thiết Thử, Vũ Nữ, Liêm Dứu, Tiểu Lộc Nam (hồi chiêu 2), Lang Dạ Xoa Cơ, Thiên Chiếu, Giác, Quỷ Nữ Hồng Diệp, Hoa Điểu Quyển, Nhất Mục Liên. Trước đó: đối chiếu với `data/shikigami.seed.json`, `packages/game-core/src/{skills,mapskills,pvp,boss,engine,events,interactions}.ts` và `data/rules.json` trên nhánh main (gồm đợt 5, đợt 9/9b, PR 5–11). Tên, độ hiếm, hệ, chiến lực, vai trò, effectKey và mô tả trên thẻ ở mục 3 khớp đúng seed. Mọi điều chỉnh kỹ năng thức thần về sau phải cập nhật file này cùng lúc với seed/code.

Dành cho Claude Code / Claude Desktop. Đây là phụ lục **thực thi kỹ năng**, không phải code game. Giữ nguyên id, hệ, độ hiếm, basePower và effectKey từ data/shikigami.seed.json đã gửi. Nếu dự án hiện tại khác, đối chiếu theo id, không xóa dữ liệu đang có. Các luật được thiết kế cho board game riêng của người dùng, không sao chép kỹ năng RPG. Không thêm khắc chế hệ, HP, tốc độ hay quỷ hỏa.

## 1. Hợp đồng triển khai
- Registry typed: 69 effectKey (đợt 14b; tất cả đã triển khai, không còn partial), có thể mỗi effectKey chứa nhiều handler ở các stage khác nhau. Không eval effectText, không dùng AI trong runtime, không hardcode theo tên hiển thị. Lưu runtime theo cardInstance, không sửa definition.
- Source phải thuộc đội tham gia (active/garrison đúng battle; trận Boss: đội 4 vị trí chọn ở màn gặp Boss từ xuất chiến + dự bị, thẻ vị trí 4 không có kỹ năng); đối với skill map, source active trong lượt owner, ngoại lệ garrison kinh tế được nêu riêng. Hậu chiến dùng validity của source tại lúc khóa battle.
- Target index 0,1,2; opposite cùng index; adjacent là index ±1 hợp lệ; không tính ô trống. Khi cần chọn target trước lật, ghi target instanceId, kiểm tra lại adjacency trên bố trí cuối; nếu không hợp lệ fallback trái trước phải. Không tự buff nếu mô tả chỉ định đồng minh.
- Tất cả lựa chọn do client gửi intent; server kiểm tra quyền, target, phase, duplicate actionId. Timeout chọn phương án mặc định hoặc bỏ qua nếu optional. Ghi log modifier với sourceId, targetId, effectKey, amount, stage.
- BasePower là số gốc trong seed; runtimePowerBonus là điểm tích lũy của instance; regionPowerBonus = +2 nếu giao tranh tại lãnh địa đúng hệ, dual-element nhận tối đa +2. Không áp dụng điểm buff ở ô thường. Skill không được tự sửa basePower.
- Số cuối = max(0, basePower + runtimePowerBonus + regionPowerBonus + tổng modifier skill hợp lệ). Không tính slot rỗng là thẻ; slot có thẻ thắng slot rỗng. Vị trí bằng điểm là hòa (neutral) ở mọi loại trận, kể cả tranh lãnh địa (đợt 28, Toàn; trước đó thuộc defender). Bên thắng nhiều vị trí hơn thắng; nếu bằng số vị trí, defender giữ lãnh địa, PvP trực tiếp/PvE hòa không thưởng. Không làm khác nếu dự án đã chốt rule hòa khác; phải thông báo xung đột để owner quyết định.
- Một stage, cùng definitionId + effectKey + target chỉ áp dụng một lần; các hiệu ứng khác tên có thể cộng. Các buff từ nhiều bản sao Tọa Phu không cộng lặp; cooldown theo instance nhưng một modifier xúc xắc/lượt (kể cả khi được gieo thêm do ra mặt 1/6, đợt 9b). Tất cả các mục điều chỉnh cooldown N dùng lại sớm nhất lượt cá nhân t+N. Bỏ qua không tốn; clamp không đổi bước không tốn trừ reroll đã tung.
- Một discount mỗi lần mua/nâng cấp; một override rút hoặc chọn event/summon; không cộng hai override thành nhiều thẻ. Nhiều skill đủ điều kiện: UI chọn 1, timeout default hành động không skill. Cộng tiền không âm, trả nợ tiền thu theo luật. (Đợt 9: Truy Nguyệt Thần và Bỉ Ngạn Hoa đã bỏ nhánh lấy tiền. Đợt 13: Cửu Mệnh Miêu lấy 25 khi đi lướt qua, không tạo nợ.) Giảm giá kỹ năng không cộng với EVT04 (giảm 50%): mỗi lần mua/nâng cấp chọn đúng 1 nguồn.
- (Đợt 5) Không còn hệ thống nghỉ: thẻ thua không phải nghỉ (`rules.combat.restEnabledDefault = false`, `restEnabled` luôn tắt). Đào Hoa Yêu và Anh Hoa Yêu đã đổi kỹ năng tương ứng (xem #01, #28). Thẻ không bị mất vĩnh viễn.
- Sự kiện EVT24 Loạn Thế Tranh Hùng (`DISABLE_GUARD_COMBAT_BONUS`) tắt trong 1 vòng các buff chiến lực có điều kiện trấn thủ: Khuyển Thần, Binh Dũng, Bạch Lang, Huy Dạ Cơ (+2 phòng thủ), Lang Dạ Xoa Cơ (+2 tự thân; phong ấn vẫn phát).
- Yêu quái và Boss không có kỹ năng thẻ và miễn phong ấn (`sealImmune`). Ở Boss, kỹ năng phía người chơi vẫn chạy qua cùng resolver; thẻ bị Lung Xa biến ếch không phát kỹ năng (kể cả bảo hộ, giải trừ, Đào Hoa Yêu).
- EffectText chỉ hiển thị; logic authoritative nằm ở registry. Nếu handler chưa triển khai, mark disabled và ghi rõ, không giả vờ kỹ năng đã chạy.

## 2. Pipeline xử lý 3v3
1. Khóa 3 slot và lựa chọn target của hai đội, kiểm tra không lộ thông tin.
2. PREVIEW_REORDER: (đợt 9) không còn kỹ năng preview nào (Bỉ Ngạn Hoa đã bỏ). (Đợt 14b) Yên Yên La đổi chỗ 2 thẻ đối phương ngay sau khi công khai đội hình, trước phong ấn (xem #58). Giữ bước này để mở rộng sau; mục tiêu kỹ năng (kể cả vị trí Phán Quan xét) chọn ở màn xếp đội trước khi khóa.
3. SEAL: tính tất cả seal từ snapshot final đồng thời; cả hai seal đối diện đều phát. (Đợt 14) Ngay sau đó Thực Mộng Mô tung vô hiệu hóa cùng bước (xem #65). Target bị seal không thực thi các nhánh battle về sau, kể cả hậu chiến. Seal không tác động map.
4. Tính base, runtime, buff vùng; PROTECT_AND_RESTRICT: tạo trạng thái chặn debuff/hạn chế nhận buff từ đồng minh.
5. BASE_MODIFIERS: thu ledger từ các source hợp lệ, áp dụng bảo hộ và chặn support; CLEANSE rồi ANTI_BUFF: resolve theo target, không xóa buff vùng. Giải trừ chỉ loại đúng modifier âm.
6. PRELIMINARY_COMPARE: snapshot chiến lực tạm. PRELIMINARY_TRIGGER: Tỳ Mộc tạo buff một lần. Áp dụng hạn chế support và Trậm cap 3 trên ledger hoàn chỉnh; không tính lại trigger.
7. SKILL_REACTION (7a, đợt 9): Cô Hoạch Điểu đếm đồng minh đã kích hoạt kỹ năng. JUDGE (7b): Phán Quan xét vị trí đã chọn, -3 nếu thẻ đó đã kích hoạt kỹ năng (bảo hộ chặn được).
   Đợt 13 (thứ tự cố định sau 7b): ECHO (7c) Hồ Điệp Tinh tái kích hoạt modifier của đồng minh → MIRROR (7d) Độc Nhãn Tiểu Tăng phản đòn. Không bước nào kích hoạt lại bước trước (không chuỗi vô hạn).
   Đợt 14b: POST_COMPARE (7e) — so sánh tạm trên một snapshot sau 7d, hai phe đồng thời: Ngọc Tảo Tiền chuyển phần chênh lệch, Lưỡng Diện Phật ±2 (xem #66, #67); sau đó áp lại hạn chế nhận hỗ trợ. Không so lại để kích hoạt thêm.
8. FINAL_COMPARE: điểm cuối và kết quả từng vị trí. Sau đó cứu vị trí thua → hòa theo thứ tự: EVT07 Thần Điện Ban Ân (mọi vị trí thua) rồi Đào Hoa Yêu (1 vị trí); kết quả không đảo ngược thêm.
9. POST_RESULT / POST_REWARD: xử lý tiền/VP cơ bản và bonus theo thứ tự ổn định (Tửu Thôn, Thanh Hành Đăng). Trừ tiền atomic.
10. POST_REWARD_MOVE: bước tiến Tu Tá Chi Nam nếu có, không kích hoạt ô mới (vẫn nhận thưởng Xuất phát, đợt 9).
11. Lưu snapshot và broadcast kết quả + log. Mỗi handler idempotent theo battleId/eventId + sourceId + stage.

### Các stage trên bản đồ
TURN_PREP_BEFORE_ROLL [Hoa Điểu Quyển hóa 2 ô thành Suối; ASSIGN; lá phong Hồng Diệp, lá chắn Nhất Mục Liên, Khôi Lỗi Sư] -> WAIT_ROLL [Truy Nguyệt Thần, Bất Tương Hồ Thiền nạp +3] -> ROLL_MODIFIER [Sơn Thố, Tiểu Lộc Nam, Liêm Dứu, Phong Dương Quân, Dĩ Tân, Giác, Cổ Lung Hỏa, Yêu Cầm Sư] -> MOVING/PASS_START [Hoa Điểu Quyển qua Suối, Khiêu Muội giữ lại, lá phong chặn (Lý Ngư Tinh miễn cả hai), Cửu Mệnh Miêu, Huy Dạ Cơ, Tọa Phu] -> LAND [dấu Bỉ Ngạn, Lang Dạ Xoa Cơ ở Khe Nứt] -> TILE_ACTION [Thố Hoàn hóa giải sự kiện; MERCHANT_OFFER/PURCHASE_QUOTE/TOLL_QUOTE] -> ENCOUNTER -> TURN_MANAGE [UPGRADE_QUOTE; lá phong, lá chắn, Khôi Lỗi Sư] -> (gieo thêm nếu mặt 1/6, tối đa 2 lần/lượt) -> END_TURN. (Đợt 14b) Mọi khoản linh thạch nhận được (`credit`) cộng tiến độ ấn ký Bì Sa Thiên Môn. ASSIGN có thể xảy ra ở mọi lúc đổi đội hợp lệ. Dùng phase engine hiện có, không tạo các lượt phụ trùng tiền hoặc trùng rút.

## 3. Đặc tả từng thẻ

### 01. Đào Hoa Yêu — SR | Mộc | Chiến lực 3
- ID: `dao-hoa-yeu`
- Registry key: `revive_ally`
- Vai trò: Hồi sinh
- Mô tả trên thẻ: Mỗi trận 1 lần: đồng minh đầu tiên thua cặp đấu được hồi sinh, cặp đó tính hòa.
- Stage: `FINAL_COMPARE` (sau so sánh, trước tính thắng/thua)
- Điều kiện: Mọi giao tranh (PvP, Yêu quái, Boss); source có mặt, không bị phong ấn (Boss: không bị ếch)
- Logic (đợt 5, không còn cơ chế nghỉ): sau khi so sánh từng vị trí, vị trí có thẻ của phe mình bị thua đầu tiên (slot nhỏ nhất, không phải chính Đào Hoa Yêu) chuyển thành hòa. Một lần mỗi trận (nhiều bản Đào Hoa cũng chỉ cứu 1 vị trí). Nếu chỉ còn chính Đào Hoa thua thì không cứu (trừ khi có bản Đào Hoa khác). Xử lý SAU EVT07 Thần Điện Ban Ân: nếu EVT07 đã biến mọi vị trí thua thành hòa thì Đào Hoa không còn gì để cứu. Trận tranh lãnh địa: vị trí bằng điểm vốn thuộc phòng thủ, Đào Hoa của bên tấn công biến vị trí đó thành hòa trung lập. Hoạt ảnh: thẻ ngã, hoa đào nở, thẻ đứng dậy.
- Kiểm thử: slot 0 thua, Đào Hoa ở slot 2 → slot 0 thành hòa; bị phong ấn → không cứu; Boss: Đào Hoa bị biến ếch → không cứu, Đào Hoa khác vị trí ếch → cứu.

### 02. Tuyết Nữ — SR | Hàn | Chiến lực 4
- ID: `tuyet-nu`
- Registry key: `freeze_support`
- Vai trò: Khống chế
- Mô tả trên thẻ: Đối thủ đối diện không nhận chiến lực cộng từ kỹ năng đồng minh.
- Stage: `PROTECT_AND_RESTRICT`
- Điều kiện: Mọi giao tranh
- Logic: Đánh dấu đối thủ đối diện không được nhận modifier dương từ kỹ năng của đồng minh khác. Không xóa basePower, runtimePowerBonus, buff lãnh địa, buff tự thân. Áp dụng cả modifier cường hóa ở PRELIMINARY_TRIGGER.
- Kiểm thử: Đối thủ base 5, +2 từ Huỳnh Thảo, +2 lãnh địa: còn 7 thay vì 9.

### 03. Tam Vỹ Hồ — R | Bách Tướng | Chiến lực 3
- ID: `tam-vy-ho`
- Registry key: `ambush_stronger`
- Vai trò: Phục kích
- Mô tả trên thẻ: +2 chiến lực nếu đối diện có chiến lực cơ bản cao hơn.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Nếu ô đối diện có thẻ và basePower nguyên gốc đối thủ lớn hơn basePower của source, source +2. Không so điểm sau buff hoặc điểm tích lũy runtime.
- Kiểm thử: Tam Vỹ Hồ 3 gặp đối thủ base 5: thành 5 trước modifier khác; gặp base 3: vẫn 3.

### 04. Tọa Phu — R | Hỏa | Chiến lực 2
- ID: `toa-phu`
- Registry key: `start_income`
- Vai trò: Kinh tế
- Mô tả trên thẻ: Khi xuất chiến: +100 linh thạch mỗi lần qua ô Xuất phát, +75 linh thạch mỗi lần đi qua một lãnh địa.
- Stage: `PASS_START`
- Điều kiện: Đội xuất chiến; di chuyển thường hoặc bước tiến hậu chiến của Tu Tá Chi Nam (đợt 9)
- Logic (đợt 9: 40 -> 100; đợt 29: 200; đợt 37: 100, `rules.skills.startIncomeCoins`): Sau khi nhận tiền xuất phát, cộng 100 linh thạch từ hệ thống. Một lần cho mỗi lần qua START, không cộng dồn nhiều bản Tọa Phu. Không nhận khi dịch chuyển.
- Kiểm thử: Qua START cùng RNG, có Tọa Phu nhiều hơn không có đúng 100; teleport không +100.
- Đợt 37 (Toàn): thêm +75 linh thạch (`territoryPassCoins`) mỗi ô lãnh địa đi bộ qua hoặc dừng lại, của bất kỳ ai, kể cả vô chủ; tính cả bước tiến của Tu Tá Chi Nam, không tính dịch chuyển, sự kiện đổi chỗ, bị đẩy. Vẫn giữ +200 khi qua Xuất phát. Handler `territoryPassCoins`.

### 05. Bạch Vô Thường — SR | Ám | Chiến lực 4
- ID: `bach-vo-thuong`
- Registry key: `weaken_lock_2`
- Vai trò: Suy yếu
- Mô tả trên thẻ: Giảm 2 chiến lực đối thủ đối diện và chặn mọi kỹ năng tăng chiến lực cho thẻ đó.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Thêm modifier -2 lên đối diện nếu có thẻ. Bị bảo hộ chặn, có thể bị Vũ Nữ giải trừ. (Đợt 29) Thẻ đối diện không nhận chiến lực cộng từ mọi kỹ năng thức thần trong trận, cả của chính nó lẫn đồng minh, ở mọi stage. Không chặn: hệ lãnh địa, sự kiện/Thần Xã, chiến lực đã tích lũy từ trước (Khiêu Đệ, Tửu Thôn), thẻ hỗ trợ và nội tại Boss. Vũ Nữ chỉ xóa -2, không gỡ phần chặn. Khiêu Ca/Bất Tương/Hoa Điểu bị chặn thì điểm tích/nạp vẫn tính là đã dùng trong trận đó. Bạch Vô Thường bị phong ấn thì không chặn.
- Kiểm thử: Đối diện 6 -> 4 trước buff khác; ô trống không tạo modifier.

### 06. Hắc Vô Thường — SR | Ám | Chiến lực 6
- ID: `hac-vo-thuong`
- Registry key: `dominate_weaker`
- Vai trò: Chiến đấu
- Mô tả trên thẻ: +2 chiến lực nếu đối diện có chiến lực cơ bản thấp hơn.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Nếu đối diện có thẻ và basePower nguyên gốc thấp hơn source, source +2. Không nhận bonus nếu vị trí đối phương trống.
- Kiểm thử: Hắc Vô Thường 6 gặp base 5 -> 8; gặp base 6 -> 6.

### 07. Đại Thiên Cẩu — SSR | Phong | Chiến lực 7
- ID: `dai-thien-cau`
- Registry key: `weaken_all_1`
- Vai trò: Chiến đấu
- Mô tả trên thẻ: Giảm 1 chiến lực của mọi đối thủ có mặt.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Thêm -1 lên từng thẻ đối phương đang tham gia (tối đa 3 target); kiểm tra bảo hộ độc lập trên từng target.
- Kiểm thử: Đối phương 5/6/7 -> 4/5/6 nếu không có bảo hộ.

### 08. Tửu Thôn Đồng Tử — SSR | Thổ | Chiến lực 7
- ID: `tuu-thon-dong-tu`
- Registry key: `victory_growth`
- Vai trò: Chiến đấu
- Mô tả trên thẻ: Thắng trận với người chơi (gồm tranh lãnh địa) và thắng cặp của mình: +1 chiến lực đến hết ván, tối đa +3.
- Stage: `POST_RESULT`
- Điều kiện: PvP trực tiếp hoặc tranh lãnh địa
- Logic: Nếu đội source thắng thực sự và source thắng đối diện ở FINAL_COMPARE với đối thủ có mặt, tăng runtimePowerBonus của đúng cardInstance thêm 1, cap +3. Không tính thắng ô trống, hòa, PvE, thua trận hay thắng do đối thủ từ chối. Không sửa basePower hoặc kết quả trận vừa xong. Runtime gắn với cardInstance, tồn tại suốt ván và được cộng vào MỌI trận sau (PvP, lãnh địa, Yêu quái, Boss; cả khi là thẻ vị trí 4 ở Boss), nhưng chỉ tăng thêm qua PvP/tranh lãnh địa. Bán hoặc giao dịch thẻ thì runtime đi theo instance.
- Kiểm thử: Runtime 2, thắng cả trận và vị trí -> runtime 3 cho trận sau. Runtime 3 giữ nguyên.

### 09. Tỳ Mộc Đồng Tử — SSR | Hỏa | Chiến lực 8
- ID: `ty-moc-dong-tu`
- Registry key: `overflow_support`
- Vai trò: Chiến đấu
- Mô tả trên thẻ: Nếu đang hơn đối diện từ 3 chiến lực: mỗi đồng minh liền kề +1 chiến lực.
- Stage: `PRELIMINARY_TRIGGER`
- Điều kiện: Mọi giao tranh
- Logic: Chụp snapshot điểm sau các modifier và giải trừ. Nếu đối diện có thẻ và source hơn ≥3, +1 cho mỗi đồng minh liền kề có mặt; không cộng cho bản thân. Mỗi source kích hoạt đúng 1 lần, không tính lại snapshot hoặc tạo vòng lặp. Modifier bị freeze_support/anti_buff nếu phù hợp.
- Kiểm thử: Source 8 gặp 5 tại preliminary, đồng minh 4 và 6 -> 5 và 7 trước final.

### 10. Khuyển Thần — SR | Kim | Chiến lực 5
- ID: `khuyen-than`
- Registry key: `guard_ally_2`
- Vai trò: Trấn thủ
- Mô tả trên thẻ: Khi trấn thủ, +2 chiến lực cho 1 đồng minh liền kề.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Phòng thủ lãnh địa của owner
- Logic: Chọn một đồng minh có mặt ở vị trí liền kề trước lật; +2 lên target. Nếu không chọn hoặc target không hợp lệ sau hoán đổi, tự chọn trái trước rồi phải tại vị trí cuối; không tự buff. EVT24 tắt buff này.
- Kiểm thử: Khuyển Thần ở giữa, chọn slot trái 4 -> 6 khi phòng thủ lãnh địa. PvP trực tiếp không kích hoạt.

### 11. Vũ Nữ — R | Thủy | Chiến lực 2
- ID: `vu-nu`
- Registry key: `cleanse_self_ally` (đợt 12; trước là `cleanse_ally` xóa 1 debuff lớn nhất trên 1 đồng minh liền kề)
- Vai trò: Giải trừ
- Mô tả trên thẻ: Xóa chiến lực bị đối phương giảm trên bản thân và 1 đồng minh ngẫu nhiên.
- Stage: `CLEANSE`
- Điều kiện: Mọi giao tranh; Vũ Nữ không bị phong ấn (ở Boss: không bị biến ếch)
- Logic: Mục tiêu = bản thân + 1 đồng minh có mặt khác do RNG server chọn (không cần liền kề; không có đồng minh thì chỉ bản thân). Xóa MỌI modifier âm từ kỹ năng đối phương (`ENEMY_DEBUFF`) đã có ở bước CLEANSE trên các mục tiêu. Không xóa phong ấn, hạn chế buff (Tuyết Nữ), debuff sự kiện, buff/hiệu ứng lãnh địa; không xóa các debuff xử lý SAU bước giải trừ (Trậm ở ANTI_BUFF, Phán Quan ở bước 7b). Ở Boss: xóa mọi debuff thường của Boss (`BOSS_SKILL`) trên 2 vị trí đó, không xóa ếch/event/trait.
- Kiểm thử: Bản thân -1, đồng minh -1 và -2 -> xóa cả 3. Rand chọn đồng minh trái/phải. Bị Bát Nhã phong ấn -> không xóa.

### 12. Hoang Xuyên Chủ — SSR | Thủy | Chiến lực 7
- ID: `hoang-xuyen-chu`
- Registry key: `river_domain`
- Vai trò: Chiến đấu
- Mô tả trên thẻ: Giao tranh tại Sông Hoang Xuyên: +3 chiến lực, ngoài +2 cùng hệ.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Giao tranh tại Sông Hoang Xuyên
- Logic: Nếu battle.regionId == song-hoang-xuyen, source +3 ngoài +2 buff đúng hệ. Áp dụng cả tấn công lẫn phòng thủ, không cần sở hữu lãnh địa.
- Kiểm thử: Base 7 +2 Thủy +3 domain = 12 trước modifier khác; vùng khác không +3.

### 13. Binh Dũng — R | Thổ, Kim | Chiến lực 3
- ID: `binh-dung`
- Registry key: `guard_self_2`
- Vai trò: Trấn thủ
- Mô tả trên thẻ: +2 chiến lực khi trấn thủ.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Phòng thủ lãnh địa của owner
- Logic: Source +2 nếu cardInstance thuộc garrison khóa của lãnh địa đang bị tấn công; không cộng trong PvP gặp mặt. EVT24 tắt buff này.
- Kiểm thử: Base 3 -> 5; nếu lãnh địa Thổ hoặc Kim thì +2 môi trường một lần, thành 7.

### 14. Tiêu Đồ — R | Thủy | Chiến lực 2
- ID: `tieu-do`
- Registry key: `middle_link_1`
- Vai trò: Liên kết
- Mô tả trên thẻ: Khi đứng giữa: mỗi đồng minh liền kề +1 chiến lực.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Chỉ khi source ở slot index 1, cộng +1 cho từng đồng minh slot 0 và 2 có mặt.
- Kiểm thử: Đội 3/2/4 -> 4/2/5 nếu Tiêu Đồ ở giữa.

### 15. Sơn Thố — R | Thổ | Chiến lực 2
- ID: `son-tho`
- Registry key: `dice_adjust_1`
- Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: sau khi gieo, được đi thêm hoặc bớt 1 ô (ít nhất đi 1 ô); hồi chiêu 2 lượt.
- Stage: `ROLL_MODIFIER`
- Điều kiện: Đội xuất chiến của người đang lượt
- Logic: Sau d6, nếu role eligible và cooldown sẵn sàng, chọn -1 hoặc +1; kết quả bước >=1. Có thể bỏ qua (không hồi chiêu). Chỉ tiêu thụ cooldown 2 nếu số bước thực sự đổi và chọn được server xác nhận.
- Kiểm thử: Gieo 4, chọn -1 -> 3; dùng tại lượt t, lần tiếp theo sớm nhất t+2.

### 16. Huỳnh Thảo — R | Mộc | Chiến lực 2
- ID: `huynh-thao`
- Registry key: `boost_ally_2`
- Vai trò: Cường hóa
- Mô tả trên thẻ: Chọn 1 đồng minh liền kề: +2 chiến lực.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: +2 cho một đồng minh liền kề đã chọn trước khi lật; fallback trái trước phải sau. Không tự buff.
- Kiểm thử: Huỳnh Thảo cạnh thẻ 4 -> 6; nếu target bị Tuyết Nữ chặn support thì không +2.

### 17. Cô Hoạch Điểu — SR | Phong | Chiến lực 5
- ID: `co-hoach-dieu`
- Registry key: `ally_skill_growth` (đợt 9; trước là `adjacency_self_boost`)
- Vai trò: Chiến đấu
- Mô tả trên thẻ: +1 chiến lực với mỗi đồng minh kích hoạt được kỹ năng trong trận (ở Boss tính cả thẻ thứ hai đấu Boss), tối đa +3.
- Stage: `SKILL_REACTION` (bước 7a, sau Trậm, trước Phán Quan)
- Điều kiện: Mọi giao tranh; source không bị phong ấn
- Logic: Đếm đồng minh khác (không cần liền kề) đã "kích hoạt kỹ năng" ở các bước trước: phát phong ấn, cho bảo hộ, chặn hỗ trợ (Tuyết Nữ), giải trừ được 1 debuff, hoặc có ít nhất 1 modifier không bị chặn. Kỹ năng bản đồ/kinh tế/hậu chiến (Đào Hoa, Tửu Thôn...) và thẻ hỗ trợ Boss không tính. Mỗi thẻ +1, tối đa +3 (`rules.skills.allySkillGrowthMax`). Trận Boss (đợt 9b, Toàn chốt): thẻ hỗ trợ vị trí 4 luôn tính là 1 đồng minh đã kích hoạt (nó góp chiến lực gốc, không có kỹ năng riêng), nên đạt được +3; trận thường 3 vị trí tối đa +2. Kiểu SELF nên Trậm không trừ.
- Kiểm thử: 0/1/2 đồng minh kích hoạt -> 5/6/7. Đồng minh bị phong ấn hoặc debuff bị bảo hộ chặn -> không tính.

### 18. Quỷ Nữ Hồng Diệp — SR | Mộc, Hỏa | Chiến lực 4
- ID: `quy-nu-hong-diep`
- Registry key: `maple_stop_mark` (đợt 12; trước là `event_choose_2` xem 2 lá sự kiện)
- Vai trò: Khống chế, Bẫy
- Mô tả trên thẻ: Khi xuất chiến: đặt lá phong lên 1 trong 3 ô phía trước; đối thủ đầu tiên đi tới đó phải dừng lại; hồi chiêu 3 lượt.
- Stage: `TURN_MANAGE` / trước khi gieo (action `placeMaple`), `MOVING`
- Điều kiện: Đội xuất chiến người đang lượt, hết hồi chiêu; dùng lúc chờ gieo (WAIT_ROLL) hoặc bước quản lý (TURN_MANAGE)
- Logic: Chọn 1 trong 3 ô ngay phía trước vị trí hiện tại (`rules.skills.mapleRange` = 3). Mỗi người tối đa 1 lá phong (đặt mới thì lá cũ mất). Đối thủ ĐẦU TIÊN đi bộ tới hoặc qua ô đó (gieo xúc xắc, bước tiến Tu Tá) phải dừng tại ô đó và xử lý ô đó; số bước còn lại mất (không qua Xuất phát nếu lá phong nằm trước). Lá phong mất sau khi chặn. Chủ lá phong đi qua không bị chặn. Dịch chuyển, sự kiện nhảy ô, đổi chỗ không bị chặn. Lá phong vẫn giữ khi thẻ rời đội xuất chiến; mất khi chủ bỏ cuộc. Hồi chiêu 3 tính từ lúc đặt. Công khai trên bàn cờ (`GameView.mapleMarks`, lá phong cam).
- Kiểm thử: Đứng ô 8 chỉ đặt được 9/10/11; đặt ở 10, đối thủ gieo 6 từ ô 7 -> dừng ở 10, lá mất; chủ đi qua không bị chặn.

### 19. Sơn Đồng — R | Thổ | Chiến lực 3
- ID: `son-dong`
- Registry key: `upgrade_discount_100` (đợt 12: 40 -> 50; đợt 29: 100)
- Vai trò: Xây dựng
- Mô tả trên thẻ: Khi xuất chiến: giảm 100 linh thạch khi nâng cấp lãnh địa.
- Stage: `UPGRADE_QUOTE`
- Điều kiện: Đội xuất chiến, nâng cấp lãnh địa của owner khi đang đứng tại ô lãnh địa đó (đợt 3; cả hộp thoại hỏi nâng cấp khi về lãnh địa, đợt 9b)
- Logic: Cho phép chọn discount -`rules.skills.upgradeDiscount` (100) lên chi phí gốc; max 1 giảm giá mỗi giao dịch và 1 nâng cấp mỗi lượt. Không cộng với Linh Lộc/EVT04. Chỉ trừ tiền khi xác nhận.
- Kiểm thử: Giá 180, chọn discount -> 80. Không đủ 80 thì từ chối.

### 20. Thanh Oa Từ Khí — R | Thủy | Chiến lực 3
- ID: `thanh-oa-tu-khi`
- Registry key: `merchant_refresh`
- Vai trò: Thương mại
- Mô tả trên thẻ: Khi xuất chiến: Thương hội dễ bán thẻ SR và SSR hơn; mỗi lần ghé được làm mới hàng miễn phí 1 lần, trước khi mua thẻ đầu tiên.
- Stage: `MERCHANT_OFFER`
- Điều kiện: Đội xuất chiến, ô thương hội
- Logic: Cho phép bấm refresh miễn phí đúng 1 lần/lần ghé, sinh 3 offer hợp lệ mới bằng RNG server. Offer chưa mua cũ bị bỏ; không hoàn tiền hoặc tự mua. Không refresh sau khi đã mua (đợt 9b: mỗi lần ghé mua tối đa `rules.merchant.maxPurchasesPerVisit` = 3 thẻ; làm mới chỉ trước lần mua đầu).
- (Đợt 29) Khi Thương hội chọn hàng cho chủ thẻ (cả lần làm mới), trọng số độ hiếm SR +15, SSR +10 (`rules.skills.merchantRarityBonus`): vòng 1–2 từ 60/30/10 thành khoảng 48/36/16% (đợt 31: SSR các vòng đầu còn nhân `rules.ssrEarlyScale`, vòng 1–2 thành khoảng 55/41/4%). Cộng cùng thưởng độ hiếm theo vòng; nhiều bản không cộng dồn. Triệu hồi không đổi.
- Kiểm thử: 3 offer cũ biến mất, xuất 3 offer mới; lần refresh thứ hai bị từ chối.

### 21. Giác — R | Lôi | Chiến lực 3
- ID: `giac`
- Registry key: `dice_flip` (đợt 12; trước là `guard_upgrade_discount_30` giảm 30 phí nâng cấp khi trấn thủ)
- Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: sau khi gieo, được đổi sang mặt đối diện (1↔6, 2↔5, 3↔4); hồi chiêu 2 lượt.
- Stage: `ROLL_MODIFIER`
- Điều kiện: Đội xuất chiến người đang lượt, hết hồi chiêu, chưa dùng modifier xúc xắc trong lượt
- Logic: Kết quả mới = 7 - mặt gieo. Tính như 1 modifier xúc xắc (không cộng với Sơn Thố/Liêm Dứu/…). Mặt mới là mặt thật cho luật gieo thêm 1/6 (1↔6 nên không đổi việc được gieo thêm). Không dùng khi đang kẹt Khe Nứt. Hồi chiêu 2.
- Kiểm thử: Gieo 2 -> chọn đổi -> đi 5 ô; hồi chiêu = lượt + 2.

### 22. Diêm Ma — SSR | Ám | Chiến lực 5
- ID: `diem-ma`
- Registry key: `seal_weaken_adjacent_2`
- Vai trò: Phong Ấn, Khống chế
- Mô tả trên thẻ: Phong ấn kỹ năng thẻ đối diện; giảm 2 chiến lực 1 đối thủ liền kề thẻ đó.
- Stage: `SEAL + BASE_MODIFIERS`
- Điều kiện: Battle mọi loại. Chỉ battle, không có nhánh bản đồ (đã bỏ hoàn toàn xem/chọn thẻ sự kiện).
- Logic: (1) SEAL: nếu đối diện có thẻ, tạo seal lên đối diện cùng snapshot seal (đồng thời như các seal khác). (2) Suy yếu: trước khi lật, owner chọn mục tiêu phụ là một thẻ đối phương có mặt, liền kề (index ±1) với thẻ đối diện bị phong ấn. Timeout / không hợp lệ sau reorder: tự chọn trái trước phải. Nếu đối diện trống (không có mục tiêu bị phong ấn) hoặc không có thẻ liền kề hợp lệ thì bỏ qua hiệu ứng suy yếu, không phải lỗi. Mục tiêu phụ nhận modifier -2 ở BASE_MODIFIERS; bị bảo hộ chặn, Vũ Nữ giải trừ được. Nếu chính Diêm Ma bị phong ấn ở bước SEAL thì seal của nó vẫn phát nhưng nhánh suy yếu không thực thi. Không giảm mục tiêu đã bị phong ấn lần hai; mục tiêu phụ không bị phong ấn. Trận Yêu quái/Boss: đối phương miễn phong ấn nên không có seal, nhưng nhánh -2 vẫn chạy lên thẻ liền kề thẻ đối diện (mặc định trái trước).
- Kiểm thử: Đối diện slot 1 bị seal (không +2 tự thân), địch slot 0 -2 khi chọn slot 0, slot 2 không đổi. Đối diện trống -> không seal, không suy yếu. Đối diện ở biên chỉ có 1 liền kề -> mục tiêu duy nhất. Mục tiêu phụ có bảo hộ -> không giảm. Bát Nhã đối diện Diêm Ma: seal hai bên đều phát, nhánh suy yếu của Diêm Ma bị hủy. Không còn handler EVENT_DRAW cho Diêm Ma.

### 23. Phán Quan — SR | Ám | Chiến lực 4
- ID: `phan-quan`
- Registry key: `judge_skill_user_3` (đợt 9; trước là `event_preview_1`, đã bỏ xem trước sự kiện)
- Vai trò: Suy yếu
- Mô tả trên thẻ: Chọn trước 1 vị trí đối phương: nếu thẻ ở đó kích hoạt kỹ năng trong trận thì bị -3 chiến lực.
- Stage: chọn ở màn xếp đội (cùng lúc chọn mục tiêu kỹ năng, trước khi khóa/lật); phán xét ở bước 7b (cuối, sau Cô Hoạch Điểu)
- Điều kiện: Mọi giao tranh; source không bị phong ấn
- Logic: Chọn vị trí 1–3 của đối phương (thứ tự đối phương bí mật nên chọn theo vị trí). Mặc định / hết giờ / Yêu quái-Boss: vị trí đối diện. Nếu thẻ ở vị trí đó "kích hoạt kỹ năng" (định nghĩa như Cô Hoạch Điểu, tính cả phần tăng của Cô Hoạch Điểu) thì nhận -3 kiểu ENEMY_DEBUFF (`rules.skills.judgePenalty`): bảo hộ chặn được; giải trừ/Trậm đã chạy trước nên không ảnh hưởng. Hai Phán Quan đối nhau xét đồng thời. Yêu quái/Boss không có kỹ năng thẻ nên không bị trừ.
- Kiểm thử: Đối diện thẻ weaken_all_1 6 -> 3; thẻ không kỹ năng hoặc điều kiện không đạt -> giữ nguyên; Phán Quan bị phong ấn -> không xét; thẻ phong ấn tính là đã kích hoạt; bảo hộ chặn -3.

### 24. Thanh Cơ — SR | Hỏa, Thủy | Chiến lực 4
- ID: `thanh-co`
- Registry key: `weaken_two_1`
- Vai trò: Suy yếu
- Mô tả trên thẻ: Giảm 1 chiến lực đối diện và 1 đối thủ liền kề thẻ đó.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: -1 đối diện có mặt và -1 một thẻ đối phương liền kề với slot đối diện đã chọn (khác target chính). Fallback trái rồi phải. Nếu đối diện trống vẫn có thể chọn target phụ hợp lệ; không cộng hai lần lên một thẻ.
- Kiểm thử: Thanh Cơ slot 1 làm giảm 1 của địch slot 1 và slot 0, slot 2 không đổi.

### 25. Thiết Thử — R | Bách Tướng | Chiến lực 2
- ID: `thiet-thu`
- Registry key: `purchase_discount_100` (đợt 12: 40 -> 50; đợt 29: 100)
- Vai trò: Thương mại, Xây dựng
- Mô tả trên thẻ: Khi xuất chiến: giảm 100 linh thạch khi mua lãnh địa chưa có chủ.
- Stage: `PURCHASE_QUOTE`
- Điều kiện: Đội xuất chiến, mua lãnh địa chưa chủ
- Logic: Giảm `rules.skills.purchaseDiscount` (100) từ giá mua gốc, chỉ khi chọn mua cấp 1 chưa có chủ. Không dùng trong capture hay nâng cấp.
- Kiểm thử: Giá 200 -> 100 khi mua; giá capture không đổi.

### 26. Tiểu Lộc Nam — SSR | Mộc | Chiến lực 5
- ID: `tieu-loc-nam`
- Registry key: `dice_adjust_2`
- Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: sau khi gieo, được đi thêm hoặc bớt tối đa 2 ô (ít nhất đi 1 ô); hồi chiêu 2 lượt.
- Stage: `ROLL_MODIFIER`
- Điều kiện: Đội xuất chiến người đang lượt
- Logic: Sau d6 chọn một số nguyên -2,-1,+1,+2; clamp bước tối thiểu 1; dùng thành công hồi chiêu 2 lượt (đợt 12, Toàn; trước 3). Không thêm modifier khác.
- Kiểm thử: Gieo 5 chọn +2 -> 7, hoặc -2 -> 3.

### 27. Bạch Lang — SR | Bách Tướng | Chiến lực 5
- ID: `bach-lang`
- Registry key: `guard_self_3`
- Vai trò: Trấn thủ
- Mô tả trên thẻ: +3 chiến lực khi trấn thủ.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Phòng thủ lãnh địa
- Logic: Source +3 nếu là garrison đang phòng thủ lãnh địa owner; không kích hoạt khi chỉ đi qua lãnh địa hoặc PvP trực tiếp. EVT24 tắt buff này.
- Kiểm thử: 5 -> 8 trước buff hệ.

### 28. Anh Hoa Yêu — SR | Mộc | Chiến lực 4
- ID: `anh-hoa-yeu`
- Registry key: `weaken_revive_reserve`
- Vai trò: Suy yếu, Hỗ trợ
- Mô tả trên thẻ: Giảm 1 chiến lực đối diện và +1 cho đồng minh có chiến lực gốc thấp nhất.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh; có thẻ đối diện
- Logic (đợt 5): -1 đối diện (debuff: bảo hộ chặn, Vũ Nữ giải trừ được); +1 cho đồng minh khác có chiến lực gốc thấp nhất (hòa thì slot nhỏ; không cần liền kề). Phần +1 là buff đồng minh nên bị Tuyết Nữ chặn và Trậm trừ được. Không có thẻ đối diện thì không kích hoạt cả hai phần. Không còn hậu chiến.
- Kiểm thử: đối diện 5 → 4; đồng minh yếu nhất (3) → 4.

### 29. Thanh Hành Đăng — SSR | Hỏa | Chiến lực 5
- ID: `thanh-hanh-dang`
- Registry key: `weaken_income`
- Vai trò: Suy yếu, kinh tế
- Mô tả trên thẻ: Giảm 2 chiến lực đối diện. Đội thắng trận bất kỳ (người chơi, lãnh địa, Yêu quái, Boss): +50 linh thạch.
- Stage: `BASE_MODIFIERS + POST_REWARD`
- Điều kiện: Battle mọi loại; thưởng khi đội thắng trận bất kỳ (đợt 37)
- Logic: -2 đối diện. Đội có thẻ (không bị phong ấn/ếch) thắng trận: +50 linh thạch từ hệ thống (`victoryIncomeCoins`), một lần mỗi trận. Áp dụng cho gặp mặt, EVT18, lãnh địa (cả công lẫn thủ, kể cả thắng khi trấn thủ rỗng), Yêu quái và Boss (cả người bị ép đánh). Handler `victoryIncome`.
- Kiểm thử: Thắng PvP trực tiếp nhận tối đa 100 từ đối thủ +50 từ hệ thống; thắng lãnh địa/Yêu quái/Boss +50, thua không.

### 30. Yêu Đao Cơ — SSR | Kim | Chiến lực 7
- ID: `yeu-dao-co`
- Registry key: `ambush_stronger_3`
- Vai trò: Phục kích
- Mô tả trên thẻ: +3 chiến lực khi đối diện có chiến lực cơ bản cao hơn.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Nếu đối diện có basePower nguyên gốc cao hơn source, cộng +3 cho source. Không xét lãnh địa/runtime.
- Kiểm thử: 7 gặp 8 -> 10; gặp 7 -> 7.

### 31. Bát Nhã — SR | Ám | Chiến lực 4
- ID: `bat-nha`
- Registry key: `seal_opposite`
- Vai trò: Phong Ấn
- Mô tả trên thẻ: Phong ấn kỹ năng chiến đấu của thẻ đối diện.
- Stage: `SEAL`
- Điều kiện: Mọi giao tranh
- Logic: Nếu đối diện có thẻ, tạo seal target. Trong battle hiện tại target không phát sinh modifier, hậu chiến (Tửu Thôn, Thanh Hành Đăng, Tu Tá, Đào Hoa) hoặc kỹ năng chiến đấu khác; thẻ bị phong ấn không tính là đã kích hoạt kỹ năng (Cô Hoạch Điểu/Phán Quan), còn thẻ phong ấn thì có. Yêu quái/Boss miễn phong ấn. Seal đồng thời không bị hủy vì source cũng bị seal. Không chặn base, runtime đã có, buff vùng, kỹ năng map.
- Kiểm thử: Bát Nhã đối diện Hắc Vô Thường: Hắc không cộng +2; cả hai seal nhau thì cả hai skill bị vô hiệu, seed power giữ nguyên.

### 32. Nhất Mục Liên — SSR | Phong | Chiến lực 5
- ID: `nhat-muc-lien`
- Registry key: `territory_shield` (đợt 12; trước là `protect_adjacent` bảo hộ đồng minh liền kề trong trận)
- Vai trò: Bảo hộ, Lãnh địa
- Mô tả trên thẻ: Khi xuất chiến: đặt lá chắn lên 1 lãnh địa của mình, lần thủ thua kế tiếp không bị chiếm hay hạ cấp (hồi chiêu 3 lượt); đối thủ tấn công lãnh địa của bạn bị khóa ngẫu nhiên 1 thức thần trong đội tấn công, kéo dài 2 lượt.
- Stage: `TURN_MANAGE` / trước khi gieo (action `shieldTerritory`), `POST_RESULT` (chiến tranh lãnh địa)
- Điều kiện: Đội xuất chiến người đang lượt, hết hồi chiêu, có lãnh địa
- Logic: Đặt lá chắn lên 1 lãnh địa của mình (`TerritoryState.shield`, công khai 🛡️). Mỗi người tối đa 1 lá chắn (đặt mới thì lá cũ mất). Lá chắn giữ tới lần phòng thủ thất bại kế tiếp (kể cả thua tự động vì trấn thủ rỗng), không hết hạn theo thời gian, vẫn giữ khi thẻ rời đội. Khi bên tấn công thắng: lá chắn tiêu hao, lãnh địa giữ nguyên chủ/cấp/trấn thủ (không có quyền tiếp quản, không hạ cấp); bên tấn công vẫn tính thắng trận và không phải nộp thêm phí (phí lúc tới đã nộp không hoàn). Lãnh địa đổi chủ thì lá chắn của chủ cũ vô hiệu. Hồi chiêu 3 tính từ lúc đặt.
- Khóa đội tấn công (đợt 37, Toàn): Nhất Mục Liên đang xuất chiến (không cần lá chắn, không hồi chiêu) và có người tấn công BẤT KỲ lãnh địa nào của chủ thẻ -> server chọn ngẫu nhiên 1 thẻ trong đội tấn công và khóa hẳn (`EVENT_CARD_LOCK`, nguồn `NHAT_MUC_LIEN`; `mapskills.ts sealAttacker`): vắng mặt ngay trận đó (vị trí trống), không dùng kỹ năng, không đổi vị trí, tới hết lượt cá nhân kế tiếp của người tấn công (tổng `sealFoeTurns` = 2 lượt, tính cả lượt tấn công). Mỗi trận 1 thẻ, nhiều bản không cộng. Đội tấn công chỉ có 1 thẻ thì không khóa. Trấn thủ rỗng vẫn khóa. Người tấn công thấy tên thẻ ngay (nhật ký riêng) và xếp lại các thẻ còn lại; người khác chỉ thấy tên ở kết quả trận (`PvpRecap.sealedDefinitionId`).
- Kiểm thử: Cấp 1 có lá chắn thua -> không có pending capture, lá chắn mất; cấp 2 thua -> không hạ cấp.

### 33. Huy Dạ Cơ — SSR | Quang | Chiến lực 5
- ID: `huy-da-co`
- Registry key: `step_coin_chance` (đợt 9; trước là `guard_toll_boost`)
- Vai trò: Kinh tế, trấn thủ
- Mô tả trên thẻ: Khi xuất chiến: mỗi ô đi qua có 25% nhận 30 linh thạch, càng ít linh thạch so với người khác thì tỉ lệ càng cao, ít nhất bàn là 100%. Khi trấn thủ: +2 chiến lực.
- Stage: `MOVING` + `BASE_MODIFIERS`
- Điều kiện: Kinh tế: CHỈ khi thẻ trong đội xuất chiến (Toàn chốt đợt 9b), lượt của owner, di chuyển bằng xúc xắc. Battle: garrison khi phòng thủ.
- Logic: Đã bỏ +25% phí qua đường. Mỗi bước của lần di chuyển bằng xúc xắc (tính cả ô dừng; số bước sau chỉnh xúc xắc; cả lần gieo thêm khi ra mặt 1/6) quay RNG server: nhận 30 linh thạch (`stepCoinAmount`) với tỉ lệ theo hạng linh thạch lúc đó (đợt 37, Toàn): người nhiều nhất 25% (`stepCoinChance`), ít nhất 100% (`stepCoinMaxChance`), ở giữa chia đều theo số người giàu hơn; bằng nhau thì cùng hạng. Ví dụ 4 người: 25/50/75/100%. Dịch chuyển, sự kiện đổi vị trí và bước tiến Tu Tá Chi Nam không tính. Một bản duy nhất (SSR). Battle giữ nguyên: +2 khi bảo vệ lãnh địa (EVT24 tắt).
- Kiểm thử: RNG cố định 0.1 với 4 bước -> +120; 0.3 -> 0 khi không ai giàu hơn; dự bị -> 0. Phí qua đường không đổi khi có Huy Dạ Cơ trấn thủ.

### 34. Hoa Điểu Quyển — SSR | Mộc, Phong | Chiến lực 5
- ID: `hoa-dieu-quyen`
- Registry key: `spring_pass_boost_2` (đợt 23, Toàn 2026-12-22; thay `warp_shrine_spring` dịch chuyển của đợt 12)
- Vai trò: Di chuyển, Cường hóa
- Mô tả trên thẻ: Khi xuất chiến: đầu lượt của bạn, 2 ô ngẫu nhiên thành Suối Linh Tuyền tới hết lượt. Đi qua Suối cũng nhận hiệu ứng ô, và bản thân +2 chiến lực ở trận kế tiếp.
- Stage: `MOVE` (đi bộ qua ô Suối Linh Tuyền) + `RUNTIME` (trận kế tiếp)
- Điều kiện: Ở đội xuất chiến lúc đi qua. Tính khi đi bằng xúc xắc hoặc bước tiến Tu Tá Chi Nam; dịch chuyển/sự kiện dời chỗ không tính là "đi qua".
- Logic: Đi qua ô Suối (20) thì nhận nguyên hiệu ứng ô (làm mới hồi chiêu, xóa hiệu ứng bất lợi) và nạp +2 (`rules.skills.springPassBoost`). Dừng đúng ô Suối thì ô xử lý như thường (một lần) và cũng nạp +2. +2 không cộng dồn, dùng hết ở trận kế tiếp mà thẻ này tham gia (thắng/thua đều hết; thắng tự động do trấn thủ rỗng không tiêu). Bị khóa kỹ năng/phong ấn thì trận đó không có +2.
- (Đợt 29) Đầu lượt của chủ, thẻ ở đội xuất chiến: `springBloomTiles` = 2 ô ngẫu nhiên tạm thành Suối Linh Tuyền cho MỌI người chơi. Hết lượt của chủ thì 2 ô đó trở lại như cũ (đợt 29b, Toàn). Không chọn Xuất phát, lãnh địa, Boss, ô đang là suối, và Khe Nứt đang giam người. Thẻ rời đội xuất chiến giữa lượt thì ô vẫn giữ tới hết lượt; chủ bỏ cuộc thì ô trở lại ngay khi sang lượt người khác. Lưu ở `Tile.bloom {ownerId, was}`; code `specialtiles.ts springBloom`; ô có dấu 🌸.
- Kiểm thử: Đi 19 -> 22 có thẻ: hồi chiêu được làm mới, thẻ nạp +2; dự bị: không. `tests/unit/round23.test.ts`.

### 35. Dĩ Tân Chân Thiên — SR | Phong | Chiến lực 5
- ID: `di-tan-chan-thien`
- Registry key: `reroll`
- Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: được gieo lại 1 lần, phải lấy kết quả mới; hồi chiêu 2 lượt.
- Stage: `ROLL_MODIFIER`
- Điều kiện: Đội xuất chiến người đang lượt
- Logic: Sau d6 được yêu cầu server tung lại d6 một lần. Bắt buộc dùng kết quả mới, kể cả thấp hơn hoặc giống cũ. Cooldown 2 lượt (đợt 29, trước 3) ngay khi server thực hiện reroll. Không cộng thêm modifier xúc xắc.
- Kiểm thử: 4 -> 2: di chuyển 2. 4 -> 4 vẫn tiêu cooldown.

### 36. Trậm — SR | Phong | Chiến lực 4
- ID: `tram`
- Registry key: `anti_buff_3`
- Vai trò: Khắc chế cường hóa
- Mô tả trên thẻ: Xóa tối đa 3 chiến lực mà đối diện được đồng đội của nó cộng bằng kỹ năng.
- Stage: `ANTI_BUFF + FINAL_POST_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Trừ tối đa 3 tổng điểm dương đến từ skill cường hóa của đồng minh khác cho đối diện (không gồm base/runtime/buff lãnh địa/buff tự thân). Không biến thành điểm âm. Tính trên ledger sau restriction, và cập nhật sau trigger Tỳ Mộc để tổng trừ không quá 3 trong battle; không chạy lại preliminary.
- Kiểm thử: Đối diện base 5 +2 vùng +4 đồng minh -> 8 sau trừ 3. Nếu chỉ +1 đồng minh -> xóa 1.

### 37. Liêm Dứu — SR | Thổ, Kim | Chiến lực 4
- ID: `liem-diu`
- Registry key: `dice_plus_2`
- Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: sau khi gieo, được đi thêm 2 ô; hồi chiêu 2 lượt.
- Stage: `ROLL_MODIFIER`
- Điều kiện: Đội xuất chiến người đang lượt
- Logic: Sau d6 chọn tăng đúng 2 bước hoặc bỏ qua; khi dùng hồi chiêu 2 lượt (đợt 12: 3 -> 2); không cộng modifier khác.
- Kiểm thử: Gieo 6 -> 8, đi qua START nếu cần. Dùng lượt t thì lượt t+1 không có, lượt t+2 có lại.

### 38. Bỉ Ngạn Hoa — SSR | Mộc, Ám | Chiến lực 5
- ID: `bi-ngan-hoa`
- Registry key: `mark_tile_vp` (đợt 9; trước là `preview_swap_steal`, đã bỏ xem/đổi chỗ và lấy 40)
- Vai trò: Bẫy, Khống chế
- Mô tả trên thẻ: Khi xuất chiến: ô bạn vừa rời nở hoa (chỉ 1 ô, dời theo bạn). Đối thủ dừng ở đó mất 1 VP, và trận kế tiếp mỗi thẻ của họ có 25% bị khóa kỹ năng.
- Stage: `MOVE` (khi chủ thẻ rời ô) + `LAND` (khi đối thủ tiến vào ô) + `ASSIGN` (đổi đội / trấn thủ: kiểm tra mất dấu)
- Điều kiện: CHỈ hoạt động khi thẻ ở đội xuất chiến (Toàn chốt đợt 9b, giữ ở đợt 11).
- Logic (đợt 11, Toàn 2026-12-21): Mỗi khi chủ thẻ RỜI ô đang đứng (gieo xúc xắc, dịch chuyển, sự kiện di chuyển/đảo vị trí, bước tiến Tu Tá) thì ô vừa rời bị đánh dấu, hiện hoa bỉ ngạn đỏ trên ô (`GameView.tileMarks`). Mỗi người chơi tối đa 1 dấu: rời ô mới thì dấu cũ dời sang ô vừa rời. Vào đội xuất chiến không tự đánh dấu (chờ lần rời ô kế tiếp). Đối thủ TIẾN VÀO ô có dấu (dừng tại ô sau xúc xắc, dịch chuyển, sự kiện, bước tiến Tu Tá, bị đảo vị trí; đi ngang không tính; người đã đứng sẵn ở ô lúc dấu xuất hiện không bị; chủ thẻ không bị) mất 1 VP thành tích (`rules.skills.markTileVpLoss`, tối thiểu 0; VP lãnh địa không bị trừ). Dấu KHÔNG biến mất sau khi kích hoạt, mỗi lần tiến vào đều mất VP. Dấu mất khi thẻ rời đội xuất chiến (về dự bị/trấn thủ) hoặc rời chủ (bán, giao dịch, bỏ cuộc).
- Khóa kỹ năng (đợt 23, Toàn 2026-12-22): người giẫm dấu còn nhận trạng thái `NEXT_BATTLE_SKILL_LOCK`. Ở trận kế tiếp (bất kỳ loại nào: PvP, lãnh địa, Yêu quái, Boss) mỗi thẻ ra trận của họ quay riêng 25% (`rules.skills.markSkillLockChance`, RNG server): trúng thì mất kỹ năng trong cả trận đó như bị phong ấn, chiến lực gốc và cộng hệ giữ nguyên. Vẫn dính dù VP đang là 0; giẫm nhiều lần không cộng dồn; hết sau 1 trận; Suối Linh Tuyền không xóa.
- Kiểm thử: Thẻ xuất chiến, chủ ở ô 9 đi tới 12 -> hoa ô 9; đi tiếp tới 15 -> hoa dời về ô 12. Thẻ dự bị rời ô không đánh dấu. Về dự bị/trấn thủ/bán -> mất dấu. Đối thủ đứng sẵn ở ô không bị; tiến vào VP 2 -> 1 -> 0 -> 0, dấu vẫn còn; chủ thẻ không bị. Engine: chủ gieo rời ô 6 -> dấu ô 6; đối thủ gieo tới ô 6 mất 1 VP, dấu còn.

### 39. Truy Nguyệt Thần — SR | Quang | Chiến lực 4
- ID: `truy-nguyet-than`
- Registry key: `dice_face_coins` (đợt 9; trước là `encounter_steal_30`, đã bỏ lấy 30 khi gặp mặt)
- Vai trò: Kinh tế
- Mô tả trên thẻ: Khi xuất chiến: mỗi lần gieo ra 1 hoặc 6, nhận 100 linh thạch và bản thân +2 chiến lực ở trận kế tiếp (không cộng dồn).
- Stage: `WAIT_ROLL` (ngay sau khi server gieo)
- Điều kiện: Thẻ thuộc đội xuất chiến, lượt của owner
- Logic: Mỗi lần server lắc d6 cho owner (lần gieo chính, lần gieo lại của kỹ năng reroll và các lần gieo thêm khi ra mặt 1/6, đợt 9b) mà mặt là 1 hoặc 6 (`rules.skills.diceFaceCoinFaces`) -> +100 linh thạch (đợt 37, trước 80; `rules.skills.diceFaceCoins`, qua pipeline trả nợ). Chỉnh +/- bước bằng kỹ năng xúc xắc không phải là lắc nên không tính. Nhiều bản không cộng dồn. Không hồi chiêu. Đợt 37: đồng thời bản thân được nạp +2 (`diceFaceBoost`) cho trận kế tiếp có thẻ tham chiến, không cộng dồn; bị phong ấn thì giữ lại cho trận sau. Thẻ hiện "+2!".
- Kiểm thử: Mặt 1 -> +100, mặt 6 -> +100, mặt 2–5 -> 0; 2 bản vẫn +100; dự bị -> 0.

### 40. Bất Tri Hỏa — SSR | Hỏa | Chiến lực 5
- ID: `bat-tri-hoa`
- Registry key: `middle_boost_2`
- Vai trò: Cường hóa
- Mô tả trên thẻ: Khi đứng giữa: mỗi đồng minh liền kề +2 chiến lực.
- Stage: `BASE_MODIFIERS`
- Điều kiện: Mọi giao tranh
- Logic: Chỉ ở slot 1, cộng +2 cho mỗi đồng minh liền kề có mặt; không tự buff.
- Kiểm thử: 8/5/6 -> 10/5/8. Nếu đặt ở slot biên không kích hoạt.

### 41. Lang Dạ Xoa Cơ — SSR | Quang, Ám | Chiến lực 6
- ID: `lang-da-xoa-co`
- Registry key: `guard_seal`
- Vai trò: Trấn thủ, Phong ấn, Miễn khống chế
- Mô tả trên thẻ: Khi trấn thủ: +2 chiến lực và phong ấn kỹ năng đối diện. Khi xuất chiến: không bị kẹt ở Khe Nứt Thời Không.
- Stage: `SEAL + BASE_MODIFIERS`; map `LAND` (ô Khe Nứt)
- Điều kiện: Phòng thủ lãnh địa (battle); đội xuất chiến (map)
- Logic: Battle như cũ: khi là garrison trong battle phòng thủ: tạo seal đối diện và +2 tự thân nếu source không bị seal; seal vẫn phát đồng thời. EVT24 chỉ tắt +2, không tắt seal. Không kích hoạt PvP trực tiếp hoặc tấn công lãnh địa. Map (đợt 12): khi ở đội xuất chiến, dừng ở Khe Nứt Thời Không thì không bị kẹt (vẫn được gieo thêm 1/6 nếu có); nếu đang kẹt mà đưa Lang Dạ Xoa Cơ vào đội xuất chiến thì được thả ngay (gieo bình thường).
- Kiểm thử: Base 6 phòng thủ -> 8; nếu bị Bát Nhã seal thì base 6, đối diện vẫn bị seal. Xuất chiến rơi vào ô 14 -> không kẹt; đang kẹt + đổi đội -> hết kẹt.

### 42. Linh Lộc Ngự Tiền — SSR | Thủy, Lôi | Chiến lực 7
- (Đợt 19, Toàn): đổi hệ Thủy + Kim → Thủy + Lôi.
- ID: `linh-loc-ngu-tien`
- Registry key: `attack_upgrade`
- Vai trò: Chiến đấu, Xây Dựng
- Mô tả trên thẻ: +2 chiến lực khi tấn công lãnh địa. Khi xuất chiến: giảm 60 linh thạch khi nâng cấp lãnh địa.
- Stage: `BASE_MODIFIERS + UPGRADE_QUOTE`
- Điều kiện: Tấn công lãnh địa; map active (nâng cấp khi đang đứng tại lãnh địa đó, đợt 3)
- Logic: Trong battle tấn công lãnh địa, source +2. Khi owner nâng cấp một lãnh địa mình sở hữu và source active, cho phép discount 60, không cộng discount khác.
- Kiểm thử: Base 7 ->9 khi tấn công; giá 300 ->240 khi dùng discount.

### 43. Thiên Chiếu — SSR | Quang | Chiến lực 7
- ID: `thien-chieu`
- Registry key: `light_link`
- Vai trò: Chiến đấu, Liên kết, Phá hòa
- Mô tả trên thẻ: Với mỗi đồng minh hệ Quang có mặt: đồng minh đó +1 và bản thân +1 chiến lực. Mọi cặp hòa của phe ta tính là thắng.
- Stage: `BASE_MODIFIERS` + `FINAL_COMPARE`
- Điều kiện: Mọi giao tranh (PvP gặp mặt, lãnh địa, Yêu quái, Boss); Thiên Chiếu có mặt và không bị phong ấn (Boss: không bị biến ếch)
- Logic: (1) Đếm các đồng minh khác source có element Quang (kể cả đa hệ), không bắt buộc liền kề. Mỗi thẻ đúng hệ +1, bản thân +1 cho mỗi đồng minh, max +2. (2) Đợt 12: ở bước so sánh cuối, mọi vị trí mà hai bên có thẻ và chiến lực BẰNG NHAU tính thắng cho phe có Thiên Chiếu (cả vị trí của chính nó). Hai phe cùng có Thiên Chiếu hiệu lực thì triệt tiêu: áp luật hòa thường (lãnh địa: phòng thủ; còn lại: hòa). Áp trước EVT07/Đào Hoa Yêu (chỉ đổi hòa thật về chiến lực, không đổi các vị trí thua được cứu thành hòa). Không đổi slot rỗng vs rỗng. Không đổi kết quả hòa tổng của trận (chỉ đổi từng vị trí; tổng tính lại theo số vị trí).
- Kiểm thử: Hai đồng minh Quang -> source 9, mỗi đồng minh +1. 3 vị trí hòa -> thắng 3; cả hai có -> hòa; bị Bát Nhã phong ấn -> không đổi.

### 44. Tu Tá Chi Nam — SSR | Lôi | Chiến lực 8
- ID: `tu-ta-chi-nam`
- Registry key: `pvp_move_2`
- Vai trò: Chiến đấu, Di chuyển
- Mô tả trên thẻ: Khi bạn thách đấu và thắng: được tiến tối đa 2 ô, không kích hoạt ô đến (vẫn nhận thưởng Xuất phát); 1 lần mỗi lượt.
- Stage: `POST_REWARD_MOVE`
- Điều kiện: PvP trực tiếp (gặp mặt, không phải tranh lãnh địa) thực sự thắng, owner là người thách đấu trong lượt của mình, chưa dùng trong lượt; không bị phong ấn
- Logic: Như cũ, nhưng (đợt 9) nếu bước tiến đi qua hoặc dừng ở START thì nhận đầy đủ hiệu ứng ô Xuất phát như di chuyển thường: linh thạch theo vòng bàn, Tọa Phu (nếu có), 1 thức thần ngẫu nhiên. Vẫn không kích hoạt ô dừng mới, không encounter mới, không tính bước cho Huy Dạ Cơ.
- Kiểm thử: Đang ô 27, chọn +2 -> ô 1, nhận thưởng START + 1 thẻ. Ô 10 +2 -> ô 12, không thưởng.

### 45. Phong Dương Quân — SSR | Hàn | Chiến lực 6
- ID: `lam-phong-quan`
- Registry key: `weaken_dice_minus`
- Vai trò: Di chuyển, Suy yếu
- Mô tả trên thẻ: Giảm 2 chiến lực đối diện. Khi xuất chiến: sau khi gieo, được đi bớt tối đa 2 ô (ít nhất đi 1 ô); hồi chiêu 2 lượt.
- Stage: `BASE_MODIFIERS + ROLL_MODIFIER`
- Điều kiện: Battle mọi loại; map active
- Logic: Battle -2 đối diện. Map sau d6: có thể giảm 1 hoặc 2 bước, tối thiểu 1; dùng thành công hồi chiêu 2 lượt. Không cộng modifier khác.
- Kiểm thử: Đối diện 7 ->5; gieo 4 chọn -2 ->2; gieo 1 không sử dụng được.

### 46. Cổ Lung Hỏa — R | Hỏa | Chiến lực 2
- ID: `co-lung-hoa` · Registry key: `summon_step_1` · Vai trò: Di chuyển, Triệu hồi
- Mô tả trên thẻ: Khi xuất chiến: sau khi gieo, nếu ô ngay sau điểm đến là ô Triệu hồi thì được đi thêm 1 ô.
- Stage: `ROLL_MODIFIER` · Điều kiện: thẻ ở đội xuất chiến, lượt của chủ.
- Logic: "Cách điểm đến dự kiến đúng 1 ô về phía trước" hiểu là ô (vị trí + kết quả gieo + 1) là ô Triệu hồi → lựa chọn +1 bước (tùy chọn). Dùng chung giới hạn 1 lần chỉnh xúc xắc/lượt với Sơn Thố, Liêm Dứu…; không hồi chiêu (`COOLDOWNS.summon_step_1 = 0`). Bot luôn chọn.
- Kiểm thử: đứng ô 3 gieo 4 (tới 7, ô 8 Triệu hồi) có lựa chọn +1 → dừng ô 8, nhận thẻ; gieo 3 không có lựa chọn.

### 47. Cổ Độc Sư — R | Ám | Chiến lực 2
- ID: `co-doc-su` · Registry key: `weaken_wood_2` · Vai trò: Suy yếu
- Mô tả trên thẻ: Mọi đối thủ hệ Mộc trong trận bị -2 chiến lực.
- Stage: `BASE_MODIFIERS` (debuff, Vũ Nữ giải trừ được). (Đợt 29, Toàn: thay hiệu ứng cũ "-1 mỗi đối thủ SR".)
- Logic: đếm cả 3 vị trí đối phương (không cần đối diện); mỗi thẻ hệ Mộc, kể cả thẻ hai hệ, bị -`woodWeakenAmount` = 2, không có trần tổng. Quái và hộ vệ Boss hệ Mộc cũng bị; Boss chính không có hệ nên không bị.
- Kiểm thử: đối thủ Mộc/Kim/Kim+Mộc → -2/0/-2.

### 48. Lý Ngư Tinh — R | Thủy | Chiến lực 2
- ID: `ly-ngu-tinh` · Registry key: `forced_move_immune` · Vai trò: Miễn khống chế
- Mô tả trên thẻ: Khi xuất chiến: không bị ép dừng hay ép di chuyển.
- Toàn gửi 2 dòng Lý Ngư Tinh; Toàn chốt CHỈ giữ hiệu ứng thứ 2 (bỏ hấp thụ debuff). Không có kỹ năng trong trận.
- Logic (chỉ khi ở đội xuất chiến): không bị lá phong Hồng Diệp chặn (lá không mất), không bị Khiêu Muội giữ lại, không thể bị chọn làm mục tiêu EVT14 Không Gian Đảo Chuyển, đứng yên khi EVT22 Âm Dương Đảo Loạn, không bị Khôi Lỗi Sư chọn (đợt 14). Không tính: Khe Nứt (giam, không phải di chuyển), sự kiện do chính mình chọn (EVT05, EVT14 khi mình rút).
- Kiểm thử: đi xuyên lá phong; không bị Khiêu Muội giữ; không có trong danh sách mục tiêu EVT14.

### 49. Hà Đồng — R | Thủy | Chiến lực 2
- ID: `ha-dong` · Registry key: `water_foe_growth` · Vai trò: Chiến đấu
- Mô tả trên thẻ: +1 chiến lực với mỗi đối thủ hệ Thủy trong trận.
- Stage: `BASE_MODIFIERS`. Đếm cả 3 vị trí đối phương (thẻ đa hệ có Thủy tính 1). Quái Yêu quái và hộ vệ Boss là thẻ nên có hệ; Boss chính không có hệ.

### 50. Khiêu Đệ — R | Bách Tướng | Chiến lực 2
- ID: `khieu-de` · Registry key: `loss_growth` · Vai trò: Tích lũy
- Mô tả trên thẻ: Mỗi trận tham gia mà thua: +1 chiến lực đến hết ván, mạnh nhất 7.
- Stage: `POST_RESULT`. "Thua giao tranh" = phe của Khiêu Đệ thua TRẬN (PvP gặp mặt, tranh lãnh địa cả công lẫn thủ, Yêu quái, Boss kể cả bị ép đánh); hòa không tính. Khiêu Đệ phải có mặt trong 3 vị trí và không bị phong ấn/biến ếch (luật hậu chiến). Lưu ở `runtimePowerBonus` của instance (đợt 29b, Toàn: gốc + tích lũy tối đa `lossGrowthTotal` = 7, tức +5; hệ lãnh địa, sự kiện, đồng minh vẫn cộng thêm ngoài mức 7; Tửu Thôn vẫn +3). Thẻ hiện "+N" cạnh chiến lực.

### 51. Thố Hoàn — R | Bách Tướng | Chiến lực 2
- ID: `tho-hoan` · Registry key: `bad_event_dodge_50` · Vai trò: May mắn
- Mô tả trên thẻ: Khi xuất chiến: 50% hóa giải sự kiện bất lợi do bạn rút hoặc do đối thủ nhắm vào bạn.
- "Sự kiện bất lợi" hiểu là: lá nhóm NEGATIVE bạn rút (EVT08–EVT12), và lá tương tác đối thủ chọn bạn làm mục tiêu: EVT13 cướp linh thạch, EVT15 nguyền, EVT16 phong tỏa lãnh địa của bạn, EVT17 đoạt thẻ. Không tính lá toàn cục (EVT19, EVT25), EVT14 (thuộc Lý Ngư Tinh), EVT18. Hóa giải = lá vào chồng bỏ, không có hiệu lực. RNG server `badEventDodgeChance` = 0.5.

### 52. Cửu Mệnh Miêu — R | Bách Tướng | Chiến lực 2
- ID: `cuu-menh-mieu` · Registry key: `pass_steal_25` · Vai trò: Trộm cắp
- Mô tả trên thẻ: Khi xuất chiến: đi lướt qua người chơi khác thì lấy 25 linh thạch của mỗi người.
- "Đi lướt qua" = ô trung gian trên đường đi bằng xúc xắc (không tính ô xuất phát và ô dừng). Mỗi người tối đa 1 lần mỗi lần đi; không tạo nợ. Không áp cho dịch chuyển, sự kiện, bước tiến Tu Tá.

### 53. Khiêu Muội — R | Bách Tướng | Chiến lực 2
- ID: `khieu-muoi` · Registry key: `pass_stop_30` · Vai trò: Khống chế, Bẫy
- Mô tả trên thẻ: Khi xuất chiến: đối thủ đi lướt qua ô của bạn có 30% phải dừng lại đó.
- Áp cho đối thủ đi bằng xúc xắc qua ô trung gian có chủ Khiêu Muội (thẻ ở đội xuất chiến; chủ không cần đang lượt). Dừng ở ô đó và xử lý ô đó như dừng bình thường (có thể gặp mặt chủ Khiêu Muội). Lá phong ở phía trước vẫn chặn trước nếu gặp trước. Lý Ngư Tinh miễn. `lastRoll.trapBy`.

### 54. Độc Nhãn Tiểu Tăng — R | Thổ, Quang | Chiến lực 3
- ID: `doc-nhan-tieu-tang` · Registry key: `mirror_debuff` · Vai trò: Phản đòn
- Mô tả trên thẻ: Khi bị kỹ năng đối phương hoặc Boss giảm chiến lực: mọi đối thủ cũng bị giảm bấy nhiêu, tối đa 3.
- "Bị giảm chiến lực" hiểu là tổng debuff từ KỸ NĂNG đối phương (gồm Trậm, Phán Quan) hoặc nội tại thường của Boss trên chính nó, sau bảo hộ/giải trừ. Không tính sự kiện, buff lãnh địa, biến ếch. X tối đa `mirrorDebuffMax` = 3. Phản đòn là debuff kỹ năng (Vũ Nữ đối phương không giải trừ được vì chạy sau; Hộ Hồn Linh Khúc miễn lần đầu). Không phản đòn dây chuyền; nhiều bản cùng phe không cộng.

### 55. Hồ Điệp Tinh — R | Bách Tướng | Chiến lực 2
- ID: `ho-diep-tinh` · Registry key: `ally_retrigger_40` · Vai trò: Hỗ trợ
- Mô tả trên thẻ: Kỹ năng cộng/trừ chiến lực của mỗi đồng minh có 40% phát thêm 1 lần.
- "Tái kích hoạt" hiểu là: với mỗi đồng minh khác đã kích hoạt kỹ năng (định nghĩa như Cô Hoạch Điểu), RNG server 40% (đợt 29, trước 25%) → mọi modifier cộng/trừ chiến lực của đồng minh đó được áp thêm 1 lần (nguồn ghi Hồ Điệp Tinh). Không lặp phong ấn, giải trừ, hồi sinh Đào Hoa, Thiên Chiếu hòa→thắng, kỹ năng bản đồ. Không tái kích hoạt chính modifier tái kích hoạt. Không được đếm thêm cho Cô Hoạch Điểu/Phán Quan (chạy sau). Bị phong ấn/ếch thì không có tác dụng; nhiều bản cùng phe chỉ 1.

### 56. Yêu Hồ — SR | Phong | Chiến lực 3
- ID: `yeu-ho` · Registry key: `fox_chain_7` · Vai trò: Chiến đấu, May rủi
- Mô tả trên thẻ: 50% được +1 chiến lực; thành công thì thử tiếp, tới khi trượt hoặc đạt 7 chiến lực.
- Stage: `BASE_MODIFIERS` (SELF). Mọi loại trận (PvP, lãnh địa, Yêu quái, Boss). RNG server `foxChainChance` = 0.5.
- Cách hiểu: "đạt tối đa 7 chiến lực" = chiến lực của Yêu Hồ (gốc 3 + tích lũy runtime + phần cộng) tối đa 7, tức tối đa +4 (`foxChainMaxPower`). Buff lãnh địa/đồng minh/sự kiện không tính vào mốc 7 và vẫn cộng thêm. Bị phong ấn/ếch thì không tung.
- Kiểm thử: chuỗi 0.1/0.4/0.9 → +2; luôn thành công → dừng ở 7; không RNG → không cộng.

### 57. Vạn Niên Trúc — SR | Mộc | Chiến lực 4
- ID: `van-nien-truc` · Registry key: `guard_wood_chance_3` · Vai trò: Trấn thủ
- Mô tả trên thẻ: Khi trấn thủ: 30% được +3 chiến lực, thêm 10% với mỗi thẻ hệ Mộc khác trong trận.
- Stage: `BASE_MODIFIERS` (SELF), chỉ khi phe mình phòng thủ lãnh địa (role DEFEND). Buff trấn thủ nên EVT24 Loạn Thế Tranh Hùng tắt.
- Cách hiểu: "mỗi thức thần hệ Mộc trong trận" = thẻ có hệ Mộc KHÁC chính nó, ở CẢ HAI phe (thẻ 2 hệ có Mộc tính 1). Tỉ lệ = 30% + 10% × số đó (tối đa 100%), RNG server.

### 58. Yên Yên La — SR | Hỏa | Chiến lực 5
- ID: `yen-yen-la` · Registry key: `foe_swap_2` · Vai trò: Khống chế
- Mô tả trên thẻ: Đánh với người chơi: sau khi công khai đội hình, đổi chỗ ngẫu nhiên 2 thẻ đối phương; thẻ bị đổi không thuộc hệ Quang hoặc Hỏa bị -1 chiến lực. Hồi chiêu 2 lượt.
- Đợt 14b (Toàn) thay kỹ năng cũ `anti_scout` (chặn dò xét, trước đây partial vì không có thẻ dò xét).
- Stage: `PREVIEW_REORDER`, ngay sau khi hai đội khóa/công khai, trước phong ấn nên không bị phong ấn/vô hiệu chặn. Handler `foeSwap` (mapskills.ts), gọi trong pvp.ts.
- Cách hiểu: áp cho trận giữa 2 người chơi (gặp mặt, EVT18, tranh lãnh địa — cả công lẫn thủ khi thẻ trấn thủ); KHÔNG áp Yêu quái/Boss (đội máy). Server chọn ngẫu nhiên 2 vị trí CÓ thẻ của đối phương (cần đối phương ≥ 2 thẻ, không thì không dùng và không tốn hồi chiêu). Hai phe cùng có Yên Yên La thì cả hai đổi, đồng thời, theo đội đã công khai. Hồi chiêu 2 lượt cá nhân (đợt 37, trước 3) của chủ (`COOLDOWNS.foe_swap_2`). Recap `PvpRecap.swaps`, màn kết quả ghi "Yên Yên La đổi chỗ vị trí X và Y".
- Đợt 37 (Toàn): mỗi thẻ bị đổi chỗ không thuộc hệ Quang hoặc Hỏa (`foeSwapSafeElements`; thẻ hai hệ chỉ cần một) bị -1 (`foeSwapWeaken`), xét riêng từng thẻ. Phần trừ đi cùng việc đổi chỗ nên không bị phong ấn chặn, nhưng tính là suy yếu (giải trừ được).

### 59. Yêu Cầm Sư — SR | Bách Tướng | Chiến lực 4
- ID: `yeu-cam-su` · Registry key: `dice_24_step_1` · Vai trò: Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: gieo ra 2 hoặc 4 thì được đi thêm 1 ô.
- Stage: `ROLL_MODIFIER`, thẻ ở đội xuất chiến, lượt của chủ. Mặt gieo (sau gieo lại, `diceStepFaces` = [2, 4]) → lựa chọn +1 bước (`diceStepPlus`). Dùng chung giới hạn 1 lần chỉnh xúc xắc/lượt (như Cổ Lung Hỏa), không hồi chiêu. Áp cả lần gieo thêm (1/6) nếu lượt chưa chỉnh xúc xắc. Bot không dùng.

### 60. Hải Phường Chủ — SR | Thủy | Chiến lực 4
- ID: `hai-phuong-chu` · Registry key: `pve_boost_2` · Vai trò: Săn quái
- Mô tả trên thẻ: +2 chiến lực khi đánh Yêu quái hoặc Boss.
- Stage: `BASE_MODIFIERS` (SELF), role PVE: Yêu quái, Boss (chủ động lẫn bị ép đánh). Không áp cho PvP.

### 61. Hấp Huyết Cơ — SR | Ám | Chiến lực 4
- ID: `hap-huyet-co` · Registry key: `poor_pvp_3` · Vai trò: Chiến đấu
- Mô tả trên thẻ: Đánh với người chơi: +3 chiến lực nếu bạn ít linh thạch hơn đối thủ.
- Stage: `BASE_MODIFIERS` (SELF). "PvP" = mọi trận giữa 2 người chơi: gặp mặt, EVT18, tranh lãnh địa (cả công lẫn thủ). So linh thạch hiện có của 2 chủ lúc xử lý trận (sau khi đã tự nộp phí qua đường); bằng nhau không tính. Nợ không tính.

### 62. Nhật Hòa Phường — SR | Quang | Chiến lực 4
- ID: `nhat-hoa-phuong` · Registry key: `close_loss_keep` · Vai trò: Hồi phục
- Mô tả trên thẻ: Đội có thẻ này thua người chơi khác 1-2: đối thủ không được cộng VP, lãnh địa không bị hạ cấp hay chiếm.
- Stage: `POST_RESULT` (đợt 29, Toàn; thay hiệu ứng cũ "mất VP thì hồi 1 VP, hồi chiêu 3").
- Logic: thẻ có mặt trong trận, không bị phong ấn/vô hiệu. Trận thua đúng 1 vị trí thắng, 2 vị trí thua (tính sau Đào Hoa Yêu/EVT07; 0-1, 0-2, 0-3 không tính) thì (đợt 29b, Toàn: tính cả giao tranh trực tiếp): giao tranh trực tiếp (gặp mặt, EVT18), dù chủ thẻ công hay thủ, người thắng không được +1 VP, linh thạch vẫn chuyển như thường; phòng thủ lãnh địa thì lãnh địa giữ chủ, cấp và trấn thủ, người thắng không được tiếp quản. Đi đánh lãnh địa người khác mà thua thì không có gì để giữ, phí vẫn nộp. Xét trước lá chắn Nhất Mục Liên (không tốn lá chắn). Không hồi chiêu. Kết quả ghi `PvpRecap.closeKept`. Không áp cho VP mất ngoài trận (dấu Bỉ Ngạn, sự kiện).

### 63. Khiêu Ca — SR | Bách Tướng | Chiến lực 4
- ID: `khieu-ca` · Registry key: `pve_loss_song_3` · Vai trò: Tích lũy
- Mô tả trên thẻ: Khi xuất chiến: mỗi lần có người thua Yêu quái hoặc Boss, tích 1 điểm. Đủ 3 điểm: +3 chiến lực ở trận kế tiếp.
- Cách hiểu: mỗi lần BẤT KỲ người chơi nào (kể cả chủ thẻ) thua trận Yêu quái hoặc Boss (kể cả bị ép đánh; hòa không tính), mọi Khiêu Ca đang ở đội xuất chiến của mọi người chơi +1 điểm, tối đa 3 (`songChargeNeed`). Điểm lưu trên instance (`CardInstance.songCharge`), không mất khi đổi đội, chỉ tích khi đang xuất chiến.
- Trận kế tiếp Khiêu Ca có mặt (mọi loại trận, cả khi trấn thủ) với đủ 3 điểm: +3 (SELF, `BASE_MODIFIERS`), sau trận điểm về 0. Bị phong ấn/vô hiệu/ếch thì không cộng và giữ điểm. Nếu chính trận đó thua Yêu quái/Boss thì sau khi dùng điểm được tích lại 1. Thẻ hiện "♪N".

### 64. Khôi Lỗi Sư — SR | Kim, Mộc | Chiến lực 5
- (Đợt 19, Toàn): chiến lực 3 → 4. (Đợt 28, Toàn): hồi chiêu 3 → 2. (Đợt 29, Toàn): chiến lực 4 → 5.
- ID: `khoi-loi-su` · Registry key: `puppet_move_1` · Vai trò: Khống chế, Di chuyển
- Mô tả trên thẻ: Khi xuất chiến: đẩy 1 người chơi khác trong phạm vi 3 ô tiến hoặc lùi 1 ô, người đó phải xử lý ô mới; hồi chiêu 2 lượt.
- Stage: kỹ năng bản đồ chủ động (action `puppetMove {targetId, dir}`), lượt của chủ, trước gieo hoặc bước quản lý (như lá phong); thẻ ở đội xuất chiến. Nút "🎎 Khôi Lỗi" ở cột kỹ năng bản đồ.
- Cách hiểu: "trong phạm vi 3 ô" = khoảng cách vòng ≤ 3 theo cả hai chiều (`puppetRange`). Chỉ người chơi KHÁC (không tự đẩy mình). Không chọn được: người có Lý Ngư Tinh xuất chiến (cưỡng chế di chuyển), người đang bị Khe Nứt giam. Đợt 37 (Toàn): người bị đẩy xử lý ô mới như chính họ dừng ở đó, tự chọn và có thời gian như lượt mình (`GameState.guest`): mua/bán, sự kiện, phí và tranh lãnh địa, Boss (cả bàn cùng đánh), Khe Nứt, thưởng Xuất phát khi tới ô 0. Không mở gặp mặt. Xong thì lượt của chủ thẻ tiếp tục đúng bước cũ. Vẫn tính rời ô/tiến vào ô cho dấu Bỉ Ngạn Hoa như mọi di chuyển khác. Hồi chiêu 2 lượt cá nhân của chủ: dùng ở lượt t thì sớm nhất lượt t+2 dùng lại. Bot: chỉ đẩy đối thủ vào lãnh địa cấp 1 trở lên của người khác hoặc Khe Nứt.

### 65. Thực Mộng Mô — SR | Bách Tướng | Chiến lực 3
- ID: `thuc-mong-mo` · Registry key: `dream_nullify` · Vai trò: Phong Ấn
- Mô tả trên thẻ: 70% khóa kỹ năng từng đối thủ; mỗi lần thành công, tỉ lệ còn một nửa.
- Stage: `SEAL` (cùng lúc phong ấn, bản thân bị phong ấn vẫn phát như phong ấn đồng thời). Lần lượt từng thẻ đối thủ trái → phải chưa bị phong ấn: RNG server < tỉ lệ thì thẻ đó bị vô hiệu (như phong ấn: mất mọi kỹ năng trong trận + hậu chiến, giữ chiến lực gốc/tích lũy/buff lãnh địa). Tỉ lệ bắt đầu 70% (đợt 37, trước 50%; `dreamNullifyChance`), mỗi lần thành công chia đôi (70 → 35 → 17,5%). Thẻ đã bị phong ấn bởi thẻ khác thì bỏ qua (không tốn lượt).
- Yêu quái/Boss miễn (như phong ấn). Tính là "đã kích hoạt kỹ năng" nếu vô hiệu được ít nhất 1 thẻ. Nhiều bản cùng phe chỉ tính 1. Trace: bước "Vô hiệu hóa".

### 66. Ngọc Tảo Tiền — SSR | Hỏa | Chiến lực 6
- ID: `ngoc-tao-tien` · Registry key: `surplus_transfer` · Vai trò: Chiến đấu, Hỗ trợ
- Mô tả trên thẻ: Thắng cặp của mình: 1 đồng minh khác được cộng phần chiến lực chênh lệch và thêm 2.
- Stage: POST_COMPARE (7e). So sánh tạm sau mọi modifier; nếu thắng đối diện (đối diện phải có thẻ) với chênh lệch d > 0 thì 1 đồng minh khác +d+2 (đợt 37, `surplusBonus`; ALLY_BUFF, bị hạn chế hỗ trợ/Trậm chặn như hỗ trợ thường).
- Cách hiểu: "chuyển" = CHÉP — Ngọc Tảo Tiền giữ nguyên chiến lực (đã thắng). Đồng minh nhận: ưu tiên đồng minh đang KHÔNG thắng có hiệu số gần 0 nhất (cứu được nhiều nhất); nếu mọi đồng minh đang thắng thì đồng minh hiệu số thấp nhất (hòa thì vị trí nhỏ). Trận Boss: so với chiến lực gốc Boss/hộ vệ (trước nội tại Boss).

### 67. Lưỡng Diện Phật — SSR | Lôi, Phong | Chiến lực 6
- ID: `luong-dien-phat` · Registry key: `duality_2` · Vai trò: Chiến đấu
- Mô tả trên thẻ: Thắng cặp của mình: 2 đối thủ còn lại -2 chiến lực. Thua: 2 đồng minh còn lại +2 chiến lực.
- Stage: POST_COMPARE (7e), cùng snapshot với #66. Thắng → -2 (ENEMY_DEBUFF, bảo hộ/giải trừ không chạy lại) cho các thẻ có mặt ở 2 vị trí còn lại phía đối phương; thua → +2 (ALLY_BUFF) cho đồng minh có mặt ở 2 vị trí còn lại. Hòa: không gì. Đối diện trống: không kích hoạt. Kết quả cặp của chính nó không tính lại. Trận Boss: so với chiến lực gốc Boss/hộ vệ.

### 68. Bì Sa Thiên Môn — SSR | Bách Tướng | Chiến lực 5
- ID: `bi-sa-thien-mon` · Registry key: `coin_seal_vp` · Vai trò: Kinh tế
- Mô tả trên thẻ: Khi xuất chiến: cứ nhận 200 linh thạch được 1 ấn ký; đủ 3 ấn ký nhận 1 VP.
- Stage: kinh tế, trong `credit()` (economy.ts `coinSeal`). Cách hiểu: "tích đủ 200" = tổng linh thạch NHẬN VÀO (mọi nguồn qua credit, kể cả phần tự trả nợ), không phải số dư; tiền tiêu không trừ tiến độ. Chỉ khi thẻ ở đội xuất chiến; tiến độ (`sealProgress`) và ấn ký (`seals`) lưu trên instance, không mất khi rời đội. +1 VP thành tích. Nhiều bản chỉ bản đầu tính. Thẻ hiện "印N".

### 69. Bất Tương Hồ Thiền — SSR | Bách Tướng | Chiến lực 5
- ID: `bat-tuong-ho-thien` · Registry key: `battle_dice_weaken_3` (đợt 37, Toàn; trước là `dice_face_power_3`) · Vai trò: Suy yếu
- Mô tả trên thẻ: Đầu trận, lắc 1 xúc xắc: ra 1 hoặc 6 thì mọi đối thủ -3 chiến lực.
- Stage: BASE_MODIFIERS. Mọi loại trận (người chơi, lãnh địa cả công lẫn thủ, Yêu quái, Boss). Không bị phong ấn/vô hiệu/ếch: server lắc 1 xúc xắc riêng cho trận, ra 1 hoặc 6 (`battleDiceFaces`) thì mọi thẻ đối thủ có mặt -3 (`battleDiceWeaken`, ENEMY_DEBUFF). Không liên quan xúc xắc di chuyển. Mặt lắc luôn ghi nhật ký; lắc trượt vẫn hiện 1 bước trong màn giao tranh.

## 4. Yêu cầu tích hợp và kiểm thử
1. Đối chiếu toàn bộ 69 ID và effectKey với seed đang dùng. Tạo bảng coverage: effectKey, handler stages, test case, implemented/partial/disabled. Không tạo thêm bản sao definition.
2. Viết test đơn vị cho từng thẻ ở mục 3. Mỗi thẻ ít nhất một điều kiện kích hoạt và một điều kiện không hợp lệ. Kiểm tra cả map-only và battle-only.
3. Test kết hợp: Bát Nhã vs Diêm Ma (seal đồng thời, nhánh suy yếu bị hủy); Cô Hoạch Điểu + Phán Quan (Phán Quan xét sau phần tăng của Cô Hoạch Điểu); Tuyết Nữ vs Bất Tri Hỏa; (đợt 12: không còn thẻ bảo hộ trong trận) Vũ Nữ xóa mọi debuff trên bản thân + 1 đồng minh ngẫu nhiên; Thiên Chiếu đổi hòa thành thắng; Trậm không xóa +2 lãnh địa; Tỳ Mộc chỉ tính sơ bộ một lần; dual-element không cộng buff gấp đôi.
4. Test map: Sơn Thố + Liêm Dứu không stack, reroll dùng kết quả mới; cooldown hết ở lượt đúng; Thiết Thử không giảm capture; Giác đổi mặt đối diện; Hoa Điểu Quyển đi qua Suối nhận hiệu ứng và +2 trận kế; lá phong Hồng Diệp chặn đối thủ đầu tiên; lá chắn Nhất Mục Liên; Lang Dạ Xoa Cơ không bị kẹt Khe Nứt; Truy Nguyệt +100 khi ra 1/6 (cả gieo lại, gieo thêm); Huy Dạ Cơ chỉ khi xuất chiến; dấu Bỉ Ngạn mất khi rời đội xuất chiến; không đi vượt START hai lần, Tu Tá không kích hoạt ô mới.
5. Test hậu chiến: Tửu Thôn không tăng sau thắng ô trống; PvP hòa không thưởng; Thanh Hành Đăng +50 mọi trận thắng; Đào Hoa cứu đúng 1 vị trí (sau EVT07), không cứu khi bị phong ấn/biến ếch; seal ngăn skill hậu chiến; không có vòng lặp/hành động lặp. (Không còn test nghỉ/phục hồi và trộm tiền.)
6. Chạy unit test và integration hiện có, báo số pass/fail và đúng tên effectKey chưa triển khai. Không tuyên bố đủ 69 nếu thiếu handler hoặc test. Chỉ đọc file nguồn liên quan, không tạo lại game, không thay UI ngoài phạm vi. Cập nhật PROJECT_STATE.md.

## 5. Ghi chú cân bằng
Đây là thông số chơi thử, chưa qua playtest. Các quy ước cụ thể về hồi chiêu, bảo hộ, giải trừ, tie, giới hạn trộm, preview và việc chỉ di chuyển hậu chiến trong lượt owner được bổ sung để tránh mơ hồ khi lập trình. Không tự điều chỉnh chiến lực/hiệu ứng khác. Nếu có xung đột với luật đang chạy, báo tên rule và đề nghị quyết định trước khi sửa rộng.
