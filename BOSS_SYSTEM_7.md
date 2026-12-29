# ZOMJ BG — BOSS SYSTEM 7
## Đặc tả 7 Boss Thế Giới | V0.3.0 — Playtest

Dành cho Claude Desktop / Claude Code. Tài liệu triển khai thiết kế đã trao đổi cho Bách Quỷ Kỳ Trận, không phải mã nguồn hay báo cáo đã chạy test.

## 0. Phạm vi và nguồn chân lý

- Giữ board 28 ô, 4 lãnh địa ngẫu nhiên, 2 ô Boss (index 7, 20 theo map ban đầu), 2–6 seat, 1 xúc xắc, 3v3 một lần so chiến lực. Không mở thêm ô, không xây RPG có HP/tốc độ/mana/lượt đánh, không thêm khắc chế hệ.
- Đọc file này, phần liên quan trong CLAUDE.md, data/rules.json, SHIKIGAMI_SKILLS.md, EVENT_SYSTEM_25.md và PROJECT_STATE.md (nếu có). Xác định state/engine/data thực tế trước khi sửa.
- File này thay mô hình Boss cố định [5,6,7] và lựa chọn độ khó cũ bằng Boss tier tự động tăng theo vòng bàn, 7 nội tại Boss, spawn/respawn và thưởng theo vị trí. Giữ nguyên các luật không thuộc Boss. Không đổi yêu quái thường, PvP, lãnh địa, deck 25 sự kiện hoặc 45 definition thẻ ngoài điều chỉnh tích hợp đã mô tả.
- Dùng tên tiền hiển thị hiện có (Linh Ngọc/Linh Thạch); chỉ một trường coins. VP Boss là achievementVP; không thay điểm lãnh địa.
- Hệ và tên hộ vệ dùng cho nhận diện/art placeholder, không tạo khắc chế, không thêm vào seed thức thần. Cơ chế dưới đây là thiết kế tabletop riêng từ lore người dùng đưa, không sao chép tài sản hay bộ kỹ năng RPG thương mại. Giữ art placeholder nguyên bản đến khi owner import tài sản có quyền sử dụng.
- Đồng bộ hai kỹ năng đã yêu cầu sửa: Diêm Ma không chọn 3 lá event; Truy Nguyệt Thần không trộm 40 sau PvP thắng. Xem EVENT_SYSTEM_25.md §6.1. Nếu owner đã chốt phiên bản mới hơn khác đặc tả, giữ bản đã chốt và báo khác biệt, không tự hồi sinh skill cũ.

## 0.1 Hệ được cộng khi đánh Boss (đợt 23, Toàn 2026-12-22)

Thẻ của người chơi thuộc hệ hợp với Boss được +1 chiến lực (`data/bosses.json favoredBonus`, `favoredElements`). Thẻ 2 hệ cùng hợp vẫn chỉ +1. Thẻ thứ hai đứng đối diện Boss chính cũng được +1. Áp dụng cho cả người tới Boss lẫn người bị kéo vào đánh. Hộ vệ và Boss không được cộng.

| Boss | Hệ +1 |
|---|---|
| Hoang Cốt Lâu | Quang, Thổ |
| Địa Thổ Chu | Hỏa, Thủy |
| Lung Xa | Bách Tướng, Lôi |
| Thận Khí Lâu | Mộc, Thổ |
| Địa Chấn Niêm | Mộc, Kim |
| Quỷ Linh Ca Kỹ | Ám, Kim |
| Dạ Hoang Thần | Quang, Lôi |

Các dòng về Hoa Điểu Quyển (rút 2, bảo hộ) và Bỉ Ngạn Hoa (preview) bên dưới là bản cũ; kỹ năng hiện tại xem SHIKIGAMI_SKILLS.md #34 và #38.

## 1. Danh sách chính thức

| ID | Boss | Hệ nhận diện | Hộ vệ | effectKey | Nội tại |
|---|---|---|---|---|---|
| BOSS01 | Hoang Cốt Lâu | Ám | Cốt binh | smoke_suppress | Tử Vụ Bao Phủ: cả đội -1, lá có basePower cao nhất không nhận buff từ đồng minh. |
| BOSS02 | Địa Thổ Chu | Thổ | Độc chu | venom_spawn | Độc Sào Sinh Sôi: lá basePower thấp nhất -2; mỗi vị trí hộ vệ đang thua sơ bộ được +1 nhờ một nhện bổ sung. |
| BOSS03 | Lung Xa | Mộc | Oa yêu | frog_transform | Oa Hóa Chi Thuật: biến ngẫu nhiên một thức thần thành ếch, khóa skill battle, -1 chiến lực. |
| BOSS04 | Thận Khí Lâu | Thủy | Hải linh ảo ảnh | mirage_guard | Hải Thị Huyễn Cảnh: ẩn bonus ngẫu nhiên 0–2 của một vị trí hộ vệ đến lúc khóa đội hình. |
| BOSS05 | Địa Chấn Niêm | Thổ | Nham linh | quake_crush | Địa Mạch Chấn Động: Boss chính +2; lá basePower cao nhất phía người chơi -3. |
| BOSS06 | Quỷ Linh Ca Kỹ | Phong | Âm linh nhạc công | chorus_protect | Hộ Hồn Linh Khúc: hai vị trí hộ vệ +1 và miễn giảm chiến lực từ skill đối phương. |
| BOSS07 | Dạ Hoang Thần | Quang | Thiên âm linh | echo_support | Thiên Âm Phản Chấn: mỗi nguồn buff đồng minh hợp lệ lên một thức thần làm vị trí Boss đối diện +1, tối đa +2/vị trí. |

Không có mechanic giải đố, chọn nốt nhạc, ghi nhớ, quick-time hay minigame ở BOSS07. Dùng đúng phiên bản phản cường hóa cuối cùng.

## 2. Tăng độ khó theo vòng bàn

Vòng bàn (tableRound) bắt đầu ở 1, tăng sau khi toàn bộ seat đã hoàn thành lượt (kể cả lượt pass/skip do event hoặc offline theo luật phòng). Không dùng ownTurnCount, tổng lượt cá nhân, VP hay độ hiếm đội hình để tăng tier.

Thông số mặc định, đặt trong rules config:

| Thuộc tính | EARLY | MID | LATE |
|---|---:|---:|---:|
| Vòng bắt đầu (inclusive) | 1 | 6 | 13 |
| Vòng kết thúc (inclusive) | 5 | 12 | Hết trận (>12) |
| BasePower Boss chính | 6 | 8 | 9 |
| BasePower 1 hộ vệ | 4 | 5 | 6 |
| Số hộ vệ cánh trái | 1 | 2 | 2 |
| Số hộ vệ cánh phải | 1 | 1 | 2 |
| Tổng số hộ vệ trước nội tại | 2 | 3 | 4 |
| Bonus mỗi hộ vệ bổ sung trong nhóm | 1 | 1 | 1 |
| Coins thưởng cơ bản | 100 | 150 | 200 |
| VP thắng (đợt 35: 1, trước 2) | 1 | 1 | 1 |
| Card thắng | 1 SR | 1 SR | 1 SR |

