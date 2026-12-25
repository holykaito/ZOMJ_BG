# BÁCH QUỶ KỲ TRẬN — EVENT SYSTEM 35
## Phụ lục mở rộng EVT26–EVT35 | V0.4.0 — Playtest

Đặc tả cho Claude Desktop / Claude Code. Đọc cùng EVENT_SYSTEM_25.md (V0.2), BOSS_SYSTEM_7.md (V0.3), SHIKIGAMI_SKILLS.md, đặc tả 6 ô mới và PROJECT_STATE.md nếu có.

## 0. Phạm vi và ưu tiên

- Mở rộng deck từ 25 lên 35 lá, không thay thế hoặc xóa 25 lá trước. Giữ ID, effectKey, thông số và handler hiện hành của EVT01–EVT25, trừ các điểm tích hợp/ngoại lệ được ghi rõ trong tài liệu này.
- 6 ô mới cố định: Điện Dung Hợp, Linh Khố, Thần Xã, Suối Linh Tuyền, Điện Hoán Linh, Khe Nứt Thời Không. Bàn 28 ô, 4 lãnh địa, 2 Boss; không thêm loại ô ngoài phạm vi.
- Giữ 3v3, một trận tối đa mỗi lượt đang hoạt động, 7 Boss, tier theo vòng bàn, điều kiện thắng và reward Boss theo BOSS_SYSTEM_7.md. Không thêm khắc chế hệ, HP, tốc độ hoặc gameplay RPG.
- Giữ toàn bộ skill hiện có, kể cả những thức thần owner thêm sau seed ban đầu 45 thẻ. Tích hợp theo handler/effectKey/tag thật, không dựa tên thẻ để suy đoán skill. Không đưa lại phiên bản cũ của Diêm Ma/Truy Nguyệt Thần.
- Tên Linh Ngọc/Linh Thạch đồng nhất theo UI dự án, dùng chung coins. Không có tài nguyên thứ hai. Không event mới trực tiếp chỉnh VP.
- File này là phụ lục, không phải full rewrite; ưu tiên thay đúng điểm xung đột: EVT34 chặn DIRECT_PVP của EVT18; EVT35 cho phép cộng 1 quyền lựa chọn với Hoa Điểu Quyển, không cộng số reward; EVT26 không giảm phí, chỉ giảm số nguyên liệu. Mọi luật khác giữ theo bản đang chạy.
- Các số và trường hợp biên là đề xuất mặc định chơi thử. Nếu code thực tế đã được owner chốt khác với điều kiện tiên quyết về 6 ô hoặc kỹ năng, báo đúng điểm khác trước khi sửa rộng. Không ghi đè dữ liệu/luật đã duyệt.
- Nguồn đối chiếu khi soạn: nội dung đặc tả V0.2/V0.3 và các quyết định trong cuộc trao đổi trước; không có xác nhận trạng thái mã nguồn Claude hiện tại. Claude phải kiểm tra repo trước khi triển khai.

## 1. Cấu trúc bộ bài 35 lá

| Nhóm | Cũ | Bổ sung | Tổng |
|---|---:|---:|---:|
| BENEFICIAL | 7 | 3 | 10 |
| NEGATIVE | 5 | 2 | 7 |
| INTERACTION | 6 | 3 | 9 |
| GLOBAL | 7 | 2 | 9 |
| Tổng | 25 | 10 | 35 |

Mỗi lá đúng một bản, một deck chung, shuffle server. Không chia 4 deck riêng hoặc chọn group theo tỷ lệ. Danh sách 25 lá gốc để kiểm tra không mất ID:

| ID | Tên |
|---|---|
| EVT01 | Thần Tài Ban Phúc |
| EVT02 | Linh Khế Kỳ Duyên |
| EVT03 | Thần Linh Bảo Hộ |
| EVT04 | Thiên Thời Địa Lợi |
| EVT05 | Thần Hành Chi Thuật |
| EVT06 | Bách Quỷ Tụ Linh |
| EVT07 | Thần Điện Ban Ân |
| EVT08 | Bách Quỷ Dạ Hành |
| EVT09 | Âm Giới Triệu Hồi |
| EVT10 | Linh Lực Suy Kiệt |
| EVT11 | Phong Ấn Linh Khế |
| EVT12 | Lãnh Địa Suy Vong |
| EVT13 | Yêu Hồ Đạo Bảo |
| EVT14 | Không Gian Đảo Chuyển |
| EVT15 | Oán Linh Nguyền Rủa |
| EVT16 | Kết Giới Phong Tỏa |
| EVT17 | Linh Khế Đoạt Hồn |
| EVT18 | Bách Quỷ Khiêu Chiến |
| EVT19 | Bách Quỷ Đại Náo |
| EVT20 | Thiên Địa Dị Biến |
| EVT21 | Bình An Đại Hội |
| EVT22 | Âm Dương Đảo Loạn |
| EVT23 | Bách Thương Hội Tụ |
| EVT24 | Loạn Thế Tranh Hùng |
| EVT25 | Thiên Thần Phán Quyết |

Danh sách mới:

| ID | Tên | Nhóm | effectKey | Hiệu ứng hiển thị |
|---|---|---|---|---|
| EVT26 | Linh Hợp Thiên Cơ | BENEFICIAL | fusion_material_discount | Dung hợp tiếp theo chỉ cần 2 thẻ thay vì 3, phí giữ nguyên. |
| EVT27 | Thần Vực Triệu Linh | BENEFICIAL | grant_region_element_sr | Chọn một hệ của 4 lãnh địa trên bàn, nhận 1 thức thần SR ngẫu nhiên thuộc hệ đó; có thể ra SSR, vòng đầu hiếm, từ vòng 10 là 30%. |
| EVT28 | Linh Khố Sinh Lộc | BENEFICIAL | vault_mature_or_interest | Đáo hạn ngay khoản gửi và nhận đủ lãi; nếu chưa gửi, lần gửi tiếp theo hưởng lãi 30%. |
| EVT29 | Linh Mạch Nghịch Chuyển | NEGATIVE | block_next_roll_skills | Không dùng kỹ năng điều chỉnh xúc xắc trong lượt cá nhân tiếp theo. |
| EVT30 | Thiên Công Đình Trệ | NEGATIVE | block_upgrade_next_turn | Không nâng cấp lãnh địa từ bây giờ đến hết lượt cá nhân tiếp theo. |
| EVT31 | Linh Hồn Hoán Đổi | INTERACTION | swap_random_same_rarity_reserve | Đổi 1 thức thần dự bị của mình (R, SR hoặc SSR) lấy 1 thẻ dự bị ngẫu nhiên cùng độ hiếm, khác tên của đối thủ. |
| EVT32 | Bách Quỷ Truy Nã | INTERACTION | mark_pvp_bounty | Truy nã một đối thủ trong 2 vòng; người đầu tiên thắng PvP trực tiếp với người đó nhận thêm 150 linh thạch, mỗi vòng tăng 25, tối đa 500 (tính theo vòng ra lệnh truy nã). |
| EVT33 | Hộ Vệ Ly Tán | INTERACTION | suppress_next_garrison_card | Một thức thần trấn thủ ngẫu nhiên của lãnh địa được chọn không tham chiến trong lần phòng thủ tiếp theo. |
| EVT34 | Bình An Đình Chiến | GLOBAL | block_direct_pvp | Cấm PvP trực tiếp toàn bàn trong 1 vòng, kể cả EVT18; tranh lãnh địa và PvE vẫn hoạt động. |
| EVT35 | Linh Khí Thịnh Thế | GLOBAL | summon_extra_choice | Trong 1 vòng, ô triệu hồi rút 2 chọn 1; có Hoa Điểu Quyển hợp lệ thì rút 3 chọn 1. |

