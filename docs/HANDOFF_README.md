# Bách Quỷ Kỳ Trận — Claude handoff

Giải nén toàn bộ thư mục, mở thư mục bằng Claude Code. Đọc `CLAUDE.md` trước, sau đó data và `ASSET_GUIDE.md`. Yêu cầu Claude triển khai MVP end-to-end theo từng milestone, không tạo mockup tĩnh. Đây là bộ đặc tả, data seed và assets, chưa phải source code game chạy được.

- CLAUDE.md: luật, UI, kiến trúc, luồng server, import ảnh, test.
- data/rules.json: tham số chơi thử.
- data/shikigami.seed.json: 45 thức thần theo danh sách người dùng (chiến lực & hiệu ứng đề xuất).
- data/regions.json: 11 lãnh địa, hệ, màu, asset.
- assets/regions: 11 ảnh lãnh địa + 1 nền trung tính.
- assets/references: atlas gốc và ảnh ý tưởng UI.
- assets/placeholders: 2 hình tạm.
- ASSET_GUIDE.md + IMAGE_PROMPTS.json: tích hợp/mở rộng art.

Lời nhắn cho Claude Code: "Đọc toàn bộ CLAUDE.md, data và ASSET_GUIDE.md. Khởi tạo/hoàn thiện repo, ưu tiên multiplayer thật, board 28 ô, 4 vùng ngẫu nhiên, giao tranh 3v3 và import ảnh. Chạy test thực tế, báo rõ những phần chưa xong. Không tự thêm tương khắc hệ hay cơ chế RPG."
