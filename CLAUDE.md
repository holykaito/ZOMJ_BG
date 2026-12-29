# ZOMJ BG — Bách Quỷ Kỳ Trận
## Đặc tả triển khai cho Claude Code | MVP V0.1

Bạn là kỹ sư full-stack và game designer. Hãy xây dựng một **web board game online theo lượt**, giao diện tiếng Việt, có thể chơi thực sự với 2–6 người bạn trên các trình duyệt khác nhau. Không chỉ làm mockup, không giả lập multiplayer bằng localStorage. Đọc toàn bộ tài liệu, `data/shikigami.seed.json`, `data/regions.json`, `data/rules.json` và thư mục `assets/` trước khi sửa mã. Nếu thư mục chưa có dự án, khởi tạo mới. Nếu đã có dự án, kiểm tra cấu trúc, giữ code hữu ích, không xóa dữ liệu người dùng.

## 1. Tầm nhìn và quyết định đã thống nhất

- Bản chất là board game kiểu gieo xúc xắc, thu thập thẻ, mua/chiếm lãnh địa, giao tranh nhanh; KHÔNG phải RPG chiến đấu theo lượt hoặc tactical grid.
- Tên làm việc: **Bách Quỷ Kỳ Trận**. Phong cách Nhật Bản cổ, cảm hứng thời Heian và thần thoại dân gian, mỹ thuật nguyên bản; không sao chép giao diện, artwork, âm thanh, kỹ năng hay mô hình nhân vật của game thương mại. Các tên thẻ do người dùng cung cấp trong dữ liệu chỉ dùng làm seed nội bộ; placeholder tạm thời, người dùng sẽ import tài sản có quyền sử dụng sau.
- 28 ô di chuyển vòng ngoài, 4 lãnh địa ngẫu nhiên (không trùng) từ 11 lãnh địa. **Mỗi lãnh địa đúng một ô**, không chia thành 3 địa điểm nhỏ. 4 vùng địa lý tương ứng thể hiện trong phần bên trong board, KHÔNG để trống; người chơi chỉ đi vòng ngoài.
- 1 xúc xắc 6 mặt. 2–6 người; ưu tiên 4–6. Không cần điều khiển từng thức thần trên bản đồ.
- 11 hệ: Bách Tướng, Hỏa, Phong, Thủy, Mộc, Thổ, Kim, Lôi, Hàn, Ám, Quang. **Không tương sinh và không tương khắc hệ.**
- Thức thần dạng thẻ 2D; Âm Dương Sư là quân cờ/token trên board (sau có thể nâng cấp chibi 2.5D). Thức thần trấn thủ hiện bằng token/ảnh nhỏ. Chỉ dùng placeholder trung tính trong phiên bản đầu.
- Giao tranh 3v3 theo 3 vị trí thẻ đối diện, lật đồng thời, xử lý hiệu ứng rồi so chiến lực. Không sinh lực, tốc độ, phòng thủ RPG, đánh nhiều lượt, quỷ hỏa hay animation đánh nhau dài.
- Dừng cùng ô có thể thách đấu hoặc giao dịch, không bắt buộc mọi lần.
- Bỏ ô Linh Đàn và Âm Giới. Giữ 1 ô dịch chuyển.
- Dữ liệu thẻ ban đầu gồm 45 mẫu: sử dụng vai trò/hệ/độ hiếm do người dùng nhập và chiến lực/hiệu ứng V0.1. Không yêu cầu art riêng cho 45 thẻ ở giai đoạn này.

Các quy tắc số dưới đây là **giá trị mặc định để chơi thử**, không phải cân bằng đã được xác nhận. Đặt vào cấu hình chung, không hardcode rải rác. Không thêm cơ chế mới ngoài phạm vi mà không ghi lại giả định.

## 2. Quy trình thực hiện

1. Tạo README chạy local, mô hình dữ liệu typed, shared engine và test luật.
2. Làm lobby online, tạo phòng bằng mã, vào phòng, sẵn sàng, kết nối lại, host chọn số người và luật phòng.
3. Hoàn thiện board 28 ô, rút ngẫu nhiên 4 vùng từ data, render vùng bên trong, âm dương sư token và UI xúc xắc.
4. Hoàn thiện turn engine, sự kiện ô, thu nhập, triệu hồi, thương hội, mua/nâng cấp lãnh địa, trấn thủ.
5. Hoàn thiện battle engine 3v3, thách đấu, PvE, boss, tiếp quản lãnh địa và xử lý hòa.
6. Nạp dữ liệu thẻ, thực thi kỹ năng bằng registry typed, thêm công cụ quản trị/import ảnh và metadata.
7. Chạy test unit/integration + 2 trình duyệt độc lập + 4/6 người mô phỏng. Sửa lỗi đồng bộ, replay, overflow, phông chữ và ảnh. Không tuyên bố hoàn thành nếu mới có mockup.

## 3. Stack kỹ thuật đề xuất

Monorepo TypeScript, Node.js LTS, React + Vite cho client, Node.js + Express/Fastify và Socket.IO cho server. Dùng CSS/Tailwind (tùy repo), không phụ thuộc UI kit nặng. Shared game engine với pure functions và schema Zod. SQLite cho lưu phòng/trận tại MVP (có thể dùng Postgres khi deploy), hoặc in-memory có snapshot lưu SQLite; không dùng localStorage làm nguồn sự thật. Vitest cho luật, Playwright cho smoke test. Tất cả bản build phải chạy Windows với lệnh npm tiêu chuẩn. Cung cấp `npm install`, `npm run dev`, `npm run test`, `npm run build`, `npm run start`, tệp `.env.example`. Không yêu cầu tài khoản, key AI hoặc dịch vụ trả phí để chơi MVP. Tạo script Windows `start.bat` nếu phù hợp.

Cấu trúc gợi ý:

```
apps/client/src/{components,features,board,battle,assets,styles}
apps/server/src/{rooms,sockets,storage,security}
packages/game-core/src/{types,config,engine,board,battle,effects,rng,validation}
data/{rules.json,regions.json,shikigami.seed.json}
assets/{regions,references,placeholders}
tests/{unit,integration,e2e}
```

Server authoritative: server quyết định xúc xắc, RNG, giao dịch, rút bài, điểm, chiến lực, kết quả, thời hạn. Client chỉ gửi intent kèm roomId, actionId (idempotency), expectedVersion. Không tin số tiền, điểm, kết quả hoặc role client gửi. Validate mọi action, membership, currentPlayer, phase, quyền sở hữu và target. Snapshot phiên bản, event log, reconnect token ngẫu nhiên + timeout, tránh xử lý lặp. Không gửi thẻ bí mật của đối thủ trong payload public. Rate limit, giới hạn kích thước upload, kiểm tra MIME/conten​t, path traversal, sanitize tên. Không lưu secret trong code.

## 4. Bản đồ và phân bổ 28 ô

Mỗi trận chọn 4/11 vùng **không hoàn lại**, vị trí 0–3 cũng ngẫu nhiên, RNG seed do server giữ. Host có thể chọn 4 vùng thủ công ở custom room. 330 tổ hợp unordered, 7.920 bố trí ordered. Board 8 ô mỗi cạnh tính cả góc, tổng 28 ô unique. Tọa độ index 0–27 theo chiều kim đồng hồ; ô 3, 10, 17, 24 là lãnh địa tương ứng regionSlot 0–3.

| Index | Loại ô |
|---:|---|
|0|Xuất phát|
|1|Triệu hồi|
|2|Sự kiện|
|3|Lãnh địa 0|
|4|Yêu quái|
|5|Triệu hồi|
|6|Thương hội|
|7|Boss|
|8|Triệu hồi|
|9|Sự kiện|
|10|Lãnh địa 1|
|11|Yêu quái|
|12|Triệu hồi|
|13|Sự kiện|
|14|Thương hội|
|15|Triệu hồi|
|16|Yêu quái|
|17|Lãnh địa 2|
|18|Sự kiện|
|19|Triệu hồi|
|20|Boss|
|21|Dịch chuyển|
|22|Triệu hồi|
|23|Sự kiện|
|24|Lãnh địa 3|
|25|Yêu quái|
|26|Triệu hồi|
|27|Thương hội|

4 vùng trên bản đồ nội thất được ghép thành 4 khu, mỗi khu có ảnh phong cảnh, tên, icon hệ, công trình chính, cờ sở hữu, cấp và 3 token trấn thủ. Khu nội thất là visual + tương tác mở panel chi tiết, không phải ô di chuyển phụ. Dùng nền sơn thủy Nhật Bản liên kết các khu, có thể clip mỗi vùng thành khu organic; không yêu cầu ảnh ghép seamless hoàn hảo. Tuyệt đối không vẽ vùng bên trong trống hoặc thêm ô lãnh địa. Mỗi ô ngoài có icon, màu, label ngắn; tên địa danh đầy đủ hiện khi chọn.

## 5. Vòng đời trận và tài nguyên

Mỗi người có: playerId, tên, seat, màu/pawn, position, linh thạch, VP thành tích, danh sách owned CardInstance, 3 slot xuất chiến, lãnh địa trấn thủ, cooldown, turnCount. Thẻ instance riêng, id ổn định; bản sao cùng tên có thể có instance khác. Không dùng chỉ số cấp/HP ngoài chiến lực. Bắt đầu 500 linh thạch, 3 thẻ R ngẫu nhiên khác tên nếu khả thi, tự xếp vào 3 slot xuất chiến. Cấu hình: 20 vòng cá nhân mỗi người; 1 vòng bàn là mỗi người còn trong phòng có 1 lượt; mỗi lượt target 20–40s (giao tranh riêng thêm tối đa 15s chọn thẻ). Không loại người chơi khi hết tiền. Quỹ tiền không âm; thu/trả bằng min(số tiền khả dụng, số yêu cầu), thiếu phí bắt buộc ghi nợ chủ lãnh địa, khoản thu sau trả nợ trước; không sinh lãi, không cho tạo nợ để mua tự nguyện.

Thứ tự trạng thái:

```
LOBBY -> STARTING -> TURN_PREP -> WAIT_ROLL -> ROLL_MODIFIER
-> MOVING -> TILE_ACTION -> OPTIONAL_ENCOUNTER -> TURN_MANAGE
-> END_TURN -> ROUND_END / GAME_OVER
```

- TURN_PREP: clear cooldown hợp lệ; cho đổi đội từ reserve hoặc phân công trấn thủ. Mỗi thẻ chỉ ở một nơi: reserve/active/garrison. Không dùng thẻ đã phân công nơi khác. Một đội tối đa 3 thẻ; slot thiếu coi là trống. Khi người dùng chưa đủ thẻ, giao tranh vẫn 3 vị trí, slot trống tự thua trước slot có thẻ; hai slot trống hòa.
- WAIT_ROLL: server tung d6, hiện animation client; hiệu ứng di chuyển tối đa một lần mỗi lượt; sửa số bước từ 1 trở lên. Qua hoặc dừng START theo đường di chuyển thường: +200 linh thạch một lần mỗi lần vượt, có thể thêm hiệu ứng đúng điều kiện. Dịch chuyển trực tiếp không nhận thưởng START.
- TILE_ACTION: xử lý đúng một tương tác của ô. Nếu đã có battle lãnh địa/PvE/boss thì bỏ OPTIONAL_ENCOUNTER để giới hạn tối đa 1 battle mỗi lượt. Nếu còn khả năng gặp mặt, chỉ khi cả hai ở cùng ô cuối cùng; đi ngang không tính.
- TURN_MANAGE: đổi đội, phân bổ garrison, nâng cấp (CHỈ khi đang đứng tại lãnh địa của mình — xem Đổi luật đợt 3; tối đa 1 nâng cấp mỗi lượt); kết thúc. Không đợi vô hạn: timeout bỏ qua optional; hành động bắt buộc server xử lý theo mặc định. Disconnect có thể giữ vị trí và bot/pass tùy phòng.
- ROUND_END: tính VP hiện tại, kiểm tra thắng. Không tính lãnh địa thành VP lũy tiến theo vòng.
- Điểm thắng = VP thành tích (PvP trực tiếp +1 thắng, boss +2 thắng, sự kiện tùy cấu hình) + điểm sở hữu hiện tại (cấp lãnh địa 1/2/3 = 1/2/3 VP). Không ghi PvP VP nhiều hơn một lần cho cùng cặp trong cùng vòng bàn. Sau 20 vòng bàn, hoặc cuối vòng bàn có người đạt 30 VP: người điểm cao nhất thắng. Hòa: nhiều lãnh địa hơn, sau đó nhiều linh thạch hơn, cuối cùng đồng thắng. Hiển thị điểm tách hai thành phần cho dễ hiểu.

## 6. Các loại ô