## 2. Nâng version schema, thời hạn, tính toàn vẹn

- data/events.json: append 10 definitions trên, dùng discriminated params typed. Registry 35 unique keys, không tạo bản alias chạy song song. eventDeckVersion=3 (nếu repo đã dùng version 3 cho mục đích khác, tăng version kế tiếp). Chạy migration chỉ cho trận mới; trận đang chạy giữ đúng deck cũ và handler/config của version đó đến hết. Không làm mất card đang pending, trạng thái hoặc seed RNG.
- Validate 35 IDs chính xác EVT01..EVT35, nhóm 10/7/9/9. Mỗi ID ở đúng một zone: draw, discard, pending, resolving. Shuffle discard khi draw hết, không gồm pending/resolving. Không thay đổi Hồng Diệp xem 2 chọn 1, Phán Quan xem trước, các override rút event hiện có.
- Server authoritative: expectedVersion, actionId, resolutionId, roomId, current player, phase, target eligibility; timeout và reconnect idempotent. Không tin client gửi reward, RNG, expiry, rarity, coins, card ownership, giá fusion hoặc kết quả trận.
- Quy ước thời hạn V0.2 giữ nguyên: UNTIL_USE một charge đến giao dịch đủ điều kiện commit hoặc game end; NEXT_OWN_TURN chỉ lượt cá nhân t+1; ONE_TABLE_CYCLE đến trước TURN_PREP của turnSerial=s+N (N seats tại lúc áp dụng). Bổ sung TWO_TABLE_CYCLES hết trước TURN_PREP s+2N, không phụ thuộc ROUND_END; tạm khóa xuyên qua mốc vòng bàn đúng số lượt còn lại.
- EVT30 riêng loại NOW_THROUGH_NEXT_OWN_TURN: ngay lúc resolve ở lượt t, hết cuối t+1; không cho upgrade tại TURN_MANAGE ngay sau rút.
- Status scope PLAYER/TERRITORY/GLOBAL, targetId, statusKey, charges, appliedTurnSerial, startsOnOwnTurn, expiresAfterOwnTurn hoặc expiresBeforeTurnSerial, sourceEventId, resolutionId. Dùng phạm vi đúng, không lưu trạng thái chung vào definition.
- Same statusKey + targetId không stack. Refresh deadline nếu dài hơn; charge giữ tối đa 1. Riêng EVT32 có tối đa 1 lệnh truy nã mỗi player bị đánh dấu, có thể có lệnh với các target khác nhau; EVT33 tối đa 1 charge mỗi lãnh địa và owner snapshot.
- Mọi effect có target hợp lệ do server tính; timeout chọn phương án mặc định có thứ tự ổn định. Nếu không tồn tại target, no-op có giải thích, không rút lại. Event đã rút vẫn đưa discard đúng 1 lần.
- Không tiêu charge chỉ vì preview hoặc quote; mọi consumption và biến đổi tài nguyên/core state commit atomic (hoặc checkpoint/resume idempotent). Không mở event thứ hai trong cùng lượt, không vượt maxBattlesPerTurn.
- Không tiết lộ thẻ reserve bí mật, mã kết quả RNG hoặc drawPile. Chỉ công khai tên event, người/đất mục tiêu, trạng thái và kết quả phù hợp với privacy của engine.

## 3. Hợp đồng tích hợp 6 ô mới

Đặc tả này cung cấp các giá trị tham chiếu đã đề xuất để Claude tích hợp, không yêu cầu viết lại module nếu đã có phiên bản được owner chỉnh duyệt.

| Ô | Giá trị mặc định và hook cần có |
|---|---|
| Điện Dung Hợp | R+R+R + 50 => 1 SR; 3 SR + 100 => 1 SSR. 100% thành công, một lần/lần ghé, random definition hợp lệ, không SP. Chỉ reserve đủ điều kiện. FUSION_QUOTE -> FUSION_COMMIT. |
| Linh Khố | Gửi 100/200/300; một khoản đang hoạt động; 3 vòng bàn; lãi 20%; payout server tự động. VAULT_DEPOSIT -> VAULT_MATURE. |
| Thần Xã | Random một reward: 40% 100 coins, 40% một R/SR (tỷ lệ có thể dùng R75/SR25 nếu chưa chốt), 20% +1 chiến lực trận tiếp theo. Không phải ô event/triệu hồi. |
| Suối Linh Tuyền | Reset cooldown kỹ năng bản đồ hợp lệ; loại trạng thái EVENT bất lợi còn hiệu lực trên chính owner. Không hoàn lại mất tiền/thẻ/đất. |
| Điện Hoán Linh | Đổi 1 reserve R/SR/SSR lấy definition khác cùng rarity, phí 50, một lần/lần ghé, random không vượt cap. |
| Khe Nứt Thời Không | Khi activate ô: set TRAPPED_RIFT; lượt tiếp theo raw d6=1/6 thoát miễn phí; nếu 2–5, có thể trả 100 rồi đi theo kết quả đã gieo, nếu không thì skip movement, còn trapped. |

### 3.1. Card inventory chung
- CardInstance là ID duy nhất, danh mục owned theo owner. Chỉ instance reserve, không rest, không event-lock, không trade/battle lock mới được dùng fusion/hoán linh/EVT31. Không dùng một card nhiều lần trong một transaction.
- Dung hợp/hoán linh tạo instance mới sau khi tiêu nguyên liệu; không kế thừa runtimePowerBonus/cooldown từ vật liệu. EVT31 là **chuyển instance thật** giữa owner, không tiêu hủy và tái tạo, giữ thuộc tính runtime hợp lệ, rebasing cooldown cá nhân như EVT17.
- Giới hạn bản sao theo config thực tế, mặc định R=8, SR=3, SSR=1. Validate sau khi giả lập giao dịch (net ownership), không chỉ check before. Definition khác tên = khác ID, không chỉ khác instance. Nếu output pool không có kết quả hợp lệ, tắt xác nhận; không trừ tiền/thẻ hoặc charge.
- Grant từ EVT27/Thần Xã không gọi SUMMON_DRAW; Hoa Điểu Quyển và EVT35 chỉ áp dụng khi **activate ô triệu hồi** thực sự, không áp dụng event/Boss/dung hợp/hoán linh.
- Phí fusion/hoán linh/rift không phải mua lãnh địa/nâng cấp, không dùng EVT04 hoặc skill Thiết Thử/Sơn Đồng/Giác/Linh Lộc; không phải merchant nên EVT23 không giảm giá.

