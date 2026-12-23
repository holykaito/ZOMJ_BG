// E2E đợt 22: trận chỉ chiếu 1 lần, màn mua lãnh địa, số vòng ở tâm, Linh Khố nổi, nhật ký màu phe, chữ thừa đã bỏ.
// Server thật chạy trong tiến trình (tsx) để sắp xếp trạng thái (chỉ trong test). Chạy: npm run build && npm run test:e2e:round22
// R22_FX=normal: chạy tốc độ thật và chụp ảnh (chậm hơn).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R22_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
const FX = process.env.R22_FX ?? 'fast';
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
      claim: q('.claim'), owned: q('.zone.owned'), turning: q('.center-round.turning'), roundNum: document.querySelector('.cr-num .now')?.textContent ?? '',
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
const shot = (p, n) => p.screenshot({ path: `${OUT}/r22-${n}.png` }).catch(() => {});

/** Số lần một thứ xuất hiện (đếm số đoạn liên tục). */
const episodes = (l, f) => l.filter((x, i) => f(x) && !(i && f(l[i - 1]))).length;
/** Tỉ lệ tương phản chữ/nền theo WCAG của phần tử (nền đặc gần nhất). */
const contrast = (loc) => loc.evaluate((el) => {
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  let n = el, bg = null;
  while (n && !bg) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] === 1) bg = c; n = n.parentElement; }
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
});

