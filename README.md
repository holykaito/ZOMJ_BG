# Bách Quỷ Kỳ Trận (ZOMJ BG)

Web board game trực tuyến theo lượt, 2–8 người, giao diện tiếng Việt. Server authoritative (Node.js + Socket.IO), client React + Vite, engine luật dùng chung (TypeScript + Zod).

> Trạng thái: **M1–M6 hoàn thành** — game đầy đủ (board, 7 Boss, 25 sự kiện, PvP 3v3, 45 kỹ năng, trang quản lý thẻ `/admin`, âm thanh bật/tắt). Triển khai: `docs/DEPLOY.md`. Xem `PROJECT_STATE.md` và `ROADMAP.md`.

## Yêu cầu

- Node.js **22.13+** (khuyến nghị 24 LTS) — dùng `node:sqlite` có sẵn, không cần build native.
- Windows / macOS / Linux, lệnh npm tiêu chuẩn.

## Lấy code

```bash
git clone https://github.com/holykaito/ZOMJ_BG.git
cd ZOMJ_BG
```

Cập nhật bản mới: `git pull`. Sau khi pull có thay đổi code, xóa `apps\client\dist` (hoặc chạy `npm run build`) để `start.bat` build lại.

## Chạy nhanh (Windows)

Nhấp đúp `start.bat` (tự `npm install`, build, rồi chạy). Mở http://localhost:3001.

## Lệnh

```bash
npm install          # cài đặt
npm run dev          # dev: server :3001 + Vite :5173 (mở http://localhost:5173)
npm run test         # unit + integration (Vitest, Socket.IO thật)
npm run build        # typecheck + build client + bundle server
npm run start        # chạy bản build: http://localhost:3001
npm run test:e2e     # smoke 2 trình duyệt (cần server đang chạy; xem bên dưới)
```

Cấu hình qua biến môi trường (xem `.env.example`): `PORT`, `HOST`, `DB_PATH`, `LOBBY_RECONNECT_GRACE_SECONDS`.

### Smoke test 2 trình duyệt

```bash
npm run build && npm run start          # cửa sổ 1
# cửa sổ 2 (dùng Chrome/Edge có sẵn, hoặc `npx playwright install chromium`)
set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
set E2E_URL=http://localhost:3001
npm run test:e2e
```

Ảnh chụp lưu ở `tests/e2e/output/`.

## Chơi với bạn cùng mạng LAN

Server bind `0.0.0.0`; log khởi động in địa chỉ LAN (vd. `http://192.168.1.10:3001`). Bạn bè mở địa chỉ đó. Windows có thể hỏi mở firewall cho Node.js — chọn **Private network**, hoặc mở cổng TCP 3001.

## Chơi qua Internet

Khuyến nghị deploy lên **Cloudflare Workers** (thư mục `cloudflare/`, gói Free chạy 24/7). Hoặc chạy server Node sau reverse proxy HTTPS. Hướng dẫn từng bước: [`docs/DEPLOY.md`](docs/DEPLOY.md) (mục 6 cho Cloudflare).

## Cấu trúc

```
packages/game-core/src   engine luật thuần (types, config, board, rng, engine, view, protocol)
apps/server/src          Express + Socket.IO (rooms, sockets, storage SQLite, security)
apps/client/src          React UI (features/home|lobby|game, board, components, net, styles)
data/                    rules.json, regions.json, shikigami.seed.json (luật & seed)
assets/                  ảnh vùng, placeholder, reference
tests/                   unit, integration, e2e
cloudflare/              bản Cloudflare Workers + Durable Objects
```

Chi tiết kiến trúc: `ARCHITECTURE.md`. Đặc tả gốc: `CLAUDE.md`, `ASSET_GUIDE.md`, `docs/HANDOFF_README.md`.

## Bản quyền tài sản

Ảnh vùng là concept art nguyên bản của dự án. Thức thần và Âm Dương Sư hiện dùng placeholder trung tính; chỉ import ảnh do chủ dự án sở hữu hoặc có quyền sử dụng.
