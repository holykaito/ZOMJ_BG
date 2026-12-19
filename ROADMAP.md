# Roadmap — ZOMJ BG MVP V0.1

Mỗi milestone kết thúc bằng: test unit/integration xanh, smoke 2 trình duyệt, cập nhật `PROJECT_STATE.md`.

## M1 — Nền tảng, lobby online, board, xúc xắc ✅
- Monorepo TS (game-core / server / client), config từ `data/*.json` validate Zod.
- Lobby: tạo phòng bằng mã, vào phòng/link mời, sẵn sàng, host chỉnh số người/chế độ/nghỉ/chọn vùng thủ công, chuyển host, kết nối lại bằng token, snapshot SQLite.
- Board 28 ô, 4 vùng ngẫu nhiên không trùng hiển thị bên trong, token Âm Dương Sư, xúc xắc server, START +200, vòng bàn, timeout, kết thúc sau 20 vòng.
- Tay khởi đầu 3 R khác tên, tray thẻ placeholder.

## M2 — Turn engine & sự kiện ô ✅ (2026-12-19)
- TURN_PREP/TURN_MANAGE: đổi đội active↔reserve, phân công trấn thủ (mỗi thẻ đúng 1 nơi), tối đa 1 nâng cấp/lượt.
- Tiền: không âm, `min(có, cần)`, nợ phí bắt buộc theo chủ nợ, thu sau trả nợ trước.
- Triệu hồi (60/30/10, ×2 hệ trùng vùng trong tier, giới hạn bản sao, fallback tier, 50 linh thạch).
- Thương hội (3 offer seed server, giá R/SR/SSR, mua ≤1).
- Sự kiện: 25 lá theo `EVENT_SYSTEM_25.md` (thay bộ 12 lá), 1 bản/lá, tái trộn khi hết; không lá nào chỉnh VP trực tiếp. EVT18 chờ M3; EVT20/24 có tác dụng đầy đủ khi có trận lãnh địa (M3)/kỹ năng (M4).
- Dịch chuyển (không thưởng START, xử lý lãnh địa 1 lần).
- Lãnh địa: mua 200, phí 40/80/150, nâng cấp 180/300, +10%/thẻ trấn thủ đúng hệ (cap 1.6), điểm sở hữu.
- UI panel hành động cho từng loại ô, trấn thủ token.

## M3 — Battle engine 3v3 & gặp mặt ✅ (2026-12-19)
- Khóa 3 slot, 12s sắp xếp bí mật (public chỉ "đã khóa"), lật đồng thời, slot rỗng, hòa, defender giữ lãnh địa.
- PvE Yêu quái (2/3/4, +80). (Boss 7 đã làm xong sớm — xem PROJECT_STATE; M3 chỉ cần dùng chung engine battle cho PvP/lãnh địa.)
- Tuyên chiến lãnh địa: +2 hệ vùng cả 2 bên, thắng → tiếp quản 100 (reset cấp 1, trả garrison), thua → 2× phí.
- Gặp mặt cùng ô: bỏ qua / thách đấu / giao dịch (2 bên xác nhận, atomic, timeout hủy); Giải trí từ chối, Tranh bá rút lui 30; PvP +100 & +1 VP, cap cặp/vòng, tối đa 1 battle/lượt.
- Trạng thái nghỉ sau thua. Overlay battle 3 vs 3 ≤3s, skip, reduced-motion.

## M4 — Kỹ năng 45 thẻ (registry typed) — ✅ XONG 2026-12-19 (xem PROJECT_STATE; còn test engine cho map/hậu chiến ở M6)
- Nguồn: `SHIKIGAMI_SKILLS.md` (pipeline 3v3 + stage bản đồ). Triển khai sau M2/M3.
- Handler cho toàn bộ effectKey: preview/reorder, phong ấn đồng thời, bảo hộ, cường hóa, suy yếu, giải trừ, preliminary/final compare, hậu chiến, kỹ năng map (xúc xắc, giảm giá, rút thẻ, kinh tế) với cooldown.
- Test case bắt buộc trong CLAUDE.md §12 (Bát Nhã vs Diêm Ma, Tỳ Mộc, Trậm, Bất Tri Hỏa…).

## M5 — Quản lý thẻ & import ảnh — ✅ XONG 2026-12-19 (pawn art chưa có)
- Trang admin local: tìm/lọc, preview, sửa metadata, upload PNG/WebP/JPEG ≤5MB ≤2048px (magic bytes, chống path traversal, chặn SVG), restore placeholder, manifest `assetId/imageUrl`.
- Import/export JSON/CSV có validate + diff + confirm; import ảnh pawn Âm Dương Sư.
- Khóa chỉnh config giữa trận.

## M6 — Hoàn thiện & QA — ✅ XONG 2026-12-19 (bot/demo offline chưa làm)
- Test 6 người qua script + nhiều trình duyệt, chơi trọn trận, đo overflow 1440/1024/390.
- Âm thanh nguyên bản (bật/tắt), a11y, tối ưu ảnh, hướng dẫn deploy HTTPS.
- ✅ Bot/pass khi disconnect, demo offline với bot (xong 2026-12-19, xem PROJECT_STATE M7).
