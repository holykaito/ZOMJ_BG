# Hướng dẫn tài sản mỹ thuật

## Asset có sẵn (không cần internet)

- `assets/references/board-ui-reference.webp`: mockup thị giác để tham khảo bố cục và không khí. Không dùng làm ảnh nền duy nhất, không copy nguyên hình chữ tiếng Anh; triển khai tiếng Việt và đủ 28 ô đúng config. Số ô, text, dữ liệu, orientation của mockup không phải luật.
- `assets/references/atlas-a.webp` và `atlas-b.webp`: hai concept sheet do ImageGen tạo mới cho dự án, mỗi sheet 3 cột × 2 hàng. Không lấy từ game thương mại.
- `assets/regions/*.webp`: 11 ảnh lãnh địa đã được tách từ atlas và 1 ảnh đường trung tính. 506 × 506 px, bỏ lề panel, có thể dùng ngay làm nền khu nội thất/thumbnail. Đây là art concept/MVP, không phải tile seamless hay bản đồ diorama 3D thật; nên dùng mask/viền/đường mòn để ghép 4 vùng. Khi cần 4K hoặc phối cảnh isometric đồng nhất hơn, thay ảnh theo cùng id.
- `assets/placeholders/shikigami.svg`: silhouette trung tính của thức thần (không nhân vật game hiện hữu).
- `assets/pawns/<id>.webp`: quân cờ 6 nhân vật Âm Dương Sư (256px, nền trong suốt). `assets/placeholders/pawn.svg` chỉ còn dùng cho ô dự phòng người 7–8. Thay ảnh qua `/admin` (mục Quân cờ nhân vật).
- `data/regions.json`: ánh xạ chính xác id → đường dẫn ảnh, màu, tên, hệ, mô tả. Panel index 0-based trái sang phải, trên xuống dưới.

| Ảnh | Vùng | Hệ |
|---|---|---|
| binh-an-kinh.webp | Bình An Kinh | Bách Tướng |
| dai-giang-son.webp | Đại Giang Sơn | Hỏa |
| hac-da-son.webp | Hắc Dạ Sơn | Phong |
| song-hoang-xuyen.webp | Sông Hoang Xuyên | Thủy |
| that-giac-son.webp | Thất Giác Sơn | Mộc |
| phung-ma-chi-nguyen.webp | Phùng Ma Chi Nguyên | Thổ |
| nhat-luan-thanh.webp | Nhật Luân Thành | Kim |
| linh-loc-son.webp | Linh Lộc Sơn | Lôi |
| tuyet-vuc.webp | Tuyết Vực | Hàn |
| minh-phu.webp | Minh Phủ | Ám |
| cao-thien-nguyen.webp | Cao Thiên Nguyên | Quang |
| neutral-road.webp | Trung tính, đường đá | — |

## Tích hợp

Copy assets vào public/assets hoặc import bundler theo cấu trúc dự án; resolve imagePath tương đối thành URL chính xác. Dùng object-fit cover, tránh kéo méo. Mỗi trận 4 ảnh khu vực và 4 ô tương ứng; không ghép tất cả 11 một lúc. Nền có thể dùng neutral-road, không lặp họa tiết cần đọc. Tên, cờ owner, level, trấn thủ là lớp UI riêng. Ảnh region phải thay được qua manifest, không gắn với luật. Asset không tồn tại -> placeholder.

## Import ảnh nhân vật sau này

File ảnh portrait PNG/WebP/JPG 3:4, default 768 × 1024 hoặc 1024 × 1365; <=5MB, không có chữ để UI render tên, rarity và skill. Tên file theo id trong shikigami.seed.json hoặc map bằng admin, ví dụ `dao-hoa-yeu.webp`. Chỉ dùng hình do chủ dự án tạo, sở hữu hoặc có quyền sử dụng. Pawn ưu tiên alpha PNG/WebP 256×256 hoặc 256×320; nếu hình nền không alpha thì wrap token và crop.

## Giới hạn hình ảnh

Concept art do built-in ImageGen tạo từ mô tả nguyên bản về Nhật Bản cổ, sau đó atlas được cắt panel và nén WebP. Chưa gen 45 ảnh nhân vật theo yêu cầu; placeholder có sẵn. Không sử dụng làm tài sản nhân vật của Onmyoji, không dùng ảnh giao diện mockup làm board thật. File IMAGE_PROMPTS.json lưu prompt để tái tạo/mở rộng.

## Asset UI (sprite sheet) – M9
Nguồn: `assets/source/*.png`. Cắt lại: `python3 scripts/cut_assets.py`. Ánh xạ theo ID: `apps/client/src/assets/registry.tsx`. Ô chức năng/lãnh địa 256px, icon hệ/UI 128px (WebP, nền trong suốt). Thay asset: ghi đè file cùng tên trong `assets/ui/...` (hoặc cắt lại từ sheet mới). Ảnh phong cảnh lớn giữa bàn cờ vẫn là `assets/regions/*.webp`.