- Triệu hồi: miễn phí 1 thẻ khi dừng. R/SR/SSR lần lượt 60/30/10%, không SP khi seed chưa có SP. Tăng trọng số x2 nếu hệ thẻ có mặt trong 4 region (chỉ bên trong tier đã quay, không đổi tỷ lệ tier); mọi hệ vẫn có thể rút. R max 8 bản cùng tên, SR 3, SSR/SP 1. Nếu tier hết hợp lệ, thử tier khác còn hợp lệ; nếu tất cả hết, thưởng 50 linh thạch. Không âm thầm xóa thẻ. Hoa Điểu Quyển: 2 lựa chọn hợp lệ, giữ 1; timeout giữ thẻ đầu tiên.
- Thương hội: 3 thẻ ngẫu nhiên hợp lệ, giá R 80, SR 180, SSR 350; chọn mua tối đa 1/lần ghé; có thể bỏ qua. Refresh tối đa 1 nếu skill cho phép. Seed offer ở server. Không mất tiền nếu không mua.
- Sự kiện: chồng bài dùng RNG server, 12 hiệu ứng mẫu (25/50/100 linh thạch thưởng hoặc phạt, thêm 1 bước không kích hoạt ô, rút 1 R, giảm 30 phí mua sau, xem trước 1 ô/sự kiện, đổi vị trí với người đồng ý hoặc skip); tất cả effect phải có schema, target hợp lệ và không tạo chuỗi di chuyển vô hạn. Nếu là thẻ tiêu tốn tiền không đủ, khấu trừ số có sẵn. Bộ bài tái trộn khi hết.
- Yêu quái: PvE 3 thẻ trung lập chiến lực 2/3/4, thắng >=2 vị trí thưởng 80 linh thạch, không mất phí nếu thua. Có thể từ chối.
- Boss: PvE 3 vị trí chiến lực 5/6/7 (custom difficulty). Thắng +150 linh thạch, +2 VP, rút 1 SR hợp lệ (fallback R); thua không thưởng. Boss không cần mô hình quái cụ thể, dùng 1 icon mask/linh thú placeholder. Có thể từ chối.
- Dịch chuyển: chọn 1 trong 4 lãnh địa, hoặc bỏ qua. Chuyển trực tiếp tới ô đó, không nhận thưởng START, xử lý lãnh địa đúng một lần. Không tự kích hoạt thêm dịch chuyển hay battle gặp mặt nếu đã có battle.
- START: phần thưởng nhận trong MOVING, không nhận lần thứ hai khi đứng đó.
- Lãnh địa và PvP: theo mục tiếp theo.

## 7. Lãnh địa

4 lãnh địa, 1 ô mỗi vùng. Lãnh địa level 0 chưa có chủ. Chi phí mua 200; cấp 1/2/3 phí qua đường 40/80/150. Giá nâng cấp 180 (1->2), 300 (2->3). Garrison tối đa 3 thẻ ở mọi cấp, vì giao tranh luôn 3 vị trí; có thể bỏ trống, không tự sinh thẻ. Nâng cấp tăng kinh tế/VP, không cấp quân miễn phí. Các thẻ hệ phù hợp nhận +2 chiến lực trong trận đánh tại lãnh địa, cho CẢ bên tấn công và phòng thủ. Nếu thẻ 2 hệ, đúng một trong hai vẫn chỉ +2. Garrison mỗi thẻ đúng hệ tăng 10% phí qua đường, tối đa +30%; skill kinh tế khác thêm theo config, khống chế tổng multiplier tối đa 1.6, làm tròn xuống. Không buff lãnh địa trong PvP gặp mặt ngoài lãnh địa.

- Chưa có chủ: người dừng có thể trả đủ giá và mua cấp 1, phân công 0–3 thẻ từ reserve hoặc active (nếu cần). Hiển thị cảnh báo nếu chưa có garrison. Không ép mua, không phá sản.
- Đến lãnh địa mình: không phí, có thể chỉnh garrison.
- Đến lãnh địa đối thủ: lựa chọn nộp phí hoặc tuyên chiến không cần chủ đồng ý. Garrison phòng thủ đã khóa; nếu người sở hữu online có thể sắp xếp vị trí các thẻ garrison trước deadline, không được thêm thẻ sau khi đã thách đấu.
- Thắng: miễn phí qua đường, có quyền chọn tiếp quản ngay, trả chủ cũ 100/150/250 linh thạch theo cấp 1/2/3 (đợt 3); nếu chọn tiếp quản mà không đủ tiền, lãnh địa thành VÔ CHỦ (cấp 0, trấn thủ về dự bị chủ cũ); từ chối thì giữ nguyên chủ. Nếu tiếp quản thành công, trả garrison cũ vào reserve chủ cũ, reset về cấp 1, assign garrison của chủ mới; cập nhật điểm sở hữu atomically. Không lấy thẻ, không mất vĩnh viễn.
- Thua: trả 2× phí qua đường hiệu lực; nếu thiếu ghi nợ. Không được tiếp quản.
- Nếu garrison rỗng: thách đấu coi như thắng nếu attacker có ít nhất một thẻ; không cần animation 3vs0. Vị trí bằng chiến lực là hòa (đợt 28, Toàn; trước đó thuộc defender), slot rỗng vs rỗng cũng hòa; nếu tổng số vị trí thắng bằng nhau, defender thắng trận.
- Choice mặc định khi timeout: nộp phí. Cap tổng phạt theo số dư + nợ.

## 8. Gặp mặt người chơi

Chỉ khi dừng cùng ô với một hoặc nhiều đối thủ, không tính đi ngang. Người đang lượt chọn tối đa một đối thủ và hành động: bỏ qua, thách đấu, hoặc đề nghị giao dịch thẻ/linh thạch. Giao dịch yêu cầu hai bên xác nhận cùng nội dung, kiểm tra bản sao/tiền/thẻ reserve không bị khóa, atomic; timeout hủy. Không chuyển thẻ đang trấn thủ hoặc đang chiến đấu. MVP cấm cho không linh thạch qua trade nếu không có đối ứng (giảm boosting).
- Giải trí: người bị thách đấu có thể từ chối miễn phí.
- Tranh bá: người bị thách đấu có thể rút lui bằng 30 linh thạch trả người thách đấu (không đủ thì phải đánh). Mặc định phòng Giải trí.
- Thắng PvP trực tiếp: chuyển tối đa 100 linh thạch từ người thua và +1 VP (cap cùng cặp/vòng). Không lấy thức thần. Hòa trận defender thắng nhưng PvP hòa tổng không chuyển tiền hoặc điểm. Tối đa 1 battle/lượt, cặp đã giao tranh vòng này không được thách đấu lại.
- Mọi tương tác có timeout, không block vòng chơi.

## 9. Battle engine 3v3

- Khóa 3 slot của mỗi bên. Hai bên có 12 giây bí mật sắp xếp lại thẻ đủ điều kiện từ đội active/garrison đã chọn; không bổ sung thẻ sau khi challenge. Lựa chọn mục tiêu kỹ năng (liền kề/đối thủ liền kề) trước khi lật; timeout lấy thứ tự hiện tại, target trái trước rồi phải. Chỉ gửi public status "đã khóa", không lộ thứ tự. PvE sắp xếp từ server.
- Lật đồng thời, các thẻ đối diện so chiến lực. Không đánh tuần tự, không HP, không hệ khắc chế. Điểm nguyên tối thiểu 0, slot rỗng đặc biệt tự thua thẻ có mặt. 2/3 vị trí thắng là thắng, nếu 1–1–1 hòa hoặc số thắng bằng nhau áp dụng phòng thủ giữ lãnh địa; PvP trực tiếp hòa không thưởng. Khi một bên thắng nhiều vị trí hơn trong trận có slot rỗng, tính thắng theo số vị trí, không ép phải đủ 2 nếu các vị trí còn lại hòa trung lập.
- Hiệu ứng: registry typed, không eval text. Xử lý preview/reorder (Bỉ Ngạn chỉ nhìn một thẻ đối diện do server chọn theo vị trí ban đầu, có một cơ hội đổi 2 vị trí đồng minh, nếu cả hai có preview thì cùng nhận snapshot ban đầu và bí mật quyết định), phong ấn đồng thời (hai seal đối diện hủy hiệu ứng kỹ năng khác nhưng bản thân seal đã phát ra), buff môi trường, bảo hộ, cường hóa, suy yếu, giải trừ/anti-buff, preliminary compare, conditional Tỳ Mộc, final compare, hậu chiến. Kỹ năng phong ấn không xóa chiến lực cơ bản hoặc buff lãnh địa. Các hiệu ứng map không bị seal trong battle. Không hồi tố preliminary hoặc lặp trigger. Kỹ năng khác nhau cộng; cùng source card definition + cùng effect + cùng target chỉ áp dụng một lần trong cùng stage. Bảo hộ chặn debuff potency, giải trừ xóa debuff lớn nhất (hòa giải thứ tự ổn định). Trậm giảm tối đa 3 buff từ kỹ năng, không trừ buff môi trường.
- Trạng thái nghỉ (tùy chọn room, mặc định bật cho seed có Đào Hoa/Hoa Anh): sau khi thua battle, owner chọn 1 thẻ thất bại (timeout chọn slot thấp nhất); không xuất chiến/trấn thủ đến hết lượt cá nhân kế tiếp của owner, sau đó tự phục hồi. Đào Hoa Yêu/Anh Hoa Yêu hồi phục theo skill dù không có HP; hiệu ứng hậu chiến chỉ áp dụng nếu skill không bị seal. Nếu tắt rule, hiệu ứng hồi phục no-op có thông báo; không tự sửa data.
- Kết quả trả server: từng slot base, modifiers (source + số), finalPower, win/loss/draw; kết quả chung và tiền/VP chuyển; log ngắn. Animation chỉ lật bài, pulse, dấu thắng/thua, 1–3 giây, skip hoặc reduced-motion. Không để client tính thắng.

## 10. Dữ liệu thẻ và import tài sản

`data/shikigami.seed.json` gồm 45 mẫu, đã có id ổn định, displayName, rarity, elements, basePower, roles, effectText và effectKey. Tên/độ hiếm/hệ/vai trò gốc do người dùng cung cấp, hiệu ứng thiết kế V0.1. Không tạo ảnh giả giống các nhân vật gốc, dùng placeholder đồng nhất (silhouette/chữ hệ, không art game thương mại). SP chưa có thẻ seed. Dữ liệu seed phải nhập DB không trùng id; lưu battle runtime riêng, không sửa basePower của thẻ gốc khi tăng điểm trong trận.

- Tạo trang quản lý thẻ riêng cho host/admin local: tìm tên/id, filter hệ/độ hiếm/vai trò; xem preview thẻ; cập nhật metadata và upload image, nút restore placeholder; xuất/import JSON/CSV (validate schema, preview diff, confirm, reject id duplicate/element/rarity invalid); không cho chỉnh config giữa trận.
- Hỗ trợ import ảnh PNG/WebP/JPEG, tên file theo id hoặc chọn mapping thủ công, không yêu cầu file phải tên tiếng Việt; lưu `assetId/imageUrl` trong manifest/data, không nhúng base64 vào game state. Giới hạn 5 MB/ảnh, 2048px dài nhất, định dạng thực, kiểm tra magic bytes và đường dẫn; alt, fallback khi thiếu. Card art ratios 3:4 và portrait crop từ cùng ảnh, object-fit cover.
- User sẽ nhập nhân vật về sau. Chỉ dùng file họ sở hữu/có quyền; không scrape artwork, không tải asset từ game thương mại. Id thẻ độc lập với ảnh, giữ cơ chế ổn định khi thay art.
- Mỗi cardInstance lưu id, definitionId, ownerId, assignment, restUntilTurn, runtimePowerBonus/cooldowns, không copy mô tả đầy đủ qua network nếu đã có definitions.
- Hiệu ứng map phải có handler thực tế; tối đa 1 modifier xúc xắc, 1 discount mỗi giao dịch, 1 draw/selection override mỗi lần. Hiệu ứng economy cap và tiền không âm. Cooldown N: khi dùng ở turn t, lần sau sớm nhất turn t+N. Kỹ năng chỉ kích hoạt khi assigned đúng vị trí; active trong battle, garrison trong defense, active map trong lượt owner, garrison economic chỉ đúng lãnh địa. Không kích hoạt thẻ reserve trừ phục hồi được nhắm.
- Kiểm tra tất cả 45 effectKey được register; nếu chưa hoàn thành thì đánh dấu DISABLED rõ ràng và báo trong status, không làm button giả hoặc tuyên bố đã thực hiện.

## 11. Art direction và giao diện

Mỹ thuật **Japanese folklore tabletop**, Nhật Bản cổ thời Heian/Medieval huyền ảo, tranh vẽ tay giàu texture kết hợp sa bàn 2.5D góc nhìn từ trên cao 35–45°. Không dùng thành quách châu Âu/kiến trúc Trung Hoa chung chung, không cyberpunk, không copy IP. Màu chủ đạo nền than chàm, parchment, vàng đồng, tông riêng 11 vùng trong regions.json. Font UI tiếng Việt rõ (system / Noto Sans), tiêu đề có thể serif thanh lịch; đảm bảo dấu tiếng Việt. Texture rất nhẹ phía sau văn bản, không hiệu ứng lấp lánh che số liệu.