### 3.2. Linh Khố — kỳ hạn và payout
- Khoản gửi: depositId, ownerId, principal, rateBasisPoints (2000 mặc định, 3000 nếu EVT28), openedRound, matureRound=openedRound+3, paid=false. Trừ principal chỉ khi đủ tiền, không nợ; không rút trước hạn thủ công.
- Maturities xử lý ở đầu vòng bàn đến hạn (r+3), không đợi owner trở lại ô, kể cả offline/pass. Tính payout=principal+floor(principal*rateBasisPoints/10000), ghi paid và clear activeDeposit cùng một transaction, credit theo money/debt pipeline. Không tính lãi kép.
- Nếu game kết thúc trước matureRound, đề xuất hoàn principal không lãi trước khi xét tie-break coins, qua debt pipeline; không tạo lượt/VP mới. Nếu engine đã có quy tắc kết thúc cho Linh Khố, giữ luật đã chốt và báo khác. Không dùng EVT28 sau GAME_OVER.
- EVT28 đáo hạn sớm dùng **cùng** finalizeDeposit(depositId) với maturity tự động; giữ rate đã khóa lúc gửi. Sau payout không tạo ưu đãi mới nếu vừa đáo hạn. Nếu không có deposit active, cấp token lãi 30% cho lần gửi commit tiếp theo.
- Coin trade, toll, EVT08/13/19/25 chỉ tính số dư lỏng theo luật hiện có, không rút tiền principal từ khoản gửi đang khóa.

### 3.3. Thần Xã và battle bonus
- Dùng chung statusKey NEXT_BATTLE_EVENT_BUFF hoặc shared family NEXT_BATTLE_POWER_BOOST, source distinguish TILE/EVT06 nhưng magnitude=+1, max 1 charge, không cộng dồn. Một buff của Thần Xã và EVT06 cho +1 mỗi card, không +2.
- Dùng chung stage EVENT/TILE_SYSTEM trước skill modifiers, không coi là ally skill, không bị seal/Trậm/Tuyết Nữ xóa, không kích hoạt phản chấn Dạ Hoang Thần. Penalty EVT10/15 vẫn lấy mạnh hơn, net cộng với +1.
- Nếu battle thật không diễn ra (skip, boss đã chết, auto-win garrison rỗng), không consume next-battle buff/penalty.
- Thần Xã không draw event; không mở Hồng Diệp/Phán Quan theo cơ chế event.

### 3.4. Suối Linh Tuyền — allowlist thanh tẩy
- Reset cooldown các skill cá nhân đang chờ lượt/vòng, trừ guard per-turn/once-per-visit đã dùng trong chính lượt, không reset action budget, không rollback trigger đã chạy. Không reset global status, skill vĩnh viễn, battle-local control, Boss RNG, rest (trừ nếu owner đã chốt ô này hồi rest).
- Xóa status EVENT bất lợi scope PLAYER/CARD của owner còn hiệu lực: EVT09 skip đang chờ, EVT10 suy yếu, EVT11 card lock, EVT15 nguyền rủa, EVT29 khóa dice skill, EVT30 đình trệ nâng cấp, EVT32 truy nã trên mình. Xóa timer/charge, không chỉnh lại sự kiện lịch sử hoặc grant lại nguồn lực.
- Không xóa EVT16/33 vì target là lãnh địa; không xóa EVT20/23/24/34/35 vì scope toàn cục; không xóa TRAPPED_RIFT (tile status), nợ, rest, cooldown giao dịch, modifier trong battle đang resolve. Không xóa token có lợi 03/04/06/26/28.
- Khôi phục eligibility card từ EVT11 ngay sau xóa lock nhưng không tự xếp lại slot đã thay thế. Xóa EVT30 trước TURN_MANAGE thì được phép upgrade nếu còn budget. Nếu status đã consumer hoặc gây mất tài nguyên thì không hoàn lại.
- UI hiển thị trạng thái/cooldown nào thực sự đã được thanh tẩy; no-op nếu không có gì. Không kích hoạt event mới.

### 3.5. Khe Nứt Thời Không — thứ tự di chuyển
- Trap gắn playerId và riftTileIndex; chỉ set khi ô được activate, không set khi đi ngang hoặc EVT14/22 xuất hiện ở ô mà không activate. Nếu bị event displacement ra khỏi tile khi đang trapped, clear trap vì không còn đứng tại khe; displacement không kích hoạt ô đích (EVT05 theo ngoại lệ).
- TURN_PREP kiểm tra status hết hạn, sau đó EVT09 skip movement có ưu tiên: không tung xúc xắc, không thu phí thoát, trap vẫn còn; vẫn TURN_MANAGE (EVT30 có thể chặn upgrade).
- Nếu không bị skip và đang trapped: tung raw d6 đúng một lần, kiểm tra 1/6 trước ROLL_MODIFIER. Các skill (Sơn Thố, Tiểu Lộc Nam, Dĩ Tân Chân Thiên, Liêm Dứu, Lâm Phong Quân và skill mới tương tự) không sửa kết quả dùng để mở trap.
- Nếu raw=1/6: clear trap, sau đó roll modifier bình thường nếu được phép; raw=2..5: tùy chọn trả 100, nếu đủ và commit thì clear trap rồi dùng kết quả đã gieo. Không tung lần hai để thoát. Nếu không trả/thiếu tiền/timeout, không MOVING/TILE_ACTION/OPTIONAL_ENCOUNTER; trap còn, vẫn quản lý đội/đất và phòng thủ ngoài lượt.
- EVT29 chặn ROLL_MODIFIER sau khi đã thoát, không chặn raw d6, không chặn lựa chọn trả phí. Không tiêu cooldown khi skill bị block. Phí thoát không áp discount.
- Chỉ normal movement sau escape có thể nhận START và activate ô đích. Khi EVT05 tới rift, set trap ngay ở tile action đích; không gieo lần nữa trong lượt đó. Skipped movement không activate ô đang đứng.

## 4. Đặc tả handler EVT26–EVT35

Dùng UI timeout chung maxActionSeconds (mặc định 30s), battle selection 12s theo luật hiện hành. Nếu cần lựa chọn bắt buộc và timeout: target hợp lệ có seat/tile/instanceId thấp nhất theo thứ tự canonical; không chọn target từ dữ liệu ẩn client. Tất cả RNG server.

### EVT26 — Linh Hợp Thiên Cơ

- SELF / UNTIL_USE; statusKey=FUSION_REDUCED_MATERIALS, charges=1, requiredCount=2.
- Chỉ tại ô Điện Dung Hợp đủ điều kiện: quote nguyên liệu 2 R hoặc 2 SR; coins vẫn 50/100 theo rarity; output tăng cấp theo recipe chuẩn. Không ghép R+SR hoặc SSR->SP, không giảm phí, không dùng ở Điện Hoán Linh.
- Nếu owner có skill hiện tại thay đổi số nguyên liệu fusion, chọn một phương án ưu đãi, không stack xuống 1 hoặc 0; trường hợp owner thành công bằng phương án khác giữ EVT26 charge. Nếu không có skill khác hoặc owner chọn EVT26, consumption chỉ khi FUSION_COMMIT thành công. Không giới hạn lựa chọn vào cùng 1 tên.
- Khi pool target rarity không còn hợp lệ, hủy quote, giữ token; có thể thử recipe khác hợp lệ trong lượt trước khi commit. Không tự grant coin bù.
- Test: 2 R +50 -> 1 SR; 2 SR+100 -> SSR chưa max; 1 R không hợp lệ; hủy/thiếu tiền/deck đích hết giữ charge; duplicate commit không tiêu thẻ lần hai; hai lần rút EVT26 không stack.

### EVT27 — Thần Vực Triệu Linh

- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** 30% ra SSR (`ssrChance`), còn lại SR (đợt 31: nhân `rules.ssrEarlyScale`, còn 6% ở vòng 1–3, 15% ở vòng 4–6, 22,5% ở vòng 7–9); hết thẻ đúng hệ thì hạ bậc SSR → SR → R → 50 linh thạch.
- SELF / INSTANT; params rarity=SR, count=1, elementsFrom=ACTIVE_REGIONS, fallbackRarity=R, fallbackCoins=50.
- Xác định distinct element IDs từ 4 lãnh địa đang hiện diện, bao gồm Bách Tướng nếu map có. Người chơi chọn 1 hệ; không cho chọn hệ chưa xuất hiện. Hệ thứ hai của dual-element cũng được tính nếu đúng hệ chọn; không nhân trọng số theo số element.
- Server random đều giữa definition SR hợp lệ có element đã chọn, theo cap. Nếu không có SR cùng hệ còn hợp lệ thì R đúng hệ; nếu R cùng hệ cũng không có, credit 50 coins. Giữ hệ đã chọn, không âm thầm random khác hệ.
- Timeout chọn hệ đầu theo regionSlot order (dedupe). Không yêu cầu sở hữu lãnh địa, không tự chạy battle.
- Grant instance reserve mới, không x2 region weights, không SUMMON_DRAW, không EVT35/Hoa Điểu Quyển. Không lấy card từ owner khác.
- Test: map có Hỏa/Thủy/Quang/Ám; chọn Hỏa không ra Mộc thuần; dual Hỏa/Thủy hợp lệ; hết SR Hỏa -> R Hỏa; hết cả hai -> 50; AI/client không được fake hệ khác; không có lựa chọn nếu map invalid thì log lỗi config/no-op.

### EVT28 — Linh Khố Sinh Lộc

- SELF / INSTANT hoặc UNTIL_USE nếu nhánh ưu đãi; statusKey=VAULT_NEXT_RATE_30, charges=1; params interestBasisPoints=3000.
- Khi resolve kiểm tra activeDeposit đã commit và chưa paid. Nếu có: invoke finalizeDeposit ngay với rate khóa (20% hoặc 30% nếu gửi từ token trước), atomic, không tạo thêm token. Nếu chưa có: grant/refresh one-shot tăng rate lần gửi tới lên 30%; không cộng 20%+30% thành 50%.
- Khi gửi thành công, snapshot rate 30%, consume token; hủy gửi hoặc không đủ tiền giữ token. Lãi không thay đổi giữa kỳ. Nếu deposit vừa tự đáo hạn đầu vòng, trạng thái active=false, vào nhánh token.
- Nếu owner có cơ chế tăng lãi từ skill hiện hành, dùng mức 30% hoặc ưu đãi đơn lẻ được chọn, không cộng dồn tự động; consumption chỉ khi chọn EVT28. Không sửa luật stake/credit.
- Test: 200 gửi lãi 20% =>240 sớm, scheduled payout không trả lại; không deposit => gửi 300 -> 390 ở r+3; gửi tỷ lệ30 -> EVT28 payout390, không token mới; duplicate request/reconnect giữ đúng 1 payout.

### EVT29 — Linh Mạch Nghịch Chuyển

- SELF / NEXT_OWN_TURN; statusKey=BLOCK_ROLL_SKILLS, startsOnOwnTurn=t+1, expiresAfterOwnTurn=t+1.
- Chặn mọi handler có stage ROLL_MODIFIER: reroll, +/- steps, đổi mặt, chọn lại kết quả từ skill bản đồ. Không chặn dice raw, PASS_START hoặc kỹ năng battle/kinh tế. Không mở reroll UI; server reject forged intent, không tiêu cooldown. Không chặn tile/forced movement event hợp lệ vì không phải kỹ năng xúc xắc.
- Nếu lượt t+1 bị skip hoặc mắc trapped, status vẫn hết khi kết thúc lượt đó. Không trì hoãn đến lượt có roll thành công. EVT09 ưu tiên skip; rift raw gate trước skill như §3.5.
- Suối Linh Tuyền clear status trước khi active nếu có cơ hội đến ô trong lượt rút, hoặc clear đang active bằng tile effect hợp lệ; không hồi tố roll đã xử lý.
- Test: rút turn5, turn6 Sơn Thố/reroll disabled, raw d6 vẫn đi; turn7 hết; turn6 trapped raw1 thoát nhưng không +/-; turn6 raw3 trả phí thoát vẫn raw3; skip turn6 không kéo dài sang7.

### EVT30 — Thiên Công Đình Trệ

- SELF / NOW_THROUGH_NEXT_OWN_TURN; statusKey=BLOCK_TERRITORY_UPGRADE, expiresAfterOwnTurn=t+1.
- Chặn UPGRADE_QUOTE/UPGRADE_COMMIT (và action tương đương, kể cả skill upgrade giảm phí). Không cấm PURCHASE đất vô chủ, CAPTURE sau thắng, phân công garrison, trả/thu toll, giao tranh, mua thẻ, gửi Linh Khố.
- Không consume EVT04 hoặc cooldown/discount từ skill do không được upgrade. Nếu event clear tại Suối Linh Tuyền trước quản lý đất, lại có thể nâng cấp nếu turn upgrade budget còn.
- EVT30 không giảm level, không hoàn phí nâng cấp trước đó. Skill tự động tạo nâng cấp (nếu có) cũng phải dùng common validator; không chặn buff guard, không sửa ownership.
- Test: rút t=3 không upgrade ngay hoặc t=4, t=5 được; mua đất vẫn đúng; capture set level1 đúng; EVT12 downgrade vẫn có thể chạy (không phải nâng cấp); cố gửi stale quote bị reject; EVT04 token còn.

### EVT31 — Linh Hồn Hoán Đổi

- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** dùng được cả với SSR (đổi SSR lấy SSR).
- OPPONENT / INSTANT; params rarities=[R,SR], count=1, reserveOnly=true, forced=true.
- Chọn đối thủ hợp lệ và một thẻ reserve R/SR của owner. UI chỉ cho cặp (opponentId, ownInstanceId) có ít nhất một counterparty instance hợp lệ. Không lộ danh sách thẻ bí mật đối thủ trước lựa chọn.
- Candidate đối thủ phải cùng rarity, khác definitionId, reserve eligible, hai phía sau swap không vượt cap. Server random đều trên instance eligible (không theo definition); nếu không còn candidate lúc validate, yêu cầu chọn lại trong thời hạn; nếu hết thì no-op.
- Hai bên đổi owner của đúng hai instance trong một transaction. Không cần đối thủ consent vì là hiệu ứng event, không phải trade tự nguyện. Không lấy SSR, không lấy active/garrison/rest/lock, không mất thẻ hoặc phí. Giữ runtime hợp lệ, cooldown còn N lượt cá nhân tại owner cũ được rebasing sang owner mới (không reset/số âm). Không tự xếp vào active.
- Nếu chủ dự án có thẻ non-transferable riêng, loại khỏi cả hai pool. Không tác động Boss/guard units.
- Test: A có SR X reserve, B có SR Y reserve và SR Z active; chỉ lấy Y; hai card khác instance nhưng cùng definition no-op, cap violation loại; không có counterparty giữ tài sản; duplicate không swap lần 2; card ownedCount hai bên không đổi.

### EVT32 — Bách Quỷ Truy Nã

- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** thưởng gốc 150, +25 mỗi vòng bàn, tối đa 500 (từ vòng 15); chốt lúc ra lệnh, lưu ở `EventStatus.amount`. Bị truy nã lại thì giữ mức cao hơn.
- OPPONENT / TWO_TABLE_CYCLES; statusKey=PVP_BOUNTY, charges=1, rewardCoins=150.
- Chọn đối thủ khác người rút, còn seat trong game; gắn status PLAYER lên target; expiresBeforeTurnSerial=s+2N. Có thể refresh cùng target khi lá được rút lại, không cộng dồn bounty. Có thể có bounty trên nhiều người khác nhau.
- Chỉ khi một người chơi **thực sự thắng DIRECT_PVP** mà người bị truy nã là bên thua, cả hai tham gia đúng battle engine, không phải retreat/refusal/auto result: credit thêm 150 từ hệ thống cho winner, consume bounty của loser trong POST_REWARD. Người thắng có thể là người đặt truy nã hoặc bất kỳ player khác. Không cần cả hai ở cùng ô nếu là forced PvP hợp lệ EVT18.
- Không áp dụng tranh lãnh địa, Boss/PvE, draw, thắng khi đối thủ từ chối, thắng khi đối thủ không phải target. Bounty cùng target nếu target thắng thì còn. Không thêm VP, không lấy tiền từ loser, không tự mở trận. Bounty chỉ trả một lần dù pair đã chạm cap VP; VP base vẫn do luật hiện hành.
- EVT34 chặn mở DIRECT_PVP mới; bounty không mất nếu match bị chặn, timer vẫn chạy. Suối Linh Tuyền xóa truy nã trên chính người đến, không xóa truy nã người khác.
- PvP reward thường, steal/currency skill như Bỉ Ngạn Hoa/Thanh Hành Đăng giữ nguyên; bounty là thêm system credit riêng, không tính phần tiền stolen; seal không xóa bounty. Nhật Hòa Phường hoặc skill bảo toàn VP không được kích hoạt chỉ vì bounty được đặt/thu.
- Test: A truy nã B, C thắng B -> C+150 ngoài reward gốc, B hết bounty, A không nhận; C thắng Boss không có; B thắng thì còn; tại s+2N hết hạn trước turn prep; retry result không trả 2; EVT18 bị đình chiến không tạo bounty reward.

### EVT33 — Hộ Vệ Ly Tán

- OPPONENT_TERRITORY / UNTIL_USE; statusKey=NEXT_GARRISON_SUPPRESSION, charges=1. Lưu territoryId và ownerId tại lúc đặt.
- Chọn lãnh địa đang có chủ khác người rút; không yêu cầu đang có garrison đủ 3. Nếu đổi chủ trước khi hiệu ứng tiêu (vd chuyển sở hữu hợp lệ khác), clear status vì mục tiêu phòng thủ của chủ cũ đã kết thúc. Downgrade không clear nếu owner còn. Đặt lại cùng target/owner refresh 1 charge.
- Áp dụng khi challenge lãnh địa được xác nhận và garrison/đội hình phòng thủ đã khóa. Lọc garrison có thật đủ điều kiện (không rest/event-lock), chọn ngẫu nhiên đều một instance; temporaryAbsent=true trong battle snapshot. Không biến thành card lock, không di chuyển instance, không rest. Không được chọn thẻ thay thế sau RNG.
- Slot bị loại tính là trống trong trận: không basePower, skill, seal/protect, adjacency/ally count, hậu chiến hoặc bị chọn nghỉ. Không tính garrison absent như slot vẫn có thẻ. Thẻ vẫn thuộc owner và assignment ngoài battle; giữ sẵn buff toll nếu vốn hợp lệ ngoài battle, không thay giá toll chỉ do EVT33 (toll quote dùng garrison map snapshot chuẩn).
- Consume charge khi challenge hợp lệ commit và thực sự loại một defender đủ điều kiện. Nếu garrison đã rỗng từ trước thì không consume (không target). Nếu garrison chỉ có 1 thẻ và bị loại thành rỗng, xử lý auto-win garrison rỗng theo engine: consume EVT33 vì đã loại, nhưng KHÔNG consume NEXT_BATTLE EVT06/10/15 vì không có battle thực sự; không kích hoạt PvP/post-battle growth trên auto-win. Capture giữ phí thường.
- Nếu challenge bị hủy trước lock, chỉ nộp toll, hoặc không có attacker đủ điều kiện: giữ charge. Nếu đã lock RNG target, retry phải giữ cùng instanceId.
- Đây không phải debuff của skill, không bị seal/Vũ Nữ/Nhất Mục Liên/Đào Hoa Yêu/EVT24 hoặc Suối Linh Tuyền xóa. Trong trận thật, các garrison còn lại vẫn dùng skill bình thường, EVT20/24 vẫn áp đúng phạm vi. Không dùng logic này cho Boss guardGroup.
- Test: garrison 3 ->2 thật, card bị loại nhận lại assignment sau battle nếu không capture; nếu capture thì trả garrison theo rule cũ; 1->0 auto-win không tiêu battle charges; garrison đã rỗng giữ token; lãnh địa đổi chủ clear; không được chọn hộ vệ Boss.

### EVT34 — Bình An Đình Chiến

- ALL / ONE_TABLE_CYCLE; statusKey=BLOCK_DIRECT_PVP.
- Chặn ở entry validator của DIRECT_PVP, cả OPTIONAL_ENCOUNTER thông thường và forced EVT18 (hoặc skill mới tạo direct encounter). Không tạo battleId, không tiêu battle budget/next-battle status, không phí retreat hoặc reward, không phát sinh nợ. UI hiển thị lý do và thời hạn.
- EVT18 nếu được rút trong lúc đình chiến: reveal công khai, resolve no-op, discard bình thường; không đổi sang PvE/tranh đất, không rút lại, không tự cấp bồi thường. Không còn target hợp lệ để chọn.
- Không cấm người chơi cùng ô trao đổi tự nguyện, quản lý đất, đi vòng cờ, đánh chiếm/defend lãnh địa, monster, 7 Boss. Truy Nguyệt Thần kiểu encounter steal không cần battle theo bản sửa vẫn có thể kích hoạt khi normal encounter hợp lệ (chỉ chặn DIRECT_PVP, không chặn mọi interaction). Không ảnh hưởng skill phòng thủ.
- Nếu battle đã khóa (theo state machine bình thường event không chen vào), không hồi tố hủy match. Global expires s+N. Cùng loại refresh không stack, có thể đồng thời EVT20/24/35. Không do Suối Linh Tuyền clear.
- Test: direct PvP normal/forced blocked, EVT18 discard, cả hai room modes không retreat fee; territory challenge và boss available vẫn đánh; EVT32 không payout nếu không battle; expiry trước lượt s+N mở lại PvP.

### EVT35 — Linh Khí Thịnh Thế

