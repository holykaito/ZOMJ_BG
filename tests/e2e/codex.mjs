// E2E Đồ giám: mở từ trang chủ, phòng chờ và trong trận; đủ mọi thẻ/sự kiện/Boss/lãnh địa, lọc, tìm, không tràn ở 3 cỡ màn hình.
// Chạy: npm run build && npm run test:e2e:codex
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { BOSS_CONFIG, CARD_DEFINITIONS, EVENT_CONFIG, REGIONS } from '../../packages/game-core/src/index.ts';

const OUT = process.env.CODEX_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.CODEX_SCALE ?? 1) });
await ctx.addInitScript(() => { localStorage.setItem('zomj.fx', 'normal'); localStorage.setItem('zomj.live', 'full'); });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
p.on('response', (r) => r.status() === 404 && errors.push(`404 ${r.url()}`));
const dlg = p.getByRole('dialog', { name: 'Đồ giám' });
const opener = p.getByRole('button', { name: 'Đồ giám', exact: true });
const tab = (n) => dlg.getByRole('tab', { name: new RegExp(`^${n}`) }).click();
const items = () => dlg.locator('.cx-grid > button, .cx-grid > article').count();
const shot = async (n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/codex-${n}.png` }); };
const TABS = [['Thức thần', CARD_DEFINITIONS.length, 'cards'], ['Sự kiện', EVENT_CONFIG.events.length, 'events'], ['Boss', BOSS_CONFIG.bosses.length, 'bosses'], ['Lãnh địa', REGIONS.length, 'regions']];
try {
  await p.goto(BASE);
  await shot('home');
  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await opener.click();
    for (const [name, n, key] of TABS) {
      await tab(name);
      assert((await items()) === n, `${name}: hiện ${await items()}/${n}`);
      const over = await dlg.evaluate((d) => [d, ...d.querySelectorAll('.col-head, .col-tabs, .col-main, .cx-grid, .cx-side, .cx-event, .cx-table')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className} ${e.scrollWidth}>${e.clientWidth}`));
      assert(!over.length, `${name} ${w}px tràn ngang: ${over}`);
      await shot(`${w}-${key}`);
      await dlg.locator('.cx-grid > button').nth(1).click();
      const side = dlg.locator('.cx-side');
      await side.waitFor();
      const so = await side.evaluate((e) => e.scrollWidth - e.clientWidth);
      assert(so <= 1, `${name} ${w}px: khung chi tiết tràn ${so}px`);
      if (w === 390) {
        await shot(`${w}-${key}-detail`);
        await dlg.getByRole('button', { name: 'Danh sách' }).click();
        assert(!(await side.isVisible()), 'Chưa quay lại danh sách');
      }
    }
    await dlg.getByRole('button', { name: 'Đóng Đồ giám' }).click();
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  // Từng thẻ, Boss, lãnh địa đều mở được chi tiết, đúng tên và mô tả
  await opener.click();
  for (const [list, name, text] of [[CARD_DEFINITIONS, 'Thức thần', (d) => [d.displayName, d.effectText]], [BOSS_CONFIG.bosses, 'Boss', (b) => [b.name, b.description]], [EVENT_CONFIG.events, 'Sự kiện', (e) => [e.name, e.description]], [REGIONS, 'Lãnh địa', (r) => [r.name, r.element]]]) {
    await tab(name);
    const seen = await dlg.evaluate(async (d) => {
      const out = [];
      for (const b of d.querySelectorAll('.cx-grid > button')) { b.click(); await new Promise((r) => setTimeout(r, 20)); out.push(d.querySelector('.cx-side').textContent); }
      return out;
    });
    for (const d of list) assert(seen.some((s) => text(d).every((t) => s.includes(t))), `Thiếu chi tiết: ${text(d)[0]}`);
  }
  // Lọc + tìm không dấu + nhảy từ lãnh địa sang thẻ
  await tab('Thức thần');
  await dlg.getByRole('button', { name: 'SSR', exact: true }).click();
  await dlg.getByRole('button', { name: 'Hỏa', exact: true }).click();
  assert((await items()) === CARD_DEFINITIONS.filter((d) => d.rarity === 'SSR' && d.elements.includes('Hỏa')).length, 'Lọc SSR + Hỏa sai');
  await tab('Thức thần');
  await dlg.getByLabel('Tìm trong Đồ giám').fill('khoi loi su');
  assert((await dlg.locator('.cx-side h3').textContent()) === 'Khôi Lỗi Sư', 'Tìm không dấu sai');
  await dlg.getByLabel('Tìm trong Đồ giám').fill('zzzz');
  await dlg.getByText('Không tìm thấy mục nào.').waitFor();
  await tab('Sự kiện');
  await dlg.getByRole('button', { name: 'Bất lợi', exact: true }).click();
  assert((await items()) === EVENT_CONFIG.events.filter((e) => e.category === 'NEGATIVE').length, 'Lọc sự kiện sai');
  await tab('Lãnh địa');
  await dlg.locator('.cx-fit button').first().click();
  await dlg.locator('.cx-card').waitFor();
  await p.keyboard.press('Escape');
  assert((await dlg.count()) === 0, 'Esc không đóng');

  // Phòng chờ và trong trận
  await p.getByLabel('Tên người chơi').fill('An');
  await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
  await p.locator('.room-code').waitFor();
  await shot('lobby');
  await opener.click();
  await dlg.getByRole('button', { name: 'Đóng Đồ giám' }).click();
  await p.getByRole('button', { name: /bot/i }).first().click();
  await p.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await p.locator('.board').waitFor({ timeout: 40000 });
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await opener.scrollIntoViewIfNeeded();
    await shot(`game-${w}`);
    await opener.click();
    assert((await items()) === CARD_DEFINITIONS.length, 'Trong trận thiếu thẻ');
    await dlg.getByRole('button', { name: 'Đóng Đồ giám' }).click();
  }
  assert(!errors.length, errors.join('\n'));
  console.log('E2E Đồ giám PASS');
} catch (e) {
  await p.screenshot({ path: `${OUT}/codex-fail.png` });
  console.error('FAIL', e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 500);
}
