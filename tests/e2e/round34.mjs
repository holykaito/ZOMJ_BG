// E2E đợt 34: lãnh địa cộng chiến lực cho thẻ cùng hệ hoặc có tên (bảng thông tin ô, màn trấn thủ, Đồ giám).
// Chạy: npm run build && npm run test:e2e:round34
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';

const OUT = process.env.R34_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('pageerror', (e) => errors.push(e.message));
try {
  await p.goto(`http://127.0.0.1:${app.http.address().port}`);
  await p.getByLabel('Tên người chơi').fill('An');
  await p.getByRole('button', { name: /demo/i }).click();
  await p.locator('.board').waitFor({ timeout: 40000 });
  const [code, rec] = [...app.rooms.rooms.entries()][0];
  const g = app.rooms.getGame(code);
  const me = g.players.find((x) => !rec.seats?.find((s) => s.playerId === x.id)?.bot) ?? g.players[0];
  g.currentTurnIndex = g.turnOrder.indexOf(me.id);
  g.phase = 'TURN_MANAGE';
  g.pending = null;
  g.interrupt = null;
  g.regionIds = ['binh-an-kinh', 'nhat-luan-thanh', 'hac-da-son', 'dai-giang-son'];
  g.territories.forEach((t, i) => (t.regionId = g.regionIds[i]));
  Object.assign(g.territories[0], { ownerId: me.id, level: 1 });
  ['toa-phu', 'bat-tri-hoa', 'yeu-dao-co'].forEach((d, i) => Object.assign(me.cards[i], { definitionId: d, runtimePowerBonus: 0, assignment: i < 2 ? { kind: 'garrison', territorySlot: 0, slot: i } : { kind: 'reserve' } }));
  g.version++;
  app.rooms.changed(rec);
  await p.waitForTimeout(1500);
  for (const [tile, name, fav] of [[3, 'binh-an', 'Tọa Phu'], [10, 'nhat-luan', 'Mọi thẻ hệ Kim, Quang']]) {
    await p.locator(`[data-tile="${tile}"]`).click();
    await p.locator('.fav-row').getByText(fav).waitFor();
    await p.waitForTimeout(500);
    const over = await p.locator('.info-rows').evaluate((e) => e.scrollWidth - e.clientWidth);
    assert(over <= 1, `${name}: bảng ô tràn ${over}px`);
    await p.screenshot({ path: `${OUT}/r34-${name}.png` });
  }
  await p.getByRole('button', { name: /^Lãnh địa/ }).first().click();
  const manage = p.locator('.terr-card');
  await manage.waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/r34-tran-thu.png` });
  const powers = await manage.locator('.dnd-slots .ac-power').allTextContents();
  assert(powers.length === 2 && (await manage.locator('.dnd-slots .ac-power.up').count()) === 1, `chỉ Tọa Phu được cộng: ${powers}`);
  await p.keyboard.press('Escape');
  assert(!errors.length, errors.join('\n'));
  console.log('E2E round34 PASS');
} catch (e) {
  await p.screenshot({ path: `${OUT}/r34-loi.png` });
  throw e;
} finally {
  await browser.close();
  app.http.close();
}
process.exit(0);
