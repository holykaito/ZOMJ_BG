# ZOMJ BG — EVENT SYSTEM 25
## Đặc tả triển khai 25 thẻ sự kiện | V0.2.0 — Playtest

**Đối tượng:** Claude Desktop / Claude Code. **Trò chơi:** Bách Quỷ Kỳ Trận.
**Phạm vi:** thay bộ 12 sự kiện cũ bằng 25 sự kiện; tích hợp vào game engine hiện có, không xây lại game.

### 0. Nguồn chân lý và kiểm tra trước khi triển khai

- Đọc file này, phần event/turn/economy/territory/battle trong `CLAUDE.md`, `data/rules.json`, `data/shikigami.seed.json`, và các phần liên quan trong `SHIKIGAMI_SKILLS.md`. Đọc `PROJECT_STATE.md` nếu tồn tại. Xác định tên module thật trước khi sửa.
- File này thay thế toàn bộ mô tả bộ 12 lá, và bổ sung các ngoại lệ sự kiện cụ thể vào luật cũ. Các luật không nêu thay đổi giữ nguyên. Không duy trì hai bộ event song song trong trận mới.
- Thiết kế gốc: 28 ô, 4 lãnh địa ngẫu nhiên từ 11 vùng, 2–6 người (ưu tiên 4–6), 3v3 theo chiến lực, không tương khắc hệ. Giữ max 1 battle/lượt đang hoạt động, 1 nâng cấp/lượt, giới hạn bản sao R=8/SR=3/SSR=1; không tạo HP, quỷ hỏa hoặc lượt đánh RPG.
- Dùng tên tiền hiển thị hiện có của dự án (Linh Ngọc/Linh Thạch); tất cả con số tiền trong tài liệu dùng chung trường `coins`, không tạo tài nguyên mới. Các giá gốc tham chiếu: mua đất 200; nâng 180/300; phí qua đường 40/80/150; phí thua lãnh địa 2×; PvP trực tiếp thắng nhận tối đa 100 từ người thua và +1 VP theo cap cặp/vòng; boss +2 VP.
- Hai kỹ năng đang/đã yêu cầu sửa: **Diêm Ma** bỏ nhánh chọn 3 sự kiện, **Truy Nguyệt Thần** bỏ nhánh trộm 40 sau thắng (xem §6.1). Đối chiếu code thật, không hồi sinh phiên bản cũ. Nếu dự án đã có phiên bản mới do chủ dự án chốt khác số đề xuất ở §6.1, giữ phiên bản mới và chỉ áp dụng các quy tắc tương thích.
- Mọi con số/ngoại lệ dưới đây là đề xuất mặc định triển khai V0.2 để playtest. Ghi các thông số vào cấu hình; báo rõ các quyết định mới. Không thay đổi 43 kỹ năng còn lại, điểm kết thúc trận, số ô, hoặc độ khó boss.

## 1. Danh sách chính thức: 25 lá duy nhất

Mỗi ID có đúng một bản trong deck. Nhóm để phân loại UI, **không dùng nhóm làm tỷ lệ rút riêng**; xáo cùng một deck, tỷ lệ ban đầu 1/25/lá. Không cộng/trừ VP thành tích trực tiếp bởi event.

| ID | Nhóm | Tên | effectKey | Hiệu ứng hiển thị |
|---|---|---|---|---|
| EVT01 | BENEFICIAL | Thần Tài Ban Phúc | grant_coins | Nhận 100 linh thạch, mỗi vòng tăng 25, tối đa 500. |
| EVT02 | BENEFICIAL | Linh Khế Kỳ Duyên | grant_sr | Nhận 1 thức thần SR ngẫu nhiên; từ vòng 10 nhận SSR. |
| EVT03 | BENEFICIAL | Thần Linh Bảo Hộ | waive_next_toll | Miễn một lần phí qua đường thông thường ở lãnh địa đối thủ. |
| EVT04 | BENEFICIAL | Thiên Thời Địa Lợi | territory_discount_half | Giảm 50% giá mua lãnh địa vô chủ hoặc nâng cấp lần tới khi sử dụng ưu đãi. |
| EVT05 | BENEFICIAL | Thần Hành Chi Thuật | advance_activate | Chọn tiến 1–6 ô, xử lý ô đích trong giới hạn chống chuỗi. |
| EVT06 | BENEFICIAL | Bách Quỷ Tụ Linh | next_battle_boost | Mỗi thức thần tham chiến của mình +2 chiến lực trong trận giao tranh tiếp theo. |
| EVT07 | BENEFICIAL | Thần Điện Ban Ân | next_battle_loss_draw | Lượt giao tranh kế tiếp, mọi vị trí thua của bạn tính là hòa. |
| EVT08 | NEGATIVE | Bách Quỷ Dạ Hành | lose_coins | Mất 100 linh thạch, mỗi vòng tăng 25, tối đa 500. |
| EVT09 | NEGATIVE | Âm Giới Triệu Hồi | skip_next_movement | Bỏ giai đoạn gieo và di chuyển ở lượt cá nhân kế tiếp. |
| EVT10 | NEGATIVE | Linh Lực Suy Kiệt | next_battle_weaken | Mỗi thức thần tham chiến của mình -2 chiến lực trong trận giao tranh tiếp theo. |
| EVT11 | NEGATIVE | Phong Ấn Linh Khế | lock_random_card | Khóa 1 thức thần ngẫu nhiên đến hết 2 lượt cá nhân tiếp theo. |
| EVT12 | NEGATIVE | Lãnh Địa Suy Vong | downgrade_territory | Giảm 1 cấp lãnh địa cấp cao nhất; nếu không có cấp ≥2, mất tối đa 50 linh thạch. |
| EVT13 | INTERACTION | Yêu Hồ Đạo Bảo | steal_coins | Lấy 100 linh thạch từ một đối thủ được chọn, mỗi vòng tăng 15, tối đa 300. |
| EVT14 | INTERACTION | Không Gian Đảo Chuyển | swap_positions | Hoán đổi vị trí với một đối thủ được chọn. |
| EVT15 | INTERACTION | Oán Linh Nguyền Rủa | curse_next_battle | Đối thủ được chọn bị -2 chiến lực mỗi lá trong trận thực sự tiếp theo. |
| EVT16 | INTERACTION | Kết Giới Phong Tỏa | block_territory_toll | Chọn 1 lãnh địa đối thủ; vô hiệu thu phí trong 1 vòng. |
| EVT17 | INTERACTION | Linh Khế Đoạt Hồn | steal_reserve_r | Lấy ngẫu nhiên 1 thức thần R dự bị của đối thủ được chọn; từ vòng 7 có thể lấy cả SR, từ vòng 14 cả SSR. |
| EVT18 | INTERACTION | Bách Quỷ Khiêu Chiến | force_direct_pvp | Chọn 1 đối thủ đủ điều kiện ở bất kỳ ô nào để giao tranh 3v3 ngay. |
| EVT19 | GLOBAL | Bách Quỷ Đại Náo | tax_owned_territories | Mỗi người mất 50 linh thạch cho mỗi lãnh địa mình sở hữu, mỗi vòng tăng 10, tối đa 200 mỗi lãnh địa. |
| EVT20 | GLOBAL | Thiên Địa Dị Biến | disable_region_bonus | Trong 1 vòng, không lãnh địa nào cộng chiến lực cho thức thần. |
| EVT21 | GLOBAL | Bình An Đại Hội | grant_all_coins_r | Mỗi người nhận 100 linh thạch và 1 thức thần R ngẫu nhiên; từ vòng 7 là SR, từ vòng 14 là SSR. |
| EVT22 | GLOBAL | Âm Dương Đảo Loạn | teleport_all_random | Mỗi người đến một ô ngẫu nhiên khác ô hiện tại; không kích hoạt ô. |
| EVT23 | GLOBAL | Bách Thương Hội Tụ | merchant_discount_half | Giảm 50% giá mua thức thần tại thương hội cho mọi người trong 1 vòng. |
| EVT24 | GLOBAL | Loạn Thế Tranh Hùng | disable_guard_bonuses | Tắt buff chiến lực do kỹ năng có điều kiện phòng thủ lãnh địa trong 1 vòng. |
| EVT25 | GLOBAL | Thiên Thần Phán Quyết | balance_by_vp | Nhóm VP thấp nhất nhận 200 linh thạch (mỗi vòng tăng 20, tối đa 500) và 1 SR, từ vòng 10 là SSR. Nhóm VP cao nhất mất 150 (mỗi vòng tăng 15, tối đa 400). Mọi người bằng VP thì không có gì xảy ra. |