- assets/references: ảnh concept atlas/moodboard và UI reference nếu được cung cấp. Ảnh concept không phải thiết kế pixel-perfect hay game engine; không lấy nguyên mockup làm background clickable. Sử dụng các lớp HTML/CSS thực.
- assets/regions: nếu có ảnh riêng cung cấp, bind theo regionId; nếu chỉ atlas, crop theo mapping trong ASSET_GUIDE.md; với ảnh không seamless, dùng organic clip/mask, đường mòn, mây nước và viền bản đồ để nối. Không tạo 330 ảnh board; ghép runtime 4 ảnh; mỗi zone nhãn và cờ owner render DOM overlay; preserve readability.
- Placeholder Âm Dương Sư: quân cờ gọn, silhouette đơn giản màu seat và số player, CSS/SVG code-native hoặc token hình tròn; chỉ 1 token/owner, không kéo cả đội 3 thẻ. Chồng người cùng ô thành cluster sắp xếp không tràn; tooltip xem người đứng đó.
- Placeholder thức thần: card frame có hình silhouette/huy hiệu hệ, tên, rarity R/SR/SSR, chiến lực, 1–2 dòng kỹ năng, click mở full description; không gen riêng hàng chục nhân vật. Dùng màu viền theo rarity; hệ icon riêng, không dùng màu làm tín hiệu độc nhất. Trấn thủ hiển thị token từ cùng art.
- Bố cục desktop: board chiếm tối đa không gian, 28 tile ngoài + 4 khu trong và token; bên trái player list điểm/tài nguyên; bên phải detail ô và log; dưới card tray và control xúc xắc. Không lấp giao diện bằng heading, badge dư, tutorial dài. Lobby có tạo/tham gia, seed chọn, mode, sẵn sàng. Mobile: board responsive, panel dạng drawer, hand scroll ngang, target >=44px, keyboard focus, aria-label, reduced motion.
- Sử dụng CSS transitions, không cần 3D real-time. Xúc xắc hình cube đơn giản, kết quả từ server. Bật/tắt âm thanh nếu có audio original (không dùng nhạc có bản quyền). Giao diện tiếng Việt, fallback offline assets; không phụ thuộc remote image.
- Luồng battle overlay: hiển thị 3 card vs 3 card, 3 cặp trên cùng hàng, số gốc + modifier, timeline 3 giây max, nút skip; không dựng animation RPG.
- Giao diện collection/import: search/filter, grid card, upload & map ảnh, số lượng bản sao, assignment badge chỉ khi cần.
- Offline demo vs bot optional; multiplayer thực mới là tiêu chí chính.

## 12. Test bắt buộc và tiêu chí hoàn thành

- Board 28 tile, đúng counts; 4 unique region, duy nhất 4 territory; 11 region có mapping/ảnh fallback; 330 combinations (test sampler).
- Dice: clamp min, wrap 27->0, qua START đúng một lần, teleport không thưởng START, không recursive tile.
- Money integer không âm, trade atomic và idempotent, đủ tiền mới mua, nợ phí bắt buộc xử lý, capture reset và trả garrison.
- Seed 45 unique, đúng 11 R + 16 SR + 18 SSR; schema đúng, dual-element nhận +2 đúng một lần; max copies, no SP nếu không có seed, rank weights legal; từng effectKey có handler hoặc disabled rõ.
- Combat 3v3: xếp bí mật, timeout, đối diện trống, hòa, defender territory tie, Kỹ năng Bát Nhã vs Diêm Ma, double protect, Tỳ Mộc preliminary, Trậm không xóa buff vùng, Bất Tri Hỏa ở giữa +2 mỗi cạnh, buff không infinite, hiệu ứng map cooldown reset đúng, không dùng garrison ngoài trận phòng thủ, nghỉ & hồi phục.
- Encounter: không đánh khi đi ngang, max1 battle/turn, same pair per round, refusal/retreat, không cướp card, giao dịch đúng consent.
- Multiplayer: 2 browser thực + mock 4/6 seats, join/ready/start, host disconnect, reconnect khôi phục private/public, stale/replay action reject, không lộ deck/arrangement before reveal, kết thúc trận có winner. Mở 2 tab và chơi ít nhất 1 vòng; test 6 users bằng integration/script.
- UI: 1440 desktop, 1024 tablet, 390 mobile; không clipping/log overlap, card text đọc được, tile rõ; fallback ảnh, import ảnh và refresh vẫn giữ dữ liệu. Test upload xấu, .svg không tin cậy, tên path traversal, giới hạn size.
- README: cài đặt Windows, chạy local, khác máy cùng mạng LAN (bind 0.0.0.0, firewall có thể cần mở port), deploy public cần HTTPS/hosting; không cam kết dịch vụ online nếu chưa deploy.
- Giao cuối: source code, setup, test report kết quả thực tế, danh sách tính năng Done/Partial/Not started, chi tiết config đã đổi, các lỗi còn lại. Không tuyên bố chạy multiplayer chỉ dựa vào screenshot.

## 13. Chỉ dẫn cho Claude khi bắt đầu

Hãy đọc các file liên quan, lập plan tuần tự 5–7 bước ngắn. Tự thực hiện các quyết định kỹ thuật có thể đảo ngược. Chỉ hỏi khi thiếu quyền hoặc yêu cầu mâu thuẫn. Sau mỗi bước lớn chạy test. Nếu thời gian hạn chế, ưu tiên game loop thật, 4 lãnh địa, 3v3 và import ảnh trước hiệu ứng mỹ thuật. Giữ tất cả luật "đã thống nhất"; các giá trị mặc định và luật chưa chốt ở file config, ghi rõ để chủ dự án chỉnh sau.


## Đổi luật đợt 3 (2026-12-19, theo yêu cầu của chủ dự án; giá trị là mặc định chơi thử, chỉnh trong data/*.json)
- Tiếp quản: giá theo cấp (rules.territory.capturePriceByLevel 100/150/250). Không đủ tiền -> lãnh địa vô chủ.
- Nâng cấp lãnh địa chỉ được khi đang đứng tại ô lãnh địa đó (bước TURN_MANAGE, tối đa 1 lần/lượt). Bot cũng theo luật này.
- Thức thần thua phải nghỉ: UI hiển thị xám + số lượt hồi to (CardView.restTurns, chỉ hiển thị).
- Linh thạch: qua Xuất phát = 200 + 20 x (vòng bàn - 1), tối đa +300 (starting.passStartRoundBonus/MaxBonus); thắng Yêu quái 120 (trước 80); Boss thưởng 200/300/400 (EARLY/MID/LATE) và bonus 80/150 (trước 100/150/200 và 50/100); Thương hội cho bán thẻ DỰ BỊ giá 50% giá mua (R40/SR90/SSR175), phải giữ tối thiểu 3 thẻ, bán không giới hạn số lần mỗi lần ghé (action merchantSell).
- Boss: hạ độ khó EARLY boss 6->5, MID 8->7 (LATE giữ 9). Hộ vệ dùng thức thần: EARLY=R, MID=SR, LATE=SSR; thẻ chọn tất định theo (bossInstanceId, vòng) nên không đổi RNG; chiến lực hộ vệ = basePower thẻ + (số hộ vệ-1)x1; chưa áp kỹ năng thẻ hộ vệ.
- Ô Boss: khi có người chơi đánh Boss (chấp nhận giao chiến), MỌI người chơi khác bị ép đánh Boss ngay trong cùng lúc bằng đội xuất chiến hiện tại (server tự xếp, không có lựa chọn); mỗi người được kết quả/thưởng/nghỉ thẻ riêng; Boss chết nếu ai đó thắng. Kết quả người bị ép ở GameState.lastBossRaid. (Cách hiểu: kích hoạt khi có người đánh Boss, không phải khi chỉ bước vào ô rồi bỏ qua.)
- Triệu hồi: sau vòng 3, trọng số SR +1.5 và SSR +1 mỗi vòng (tối đa tới vòng 15) so với 60/30/10 (rules.rarityRoundBonus).

## Đổi luật đợt 4 (2026-12-19, theo yêu cầu của chủ dự án; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Yêu quái: đối thủ là 3 thức thần R ngẫu nhiên lấy từ kho (chiến lực = basePower thẻ, 2-3), CHIẾN LỰC/THẺ ẨN cho tới lúc giao tranh (pendingView không lộ; MonsterRecap.monsterCardIds lộ sau trận). Thưởng thắng ≥2 vị trí 120 linh thạch như cũ. Quái chưa áp kỹ năng thẻ.
- Chỉ còn 1 ô Boss: ô 7 (bosses.json tileIndices=[7], 1 Boss tại 1 thời điểm). Ô 20 đổi thành ô Sự kiện (rules.board.tiles). Sự kiện giờ có 6 ô: 2, 9, 13, 18, 20, 23.
- Về lãnh địa của chính mình: nhận linh thạch theo cấp (rules.territory.ownVisitCoins 40/70/110).
- Vào lãnh địa đối thủ: TỰ ĐỘNG nộp phí qua đường (ghi nợ nếu thiếu; EVT03 miễn / EVT16 phong tỏa vẫn có hiệu lực) rồi TỰ ĐỘNG tuyên chiến nếu có thẻ xuất chiến hợp lệ và chưa dùng lượt giao tranh (không còn lựa chọn Nộp phí/Tuyên chiến). Thắng: có quyền tiếp quản (giá theo cấp) — không hoàn phí đã nộp. Thua/hòa: nộp THÊM (lossTollMultiplier-1)=1× phí (tổng 2× như cũ). Không có thẻ xuất chiến: chỉ nộp phí.
- GameState.cardFx / GameView.cardFx: nhật ký hiệu ứng thẻ (triệu hồi/mua/thưởng/đoạt/trao đổi) chỉ để client chiếu hoạt ảnh, không ảnh hưởng luật.
- Trình diễn (client, không chặn/trì hoãn action server): popup đến ô & sự kiện lớn, thẻ bay về HUD, icon linh thạch/VP bay vào HUD hoặc bung ra khi mất, màn dạo đầu xâm nhập lãnh địa, nền ô/vùng lãnh địa động theo hệ, màn chiến đấu chậm (dạo đầu → từng bước → so sánh → phán quyết), Boss tông đỏ nhịp tim. Nút tốc độ hoạt ảnh (chậm mặc định / nhanh; trình duyệt tự động hóa mặc định nhanh).

## Đổi luật đợt 5 (theo yêu cầu của Toàn)
- Thức thần bại trận KHÔNG còn phải nghỉ (`restEnabled` luôn false; không còn thẻ xám/đếm nghỉ). Kỹ năng liên quan (Toàn chốt): Đào Hoa Yêu — mỗi trận 1 lần, vị trí đồng minh đầu tiên bị thua được hồi sinh, tính hòa (hoạt ảnh thẻ ngã → hoa đào nở → đứng dậy); Anh Hoa Yêu — giảm 1 chiến lực đối diện và truyền +1 cho đồng minh yếu nhất (base thấp nhất, hòa thì slot nhỏ); EVT07 Thần Điện Ban Ân (`next_battle_loss_draw`) — trận giao tranh kế tiếp mọi vị trí thua của bạn tính hòa.
- Mỗi lần qua/về điểm xuất phát nhận thêm 1 thức thần ngẫu nhiên: vòng bàn >=14 → SSR, >=7 → SR, còn lại R (thiếu thẻ thì hạ bậc, cuối cùng 50 linh thạch).
- Boss theo vòng bàn: 1-7 dễ (Boss 4, lính R base 3, [1,1], thưởng 200); 8-15 trung bình (Boss 6, lính SR base 4, [1,1], 300); 16-20 khó (Boss 8, lính SSR base 5, [2,1], 400).
- Client: tuần tự hóa (nút/hộp thoại chờ popup & hoạt ảnh xong), bấm lãnh địa mình trong lượt để đổi thức thần trấn giữ, hàng ô trên/dưới rộng hơn, bỏ chữ "Xuất chiến", bấm thức thần trong màn chiến đấu hiện popup hiệu ứng, màn hình xếp hạng cuối trận có hoạt ảnh.
- Admin `/admin` chặn request có header proxy (Cloudflare Tunnel) trừ khi đúng ADMIN_TOKEN.