- Tier = tier có startRound lớn nhất mà startRound <= currentTableRound. Nếu phòng kết thúc sớm, không tự ép sang LATE. Nếu custom room dài hơn 20 vòng, giữ LATE từ vòng 13 trở đi; các ngưỡng là absolute, không scale tỷ lệ theo số vòng tối đa.
- Boss đang sống tự tăng tier khi ROUND_END chuyển sang vòng mới. Boss vừa sinh dùng tier hiện tại. Không giảm sức mạnh theo số lần thua. Không chỉnh tier trong khi battle đang resolve.
- Không cho host/player chọn difficulty Boss. Có thể cấu hình giá trị playtest ở server/config, không sinh thêm luật phòng có độ khó Boss.
- Cả 7 Boss dùng cùng tier. Khác biệt chỉ đến từ nội tại; không thêm multiplier theo hệ.

### 2.1. Nhóm hộ vệ: tăng số lượng nhưng giữ 3 cặp

Các slot index cố định: 0 = cánh trái, 1 = Boss chính, 2 = cánh phải. Người chơi được xếp 3 thẻ hợp lệ vào chính 3 slot tương ứng. Không xáo vị trí Boss chính. Mỗi cánh là một battle unit tổng hợp, dù UI thể hiện 1 hoặc 2 hộ vệ vật lý.

Công thức chiến lực gốc của cánh:

`guardSlotBasePower = guardBasePower + (guardCount - 1) * extraGuardPower`

| Tier | Slot 0 | Slot 1 | Slot 2 | Tổng base |
|---|---|---|---|---:|
| EARLY | 1 hộ vệ = 4 | Boss = 6 | 1 hộ vệ = 4 | 14 |
| MID | 2 hộ vệ = 6 | Boss = 8 | 1 hộ vệ = 5 | 19 |
| LATE | 2 hộ vệ = 7 | Boss = 9 | 2 hộ vệ = 7 | 23 |

- Số baseline chưa gồm nội tại. Ví dụ BOSS05 tại LATE có [7,11,7] trước skill player; BOSS06 tại LATE có [8,9,8].
- GuardGroup là một unit cho mọi handler, một target, một slot thắng/thua. Không nhân debuff theo từng hộ vệ, không tạo thêm lượt/slot/thẻ. Buff nhóm không phải support SKILL; basePower đã gồm số hộ vệ baseline, do đó Trậm/Tuyết Nữ không xóa phần này.
- Tam Vỹ Hồ/Hắc Vô Thường/Yêu Đao Cơ so **basePower của cả battle unit đối diện**, không so từng hộ vệ và không so nội tại +2, bonus ảo ảnh hay nhện sinh thêm.
- Nhện BOSS02 chỉ là reinforcement tạm sau sơ bộ, không sửa guardCount baseline hay basePower. UI có thể hiện +1 nhện/nhóm, effective guard count trong trận có thể lên 6 ở LATE (4 baseline + tối đa 2). Chỉ tạo token/icon minh họa, không có instance card/slot riêng.

### 2.2. Config tham chiếu (để tạo data/bosses.json và rules.json)

```json
{
  "bossSystemVersion": 3,
  "tileIndices": [7, 20],
  "tiers": [
    {"id":"EARLY","startRound":1,"bossBasePower":6,"guardBasePower":4,"guards":[1,1],"coins":100},
    {"id":"MID","startRound":6,"bossBasePower":8,"guardBasePower":5,"guards":[2,1],"coins":150},
    {"id":"LATE","startRound":13,"bossBasePower":9,"guardBasePower":6,"guards":[2,2],"coins":200}
  ],
  "extraGuardPower": 1,
  "winVP": 2,
  "winCardRarity": "SR",
  "fallbackRarity": "R",
  "fallbackCoins": 50,
  "bonusCorePlusOneGuard": 50,
  "bonusSweep": 100,
  "minWinningSlots": 2,
  "bossSelectionTimeoutSeconds": 12,
  "respawnPolicy": "NEXT_TABLE_ROUND"
}
```

Đây là một block config minh họa; hợp nhất với schema hiện có, không tạo hai nguồn cho bossWinVP (dùng field gốc gameEnd.bossWinVP hoặc một adapter thống nhất), không để số trong data/bosses.json và code handler lệch nhau. Giữ maxActionSeconds của phase quyết định đánh/bỏ qua, battleSelectionTimeoutSeconds 12 mặc định.

## 3. Boss xuất hiện, tồn tại và hồi sinh

### 3.1. Khởi tạo
- Khi STARTING, server chọn 2 Boss khác nhau trong pool 7, bằng RNG seeded, không hoàn lại; gán theo thứ tự tileIndex. Mỗi Boss spawn có bossInstanceId duy nhất, definitionId, tileIndex, spawnedAtRound, state=AVAILABLE.
- Để phù hợp bản đồ đã có 2 tile, không thêm tile thứ ba. Hai ô có thể hiển thị cùng tier nhưng không cùng definition.
- Cả tên, tier, nội tại, base đội hình (trừ phần ảo ảnh giấu theo §5.4) và reward đều công khai. Không rút từ pool thức thần. Không có boss HP tích lũy.

### 3.2. Thách đấu
- Chỉ người đang lượt, tới ô Boss trong TILE_ACTION đủ điều kiện được quyết định đánh hoặc bỏ qua. Đi ngang, đứng lại khi skip roll, hoán đổi/teleport không activate hoặc click trực tiếp từ xa không mở trận.
- Một lượt tối đa 1 battle. Nếu đã battleUsed=true, không cho đánh tiếp hoặc mở encounter PvP bổ sung. Nếu ô Boss đang DEFEATED_WAIT, hiển thị chưa hồi sinh, không mở trận.
- Được phép đánh nếu đội active sau kiểm tra có ít nhất 1 card đủ điều kiện. Có thể dùng tối đa 3, slot thiếu tự thua trước unit Boss (giữ rule slot trống). Không lấy thẻ garrison mà chưa đổi assignment lúc được phép. Không dùng thẻ rest/event-lock.
- Timeout lựa chọn đánh/bỏ qua: mặc định bỏ qua. Sau khi đã xác nhận đánh, khóa pending battle; timeout xếp đội: giữ thứ tự active hợp lệ, các slot thiếu để trống. Cho đổi thứ tự đội active theo battle selection hiện có (không tự cấp thẻ hoặc bỏ lock).
- Khi khóa battle thật: mark battleUsed, lock bossInstanceId/resolutionId, snapshot tier, squad, status event. Consume NEXT_BATTLE theo EVENT_SYSTEM_25.md. Không consume khi bỏ qua/timeout trước accept, khi boss đã chết hoặc không có card eligible.
- Nếu bỏ qua hoặc boss đang chờ hồi sinh, luật OPTIONAL_ENCOUNTER thông thường vẫn có thể áp dụng nếu lượt chưa battle và di chuyển bình thường thật sự dừng cùng ô; nếu đánh Boss thì không còn encounter. EVT05 luôn suppress encounter như đặc tả event.

### 3.3. Kết thúc và respawn
- WIN: thưởng đúng một lần, set boss state=DEFEATED_WAIT và respawnAtRound=currentTableRound+1. Không có người thứ hai đánh Boss vừa chết trong phần còn lại của vòng. Đây là trạng thái chung cho tất cả seat.
- LOSS/DRAW: Boss còn sống, tiếp tục AVAILABLE trong cùng vòng; giữ definitionId, bossInstanceId, không có HP hoặc modifier tích lũy. Một lần đánh sau có encounterId, RNG tạm mới (không retry trên encounter cũ). Người thua không đánh lại cùng lượt.
- ROUND_END -> kiểm tra game-over bằng luật hiện hành -> nếu chưa hết trận, tăng tableRound, respawn các tile đến hạn, cập nhật tier. Không respawn nếu game kết thúc.
- Nếu một hoặc cả hai Boss bị đánh bại: tại cùng transaction vòng mới, lấy pool loại cả hai definition đã xuất hiện ở hai ô ngay trước respawn (kể cả ô còn sống), loại thêm Boss đã được chọn trong batch. Chọn seeded RNG theo tileIndex tăng dần. Pool 7 đủ để không trùng; không bảo đảm cả 7 xuất hiện trong mỗi ván.
- Khi qua vòng mới không có Boss bị đánh bại: không rút Boss khác; chỉ đổi tier nếu tới mốc.
- Không có reward chia sẻ cho người đến trước nhưng chưa thắng, không cộng dmg giữa các người chơi, không boss loot drop trên đường.

