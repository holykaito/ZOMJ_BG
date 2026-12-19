// E2E M5: trang /admin — lọc, sửa tên, tải ảnh hợp lệ, từ chối SVG, khôi phục placeholder, import diff; kiểm tra bố cục 1440/1024/390.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
// PNG thật 8x8 để ảnh hiển thị được.
function png8() {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(8 * (1 + 24), 0x80); for (let y = 0; y < 8; y++) raw[y * 25] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
writeFileSync(OUT + 'ok.png', png8());
writeFileSync(OUT + 'bad.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><script>alert(1)</script></svg>');
writeFileSync(OUT + 'fake.png', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'.padEnd(64, ' '));

const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const step = (s) => console.log('•', s);
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(`${BASE}/admin`);
  await page.getByRole('list', { name: 'Danh sách thẻ' }).waitFor();
  const total = await page.getByRole('list', { name: 'Danh sách thẻ' }).locator('.admin-row').count();
  if (total !== 45) throw new Error(`Mong 45 thẻ, có ${total}`);
  step('Danh sách 45 thẻ');
  await page.getByLabel('Tìm tên hoặc id').fill('dao-hoa');
  if ((await page.getByRole('list', { name: 'Danh sách thẻ' }).locator('.admin-row').count()) !== 1) throw new Error('Lọc theo id sai');
  await page.locator('.admin-row').first().click();
  step('Lọc + chọn thẻ');
  const ed = page.getByRole('region', { name: /^Sửa / });
  await ed.getByLabel('Tên').fill('Đào Hoa Yêu (thử)');
  await ed.getByRole('button', { name: 'Lưu' }).click();
  await page.getByRole('status').filter({ hasText: 'Đã lưu' }).waitFor();
  step('Lưu metadata');
  const up = ed.locator('input[type=file]').first();
  await up.setInputFiles(OUT + 'fake.png');
  await page.getByRole('status').filter({ hasText: /Chỉ chấp nhận/ }).waitFor();
  step('Từ chối ảnh giả (SVG đội lốt .png)');
  await page.getByRole('region', { name: /^Sửa / }).locator('input[type=file]').first().setInputFiles(OUT + 'ok.png');
  await page.getByRole('status').filter({ hasText: 'Đã tải ảnh' }).waitFor();
  const src = await page.locator('.admin-row img').first().getAttribute('src');
  if (!/^\/card-art\/dao-hoa-yeu-[0-9a-f]{8}\.png$/.test(src ?? '')) throw new Error(`imageUrl lạ: ${src}`);
  const loaded = await page.locator('.admin-row img').first().evaluate((i) => i.complete && i.naturalWidth === 8);
  if (!loaded) throw new Error('Ảnh tải lên không hiển thị');
  step('Tải ảnh hợp lệ hiển thị (không dùng base64)');
  await page.screenshot({ path: OUT + 'm5-admin-1440.png' });
  await page.getByRole('button', { name: 'Khôi phục placeholder' }).click();
  await page.getByRole('status').filter({ hasText: 'Đã khôi phục' }).waitFor();
  step('Khôi phục placeholder');
  // Import: diff + xác nhận
  const imp = page.getByRole('region', { name: 'Import thẻ' });
  await imp.getByLabel('Nội dung import').fill(JSON.stringify([{ id: 'dao-hoa-yeu', displayName: 'Đào Hoa Yêu' }, { id: 'dao-hoa-yeu', displayName: 'Trùng' }, { id: 'khong-co' }]));
  await imp.getByRole('button', { name: 'Xem diff' }).click();
  await imp.getByText(/id trùng trong file/).waitFor();
  await imp.getByText(/id không tồn tại/).waitFor();
  step('Import: diff + từ chối id trùng/lạ');
  await imp.getByRole('button', { name: 'Xác nhận áp dụng' }).click();
  await page.getByRole('status').filter({ hasText: 'Đã áp dụng' }).waitFor();
  step('Import xác nhận');
  // Client game thấy tên/ảnh mới? (overrides công khai)
  const ov = await page.evaluate(() => fetch('/api/cards/overrides').then((r) => r.json()));
  if (ov['dao-hoa-yeu']?.displayName !== 'Đào Hoa Yêu') throw new Error('Override không khớp sau import');
  // Bố cục
  for (const w of [1024, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(150);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (over) throw new Error(`Tràn ngang ở ${w}px`);
    await page.screenshot({ path: OUT + `m5-admin-${w}.png` });
  }
  step('Không tràn ngang 1024/390');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('E2E M5 PASS');
} catch (e) {
  console.error('E2E M5 FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
