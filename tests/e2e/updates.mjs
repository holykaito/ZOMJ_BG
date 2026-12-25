// E2E Thông tin cập nhật: nút trên header trong trận mở đủ danh sách, không tràn ở 3 cỡ màn hình.
// Chạy: npm run build && npm run test:e2e:updates
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { UPDATES } from '../../apps/client/src/features/updates/changelog.ts';

const OUT = process.env.UPDATES_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium' });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.UPDATES_SCALE ?? 1) });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
p.on('response', (r) => r.status() === 404 && errors.push(`404 ${r.url()}`));
const dlg = p.getByRole('dialog', { name: 'Thông tin cập nhật' });
const opener = p.locator('.game-head').getByRole('button', { name: 'Thông tin cập nhật' });
try {
  await p.goto(`http://127.0.0.1:${app.http.address().port}`);
  await p.getByLabel('Tên người chơi').fill('An');
  await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
  await p.locator('.room-code').waitFor();
  await p.getByRole('button', { name: /bot/i }).first().click();
  await p.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await p.locator('.board').waitFor({ timeout: 40000 });
  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(500);
    const head = await p.locator('.game-head').evaluate((e) => ({ over: e.scrollWidth - e.clientWidth, right: Math.max(...[...e.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right)) }));
    assert(head.over <= 1 && head.right <= w, `Header tràn ở ${w}px: ${JSON.stringify(head)}`);
    await p.screenshot({ path: `${OUT}/updates-${w}-header.png` });
    await opener.click();
    for (const [cls, list] of [['up-rules', UPDATES[0].rules ?? []], ['up-cards', UPDATES[0].cards], ['up-events', UPDATES[0].events]]) {
      const n = await dlg.locator(`.${cls} > li`).count();
      assert(n === list.length, `${cls}: hiện ${n}/${list.length}`);
    }
    const over = await dlg.evaluate((d) => [d, ...d.querySelectorAll('*')].filter((e) => !e.closest('.art-card') && e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.tagName));
    assert(!over.length, `Tràn ngang ở ${w}px: ${over}`);
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/updates-${w}.png` });
    await dlg.locator('.up-events').scrollIntoViewIfNeeded();
    await dlg.locator('.up-events > li').first().evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/updates-${w}-events.png` });
    if (w === 1440) await p.keyboard.press('Escape');
    else await dlg.getByRole('button', { name: 'Đóng thông tin cập nhật' }).click();
    assert((await dlg.count()) === 0, 'Không đóng được');
  }
  assert(!errors.length, errors.join('\n'));
  console.log('E2E Thông tin cập nhật PASS');
} catch (e) {
  await p.screenshot({ path: `${OUT}/updates-fail.png` });
  console.error('FAIL', e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 500);
}