## 4. Kết quả giao tranh, thưởng và thất bại

### 4.1. Rule kết quả Boss
So 3 cặp cùng index sau FINAL_COMPARE. Điểm bằng nhau là hòa vị trí, slot người chơi trống tự thua, không có slot Boss trống. Đếm playerWins và bossWins:
- playerWins >= 2: WIN.
- bossWins >= 2: LOSS.
- Còn lại: DRAW (1-1-1, 1 thắng + 2 hòa, 2 hòa + 1 thua, 3 hòa). Không thưởng trong DRAW.
- Ngoại lệ Boss này yêu cầu thắng ít nhất 2 vị trí, kể cả khi rule PvP/PvE chung hiện dùng “nhiều vị trí thắng hơn”. Không thay cách tính của trận khác. Đây là quy ước cụ thể hóa luật thắng 2/3 của Boss; cần ghi rõ trong PROJECT_STATE.md.

### 4.2. Thưởng bổ sung vì thắng Boss chính (không stack)
Chỉ nếu overallResult=WIN. Dựa vào kết quả **cuối cùng** slot 1, không tính thắng sơ bộ.
| Kết quả | Coins bonus | VP bonus | Card bonus |
|---|---:|---:|---:|
| Thắng 2 vị trí hộ vệ, Boss chính thua/hòa | 0 | 0 | 0 |
| Thắng Boss chính và đúng 1 vị trí hộ vệ (hộ vệ còn lại thua/hòa) | 50 | 0 | 0 |
| Thắng cả 3 vị trí | 100 | 0 | 0 |

- Tổng coins = tier.coins + đúng 1 bonus (0/50/100); thắng cả 3 không cộng thêm +50 rồi +100. Không bắt buộc thắng Boss chính.
- Mọi WIN đều +2 achievementVP và đúng 1 reward SR bất kể tier, không VP theo hộ vệ. Dùng standard credit pipeline (trả nợ toll trước nếu bật); không chuyển tiền từ tài khoản Boss, không coi như PvP.
- Reward card: random đều từ definition SR hợp lệ theo cap R8/SR3/SSR1; ưu tiên reserve instance mới. Nếu pool SR hết -> 1 R; nếu R hết -> 50 coins thêm; không rút SSR và không bỏ quà âm thầm. Không gọi SUMMON_DRAW, Hoa Điểu Quyển không rút 2. Không dùng trọng số vùng của ô triệu hồi.
- LOSS: không mất coins/VP, không nhận card. Nếu rest room bật, chọn 1 thẻ đã thua vị trí của mình nghỉ đến hết lượt cá nhân tiếp theo; UI timeout chọn slot thua có card đầu tiên. Nếu chỉ có slot trống thua và không có card thua, không tạo rest. Dùng POST_REST để Đào Hoa Yêu có thể phục hồi theo luật skill.
- DRAW: không thưởng, không rest. Không đặt cooldown dài cho người chơi ngoài rest gốc.
- POST_RESULT/POST_REWARD/POST_REST phải commit idempotent theo battleId. Thắng chỉ Boss, không kích hoạt PvP reward, steal, victory_growth hoặc pvp movement.
- VP và game-over: kiểm tra ở mốc engine đã có (ROUND_END), không kết thúc trận giữa credit/grant/respawn. Không đổi giới hạn 20 vòng/30 VP nếu còn là config đã chốt.

### 4.3. Ví dụ
LATE: [7,9,7] trước nội tại. Người chơi đạt [8,8,8] sau toàn bộ modifier => W/L/W, WIN 200 coins +2 VP +1 SR. [8,10,7] => W/W/T, WIN 250 coins +2 VP +1 SR. [8,10,8] => W/W/W, WIN 300 coins +2 VP +1 SR. [8,9,7] => W/T/T, DRAW không thưởng. Nếu pool SR/R đều hết, ba kết quả WIN nhận thêm 50 coins fallback.

## 5. Đặc tả từng nội tại

Quy ước chung: đối tượng highest/lowest chọn trong card player đã khóa, có thật và eligible, dùng basePower gốc (không event, runtime, hỗ trợ hoặc biến hình), nếu hòa chọn slot index thấp nhất. Card không còn skill nhưng có mặt vẫn là mục tiêu. Không chọn reserve, garrison, resting card hoặc slot trống. Mỗi nội tại 1 lần ở stage quy định, có thể tạo nhiều modifier khác target nhưng không lặp. Chủ thể của Boss trait là bossInstanceId; nội tại không phụ thuộc việc Boss chính thắng/thua vị trí.

### 5.1. BOSS01 — Hoang Cốt Lâu / Tử Vụ Bao Phủ
- effectKey: smoke_suppress
- params: allPlayerPowerDelta=-1, supportBlockTarget=HIGHEST_BASE_POWER.
- PROTECT_AND_RESTRICT: gắn BLOCK_ALLY_SUPPORT lên một card có basePower cao nhất. Card này không được nhận buff chiến lực SKILL dương từ đồng minh khác, gồm cả buff muộn của Tỳ Mộc; tự buff, EVENT, runtime vẫn giữ. Không tắt skill của card mục tiêu và không cấm card ấy hỗ trợ người khác.
- BASE_MODIFIERS: thêm -1 ordinary BOSS_SKILL lên từng card player có mặt, kể cả target supportBlock. Bảo hộ/giải trừ có thể ngăn/xóa -1, không xóa restriction.
- Ví dụ base [7,5,4], không skill bảo hộ: thành [6,4,3]; nếu Bất Tri Hỏa ở giữa buff +2 hai bên, lá đầu bị block, lá phải vẫn +2.
- Test: base cao nhất hòa 7/7 -> slot 0 block; Nhất Mục Liên bảo hộ card slot 0 ngăn -1 nhưng không ngăn block; EVT06 +2 vẫn có dù bị block. Không khóa luôn kỹ năng player.
- UI: khói mờ ngắn toàn đội; badge “-1”, “Không nhận hỗ trợ” trên đúng mục tiêu, không cần animation kéo dài.