- ALL / ONE_TABLE_CYCLE; statusKey=SUMMON_EXTRA_CHOICE, bonusChoices=1, rewardCount=1, maxCandidates=3.
- Chỉ áp dụng SUMMON_DRAW trên ô triệu hồi khi tile action thật. Số candidate mặc định=1; Hoa Điểu Quyển (hoặc override tương đương được owner duyệt) chọn tối đa một override baseChoiceCount, mặc định 2 nếu skill hợp lệ được dùng. Sau đó cộng +1 từ EVT35, cap 3. Mọi trường hợp giữ đúng 1 reward.
- Đây là ngoại lệ có chủ đích cho quy tắc một override: skill vẫn chọn tối đa 1, event global cộng sau override, không mở 2 lượt rút. Hai bản Hoa Điểu Quyển (hoặc skills trùng) không cộng 2 lần; nếu bị lock/rest hoặc người chơi không dùng skill thì 2 choices.
- Dùng RNG triệu hồi gốc (rarityWeights, vùng x2 trong rarity, fallback nếu pool hết). Tạo tối đa k ứng viên distinct definition hợp lệ, sampling không thay thế trong **candidate set**, không cấp instance cho lá chưa chọn. Nếu còn ít ứng viên hợp lệ, hiện số ít hơn; không ép tạo bản sao cho đủ. Không có candidate nào thì fallback reward 50 coins theo summon rule hiện hành.
- Client thấy các lựa chọn của chính mình, chọn 1, timeout lấy first eligible; kiểm tra cap khi commit. Nếu state stale thì revalidate trong cùng pending choice, không reroll toàn bộ để săn SSR; nếu không còn eligible dùng fallback gốc. Tối đa một lần cấp card và một tile action.
- Không áp dụng Thần Xã, EVT02/21/25/27, Boss SR reward, trade, Điện Dung Hợp/Điện Hoán Linh, merchant offers/refresh. Hồng Diệp và Phán Quan không liên quan vì chỉ event draw/preview. Không sửa tỷ lệ rarity từng lần rút; lưu ý chọn nhiều làm tăng cơ hội sở hữu thẻ tốt.
- Test: normal active event ->2 candidates chọn1; Hoa Điểu ->3 chọn1; skill bị lock ->2; event hết ->1 hoặc 2 (skill); 1 eligible ->1; 0 ->50; timeout/reconnect không grant 2; Boss reward vẫn 1 SR.

## 5. Các hook tích hợp với 25 sự kiện cũ

| Đối tượng | Hành vi cập nhật / không thay đổi |
|---|---|
| EVT01/08/13/19/25 | Coin effect chỉ dùng số dư lỏng, không rút vốn Linh Khố. EVT25 VP vẫn từ snapshot theo rule cũ, không VP trực tiếp mới. |
| EVT02/21/25 | Grant event không áp dụng EVT35. |
| EVT03/04/23 | Chỉ giảm toll/mua-nâng đất/merchant đúng phạm vi; không giảm fusion, vault, hoán linh, phí rift. |
| EVT05 | Đi đến 6 ô mới và activate đúng 1 lần theo tile action. Trap nếu đến rift; không kích hoạt thêm event/START/encounter. Giữ max1 battle/lượt. |
| EVT06 | Không stack với Thần Xã +1; status cùng family. Không tính vào echo Boss. |
| EVT07 | Hồi rest; không giải trap/EVT29/30/32/33; Suối Linh Tuyền có allowlist riêng. |
| EVT09 | Ưu tiên skip movement trước kiểm tra rift/dice; duration EVT29 vẫn hết, EVT30 vẫn chặn upgrade. |
| EVT10/15 | Penalty event lấy mức giảm có độ lớn cao hơn, tức -2 nếu có cả hai, các charges tiêu cùng battle thật. Suối Linh Tuyền có thể clear trước battle. |
| EVT11 | Card locked không dùng fusion/hoán linh/swap/battle/garrison; Suối Linh Tuyền clear, không revive bằng EVT07. |
| EVT12 | Downgrade được phép khi EVT30 block upgrade; EVT33 giữ nếu owner không đổi. |
| EVT14/22 | Displacement không activate 6 ô mới; nếu rời rift thì clear trap. |
| EVT16 | Toll block khác EVT33, có thể cùng tồn tại; không block battle và capture. |
| EVT17 | Steal R reserve vẫn giữ logic gốc; không liên quan swap EVT31, cùng dùng eligibility/atomic transfer. |
| EVT18 | Khi EVT34 active, chặn forced DIRECT_PVP trước target choice; no-op, discard, không consume battle budget. Nếu không đình chiến, battle hợp lệ có thể trigger EVT32. |
| EVT20/24 | Chỉ ảnh hưởng region/guard combat đúng phạm vi, không tắt Boss traits, không làm mất EVT33. |

## 6. Tương thích kỹ năng thức thần (seed 45 và các thẻ bổ sung)

- Triệu hồi: Hoa Điểu Quyển + EVT35 tối đa 3 ứng viên/1 card; Hồng Diệp và Phán Quan vẫn event-only, không đọc summon. Diêm Ma phiên bản sửa không rút 3 event. Không thay tỷ lệ rarity.
- Di chuyển: Sơn Thố, Tiểu Lộc Nam, Dĩ Tân Chân Thiên, Liêm Dứu, Lâm Phong Quân và mọi ROLL_MODIFIER mới phải đi qua validator EVT29. Tọa Phu chỉ PASS_START sau normal movement. Skill post-reward của Tu Tá Chi Nam không phải escape/rift roll, không mở thêm tile. Nếu direct PvP bị EVT34 chặn thì không có battle/post-reward để kích hoạt.
- Kinh tế: Thiết Thử/Sơn Đồng/Giác/Linh Lộc Ngự Tiền/Huy Dạ Cơ/Thanh Oa Từ Khí giữ phạm vi discount/toll/merchant riêng. EVT30 chặn upgrade thay vì tiêu ưu đãi; vault/fusion/hoán linh không phải merchant. EVT33 absent không thay đổi toll snapshot ngoài battle. Không nhận bonus Tọa Phu từ tiền lãi/bounty.
- Cường hóa: Huỳnh Thảo, Tiêu Đồ, Bất Tri Hỏa, Thiên Chiếu, Tỳ Mộc, Cô Hoạch Điểu và các skill mới vẫn dùng slot thực. EVT33 missing slot không đếm đồng minh. Thần Xã/EVT06 là system effect, không phải skill ally.
- Debuff/phong ấn/bảo hộ: Bát Nhã, Diêm Ma, Tuyết Nữ, Trậm, Vũ Nữ, Nhất Mục Liên, Hoa Điểu Quyển, Đại Thiên Cẩu, Bạch Vô Thường, Thanh Cơ... giữ luật battle; không xóa global/territory/player event status, fusion coupon, bounty, trap. Vũ Nữ/ordinary protection vẫn xử lý debuff Boss được phép theo BOSS_SYSTEM_7.md.
- Rest/revive: Đào Hoa Yêu, Anh Hoa Yêu chỉ xử lý rest theo điều kiện skill, không phục hồi EVT33 slot bị loại hoặc xóa EVT11. Suối Linh Tuyền không hồi tố battle.
- Trấn thủ: Bạch Lang, Binh Dũng, Khuyển Thần, Lang Dạ Xoa Cơ, Huy Dạ Cơ không phát battle skill nếu chính source bị EVT33 loại; các defender còn lại vẫn xử lý. Hoang Xuyên Chủ/region bonus theo luật cũ.
- PvP: Bỉ Ngạn Hoa, Thanh Hành Đăng, Tửu Thôn Đồng Tử, Tu Tá Chi Nam chỉ kích hoạt nhánh PvP đúng điều kiện cũ; bounty là system credit, không tạo battle và không tạo extra reward loop. Truy Nguyệt Thần normal encounter không bị cấm nếu không cần PvP, không kích hoạt do event swap/teleport.
- So base: Tam Vỹ Hồ, Hắc Vô Thường, Yêu Đao Cơ không dùng event boost hoặc số tiền để so base; slot EVT33 absent là trống. Các skill chưa liệt kê tên phải giữ handler hiện hành, chạy regression test toàn bộ card catalog.
- Không sự kiện nào mới trực tiếp thay achievementVP hoặc territory level; skill như Nhật Hòa Phường nếu đang có hook mất VP chỉ kích hoạt khi luật mất VP thật sự xảy ra, không phải vì bounty, đổi thẻ hay bỏ lượt. Không tự đổi skill này.
- Không hardcode 45 nếu người dùng đã mở rộng collection; test coverage cho effectKey đang enabled trong repo.

