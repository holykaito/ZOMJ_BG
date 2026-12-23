// E2E đợt 26: chữ "linh thạch"/"VP" ở phần giải thích, vị trí đội hình rõ, tên triệu hồi nhỏ, tranh động vẽ gộp và tạm dừng khi bị che.
// Chạy: npm run build && npm run test:e2e:round26
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_BY_ID, RULES } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R26_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.maxActionSeconds = 240;
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('zomj.fx', 'normal');
  localStorage.setItem('zomj.live', 'full');
  window.n = { draw: 0, copy: 0 };
  const d = WebGLRenderingContext.prototype.drawArrays, c = CanvasRenderingContext2D.prototype.drawImage;
  WebGLRenderingContext.prototype.drawArrays = function (...a) { window.n.draw++; return d.apply(this, a); };
  CanvasRenderingContext2D.prototype.drawImage = function (...a) { window.n.copy++; return c.apply(this, a); };
});
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && /Tranh động|Error/.test(m.text()) && errors.push(m.text()));
try {
  await p.goto(BASE);
  await p.getByLabel('Tên người chơi').fill('An');
  await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await p.locator('.room-code').textContent()).trim();
  await p.getByRole('button', { name: /bot/i }).first().click();
  await p.getByText(/Từ chối thách đấu: trả \d+ linh thạch/).waitFor();
  await p.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await p.locator('.board').waitFor({ timeout: 40000 });
  const rec = app.rooms.rooms.get(code);
  const g = () => app.rooms.getGame(code);
  const human = g().players.find((x) => x.name === 'An');
  g().currentTurnIndex = g().turnOrder.indexOf(human.id);
  g().phase = 'WAIT_ROLL';
  const push = () => { g().version++; app.rooms.changed(rec); };
  push();
  const shot = (n) => p.screenshot({ path: `${OUT}/r26-${n}.png` });

  // 1. Tranh động: hiện đủ, ô trùng ảnh chỉ vẽ một lần, có cửa sổ che thì bàn cờ dừng vẽ
  await p.waitForFunction(() => { const a = [...document.querySelectorAll('.board .live-art')]; return a.length >= 30 && a.every((c) => c.style.opacity === '1'); }, null, { timeout: 45000 });
  const count = async (ms) => { const a = await p.evaluate(() => ({ ...window.n })); await p.waitForTimeout(ms); const b = await p.evaluate(() => ({ ...window.n })); return { draw: b.draw - a.draw, copy: b.copy - a.copy }; };
  const idle = await count(2500);
  assert(idle.draw > 0 && idle.copy > idle.draw * 1.3, `Ô trùng ảnh chưa vẽ gộp: ${JSON.stringify(idle)}`);
  await shot('board');

  // 2. Hướng dẫn: có chữ, không chỉ icon
  await p.getByRole('button', { name: 'Trợ giúp' }).click();
  const help = p.getByRole('dialog', { name: 'Trợ giúp' });
  await p.waitForTimeout(400);
  const hid = await count(1500);
  assert(hid.draw === 0, `Bàn cờ bị che vẫn vẽ: ${hid.draw}`);
  for (const [tab, re] of [['Cơ bản', /Linh thạch[\s\S]*VP/], ['Các ô', /linh thạch/], ['Lãnh địa', /\d+\s*linh thạch/], ['Giao tranh', /linh thạch[\s\S]*VP/], ['Boss', /linh thạch[\s\S]*VP/], ['Thức thần', /linh thạch/]]) {
    await help.getByRole('tab', { name: tab }).click();
    assert(re.test(await help.locator('.help-body').innerText()), `Tab ${tab} thiếu chữ linh thạch / VP`);
    assert(await help.locator('.help-body').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `Tab ${tab} tràn ngang`);
    await shot(`help-${['Cơ bản', 'Các ô', 'Lãnh địa', 'Giao tranh', 'Boss', 'Thức thần'].indexOf(tab)}`);
  }
  await help.getByRole('button', { name: 'Đã hiểu' }).click();

  // 3. Đội hình: 1 vị trí trống, nhãn đủ tương phản, ở 3 cỡ màn hình
  human.cards.forEach((c, i) => { c.assignment = i < 2 ? { kind: 'active', slot: i } : { kind: 'reserve' }; });
  push();
  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => [...document.querySelectorAll('.menu-btn')].find((b) => /Đội hình/.test(b.textContent)).click());
    const col = p.getByRole('dialog', { name: 'Thức thần và đội hình' });
    await col.locator('.dnd-slot').nth(2).waitFor();
    await p.waitForTimeout(400);
    const r = await col.evaluate((el) => {
      const lum = (c) => { const [a, b, d] = c.match(/[\d.]+/g).map(Number).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * a + 0.7152 * b + 0.0722 * d; };
      const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      return [...el.querySelectorAll('.dnd-slot')].map((s) => { const l = s.querySelector('.bg-label'), c = getComputedStyle(l); return { cr: cr(c.color, c.backgroundColor), frame: cr(getComputedStyle(s).borderTopColor, 'rgb(240, 226, 192)'), fit: l.scrollWidth <= l.clientWidth + 1, text: l.textContent.trim() }; });
    });
    assert(r.length === 3 && r.every((x) => x.cr >= 7 && x.frame >= 3 && x.fit), `Vị trí ${w}px chưa rõ: ${JSON.stringify(r)}`);
    await shot(`team-${w}`);
    if (w === 1440) {
      await col.locator('.dnd-tray .art-card').first().click();
      await col.getByText('Đặt vào đây').waitFor();
      await shot('team-armed');
      await col.locator('.empty-slot').first().click();
      await p.waitForFunction(() => document.querySelectorAll('.dnd-slot .art-card:not(.empty-slot)').length === 3, null, { timeout: 8000 });
    }
    await col.getByRole('button', { name: 'Đóng', exact: true }).click();
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  // 4. Triệu hồi: tên gọn, không cao hơn 1/8 chiều cao thẻ
  for (const id of ['tuu-thon-dong-tu', 'thanh-oa-tu-khi', 'toa-phu']) {
    const def = CARD_BY_ID.get(id);
    g().cardFx.push({ seq: g().cardFxSeq++, kind: 'summon', definitionId: id, toId: human.id, fromId: null });
    push();
    const name = p.locator('.fr-name', { hasText: def.displayName });
    await name.waitFor({ timeout: 15000 });
    await p.waitForTimeout(1100);
    await shot(`summon-${def.rarity}`);
    const s = await name.evaluate((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), plate: e.parentElement.offsetWidth, card: document.querySelector('.fx-card').offsetWidth }));
    assert(s.px <= 21, `Tên còn to: ${JSON.stringify(s)}`);
    await p.locator('.fx-card-stage').waitFor({ state: 'detached', timeout: 15000 });
  }
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS round26', JSON.stringify({ idle }));
} catch (e) {
  await p.screenshot({ path: `${OUT}/r26-fail.png` }).catch(() => {});
  console.error('FAIL', e.message, errors.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 300);
}