## 2. Hợp đồng dữ liệu và kiến trúc

Dùng TypeScript typed registry và config, không phân tích câu mô tả để chạy effect. Có thể điều chỉnh tên type/module cho phù hợp code hiện có, nhưng không đổi ID/ý nghĩa.

```ts
type EventCategory = 'BENEFICIAL' | 'NEGATIVE' | 'INTERACTION' | 'GLOBAL';
type EventTargetType = 'SELF' | 'OPPONENT' | 'OPPONENT_TERRITORY' | 'ALL' | 'VP_GROUP';
type EventDuration = 'INSTANT' | 'UNTIL_USE' | 'NEXT_BATTLE' | 'NEXT_OWN_TURN'
  | 'TWO_OWN_TURNS' | 'ONE_TABLE_CYCLE';
interface EventDefinition {
  id: string; name: string; category: EventCategory; description: string;
  effectKey: EventEffectKey; params: EventParams; targetType: EventTargetType;
  duration: EventDuration;
}
// EventParams: discriminated union theo effectKey; giới hạn số nguyên, percent, rarity.
interface EventStatus {
  statusKey: EventStatusKey;
  sourceEventId: string;
  resolutionId: string;
  scope: 'PLAYER' | 'CARD' | 'TERRITORY' | 'GLOBAL';
  targetId: string; // 'GLOBAL' khi scope GLOBAL
  magnitude?: number;
  appliedTurnSerial: number;
  expiresBeforeTurnSerial?: number;
  expiresAfterOwnTurn?: number;
  startsOnOwnTurn?: number;
  charges?: number;
}
interface EventDeckState {
  drawPile: string[]; // index 0 là đầu
  discardPile: string[];
  pendingChoices: string[]; // tạm giữ khi chọn
  resolvingEventId: string | null;
}
```

- `data/events.json`: 25 definitions, tham số cụ thể ở §5; runtime chỉ lưu ID và trạng thái theo instance/target.
- `data/rules.json`: `eventDeckVersion: 2`, cấu hình duration, timeout, giới hạn; không để danh sách 12 lá cũ tham gia RNG. Game đang chạy: không hot-swap deck; giữ phiên bản cũ đến hết trận hoặc yêu cầu host tạo phòng/trận mới. Không reset collection/player data.
- Các thông số nguồn gốc phân loại độc lập: `sourceKind: EVENT | SKILL | REGION | RUNTIME | BASE`. Ledger buff có thêm `conditionTag` (ví dụ `GUARD_COMBAT_BONUS`), sourceId, targetInstanceId, amount, idempotency key.
- `turnSerial`: tăng 1 mỗi lượt bàn, gồm lượt pass/skip; `ownTurnCount`: tăng 1 mỗi khi bắt đầu lượt của chính người đó, không tăng khi họ phòng thủ ngoài lượt. Dùng counter engine hiện có nếu tương đương. Không dùng thời gian đồng hồ để hết hạn status.
- Mọi thao tác do server xác thực, dùng RNG seed của trận, expectedVersion, actionId, resolutionId; lock phase khi có pending choice; retry/reconnect không xử lý hai lần. State transition atomic, hoặc state machine nhiều bước có checkpoint idempotent. Chỉ một pending event resolution trên bàn; không mở một lượt phụ.
- Lưu status/deck/pending choice/deadline/RNG trong snapshot. Public log không tiết lộ pile, lựa chọn chưa chốt, card dự bị bí mật. Server gửi private payload đúng owner.

## 3. Rút bài, lượt và thời hạn

### 3.1. Rút và chọn
1. Khởi tạo 25 ID, shuffle server. Một ô event đủ điều kiện gọi `EVENT_DRAW` đúng một lần/lượt. Không tự rút thêm do hiệu ứng, kỹ năng hoặc giao tranh.
2. Chỉ khi đang ở lượt mình và đủ điều kiện skill active: có thể chọn một override rút. Quỷ Nữ Hồng Diệp xem 2, giữ 1; không stack bản sao hoặc preview thành thêm lá. Không có Diêm Ma chọn 3 ở phiên bản mới.
3. Lấy từ đầu pile đến đủ số lá, nếu thiếu thì xáo discard chưa chứa pending/resolving; lấy tối đa số còn khả dụng. Lá không chọn trả cuối drawPile đúng thứ tự ban đầu. Timeout chọn lá đầu. Mỗi lá luôn ở đúng một trong 4 nơi: draw, discard, pending unchosen, resolving.
4. Lá đã chọn **công khai cho tất cả**; resolve kể cả bất lợi hoặc không có target; không cho từ chối toàn bộ thẻ hoặc rút lại. Sau hoàn tất mọi hiệu ứng (bao gồm battle/phụ action nếu có), đưa lá đã chọn vào discard đúng một lần. Trạng thái đang tồn tại trên board độc lập với lá trong discard.
5. Khi pile hết, shuffle discard bằng RNG server. Preview của Phán Quan được phép chuẩn bị lại pile khi hết, sau đó chỉ nhìn lá đầu; không lấy bài. Không đảm bảo preview còn đúng sau khi có thao tác rút khác.
6. Hết lựa chọn hoặc mục tiêu không còn hợp lệ: server kiểm tra lại và chọn mặc định theo §5; nếu không còn mục tiêu, no-op có log. Không tạo bồi thường tùy ý.