### 5.2. BOSS02 — Địa Thổ Chu / Độc Sào Sinh Sôi
- effectKey: venom_spawn
- params: poisonPowerDelta=-2, poisonTarget=LOWEST_BASE_POWER, reinforcePerLosingGuard=1, maxExtraSpiders=2.
- BASE_MODIFIERS: -2 ordinary BOSS_SKILL cho card basePower thấp nhất. Đây là giảm điểm trong một battle, không có HP hoặc DOT/độc qua lượt.
- PRELIMINARY_COMPARE: chụp snapshot điểm hai đội sau xử lý protection, restrictions, cleanse, anti-buff và event. Hai slot guard 0/2 đang thua vị trí (player card có mặt và playerPower > guardPower) mỗi slot được thêm đúng 1 nhện +1 ở PRELIMINARY_TRIGGER.
- Nếu hòa hoặc guard đang thắng, không summon. Không summon cho slot Boss chính; không summon do slot trống. Tối đa hai nhện thêm/trận. Tăng bằng BOSS_TRAIT dương, không thay basePower. Cùng dùng snapshot với Tỳ Mộc (resolve đồng thời); không tính lại preliminary, không sinh thêm vì kết quả đổi.
- Ví dụ MID baseline [6,8,5]; preliminary player [7,7,6] => guard 0 và 2 cùng thua, Boss sau reinforce [7,8,6], hai vị trí đang thua thành hòa; chốt sau khi áp dụng buff muộn player.
- Test: chỉ slot trái thua -> +1 trái; cả hai thua -> cả hai +1; hòa không +1; card poison bị protect không -2; Vũ Nữ xóa đúng poison nếu eligible; Tỳ Mộc +1 và reinforce +1 cùng snapshot, không trigger lần hai.
- UI: icon nhện cạnh guard, thêm +1 trên ledger, không phát sinh slot hoặc card mới.

### 5.3. BOSS03 — Lung Xa / Oa Hóa Chi Thuật
- effectKey: frog_transform
- params: randomTargets=1, powerDelta=-1, disableBattleSkill=true.
- Sau FINAL_LOCK và trước stage SEAL: server RNG chọn đều 1 trong player card hợp lệ; lưu target instanceId vào battle snapshot. Không cho chọn lại, không đổi assignment; reveal kết quả trước animation so điểm.
- Gắn TRANSFORM_FROG đến hết battle. Đây là trạng thái control riêng, không phải card rest, event-lock, không phải seal thông thường. Card vẫn có basePower/runtime/element, vẫn được tính có mặt và adjacency; vẫn nhận buff ally/event nếu không có restriction khác.
- Target không phát sinh bất kỳ nhánh skill battle nào, kể cả SEAL và POST_RESULT/POST_REWARD/POST_REST. Vì biến hình xảy ra trước SEAL, một Bát Nhã/Diêm Ma bị biến hình không phát sinh seal trong trận đó; đây là ngoại lệ có chủ đích chỉ cho Boss này. Không đổi kỹ năng map ngoài trận.
- BASE_MODIFIERS: -1 ordinary BOSS_SKILL cho target; bảo hộ/giải trừ có thể xóa phần -1 nhưng không hủy TRANSFORM_FROG. Nếu một card protect source bị biến hình, không phát bảo hộ. Không biến slot trống.
- Ví dụ Huỳnh Thảo bị chọn: không +2 cho ally; base2-1=1 trước modifier khác; nếu đồng minh có bảo hộ hợp lệ -1 bị chặn nhưng kỹ năng vẫn không phát.
- Test: RNG target trong 2 card thật/1 trống chỉ chọn 2 card thật; locked/rest bị loại; Vũ Nữ không giải biến hình; reconnect không RNG lại; hậu chiến Anh Hoa bị biến hình không hồi reserve; trạng thái hết sau battle.

### 5.4. BOSS04 — Thận Khí Lâu / Hải Thị Huyễn Cảnh
- effectKey: mirage_guard
- params: hiddenGuardSlotCount=1, extraPowerMin=0, extraPowerMax=2.
- Server chọn đều slot 0 hoặc 2, chọn số nguyên 0/1/2 độc lập, ngay lúc tạo encounter preview trên ô Boss (một preview/lần tiếp cận hợp lệ). Lưu secret trong encounter snapshot; UI chỉ nhận slot nào bị ẩn, base tier chung, dải bonus 0–2, không nhận giá trị thực. Có thể bỏ qua như Boss khác.
- Sau FINAL_LOCK của player, reveal giá trị thật, thêm BOSS_TRAIT +bonus vào đúng slot đã chọn trước BASE_MODIFIERS. Không xáo slot, không đổi guardCount, không có lượt đoán hoặc lựa chọn ảo ảnh thứ hai. Boss chính không được chọn.
- BasePower của group vẫn theo tier, không tính bonus ảo ảnh vào so sánh base. Trậm/Tuyết Nữ không xóa nội tại. Debuff kỹ năng player có thể giảm tổng chiến lực của nhóm ảo ảnh bình thường.
- Preview đã sinh không đổi khi bấm đóng/mở panel hoặc reconnect. Khi người chơi đã bỏ qua, không được mở encounter đánh Boss lần nữa trong cùng tile action; lần tiếp cận hợp lệ sau là encounter mới. Không rò rỉ seed, secret, final power trong public/private client payload trước lock.
- Ví dụ LATE: [7,9,7]; cánh trái bị che 7–9; thực tế bonus2 => [9,9,7] trước skill người chơi.
- Test: RNG 0,1,2; reveal một lần sau khóa; client không đọc được bonus từ snapshot; Tam Vỹ Hồ so base7 kể cả bonus2; no-op 0 vẫn reveal và log.

### 5.5. BOSS05 — Địa Chấn Niêm / Địa Mạch Chấn Động
- effectKey: quake_crush
- params: selfPowerBonus=2, targetPowerDelta=-3, target=HIGHEST_BASE_POWER.
- BASE_MODIFIERS: Boss chính slot 1 +2 BOSS_TRAIT, bất kể slot 1 player có card hay không. Chọn card player basePower cao nhất (có thể ở bất kỳ slot), áp -3 ordinary BOSS_SKILL.
- Không cộng theo cấp hộ vệ, không tấn công nhiều mục tiêu, không phá card/giảm basePower vĩnh viễn. Không xóa buff tự thân +2 bằng Trậm hoặc Tuyết Nữ; debuff player thông thường vẫn giảm Boss cùng ledger.
- Ví dụ LATE Boss 9+2=11; player base [8,5,7] -> slot0 -3, slot1 không bị -3 dù đứng giữa. Nếu người chơi dùng Yêu Đao Cơ ở slot1, so base 7 với Boss base9, không so 11.
- Test: target cao nhất ở trái/phải, tie chọn index thấp; Vũ Nữ/protect chặn -3 đúng phạm vi; event debuff -2 trên cùng target không bị xóa khi cleanse -3.

### 5.6. BOSS06 — Quỷ Linh Ca Kỹ / Hộ Hồn Linh Khúc
- effectKey: chorus_protect
- params: guardPowerBonus=1, guardProtectNegativeSkill=true.
- PROTECT_AND_RESTRICT: mỗi guard group slot 0/2 có miễn giảm chiến lực từ skill player đối phương. Boss chính không được miễn. Mọi modifier âm player SKILL lên guard bị filter trước CLEANSE, không chuyển giảm sang Boss.
- BASE_MODIFIERS: hai guard group mỗi vị trí +1 BOSS_TRAIT; không nhân theo số hộ vệ. Bảo hộ và +1 là nội tại, không bị seal, Tuyết Nữ hoặc Trậm xóa, không coi là cường hóa do một card ally ban phát.
- Không chặn các phép so sánh, đếm ally hoặc buff tự thân player. Không chặn sự kiện tác động lên người chơi (EVT06/10/15), không mở bảo hộ bản đồ hay toll.
- Ví dụ MID [6,8,5] -> [7,8,6]; Đại Thiên Cẩu -1 toàn địch => [7,7,6], hai guard giữ nguyên, Boss chính giảm 1.
- Test: Bạch Vô Thường -2 vào guard bị chặn; vào Boss chính được; Diêm Ma nhánh -2 guard bị chặn, seal miễn; Yêu Đao Cơ +3 tự thân vẫn hoạt động; không vô hiệu bảo hộ bằng EVT24.