const cases = {
  /** Đang xem trận thì có lượt gieo + popup ô mới: trận không được tắt rồi chiếu lại. */
  async repeat() {
    const r = await room(['An', 'Binh']);
    await goTo(r, 4);
    const dlg = r.cur.getByRole('dialog', { name: 'Yêu quái' });
    await dlg.waitFor({ timeout: 20000 });
    await dlg.getByRole('button', { name: 'Giao tranh' }).click();
    for (const p of r.pages) await seen(p, 'battle');
    const g = r.g(), o = g.players.find((p) => p.id !== r.curId);
    g.lastRoll = { ...g.lastRoll, rollId: g.lastRoll.rollId + 1, playerId: o.id, from: o.position, to: o.position + 3, value: 3 };
    o.position += 3;
    g.landing = { serial: (g.landing?.serial ?? 0) + 1, playerId: o.id, tile: o.position };
    r.push();
    for (const p of r.pages) {
      await p.waitForFunction(() => { const l = window.__log; const b = l.findLastIndex((x) => x.battle); return b >= 0 && l.length - b > 160; }, null, { timeout: 90000 }); // yên 4 giây
      const l = await log(p);
      const n = episodes(l, (x) => x.battle);
      assert(n === 1, `Màn giao tranh chiếu ${n} lần`);
      const end = l.findLastIndex((x) => x.battle);
      assert(l.slice(end).some((x) => x.arrive), 'Popup đến ô của lượt mới phải hiện sau khi trận đóng');
      assert(!l.some((x) => x.arrive && x.battle), 'Popup đến ô chồng lên màn giao tranh');
    }
  },
  async claim() {
    const r = await room(['Toàn', 'An']);
    const t = r.g().territories[0];
    await goTo(r, t.tileIndex);
    const dlg = r.cur.locator('.modal[role=dialog]').last();
    await dlg.waitFor({ timeout: 20000 });
    await dlg.getByRole('button', { name: /^Mua/ }).first().click();
    for (const p of r.pages) await seen(p, 'claim');
    if (FX !== 'fast') { for (const [i, ms] of [[1, 500], [2, 700], [3, 1300], [4, 1150]]) { await r.cur.waitForTimeout(ms); await shot(r.cur, `claim-${i}`); } }
    for (const p of r.pages) {
      await p.waitForFunction(() => window.__log.at(-1).owned && !window.__log.at(-1).claim, null, { timeout: 15000 });
      const l = await log(p);
      const c = first(l, (x) => x.claim), o = first(l, (x) => x.owned);
      assert(o > c && !l[o].claim, 'Bàn cờ đổi chủ trước khi màn mua lãnh địa chiếu xong');
      assert(episodes(l, (x) => x.claim) === 1, 'Màn mua lãnh địa chiếu hơn 1 lần');
      assert(!l.some((x) => /mua lãnh địa/.test(x.note)), 'Còn thông báo nhỏ khi mua lãnh địa');
    }
    // Nhật ký: tên đúng màu phe, không tô nhầm tên vùng/thẻ.
    await r.cur.getByRole('button', { name: 'Nhật ký', exact: true }).click();
    const names = await r.cur.locator('.log .log-name').evaluateAll((e) => e.map((x) => [x.textContent, getComputedStyle(x).backgroundColor]));
    const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
    assert(names.length >= 2 && names.every(([n, c]) => rgb(r.g().players.find((p) => p.name === n).color) === c), `Nhật ký sai màu phe: ${JSON.stringify(names)}`);
    await shot(r.cur, 'log');
  },
  async hud() {
    const r = await room(['Chi', 'Dung', 'Em']);
    const g = r.g(), me = r.me(), other = g.players.find((p) => p.id !== r.curId);
    const text = await r.cur.locator('.game').textContent();
    assert(!/Giải trí|Tranh bá|Bài sự kiện/.test(text), 'Còn chữ thừa trên màn chơi');
    g.tableRound = 5;
    me.vault = [{ amount: 300, payout: 390, depositedRound: 4, maturesAtRound: 7 }, { amount: 1000, payout: 1300, depositedRound: 5, maturesAtRound: 8 }];
    other.vault = [{ amount: 500, payout: 650, depositedRound: 3, maturesAtRound: 6 }];
    r.push();
    await seen(r.cur, 'turning');
    await r.cur.waitForTimeout(FX === 'fast' ? 100 : 1500);
    await shot(r.cur, 'round');
    await r.cur.waitForFunction(() => !window.__log.at(-1).turning && window.__log.at(-1).roundNum === '5');
    const v = await r.cur.locator('.vault-panel').textContent();
    assert(/300.*390.*Còn 2 vòng.*1000.*1300.*Còn 3 vòng/.test(v), `Linh Khố thiếu số: ${v}`);
    // Chữ Khe Nứt đọc được trên cả hai nền (lượt mình / lượt người khác).
    me.rift = { ...me.rift, failedRolls: 1 };
    r.push();
    for (const p of [r.cur, r.others[0]]) {
      const note = p.locator('.rift-note');
      await note.waitFor();
      const k = await contrast(note);
      assert(k >= 4.5, `Chữ Khe Nứt tương phản ${k.toFixed(1)}`);
    }
    await shot(r.cur, 'hud-mine');
    await shot(r.others[0], 'hud-other');
    await r.cur.getByRole('button', { name: 'Trợ giúp' }).click();
    for (const [i, t] of ['Cơ bản', 'Các ô', 'Lãnh địa', 'Giao tranh', 'Boss', 'Thức thần'].entries()) {
      await r.cur.getByRole('tab', { name: t }).click();
      await r.cur.waitForTimeout(250);
      await shot(r.cur, `help-${i + 1}`);
      const m = r.cur.locator('.help-modal');
      assert(await m.evaluate((e) => e.scrollWidth <= e.clientWidth), `Hướng dẫn "${t}" tràn ngang`);
    }
    await r.cur.setViewportSize({ width: 390, height: 844 });
    await r.cur.waitForTimeout(300);
    assert(await r.cur.locator('.help-modal').evaluate((e) => e.scrollWidth <= e.clientWidth), 'Hướng dẫn tràn ngang trên điện thoại');
    await shot(r.cur, 'help-mobile');
  },
};

let code = 0;
const only = process.env.R22_ONLY?.split(',');
await Promise.all(Object.entries(cases).filter(([k]) => !only || only.includes(k)).map(async ([k, f]) => {
  try { await f(); console.log('✓', k); } catch (e) {
    code = 1;
    console.error('✗', k, e.message.split('\n').slice(0, 3).join(' '));
    for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${OUT}/r22-fail-${k}-${i}.png` }).catch(() => {});
  }
}));
if (errors.length) { code = 1; console.error('Lỗi trình duyệt:', [...new Set(errors)].slice(0, 5)); }
console.log(code ? 'E2E ROUND22 FAIL' : 'E2E ROUND22 PASS');
await browser.close();
await app.close();
process.exit(code);
