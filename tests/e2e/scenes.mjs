// E2E nền màn hình + logo: trang chủ, phòng chờ, chọn token, Yêu quái, thách đấu, xếp hạng; máy tính và điện thoại.
// Chạy: npm run build && npm run test:e2e:scenes
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { MARK_SOURCE, RULES } from '../../packages/game-core/src/index.ts';

const OUT = process.env.SCENE_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.maxActionSeconds = 240;
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 60000 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium' });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const pages = [];
let code;
const shot = async (p, n) => {
  await p.waitForLoadState('networkidle').catch(() => undefined);
  await p.screenshot({ path: `${OUT}/scene-${n}.png` });
};
const noOverflow = async (p, n) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: tràn ngang`);
const both = async (p, n) => {
  await shot(p, n);
  await p.setViewportSize({ width: 390, height: 844 });
  await noOverflow(p, n);
  await shot(p, `${n}-390`);
  await p.setViewportSize({ width: 1440, height: 900 });
};
try {
  for (const n of ['An', 'Bình']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.SCENE_SCALE ?? 1) });
    await ctx.addInitScript(() => { localStorage.setItem('zomj.fx', 'normal'); localStorage.setItem('zomj.live', 'off'); });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('response', (r) => r.status() === 404 && errors.push(`404 ${r.url()}`));
    await p.goto(pages.length ? `${BASE}/?room=${code}` : BASE);
    if (!pages.length) {
      await p.waitForFunction(() => document.querySelector('.home-logo img')?.naturalWidth > 0);
      await both(p, 'home');
    }
    await p.getByLabel('Tên người chơi').fill(n);
    if (!pages.length) {
      await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
      code = (await p.locator('.room-code').textContent()).trim();
    } else {
      await p.getByRole('button', { name: 'Vào phòng' }).click();
      await p.getByRole('button', { name: 'Sẵn sàng' }).click();
    }
    pages.push(p);
  }
  await pages[0].getByText('Bình').waitFor();
  await both(pages[0], 'lobby');
  await pages[0].getByRole('button', { name: 'Bắt đầu trận' }).click();
  await pages[0].locator('.pick-char').first().waitFor();
  await pages[0].waitForFunction(() => [...document.querySelectorAll('.pick-char img')].every((i) => i.naturalWidth > 0));
  await shot(pages[0], 'pick');
  await pages[0].locator('.pick-char:not(:disabled)').first().click();
  await pages[1].locator('.pick-char:not(:disabled)').nth(1).click();
  for (const p of pages) await p.locator('.board').waitFor({ timeout: 40000 });
  const rec = app.rooms.rooms.get(code);
  const g = () => app.rooms.getGame(code);
  const push = () => { g().version++; app.rooms.changed(rec); };
  const at = g().players.findIndex((p) => p.id === g().turnOrder[g().currentTurnIndex]);
  const cur = pages[at], other = pages[1 - at];
  const me = () => g().players[at], foe = () => g().players[1 - at];
  const arm = (pl, defs) => pl.cards.slice(0, 3).forEach((c, i) => Object.assign(c, { definitionId: defs[i], assignment: { kind: 'active', slot: i } }));
  const bg = (sel, file) => cur.waitForFunction(([s, f]) => [...document.querySelectorAll(s)].some((e) => getComputedStyle(e).backgroundImage.includes(f)), [sel, file], { timeout: 20000 });
  arm(me(), ['hoang-xuyen-chu', 'hoang-xuyen-chu', 'toa-phu']);
  arm(foe(), ['tam-vy-ho', 'tam-vy-ho', 'tam-vy-ho']);

  // Màn chơi chính + 21 icon hiệu ứng
  assert(await cur.evaluate(() => getComputedStyle(document.querySelector('.game')).backgroundImage.includes('scenes/game')), 'Màn chơi thiếu nền trong trận');
  await cur.waitForTimeout(2500);
  await both(cur, 'game');
  const keys = readFileSync(new URL('../../packages/game-core/src/types.ts', import.meta.url), 'utf8').split('export type EventStatusKey')[1].split(';')[0].match(/'[A-Z_]+'/g).map((k) => k.slice(1, -1));
  const saved = g().statuses;
  const SRC = { WAIVE_TOLL: 'EVT03', TERRITORY_DISCOUNT: 'EVT04', NEXT_BATTLE_EVENT_BUFF: 'EVT06', NEXT_BATTLE_LOSS_DRAW: 'EVT07', SKIP_MOVE: 'EVT09', NEXT_BATTLE_EVENT_WEAKEN: 'EVT10', EVENT_CARD_LOCK: 'EVT11', NEXT_BATTLE_EVENT_CURSE: 'EVT15', BLOCK_TERRITORY_TOLL: 'EVT16', DISABLE_REGION_BONUS: 'EVT20', MERCHANT_DISCOUNT: 'EVT23', DISABLE_GUARD_COMBAT_BONUS: 'EVT24', FUSION_REDUCED_MATERIALS: 'EVT26', VAULT_NEXT_RATE: 'EVT28', BLOCK_ROLL_SKILLS: 'EVT29', BLOCK_TERRITORY_UPGRADE: 'EVT30', PVP_BOUNTY: 'EVT32', NEXT_GARRISON_SUPPRESSION: 'EVT33', BLOCK_DIRECT_PVP: 'EVT34', SUMMON_EXTRA_CHOICE: 'EVT35' };
  const st = (k) => ({ statusKey: k, sourceEventId: SRC[k] ?? MARK_SOURCE, scope: 'PLAYER', targetId: me().id, charges: 1, ...(k.endsWith('EVENT_BUFF') ? { amount: 2 } : /WEAKEN|CURSE/.test(k) ? { amount: -2 } : {}), appliedTurnSerial: g().turnSerial });
  g().statuses = keys.slice(0, 4).map(st);
  push();
  await cur.locator('.chip .status-ico').nth(3).waitFor();
  await shot(cur, 'status-strip');
  g().statuses = keys.map(st);
  push();
  await cur.getByRole('button', { name: /Xem sự kiện đang hoạt động/ }).click();
  await cur.locator('.ev-ico .status-ico').nth(20).scrollIntoViewIfNeeded();
  await cur.waitForFunction(() => { const i = [...document.querySelectorAll('.ev-ico img')]; return i.length === 21 && i.every((x) => x.naturalWidth > 0); });
  await cur.locator('.ev-ico').first().scrollIntoViewIfNeeded();
  await shot(cur, 'status-list');
  await cur.setViewportSize({ width: 1440, height: 2800 });
  await cur.locator('.ev-list').screenshot({ path: `${OUT}/scene-status-all.png` });
  await cur.setViewportSize({ width: 1440, height: 900 });
  await cur.getByRole('button', { name: 'Đóng bảng sự kiện' }).click();
  g().statuses = saved;
  push();

  // Yêu quái
  me().position = 4;
  g().phase = 'TILE_ACTION'; g().pending = { kind: 'monster', powers: [2, 3, 3], cardIds: ['toa-phu', 'son-tho', 'tam-vy-ho'] };
  push();
  const fight = cur.getByRole('button', { name: 'Giao tranh' });
  await fight.waitFor({ timeout: 20000 });
  await cur.waitForTimeout(600);
  await shot(cur, 'monster-prep');
  await fight.click();
  await bg('.modal.war-bg', 'scenes/monster');
  await cur.waitForTimeout(500);
  await shot(cur, 'monster-intro');
  await cur.waitForTimeout(6000);
  await shot(cur, 'monster');
  await cur.locator('.modal.war-bg').waitFor({ state: 'detached', timeout: 60000 });

  // Thách đấu ngoài lãnh địa
  const curId = g().turnOrder[g().currentTurnIndex];
  assert(curId === me().id, 'Lượt đã đổi ngoài dự kiến');
  me().position = foe().position = 1;
  g().battleUsed = false; g().pending = null; g().phase = 'OPTIONAL_ENCOUNTER';
  push();
  await cur.getByRole('button', { name: /Thách đấu/ }).first().click({ timeout: 40000 });
  await other.getByRole('button', { name: /Chấp nhận/ }).click({ timeout: 40000 });
  await bg('.modal.war-bg', 'scenes/duel');
  await cur.waitForTimeout(500);
  await shot(cur, 'duel-arrange');
  for (const p of [cur, other]) await p.getByRole('button', { name: /Khóa/ }).first().click({ timeout: 40000 });
  await bg('.modal.bs-modal.war-bg', 'scenes/duel');
  await cur.waitForTimeout(6500);
  await shot(cur, 'duel');
  await cur.locator('.modal.war-bg').waitFor({ state: 'detached', timeout: 60000 });

  // Xếp hạng
  g().phase = 'GAME_OVER'; g().winnerIds = [me().id]; g().interrupt = null; g().pending = null;
  push();
  await bg('.go-overlay', 'scenes/ranking');
  await cur.waitForTimeout(3500);
  await both(cur, 'ranking');
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS scenes');
} catch (e) {
  console.error(e, errors);
  for (const [i, p] of pages.entries()) await p.screenshot({ path: `${OUT}/scene-fail-${i}.png` });
  process.exitCode = 1;
} finally {
  await browser.close();
  await app.close?.();
  process.exit();
}