### 5.7. BOSS07 — Dạ Hoang Thần / Thiên Âm Phản Chấn
- effectKey: echo_support
- params: perAppliedAllySkillBuff=1, maxPerBossSlot=2.
- Đây là cơ chế cuối; không còn nốt nhạc, giải đố hoặc chọn vị trí cộng hưởng.
- Mỗi card player thực sự nhận một modifier dương từ skill của **đồng minh khác** trong battle, unit Boss/guard cùng index nhận +1 BOSS_TRAIT. Đếm số modifier hợp lệ, KHÔNG đếm số điểm buff. Một Huỳnh Thảo +2 lên một ally chỉ tạo +1 phản chấn; hai nguồn khác nhau mỗi nguồn +1 tạo +2.
- Chỉ đếm ledger sourceKind=SKILL, sourceSide=PLAYER, targetSide=PLAYER, sourceInstanceId != targetInstanceId, amount dương hiệu lực sau duplicate/restriction/anti-buff. Một modifier bị vô hiệu toàn bộ không tính. Nếu còn dương sau hạn chế thì tính 1. Không đếm tự buff, runtime, base, EVENT06, buff vùng, debuff âm, bonus thưởng, hồi phục, hiệu ứng không phải tăng chiến lực.
- Dedupe theo khóa modifier đã được skill engine chấp thuận (definitionId + effectKey + targetId theo luật duplicate); không tính bản sao buff đã bị loại. Lưu countedModifierIds và appliedEchoAmountBySlot trong battle state.
- Trước PRELIMINARY_COMPARE: xử lý echo cho modifier hợp lệ đã có. cap từng slot=2 (không phải 2 toàn đội).
- PRELIMINARY_TRIGGER: Tỳ Mộc có thể tạo buff muộn dựa vào snapshot duy nhất; sau apply restriction/anti-buff với buff muộn, chỉ đếm modifier mới hợp lệ chưa tính, tăng echo trong phần cap còn lại. Không trigger lại Tỳ Mộc hoặc echo từ chính BOSS_TRAIT, không chạy lại preliminary. Không có skill player ở đặc tả hiện tại rút lại buff đã resolve sau sơ bộ; nếu tương lai có, phải sửa thuật toán ledger để recompute tổng echo theo modifier hợp lệ cuối, không phát đệ quy.
- Ví dụ LATE [7,9,7], đội player [Tỳ Mộc 8, Bất Tri Hỏa 5, Yêu Đao Cơ 7]. Bất Tri Hỏa +2 hai bên => Boss [8,9,8] trước modifier khác. Tỳ Mộc nếu có thêm +1 hỗ trợ hợp lệ theo preliminary thì echo +1 tại slot nhận (nếu chưa cap). Không tính buff tự thân Yêu Đao Cơ.
- Test: 1 buff +2 => echo1; 2 buff khác nguồn => echo2; nguồn thứ 3 không tăng quá cap; event+1 không echo; skill tự buff không echo; duplicate buff không echo hai lần; Tỳ Mộc late buff chỉ tính mới; UI giải thích riêng nguồn support gây phản chấn.
- Chiến thuật: người chơi có thể bỏ hỗ trợ đồng minh để hạn chế phản chấn. Không bắt buộc đánh Boss chính.

## 6. Battle pipeline và hợp đồng tương tác

### 6.1. Kiểu unit và ledger
Tái sử dụng battle engine chung. Không fake Boss/guard thành card sưu tập, không thêm ID Boss vào shikigami.seed.json.

```ts
type BossTierId = 'EARLY' | 'MID' | 'LATE';
type BossSlotKind = 'CORE' | 'GUARD_GROUP';
type BossSlotIndex = 0 | 1 | 2;
interface BossBattleUnit {
  unitId: string;
  side: 'BOSS';
  slot: BossSlotIndex;
  kind: BossSlotKind;
  basePower: number; // guard slot đã gồm bonus baseline số lượng
  guardCount: number; // 0 cho CORE, 1-2 cho group
  extraSpiderCount: number; // tạm runtime, không vào basePower
  sealImmune: true;
}
interface BossInstance {
  bossInstanceId: string;
  definitionId: string; // BOSS01..BOSS07
  tileIndex: number;
  spawnedAtRound: number;
  state: 'AVAILABLE' | 'IN_BATTLE' | 'DEFEATED_WAIT';
  respawnAtRound?: number;
}
interface BossEncounter {
  encounterId: string; bossInstanceId: string; playerId: string;
  tableRound: number; tierId: BossTierId;
  hiddenMirage?: {slot: 0|2; amount: number}; // server only trước lock
  resolutionId?: string; battleId?: string;
}
```

- Tiếp tục dùng sourceKind BASE/RUNTIME/REGION/EVENT/SKILL của event+skill engine. Bổ sung sourceKind=BOSS_TRAIT cho nội tại tăng lực/reinforce/ảo ảnh/echo; với debuff số từ Boss lên player, dùng sourceKind=SKILL, sourceSide=BOSS, subtype=BOSS_SKILL, cleanseable=true/protectable=true; không coi là SKILL của card đồng minh. Control dùng status riêng (BLOCK_ALLY_SUPPORT, TRANSFORM_FROG) không phải modifier âm.
- Mỗi ledger entry có sourceId (cardInstanceId hoặc bossInstanceId), sourceSide, sourceKind, stage, effectKey, targetUnitId, signed amount, flags, dedupe/idempotency key; source slot=1 khi debuff đến từ Boss nội tại để tie cleanse nhất quán. Không sửa basePower sau khi khóa. BOSS_TRAIT không được coi là buff từ đồng minh, không bị anti_buff_3 hoặc freeze_support xóa.
- Tất cả Boss unit là unit đối phương có thật cho skill so base, debuff, target selection. Nhưng sealImmune=true (Boss chính và guard đều không có kỹ năng card để seal). Bát Nhã seal ra log “miễn phong ấn”, không xóa nội tại. Diêm Ma nếu bản mới có nhánh -2 adjacent, nhánh đó vẫn chạy khi seal immune, miễn source player còn skill. Không chặn mọi kỹ năng player chỉ vì target là Boss.
- Quy tắc bình thường: Vũ Nữ/ Nhất Mục Liên/ Hoa Điểu Quyển được giải trừ/bảo hộ modifier âm ordinary BOSS_SKILL, giống skill địch. Không xóa restriction, transform, event debuff, hoặc BOSS_TRAIT dương. BOSS06 có guard protection cùng predicate chặn negative player SKILL.
- Cách tính cuối: max(0, basePower + runtimePowerBonus + eventDelta + sum(skillLedger + bossTraitLedger)). RegionPower=0 trong Boss battle. Không clamp từng entry, clamp tại từng lần so sánh.