### 3.2. Thời hạn và chống cộng dồn
- `INSTANT`: hoàn tất trong chính resolution. `UNTIL_USE`: một charge tồn tại đến lúc giao dịch đủ điều kiện thực sự commit, hoặc hết trận. Không tiêu khi xem báo giá, hủy, miễn phí vì lý do khác, thiếu tiền.
- `NEXT_BATTLE`: một charge của người chơi, áp dụng cho mọi loại battle thực sự (trực tiếp, tranh đất, yêu quái, boss), khi là attacker hoặc defender; gắn người chơi, **không gắn thẻ hiện tại**. Consume sau khóa đội hình và xác nhận battle thực sự diễn ra, chỉ một lần kể cả retry. Không consume khi từ chối, bỏ qua hoặc auto-win garrison rỗng không có giao tranh.
- `NEXT_OWN_TURN`: áp dụng đúng lượt cá nhân t+1 của người bị ảnh hưởng, hết cuối lượt đó; kể cả pass/disconnect vẫn hết. `TWO_OWN_TURNS`: nếu áp dụng lúc owner có turnCount=t, tồn tại ngay và đến hết t+2; không giảm khi bị tấn công ngoài lượt. Cleanup trước lượt kế tiếp.
- `ONE_TABLE_CYCLE`: nếu rút trong turnSerial=s, active ngay, hết **trước TURN_PREP của s+N** (N = số seat tham gia lúc áp dụng). Với 4 người, rút ở lượt A serial 10, active phần còn lại lượt A10, B11,C12,D13, hết trước A14. Không hết sớm ở ROUND_END, không kéo dài do mất kết nối. Giữ seat order/pass cố định theo game engine; nếu engine bỏ seat, vẫn dùng mốc serial đã lưu.
- Cùng statusKey + scope + targetId: không thêm bản ghi, không cộng biên độ/charge; khi nhận lại, refresh thời hạn nếu dài hơn, giữ max 1 charge. Với EVT11, nếu owner đang có card lock từ event, refresh chính card đó, không khóa thêm thẻ.
- EVT10 và EVT15 cùng nhóm event penalty: dùng mức giảm lớn hơn (tối đa -2/lá), **consume cả hai** nếu cả hai đủ điều kiện ở chính battle đó. EVT06 là bonus riêng, được cộng đại số với penalty. Các event không xóa lẫn nhau chỉ vì net bằng 0.
- Nhiều global status khác loại cùng active được phép; mỗi loại có timer độc lập. Status không được reset ở giao dịch, đổi đội, đổi chủ trừ quy định riêng.

### 3.3. Điều phối lượt và di chuyển
- Luồng thường: TURN_PREP -> WAIT_ROLL -> ROLL_MODIFIER -> MOVING -> TILE_ACTION -> OPTIONAL_ENCOUNTER -> TURN_MANAGE -> END_TURN.
- (Đợt 32: đã bỏ giới hạn 1 lá sự kiện và 1 trận mỗi lượt, xem cuối CLAUDE.md.) Theo dõi `eventDrawUsed`, `battleUsed`, `normalMovementUsed`, `extraEventMoveUsed`, `optionalEncounterSuppressed`, `tileResolutionCount` trong TurnContext. Giữ giới hạn 1 battle kể cả battle do EVT18 hoặc ô đích EVT05 tạo ra.
- EVT05 là ngoại lệ duy nhất có kích hoạt ô đích sau event. Không gọi đệ quy game loop. Chuỗi tối đa: event gốc -> ô đích EVT05 -> lãnh địa do ô teleport chuẩn (nếu chọn). Không có event draw lần hai; không encounter bổ sung sau bất kỳ event displacement nào. Nếu đi đến ô yêu quái/boss/lãnh địa và còn battle budget, xử lý như tile action chuẩn. Không thưởng START do extra/event movement.
- EVT14 và EVT22 chỉ set position, không xử lý ô đến hoặc ô đi qua, không battle/thu phí/triệu hồi/START. Mọi người vẫn ở vị trí mới từ lượt sau.
- Nếu không có event displacement và chưa tiêu battle budget, encounter thường vẫn có thể diễn ra trên ô event sau khi resolve. Không tự tạo encounter cho người đang ngoài lượt.
- EVT09 skip WAIT_ROLL, ROLL_MODIFIER, MOVING, TILE_ACTION và OPTIONAL_ENCOUNTER; vẫn TURN_PREP (trừ preview trước gieo), quản lý đội/nâng cấp bình thường và END_TURN. Người bị skip vẫn có thể phòng thủ nếu bị người khác thách đấu. Không xử lý lại ô đang đứng.

## 4. Thứ tự ưu tiên và quy tắc tài nguyên

### 4.1. Tiền, giá và phí
- Mọi số nguyên, tiền không âm. Thưởng hệ thống đi qua credit/debt pipeline hiện có (nếu luật nợ toll bật, tiền thu trả nợ trước). Phạt event chỉ debit số dư hiện có, **không tạo nợ mới**. Không tạo nợ cho trộm, mua, nâng cấp, capture hoặc phí PvP.
- Trộm: lấy min(amount, victim.coins khả dụng), debit nạn nhân và credit bên lấy atomic; nếu bên lấy đang nợ xử lý như thu nhập thông thường. Không mint tiền thay phần thiếu. Nếu target không tiền, no-op.
- EVT04: một discount tối đa cho mỗi giao dịch theo luật skill. Tính các phương án độc lập từ basePrice, cho chọn 1 (UI hiển thị giá, nguồn giảm). Timeout khi đang chờ chọn ưu đãi: không dùng ưu đãi; quyết định mua/hủy theo flow gốc. Nếu dùng EVT04, giá floor(basePrice×0.5), consume khi commit thành công. Nếu chọn skill thay thế, giữ charge EVT04. Không dùng cho capture 100, merchant hoặc toll. Giới hạn nâng cấp/lượt giữ nguyên.
- Tính toll: base theo cấp -> bonus trấn thủ đúng hệ (+10%/thẻ) và Huy Dạ Cơ (+25%, cap multiplier 1.6) -> floor -> nhân 2 nếu thua tranh đất -> kiểm tra chặn thu EVT16 -> xét miễn phí thường EVT03. Nếu EVT16 active thì effectiveToll=0 cả phí thường và phí thua trận; không phát sinh nợ, không consume EVT03. EVT03 chỉ áp dụng khi chọn trả phí thông thường, **không miễn phạt thua battle**; không consume khi tự nhiên toll=0 hoặc thắng.
- EVT23 giá merchant = floor(basePrice×0.5), không thay offer/rarity; quote lại ở thời điểm commit, kiểm tra active status, số dư/limit 1 purchase/lần ghé. Không giảm giá lãnh địa. Không hồi tố giao dịch cũ.
- EVT19/EVT25 xác định target và số tiền từ snapshot trước resolve, rồi áp dụng atomic theo seat order. VP = achievement VP + tổng level đất đang sở hữu, không lấy giá trị cache cũ. Không gọi kiểm tra game-over giữa transaction; dùng mốc kiểm tra chiến thắng hiện hành.