## Đổi luật đợt 6 (theo yêu cầu của Toàn)
- Thắng Yêu quái và Boss khi thắng NHIỀU vị trí hơn thua (vd 1 thắng 2 hòa = thắng); bằng nhau = hòa. PvP vốn đã tính theo số vị trí. Thưởng Boss thêm theo `bonusFor` (Boss chính + hộ vệ) như cũ.
- Thoát trận: nút "Thoát" (xác nhận) = bị xử thua. Mất kết nối giữa trận quá 30 giây (`FORFEIT_SECONDS`, mặc định 30) cũng bị xử thua. Người bị loại: rời bàn và khỏi thứ tự lượt; lãnh địa về vô chủ (cấp 0); thức thần/linh thạch/VP bị bỏ; nợ liên quan được xóa; tương tác đang chờ có dính tới họ bị hủy; xếp cuối bảng xếp hạng ("Bỏ cuộc"/"Mất kết nối"); VP mục tiêu vẫn tính theo số người ban đầu. Còn 1 người trên bàn thì người đó thắng ngay. Engine: `forfeitPlayer`; server: `RoomManager.leaveGame`, lệnh `game:leave`.
- Boss ép mọi người chơi khác đánh cùng: recap xem lần lượt từng trận ("Trận tiếp ▶"), có banner cảnh báo.
- Giao diện: thông báo/hiệu ứng kết quả đợi màn chiến đấu đóng (`features/game/hold.ts`); màn chiến đấu/recap không tự đóng, phải bấm Đóng; popup hiệu ứng thẻ nổi trên cùng; màn chuẩn bị chỉ đổi vị trí thẻ đã xếp (đổi thẻ ở mục Đội hình); ô lãnh địa dùng ảnh lớn; bảng Lãnh địa gọn; bấm lãnh địa của mình = hiện thông tin ô rồi nút "Đổi trấn thủ"; bấm vùng trống đóng thông tin ô; Thương hội thẻ lớn + hiệu ứng; nhãn độ khó Boss dễ đọc.

## Đổi luật đợt 7 (2026-12-20, theo yêu cầu của Toàn)
- Tuyên chiến lãnh địa: bên phòng thủ thắng khi số vị trí thắng bằng nhau (vd 1-1 + 1 vị trí rỗng-rỗng, hay 0-0 toàn hòa). Luật này vốn đã có trong engine (mục 7/9); đợt này chỉ xác nhận + thêm test. PvP gặp mặt/Yêu quái/Boss không đổi (bằng nhau = hòa).
- Lãnh địa đã nâng cấp (cấp ≥ `rules.territory.warLossDowngradeFromLevel` = 2; 0 = tắt) mà phòng thủ thua: hạ 1 cấp (3→2, 2→1), vẫn thuộc chủ cũ, KHÔNG có quyền tiếp quản. Trấn thủ giữ nguyên; VP sở hữu và phí qua đường tự theo cấp mới. Bên tấn công không phải nộp thêm phí (phí đã tự nộp lúc tới không hoàn, như đợt 4). Lãnh địa cấp 1 thua: tiếp quản như cũ. Áp dụng cả khi trấn thủ rỗng (thắng tự động). Recap: `PvpRecap.downgraded {from,to}`; nhật ký + màn kết quả ghi "bị hạ xuống cấp N".

## Đổi luật đợt 7b (2026-12-20, theo yêu cầu của Toàn)
- Boss BẮT BUỘC: dừng ở ô Boss (Boss còn sống, chưa giao tranh, có thẻ xuất chiến) phải đánh, không có nút bỏ qua. `resolveTile`/hết giờ khi đang gặp Boss = tự đánh bằng đội xuất chiến hiện tại (`bossDefaultLineup`). Người chơi khác vẫn bị ép đánh cùng lúc như đợt 3, không được từ chối.
- Thua Boss (cả người đánh chính và người bị ép) mất `bosses.json lossCoins` = 40 linh thạch (trừ tối đa số đang có, không ghi nợ; hòa không mất). Recap: `BossBattleRecap.lossCoins`.
- Thức thần trấn thủ là BÍ MẬT: `GameView.players[].garrison` chỉ gửi cho chính chủ (người khác nhận []); công khai `garrisonSlots` (vị trí có quân, không lộ thẻ). Lộ khi giao tranh (recap trận).
- Giao diện: màn kết quả giao tranh (PvP/Yêu quái/Boss) TỰ ĐÓNG 6 giây sau khi trình diễn xong (chế độ nhanh ×0,3; Boss nhiều trận tự sang trận kế) — thay cho dòng "không tự đóng" của đợt 6; popup thông tin ô tự ẩn sau 5 giây (giữ lại khi rê chuột); màn gặp Boss bố cục mới (không ghi cánh trái/phải phía Boss, tổng Boss vs đội, chỉ nút "Đánh Boss"); ô lãnh địa khung màu theo vùng + icon hệ + sao cấp, màu `regions.json` chỉnh theo Toàn (Sông Hoang Xuyên xanh da trời, Hắc Dạ Sơn lục xám, Thất Giác Sơn xanh lá…); bỏ icon trước tên vùng ở khu nội thất; bấm lãnh địa không hiện ảnh; Trợ giúp chia 7 mục, số liệu đọc từ data; kho thức thần trên điện thoại 3–4 cột, chi tiết thẻ ảnh nhỏ.
- Đợt 7c (giao diện): thẻ thức thần có băng nhãn rõ "⚔ Xuất chiến · Vị trí N" (đỏ) hoặc "🏯 Trấn thủ · <tên vùng>" (xanh) trong kho thức thần và khay chọn thẻ (`cardUsageInfo`, `ArtCard.usage`). Màn Lãnh địa gọn: bỏ ảnh vùng, một dòng chỉ số, khay chỉ hiện thẻ chưa nằm trong 3 ô trấn thủ (dự bị trước), bỏ chữ hướng dẫn dài.
- Đợt 7d (ảnh): ảnh nền 11 lãnh địa của Toàn (1920×1080) ở `assets/regions/<id>.webp` (q85), bản `md/` 960×540 cho vùng trong bàn cờ, `thumb/` 480×270 cho ô lãnh địa (`regionArt(id, size)` trong registry); dùng làm nền màn xếp đội + kết quả chiến tranh lãnh địa và màn dạo đầu xâm nhập. Tạo lại bằng `python -I scripts/region_art.py <thư mục PNG>`.
- Đợt 7e (giao diện): khung "Chuỗi xử lý" trong màn giao tranh nền tối đặc + viền vàng, chữ sáng và to hơn, bỏ làm mờ bước chưa tới (round7.css).
- Đợt 7f (ảnh): tranh 7 Boss của Toàn (dọc 5:7) ở `assets/ui/bosses/<BOSSxx>.webp` 720×1008 + `thumb/` 300×420 (`bossArt(id, size)`); dùng ở màn gặp Boss, màn giao tranh Boss, popup đến ô và ô Boss trên bàn cờ (đổi theo Boss hiện tại); cắt vừa khung bằng object-fit cover. Tạo lại: `python -I scripts/boss_art.py <thư mục PNG>` (khớp tên file với bosses.json).
- Đợt 7g (ảnh): nền giao tranh riêng từng Boss (ảnh ngang của Toàn) ở `assets/ui/bosses/bg/<BOSSxx>.webp` 1600×900 (`bossBg(id)`); dùng làm nền màn gặp Boss + màn giao tranh Boss (lớp phủ tối giữ chữ/thẻ dễ đọc). Khớp theo TÊN Boss, không theo số thứ tự file. Tạo lại: `python -I scripts/boss_bg.py <thư mục PNG>`.

## Đổi luật đợt 8 — Boss (2026-12-20, theo yêu cầu của Toàn)
- Thẻ hỗ trợ (vị trí thứ 4, CHỈ trận Boss, `bosses.json supportSlotEnabled`): chọn thêm 1 thẻ DỰ BỊ đứng cùng thẻ ở vị trí giữa đối đầu Boss chính; chiến lực vị trí giữa = thẻ + chiến lực gốc thẻ hỗ trợ (thẻ hỗ trợ không kích hoạt kỹ năng, không bị nội tại Boss nhắm riêng, ếch/Tử Vụ/Thiên Âm không áp lên phần hỗ trợ). Tùy chọn; cần có thẻ ở vị trí giữa. Hết giờ, người bị ép và bot tự lấy thẻ dự bị mạnh nhất. Action `bossFight.support`; recap `BossSlotRecap.supportCardId/supportDefinitionId/supportBase`; trace stage `SUPPORT`. Luật thắng chung không đổi (thắng nhiều vị trí hơn thua).
- Bớt hiệu ứng "vô hiệu hoàn toàn": nội tại Boss không đưa thẻ xuống dưới `bossDebuffFloor` = 1 chiến lực (thẻ vốn thấp hơn giữ nguyên); Hoang Cốt Lâu (Tử Vụ): lá mạnh nhất vẫn nhận hỗ trợ đồng minh nhưng tối đa +1 (`params.maxAllyBuff`); Quỷ Linh Ca Kỹ: mỗi hộ vệ chỉ miễn debuff kỹ năng ĐẦU TIÊN; Địa Chấn Niêm: lá mạnh nhất -2 (trước -3). Lung Xa giữ nguyên (khóa kỹ năng, -1).
- Cân bằng theo mô phỏng (`npx tsx scripts/boss_sim.ts 3000`; bộ thẻ giả lập 3 R + ~0,5 thẻ/vòng, đội = 3 thẻ mạnh nhất, hỗ trợ = dự bị mạnh nhất): Boss chính 5/8/9 (trước 4/6/8; ĐỢT 8c Toàn chốt lại 6/9/12, số mô phỏng bên dưới là của 5/8/9), giai đoạn khó hộ vệ [1,1] (trước [2,1]). Tỉ lệ người đánh chính thắng: dễ 32% · trung bình 25% · khó 20% (luật cũ cùng mô hình: 20% · 17% · 2%); Boss chính bị thắng 36% · 25% · 33%.
- Đợt 8b (Toàn): đội Boss là đội 4 vị trí CỐ ĐỊNH ở màn gặp Boss, chọn tự do từ thẻ xuất chiến + dự bị (không dùng thẻ trấn thủ/nghỉ/khóa); vị trí 4 cùng vị trí 2 đấu Boss chính (cộng chiến lực gốc, không kỹ năng). Không đổi đội hình xuất chiến đã lưu. Người bị ép đánh/hết giờ: đội xuất chiến + thẻ mạnh nhất còn lại ở vị trí 4.

- Đợt 8c (Toàn): ở trận Boss, Boss chính đối đầu 2 thẻ giữa (vị trí 2 và 3 trong hàng 4 thẻ; hàng Boss = hộ vệ / Boss chiếm 2 cột / hộ vệ). Người bị ép đánh dùng đội xuất chiến bình thường, KHÔNG có thẻ thứ hai (thay cho dòng 8/8b về thẻ mạnh nhất ở vị trí 4). Bỏ chữ thừa ở màn Boss/khay chọn; thẻ trong khay luôn ghi nhãn "Vị trí N".

- Đợt 8c (Toàn): chiến lực Boss chính 6 / 9 / 12 (Dễ / Trung bình / Khó). Người bị ép đánh Boss có màn xếp đội riêng như người chủ động (lần lượt từng người, bắt buộc đánh; hết giờ tự xếp: đội xuất chiến + thẻ mạnh nhất còn lại ở vị trí 4). Engine: interrupt `bossRaid`, action `bossRaidFight`.

## Đổi kỹ năng đợt 9 (2026-12-20, theo yêu cầu của Toàn; số liệu ở `rules.json skills`)
- Huy Dạ Cơ (`step_coin_chance`): bỏ +25% phí qua đường. CHỈ khi trong đội xuất chiến (9b), mỗi ô đi qua bằng xúc xắc (tính cả ô dừng) có 25% nhận 10 linh thạch (RNG server). Giữ +2 khi bảo vệ lãnh địa.
- Tọa Phu (`start_income`): +100 (trước 40) mỗi lần qua Xuất phát.
- Truy Nguyệt Thần (`dice_face_coins`): bỏ lấy 30 khi gặp mặt. Mỗi lần server lắc d6 trong lượt của chủ (cả lần gieo lại) ra 1 hoặc 6 -> +50. Chỉnh +/- bước không tính; nhiều bản không cộng dồn.
- Tu Tá Chi Nam (`pvp_move_2`): bước tiến 0–2 ô sau thắng PvP vẫn nhận đủ hiệu ứng ô Xuất phát (linh thạch, Tọa Phu, 1 thức thần) nếu đi qua/dừng START; vẫn không kích hoạt ô dừng.
- Phán Quan (`judge_skill_user_3`): bỏ xem trước sự kiện. Ở màn xếp đội chọn 1 vị trí đối phương (mặc định/hết giờ/PvE: đối diện). Nếu thẻ ở đó kích hoạt kỹ năng trong trận -> -3 (debuff, bảo hộ chặn được), xét ở bước cuối sau Cô Hoạch Điểu.
- Bỉ Ngạn Hoa (`mark_tile_vp`): bỏ xem/đổi chỗ và lấy 40. CHỈ hoạt động trong đội xuất chiến (9b): khi được đưa vào đội xuất chiến đánh dấu ô chủ đang đứng (mỗi thẻ 1 dấu, vào lại đội thì dời; rời đội xuất chiến thì mất dấu). Đối thủ ĐẦU TIÊN dừng tại ô đó mất 1 VP thành tích (tối thiểu 0), dấu biến mất. Dấu công khai trên bàn cờ (`GameView.tileMarks`).
- Cô Hoạch Điểu (`ally_skill_growth`): +1 mỗi đồng minh khác kích hoạt kỹ năng thành công trong trận, tối đa +3. Trận Boss (9b): thẻ hỗ trợ vị trí 4 luôn tính là 1 đồng minh đã kích hoạt (`SSide.extraAllyActivations`); trận thường tối đa +2. "Kích hoạt" = phát phong ấn, bảo hộ, chặn hỗ trợ, giải trừ được, hoặc có modifier không bị chặn; kỹ năng bản đồ/hậu chiến không tính.
- Bỉ Ngạn Hoa đợt 11 (Toàn 2026-12-21): thay luật dấu ở trên. Chủ thẻ RỜI ô thì ô vừa rời bị đánh dấu (hoa bỉ ngạn đỏ), mỗi người tối đa 1 dấu (dời theo); đối thủ TIẾN VÀO (dừng tại) ô đó mất 1 VP, dấu không mất; người đứng sẵn không bị. Vẫn chỉ khi thẻ ở đội xuất chiến; rời đội/rời chủ thì mất dấu. Chi tiết SHIKIGAMI_SKILLS.md mục 38.
- §9 dòng "Bỉ Ngạn chỉ nhìn một thẻ đối diện..." không còn áp dụng.

