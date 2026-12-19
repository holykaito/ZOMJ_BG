# Triển khai (HTTPS, nhiều người chơi qua internet)

Có hai cách chạy: **Cloudflare Workers** (mục 6, chạy 24/7 miễn phí, không cần máy riêng) hoặc **server Node** (mục 1–5, `start.bat`). Server Node là 1 tiến trình Node.js (Express + Socket.IO + WebSocket `/ws`, SQLite `node:sqlite`), phục vụ luôn client build sẵn. **Chạy 1 bản duy nhất** (trạng thái phòng nằm trong bộ nhớ, snapshot SQLite chỉ để khôi phục sau restart) — không scale ngang.

## 1. Build & chạy
```bash
npm ci && npm run build
PORT=3001 HOST=127.0.0.1 DB_PATH=/var/lib/zomj/zomj.sqlite npm start
```
Biến môi trường: `PORT`, `HOST`, `DB_PATH` (thư mục chứa `card-art/` nằm cạnh file này), `LOBBY_RECONNECT_GRACE_SECONDS`, `ADMIN_TOKEN` (tùy chọn, xem mục 4). **Không** đặt `E2E_START_KEYS` ở môi trường thật.

Chạy như service (systemd): `ExecStart=/usr/bin/node apps/server/dist/server.js`, `Restart=always`, `WorkingDirectory=<repo>`.

## 2. HTTPS qua reverse proxy
Caddy (tự cấp chứng chỉ):
```
game.example.com {
  reverse_proxy 127.0.0.1:3001
}
```
nginx (cần nâng cấp WebSocket):
```
location / {
  proxy_pass http://127.0.0.1:3001;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_read_timeout 3600s;
}
client_max_body_size 6m;
```
Giữ `HOST=127.0.0.1` để chỉ proxy truy cập được. Trang `/admin` chỉ nhận kết nối loopback; qua proxy mọi request đến từ 127.0.0.1 nên **chặn `/admin` và `/api/admin` ở proxy** (hoặc đặt `ADMIN_TOKEN` và chỉ cho IP của bạn):
```
location ~ ^/(admin|api/admin) { allow <IP-của-bạn>; deny all; proxy_pass http://127.0.0.1:3001; ... }
```

## 3. Sao lưu / cập nhật
- Sao lưu thư mục chứa `DB_PATH` (gồm `zomj.sqlite` và `card-art/` với ảnh + `manifest.json`).
- Cập nhật: dừng service → `git pull`/copy mã → `npm ci && npm run build` → khởi động. Snapshot không tương thích schema mới sẽ bị bỏ qua (các phòng đang chơi mất; làm khi không có trận).
- Đừng xóa/đổi `.sqlite` khi server đang chạy.

## 4. Bảo mật
Server authoritative; client chỉ gửi ý định. Có rate limit socket, giới hạn payload 64KB, upload ảnh 5MB kiểm magic bytes, `X-Content-Type-Options: nosniff`, `/card-art` với CSP `default-src 'none'`. Chưa có tài khoản: phiên phòng dùng token ngẫu nhiên (lưu localStorage). Đặt proxy giới hạn tốc độ theo IP nếu mở công khai.

## 5. Kiểm tra sau triển khai
`GET /api/health` → `{"ok":true}`; mở 2 trình duyệt, tạo/vào phòng, chơi vài lượt, refresh một bên (vẫn giữ trận).

## 6. Cloudflare Workers (khuyến nghị để chạy 24/7, không cần máy riêng)

Bản Cloudflare nằm trong thư mục `cloudflare/`. Nó dùng **nguyên** game-core, RoomManager và bot của bản Node; chỉ thay lớp mạng:

| Phần | Bản Node (`start.bat`) | Bản Cloudflare |
|---|---|---|
| Giao diện | Express phục vụ `apps/client/dist` | Static assets của Worker (miễn phí, không tính request) |
| Phòng chơi | Bộ nhớ tiến trình + snapshot `var/zomj.sqlite` | Mỗi phòng = 1 Durable Object `GameRoom` (SQLite riêng của phòng) |
| Kết nối | Socket.IO + WebSocket thuần `/ws/<mã>` | WebSocket `/ws/<mã>` (Hibernation API) |
| Vào phòng | `POST /api/rooms/{create,join,demo}` | như bên trái (Worker chọn Durable Object theo mã) |
| Hết giờ lượt / bot | setTimeout | setTimeout + Alarm dự phòng (khi object bị dời/ngủ) |
| Admin thẻ `/admin` | chỉ localhost (hoặc `ADMIN_TOKEN`) | **bắt buộc** `ADMIN_TOKEN`; ảnh lưu trong Durable Object `AdminStore` |

Client giờ dùng một giao thức chung (HTTP để vào phòng + WebSocket `/ws/<mã>`), nên **cùng một bản build** chạy được trên cả hai.

### Giới hạn gói Free (kiểm tra 12/2026 — [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/))
- Workers: 100.000 request/ngày (tải giao diện/ảnh tĩnh **không** tính). Reset 7:00 sáng giờ Việt Nam (00:00 UTC).
- Durable Objects (chỉ loại SQLite trên gói Free — đã dùng đúng loại này): 100.000 request/ngày (tin nhắn WebSocket gửi lên tính 20 tin = 1 request; tin server gửi xuống miễn phí), 13.000 GB-s/ngày (≈ 28 giờ phòng hoạt động/ngày), 5 triệu dòng đọc + **100.000 dòng ghi/ngày**, 5 GB dữ liệu.
- Ước tính: một ván 8 người ≈ 500–1.000 lần lưu (1 dòng/lần) → khoảng 100 ván/ngày vẫn trong gói Free. Mỗi hành động tốn ~1 ms CPU (đo trên ván 8 người).
- Vượt giới hạn trong ngày: request bị lỗi tới khi reset, **không** bị tính tiền (gói Free không có trả thêm).
- Phòng không hoạt động 24 giờ (và không ai kết nối) tự xóa để giải phóng dung lượng.