### 4.2. Nhận và chuyển thẻ
- Dùng grantCard engine, giữ đúng max bản sao và instanceId duy nhất. R/SR nhận từ event chọn ngẫu nhiên đều giữa các definition đúng rarity còn hợp lệ (không x2 trọng số vùng, chỉ áp dụng trọng số vùng cho triệu hồi ô).
- Nếu SR hết hợp lệ: fallback R; nếu R hết, trả 50 coins từ hệ thống. Nếu event yêu cầu R mà R hết: trả 50 coins, không lên SR/SSR. Mỗi phần thưởng 1 instance trong reserve. Không gọi SUMMON_DRAW, không cho Hoa Điểu Quyển chọn 2.
- EVT17 chỉ đổi quyền sở hữu một instance R reserve không nghỉ, không event-lock, không trade/battle lock; người nhận còn chỗ theo cap. Không lấy active, garrison, SR/SSR. Giữ instanceId, runtimePowerBonus và cooldown còn lại theo số lượt cá nhân; khi chuyển owner, rebasing cooldown theo turn count owner mới, không reset để exploit. Không tạo instance mới, không xóa thẻ nạn nhân. Đây là ngoại lệ chuyển thẻ không cần consent của luật trade. Không thay luật trade thường/PvP thường.
- EVT11 lock riêng khỏi `restUntilTurn` và combat seal. Locked card vẫn thuộc owner, có thể để nguyên assignment hoặc chuyển về reserve, không đưa lại vào active/garrison khi đang lock; trong battle slot đó coi như trống, không kể bonus toll/skill hay đếm là ally hiện diện. Không mua bán/chuyển chủ/tham chiến/kích hoạt skill. Cho phép thay bằng reserve hợp lệ, không tự chọn thẻ đắt khác. Hết lock không tự thêm lại slot nếu đã được thay. Chọn random trong owned eligible cards không bị nghỉ hoặc lock khác, gồm active/reserve/garrison. Không bắt buộc giữ đủ 3 slot; rule slot trống giữ nguyên. Nếu luật nghỉ tắt, event lock vẫn hoạt động. EVT07 và revive không xóa lock.

### 4.3. Battle pipeline: ghép vào SHIKIGAMI_SKILLS.md
1. Khóa đội, lọc card không eligible (nghỉ, event-lock, sai assignment), chốt snapshot status khi battle bắt đầu. Không tiêu effect nếu battle không thật.
2. PREVIEW_REORDER -> SEAL đồng thời theo luật gốc. Seal vô hiệu nhánh battle của skill, không có tác dụng lên event status hay region buff.
3. BASE/RUNTIME -> REGION (+2 thức thần cùng hệ hoặc có tên ở lãnh địa, đợt 34, trừ khi EVT20 active) -> EVENT (+1 EVT06, -1 EVT10 hoặc -2 EVT15) -> PROTECT_AND_RESTRICT -> BASE_MODIFIERS.
4. EVT24 chỉ lọc modifier dương có conditionTag=GUARD_COMBAT_BONUS. Các skill phòng thủ âm/seal hoặc không phụ thuộc điều kiện phòng thủ vẫn chạy. Không đổi garrison eligibility, không tắt thu phí/discount, không tắt +2 buff hệ (trừ khi EVT20 đồng thời active).
5. CLEANSE -> ANTI_BUFF -> PRELIMINARY_COMPARE -> PRELIMINARY_TRIGGER -> FINAL_COMPARE; mọi so sánh sơ bộ/cuối đều tính event modifier; max(0,base+runtime+region+event+skill hợp lệ), không clamp từng modifier. Điều kiện so sánh basePower nguyên gốc không bị ảnh hưởng.
6. Kết quả, tiền/VP chuẩn (event không cấp VP trực tiếp) -> hậu chiến skill -> rest/revive -> post-move một lần -> persist. Dùng battleId idempotent. Không đảo ngược kết quả vì status vừa hết sau trận.

**Cách phân biệt chống xung đột:** buff/debuff event là hiệu ứng môi trường do hệ thống, không phải skill của ally/enemy, không phải buff lãnh địa. Vũ Nữ, Nhất Mục Liên, Hoa Điểu Quyển chỉ cleanse/protect modifier âm SKILL; Tuyết Nữ/Trậm chỉ hạn chế hoặc trừ support SKILL đúng phạm vi. Không can thiệp EVENT (kể cả EVT15 do đối thủ chọn). Seal không xóa event, hồi phục không xóa event-lock. Buff tự thân và runtime giữ luật hiện có.

## 5. Handler chi tiết từng lá và test tối thiểu

Cột Duration/target dùng enum §2. Params là dữ liệu cho events.json, không hardcode vào UI. Tất cả test dùng deterministic RNG. Đối với mọi target bắt buộc, UI cho biết mục tiêu hợp lệ, timer maxActionSeconds (mặc định 30 giây, battle selection dùng 12 giây). Timeout default deterministic seat/index thấp nhất trong tập hợp còn hợp lệ, trừ EVT05 mặc định tiến 1, lựa chọn event draw mặc định lá đầu. Không tự chọn mục tiêu từ dữ liệu bí mật client.

### EVT01 — Thần Tài Ban Phúc
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** gốc 100, +25 mỗi vòng bàn, tối đa 500 (từ vòng 17).
- SELF / INSTANT; params amount=100.
- Credit 100 qua money pipeline. Không gọi hook qua START.
- Test: 500 -> 600 nếu không nợ; Tọa Phu active không tăng thêm 40.

### EVT02 — Linh Khế Kỳ Duyên
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** từ vòng 10 là SSR; hết thẻ thì hạ bậc SSR → SR → R → 50 linh thạch.
- SELF / INSTANT; rarity=SR, count=1, fallback=R, fallbackCoins=50.
- Grant một instance reserve từ pool hợp lệ theo §4.2. Không cho chọn 2, không trigger merchant.
- Test: SR có đủ 3 bản bị loại; có SR khác thì nhận đúng 1; hết SR fallback R; hết cả hai thưởng 50.

### EVT03 — Thần Linh Bảo Hộ
- SELF / UNTIL_USE; charges=1; statusKey=WAIVE_TOLL.
- Lưu token vào người rút, miễn toll thường lần sau theo §4.1. Không có quyền miễn phí capture/nâng cấp/phạt.
- Test: phí 124 -> 0, mất token khi người chơi xác nhận trả phí; thua tranh đất phí 248, token còn; EVT16 đang active, token vẫn còn.

### EVT04 — Thiên Thời Địa Lợi
- SELF / UNTIL_USE; charges=1, discountPercent=50; statusKey=TERRITORY_DISCOUNT.
- Dùng một lần nếu được chọn tại PURCHASE_QUOTE/UPGRADE_QUOTE, giá 200->100 hoặc 180->90 hoặc 300->150. Không stack skill giảm giá.
- Test: Linh Lộc giảm 60 riêng (180->120), event riêng (180->90); không có giá 60; hủy giao dịch giữ token; cap 1 nâng cấp/lượt.

