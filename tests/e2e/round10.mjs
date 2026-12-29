// E2E đợt 10: 6 ô mới — Điện Dung Hợp, Linh Khố, Đấu Linh Đài, Khe Nứt Thời Không (kẹt + trả phí thoát).
// Server thật chạy trong tiến trình (tsx) để sắp xếp trạng thái (chỉ trong test). Chạy: npm run build && npx tsx tests/e2e/round10.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_DEFINITIONS, Rng, newCardInstance } from '../../packages/game-core/src/index.ts';

const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: true });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const mk = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => localStorage.setItem('zomj.fx', 'fast'));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
  return p;
};
const A = await mk();
const B = await mk();
const step = (s) => console.log('•', s);
const rngFor = (face) => { for (let n = 1; ; n++) if (new Rng(n).die(6) === face) return n; };
let code = 1;
try {
  await A.goto(BASE); await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const room = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${room}`); await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click(); await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  for (const p of [A, B]) {
    const pick = p.locator('.pick-grid button:not([disabled])').first();
    if (await pick.waitFor({ timeout: 3000 }).then(() => true, () => false)) await pick.click().catch(() => {});
  }
  await A.locator('.board').waitFor({ timeout: 40000 }); await B.locator('.board').waitFor({ timeout: 40000 });

  const mgr = app.rooms;
  const rec = mgr.rooms.get(room);
  const g = () => mgr.getGame(room);
  const push = () => { g().version++; mgr.changed(rec); };
  const ids = { [g().players.find((p) => p.name === 'Seimei').id]: A, [g().players.find((p) => p.name === 'Hiromasa').id]: B };
  const turn = () => { const id = g().turnOrder[g().currentTurnIndex]; return { id, page: ids[id], me: g().players.find((p) => p.id === id) }; };
  // Bỏ thẻ kỹ năng xúc xắc khỏi đường đi: gieo ra 3 (không phải mặt gieo thêm 1/6), dừng đúng ô `tile`.
  const rollTo = async (tile, label = 'Gieo xúc xắc') => {
    const { page, me } = turn();
    me.position = (tile - 3 + 28) % 28;
    g().rngState = rngFor(3);
    push();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: label }).click({ timeout: 15000 });
    const keep = page.getByRole('dialog', { name: /Chỉnh xúc xắc/ }).getByRole('button', { name: /^Giữ nguyên$/ });
    if (await keep.waitFor({ timeout: 1500 }).then(() => true, () => false)) await keep.click();
    return page;
  };
  const endTurn = async (page) => {
    await page.getByRole('button', { name: 'Kết thúc lượt' }).click({ timeout: 15000 });
    const nextPage = turn().page;
    await nextPage.waitForFunction(() => document.querySelector('.turn-card')?.textContent?.includes('Lượt của bạn'), null, { timeout: 15000 });
    await nextPage.waitForTimeout(2500); // banner lượt
  };

  step('Điện Dung Hợp: chọn 3 thẻ R → 1 SR');
  {
    const { me } = turn();
    const R = CARD_DEFINITIONS.filter((d) => d.rarity === 'R');
    for (const d of R.slice(0, 3)) me.cards.push(newCardInstance(g(), d.id, me.id));
    const page = await rollTo(12);
    const dlg = page.getByRole('dialog', { name: /Điện Dung Hợp/ });
    await dlg.waitFor({ timeout: 15000 });
    const n = me.cards.length;
    await dlg.locator('.fuse-item').nth(0).click();
    await dlg.locator('.fuse-item').nth(1).click();
    await dlg.locator('.fuse-item').nth(2).click();
    await page.screenshot({ path: OUT + 'r10-fusion.png' });
    await dlg.getByRole('button', { name: /Dung hợp 3\/3 thẻ R/ }).click();
    await dlg.waitFor({ state: 'detached', timeout: 10000 });
    const after = turn().me.cards;
    if (after.length !== n - 2) throw new Error(`Dung hợp: số thẻ ${after.length} != ${n - 2}`);
    if (CARD_DEFINITIONS.find((d) => d.id === after[after.length - 1].definitionId).rarity !== 'SR') throw new Error('Dung hợp không ra SR');
    await endTurn(page);
  }

  step('Linh Khố: 6 bậc gửi ghi rõ số nhận + vòng; gửi 200, chỉ chủ nhân thấy khoản gửi (đợt 23)');
  {
    const { me } = turn();
    me.coins = 1200;
    const page = await rollTo(9);
    const dlg = page.getByRole('dialog', { name: /Linh Khố/ });
    await dlg.waitFor({ timeout: 15000 });
    for (const [a, out] of [[100, 130], [500, 650], [1000, 1300]]) await dlg.getByRole('button', { name: new RegExp(`^Gửi ${a}, nhận ${out} ở vòng \\d+`) }).waitFor({ timeout: 3000 });
    await page.screenshot({ path: OUT + 'r10-vault.png' });
    await dlg.getByRole('button', { name: /Gửi 200/ }).click();
    await dlg.waitFor({ state: 'detached', timeout: 10000 });
    if (turn().me.vault?.[0]?.amount !== 200) throw new Error('Linh Khố chưa ghi khoản gửi');
    const other = page === A ? B : A;
    await page.locator('.vault-panel', { hasText: /200[\s\S]*260/ }).waitFor({ timeout: 8000 });
    await page.locator('.vault-panel').screenshot({ path: OUT + 'r10-vault-panel.png' });
    await other.waitForTimeout(500);
    if (await other.locator('.vault-panel').count()) throw new Error('Người khác thấy khoản gửi Linh Khố');
    await endTurn(page);
  }

  step('Đấu Linh Đài: ép đối thủ, cả hai vào màn xếp đội, đánh xong có kết quả');
  {
    const page = await rollTo(16);
    const other = page === A ? B : A;
    const dlg = page.getByRole('dialog', { name: /Đấu Linh Đài/ });
    await dlg.waitFor({ timeout: 15000 });
    await page.screenshot({ path: OUT + 'r35-arena.png' });
    const n = g().nextBattleSeq;
    await dlg.getByRole('button', { name: /^Ép .* giao tranh/ }).first().click();
    await dlg.waitFor({ state: 'detached', timeout: 10000 });
    if (g().nextBattleSeq !== n + 1) throw new Error('Đấu Linh Đài không mở trận');
    await other.waitForTimeout(1500);
    await other.screenshot({ path: OUT + 'r35-arena-foe.png' });
    for (const p of [page, other]) await p.getByRole('button', { name: /Khóa/ }).first().click({ timeout: 15000 });
    await page.waitForTimeout(3000);
    if (g().lastPvpBattle?.source !== 'ARENA') throw new Error('Không có kết quả trận Đấu Linh Đài');
    await page.screenshot({ path: OUT + 'r35-arena-result.png' });
    for (const p of [page, other]) await p.locator('.modal-backdrop').first().waitFor({ state: 'detached', timeout: 60000 }).catch(() => {});
    await endTurn(page);
  }

  step('Khe Nứt Thời Không: rơi vào → kẹt; lượt sau gieo trượt vẫn kẹt; lượt sau nữa trả phí thoát');
  {
    const victim = turn();
    const page = await rollTo(14);
    await page.locator('.pill.rift').first().waitFor({ timeout: 15000 });
    if (!g().players.find((p) => p.id === victim.id).rift) throw new Error('Không bị kẹt');
    await endTurn(page);
    // Đối thủ đi 1 lượt bình thường (ô Triệu hồi 1)
    const op = await rollTo(1);
    await endTurn(op);
    // Lượt của người bị kẹt: gieo ra 3 -> vẫn kẹt
    g().rngState = rngFor(3);
    push();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /Trả 150/ }).waitFor({ timeout: 8000 });
    await page.screenshot({ path: OUT + 'r10-rift-stuck.png' });
    await page.getByRole('button', { name: /Gieo thoát/ }).click();
    await page.getByRole('button', { name: 'Kết thúc lượt' }).waitFor({ timeout: 10000 });
    if (turn().me.position !== 14 || turn().me.rift?.failedRolls !== 1) throw new Error('Gieo trượt nhưng không còn kẹt');
    await endTurn(page);
    await endTurn(await rollTo(1));
    // Trả phí thoát rồi gieo bình thường
    const coins = turn().me.coins;
    await page.getByRole('button', { name: /Trả 150/ }).click({ timeout: 10000 });
    await page.getByRole('button', { name: 'Gieo xúc xắc' }).waitFor({ timeout: 8000 });
    if (turn().me.rift || turn().me.coins !== coins - 150) throw new Error('Trả phí thoát không đúng');
    await rollTo(5);
    await page.waitForFunction(() => !document.querySelector('.pill.rift'), null, { timeout: 15000 });
  }

  if (errors.length) throw new Error(errors.join('\n'));
  console.log('E2E ROUND10 PASS — ảnh tại', OUT); code = 0;
} catch (e) {
  console.error('E2E ROUND10 FAIL', e);
  await A.screenshot({ path: OUT + 'r10-fail-A.png' }).catch(() => {}); await B.screenshot({ path: OUT + 'r10-fail-B.png' }).catch(() => {});
} finally { await browser.close(); await app.close(); process.exit(code); }
