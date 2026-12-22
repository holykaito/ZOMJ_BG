// E2E đợt 8: nhịp tuần tự + avatar popup, bảng Sự kiện, cấp lãnh địa, giao dịch có hình thẻ + ô linh thạch, Boss chưa xong không có nút đóng.
// Server thật chạy trong tiến trình (tsx) để sắp xếp trạng thái (chỉ trong test). Chạy: npm run build && npx tsx tests/e2e/round8.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { Rng } from '../../packages/game-core/src/index.ts';

const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: true });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const mk = async (viewport, mobile) => {
  const ctx = await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: mobile ? undefined : 1 });
  await ctx.addInitScript(() => {
    localStorage.setItem('zomj.fx', 'fast');
    // Popup ở tốc độ nhanh chỉ hiện chưa tới 1 giây: ghi lại thay vì chờ bắt đúng lúc
    window.__arrive = { seen: false, overlap: false };
    new MutationObserver(() => {
      if (!document.querySelector('.flow-pop.arrive .fp-av')) return;
      window.__arrive.seen = true;
      if (document.querySelector('[role="dialog"]')) window.__arrive.overlap = true;
    }).observe(document, { childList: true, subtree: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
  return p;
};
const A = await mk({ width: 1440, height: 900 });
const B = await mk({ width: 1440, height: 900 });
const step = (s) => console.log('•', s);
let code = 1;
try {
  await A.goto(BASE); await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const room = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${room}`); await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click(); await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  // Màn chọn nhân vật (nếu bật): bấm token đầu tiên còn trống
  for (const p of [A, B]) {
    const pick = p.locator('.pick-grid button:not([disabled])').first();
    if (await pick.waitFor({ timeout: 3000 }).then(() => true, () => false)) await pick.click().catch(() => {});
  }
  await A.locator('.board').waitFor({ timeout: 40000 }); await B.locator('.board').waitFor({ timeout: 40000 });

  const mgr = app.rooms;
  const rec = mgr.rooms.get(room);
  const g = () => mgr.getGame(room);
  const push = () => { g().version++; mgr.changed(rec); };
  const [pA, pB] = [g().players.find((p) => p.name === 'Seimei'), g().players.find((p) => p.name === 'Hiromasa')];

  step('Cấp lãnh địa: 3 vùng có chủ ở cấp 1/2/3 + bảng sự kiện');
  const t = g().territories;
  t[0].ownerId = pA.id; t[0].level = 1;
  t[1].ownerId = pB.id; t[1].level = 2;
  t[2].ownerId = pA.id; t[2].level = 3;
  g().statuses.push(
    { statusKey: 'WAIVE_TOLL', sourceEventId: 'EVT03', scope: 'PLAYER', targetId: pA.id, charges: 1, appliedTurnSerial: g().turnSerial },
    { statusKey: 'MERCHANT_DISCOUNT', sourceEventId: 'EVT23', scope: 'GLOBAL', targetId: 'GLOBAL', appliedTurnSerial: g().turnSerial, expiresBeforeTurnSerial: g().turnSerial + 3 },
    { statusKey: 'BLOCK_TERRITORY_TOLL', sourceEventId: 'EVT16', scope: 'TERRITORY', targetId: '1', appliedTurnSerial: g().turnSerial, expiresAfterOwnTurn: pB.turnCount + 1 },
  );
  g().recentEvents = [
    { eventId: 'EVT01', playerId: pA.id, note: '+100 linh thạch', serial: 1, round: 1 },
    { eventId: 'EVT16', playerId: pA.id, note: 'Phong tỏa lãnh địa', serial: 2, round: 1 },
    { eventId: 'EVT03', playerId: pB.id, note: '', serial: 3, round: 2 },
  ];
  push();
  await A.locator('.lv-crest.lv-3').first().waitFor();
  if ((await A.locator('.tile-lv').count()) !== 3) throw new Error('Thiếu huy hiệu cấp trên ô lãnh địa');
  await A.screenshot({ path: OUT + 'r8-levels.png' });
  await A.locator(`.tile[data-tile="${t[2].tileIndex}"]`).click();
  await A.locator('.lv-ladder').waitFor();
  await A.screenshot({ path: OUT + 'r8-level-ladder.png' });
  await A.getByRole('button', { name: /Xem sự kiện đang hoạt động \(3\)/ }).click();
  const ev = A.getByRole('dialog', { name: 'Sự kiện đang hoạt động' });
  await ev.waitFor();
  if ((await ev.locator('.ev-status').count()) !== 3 || (await ev.locator('.ev-card').count()) !== 3) throw new Error('Bảng sự kiện thiếu mục');
  await A.screenshot({ path: OUT + 'r8-events.png' });
  await ev.getByRole('button', { name: 'Đóng bảng sự kiện' }).click();

  step('Gieo xúc xắc: popup đến ô có avatar người chơi; hộp thoại ô chỉ hiện sau popup');
  const curId = g().turnOrder[g().currentTurnIndex];
  const page = curId === pA.id ? A : B, other = page === A ? B : A;
  const otherId = curId === pA.id ? pB.id : pA.id;
  // Đặt đối thủ ở ô sẽ dừng (để có Gặp mặt → Giao dịch), ô đích là ô Triệu hồi/Sự kiện… bất kỳ không phải Boss/lãnh địa
  // Tránh mặt 1/6 (được gieo thêm nên lượt chưa kết thúc)
  const plainDie = () => { while ([1, 6].includes(new Rng(g().rngState).die(6))) g().rngState++; return new Rng(g().rngState).die(6); };
  const die = plainDie();
  const me = g().players.find((p) => p.id === curId);
  let to = (me.position + die) % 28;
  const bad = (i) => [2, 3, 7, 9, 10, 12, 13, 14, 16, 17, 18, 20, 21, 23, 24].includes(i); // đợt 10: + ô mới có hộp thoại/kẹt
  while (bad(to)) { me.position = (me.position + 1) % 28; to = (me.position + die) % 28; }
  g().players.find((p) => p.id === otherId).position = to;
  for (const id of [curId, otherId]) { const c = g().players.find((p) => p.id === id).cards; c[0].assignment = { kind: 'reserve' }; }
  push();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  const keep0 = page.getByRole('dialog', { name: /Chỉnh xúc xắc/ }).getByRole('button', { name: /^Giữ nguyên$/ });
  if (await keep0.waitFor({ timeout: 2000 }).then(() => true, () => false)) await keep0.click();
  for (const p of [page, other]) await p.waitForFunction(() => window.__arrive.seen, null, { timeout: 10000 });
  await page.screenshot({ path: OUT + 'r8-arrive-avatar.png' });
  if (await page.evaluate(() => window.__arrive.overlap)) throw new Error('Hộp thoại ô hiện chồng lên popup đến ô');

  step('Giao dịch: hình thẻ + ô linh thạch gõ được');
  for (let i = 0; i < 40 && !(await page.getByRole('dialog', { name: 'Gặp mặt người chơi' }).count()); i++) {
    const keep = page.getByRole('dialog', { name: /Chỉnh xúc xắc/ }).getByRole('button', { name: /^Giữ nguyên$/ });
    if (await keep.count()) await keep.click().catch(() => {});
    const d = page.locator('.modal-backdrop').last().getByRole('button', { name: /^(Bỏ qua|Nhận|Giữ thẻ này|Đóng|Tiếp tục)$/ });
    if (await d.count()) await d.first().click({ timeout: 2000 }).catch(() => {});
    else {
      const cont = page.getByRole('button', { name: /^(Tiếp tục|Bỏ qua)$/ });
      if (await cont.count() && (await cont.first().isEnabled())) await cont.first().click().catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  const enc = page.getByRole('dialog', { name: 'Gặp mặt người chơi' });
  await enc.waitFor({ timeout: 5000 });
  await enc.getByRole('button', { name: 'Giao dịch' }).click();
  const form = page.getByRole('dialog', { name: 'Đề nghị giao dịch' });
  await form.waitFor();
  if ((await form.locator('.trade-cards .art-card').count()) < 2) throw new Error('Màn giao dịch không có hình thẻ');
  const giveIn = form.getByRole('textbox', { name: 'Linh thạch bạn đưa' });
  await giveIn.fill('35');
  if ((await giveIn.inputValue()) !== '35') throw new Error('Ô linh thạch không nhận số gõ vào');
  await form.getByRole('button', { name: 'Linh thạch bạn đưa: thêm 10' }).click();
  if ((await giveIn.inputValue()) !== '45') throw new Error('Nút +10 không chạy');
  await form.locator('.trade-side.want .trade-cards .art-card').first().click();
  await page.screenshot({ path: OUT + 'r8-trade-form.png' });
  await form.getByRole('button', { name: 'Gửi đề nghị' }).click();
  const offer = other.getByRole('dialog', { name: 'Đề nghị giao dịch' });
  await offer.waitFor();
  if ((await offer.locator('.art-card').count()) < 1 || !(await offer.textContent()).includes('45')) throw new Error('Màn nhận đề nghị thiếu hình thẻ/linh thạch');
  await other.screenshot({ path: OUT + 'r8-trade-offer.png' });
  await offer.getByRole('button', { name: 'Từ chối' }).click();

  step('Boss: chưa đánh xong thì không có nút đóng');
  for (let i = 0; i < 30 && !(await page.getByRole('button', { name: 'Kết thúc lượt' }).isEnabled().catch(() => false)); i++) {
    const d = page.locator('.modal-backdrop').last().getByRole('button', { name: /^(Bỏ qua|Đóng)$/ });
    if (await d.count()) await d.first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await page.getByRole('button', { name: 'Kết thúc lượt' }).click();
  await other.waitForFunction(() => document.querySelector('.turn-card')?.textContent?.includes('Lượt của bạn'), null, { timeout: 15000 });
  const die2 = plainDie();
  g().players.find((p) => p.id === otherId).position = (7 - die2 + 28) % 28;
  g().players.find((p) => p.id !== otherId).position = 15; // tránh Khiêu Muội (30% chặn người đi ngang) giữa đường tới Boss
  push();
  await other.waitForTimeout(3000); // banner lượt
  await other.getByRole('button', { name: 'Gieo xúc xắc' }).click({ timeout: 15000 });
  const keep2 = other.getByRole('dialog', { name: /Chỉnh xúc xắc/ }).getByRole('button', { name: /^Giữ nguyên$/ });
  if (await keep2.waitFor({ timeout: 2500 }).then(() => true, () => false)) await keep2.click();
  const bossDlg = other.getByRole('dialog', { name: /Gặp Boss/ });
  await bossDlg.waitFor({ timeout: 15000 });
  await bossDlg.getByRole('button', { name: 'Đánh Boss' }).click();
  // Người bị ép đánh (page) xếp đội
  const raid = page.getByRole('dialog', { name: /Gặp Boss/ });
  if (await raid.waitFor({ timeout: 6000 }).then(() => true, () => false)) await raid.getByRole('button', { name: 'Đánh Boss' }).click();
  const recap = other.getByRole('dialog', { name: 'Kết quả giao tranh Boss' });
  await recap.waitFor({ timeout: 20000 });
  await other.waitForTimeout(300);
  if (await recap.getByRole('button', { name: /^(Đóng|Trận tiếp)/ }).count()) throw new Error('Còn nút đóng khi Boss chưa xong');
  await other.screenshot({ path: OUT + 'r8-boss-running.png' });
  await recap.locator('.modal-actions').waitFor({ timeout: 40000 });
  await other.screenshot({ path: OUT + 'r8-boss-done.png' });

  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('E2E ROUND8 PASS — ảnh tại', OUT); code = 0;
} catch (e) {
  await A.screenshot({ path: OUT + 'r8-fail-A.png' }).catch(() => {}); await B.screenshot({ path: OUT + 'r8-fail-B.png' }).catch(() => {});
  console.error('E2E ROUND8 FAIL:', e.message, errors);
} finally { await browser.close(); await app.close(); process.exit(code); }