### EVT05 — Thần Hành Chi Thuật
- SELF / INSTANT; minSteps=1,maxSteps=6,activateDestination=true,allowEventDraw=false,grantStartReward=false,allowEncounter=false.
- Bắt buộc chọn số nguyên 1–6; từ pos p đến (p+steps)%28. Không gieo hoặc gọi ROLL_MODIFIER. Nếu ô đích là event/START: chỉ dừng, không rút/nhận tiền. Nếu ô teleport: cho chuyển đến lãnh địa theo luật ô teleport rồi xử lý lãnh địa đúng 1 lần. Các ô còn lại dùng handler chuẩn đúng 1 lần. Không optional encounter; vẫn TURN_MANAGE. Nếu đã có battle budget bị tiêu, option đòi battle bị vô hiệu; mặc định dùng option không battle hợp lệ.
- Test: p=23 chọn 5 ->0, không +200/+40; p=2 chọn 1->3 xử lý đất; p=13 chọn 5->18 không rút event; p=18 chọn 3->21 rồi teleport đến đất không chạy loop; không cooldown xúc xắc.

### EVT06 — Bách Quỷ Tụ Linh
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** amount=2. Dùng chung trạng thái với Thần Xã (+1): không cộng dồn, giữ mức cao hơn.
- SELF / NEXT_BATTLE; amount=1,charges=1; statusKey=NEXT_BATTLE_EVENT_BUFF.
- +1 EVENT cho mỗi thẻ có thật của owner trong battle kế tiếp, cả defender/PvE; không thêm slot rỗng. Consume theo §3.2.
- Test: 3/4/5 ->4/5/6 trước skill; Trậm/Tuyết Nữ không xóa +1; nếu battle bị từ chối, charge còn.

### EVT07 — Thần Điện Ban Ân
- SELF / INSTANT; recoverScope=ALL_OWNED_REST.
- Xóa restUntilTurn của mọi instance đang nghỉ thuộc owner, không đổi assignment, cooldown, event-lock, runtimePowerBonus. Nếu room không có nghỉ hoặc không có thẻ nghỉ: no-op.
- Test: 2 thẻ nghỉ, trong đó 1 event-lock, cả hai hết nghỉ nhưng lá lock vẫn không dùng được.

### EVT08 — Bách Quỷ Dạ Hành
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** gốc 100, +25 mỗi vòng bàn, tối đa 500 (từ vòng 17). Vẫn không ghi nợ.
- SELF / INSTANT; amount=100.
- Debit min(100,coins). Không nợ hoặc lấy thẻ thay tiền.
- Test: 30->0, 0->0, debt không đổi.

### EVT09 — Âm Giới Triệu Hồi
- SELF / NEXT_OWN_TURN; skippedPhase=MOVEMENT; statusKey=SKIP_MOVE.
- Gắn target ownTurnCount+1; lượt đã rút không bỏ dở. Tới lượt kế áp dụng §3.3. Giữ quản lý/upgrade; không cho skill reroll/advance thay thế hoặc Phán Quan preview trước roll. Không tạo ô Âm Giới trên map.
- Test: t=4 rút, t=5 không roll/land/encounter, t=6 bình thường; phòng thủ giữa t4/t5 được phép.

### EVT10 — Linh Lực Suy Kiệt
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** amount=-2. Có cả EVT15 thì vẫn chỉ -2.
- SELF / NEXT_BATTLE; amount=-1,charges=1; statusKey=NEXT_BATTLE_EVENT_WEAKEN.
- Mỗi thẻ tham chiến của owner -1 EVENT. Cùng nhóm penalty với EVT15.
- Test: base 0 không âm; nếu EVT15 có mặt chỉ -2 và cả hai charge tiêu; Vũ Nữ không xóa -1 event.

### EVT11 — Phong Ấn Linh Khế
- SELF / TWO_OWN_TURNS; count=1; statusKey=EVENT_CARD_LOCK.
- RNG chọn 1 owned eligible instance §4.2; nếu đang có event-lock refresh nó. Ghi target instanceId, expiry owner t+2. Công khai tên/thông tin thẻ nếu vốn đã công khai; thẻ reserve bí mật chỉ báo owner, người khác thấy số thẻ bị khóa.
- Test: rút t=7, lock hết cuối t=9, usable t=10; bị seal/revive không xóa; active slot lock loại khỏi battle, thay bằng reserve được; guard lock mất toll bonus tương ứng, không chuyển nhượng được.

### EVT12 — Lãnh Địa Suy Vong
- SELF / INSTANT; levelDelta=-1,minLevel=1,fallbackLoss=50.
- Tìm đất owner cấp ≥2, lấy cấp lớn nhất, hòa cùng cấp chọn tileIndex thấp nhất. Set level-1; giữ nguyên chủ/garrison/status vùng; cập nhật giá phí và current territory VP ngay. Không hoàn phí nâng cấp, không chuyển thành vô chủ. Nếu không có đất cấp ≥2, mất tối đa 50 coins.
- Test: level 3+2 -> 2+2, VP sở hữu giảm 1, không trừ achievementVP; đất cấp 1 giữ nguyên, trừ 50 nếu không có đất cao hơn.

### EVT13 — Yêu Hồ Đạo Bảo
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** gốc 100, +15 mỗi vòng bàn, tối đa 300 (từ vòng 15).
- OPPONENT / INSTANT; amount=100.
- Chọn đối thủ khác owner, tồn tại trong game và coins>0. Debit/credit atomic §4.1. Không coi là PvP/encounter; không kích hoạt Truy Nguyệt/Bỉ Ngạn Hoa; không cần cùng ô.
- Test: target 60 -> 0, owner được 60 trước trả nợ; không VP; không mục tiêu còn tiền thì no-op.

### EVT14 — Không Gian Đảo Chuyển
- OPPONENT / INSTANT; activateDestination=false,grantStartReward=false.
- Chọn đối thủ khác owner và ở ô khác; swap position atomic, không cần đồng ý. Không đổi lãnh địa sở hữu/garrison, không gọi move path; suppress encounter của lượt đang xử lý.
- Test: A23/B0 -> A0/B23, không +200, không rút event ở B, không Truy Nguyệt/Tọa Phu.

### EVT15 — Oán Linh Nguyền Rủa
- OPPONENT / NEXT_BATTLE; amount=-2,charges=1; statusKey=NEXT_BATTLE_EVENT_CURSE.
- Chọn đối thủ bất kỳ, gắn player status (không chọn từng card). Áp dụng vào tất cả card thật trong battle tiếp theo của họ, kể cả trận phòng thủ ngoài lượt; không trigger ở miễn/retreat.
- Test: 5/5/5 ->3/3/3 trước skill; nếu có EVT10 không thành -3; skill protect không chặn curse, trận sau hết.