### 6.2. Thứ tự các stage, không tính lại
1. BOSS_ENCOUNTER_PREVIEW: công khai baseline/tier/trait; BOSS04 giữ secret; chọn đánh/bỏ qua.
2. BATTLE_LOCK: battleType=BOSS, regionId=null, player roster/target valid, lock tier + event snapshot. Consume event NEXT_BATTLE đúng một lần. Server RNG BOSS03 target, reveal BOSS04 bonus sau lock; không cho player re-lock.
3. PRE_BATTLE_CONTROL: BOSS03 đặt TRANSFORM_FROG trước PREVIEW/SEAL; không mở preview PvP (Bỉ Ngạn Hoa không có hiệu lực). SEAL player bình thường, Boss units miễn seal. Frog card không phát seal. Hoang Cốt block ở stage sau.
4. BASE/RUNTIME/EVENT: build baseline tier, runtime player, EVT06/EVT10/EVT15; không region buff. Boss units không nhận player status.
5. PROTECT_AND_RESTRICT: BOSS01 block support, BOSS06 guard protect, player bảo hộ/hạn chế từ source hợp lệ. Snapshot target control, không đổi khi điểm thay đổi.
6. BASE_MODIFIERS: thu skill player và ordinary boss debuff, BOSS04 bonus, BOSS05 +2, BOSS06 +1; áp protection/restrict trước ledger effective. CLEANSE rồi ANTI_BUFF theo skill pipeline. BOSS07 echo từ buff ally thực sự hợp lệ.
7. PRELIMINARY_COMPARE: chụp một snapshot cả 3 cặp, gồm echo/illusion/event/skill/trait đã có. PRELIMINARY_TRIGGER: Tỳ Mộc và BOSS02 reinforcement cùng đọc snapshot, không đọc kết quả của nhau. Áp ledger muộn + restriction/anti_buff; BOSS07 cập nhật delta echo chưa tính nếu có (không thể có BOSS02 và BOSS07 trong cùng battle). Không tính lại snapshot.
8. FINAL_COMPARE: clamp, so từng slot, chốt WIN/LOSS/DRAW, xác định bonus thưởng từ FINAL result.
9. POST_RESULT -> POST_REWARD: credit +VP + grant nếu thắng, thực hiện hậu chiến skill đủ điều kiện; WIN set Boss DEFEATED_WAIT trong cùng commit. LOSS đặt rest và POST_REST, DRAW không nghỉ. Clear battle-local control/protection/echo/reinforce, release locks. Không POST_REWARD_MOVE của PvP.
10. Persist + broadcast kết quả và UI log, chuẩn bị TURN_MANAGE/END_TURN hoặc resume event resolution cha (EVT05). Không chạy thêm tile/encounter khi đã battle. Nếu parent là event, finalize discard/idempotency của event cha.

## 7. Ma trận tương thích 45 kỹ năng thức thần

Giữ key/hiệu ứng gốc; bảng quy định phạm vi Boss, không thay kỹ năng ở PvP/đất.

| Thức thần | Xử lý khi gặp Boss |
|---|---|
| Đào Hoa Yêu | Có thể hồi 1 ally vừa bị nghỉ nếu team thua và source không bị frog/seal; không xóa event-lock. |
| Tuyết Nữ | Chặn support SKILL từ ally khác; Boss trait/guard baseline/illusion/reinforce/echo không phải ally-support, không bị chặn; không ảnh hưởng nội tại. |
| Tam Vỹ Hồ, Hắc Vô Thường, Yêu Đao Cơ | So basePower unit đối diện (guard group gồm số lượng baseline); không so buff nội tại/event/runtime. |
| Tọa Phu | Không thêm tiền từ bonus Boss; chỉ hoạt động khi qua START chuẩn. |
| Bạch Vô Thường, Đại Thiên Cẩu, Thanh Cơ, Phong Dương Quân | Debuff lên Boss/group thật theo scope gốc; BOSS06 guard bảo hộ chặn; mỗi guard group chỉ một target. Phong Dương Quân branch dice không chạy trong battle. |
| Tửu Thôn Đồng Tử | Không tăng runtime sau thắng Boss vì chỉ PvP trực tiếp/tranh lãnh địa. |
| Tỳ Mộc Đồng Tử | Dùng snapshot PRELIMINARY duy nhất, có tính nội tại; không chạy lại khi BOSS02 reinforce hoặc BOSS07 echo muộn; BOSS01 block target nếu trùng. |
| Khuyển Thần, Binh Dũng, Bạch Lang, Lang Dạ Xoa Cơ | Điều kiện phòng thủ lãnh địa không thỏa; không guard power/seal ở Boss. |
| Vũ Nữ | Xóa một ordinary boss debuff lớn nhất trên ally liền kề phù hợp; không xóa transform, block hỗ trợ, event penalty hay trait dương. |
| Hoang Xuyên Chủ | Boss regionId=null, không +3 domain dù đứng gần vùng Sông Hoang Xuyên; không +2 hệ. |
| Tiêu Đồ, Huỳnh Thảo, Bất Tri Hỏa, Thiên Chiếu | Buff ally theo skill gốc; BOSS01 block trên target đã chọn; BOSS07 đếm mỗi buff hợp lệ riêng, không tính buff tự thân Thiên Chiếu. |
| Sơn Thố, Tiểu Lộc Nam, Dĩ Tân Chân Thiên, Liêm Dứu | Skill di chuyển chỉ áp dụng normal roll trước đó, không gọi lại trong battle/EVT05. |
| Cô Hoạch Điểu | Đếm ally player thực sự có mặt, slot bị frog vẫn có mặt, slot nghỉ/lock trống không tính; buff tự thân không echo. |
| Quỷ Nữ Hồng Diệp, Phán Quan | Không rút/xem event ở tile Boss; chỉ hook event/turn prep chuẩn. |
| Sơn Đồng, Thiết Thử, Giác, Linh Lộc Ngự Tiền | Discount map không dùng vào Boss; +2 của Linh Lộc chỉ khi tấn công lãnh địa, không kích hoạt Boss. |
| Thanh Oa Từ Khí | Không merchant refresh do Boss reward. |
| Diêm Ma | Seal Boss bị miễn; -2 adjacent (bản sửa nếu có) vẫn chạy nếu source không frog, chịu BOSS06 bảo hộ. Không event draw. |
| Anh Hoa Yêu | -1 đối diện (guard protect nếu có); nếu team thắng Boss, vẫn hồi 1 reserve nghỉ đủ điều kiện, trừ source bị frog. |
| Thanh Hành Đăng | -2 đối diện vẫn chạy; +50 thưởng chỉ PvP trực tiếp, không thêm vào bonus Boss. |
| Bát Nhã | Seal Boss/guard miễn, không tắt nội tại. Nếu frog source thì không phát seal. |
| Nhất Mục Liên | Bảo hộ ally liền kề khỏi ordinary boss debuff; không chặn transform/block hoặc event penalty. |
| Huy Dạ Cơ | Toll +25% và +2 khi trấn thủ không kích hoạt Boss. |
| Hoa Điểu Quyển | Bảo hộ ally khỏi ordinary boss debuff; không chặn transform/block; reward SR Boss không phải SUMMON_DRAW, không rút 2. |
| Trậm | Không trừ basePower guard group, BOSS_TRAIT, echo, spider, self+2, illusion, chorus+1 vì không phải ally-support SKILL. Giữ rule PvP gốc. |
| Bỉ Ngạn Hoa | Không preview/swap của PvP, không trộm 40; không thể đọc ảo ảnh trước khi khóa. |
| Truy Nguyệt Thần | Không encounter steal trong trận Boss hoặc bước EVT05; nếu bỏ qua Boss và normal encounter đủ điều kiện sau tile, chạy như luật gốc. |
| Tu Tá Chi Nam | Không post-reward move vì không phải PvP trực tiếp. |

## 8. Ma trận tương thích 25 sự kiện

Tái sử dụng EVENT_SYSTEM_25.md. Không đổi deck, giá trị, duration, đối tượng hoặc logic VP của event.