## Đợt 8d — nhịp game & giao diện (2026-12-20, theo yêu cầu của Toàn)
- Tuần tự, không gấp: xúc xắc quay xong (0,9 s) quân mới đi; popup đến ô/sự kiện xếp hàng; hộp thoại xử lý ô và màn chiến đấu chỉ hiện khi popup lớn đã chiếu xong (`Flow.tsx` `stage`). Server (`RoomManager`, tùy chọn `pacing`, bật mặc định ở `main.ts`/Cloudflare; env `PACING=0` để tắt) ước lượng thời gian trình diễn (`game-core/src/pace.ts` `presentationMs`, hằng số khớp client) rồi mới cho bot hành động và cộng thời gian đó vào hạn chờ của người chơi. Không đổi luật.
- Màn kết quả giao tranh (Boss, PvP, Yêu quái): chưa trình diễn xong thì KHÔNG có nút Đóng/Trận tiếp (vẫn có "Bỏ qua hoạt ảnh").
- Bảng "Sự kiện" (nút 📜 Sự kiện ở cột phải): mọi hiệu ứng sự kiện đang hoạt động (ai/đâu chịu, lá nguồn, loại có lợi/bất lợi, thời hạn còn lại) + các lá vừa rút (`GameState.recentEvents`, tối đa 8, công khai, chỉ hiển thị).
- Cấp lãnh địa: huy hiệu 3 sao đồng/bạc/vàng + tên cấp (Đồn/Thành/Đại thành) ở vùng nội thất, số cấp tròn trên ô lãnh địa, viền vùng sáng dần theo cấp, bậc thang cấp (phí/VP) trong thông tin ô.
- Màn chuẩn bị chiến đấu bỏ dòng hướng dẫn kéo thẻ.
- Giao dịch: chọn thẻ bằng hình thẻ, ô linh thạch gõ được + nút −10/+10/+50 (giới hạn theo số dư); người nhận đề nghị thấy hình thẻ (`InterruptView.trade.giveDefinitionIds/wantDefinitionIds`, chỉ 2 người trong cuộc).
- Popup lớn đến ô/sự kiện và banner "Đến lượt" có avatar token người chơi.


## Đổi luật đợt 9b (2026-12-20, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Xúc xắc: mặt thật ra 1 hoặc 6 (`rules.board.bonusRollFaces`; tính mặt sau gieo lại, không tính +/- bước) thì SAU KHI xử lý xong ô được gieo thêm 1 lần trong cùng lượt (về WAIT_ROLL, nút "🎲 Gieo thêm"). Tối đa `rules.board.maxBonusRollsPerTurn` = 2 lần thêm/lượt (chống chuỗi vô hạn). Cả lượt vẫn chỉ tối đa 1 giao tranh, 1 nâng cấp, 1 lần chỉnh xúc xắc bằng kỹ năng; được gặp mặt lại ở ô dừng mới. Áp dụng cho mọi người chơi (luật chung, không phải kỹ năng thẻ; Truy Nguyệt Thần vẫn +50 khi ra 1/6 như cũ). Test mặc định tắt luật này (`tests/setup.ts`), `tests/unit/round9.test.ts` bật lại.
- Boss: tới ô Boss thì người tới Boss VÀ mọi người chơi khác vào màn xếp đội đánh Boss NGAY, CÙNG LÚC (không còn chờ lần lượt — thay dòng đợt 8c "lần lượt từng người"). Ai gửi đội trước thì trận người đó xử lý trước; hết hạn chung thì server tự xếp cho những ai chưa gửi (bot/người offline được xử lý ngay). Mỗi người một ảo ảnh BOSS04 riêng. Boss chết nếu có ai thắng. Engine: interrupt `bossRaid {queue, mirages}` tạo lúc dừng ở ô Boss; `awaiting` = người tới Boss (nếu chưa đánh) + queue; người tới Boss vẫn gửi `bossFight`.
- Boss BẮT BUỘC tuyệt đối: dừng ở ô Boss (Boss còn sống) là phải đánh, kể cả khi lượt này đã giao tranh (vd. lần gieo thêm sau trận lãnh địa) — Boss không tính vào giới hạn 1 giao tranh/lượt. Chỉ không đánh khi Boss đã bị hạ trong vòng này (chờ hồi sinh) hoặc người chơi không có thẻ nào dùng được (có ghi nhật ký).
- Thương hội: mua được nhiều thẻ mỗi lần ghé, tối đa `rules.merchant.maxPurchasesPerVisit` = 3; thẻ đã mua rời quầy; làm mới (Thanh Oa) chỉ trước lần mua đầu.
- Nâng cấp lãnh địa: về lãnh địa của mình (chưa cấp 3, chưa nâng trong lượt) thì hiện ngay hộp thoại "Nâng cấp lên cấp N" (pending `upgrade`, có giảm giá) hoặc "Để sau". Vẫn nâng được ở bảng Lãnh địa khi đang đứng tại đó ở bước quản lý, gặp mặt, hoặc lúc chờ gieo thêm.
- Đổi tên thẻ `lam-phong-quan`: "Lâm Phong Quân" → "Phong Dương Quân" (id giữ nguyên để không vỡ dữ liệu/ảnh).
- Đổi đội trên điện thoại: kéo thả dùng Pointer Events (`components/usePointerDrag.tsx`) — chạm giữ ~0,2 giây rồi kéo; vuốt nhanh vẫn cuộn. Chạm thẻ để chọn (dải "Đã chọn …" + Hủy) rồi chạm vị trí để đặt/đổi chỗ; áp dụng cho Đội hình, Trấn thủ và màn xếp đội giao tranh/Boss.

## Đổi luật đợt 10 — 6 ô mới (2026-12-21, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong `data/rules.json specialTiles`)
- Bố trí 28 ô mới (bảng §4 cũ không còn đúng ở các ô này): 5 Thần Xã (thay Triệu hồi), 9 Linh Khố (thay Sự kiện), 12 Điện Dung Hợp (thay Triệu hồi), 14 Khe Nứt Thời Không (ô góc, thay Thương hội), 16 Điện Hoán Linh (thay Yêu quái), 20 Suối Linh Tuyền (thay Sự kiện). Còn lại: Triệu hồi 6 (1, 8, 15, 19, 22, 26), Sự kiện 4 (2, 13, 18, 23), Yêu quái 3 (4, 11, 25), Thương hội 2 (6, 27), Boss 7, Dịch chuyển 21, Xuất phát 0, lãnh địa 3/10/17/24.
- Điện Dung Hợp: ghép 3 thẻ R (đợt 24, trước 2) → 1 SR hoặc 3 thẻ SR → 1 SSR ngẫu nhiên (trong thẻ còn bản hợp lệ). Chỉ thẻ dự bị/xuất chiến (không trấn thủ/bị khóa), cùng độ hiếm, phải còn ≥ 3 thức thần sau khi ghép; thẻ mới vào vị trí xuất chiến trống đầu tiên (nếu có thẻ xuất chiến bị ghép), không thì vào dự bị. 1 lần mỗi lần ghé, có thể bỏ qua.
- Linh Khố: "Linh Ngọc" hiểu là linh thạch (game chỉ có 1 loại tiền). Gửi 100/200/300; sau 3 vòng bàn nhận gốc + 30% (Toàn chốt) ở đầu lượt cá nhân (qua `credit`, trả nợ trước). Tối đa 2 khoản chưa đáo hạn; 1 khoản mỗi lần ghé; không rút sớm. Khoản chưa đáo hạn không tính khi xếp hạng/hòa; người bỏ cuộc mất khoản gửi.
- Thần Xã: ngẫu nhiên (trọng số 40/30/30) 60/100/150 linh thạch, 1 thức thần (tỉ lệ như ô Triệu hồi; hết thẻ thì 50 linh thạch), hoặc cường hóa trận giao tranh kế tiếp +1 chiến lực mỗi thẻ (status `NEXT_BATTLE_EVENT_BUFF`, nguồn `SHRINE`, như EVT06).
- Suối Linh Tuyền: tự động làm mới hồi chiêu kỹ năng của mọi thức thần của mình và xóa hiệu ứng sự kiện bất lợi của bản thân: `SKIP_MOVE`, `NEXT_BATTLE_EVENT_WEAKEN`, `NEXT_BATTLE_EVENT_CURSE` (của mình), `EVENT_CARD_LOCK` (trên thẻ của mình). Không xóa nợ, không đụng hiệu ứng toàn cục/của người khác.
- Điện Hoán Linh: chọn 1 thẻ dự bị/xuất chiến, đổi lấy 1 thẻ KHÁC cùng độ hiếm (server chọn ngẫu nhiên trong thẻ còn bản hợp lệ), giữ nguyên vị trí. 1 lần mỗi lần ghé, có thể bỏ qua.
- Khe Nứt Thời Không: dừng ở ô 14 (cả qua sự kiện) thì bị kẹt; lần gieo thêm (1/6) của lượt đó bị hủy. Các lượt sau: trước khi gieo có thể trả 150 linh thạch (Toàn chốt) để thoát rồi gieo bình thường; hoặc gieo: ra 1 hoặc 6 thì thoát và đi NGAY theo số đó trong cùng lượt (vẫn được gieo thêm như luật 9b), số khác thì đứng yên, hết phần di chuyển (vẫn đổi đội/kết thúc lượt). Lần gieo trượt thứ 3 thì được thả và đi luôn theo số vừa gieo (giới hạn tối đa 2 lượt mất). Bị hoán đổi/dịch chuyển khỏi ô 14 thì hết kẹt. Gặp mặt người khác tại ô 14 vẫn như thường.


## Đổi kỹ năng đợt 12 (2026-12-21, theo yêu cầu của Toàn; số liệu ở `rules.json skills`, hồi chiêu ở `mapskills.ts COOLDOWNS`; chi tiết SHIKIGAMI_SKILLS.md)
- Sơn Đồng (`upgrade_discount_50`) giảm nâng cấp 50 (trước 40); Thiết Thử (`purchase_discount_50`) giảm mua 50 (trước 40).
- Vũ Nữ (`cleanse_self_ally`): xóa MỌI debuff từ kỹ năng đối phương trên bản thân + 1 đồng minh ngẫu nhiên (RNG server). Liêm Dứu và Tiểu Lộc Nam: hồi chiêu 2 (trước 3).
- Lang Dạ Xoa Cơ: thêm — ở đội xuất chiến thì không bị Khe Nứt Thời Không giam (đang kẹt mà đưa vào đội thì được thả).
- Thiên Chiếu: thêm — mọi vị trí hòa chiến lực của phe có Thiên Chiếu (không bị phong ấn/ếch) tính thắng, ở mọi loại trận; hai phe cùng có thì như thường. `PvpSlotRecap.lightWin`, `lightWin` ở recap Yêu quái/Boss.
- Giác (`dice_flip`): sau gieo đổi sang mặt đối diện (7 - x), hồi chiêu 2. Không còn giảm giá nâng cấp.
- Quỷ Nữ Hồng Diệp (`maple_stop_mark`, action `placeMaple`): đặt lá phong lên 1 trong 3 ô phía trước (trước gieo hoặc bước quản lý); đối thủ đầu tiên đi bộ qua/tới ô đó phải dừng tại đó, lá mất; 1 lá/người; hồi chiêu 3. `GameState.mapleMarks`. Không còn xem 2 lá sự kiện.
- Hoa Điểu Quyển (`warp_shrine_spring`): sau gieo có thể dịch chuyển tới Thần Xã/Suối Linh Tuyền gần nhất (khoảng cách vòng), không thưởng Xuất phát; hồi chiêu 2. Không còn "rút 2 giữ 1" (dòng Hoa Điểu Quyển ở §6 Triệu hồi không còn áp dụng) và bảo hộ trong trận.
- Nhất Mục Liên (`territory_shield`, action `shieldTerritory`): đặt lá chắn lên 1 lãnh địa của mình; lần phòng thủ thất bại kế tiếp không bị chiếm/hạ cấp (lá chắn tiêu hao, `PvpRecap.shielded`); 1 lá chắn/người; hồi chiêu 3. Không còn bảo hộ đồng minh trong trận (hiện không có thẻ bảo hộ trong trận).
- Kỹ năng bản đồ chủ động hiện ở cột phải khi tới lượt (`GameView.mySkills`). Bot chưa dùng lá phong/lá chắn/dịch chuyển/đổi mặt.