### EVT16 — Kết Giới Phong Tỏa
- OPPONENT_TERRITORY / ONE_TABLE_CYCLE; statusKey=BLOCK_TERRITORY_TOLL.
- Chọn lãnh địa có chủ khác người rút. Tắt thu phí và phạt thua battle tại đúng territoryId. Không tắt mua/capture/upgrade/đánh chiếm, buff hệ, garrison hoặc VP. Nếu đổi chủ, status vẫn theo territoryId đến hết hạn; UI cảnh báo trước capture.
- Test: Huy Dạ Cơ + garrison tạo quote 124, thực trả 0 (thua cũng 0), không consume EVT03/không nợ. Upgrade/capture vẫn trả tiền chuẩn; hết hạn khôi phục toll.

### EVT17 — Linh Khế Đoạt Hồn
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** từ vòng 7 pool gồm R và SR, từ vòng 14 gồm cả SSR; rút đều trên các thẻ dự bị hợp lệ. Vẫn không lấy thẻ xuất chiến/trấn thủ.
- OPPONENT / INSTANT; rarity=R, count=1, reserveOnly=true.
- Chỉ hiển thị đối thủ có ít nhất 1 instance hợp lệ theo §4.2 (không lộ danh sách). Chọn người, server random đều trên các instance eligible của người ấy, chuyển đúng 1. Chủ thẻ không có quyền veto vì là hiệu ứng bắt buộc; nếu không có mục tiêu no-op. Không cho đổi sang SR hoặc cướp từ active/garrison khi không có R dự bị.
- Test: 1 R active, 1 R reserve nghỉ, 1 R reserve đủ điều kiện, chỉ lấy lá thứ 3; nếu người rút đã max bản sao tên đó thì không hợp lệ.

### EVT18 — Bách Quỷ Khiêu Chiến
- OPPONENT / INSTANT; battleType=DIRECT_PVP, forced=true, requiresSameTile=false.
- Chỉ khi lượt hiện tại chưa dùng battle; cả hai có ≥1 card active đủ điều kiện, không bận battle/trade khác. Có thể chọn bất kỳ đối thủ đủ điều kiện, không cần cùng ô. Nếu không có mục tiêu hoặc battle budget hết: no-op.
- Gọi battle pipeline DIRECT_PVP với source=EVENT, forced=true, regionId=null. Không di chuyển token; không đăng ký trận lãnh địa dù một bên đứng ở đó; dùng đội active, không rút garrison. Forced là ngoại lệ với casual refusal/challenge retreat: không thể từ chối/né bằng phí 30; timeout chọn đội hình active hợp lệ mặc định.
- Battle thật tiêu budget của lượt rút, không tiêu lượt di chuyển của defender. Giữ reward direct PvP 100 tối đa, +1 VP theo cap cặp/vòng, hòa không thưởng và nghỉ theo luật phòng. Không có VP riêng cho card event. Mọi kỹ năng PvP trực tiếp được kích hoạt đúng điều kiện, xem §6. Không mở OPTIONAL_ENCOUNTER lần nữa.
- Test: A ở event, B xa; Bỉ Ngạn Hoa B được preview; Tu Tá chỉ được di chuyển nếu A là bên thắng và có skill; B thắng không di chuyển ngoài lượt; Truy Nguyệt không tạo hook gặp mặt; thắng cùng cặp trong vòng không nhận thêm VP nếu cap đã dùng.

### EVT19 — Bách Quỷ Đại Náo
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** gốc 50 mỗi lãnh địa, +10 mỗi vòng bàn, tối đa 200 mỗi lãnh địa (từ vòng 16).
- ALL / INSTANT; amountPerOwnedTerritory=50.
- Snapshot số đất có chủ theo từng player (mỗi đất 1, không nhân cấp). Mỗi người kể cả người rút mất min(coins,50×count); đất vô chủ không tính.
- Test: 4 người có (2,1,1,0) đất -> phạt (100,50,50,0) trước clamp. Không nợ/không thu tiền về owner.

### EVT20 — Thiên Địa Dị Biến
- ALL / ONE_TABLE_CYCLE; statusKey=DISABLE_REGION_BONUS.
- Tắt chính regionPowerBonus=+2 trong mọi battle tại lãnh địa; hai bên như nhau. Không tắt hệ, tên vùng, kỹ năng địa danh, kinh tế toll, guard hoặc weight triệu hồi. Không thay 4 vùng đang chơi.
- Test: Hoang Xuyên Chủ tại Sông Hoang Xuyên 7+0+3=10 trước modifier khác; khi hết hạn về 12; Trậm vẫn không đụng runtime.

### EVT21 — Bình An Đại Hội
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** thẻ là SR từ vòng 7, SSR từ vòng 14 (cùng mốc với thưởng Xuất phát); hết thẻ thì hạ bậc. 100 linh thạch giữ nguyên.
- ALL / INSTANT; coins=100, rarity=R,count=1,fallbackCoins=50.
- Với mọi seat còn trong trận kể cả seat offline/pass, credit 100 rồi grant R theo §4.2, theo seat order. Nếu R hết, người đó nhận 50 thay lá R (tổng tiền thưởng 150 trước nợ). Không mở SUMMON_DRAW.
- Test: 6 người nhận đủ 6 khoản; cap từng người; RNG/reconnect không grant lại.

### EVT22 — Âm Dương Đảo Loạn
- ALL / INSTANT; excludeCurrentTile=true,activateDestination=false.
- Snapshot vị trí, mỗi seat random đều trong 27 ô khác vị trí của chính họ, mọi điểm đến cho phép trùng nhau. Tính hết rồi commit atomic; không thưởng START, skill movement, encounter, tile action, phí. Suppress encounter lượt rút; không mở lượt mới.
- Test: có người tới START và có hai người tới cùng boss; không thưởng, không battle, không steal encounter; không ai giữ nguyên ô.

### EVT23 — Bách Thương Hội Tụ
- ALL / ONE_TABLE_CYCLE; statusKey=MERCHANT_DISCOUNT; discountPercent=50.
- Mọi người mua merchant giá R/SR/SSR lần lượt 40/90/175 theo giá gốc hiện tại. Vẫn 3 offer, refresh của Thanh Oa Từ Khí tối đa 1, mua 1/lần ghé. Không extra summon.
- Test: refresh vẫn còn ưu đãi; mua SR 90; giao dịch mới sau expiry SR 180; không giảm upgrade.

### EVT24 — Loạn Thế Tranh Hùng
- ALL / ONE_TABLE_CYCLE; statusKey=DISABLE_GUARD_COMBAT_BONUS.
- Trong battle phòng thủ lãnh địa, filter ledger các modifier dương từ skill với điều kiện trấn thủ/phòng thủ. Cụ thể Khuyển Thần +2 ally, Binh Dũng +2, Bạch Lang +3, Huy Dạ Cơ +2, Lang Dạ Xoa Cơ +2 bị tắt. Seal của Lang Dạ Xoa Cơ vẫn kích hoạt; Huy Dạ Cơ toll +25% còn; hiệu ứng không phụ thuộc trấn thủ (Bất Tri Hỏa, Thiên Chiếu...) còn; buff +2 hệ còn trừ EVT20.
- Test: Bạch Lang base5 +2 hệ=7 thay vì 10; Lang Dạ seal còn, +2 mất; attacker Linh Lộc +2 tấn công không bị tắt. EVT20+EVT24 đồng thời bỏ cả +2 hệ và bonus guard.