## 7. Tương thích 7 Boss

- Giữ spawn 2 tile, danh sách 7, tier EARLY/MID/LATE theo tableRound, guard group 2/3/4 hộ vệ trong 3 slot, reward 100/150/200 + core bonus 50/100 +2VP +1SR, các quy tắc fallback và nghỉ như BOSS_SYSTEM_7.md. Không tăng Boss difficulty chỉ vì deck tăng lá.
- EVT26/27/28/29/30/31 không tác động trực tiếp Boss battle; chỉ thay trạng thái/tài nguyên/đội hình trước trận khi đúng phase. Không lấy Boss unit làm card nguyên liệu.
- EVT32 chỉ DIRECT_PVP, không thưởng truy nã khi đánh Boss; EVT33 chỉ TERRITORY_DEFENSE, không loại guardGroup Boss; EVT34 không chặn Boss/PvE; EVT35 không nhân Boss reward.
- Hoang Cốt Lâu: Thần Xã/EVT06 +1 system vẫn được tính vào power, không bị block ally-support.
- Địa Thổ Chu: event modifier đã tính trước preliminary; nhện thêm vẫn dựa snapshot cũ, một lần; không phát sinh thêm summon candidate hoặc reward.
- Lung Xa: không thể dùng Suối Linh Tuyền giữa battle để xóa frog, cooldown không ảnh hưởng biến hình; card locked bị lọc trước target RNG.
- Thận Khí Lâu: EVT35 không tiết lộ ảo ảnh hoặc cho reroll; hidden bonus vẫn server-only đến lock.
- Địa Chấn Niêm: highest target theo basePower, không tính buff Thần Xã/EVT06; ordinary -3 vẫn có thể protect/cleanse đúng rule.
- Quỷ Linh Ca Kỹ: EVT33/24 không tác động protection của Boss guardGroup; trait +1 còn nguyên.
- Dạ Hoang Thần: không phản chấn system buff Thần Xã/EVT06; chỉ counting ally SKILL buff dương theo BOSS_SYSTEM_7.md.
- Nếu EVT05 kích hoạt Boss, giữ parent resolution đúng, battle budget chỉ 1; đình chiến không ngăn. Nếu skipped/dead Boss/no combat, NEXT_BATTLE charge không tiêu.

## 8. Mẫu data mới (ghép vào schema đang dùng)

Tên duration/targetType có thể adapt cho repo, phải giữ đúng semantic của §4. Không tạo registry event thứ hai. Các field chung name/category/description lấy bảng §1. Params typed discriminated.

```json
[
  {"id":"EVT26","effectKey":"fusion_material_discount","category":"BENEFICIAL","targetType":"SELF","duration":"UNTIL_USE","params":{"requiredCount":2,"charges":1}},
  {"id":"EVT27","effectKey":"grant_region_element_sr","category":"BENEFICIAL","targetType":"SELF","duration":"INSTANT","params":{"rarity":"SR","count":1,"elementsFrom":"ACTIVE_REGIONS","fallbackRarity":"R","fallbackCoins":50}},
  {"id":"EVT28","effectKey":"vault_mature_or_interest","category":"BENEFICIAL","targetType":"SELF","duration":"INSTANT","params":{"rateBasisPoints":3000,"tokenDuration":"UNTIL_USE","charges":1}},
  {"id":"EVT29","effectKey":"block_next_roll_skills","category":"NEGATIVE","targetType":"SELF","duration":"NEXT_OWN_TURN","params":{"stage":"ROLL_MODIFIER"}},
  {"id":"EVT30","effectKey":"block_upgrade_next_turn","category":"NEGATIVE","targetType":"SELF","duration":"NOW_THROUGH_NEXT_OWN_TURN","params":{"blockAction":"UPGRADE_TERRITORY"}},
  {"id":"EVT31","effectKey":"swap_random_same_rarity_reserve","category":"INTERACTION","targetType":"OPPONENT","duration":"INSTANT","params":{"rarities":["R","SR"],"reserveOnly":true,"count":1,"forced":true,"differentDefinition":true}},
  {"id":"EVT32","effectKey":"mark_pvp_bounty","category":"INTERACTION","targetType":"OPPONENT","duration":"TWO_TABLE_CYCLES","params":{"rewardCoins":150,"charges":1,"requiredBattleType":"DIRECT_PVP"}},
  {"id":"EVT33","effectKey":"suppress_next_garrison_card","category":"INTERACTION","targetType":"OPPONENT_TERRITORY","duration":"UNTIL_USE","params":{"count":1,"charges":1,"ownerBound":true}},
  {"id":"EVT34","effectKey":"block_direct_pvp","category":"GLOBAL","targetType":"ALL","duration":"ONE_TABLE_CYCLE","params":{"blockedBattleType":"DIRECT_PVP"}},
  {"id":"EVT35","effectKey":"summon_extra_choice","category":"GLOBAL","targetType":"ALL","duration":"ONE_TABLE_CYCLE","params":{"bonusChoices":1,"maxCandidates":3,"rewardCount":1}}
]
```

## 9. UI tối thiểu

- Giữ UI event/modal đang có; thêm 10 lá với icon/art placeholder, tên, mô tả, group, actual effect, target choice và deadline. Không tạo 10 màn hình riêng nếu chung component đủ dùng.
- Player status: coupon fusion, vault lãi ưu đãi, dice block, build block, bounty; hiển thị thời hạn/charge. Territory panel: EVT33 và EVT16 riêng. Global strip: đình chiến, triệu hồi, các global cũ cùng tồn tại.
- Tile fusion quote thể hiện số nguyên liệu thực tế; Linh Khố hiển thị vốn, lãi, vòng đáo hạn; Thần Xã hiển thị reward và next-battle status; Suối Linh Tuyền log clear trạng thái; hoán linh xem rarity/fee; rift hiện raw die, fee, lựa chọn, trap.
- EVT31 chỉ công khai thông tin swap phù hợp privacy hiện hành; không list inventory đối thủ. EVT33 defender slot loại tạm có nhãn rõ, không thay nhầm assignment. EVT35 selection panel tối đa 3 card, giữ 1. Tooltip bị chặn skill/upgrade/PvP nêu lý do, không cho click intent lỗi.
- Server log theo resolutionId, locale text tiếng Việt, không dùng effectText để chạy logic.

## 10. Kiểm thử chấp nhận

Từng EVT26–EVT35 phải có test kích hoạt, no-op/invalid, expiry/consume thích hợp, retry. Không chỉ test UI.