## Thêm 10 thức thần đợt 13 (2026-12-21, theo yêu cầu của Toàn; hiệu ứng, hạng R và hệ do Toàn chốt, chiến lực/vai trò/ID Claude đặt; số liệu ở `rules.json skills`; chi tiết + cách hiểu ở SHIKIGAMI_SKILLS.md #46–#55)
- Bộ thẻ 45 → 55 (21 R + 16 SR + 18 SSR, không SP); cả 10 thẻ mới là R. Các dòng "45 mẫu / 11 R + 16 SR + 18 SSR" ở §1, §10, §12 hiểu là 55 / 21 + 16 + 18. Giới hạn bản sao (R tối đa 8), tỉ lệ triệu hồi, tay khởi đầu 3 R, Dung Hợp (2 R → SR), Hoán Linh, EVT17 đoạt thẻ R, quái Yêu quái (R) và hộ vệ Boss dễ (R) tự dùng bộ thẻ mới, không đổi luật.
- Cổ Lung Hỏa `summon_step_1` (Hỏa 2): ô sau điểm đến là Triệu hồi -> +1 bước (lần chỉnh xúc xắc của lượt). Cổ Độc Sư `weaken_sr_1` (Ám 2): -1 mỗi đối thủ hạng SR, tối đa 3. Lý Ngư Tinh `forced_move_immune` (Thủy 2): chỉ miễn cưỡng chế di chuyển. Hà Đồng `water_foe_growth` (Thủy 2): +1 mỗi đối thủ hệ Thủy, tối đa 3. Khiêu Đệ `loss_growth` (Bách Tướng 2): thua trận +1 tích lũy, tối đa 3. Thố Hoàn `bad_event_dodge_50` (Bách Tướng 2): 50% hóa giải sự kiện bất lợi. Cửu Mệnh Miêu `pass_steal_25` (Bách Tướng 2): đi lướt qua người khác lấy 25. Khiêu Muội `pass_stop_30` (Bách Tướng 2): đối thủ đi lướt qua ô mình 30% phải dừng. Độc Nhãn Tiểu Tăng `mirror_debuff` (Thổ, Quang 3): bị giảm X thì mọi đối thủ -X (tối đa 3). Hồ Điệp Tinh `ally_retrigger_25` (Bách Tướng 2): 25%/đồng minh tái kích hoạt modifier.
- Ảnh: ảnh của Toàn, cắt giữa về 3:4, WebP 768×1024 ở `assets/cards/<id>.webp`.

## Thêm 10 thức thần SR đợt 14 (2026-12-21, theo yêu cầu của Toàn; tên, hạng SR, hệ, hiệu ứng do Toàn gửi; chiến lực/vai trò/ID và cách hiểu chỗ mơ hồ Claude đặt; số liệu ở `rules.json skills`; chi tiết SHIKIGAMI_SKILLS.md #56–#65)
- Bộ thẻ 55 → 65 (21 R + 26 SR + 18 SSR, không SP). Giới hạn bản sao SR 3, tỉ lệ triệu hồi, Dung Hợp (→ SR), hộ vệ Boss trung bình (SR), thưởng Boss (SR) tự dùng bộ thẻ mới, không đổi luật.
- Yêu Hồ `fox_chain_7` (Phong 3): 50% liên tiếp +1 tới khi trượt hoặc chiến lực đạt 7. Vạn Niên Trúc `guard_wood_chance_3` (Mộc 4): phòng thủ lãnh địa 30% +3, +10%/thẻ Mộc khác cả hai phe. Yên Yên La (Hỏa 5): xem đợt 14b. Yêu Cầm Sư `dice_24_step_1` (Bách Tướng 4): gieo 2/4 → +1 bước (lần chỉnh xúc xắc của lượt). Hải Phường Chủ `pve_boost_2` (Thủy 4): +2 khi đánh Yêu quái/Boss. Hấp Huyết Cơ `poor_pvp_3` (Ám 4): PvP (gồm tranh lãnh địa) ít linh thạch hơn đối thủ +3. Nhật Hòa Phường `vp_restore_1` (Quang 4): xuất chiến, tổng VP giảm sau 1 hành động → +1 VP, hồi chiêu 3. Khiêu Ca `pve_loss_song_3` (Bách Tướng 3): ai thua Yêu quái/Boss thì Khiêu Ca xuất chiến +1 điểm (tối đa 3); đủ 3 → trận kế +3 rồi về 0. Khôi Lỗi Sư `puppet_move_1` (Kim, Mộc 3): action `puppetMove`, đẩy 1 người khác trong 3 ô tiến/lùi 1, không kích hoạt ô, hồi chiêu 3 (Lý Ngư Tinh miễn). Thực Mộng Mô `dream_nullify_40` (Bách Tướng 3): bước phong ấn, 40% vô hiệu từng thẻ đối thủ, thành công thì tỉ lệ /2; Yêu quái/Boss miễn.
- Ảnh: ảnh của Toàn (đợt 14b), cắt giữa về 3:4, WebP 768×1024 q85 ở `assets/cards/<id>.webp`.

## Đợt 14b — 4 thức thần SSR + đổi Yên Yên La (2026-12-21, theo yêu cầu của Toàn; tên, hạng, hệ, hiệu ứng do Toàn gửi; chiến lực/vai trò/ID và cách hiểu Claude đặt; số liệu `rules.json skills`; chi tiết SHIKIGAMI_SKILLS.md #58, #66–#69)
- Bộ thẻ 65 → 69 (21 R + 26 SR + 22 SSR, không SP). Giới hạn bản sao SSR 1, hộ vệ Boss khó (SSR), thưởng Xuất phát SSR tự dùng bộ mới.
- Yên Yên La `foe_swap_2` (thay `anti_scout`): trận giữa 2 người chơi (gặp mặt, EVT18, tranh lãnh địa), ngay sau khi công khai đội hình đổi ngẫu nhiên 2 vị trí có thẻ của đối phương, trước phong ấn; hồi chiêu 3 lượt. Không áp Yêu quái/Boss.
- Ngọc Tảo Tiền `surplus_transfer` (Hỏa 6): bước POST_COMPARE mới (sau Độc Nhãn), thắng đối diện → 1 đồng minh khác +chênh lệch (bản thân giữ nguyên; ưu tiên đồng minh chưa thắng gần thắng nhất).
- Lưỡng Diện Phật `duality_2` (Lôi, Phong 6): POST_COMPARE, thắng cặp → 2 đối thủ còn lại -2; thua → 2 đồng minh còn lại +2; hòa/đối diện trống: không.
- Bì Sa Thiên Môn `coin_seal_vp` (Bách Tướng 5): xuất chiến, mỗi 200 linh thạch NHẬN được (credit) → 1 ấn ký; 3 ấn → +1 VP thành tích, về 0.
- Bất Tương Hồ Thiền `dice_face_power_3` (Bách Tướng 5): xuất chiến, chủ lắc ra 1/6 trong lượt mình → trận kế tiếp +3 (không cộng dồn).
- Ảnh 14 thẻ đợt 14/14b: ảnh của Toàn, WebP 768×1024 ở `assets/cards/<id>.webp`.

## Event System 35 (2026-12-21, theo yêu cầu của Toàn; đặc tả EVENT_SYSTEM_35_ADDON.md, giá trị mặc định chơi thử ở data/events.json)
- Bộ sự kiện 25 → 35 lá (thêm EVT26–EVT35), 1 bộ chung, mỗi lá 1 bản. Lá mới: Linh Hợp Thiên Cơ (dung hợp kế chỉ cần 2 thẻ — ghép SR ra SSR chỉ cần 2 SR), Thần Vực Triệu Linh (chọn hệ lãnh địa trên bàn → 1 SR hệ đó, fallback R cùng hệ → 50), Linh Khố Sinh Lộc (đáo hạn sớm mọi khoản, hoặc phiếu lãi 50% cho lần gửi kế), Linh Mạch Nghịch Chuyển (lượt cá nhân kế không dùng kỹ năng xúc xắc), Thiên Công Đình Trệ (không nâng cấp từ bây giờ tới hết lượt kế), Linh Hồn Hoán Đổi (đổi 1 thẻ R/SR dự bị lấy thẻ dự bị ngẫu nhiên cùng độ hiếm khác tên của đối thủ), Bách Quỷ Truy Nã (2 vòng; người đầu tiên thắng PvP trực tiếp người bị truy nã +150), Hộ Vệ Ly Tán (lần phòng thủ kế 1 trấn thủ ngẫu nhiên vắng mặt), Bình An Đình Chiến (1 vòng cấm PvP trực tiếp kể cả EVT18), Linh Khí Thịnh Thế (1 vòng, ô Triệu hồi chọn 1 trong 2). Thố Hoàn hóa giải được Truy Nã/Hộ Vệ Ly Tán nhắm vào mình.
- Thắng tự động khi trấn thủ rỗng không tiêu trạng thái "trận kế tiếp". Trận kết thúc khi còn khoản Linh Khố chưa đáo hạn: hoàn gốc không lãi.

## Đổi luật đợt 19 (2026-12-21, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Từ chối thách đấu (phòng Giải trí) phải trả `rules.combat.declineFee` = 50 linh thạch cho người thách đấu (thay "từ chối miễn phí" ở §8); thiếu tiền thì trả hết số đang có, phần thiếu ghi nợ người thách (như phí bắt buộc). Hết giờ = từ chối (mất phí). Phòng Tranh bá: rút lui `retreatFee` 30 → 50, vẫn phải đủ tiền.
- Yêu quái mạnh dần: mỗi thẻ quái + `rules.monster.roundPowerBonus` (vòng bàn ≥ 7: +1, ≥ 14: +2).
- Trận Boss: màn kết quả chỉ chiếu trận của chính mình (trận chính hoặc trận bị ép); kết quả người khác chỉ hiện 1 dòng (thay dòng "Trận tiếp ▶" của đợt 6).
- Linh Lộc Ngự Tiền: hệ Thủy + Lôi. Khôi Lỗi Sư: chiến lực 4.

## Đổi luật đợt 20 — Linh Khố (2026-12-21, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong `data/rules.json specialTiles.vault`)
- Bậc gửi 100/200/300/500/700/1000 (thay "Gửi 100/200/300" ở đợt 10). Lãi 30%, 3 vòng bàn, tối đa 2 khoản, không rút sớm: giữ nguyên. Nhận lại: 130/260/390/650/910/1300.
- Hiển thị: hộp thoại ô ghi từng bậc "Gửi X → nhận Y (+lãi) · vòng N", vòng đáo hạn (đầu lượt của mình ở vòng bàn N), cảnh báo nếu N quá vòng cuối (trận hết trước thì chỉ hoàn gốc), các khoản đang gửi. Bảng người chơi hiện từng khoản "Gốc → nhận · vòng N (còn K vòng)". Nhật ký ghi khi gửi (lãi %, số nhận, vòng đáo hạn) và khi nhận (gốc + lãi).


## Đợt 21 — nhịp giao tranh, popup đến ô, âm thanh, hình động (2026-12-22, theo yêu cầu của Toàn; không đổi luật)
- Thứ tự trình diễn (client): xúc xắc → quân đi → popup "đến ô" → (popup sự kiện) → thẻ/hộp thoại của ô; giao tranh: dạo đầu → từng cặp → phán quyết → bảng kết quả + phần thưởng → HUD/nhật ký/bàn cờ cập nhật → hộp thoại kế. Server vẫn xử lý xong ngay; client giữ hình cũ (`GameScreen` `held`) tới khi chiếu xong. Mọi hiệu ứng/kết quả mới phải đi theo thứ tự này, không lộ trước.
- `GameState.landing {serial, playerId, tile}` (công khai, chỉ để trình diễn): đánh dấu mỗi lần dừng ô, kể cả khi đi bằng dịch chuyển/sự kiện. Đổi thời lượng trình diễn ở client thì phải đổi hằng số ở `game-core/src/pace.ts`.
- Âm thanh và nhạc nền tự tổng hợp (WebAudio, không file), MẶC ĐỊNH BẬT sau cú bấm đầu tiên; hai nút tắt riêng "Âm thanh" và "Nhạc nền". Thay dòng "mặc định tắt" của M6.
- Hình động: ảnh gốc của Toàn được làm chuyển động khi chạy (`components/LiveArt.tsx` WebGL, `Particles.tsx`), không sửa file ảnh. Tắt khi chọn hoạt ảnh nhanh hoặc máy bật giảm chuyển động.
- Màn Yêu quái không ghi "Thức thần ẩn". Màn Boss có danh sách mọi người đánh: token, màu người chơi, đang đánh/Thắng/Hòa/Thua (vẫn chỉ chiếu trận của mình như đợt 19).

