// E2E M8: giành nhân vật (first-come, độc nhất), quân cờ ảnh nhân vật, màu người chơi. Server phải chạy với giai đoạn chọn bật (không đặt PICK_SECONDS=0).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const step = (s) => console.log('•', s);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  const mk = async (viewport, mobile) => {
    const p = await (await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })).newPage();
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(40[0-9])/.test(m.text()) && errors.push(`console: ${m.text()}`));
    return p;
  };
  const A = await mk({ width: 1440, height: 900 });
  const B = await mk({ width: 390, height: 844 }, true);
  await A.goto(BASE);
  await A.getByLabel('Tên người chơi').fill('Chủ');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${code}`);
  await B.getByLabel('Tên người chơi').fill('Khách');
  await B.getByRole('button', { name: 'Vào phòng' }).click();
  await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  const grid = (p) => p.getByRole('region', { name: 'Chọn nhân vật' });
  await grid(A).waitFor();
  await grid(B).waitFor();
  if ((await A.locator('.pick-char').count()) !== 6) throw new Error('Phải có 6 nhân vật');
  if ((await overflow(B)) > 1) throw new Error('Màn chọn nhân vật tràn ngang ở 390px');
  await A.screenshot({ path: OUT + 'm8-pick-1440.png' });
  await B.screenshot({ path: OUT + 'm8-pick-390.png' });
  step('Cả hai thấy màn chọn 6 nhân vật, không tràn ngang');

  await A.getByRole('button', { name: /^Seimei, màu Xanh lam/ }).click();
  // B thấy Seimei bị khóa và ghi tên người chọn
  const seiB = B.getByRole('button', { name: /^Seimei, màu Xanh lam, đã chọn bởi Chủ/ });
  await seiB.waitFor();
  if (!(await seiB.isDisabled())) throw new Error('Nhân vật đã bị chọn phải bị khóa');
  step('Nhân vật đã giành bị khóa phía người kia (first come, first served)');
  await B.getByRole('button', { name: /^Kagura, màu Hồng/ }).click();

  await A.locator('.board').waitFor();
  await B.locator('.board').waitFor();
  // Ảnh quân cờ + màu
  const info = await A.evaluate(() => [...document.querySelectorAll('.score-list li')].map((li) => ({
    name: li.querySelector('.p-name')?.textContent?.trim(),
    img: li.querySelector('.seat-av img')?.getAttribute('src'),
    color: getComputedStyle(li.querySelector('.seat-av')).borderTopColor,
  })));
  const chu = info.find((x) => x.name?.startsWith('Chủ'));
  const khach = info.find((x) => x.name?.startsWith('Khách'));
  if (!chu?.img?.includes('cau-be-soi') || chu.color !== 'rgb(62, 142, 208)') throw new Error('Chủ phải là Cậu Bé Và Sói/xanh lam: ' + JSON.stringify(chu));
  if (!khach?.img?.includes('meo-vang') || khach.color !== 'rgb(232, 192, 48)') throw new Error('Khách phải là Mèo Vàng/vàng: ' + JSON.stringify(khach));
  const loaded = await A.locator('.pawn img.pawn-img').first().evaluate((i) => i.complete && i.naturalWidth > 0);
  if (!loaded) throw new Error('Ảnh quân cờ trên bàn không tải được');
  const pawnColors = await A.locator('.pawn').evaluateAll((els) => els.map((e) => getComputedStyle(e).getPropertyValue('--seat').trim()));
  if (!pawnColors.includes('#3e8ed0') || !pawnColors.includes('#e8c030')) throw new Error('Màu quân cờ sai: ' + pawnColors);
  step('Quân cờ dùng ảnh nhân vật và màu đúng (xanh lam / hồng)');
  for (const p of [A, B]) if ((await overflow(p)) > 1) throw new Error('Tràn ngang trong ván');
  await A.screenshot({ path: OUT + 'm8-game-1440.png' });
  await B.screenshot({ path: OUT + 'm8-game-390.png' });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('E2E M8 PASS');
} catch (e) {
  console.error('E2E M8 FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