### Các bước deploy lần đầu (Windows hoặc máy nào có Node 22.13+)
1. Tạo tài khoản miễn phí tại https://dash.cloudflare.com/sign-up (không cần thẻ).
2. Mở terminal ở thư mục game, cài thư viện:
   ```
   npm install
   cd cloudflare
   npm install
   ```
3. Đăng nhập Cloudflare (mở trình duyệt để bấm Allow):
   ```
   npx wrangler login
   ```
   Lần đầu Cloudflare có thể yêu cầu chọn tên miền con `*.workers.dev` cho tài khoản (Dashboard → Workers & Pages).
4. Deploy (tự build giao diện + gom ảnh + upload):
   ```
   npm run deploy
   ```
   Cuối lệnh in ra địa chỉ dạng `https://zomj-bg.<tên-của-bạn>.workers.dev`. Mở địa chỉ đó là chơi được.
5. Đặt mật khẩu trang quản lý thẻ (tùy chọn, không đặt thì `/admin` bị tắt trên mạng):
   ```
   npx wrangler secret put ADMIN_TOKEN
   ```
   (nhập một chuỗi dài, bí mật). Có hiệu lực ngay, không cần deploy lại.
6. Kiểm tra: mở `https://…/api/health` → `{"ok":true,"runtime":"cloudflare"}`; mở game trên điện thoại (4G), tạo phòng, thêm bot, chơi vài lượt, F5 để thử kết nối lại.

### Cập nhật bản mới
Chép mã mới vào → trong `cloudflare/`: `npm run deploy`. Phòng đang chơi được giữ (dữ liệu nằm trong Durable Object); nếu bản mới đổi cấu trúc dữ liệu ván, phòng cũ không tương thích sẽ bị bỏ.

### Gắn tên miền riêng (tùy chọn)
1. Tên miền phải được quản lý DNS bởi Cloudflare (Dashboard → Add a domain, đổi nameserver ở nhà cung cấp tên miền).
2. Dashboard → Workers & Pages → `zomj-bg` → Settings → Domains & Routes → **Add → Custom domain** → nhập ví dụ `game.tenmiencuaban.com`. Cloudflare tự tạo DNS + chứng chỉ HTTPS.
   (Hoặc thêm vào `cloudflare/wrangler.jsonc`: `"routes": [{ "pattern": "game.tenmiencuaban.com", "custom_domain": true }]` rồi `npm run deploy`.)
3. Muốn tắt địa chỉ `workers.dev`: thêm `"workers_dev": false` vào `wrangler.jsonc`.

### Trang quản lý thẻ trên Cloudflare
Mở `https://…/admin`, nhập mã ở ô "Mã quản trị" (đúng chuỗi đã đặt ở bước 5) → bấm "Dùng mã". Ảnh upload lưu trong Durable Object `AdminStore` (tối đa 5 MB/ảnh). Khác bản Node: không khóa chỉnh sửa khi đang có trận (chỉ đổi tên/mô tả/ảnh, không đổi luật). Muốn bảo vệ thêm có thể bật Cloudflare Access cho đường dẫn `/admin*` và `/api/admin*`.

### Chạy thử bản Cloudflare trên máy (không cần tài khoản)
Trong `cloudflare/`: `npm run dev` → mở http://localhost:8787. Biến môi trường khi chạy thử đặt trong `cloudflare/.dev.vars` (ví dụ `ADMIN_TOKEN=abc`). Dữ liệu thử nằm trong `cloudflare/.wrangler/` (xóa thư mục này để làm lại từ đầu).

### Xem log / sự cố
- `npx wrangler tail` (trong `cloudflare/`) xem log trực tiếp; hoặc Dashboard → Workers & Pages → `zomj-bg` → Logs.
- Lỗi 1027 hoặc "Exceeded … daily limit": đã hết quota ngày của gói Free, chờ 7:00 sáng hôm sau.

## 7. Cách khác: Cloudflare Tunnel từ máy chạy Node (PC/VPS)
Không cần deploy: chạy `start.bat` (hoặc `PORT=3001 ADMIN_TOKEN=<bí-mật> npm start`), rồi `cloudflared tunnel --url http://localhost:3001` để có ngay địa chỉ `https://xxxx.trycloudflare.com` (đổi mỗi lần chạy). Tunnel cố định:
- `cloudflared tunnel login` → `cloudflared tunnel create zomj` → `cloudflared tunnel route dns zomj game.tenmiencuaban.com`
- `config.yml`: `tunnel: zomj` / `credentials-file: <đường dẫn json>` / `ingress: - hostname: game.tenmiencuaban.com  service: http://localhost:3001` / `- service: http_status:404`
- `cloudflared tunnel run zomj` (hoặc `cloudflared service install`).
Máy phải luôn bật khi chơi. Trang `/admin`: request qua tunnel bị coi là từ xa và bị chặn trừ khi có `ADMIN_TOKEN` (nhập ở ô "Mã quản trị" trên trang).