1. Schema và deck: 35 IDs/keys unique, 10/7/9/9, conservation mỗi phase; shuffle discard; Hồng Diệp/Phán Quan đúng quy tắc; old game 25 deck không bị migrate giữa ván.
2. EVT26: 2 R/2 SR, giữ phí, output cap, hủy/không đủ/duplicate, không cộng nhiều coupon, không dùng thẻ active/rest/lock.
3. EVT27: 4 vùng distinct element, dual element, fallback đúng hệ, grant reserve, timeout, EV35 không tác động.
4. EVT28: maturity sớm/đúng hạn, principal+20%/30%, token dùng một lần, scheduled payout không trùng, nợ xử lý credit, game-end trước hạn theo policy owner. Offline vẫn trả.
5. EVT29/30: t+1 và t..t+1 đúng expiry, skip/rift ưu tiên, cooldown không bị tiêu, upgrade quote/commit revalidate, capture/purchase không bị block, cleanse trước quản lý.
6. EVT31: cùng rarity, different definition, cap sau swap, reserve constraints cả hai, owner swap atomic, rebased cooldown, không SSR/active/garrison, privacy, timeout.
7. EVT32: 4/6 seat expiry 2N, owner khác đặt bounty, direct PvP thực sự thắng, boss/territory/draw/retreat no reward, lệnh đã tiêu không trả lại, cleanse và đình chiến.
8. EVT33: target owner snapshot, 3->2, 1->0 special, no eligible giữ charge, không consume NEXT_BATTLE khi auto-win, capture/transfer, toll không đổi vì absences, skill source inactive, không chọn Boss guard.
9. EVT34: cả casual/challenge, normal/forced EVT18 no-op trước battle, giữ budget/chance, territory/PvE/Boss pass, hết đúng s+N, global cùng active. Không undo battle đã khóa.
10. EVT35: 2 chọn1, Hoa Điểu 3 chọn1, lock/rest/no skill 2, ít candidate, cap/fallback, grant đúng1, không áp event/Boss/fusion/merchant/Thần Xã.
11. Tile integration: tất cả 6 ô kích hoạt bằng normal roll/EVT05, EVT14/22 không kích hoạt; rift raw1/6, failed pay/skip, EVT09/29, trap clear nếu bị dời ra; vault payout không cần tới ô. Suối Linh Tuyền clear allowlist và giữ global/territory/beneficial/trap/rest; Thần Xã buff không stack EVT06.
12. Battle: 7 Boss regression theo stages, all old skill effectKeys và thẻ thêm mới, all old 25 events; one battle/lượt, region/guard distinction, no unintended VP, idempotency after reconnect.
13. Server integration: mock 4 và 6 người, event target invalid, stale version, double click, restart/resume, hidden hand/deck/illusion không leak. Chạy build/test thực tế, báo số pass/fail; không claim xong nếu handler placeholder.

## 11. Trình tự triển khai cho Claude

1. Đọc PROJECT_STATE.md, schema/event/skill/boss/tile modules hiện tại, xác định version và delta thực sự.
2. Kiểm kê 25 definitions/handlers cũ, 6 tile handlers, shared card/money/status/battle APIs; nếu thiếu tile thật thì triển khai hook cần thiết phù hợp luật đã duyệt, báo phần chưa có, không giả lập thành công.
3. Append 10 definitions + status keys + version/validation; unit test registry/deck.
4. EVT26/27/28/31 với inventory/economy; EVT29/30 với turn/action validators; EVT32/33/34 với battle entry/snapshot/result; EVT35 với summon choice.
5. Tích hợp Suối Linh Tuyền, Thần Xã, rift, update UI status/choices; kiểm tra hồi phục/discount/override không stack sai.
6. Regression 25 event cũ, toàn bộ thức thần hiện hành, 7 Boss, board/territory/PvP; update PROJECT_STATE.md, ghi rõ feature thực thi, tests, khác biệt với luật owner và milestone.
7. Không đọc lại toàn bộ asset, không regenerate tranh/thẻ, không refactor ngoài phạm vi, không sửa mọi file chỉ để đổi format.

## 12. Prompt tối ưu token

```text
Đọc EVENT_SYSTEM_35_ADDON.md và PROJECT_STATE.md nếu có.
Đối chiếu chỉ các phần liên quan trong EVENT_SYSTEM_25.md,
BOSS_SYSTEM_7.md, SHIKIGAMI_SKILLS.md và đặc tả 6 ô mới.

Mở rộng event deck 25 -> 35 bằng EVT26–EVT35.
Giữ nguyên ID/handler 25 lá cũ, ngoại trừ các hook
tích hợp được chỉ rõ. Không đổi luật combat/Boss/thức thần,
board 28 ô hoặc UI ngoài phạm vi. Không hardcode 45 nếu
catalog hiện có thêm thẻ.

Làm theo §11, sử dụng server-authoritative state,
typed registry, atomic transactions, deterministic RNG,
idempotency và version guard.
Kiểm tra kỹ EVT26/28 với dung hợp/Linh Khố,
EVT29/30 với cooldown/rift/upgrade,
EVT31 với reserve/cap, EVT32/33/34 với battle/VP,
EVT35 với Hoa Điểu Quyển và quyền chọn 1.
Tích hợp allowlist Suối Linh Tuyền, không xóa global.

Chạy test §10 và regression, cập nhật PROJECT_STATE.md.
Báo ngắn: changed files, handler mới /10, tổng /35,
tests pass/fail, lỗi/xung đột còn mở, milestone kế.
Chỉ đọc/sửa module cần thiết, không tự chỉnh thông số.
```

## 13. Quy ước mới cần owner kiểm chứng qua playtest

- Hệ đã chọn EVT27 được giữ trong fallback SR->R->50 coins. EVT31 không đổi hai thẻ cùng definition và là swap bắt buộc, không consent; giới hạn R/SR. EVT28 đáo hạn ở đầu vòng r+3, không cộng lãi; principal chưa đáo hạn hoàn trước tie-break cuối trận theo đề xuất.
- EVT29 kéo đúng lượt kế tiếp dù skip; EVT30 chặn ngay và đến hết lượt sau; EVT32 2 chu kỳ đủ N seat mỗi vòng, một bounty mỗi target; EVT33 one-shot theo đất và owner, nếu làm garrison rỗng xử lý auto-win không consume battle charges; EVT34 không chặn trade hoặc encounter steal không cần battle; EVT35 distinct candidates tối đa 3, không thêm reward.
- Suối Linh Tuyền thanh tẩy lệnh truy nã trên bản thân nhưng không EVT33/tile trap/global. Rift bị clear nếu displacement đưa token ra khỏi ô; roll gate dùng raw d6, sau khi thoát mới có thể sửa bước nếu không EVT29.
- Không thêm VP trực tiếp. Tất cả mức phí/chỉ số tham khảo V0.2–V0.4 và các quy tắc trên chưa qua mô phỏng cân bằng thực tế; theo dõi tần suất fusion SSR, payout Linh Khố, tỷ lệ bounty thực nhận, auto-win do EVT33, tác động EVT34 lên PvP và tỷ lệ rarity thực nhận sau EVT35.
- Đây là tài liệu triển khai, không phải code đã chạy. Claude cần đối chiếu phiên bản repo thực tế trước khi gắn handlers.
