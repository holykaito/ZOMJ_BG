// E2E đợt 23: nhạc nền mới + thanh âm lượng, thành tố trong hình ô chuyển động, chiến lực dưới tên đổi màu, tên không bị cắt,
// hệ được Boss cộng, dấu Bỉ Ngạn khóa kỹ năng, Linh Khố chỉ chủ nhân thấy. Server thật chạy trong tiến trình.
// Chạy: npm run build && npm run test:e2e:round23
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_BY_ID, RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R23_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.skills.markSkillLockChance = 1; // khóa chắc chắn để kiểm tra hiển thị (tỉ lệ 25% đã có test luật)
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const rngOf = (n) => { for (let s = 1; ; s++) if (new Rng(s).die(6) === n) return s; };
const pages = [];
let code;
for (const n of ['An', 'Binh']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem('zomj.fx', 'normal'); localStorage.setItem('zomj.live', 'full'); });
  const p = await ctx.newPage();
  p.audio = [];
  p.on('request', (r) => { const m = /audio\/(\w+)\.m4a/.exec(r.url()); if (m) p.audio.push(m[1]); });
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && /Tranh động|Ô động|Error/.test(m.text()) && errors.push(m.text()));
  await p.goto(pages.length ? `${BASE}/?room=${code}` : BASE);
  await p.getByLabel('Tên người chơi').click();
  await p.getByLabel('Tên người chơi').fill(n);
  if (!pages.length) {
    // Bảng âm lượng ở màn ngoài trận
    await p.getByRole('button', { name: /^Âm thanh:/ }).click();
    await p.getByLabel('Âm lượng nhạc nền').fill('35');
    await p.screenshot({ path: `${OUT}/r23-lobby-volume.png` });
    assert((await p.evaluate(() => localStorage.getItem('zomj.musicVol'))) === '35', 'Không lưu âm lượng nhạc');
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
    code = (await p.locator('.room-code').textContent()).trim();
    assert(p.audio.includes('lobby'), 'Sảnh chờ không phát nhạc lobby');
  } else {
    await p.getByRole('button', { name: 'Vào phòng' }).click();
    await p.getByRole('button', { name: 'Sẵn sàng' }).click();
  }
  pages.push(p);
}
try {
  await pages[0].getByRole('button', { name: 'Bắt đầu trận' }).click();
  for (const p of pages) await p.locator('.board').waitFor({ timeout: 40000 });
  const rec = app.rooms.rooms.get(code);
  const g = () => app.rooms.getGame(code);
  const push = () => { g().version++; app.rooms.changed(rec); };
  const curId = g().turnOrder[g().currentTurnIndex];
  const cur = pages[g().players.findIndex((p) => p.id === curId)];
  const other = pages.find((p) => p !== cur);
  const me = () => g().players.find((p) => p.id === curId);
  await cur.waitForTimeout(1500);
  assert(cur.audio.includes('calm'), 'Trong trận không phát nhạc nền');

  // 1. Mỗi loại ô: phần bên trong ảnh thay đổi giữa hai thời điểm, khung ngoài đứng yên.
  const grab = () => cur.evaluate(() => Object.fromEntries([...document.querySelectorAll('.tile canvas.live-art')].map((c) => {
    const t = [...c.closest('.tile').classList].find((x) => /^tile-(start|summon|event|monster|merchant|teleport|fusion|vault|shrine|spring|exchange|rift|boss|territory)$/.test(x));
    return [t, { w: c.width, h: c.height, on: c.style.opacity, d: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data] }];
  })));
  await cur.waitForFunction(() => { const c = [...document.querySelectorAll('.tile canvas.live-art')]; return c.length === 28 && c.every((x) => x.style.opacity === '1'); }, null, { timeout: 20000 });
  const a = await grab();
  await cur.waitForTimeout(700);
  const b = await grab();
  const report = {};
  for (const [t, x] of Object.entries(a)) {
    const y = b[t];
    let moved = 0, edge = 0;
    for (let i = 0; i < x.d.length; i += 4) {
      const px = (i / 4) % x.w, py = Math.floor(i / 4 / x.w);
      const df = Math.abs(x.d[i] - y.d[i]) + Math.abs(x.d[i + 1] - y.d[i + 1]) + Math.abs(x.d[i + 2] - y.d[i + 2]);
      if (df > 24) { moved++; if (Math.min(px, py, x.w - 1 - px, x.h - 1 - py) < x.w * 0.035) edge++; }
    }
    report[t] = `${Math.round((moved / (x.d.length / 4)) * 100)}%${edge ? ` rìa ${edge}` : ''}`;
    assert(x.on === '1' && moved > x.d.length / 4 * 0.02, `Ô ${t} gần như đứng yên (${report[t]})`);
    if (!/boss|territory/.test(t)) assert(edge < x.w * 0.5, `Khung ô ${t} bị xê dịch`);
  }
  console.log('Phần ảnh chuyển động:', JSON.stringify(report));
  assert(Object.keys(a).length === 14, `Thiếu ô động: ${Object.keys(a)}`);
  await cur.screenshot({ path: `${OUT}/r23-board.png` });

  // 2. Linh Khố chỉ chủ nhân thấy
  me().vault = [{ amount: 300, payout: 390, maturesAtRound: g().tableRound + 3 }];
  push();
  await cur.locator('.vault-panel').waitFor();
  await other.waitForTimeout(300);
  assert(!(await other.locator('body').innerText()).includes('390'), 'Người khác thấy khoản gửi Linh Khố');

  const LONG = [...CARD_BY_ID.values()].sort((x, y) => y.displayName.length - x.displayName.length)[0].id; // tên dài nhất
  // 3. Trận Boss: Quang/Thổ được cộng khi đánh BOSS01; một thẻ bị khóa kỹ năng
  g().bosses[0].definitionId = 'BOSS01';
  const act = me().cards.filter((c) => c.assignment.kind === 'active').sort((x, y) => x.assignment.slot - y.assignment.slot);
  ['thien-chieu', LONG, 'bat-nha'].forEach((d, i) => (act[i].definitionId = d));
  g().statuses.push({ id: 'st-lock', statusKey: 'NEXT_BATTLE_SKILL_LOCK', sourceEventId: 'BI_NGAN', scope: 'PLAYER', targetId: curId, charges: 1, createdRound: g().tableRound, value: 0 });
  me().position = 4;
  g().rngState = rngOf(3);
  push();
  await cur.waitForTimeout(400);
  await cur.locator('.die-wrap, .roll-btn, button:has-text("Gieo xúc xắc")').first().waitFor();
  await cur.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  await cur.locator('.boss-favored').first().waitFor({ timeout: 25000 });
  await cur.waitForTimeout(500);
  assert(/Quang/.test(await cur.locator('.boss-screen .boss-favored').innerText()), 'Màn Boss không ghi hệ được cộng');
  await cur.screenshot({ path: `${OUT}/r23-boss-prep.png` });
  await cur.getByRole('button', { name: 'Đánh Boss', exact: true }).click();
  await cur.locator('.bs').waitFor({ timeout: 20000 });
  await cur.waitForTimeout(1200);
  assert(cur.audio.includes('boss'), 'Đánh Boss không đổi nhạc');
  await cur.locator('.bs-badge').nth(2).waitFor({ timeout: 45000 });
  await cur.waitForTimeout(700);
  await cur.screenshot({ path: `${OUT}/r23-boss-fight.png` });
  const hit = await cur.evaluate(() => [...document.querySelectorAll('.bs-cell')].map((c) => {
    const p = c.querySelector('.ac-power')?.getBoundingClientRect(), k = c.querySelector('.bs-badge')?.getBoundingClientRect(), art = c.querySelector('.art-card')?.getBoundingClientRect();
    if (!p || !art) return null;
    return { center: Math.abs((p.left + p.right) / 2 - (art.left + art.right) / 2) < art.width * 0.06 && p.bottom > art.bottom - art.height * 0.2, cut: (() => { const n = c.querySelector('.ac-name'); return n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().bottom > p.top + 1; })(), covered: !!k && !(k.right < p.left || k.left > p.right || k.bottom < p.top || k.top > p.bottom), cls: c.querySelector('.ac-power').className };
  }).filter(Boolean));
  assert(hit.length >= 6 && hit.every((h) => h.center && !h.cut && !h.covered), `Chiến lực sai vị trí, bị che hoặc tên bị cắt: ${JSON.stringify(hit)}`);
  const chain = (await cur.locator('.bs-chain').innerText()).replace(/\n+/g, ' | ');
  console.log('Chuỗi xử lý:', chain.slice(0, 500));
  assert(/Thiên Chiếu → [^|]*\+1/.test(chain), 'Thẻ hệ Quang không được +1 khi đánh Hoang Cốt Lâu');
  assert(/Bỉ Ngạn Hoa → [^|]*khóa kỹ năng/.test(chain), 'Không hiện thẻ bị khóa kỹ năng');
  assert(hit.some((h) => / down/.test(h.cls)), 'Chiến lực bị giảm không đổi màu');
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS round23');
} catch (e) {
  await pages[0].screenshot({ path: `${OUT}/r23-fail.png` }).catch(() => {});
  await pages[1]?.screenshot({ path: `${OUT}/r23-fail2.png` }).catch(() => {});
  console.error('FAIL', e.message, errors.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 300);
}
