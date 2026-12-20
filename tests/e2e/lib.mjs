// Tiện ích E2E dùng chung: chơi 1 lượt qua UI thật, tự xử lý các hộp thoại tương tác.
/** Trả về { kinds: string[] } các hộp thoại đã gặp trong lượt. `prefer` = true: mua/giao tranh thay vì bỏ qua. */
/** Xử lý các hộp thoại ngoài lượt (thách đấu, sắp xếp đội, thẻ nghỉ, giao dịch, kết quả) trên cả 2 trang. Trả về nhãn đã xử lý. */
export async function serviceInterrupts(pages, stats = {}) {
  let did = null;
  for (const page of pages) {
    const click = async (name, label) => {
      const d = page.getByRole('dialog', { name });
      if (!(await d.count())) return false;
      const key = 'shot' + String(name);
      if (stats.OUT && !stats[key]) { stats[key] = 1; await page.screenshot({ path: stats.OUT + `m3-${String(name).replace(/[^\w]/g, '').slice(0, 14)}-${page.viewportSize().width}.png` }).catch(() => {}); }
      const b = d.last().getByRole('button', { name: label });
      if (!(await b.count()) || !(await b.first().isEnabled({ timeout: 2000 }).catch(() => false))) return false;
      try { await b.first().click({ timeout: 4000 }); } catch { return false; } // hộp thoại có thể đã tự đóng (hết giờ/đối phương khóa xong)
      stats[String(name)] = (stats[String(name)] ?? 0) + 1;
      return true;
    };
    if (await click(/Bị thách đấu/, /Chấp nhận/)) did = 'challenge';
    else if (await click(/Sắp xếp đội hình/, /Khóa đội hình/)) did = 'arrange';
    else if (await click(/Chọn thẻ nghỉ/, /.+/)) did = 'rest';
    else if (await click(/Đề nghị giao dịch/, /Đồng ý/)) did = 'trade';
    else if (await click(/Kết quả giao tranh/, /Đóng/)) did = 'recap';
    else if (await click(/Kết quả Yêu quái/, /Đóng/)) did = 'recap';
    else if (await click(/Gặp Boss/, /Đánh Boss/)) did = 'boss'; // đợt 9: mọi người đánh Boss cùng lúc
  }
  return did;
}

export async function playTurnUI(A, B, { prefer = true, onDialog, stats, useSkills = false } = {}) {
  const txt = await A.locator('.turn-card').textContent();
  const page = txt.includes('Lượt của bạn') ? A : B;
  const logBefore = await A.locator('.log li').count();
  const kinds = [];
  for (let guard = 0; guard < 80; guard++) {
    const roll = page.getByRole('button', { name: /^(Gieo xúc xắc|🎲 Gieo thêm)$/ });
    const end = page.getByRole('button', { name: 'Kết thúc lượt' });
    const cont = page.getByRole('button', { name: /^(Tiếp tục|Bỏ qua|Xác nhận ô)$/ });
    const dialog = page.getByRole('dialog');
    await page.waitForTimeout(120);
    if (await serviceInterrupts([A, B], stats)) continue;
    if (await dialog.count()) {
      const lbl = (await dialog.first().getAttribute('aria-label')) ?? '';
      if (/Gặp mặt/.test(lbl)) {
        const ch = dialog.first().getByRole('button', { name: 'Thách đấu' });
        const first = (await ch.count()) && (await ch.first().isEnabled());
        if (stats) stats.encounter = (stats.encounter ?? 0) + 1;
        await (first && prefer ? ch.first() : dialog.first().getByRole('button', { name: 'Bỏ qua' })).click();
        continue;
      }
      if (/Đang chờ|Đang sắp xếp|chờ/.test(lbl)) { await page.waitForTimeout(150); continue; }
      if (useSkills && /Chỉnh xúc xắc/.test(lbl)) {
        const opts = dialog.first().getByRole('button').filter({ hasNotText: 'Giữ nguyên' });
        if (await opts.count()) { stats.diceSkill = (stats.diceSkill ?? 0) + 1; await opts.first().click(); continue; }
      }
      if (/Chỉnh xúc xắc|Bỉ Ngạn Hoa/.test(lbl)) { await dialog.first().getByRole('button', { name: /Giữ nguyên/ }).first().click(); continue; }
      if (/Hồng Diệp|Hoa Điểu Quyển|Tu Tá/.test(lbl)) { await dialog.first().getByRole('button').first().click(); continue; }
      const label = (await dialog.first().getAttribute('aria-label')) ?? '';
      kinds.push(label);
      if (onDialog) await onDialog(page, label);
      const pick = async (re) => {
        const b = dialog.first().getByRole('button', { name: re });
        if (await b.count()) { const first = b.first(); if (await first.isEnabled()) { await first.click(); return true; } }
        return false;
      };
      let done = false;
      if (prefer && /🏯/.test(label) && Math.random() < 0.6) done = await pick(/Tuyên chiến/);
      if (!done && prefer && /Chiến thắng/.test(label)) done = await pick(/^Tiếp quản/);
      if (!done && prefer) {
        if (/Yêu quái/.test(label)) done = await pick(/Giao tranh/);
        else if (/Thương hội/.test(label)) {
          if (useSkills && (await pick(/Làm mới miễn phí/))) { stats.refresh = (stats.refresh ?? 0) + 1; await page.waitForTimeout(150); continue; }
          done = await pick(/^Mua/);
        }
        else if (/Dịch chuyển/.test(label)) done = await pick(/Lãnh địa|🏯|[A-Za-zÀ-ỹ]/);
        else if (/Boss/.test(label)) done = false;
        else done = await pick(/^Mua|Nộp phí|Tiếp tục/);
        if (!done && /Dịch chuyển/.test(label)) done = await pick(/Bỏ qua/);
      }
      // Đợt 7b: Boss bắt buộc đánh (không còn nút bỏ qua).
      if (!done && /Gặp Boss/.test(label)) done = await pick(/Đánh Boss/);
      if (!done) {
        // Hộp sự kiện: chọn mục tiêu đầu; còn lại bỏ qua.
        done = (await pick(/Bỏ qua|Không mua|Tiếp tục|Nộp phí/)) || (await pick(/.+/));
      }
      await page.waitForTimeout(80);
      continue;
    }
    if (useSkills && stats && ((await page.locator('.log').textContent()) ?? '').includes('Truy Nguyệt Thần +')) stats.face = (stats.face ?? 0) + 1;
    if (await roll.count() && (await roll.isEnabled())) { await roll.click(); await page.waitForTimeout(150); continue; }
    if (await end.count() && (await end.isEnabled())) { await end.click(); break; }
    if (await cont.count() && (await cont.first().isEnabled())) { await cont.first().click({ timeout: 2000 }).catch(() => {}); continue; }
    await page.waitForTimeout(100);
  }
  await A.waitForFunction((n) => document.querySelectorAll('.log li').length > n, logBefore, { timeout: 8000 }).catch(() => {});
  return kinds;
}