## Đợt 22 — tinh gọn và làm nổi bật giao diện (2026-12-22, theo yêu cầu của Toàn; không đổi luật)
- Màn Boss: không ghi ai khác đang đánh, không có chữ phần thưởng (thưởng thấy qua hiệu ứng bay về HUD; mức thưởng vẫn xem được khi bấm ô Boss). Danh sách token + Thắng/Hòa/Thua của mọi người chỉ hiện khi trận của mình xong. Thay phần danh sách "đang đánh" của đợt 21.
- Bỏ: câu hướng dẫn ở màn chọn token, nhãn Giải trí/Tranh bá trên thanh đầu, nhãn đếm bài sự kiện.
- Mỗi trận chỉ chiếu đúng 1 lần: `GameScreen` chốt trận đang chiếu (`playing`) cho tới khi đóng; lượt gieo/popup ô/sự kiện mới đợi (`useFlow(..., paused)`).
- `GameState.claim {serial, playerId, regionSlot, kind, price}` (công khai, chỉ để trình diễn): mua/tiếp quản lãnh địa → màn cuộn tranh `Claim.tsx`; thời lượng khớp `PACE.claimMs`.
- Nhật ký: tên người chơi có nền đúng màu phe (`LogText.tsx`). Linh Khố: `VaultPanel` (của mình, cột phải) và `VaultList` (mọi người, cột trái). Số vòng ở tâm bàn cờ: `RoundDial`.
- Hướng dẫn chơi: ít chữ, dùng hình; số liệu vẫn đọc từ data/*.json.

## Đợt 23 — nhạc, chiến lực, Boss, kỹ năng thẻ (2026-12-22, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Boss cộng hệ: thẻ thuộc hệ hợp Boss +1 chiến lực (`bosses.json favoredElements`/`favoredBonus`; bảng ở BOSS_SYSTEM_7.md §0.1). Hai hệ cùng hợp vẫn +1; thẻ thứ hai đối diện Boss cũng được.
- Hoa Điểu Quyển (`spring_pass_boost_2`): xuất chiến, đi bộ qua (hoặc dừng ở) Suối Linh Tuyền → nhận hiệu ứng ô và +2 chiến lực trận kế tiếp, không cộng dồn. Bỏ dịch chuyển của đợt 12.
- Bỉ Ngạn Hoa: đối thủ giẫm dấu ngoài mất 1 VP còn bị `NEXT_BATTLE_SKILL_LOCK`: trận kế tiếp mỗi thẻ 25% bị khóa kỹ năng.
- Linh Khố bí mật: khoản gửi, nhật ký gửi/nhận và phiếu lãi chỉ gửi cho chính chủ (`LogEntry.secret`, lọc ở `view.ts`). Thay dòng "ai cũng thấy" của đợt 20/22 (bỏ `VaultList`). Số dư linh thạch vẫn công khai.
- Từ chối thách đấu 50 linh thạch: đã có từ đợt 19, không đổi.
- Giao diện: chữ "linh thạch"/"VP" thay bằng icon (`components/Rich.tsx`; từ đợt 26 chỉ áp dụng cho con số ngắn, xem Đợt 26). Trong màn giao tranh, chiến lực ở giữa, ngay dưới tên thẻ (Toàn chốt lại sau khi thử góc phải): xanh khi cao hơn gốc, đỏ khi thấp hơn; tên dùng trọn chiều ngang, tối đa 2 dòng, không cắt; nhãn Thắng/Thua/Hòa nằm ở mép trên thẻ.
- Hình ô động: từng thành tố trong ảnh chuyển động riêng bằng shader (`components/tileMotion.ts`, tọa độ theo ảnh; đổi ảnh ô thì chỉnh lại), khung ảnh đứng yên.
- Nhạc nền: 4 file của Toàn ở `assets/audio/{lobby,calm,battle,boss}.m4a` (AAC, cân độ to −18 LUFS), phát bởi `audio/music.ts` (nối vòng chồng tiếng, chuyển bài mờ dần). Thay nhạc tự tổng hợp của đợt 21; hiệu ứng âm thanh vẫn tự tổng hợp. Nút ♫ mở bảng âm lượng nhạc nền/hiệu ứng (`audio/AudioPanel.tsx`), có cả ngoài trận.

## Đợt 24 — gặp mặt, dung hợp, nhạc trận, hình động theo thành tố (2026-12-22, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Gặp mặt: dừng cùng ô với người khác thì LUÔN có hộp thoại gặp mặt sau khi xử lý xong ô, ở mọi loại ô (kể cả Linh Khố, Boss, lãnh địa, và ô tới bằng dịch chuyển/sự kiện). Vẫn tối đa 1 giao tranh mỗi lượt: đã đánh trong lượt thì chỉ còn Giao dịch, nút Thách đấu mờ kèm lý do ngắn (`EncounterBlock`). Thay dòng "nếu đã có battle thì bỏ OPTIONAL_ENCOUNTER" ở §5.
- Điện Dung Hợp: 3 thẻ R → 1 SR (trước 2). Phiếu EVT26 giảm còn 2 thẻ, áp dụng cho cả R và SR.
- Nhạc trận/Boss phát ngay từ popup hay thông báo giao tranh (`GameScreen` suy ra `music`), giữ qua màn xếp đội tới khi đóng kết quả. Chuyển tab: dừng cả nhạc lẫn hiệu ứng (`AudioContext.suspend`).
- Hiệu ứng âm thanh: nhạc cụ Nhật tổng hợp (koto, shamisen, biwa, shakuhachi, taiko, hyōshigi, mokugyo, rin, suzu) ở `audio/kit.ts`; bảng âm ở `audio/cues.ts`.
- Thẻ thức thần/Boss (`LiveArt.tsx`): ảnh KHÔNG được biến dạng; chỉ phủ hiệu ứng hệ, mỗi hệ một kiểu riêng; thẻ hai hệ phủ cả hai cùng lúc.
- Ảnh 11 lãnh địa: từng thành tố chuyển động (`tileMotion.ts REGION_MOTION`, tọa độ theo ảnh 16:9; đổi ảnh thì chỉnh lại tọa độ).
- Màn Lãnh địa: tab chọn, mỗi lần một lãnh địa; ô trống chỉ có dấu "+"; chạm thẻ là vào ô trống đầu tiên.
- Thông báo nhanh, popup và nhật ký dùng chung `useLogText`: người chơi nền màu phe, thức thần màu theo độ hiếm, độ hiếm dạng nhãn, vùng/Boss/sự kiện màu riêng, số linh thạch/VP đậm. Chữ mới có tên hay độ hiếm thì đưa qua hàm này.

## Đợt 25 — nhạc nền, Linh Khố, thẻ và màu kết quả (2026-12-23, theo yêu cầu của Toàn)
- Linh Khố: đáo hạn sau 2 vòng bàn (`rules.json specialTiles.vault.roundsToMature`, trước 3). Lãi 30%, bậc gửi, tối đa 2 khoản: giữ nguyên.
- Âm thanh: mở tab khác hoặc thu nhỏ cửa sổ thì nhạc và hiệu ứng VẪN phát (thay dòng "Chuyển tab: dừng cả nhạc lẫn hiệu ứng" của đợt 24). Trình duyệt tự ngắt thì quay lại là phát tiếp. Chỉ còn một nút loa, bấm mở bảng nhạc nền + hiệu ứng (`AudioPanel`); bỏ nút ♫.
- Triệu hồi/nhận thẻ: bảng tên dưới thẻ (`Fx.tsx CardReveal`): ấn độ hiếm + sao, tên lớn trên dải màu độ hiếm, hệ, người nhận.
- Hiệu ứng hệ trên thẻ dịu lại: độ đậm từng hệ ở `LiveArt.tsx gain()` (Hỏa 0,36; Bách Tướng 0,4; còn lại 0,62). Vẫn chỉ phủ, không biến dạng ảnh.
- Kết quả: không có thưởng/phạt thì KHÔNG nhắc tới (màn kết quả lẫn nhật ký). Thắng xanh lục, thua đỏ, hòa xám (`--win/--lose/--tie` ở round25.css). Nhật ký PvP ghi W/L/T theo người đứng tên trước (trước là A/D/T).
- Lưới thẻ (`.hand-grid`, `.pick-grid`) phải có `grid-auto-rows: max-content`: thẻ có overflow hidden nên hàng "auto" co lại và thẻ đè nhau khi nhiều thẻ.

## Đợt 26 — giảm lag, chữ thay icon ở phần giải thích, đội hình (2026-12-23, theo yêu cầu của Toàn; không đổi luật)
- Chữ hay icon: câu GIẢI THÍCH (Hướng dẫn chơi, mô tả ô, sự kiện, kỹ năng thẻ, hộp thoại) ghi chữ "linh thạch"/"VP" cho người mới; icon chỉ dùng cho con số ngắn (HUD, nút giá, kết quả, nhật ký). `useLogText(...)(câu, true)` = giữ chữ. Trang Hướng dẫn ghi chữ kèm icon.
- Đội hình: mỗi vị trí có khung đậm, dải tên nền chàm và số tròn; ô trống ghi "Trống"/"Đặt vào đây" (`round26.css`).
- Bảng tên khi triệu hồi thu nhỏ (tên tối đa 1,3rem, trước 2,3rem).
- Tranh động (`LiveArt.tsx`): hình ảnh giữ nguyên, đổi cách vẽ. Mỗi nhịp gom mọi tranh vào MỘT canvas WebGL rồi mới chép ra (không vẽ/chép xen kẽ); ô trùng ảnh vẽ một lần; vùng lãnh địa chỉ vẽ tam giác nhìn thấy; bàn cờ tạm dừng khi có popup/cửa sổ/trận che; bàn cờ ~20 khung/giây, thẻ ~30. Shader sinh riêng cho từng ảnh (`tileFrag`) và từng tổ hợp hệ (`elementFx.ts`).
- Tự hạ mức khi trang dưới ~43 khung/giây (`LEVELS`: vẽ thưa → tắt hình động bàn cờ → tắt hết); mức hiện tại ở `<html data-live>`. `localStorage zomj.live = 'full'` để luôn vẽ đủ (E2E dùng).
- Đồng hồ lượt là thành phần riêng (`TurnTimer`): không để đếm giây ở `GameScreen` vì sẽ vẽ lại cả màn chơi.

## Đợt 27 — text đúng luật (2026-12-23, theo yêu cầu của Toàn; không đổi luật)
- `effectText` viết ngắn, đúng luật đang chạy: kỹ năng bàn cờ mở đầu bằng "Khi xuất chiến:", hồi chiêu ghi "hồi chiêu N lượt", tránh từ kỹ thuật (runtime, PvP trực tiếp, sơ bộ). Đổi kỹ năng thì sửa cả seed lẫn SHIKIGAMI_SKILLS.md.
- Vai trò: Phán Quan = Suy yếu; Bỉ Ngạn Hoa = Bẫy, Khống chế; Anh Hoa Yêu = Suy yếu, Hỗ trợ; Hoa Điểu Quyển = Di chuyển, Cường hóa; Truy Nguyệt Thần = Kinh tế.
- Tiền trong game chỉ gọi là "linh thạch" (không dùng "Linh Ngọc").
- Hướng dẫn chơi: thêm thưởng Xuất phát theo vòng (`START_CARD_ROUNDS` ở engine.ts), điều kiện kết thúc trận, phí không nhận đấu, hệ hợp Boss, lãnh địa vô chủ khi thiếu tiền tiếp quản.

## Đợt 28 — hòa ở lãnh địa, âm thanh, cờ cấp lãnh địa (2026-12-23, theo yêu cầu của Toàn)
- Trận lãnh địa: vị trí bằng chiến lực tính HÒA (trước đây phe thủ thắng vị trí đó). Tổng số vị trí thắng bằng nhau thì chủ vẫn giữ đất, bên công nộp thêm phí như thua. Thiên Chiếu vẫn biến hòa thành thắng.
- Khôi Lỗi Sư: hồi chiêu 2 lượt (trước 3).
- Âm thanh lá sự kiện có 3 kiểu: có lợi, bất lợi, bình thường, xét theo NGƯỜI ĐANG XEM (`audio/eventTone.ts`). Người khác rút lá riêng thì nghe kiểu bình thường; lá toàn bàn xét theo tình trạng của mình. Thêm sự kiện mới thì kiểm tra hàm này.
- Triệu hồi: âm mới theo thang Yo và khèn shō (`kit.ts sho`), nối liền vào âm lộ thẻ R/SR/SSR; tới ô Triệu hồi có âm riêng ngắn hơn (`summonTile`). Khe Nứt: âm rơi xuống, chuông chỏi, trống trầm.
- Cấp lãnh địa trên ô: cờ treo màu phe chủ, thành 3 tầng (số tầng sáng = cấp), viền đồng/bạc/vàng (`Board.tsx LevelBanner`, `styles/territory-banner.css`). Thay số tròn và lá cờ nhỏ bị đè.

## Đồ giám (2026-12-23, theo yêu cầu của Toàn; không đổi luật)
- Nút "Đồ giám" ở trang chủ, phòng chờ và trong trận mở `features/codex/Codex.tsx`: mọi thức thần, lá sự kiện, Boss, lãnh địa; có tìm (không cần gõ dấu) và lọc. Nội dung đọc thẳng từ data/*.json nên thêm/sửa thẻ là tự cập nhật, không viết riêng ở đây.
- Mô tả nội tại Boss dùng chữ "chiến lực gốc" thay "basePower".

## Đợt 29 — chỉnh 16 thức thần (2026-12-24, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/*.json)
- Chỉ số: Hồ Điệp Tinh 40%; Khiêu Đệ mạnh nhất 7 chiến lực (gốc 2 + tích lũy 5, `lossGrowthTotal`); Sơn Đồng và Thiết Thử giảm 100; Tọa Phu +200; Truy Nguyệt Thần +80; Thực Mộng Mô bắt đầu 50%; chiến lực gốc Bát Nhã 4, Dĩ Tân Chân Thiên 5 (hồi chiêu 2), Khiêu Ca 4, Khôi Lỗi Sư 5.
- Cổ Độc Sư: mọi đối thủ hệ Mộc -2 (thay "-1 mỗi đối thủ SR").
- Bạch Vô Thường: -2 đối diện và thẻ đó không nhận chiến lực cộng từ kỹ năng thức thần nào. Hệ lãnh địa, sự kiện, chiến lực tích lũy từ trước không bị chặn.
- Thanh Oa Từ Khí: vẫn làm mới hàng; thêm trọng số SR +15, SSR +10 ở Thương hội (`merchantRarityBonus`, số do Claude đặt).
- Nhật Hòa Phường: đội có thẻ thua người chơi khác đúng 1-2: giao tranh trực tiếp thì người thắng không được +1 VP (linh thạch vẫn chuyển); phòng thủ thì lãnh địa không bị hạ cấp/chiếm (bỏ hồi 1 VP).
- Hoa Điểu Quyển: đầu lượt của chủ, 2 ô ngẫu nhiên tạm thành Suối Linh Tuyền, hết lượt đó thì trở lại (`Tile.bloom`), trừ Xuất phát, lãnh địa, Boss. Vì vậy loại ô có thể đổi giữa trận: luôn đọc `game.tiles`, không đọc `rules.board.tiles`.

## Đợt 30 — chỉnh 13 lá sự kiện (2026-12-24, theo yêu cầu của Toàn; giá trị mặc định chơi thử, chỉnh trong data/events.json)
- Linh thạch theo vòng bàn = gốc + `<tên>PerRound` × (vòng - 1), tối đa `<tên>Max` (`events.ts amountAtRound`). Trần 500/500/300/200 là của Toàn, mức tăng do Claude đặt: Thần Tài Ban Phúc và Bách Quỷ Dạ Hành 100 +25 → 500; Yêu Hồ Đạo Bảo 100 +15 → 300; Bách Quỷ Đại Náo 50 +10 → 200 cho MỖI lãnh địa; Bách Quỷ Truy Nã 150 +25 → 500, chốt lúc ra lệnh; Thiên Thần Phán Quyết nhận 200 +20 → 500, mất 150 +15 → 400.
- Độ hiếm theo vòng (`srFromRound`/`ssrFromRound`): Linh Khế Kỳ Duyên SR, từ vòng 10 SSR (Toàn); Thiên Thần Phán Quyết cũng vậy; Bình An Đại Hội R → SR vòng 7 → SSR vòng 14; Linh Khế Đoạt Hồn lấy được thêm SR từ vòng 7, SSR từ vòng 14. Hết thẻ thì hạ bậc, cuối cùng 50 linh thạch.
- Thần Vực Triệu Linh: 30% SSR (`ssrChance`). Linh Hồn Hoán Đổi: dùng được với SSR.
- Bách Quỷ Tụ Linh +2, Linh Lực Suy Kiệt -2. Thần Xã vẫn +1; có cả hai thì giữ mức cao hơn, không cộng dồn. Mức nằm ở `EventStatus.amount`, nhãn client đọc từ đó (`statusLabel`).

## Tranh lá sự kiện (2026-12-24, theo yêu cầu của Toàn; không đổi luật)
- Cả 35 lá có tranh dọc 5:7 của Toàn ở `assets/ui/events/<EVTxx>.webp` (+ `thumb/`), tra bằng `eventArt()` trong `registry.tsx`. Hiện ở popup rút lá, hộp chọn mục tiêu, bảng "Lá vừa rút", Đồ giám (tab Sự kiện có khung chi tiết với tranh lớn).
- Thay hoặc thêm tranh: `python -I scripts/event_art.py <thư mục ảnh>`, tên file = tên lá. Lá mới chưa có tranh thì dùng hình chung của ô Sự kiện.

## Thông tin cập nhật (2026-12-25, theo yêu cầu của Toàn; không đổi luật)
- Nút bảng cáo thị trên header trong trận mở danh sách thức thần và lá sự kiện đổi ở lần cập nhật gần nhất (24/12: đợt 29 + 30), mỗi mục có Trước/Nay. Nội dung viết tay ở `apps/client/src/features/updates/changelog.ts` (lấy từ dữ liệu trước và sau đợt 29, 30).
- Mỗi lần đổi thức thần hoặc lá sự kiện: thêm một đợt vào ĐẦU mảng `UPDATES` trong cùng PR. `tests/unit/updates.test.ts` đối chiếu chiến lực của đợt đầu với `data/shikigami.seed.json`.
- Toàn build trên Windows: không đặt hai file cùng thư mục có tên chỉ khác chữ hoa/thường (kể cả khác đuôi `.ts`/`.tsx`), import sẽ trúng nhầm file.

## Nền màn hình và logo (2026-12-25, theo yêu cầu của Toàn; không đổi luật)
- Logo ở trang chủ (thay chữ tiêu đề). "Nền phòng chờ" dùng cho trang chủ, phòng chờ, chọn token và màn đợi vào phòng; "nền trong trận" (`game`) dùng cho màn chơi chính (Toàn chốt). Nền riêng cho đánh Yêu quái, thách đấu ngoài lãnh địa (xếp đội + giao tranh) và bảng xếp hạng. Tra bằng `SCENE_ART`/`LOGO` ở `registry.tsx`, kiểu ở `styles/scenes.css`.
- Thay ảnh: `python -I scripts/scene_art.py game=a.png logo=b.png …` (tên: game, lobby, monster, duel, ranking, logo).
- 21 icon hiệu ứng sự kiện ở `assets/ui/status/<statusKey>.webp` (`StatusIcon`), hiện ở bảng Sự kiện và dải trạng thái cột phải. Cắt lại từ bảng 7×3: `python -I scripts/status_icons.py <ảnh>`. Thêm statusKey mới thì thêm icon.

## Đợt 31 — giảm tỉ lệ SSR các vòng đầu (2026-12-25, theo yêu cầu của Toàn; các con số do Claude đặt, chỉnh trong data/rules.json)
- `ssrEarlyScale`: trọng số SSR nhân 0,2 ở vòng bàn 1-3, 0,5 ở vòng 4-6, 0,75 ở vòng 7-9; từ vòng 10 như cũ. Áp dụng ở mọi chỗ rút theo `rarityWeightsAt` (Triệu hồi, Linh Khí Thịnh Thế, Thương hội kể cả phần cộng của Thanh Oa Từ Khí, Thần Xã) và `ssrChance` của Thần Vực Triệu Linh. Không đổi: thẻ thưởng Xuất phát, các mốc SSR theo vòng của sự kiện khác, Điện Dung Hợp.
- Bảng tỉ lệ ở trang Hướng dẫn đọc thẳng từ `rarityWeightsAt`.

## Đợt 32 — nhiều trận, nhiều lá sự kiện trong một lượt; bot khôn hơn (2026-12-28, theo yêu cầu của Toàn)
- Bỏ giới hạn 1 trận mỗi lượt (thay mọi dòng "tối đa 1 battle/giao tranh mỗi lượt" ở trên): `rules.combat.maxBattlesPerTurn` = 0 là không giới hạn, số dương là trần (Boss luôn đánh được). Kiểm tra bằng `battleLimitReached`, ghi nhận bằng `markBattle` (economy.ts).
- Gặp mặt nhiều người cùng ô: thách đấu/giao dịch xong một người thì còn chọn tiếp người khác; mỗi lần gặp mặt mỗi người 1 lần (`turnCtx.met`). Giữ nguyên: mỗi cặp chỉ đấu trực tiếp 1 trận mỗi vòng bàn, 1 lần nâng cấp và 1 lần chỉnh xúc xắc mỗi lượt.
- Bỏ giới hạn 1 lá sự kiện mỗi lượt: mỗi lần tới ô Sự kiện (gieo thêm, Thần Hành Chi Thuật) đều rút 1 lá. Lá di chuyển ghi nhận xong rồi ô đến mới xử lý (`Handler.after`).
- Bot (`bot.ts`): đánh Yêu quái, xếp đội xuất chiến, chia thẻ trấn thủ (lấp đủ 3 vị trí ở lãnh địa cấp cao trước), tiếp quản, chọn đội Boss, nhận/thách đấu khi ước lượng thắng từ 50%, chọn mục tiêu sự kiện, dịch chuyển, xúc xắc, mua thẻ theo giá trị. Bot KHÔNG đọc thông tin bí mật (đội/trấn thủ đối thủ, thẻ Yêu quái, ảo ảnh Boss): nó thử trận với các đội giả định ngẫu nhiên. Thêm thức thần mới thì xem lại bảng `SKILL_POWER`/`GUARD_POWER`/`MAP_VALUE`.
- Người thật mất kết nối vẫn được chơi thay, nhưng không bị đổi đội hình, trấn thủ, không tự nhận đấu hay giao dịch (`away`).

## Đợt 33 — phá, chiếm và nâng cấp lãnh địa (2026-12-28, theo yêu cầu của Toàn; chỉnh trong data/rules.json `territory`)
- Mua hoặc tiếp quản: lãnh địa cấp 1, không nâng cấp được trong chính lượt đó (`TerritoryState.acquiredTurn`, `justAcquired`).
- Thua trận lãnh địa: cấp 1-3 đều hạ 1 cấp, giữ chủ và trấn thủ (`warLossDowngradeFromLevel` = 1). Chỉ thắng lãnh địa CẤP 0 mới được tiếp quản. Thay luật đợt 7 (cấp 1 bị chiếm ngay).
- VP sở hữu theo cấp 0/1/2/3 = 0/1/3/5 (`vpByLevel`, hàm `territoryVP`): mỗi lần nâng cấp +2. Mốc thắng 15/20 giữ nguyên.
- Cấp 0 có hai nghĩa: `ownerId` null là vô chủ, có `ownerId` là đã bị phá. Đừng suy ra "vô chủ" từ `level === 0`.
- Claude đặt, chưa được Toàn xác nhận: cấp 0 không thu phí, không thưởng khi chủ ghé, 0 VP; chủ về ô dựng lại cấp 1 giá 100; giá tiếp quản 100, không đủ tiền thì thành vô chủ như cũ.

## Đợt 37 — chỉnh 10 thức thần (2026-12-29, theo yêu cầu của Toàn; số ở data/rules.json `skills`, chi tiết ở SHIKIGAMI_SKILLS.md)
- Huy Dạ Cơ 30 linh thạch mỗi ô, tỉ lệ 25% (nhiều linh thạch nhất) tới 100% (ít nhất). Tọa Phu thêm +75 mỗi lãnh địa đi qua (Xuất phát +100, trước 200). Truy Nguyệt Thần +100 và +2 chiến lực trận kế, không cộng dồn. Thanh Hành Đăng +50 khi thắng mọi loại trận. Thực Mộng Mô bắt đầu 70%. Ngọc Tảo Tiền: chênh lệch +2.
- Bất Tương Hồ Thiền (`battle_dice_weaken_3`): đầu trận lắc xúc xắc, ra 1/6 thì mọi đối thủ -3.
- Yên Yên La: hồi chiêu 2; thẻ bị đổi chỗ không thuộc Quang/Hỏa -1.
- Nhất Mục Liên: lá chắn như cũ; thêm: khi xuất chiến, ai tấn công lãnh địa của chủ thẻ thì 1 thẻ ngẫu nhiên trong đội tấn công bị khóa hẳn, vắng mặt trận đó và tới hết lượt kế của họ (`sealAttacker`).
- Khôi Lỗi Sư: người bị đẩy tự xử lý ô mới. Trong lúc đó `GameState.guest` có giá trị và "người đang phải hành động" là họ: dùng `activePlayerId`/`currentPlayerId`, không đọc thẳng `turnOrder[currentTurnIndex]` (đó là chủ lượt). Xong ô thì `endGuest` khôi phục phase + `turnCtx` của chủ lượt.
- Claude đặt, chưa được Toàn xác nhận: Boss cũng tính cho Thanh Hành Đăng; ô dừng lại cũng tính cho Tọa Phu; người bị đẩy không mở gặp mặt; đẩy tới Xuất phát có thưởng.