### EVT25 — Thiên Thần Phán Quyết
- **Đợt 30 (2026-12-24), thay số cũ bên dưới:** thấp nhất +200, +20 mỗi vòng (tối đa 500) và 1 SR, từ vòng 10 là SSR; cao nhất -150, +15 mỗi vòng (tối đa 400).
- VP_GROUP / INSTANT; lowCoins=150,lowRarity=SR,lowCount=1,highLoss=100,tiePolicy=ALL_TIED_EXTREMES_UNLESS_ALL_EQUAL.
- Snapshot VP hiện tại tất cả seat còn trong trận. Nếu min==max thì thông báo thế cân bằng, không thưởng/phạt. Nếu khác: mọi người đồng hạng thấp nhất được 150 + 1 SR (fallback §4.2); mọi người đồng hạng cao nhất mất tối đa 100. Các nhóm rời nhau; người rút cũng nằm trong nhóm phù hợp. Không trừ/cộng VP trực tiếp, không lấy tiền người cao để trả người thấp (hai thao tác hệ thống độc lập).
- Test: VP [1,1,3,5,5,2] -> hai người đầu thưởng, hai người VP5 bị phạt; [0,0,0,0] no-op; người có 20 coins chỉ mất 20.

## 6. Tương thích kỹ năng thức thần

### 6.1. Hai chỉnh sửa đang chờ đồng bộ (không giữ nhánh cũ)
- Diêm Ma (`diem-ma`): đề xuất gần nhất `seal_weaken_adjacent_2`, giữ SSR/Ám/basePower 5. SEAL đối diện đồng thời; nếu source không bị seal, BASE_MODIFIERS giảm 2 lên 1 thẻ địch liền kề với slot đối diện, khác target seal (chọn trước lật; kiểm tra adjacency trên final layout; target không hợp lệ fallback trái rồi phải; không có bỏ qua). Debuff là SKILL, được protect/cleanse như bình thường. Không EVENT_DRAW, không xem 3. Nếu client/prompt chủ dự án đã cập nhật phiên bản khống chế khác, không ghi đè số đó.
- Truy Nguyệt Thần (`truy-nguyet-than`): đề xuất gần nhất `encounter_steal_30`, SR/Quang/basePower 4. Chỉ khi owner đang lượt dừng bằng normal movement ở cùng ô đối thủ, source active hợp lệ, chưa cooldown, còn cho encounter, chọn 1 đối thủ để lấy tối đa 30; optional, cooldown 2 lượt cá nhân kể từ khi lấy thực sự >0. Không yêu cầu đánh, không đi ngang, không displacement event/teleport/post-battle move, không khi battle budget đã dùng, không steal khi người khác bị ép PvP bởi EVT18. Bỏ hẳn nhánh pvp_steal_40. Bỉ Ngạn Hoa giữ cơ chế preview/swap/steal40 của mình. (Đợt 9, 2026-12-20: Truy Nguyệt Thần đổi sang `dice_face_coins` — lắc ra 1/6 nhận 50; Bỉ Ngạn Hoa đổi sang `mark_tile_vp`. Xem SHIKIGAMI_SKILLS.md.)
- Nếu seed/document/registry hiện còn key cũ, cập nhật đồng bộ theo ID và test, không tạo definition mới hoặc giữ alias chạy song song. Nếu đang giữ thiết kế khác do owner chốt thì ghi chú khác biệt trong PROJECT_STATE.md. Không tự sửa các thẻ khác ngoài mapping cần cho event.

### 6.2. Ma trận ưu tiên các nhóm skill liên quan (đủ 45 thẻ)
| Nhóm thẻ/skill | Event liên quan | Quy tắc |
|---|---|---|
| Hồng Diệp, Phán Quan, Diêm Ma | Mọi event | Hồng Diệp chọn 2 giữ 1; Phán Quan preview đầu riêng tư trước roll (không ở lượt skip); Diêm Ma không chọn bài. |
| Tọa Phu | 01/05/14/22 | Chỉ PASS_START bình thường, không bonus cho thưởng hoặc dịch chuyển sự kiện. |
| Sơn Thố, Tiểu Lộc Nam, Dĩ Tân Chân Thiên, Liêm Dứu, Phong Dương Quân | 05/09/14/22 | Modifier/reroll chỉ WAIT_ROLL chuẩn; không sửa bước event, không tốn cooldown khi skip. Nhánh battle Phong Dương Quân chạy thường. |
| Thiết Thử, Sơn Đồng, Giác, Linh Lộc Ngự Tiền | 04/11/12/16 | Một discount mỗi giao dịch; event và skill không stack; chọn một; locked source không có discount. Nhánh chiến đấu Linh Lộc không bị EVT24 tắt. |
| Thanh Oa Từ Khí | 23 | Refresh offer bình thường; giá giảm toàn cục, không thêm số mua. |
| Hoa Điểu Quyển | 02/06/10/15/21/25 | Grant event không qua summon override; protection skill không chặn event modifier. |
| Đào Hoa Yêu, Anh Hoa Yêu | 07/11/18 | Chỉ xóa rest hợp lệ; không xóa event-lock. Battle thật do event vẫn có hậu chiến nếu không seal. |
| Nhất Mục Liên, Vũ Nữ, Tuyết Nữ, Trậm | 06/10/15/20/24 | Chỉ skill ledger là target của protect/cleanse/restrict/anti-buff theo mô tả; không tác động nguồn EVENT/REGION/RUNTIME. |
| Khuyển Thần, Binh Dũng, Bạch Lang, Huy Dạ Cơ, Lang Dạ Xoa Cơ | 11/16/20/24 | Garrison locked không tham gia hoặc sinh kinh tế; 16 chặn toll, 20 chỉ tắt region, 24 tắt bonus guard có điều kiện, giữ seal/toll. |
| Hoang Xuyên Chủ | 20/24 | +3 domain riêng vẫn có nếu đúng regionId; không có regionId đối với EVT18. |
| Bát Nhã | 06/10/15/18 | Seal skill battle, không seal event; không hủy preview đã diễn ra. |
| Bỉ Ngạn Hoa, Thanh Hành Đăng, Tửu Thôn Đồng Tử, Tu Tá Chi Nam, Truy Nguyệt Thần | 13/14/17/18/22 | EVT18 là battle PvP thật nên preview/steal/bonus/growth hợp lệ; Tu Tá chỉ post-move owner đang lượt, no tile/START, không encounter; Truy Nguyệt chỉ normal encounter. Các event trộm/chuyển chỗ tự thân không phải PvP. |
| Tam Vỹ Hồ, Hắc Vô Thường, Yêu Đao Cơ | 06/10/15 | So basePower nguyên gốc, không so event modifier. |
| Tỳ Mộc Đồng Tử | 06/10/15/20/24 | So sơ bộ gồm event ledger, trigger đúng 1 lần, không tính lại chuỗi. |
| Bạch Vô Thường, Đại Thiên Cẩu, Thanh Cơ, Tiêu Đồ, Huỳnh Thảo, Cô Hoạch Điểu, Bất Tri Hỏa, Thiên Chiếu | 06/10/11/15/24 | Skill chạy chuẩn, cộng ledger event riêng; bỏ slot lock khỏi adjacency/ally count; 24 không vô hiệu buff có điều kiện không phải phòng thủ. |

