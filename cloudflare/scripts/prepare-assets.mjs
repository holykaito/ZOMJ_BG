// Gom giao diện đã build (apps/client/dist) + ảnh game (assets/, bỏ ảnh nguồn lớn) vào cloudflare/public.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = resolve(here, '../public');
const dist = resolve(root, 'apps/client/dist');
if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('Chưa build giao diện: chạy `npm run build -w @zomj/client` ở thư mục gốc trước.');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
const SKIP = new Set(['source', 'references']); // ảnh gốc để cắt sprite, client không dùng
cpSync(resolve(root, 'assets'), resolve(out, 'assets'), {
  recursive: true,
  filter: (src) => !SKIP.has(src.slice(resolve(root, 'assets').length + 1).split(/[\\/]/)[0]),
});
console.log('[zomj] Đã chuẩn bị', out);