| Event | Xử lý trong Boss System |
|---|---|
| EVT01, EVT08, EVT13, EVT19 | Giao dịch tiền độc lập, không tạo modifier Boss, không tăng loot; credit reward vẫn đi qua hệ thống nợ hiện có. |
| EVT02, EVT21, EVT25 | Grant card độc lập ở reserve đúng cap; không thêm lượt đánh Boss hoặc card thưởng; EVT25 nhìn VP snapshot gồm VP Boss đã commit. |
| EVT03, EVT04, EVT12, EVT16, EVT23 | Chỉ liên quan lãnh địa/toll/merchant; không tạo discount/phạt, fee hoặc buff Boss. |
| EVT05 | Có thể dừng đúng ô Boss và activate encounter, dùng cùng battle budget và trạng thái spin/respawn, không START/encounter bổ sung; nếu đánh thì sau result resume event cha. |
| EVT06 | +2 EVENT (đợt 30) cho mỗi card player trong battle thật tiếp theo kể cả Boss. Không bị BOSS01 block và không tạo echo BOSS07. |
| EVT07 | Chỉ xóa rest, có thể làm card đủ điều kiện trong battle sau, không xóa event-lock hay control BOSS03 trong trận; không được gọi giữa battle. |
| EVT09 | Skip movement => không kích hoạt lại ô Boss đang đứng, không auto-battle. |
| EVT10, EVT15 | Penalty EVENT -2/-2 (đợt 30), cùng nhóm lấy mạnh hơn, consume cả hai tại battle thật nếu cùng active; Vũ Nữ/protect không xóa. Không cộng penalty lên Boss/guard. |
| EVT11 | Card lock loại khỏi squad/adjacency/target RNG; không bị Boss chọn biến hình/độc/target highest nếu đang lock. Khóa còn sau Boss, không phải rest hoặc frog. |
| EVT14, EVT22 | Dịch chuyển không activate tile (kể cả tới ô Boss), không mở encounter Boss hoặc tự nhận reward. |
| EVT17 | Chỉ chuyển R reserve hợp lệ giữa player, không lấy Boss/guard, không lấy card đang battle. |
| EVT18 | Forced DIRECT_PVP từ event dù ở ô Boss vẫn chỉ PvP; không mở Boss battle, không dùng Boss tier hoặc nội tại. Max1 battle/lượt giữ nguyên. |
| EVT20 | Tắt region +2 trong battle lãnh địa, Boss regionId=null nên không tác động. |
| EVT24 | Tắt bonus phòng thủ lãnh địa do garrison, không liên quan GuardGroup hộ vệ Boss. Không xóa chorus buff/protect, spider hoặc echo. |

Ví dụ EVT06 + EVT10 + EVT15 cùng active: card player +2-2=0 trước skill. Cả ba charge tiêu nếu battle thực sự khóa. Không cộng -2-2=-4. Nếu Boss đã chết hoặc bỏ qua, giữ charge. Không dùng bất kỳ event nào để trực tiếp trừ VP Boss, bỏ qua cooldown hoặc thay bossInstance từ client.

## 9. Multiplayer, schema và UI

### 9.1. Dữ liệu
- data/bosses.json: đúng 7 definitions, ID ổn định, name, element, guardName, effectKey, description, params typed; không lấy boss definitions từ card pool. Registry 7 handler keys, stage tách theo §5.
- State room: version boss system, hai Boss slots, tableRound, encounter private RNG/hidden data, pending battle, rewardCommittedIds (hoặc event log unique keys), RNG state. Khi reconnect/restore, tiếp tục đúng pending choice/deadline, không spawn/reroll/credit lại.
- Với game cũ đang chạy dùng bossSystemVersion cũ đến hết hoặc host tạo trận mới. Không hot-swap; không reset deck/event/card collection. Config mới áp dụng trận mới.
- Server validate roomId, expectedVersion, actionId, owner, tile action/position, battleUsed, bossInstanceId, status AVAILABLE, roster eligible, phase. Chặn stale bossInstance sau respawn. ActionId trùng trả kết quả đã commit, không chạy lại. IN_BATTLE lock bảo vệ double battle cùng boss/turn; lỗi rollback hoặc resume transaction, không kẹt Boss vĩnh viễn.
- HiddenMirage rng lưu server; public snapshot chỉ có masked slot/range, không leak qua debug log, replay, reconnect payload trước reveal. BOSS03 target random chỉ sau lock, không cho client gửi target. Tiers/reward show public nhưng con số thực do server tính.

### 9.2. Giao diện tối thiểu
- Tile Boss: tên, hình placeholder, tier hiện tại, số hộ vệ, trạng thái đang sống/chờ hồi sinh, vòng respawn. Không sửa toàn board.
- Encounter: 3 cặp, hiển thị Boss core giữa, mỗi cánh group icon x2 khi 2 guards, base power, nội tại, thưởng cơ bản + bonus, nút đánh/bỏ qua và timer; BOSS04 mask bonus.
- Combat recap: breakdown base, event, ordinary skill debuff, BOSS_TRAIT, seal immune/control/protection, sơ bộ (chỉ khi cần giải thích Tỳ Mộc/nhện/echo), điểm cuối, W/L/T từng slot. Hiển thị final reward gồm bonus +50 hoặc +100, fallback nếu có. Không dùng animation nhiều lượt; tổng thời lượng theo combat.animationMaxSeconds (mặc định 3 giây).
- Art: dùng ảnh/placeholder gốc của dự án, chuẩn bị đường dẫn assets/bosses/<id>/ và guard icons khi owner cung cấp, fallback nếu thiếu. Không import asset game thương mại hoặc yêu cầu art trước khi engine chạy.
- Người khác xem recap công khai, không được thao tác squad/secret. UI không tự kết luận đội thắng hay grant card/coins/VP.

## 10. Kiểm thử chấp nhận

Viết unit test và integration thật trong framework hiện có. Mỗi Boss: trigger, invalid/immune, kết hợp skill/event, retry. Không chỉ snapshot UI.

### A. Tier, guard, spawn, lượt
- A01: đúng 7 definition ID/key độc nhất; 2 tile đúng map; spawn hai Boss không trùng.
- A02: rounds 1,5 -> EARLY [4,6,4], 6,12 -> MID [6,8,5], 13,20,25 -> LATE [7,9,7]; 4/6 seat cùng tier theo tableRound, không tăng theo số lượt cá nhân.
- A03: count 2/3/4, chỉ 3 unit; group base +1 mỗi hộ vệ bổ sung, không nhân skill debuff theo count.
- A04: Boss thắng người chơi hoặc hòa vẫn AVAILABLE; người chơi thắng chuyển DEFEATED_WAIT; người khác tới cùng vòng không đánh lần nữa; respawn đúng vòng mới, không trùng; cả hai chết cùng vòng spawn distinct, không giữ Boss cũ; game-over không spawn.
- A05: normal movement dừng ô cho encounter; đi ngang/EVT14/22/EVT09 không; EVT05 tới tile boss cho đánh đúng 1, resume event cha; battleUsed=true từ trước thì không battle. Timeout bỏ qua không tiêu charge, accept timeout dùng đội mặc định.
- A06: card rest/lock/garrison không eligible; một card hợp lệ vẫn cho phép đánh (2 slot trống thua); không card thì no-op; slot trống không chọn bởi RNG/targeting.