## 7. UI, công khai và kiểm thử

### UI tối thiểu
- Modal khi rút sự kiện: tên, nhóm (màu + chữ), hiệu ứng, số tiền/thay đổi thật, target nếu có, countdown khi cần chọn, xác nhận. Chỉ owner có nút chọn; mọi người nhìn kết quả sau khi chọn. Không để modal animation khóa game vô hạn.
- Panel trạng thái: event status của player/territory/global với thời hạn rõ (lượt cá nhân, trận tiếp theo, lần dùng, còn bao nhiêu lượt bàn). Hiển thị icon trạng thái card lock khác rest/seal; price breakdown, battle modifier EVENT riêng; khi no-op lý do rõ. Không biến board thành RPG.
- Preview riêng của Phán Quan/Hồng Diệp không gửi vào public log. Không gửi reserve bí mật/seed RNG hoặc danh sách drawPile trong snapshot public.
- Log ví dụ: “A rút Thiên Địa Dị Biến — buff hệ +2 bị tắt cho đến lượt A tiếp theo”; “B trả 0 (Kết Giới Phong Tỏa), chưa dùng Thần Linh Bảo Hộ”.

### Acceptance tests ngoài 25 test ở §5
- Schema: đúng 25 unique ID/effectKey, phân nhóm 7/5/6/7; tất cả registry code có handler; no legacy EVT count. Mỗi test handler cần trigger, no-op/invalid, state expected, idempotent retry.
- Deck conservation: trong mọi phase tổng 25 ID thuộc đúng 1 zone; draw thường, Hồng Diệp 2 chọn 1 (pile còn 1), reshuffle khi thiếu, preview không mất lá, timeout, reconnect đúng pending/deadline. Event effect chỉ chạy một lần.
- 4 và 6 seat: kiểm tra status global rút giữa vòng, hết trước s+N; cùng status refresh không stack; khác global cùng active; pass/skip/disconnect không làm kéo dài đồng hồ.
- Economy: đủ/thiếu tiền, đang nợ, không âm, chọn 1 discount, quote cũ, max 1 upgrade, toll event0 vs waive charge, thua x2, đổi chủ khi block toll. EVT12 đổi đúng territoryVP, không trừ achievementVP.
- Movement: EVT05 về START, đi event, tới teleport, đích battle tùy budget; EVT14/22 không activate, không double START; EVT09 không reroll hoặc nhận phần thưởng ô cũ; post-battle move không sinh event.
- Combat: buff/debuff không bị seal/cleanse/protect/anti-buff nhầm; EVT06 cùng 10/15 consume đúng; slot lock không skill/ally/toll; EVT24 giữ seal và toll của Lang Dạ/Huy Dạ, EVT20 giữ +3 domain; Tỳ Mộc không recursive; forced direct PvP max1/turn, no refusal, tie/reward/cap đúng; không consume NEXT_BATTLE khi no combat.
- Card economy: reward R/SR fallback, cap bản sao, EVT17 chuyển đúng instance không xóa/mất card, không lấy garrison/locked/rest, mọi RNG replay deterministic.
- Server: malicious targetId, wrong phase/player, duplicate actionId, stale expectedVersion, disconnect trong event/battle, private info leak, timeout no target, restart/resume không phát tiền hai lần. End game vẫn check mốc hiện hành.
- Integration: chơi mô phỏng ít nhất 1 vòng 4 người và 1 vòng 6 người; inject EVT05/11/16/18/20/24 để test nhanh; test regression toàn bộ 45 skill hiện có; báo pass/fail thực tế, không claim implemented nếu handler placeholder.

## 8. Prompt ngắn cho Claude Desktop (tối ưu token)

```text
Đọc EVENT_SYSTEM_25.md, PROJECT_STATE.md nếu có, rồi chỉ đọc
các module và đoạn đặc tả được dẫn chiếu liên quan Event, Turn,
Economy, Battle, Territory, Shikigami, UI sự kiện.

Thay bộ 12 event bằng 25 event V0.2 đúng đặc tả này.
Tích hợp vào engine hiện tại, không dựng lại game, không đổi UI
ngoài phần event/status. Giữ những luật khác và dữ liệu người dùng.
Kiểm tra Diêm Ma/Truy Nguyệt Thần theo §6.1 trước khi chỉnh.
Tạo data/events.json + registry typed + migration/version guard,
server authoritative, duration/priority/idempotency và test.
Thực hiện theo thứ tự: schema/deck -> status -> handlers ->
battle/economy/movement hooks -> UI -> regression test.
Không tự bổ sung sự kiện hay thay con số. Nếu code khác luật ở
điểm ngoài phạm vi tài liệu, ghi rõ xung đột và hỏi đúng điểm đó.
Chạy test hiện có và test §5/§7. Cập nhật PROJECT_STATE.md;
báo ngắn: file thay đổi, số handler/25, test pass/fail,
xung đột còn mở, milestone tiếp theo.
```

## 9. Ghi chú cân bằng và quyết định mới

- Chưa playtest thực tế; tất cả giá trị là mặc định cấu hình. Cần theo dõi event frequency, thay đổi VP gián tiếp của EVT12, số instance mất do EVT17, tỷ lệ thắng forced PvP, tác động disable guard, thu nhập bình quân và tỷ lệ người bị khóa dưới 3 card.
- Các quy ước triển khai được đưa thêm để tránh mơ hồ: không tạo nợ từ event, tối đa 1 event draw/lượt, EVT05 không nhận thưởng START/không encounter, miễn phí EVT03 chỉ toll thường, EVT16 chặn cả phạt thua, EVT10/15 lấy penalty mạnh hơn, EVT11 lock card độc lập với rest, EVT24 chỉ tắt bonus dương có điều kiện guard, EVT25 thưởng/phạt tất cả đồng hạng ở hai cực trừ khi toàn bộ bằng điểm, no-op khi không target (không rút lại), fallback SR/R cố định.
- EVT12 có thể giảm VP sở hữu; EVT18 có thể cộng VP vì thắng PvP theo luật chuẩn. Không event nào trực tiếp chỉnh achievementVP. EVT17 là ngoại lệ duy nhất cho cướp thẻ do event; PvP không cướp thẻ.
- File này là đặc tả, không phải báo cáo đã triển khai hay xác nhận cân bằng. Không tự chỉnh giá/hiệu ứng trong code nếu chưa có quyết định mới từ owner.
