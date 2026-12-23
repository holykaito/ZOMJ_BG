// E2E đợt 21: đúng thứ tự trình diễn — popup "đến ô" → ô kích hoạt; tiến trình trận → phán quyết → bảng kết quả + phần thưởng.
// Server thật chạy trong tiến trình (tsx) để sắp xếp trạng thái (chỉ trong test). Chạy: npm run build && npm run test:e2e:round21
// R21_FX=normal: chạy tốc độ thật và chụp ảnh (chậm hơn).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R21_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
const FX = process.env.R21_FX ?? 'fast';
mkdirSync(OUT, { recursive: true });
const app = createApp({ dbPath: ':memory:', pacing: true, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium' });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const RNG3 = (() => { for (let s = 1; ; s++) if (new Rng(s).die(6) === 3) return s; })(); // ra 3: không được gieo thêm

/** Ghi lại mỗi 25ms những gì đang hiện trên màn hình. */
const RECORD = () => {
  window.__log = [];
  setInterval(() => {
    const q = (s) => !!document.querySelector(s);
    const num = (k) => Object.fromEntries([...document.querySelectorAll(`.score-list [data-hud="${k}"]`)].map((e) => [e.dataset.pid, parseInt(e.textContent.replace(/\D*(\d+).*/s, '$1'), 10)]));
    window.__log.push({
      arrive: q('.flow-pop.arrive'), arriveTitle: document.querySelector('.flow-pop.arrive h2')?.textContent ?? '', card: q('.fx-card-stage'), battle: q('.bs'), badges: document.querySelectorAll('.bs-badge').length, verdict: q('.bs-verdict'),
      roster: document.querySelectorAll('.raid-roster .rr-res').length === 3 && document.querySelectorAll('.raid-roster .pawn-img').length === 3,
      result: q('.bs-footer .overall:not(.DRAW)') || q('.bs-footer .modal-actions') || q('.rr-res') || q('table.recap'), res: q('.fx-res'), dialog: q('.modal-backdrop'), war: q('.fx-war'),
      note: [...document.querySelectorAll('.flow-banner.note')].map((e) => e.textContent).join('|'), coins: num('coins'), cards: num('cards'), vp: num('vp'),
    });
  }, 25);
};

async function room(names) {
  const pages = [];
  for (const n of names) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((fx) => { localStorage.setItem('zomj.fx', fx); localStorage.setItem('zomj.live', 'full'); }, FX);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
    pages.push(p);
    await p.goto(pages.length === 1 ? BASE : `${BASE}/?room=${pages.code}`);
    await p.getByLabel('Tên người chơi').fill(n);
    if (pages.length === 1) {
      await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
      pages.code = (await p.locator('.room-code').textContent()).trim();
    } else {
      await p.getByRole('button', { name: 'Vào phòng' }).click();
      await p.getByRole('button', { name: 'Sẵn sàng' }).click();
    }
  }
  await pages[0].getByRole('button', { name: 'Bắt đầu trận' }).click();
  for (const p of pages) { await p.locator('.board').waitFor({ timeout: 40000 }); await p.evaluate(RECORD); }
  const rec = app.rooms.rooms.get(pages.code);
  const g = () => app.rooms.getGame(pages.code);
  const push = () => { g().version++; app.rooms.changed(rec); };
  const curId = g().turnOrder[g().currentTurnIndex];
  const cur = pages[g().players.findIndex((p) => p.id === curId)] ?? pages[0];
  // Thẻ mạnh, không có kỹ năng xúc xắc
  for (const p of g().players) p.cards.forEach((c, i) => (c.definitionId = ['diem-ma', 'bat-nha', 'tuu-thon-dong-tu'][i % 3]));
  g().rngState = RNG3;
  return { pages, g, push, curId, cur, others: pages.filter((p) => p !== cur), me: () => g().players.find((p) => p.id === curId) };
}
const goTo = async (r, tile) => {
  r.me().position = (tile - 3 + 28) % 28;
  r.push();
  await r.cur.waitForTimeout(300);
  await r.cur.evaluate(() => (window.__log.length = 0));
  for (const o of r.others) await o.evaluate(() => (window.__log.length = 0));
  await r.cur.getByRole('button', { name: 'Gieo xúc xắc' }).click();
};
const log = (p) => p.evaluate(() => window.__log);
const first = (l, f) => l.findIndex(f);
const seen = (p, k) => p.waitForFunction((key) => window.__log.some((x) => x[key]), k, { timeout: 20000 }).catch(() => { throw new Error(`Không thấy "${k}"`); });
const shot = (p, n) => p.screenshot({ path: `${OUT}/r21-${n}.png` }).catch(() => {});

const cases = {
  async summon() {
    const r = await room(['An', 'Binh']);
    const before = r.me().cards.length;
    await goTo(r, 1 + 0); // ô Triệu hồi
    await seen(r.cur, 'arrive');
    await r.cur.waitForTimeout(FX === 'fast' ? 100 : 900);
    await shot(r.cur, 'summon-popup');
    await seen(r.cur, 'card');
    await r.cur.waitForTimeout(FX === 'fast' ? 250 : 1300);
    await shot(r.cur, 'summon-card');
    for (const p of r.pages) {
      await p.waitForFunction(() => window.__log.some((x) => x.card) && !window.__log.at(-1).card, null, { timeout: 15000 });
      const l = await log(p);
      const a = first(l, (x) => x.arrive), c = first(l, (x) => x.card), n = first(l, (x) => x.cards[r.curId] > before), nt = first(l, (x) => /triệu hồi được/.test(x.note));
      assert(a >= 0 && c > a, 'Thẻ triệu hồi phải hiện sau popup đến ô');
      assert(!l.some((x) => x.arrive && x.card), 'Thẻ triệu hồi hiện chồng lên popup đến ô');
      assert(n > a && !l[n].arrive, 'Số thức thần đổi khi popup đến ô chưa xong');
      assert(nt === -1 || !l.slice(0, nt).every((x) => !x.arrive), 'Thông báo triệu hồi hiện trước popup');
    }
  },
  async monster() {
    const r = await room(['Chi', 'Dung']);
    const coins = r.me().coins;
    await goTo(r, 4); // ô Yêu quái
    const dlg = r.cur.getByRole('dialog', { name: 'Yêu quái' });
    await dlg.waitFor({ timeout: 20000 });
    assert(!/thức thần ẩn/i.test(await dlg.textContent()), 'Còn chữ "Thức thần ẩn"');
    await shot(r.cur, 'monster-prep');
    await dlg.getByRole('button', { name: 'Giao tranh' }).click();
    if (FX !== 'fast') {
      await r.cur.locator('.bs-cell.clash').first().waitFor({ timeout: 90000 });
      await r.cur.waitForTimeout(650);
      await shot(r.cur, 'monster-clash');
    }
    for (const p of r.pages) {
      await p.waitForFunction(() => window.__log.some((x) => x.result), null, { timeout: 90000 });
      if (p === r.cur) await shot(p, 'monster-result');
      await p.waitForFunction(() => window.__log.some((x) => x.battle) && !window.__log.at(-1).battle, null, { timeout: 40000 });
      await p.waitForTimeout(400);
      const l = await log(p);
      const b = first(l, (x) => x.battle), v = first(l, (x) => x.verdict), res = first(l, (x) => x.result), m = first(l, (x) => x.coins[r.curId] !== coins), fly = first(l, (x, i) => i > b && x.res);
      assert(l[v].badges === 6, `Phán quyết hiện khi chưa so xong 3 vị trí (${l[v].badges / 2})`);
      assert(b < v && v < res, `Kết quả phải hiện sau phán quyết (${b}/${v}/${res})`);
      assert(!l.some((x) => x.verdict && x.result), 'Bảng thưởng hiện cùng lúc với phán quyết');
      assert(r.me().coins === coins || m > res, 'Linh thạch trên bảng đổi trước khi có kết quả');
      assert(fly === -1 || fly > res, 'Linh thạch bay trước khi có kết quả');
    }
  },
  async boss() {
    const r = await room(['Em', 'Giang', 'Ha']);
    const vp0 = Object.fromEntries(r.g().players.map((p) => [p.id, p.coins]));
    await goTo(r, 7);
    const dlg = (p) => p.getByRole('dialog', { name: /Gặp Boss/ });
    // Mọi người đều phải thấy màn xếp đội (kể cả khi người khác đã đánh xong).
    await Promise.all(r.pages.map((p) => dlg(p).waitFor({ timeout: 25000 }).catch(() => { throw new Error(`${p === r.cur ? 'Người tới ô' : 'Người bị ép'} không thấy màn Gặp Boss`); })));
    await r.cur.waitForTimeout(FX === 'fast' ? 0 : 900);
    await shot(r.cur, 'boss-prep');
    await dlg(r.cur).getByRole('button', { name: 'Đánh Boss' }).click();
    await r.cur.getByRole('status', { name: 'Đang chờ' }).waitFor({ timeout: 5000 });
    await shot(r.cur, 'boss-waiting');
    assert((await r.cur.locator('.player-tag').count()) === 0, 'Màn chờ Boss không được ghi ai đang đánh');
    for (const p of r.others) await dlg(p).getByRole('button', { name: 'Đánh Boss' }).click();
    await r.cur.locator('.boss-modal .bs').waitFor({ timeout: 20000 });
    assert((await r.cur.locator('.raid-roster').count()) === 0, 'Đang đánh Boss không được hiện danh sách người khác');
    assert(!/linh thạch/.test(await r.cur.locator('.boss-modal').textContent()), 'Màn Boss còn chữ phần thưởng');
    await r.cur.waitForTimeout(FX === 'fast' ? 200 : 5200);
    await shot(r.cur, 'boss-running');
    for (const p of r.pages) {
      await p.waitForFunction(() => window.__log.some((x) => x.result), null, { timeout: 120000 });
      assert((await log(p)).some((x) => x.result && x.roster), 'Danh sách Boss thiếu người/kết quả/quân cờ');
      if (p === r.cur) await shot(p, 'boss-result');
      const l = await log(p);
      const v = first(l, (x) => x.verdict), res = first(l, (x) => x.result), m = first(l, (x) => Object.keys(vp0).some((k) => x.coins[k] !== vp0[k]));
      assert(v >= 0 && v < res, 'Boss: kết quả hiện trước phán quyết');
      assert(m === -1 || m > res, 'Boss: linh thạch đổi trước khi có kết quả');
    }
  },
  async teleport() {
    const r = await room(['Khoa', 'Linh']);
    await goTo(r, 21);
    const d = r.cur.locator('.modal[role=dialog]').last();
    await d.waitFor({ timeout: 20000 });
    await r.cur.evaluate(() => (window.__log.length = 0));
    await d.getByRole('button').first().click();
    await seen(r.cur, 'arrive');
    assert((await log(r.cur)).some((x) => /Lãnh địa/.test(x.arriveTitle)), 'Dịch chuyển tới lãnh địa phải có popup đến ô');
    await r.cur.locator('.modal-backdrop').waitFor({ timeout: 15000 });
    const l = await log(r.cur);
    const a = first(l, (x) => x.arrive);
    assert(!l.some((x, i) => i >= a && x.arrive && x.dialog), 'Hộp thoại lãnh địa hiện khi popup đến ô chưa xong');
  },
  async war() {
    const r = await room(['Minh', 'Nga']);
    const other = r.g().players.find((p) => p.id !== r.curId);
    const t = r.g().territories[0];
    t.ownerId = other.id; t.level = 1; // trấn thủ rỗng: thắng ngay
    const coins = r.me().coins;
    await goTo(r, t.tileIndex);
    await seen(r.cur, 'war');
    await r.cur.waitForFunction(() => window.__log.some((x) => x.battle), null, { timeout: 20000 });
    const l = await log(r.cur);
    const a = first(l, (x) => x.arrive), w = first(l, (x) => x.war), b = first(l, (x) => x.battle), m = first(l, (x) => x.coins[r.curId] !== coins);
    assert(a >= 0 && a < w && w < b, `Lãnh địa: thứ tự phải là popup → xâm nhập → giao tranh (${a}/${w}/${b})`);
    assert(!l.some((x) => x.arrive && x.war) && !l.some((x) => x.war && x.battle), 'Lãnh địa: các màn chồng lên nhau');
    assert(m === -1 || m > a, 'Lãnh địa: phí bị trừ trước popup đến ô');
  },
};

let code = 0;
const only = process.env.R21_ONLY?.split(',');
await Promise.all(Object.entries(cases).filter(([k]) => !only || only.includes(k)).map(async ([k, f]) => {
  try { await f(); console.log('✓', k); } catch (e) {
    code = 1;
    console.error('✗', k, e.message.split('\n').slice(0, 3).join(' '));
    for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${OUT}/r21-fail-${k}-${i}.png` }).catch(() => {});
  }
}));
if (errors.length) { code = 1; console.error('Lỗi trình duyệt:', [...new Set(errors)].slice(0, 5)); }
console.log(code ? 'E2E ROUND21 FAIL' : 'E2E ROUND21 PASS');
await browser.close();
await app.close();
process.exit(code);