### B. Nội tại cụ thể
- B01: smoke -1 đúng tất cả card thật; highest theo basePower, tie index thấp; block buff ally cả late Tỳ Mộc; EVT06 không bị block; protect chỉ ngăn -1.
- B02: poison lowest base; bị cleanse; 0/1/2 guard bị thua sơ bộ -> 0/1/2 nhện thêm; tie không gọi; Tỳ Mộc và spider đọc cùng snapshot, không vòng lặp.
- B03: seeded RNG target frog; card còn base/element/adjacency, skill battle và hậu chiến tắt, không phát SEAL; -1 có thể cleanse/protect nhưng frog còn; hết battle clear; reconnect giữ target.
- B04: random guard slot, bonus 0..2; mask trước lock, reveal một lần; no reroll/reopen; basePower không đổi; Bỉ Ngạn Hoa không preview; debuff vẫn tính.
- B05: Boss +2, target -3 highest bất kỳ lane; tie index; skill so base không dùng +2; protect/cleanse đúng.
- B06: hai guards +1, block negative skill riêng từng group; Boss core nhận debuff; seal không xóa trait; EVT24 không ảnh hưởng.
- B07: buff +2 từ 1 nguồn -> echo+1; 2 nguồn hợp lệ -> +2; cap per-slot, duplicate no-op; self/event/runtime không echo; late Tỳ Mộc chỉ count mới; không tính lại preliminary, không loop.

### C. Giao tranh và thưởng
- C01: W/L/W -> win base only, W/W/T hoặc T/W/W -> win bonus50, W/W/W -> bonus100 không cộng 150; W/T/T, T/T/T, W/L/T -> draw, L/T/L -> loss. Test đầy đủ 27 tổ hợp W/L/T.
- C02: early/mid/late reward 100/150/200 + đúng bonus 0/50/100; cùng +2VP/1SR; fallback R hoặc 50 đúng cap; Hoa Điểu Quyển không chọn 2. Debt được xử lý qua credit, VP achievement không bị ảnh hưởng bởi debt.
- C03: loss no coins/card/VP, rest đúng một card thua nếu có/room bật; draw no rest; Đào Hoa Yêu revive đúng source; Anh Hoa Yêu thắng hồi reserve; frog khóa hậu chiến, không xóa event-lock.
- C04: Tửu Thôn không growth; Bỉ Ngạn/Thanh Hành Đăng không bonus PvP; Truy Nguyệt không trộm trong boss; Tu Tá không post-move; card domain/garrison không nhận buff. Vũ Nữ chỉ xóa ordinary boss debuff, không event penalty.
- C05: EVT06+EVT10+EVT15 net 0 trên card player, cùng consume một lần tại lock, kể cả loss/draw; skip/dead Boss không consume. EVT20/24 không thay đổi Boss trait. Không event mới khi đánh Boss, không PvP cùng lượt sau battle.
- C06: Bát Nhã/Diêm Ma immune seal, nhánh debuff Diêm Ma còn khi hợp lệ, không âm thầm tắt Boss; Tam Vỹ/Hắc Vô Thường/Yêu Đao so đúng group base. Nhện thêm không thay basePower.
- C07: Mọi battle modifier clamp cuối, không trừ âm power; slot trống thất bại, không bị buff/poison/frog; guard group at most 3 targets.

### D. Online, regression và báo cáo
- D01: retry duplicate accept/lock/result/reward, stale version/bossInstance, concurrent challenge, resume sau restart; chỉ 1 payment/VP/card/respawn; không lộ ảo ảnh. 
- D02: malicious client gửi tier/coins/VP/target frog hoặc chọn Boss tùy ý bị reject; validation room/currentTurn/phase.
- D03: mô phỏng ít nhất một vòng 4 seat và 6 seat, thử cả hai Boss chết cùng vòng, skip, EVT05, 11, 18, 20, 24, trạng thái event next-battle kéo giữa các loại trận.
- D04: chạy regression 45 skill, 25 event, existing territory/PvP/monster/lobby, build và UI minimal; báo số pass/fail thật.
- D05: kỹ năng Boss có effectKey và handler thực, UI dùng server state; mark partial/disabled khi chưa thực hiện. Không tuyên bố xong nếu chỉ viết schema.
- D06: theo dõi playtest theo tier/Boss: encounter/accept/win rate, % win 2 guards vs thắng core, coin/VP inflow, tỷ lệ frog/poison có ảnh hưởng, độ dài battle. Chưa tự cân bằng theo dữ liệu giả.

## 11. Prompt ngắn cho Claude Desktop (tối ưu token)

```text
Đọc BOSS_SYSTEM_7.md và PROJECT_STATE.md nếu có.
Đối chiếu phần liên quan trong EVENT_SYSTEM_25.md,
SHIKIGAMI_SKILLS.md, CLAUDE.md và data/rules.json.

Triển khai đúng 7 Boss theo BOSS_SYSTEM_7.md:
- tier theo vòng bàn, group 2/3/4 hộ vệ trong 3 slot;
- spawn/respawn tại 2 ô Boss hiện có;
- 7 nội tại, pipeline ưu tiên, thưởng theo kết quả cuối;
- tích hợp idempotent với 45 skill và 25 event;
- UI Boss/status/recap + test chấp nhận.

Chỉ đọc/sửa module liên quan, tái dùng engine hiện có.
Không tái thiết kế board, không thay kỹ năng khác,
không đổi VP mục tiêu hay hệ thống combat ngoài Boss.
Không thêm RPG, minigame, asset thương mại, difficulty selector.
Nếu version của kỹ năng đã chốt khác tài liệu, giữ version mới
và báo xung đột cụ thể. Không tự chỉnh thông số.

Thực hiện theo thứ tự: data/config -> spawn/tier/state ->
battle handlers -> reward/event hooks -> UI -> regression.
Chạy test, cập nhật PROJECT_STATE.md, báo gọn file changed,
handler chạy/7, test pass/fail, bug còn mở và milestone kế.
```

## 12. Ghi chú quyết định và cân bằng

- Thiết kế đã chốt phương hướng: 7 Boss, tier theo vòng, hộ vệ tăng số lượng nhưng 3 cặp, giảm thiên lệch target đối diện, thưởng thêm đánh bại core, Dạ Hoang Thần phản cường hóa. Không có chọn nốt nhạc.
- Các quy ước bổ sung để Claude không tự đoán: mốc 1/6/13 là tuyệt đối; MID có 2 hộ vệ bên trái, 1 bên phải; core đứng giữa; highest/lowest dùng basePower, tie index thấp; frog chọn ngẫu nhiên sau lock và xảy ra trước seal; boss trait miễn seal, ordinary debuff có thể protect/cleanse; BOSS06 bảo hộ group không phải garrison; BOSS07 đếm lượt buff hiệu lực không đếm điểm, cap 2/slot; thắng >=2 vị trí, các trường hợp còn lại nếu không bên nào thắng 2 là draw; một round không hồi sinh, respawn loại hai Boss vừa có mặt; thưởng SR fallback R rồi 50 coins; bonus +50/+100 không cộng dồn.
- Giữ rule nghỉ khi thua Boss theo luật phòng, không phạt thêm tiền. Không nhận VP/card/coins nếu hòa. Không tăng VP thắng theo tier; thay coins để bù độ khó. Tất cả giá trị là mặc định chơi thử, chưa xác nhận cân bằng.
- Tài liệu này chỉ hướng dẫn triển khai. Cần chạy test/playtest trên code thật để xác nhận logic, độ khó và trải nghiệm.
