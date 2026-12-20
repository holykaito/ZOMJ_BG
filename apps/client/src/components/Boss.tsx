import type { CSSProperties } from 'react';
import { useMemo, useState } from 'react';
import { BOSS_BY_ID, BOSS_CONFIG, CARD_BY_ID, type BossView, type CardView, type GameView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';
import { BattleReplay } from './BattleReplay';
import { ElIcon, TILE_ART, UiIcon, bossArt, bossBg } from '../assets/registry';
import { SlotPicker } from './SlotPicker';
import { cardUsage } from './usage';
import { Countdown } from './Pvp';
import { assetUrl } from './ui';
import { AutoCloseButton } from './AutoClose';

/** Đợt 7g: nền riêng từng Boss qua biến CSS --boss-bg (lớp phủ tối trong round7.css giữ chữ/thẻ dễ đọc). */
const bgStyle = (bg: string | undefined) => (bg ? ({ ['--boss-bg' as string]: `url(${assetUrl(bg)})` } as CSSProperties) : undefined);

/** Nhãn giai đoạn Boss (enum nội bộ giữ nguyên). */
export const TIER_LABEL: Record<string, string> = { EARLY: 'Dễ · vòng 1–7', MID: 'Trung bình · vòng 8–15', LATE: 'Khó · vòng 16–20' };
const RES = { W: 'Thắng', L: 'Thua', T: 'Hòa' } as const;
const OVERALL = { WIN: 'THẮNG', LOSS: 'THUA', DRAW: 'HÒA' } as const;

/** Thông tin Boss: tier, 3 slot, nội tại, thưởng (công khai). */
export function BossInfo({ boss }: { boss: BossView }) {
  const def = BOSS_BY_ID.get(boss.definitionId)!;
  return (
    <div className="boss-info">
      <h3>
        🎭 {def.name} <span className={`tag tier-${boss.tierId}`}>{TIER_LABEL[boss.tierId] ?? boss.tierId}</span>
      </h3>
      <p>
        Hệ nhận diện <ElIcon element={def.element} /> {def.element} · Hộ vệ: {def.guardName}
      </p>
      <p>
        <strong>{def.traitName}.</strong> {def.description}
      </p>
      <p>
        Chiến lực: {boss.basePowers[0]} {boss.guardCounts[0] === 2 ? '(2 hộ vệ)' : ''} · <strong>{boss.basePowers[1]}</strong> (Boss) · {boss.basePowers[2]} {boss.guardCounts[1] === 2 ? '(2 hộ vệ)' : ''}
      </p>
      <p>
        Thưởng: {boss.coins} linh thạch + 2 VP + 1 thẻ SR (thắng nhiều vị trí hơn thua). Thắng Boss chính + 1 hộ vệ: +{BOSS_CONFIG.bonusCorePlusOneGuard}; thắng cả 3: +{BOSS_CONFIG.bonusSweep}. Thua: mất {BOSS_CONFIG.lossCoins} linh thạch. Ai dừng ở ô Boss bắt buộc đánh, mọi người khác bị ép đánh cùng lúc. Được thêm 1 thẻ dự bị hỗ trợ vị trí giữa.
      </p>
      {boss.state === 'DEFEATED_WAIT' && <p className="tag warn">Đã bị đánh bại — hồi sinh vòng {boss.respawnAtRound}</p>}
    </div>
  );
}

/** Hộp thoại gặp Boss (đợt 7b: BẮT BUỘC đánh, không có nút bỏ qua). Xếp 3 vị trí từ đội xuất chiến rồi đánh. */
export function BossEncounterModal({ game, onFight }: { game: GameView; onFight: (bossId: string, order: (string | null)[], support: string | null) => void }) {
  const enc = game.bossEncounter!;
  const boss = game.bosses.find((b) => b.bossInstanceId === enc.bossInstanceId)!;
  const def = BOSS_BY_ID.get(boss.definitionId)!;
  const eligible = useMemo(
    () => game.myCards.filter((c) => c.assignment.kind === 'active' && c.restUntilTurn === null).sort((a, b) => (a.assignment.kind === 'active' && b.assignment.kind === 'active' ? a.assignment.slot - b.assignment.slot : 0)),
    [game.myCards],
  );
  const [order, setOrder] = useState<(string | null)[]>(() => [0, 1, 2].map((i) => eligible[i]?.id ?? null));
  const set = (i: number, id: string | null) =>
    setOrder((o) => {
      const n = o.slice();
      if (id) n.forEach((x, j) => x === id && (n[j] = null));
      n[i] = id;
      return n;
    });
  const powerOf = (id: string | null) => (id ? CARD_BY_ID.get(game.myCards.find((c) => c.id === id)!.definitionId)!.basePower : 0);
  // Đợt 8: thẻ hỗ trợ (vị trí thứ 4) — thẻ dự bị đứng cùng thẻ ở vị trí giữa đối đầu Boss chính. Mặc định = thẻ dự bị mạnh nhất (giống server khi hết giờ).
  const reserve = useMemo(
    () =>
      BOSS_CONFIG.supportSlotEnabled
        ? game.myCards.filter((c) => c.assignment.kind === 'reserve' && c.restUntilTurn === null).sort((a, b) => CARD_BY_ID.get(b.definitionId)!.basePower - CARD_BY_ID.get(a.definitionId)!.basePower || a.id.localeCompare(b.id))
        : [],
    [game.myCards],
  );
  const [support, setSupport] = useState<string | null>(() => reserve[0]?.id ?? null);
  const supportOn = support && order[1] ? support : null;
  const count = order.filter(Boolean).length;
  const bossTotal = boss.basePowers[0] + boss.basePowers[1] + boss.basePowers[2];
  const teamTotal = order.reduce((acc, id) => acc + powerOf(id), 0) + powerOf(supportOn);
  const art = bossArt(def.id) ?? TILE_ART.boss;
  const bg = bossBg(def.id);
  const foe = (i: number) => {
    const masked = enc.maskedGuardSlot === i;
    if (i === 1)
      return (
        <div className="foe-card core">
          <div className="art-card foe-boss" role="group" aria-label={`Boss ${def.name}, chiến lực ${boss.basePowers[1]}`}>
            <img className="ac-art" src={assetUrl(art)} alt="" aria-hidden />
            <span className="foe-ribbon">BOSS</span>
            <span className="ac-plate">
              <span className="ac-name">{def.name}</span>
              <span className="ac-power" title="Chiến lực">
                <UiIcon name="battle" /> {boss.basePowers[1]}
              </span>
            </span>
          </div>
        </div>
      );
    const g = i === 0 ? 0 : 1;
    return (
      <div className="foe-card">
        <ArtCard definitionId={boss.guardCards[g]} power={boss.basePowers[i]} note={boss.guardCounts[g] > 1 ? `${boss.guardCounts[g]} hộ vệ` : undefined} />
        {masked && (
          <span className="tag warn foe-mask" title="Hải Thị Huyễn Cảnh: vị trí này có thể được cộng thêm 0–2 chiến lực bí mật">
            +0–2 ẩn
          </span>
        )}
      </div>
    );
  };
  return (
    <div className="modal-backdrop boss-dark">
      <div className={`modal boss-screen boss-tense boss-v7 ${bg ? 'boss-bg' : ''}`} style={bgStyle(bg)} role="dialog" aria-modal="true" aria-label={`Gặp Boss ${def.name}`}>
        <section className="boss-hero">
          <img className="boss-art" src={assetUrl(art)} alt="" aria-hidden />
          <div className="boss-nameplate">
            <h2>{def.name}</h2>
            <div className="boss-meta">
              <span className={`tag tier-${boss.tierId}`}>{TIER_LABEL[boss.tierId] ?? boss.tierId}</span>
              <span>
                Hệ <ElIcon element={def.element} /> {def.element}
              </span>
              <span>Hộ vệ: {def.guardName}</span>
            </div>
          </div>
          <Countdown deadline={game.deadline} />
        </section>
        <section className="boss-battle">
          <SlotPicker
            order={order}
            labels={['Vị trí 1', 'Vị trí 2', 'Vị trí 3']}
            options={eligible.map((c: CardView) => ({ id: c.id, definitionId: c.definitionId, card: c }))}
            onSet={set}
            usage={(o) => (o.card ? cardUsage(game, o.card) : undefined)}
            top={[0, 1, 2].map((i) => <div key={i}>{foe(i)}</div>)}
            middle={
              <div className="boss-vs" role="status" aria-label={`Chiến lực cơ bản: Boss ${bossTotal}, đội bạn ${teamTotal}`}>
                <span className="bv-side boss">
                  <small>Boss</small> <strong>{bossTotal}</strong>
                </span>
                <span className="bv-mid">VS</span>
                <span className="bv-side me">
                  <strong>{teamTotal}</strong> <small>Đội bạn</small>
                </span>
              </div>
            }
          />
          {BOSS_CONFIG.supportSlotEnabled && (
            <div className="boss-support" role="group" aria-label="Thẻ hỗ trợ Boss chính">
              <div className="bsu-head">
                <strong>Thẻ hỗ trợ · Vị trí 2</strong>
                <small>{order[1] ? `Cùng ${CARD_BY_ID.get(game.myCards.find((c) => c.id === order[1])!.definitionId)!.displayName} đấu Boss chính: ${powerOf(order[1])} + ${powerOf(supportOn)} = ${powerOf(order[1]) + powerOf(supportOn)} vs ${boss.basePowers[1]}` : 'Cần có thẻ ở vị trí 2 mới dùng được thẻ hỗ trợ'}</small>
              </div>
              {reserve.length === 0 ? (
                <p className="hint">Không có thẻ dự bị để hỗ trợ.</p>
              ) : (
                <div className="bsu-row">
                  <button type="button" className={`bsu-none ${supportOn ? '' : 'on'}`} aria-pressed={!supportOn} onClick={() => setSupport(null)} disabled={!order[1]}>
                    Không dùng
                  </button>
                  {reserve.map((c) => (
                    <button key={c.id} type="button" className={`bsu-card ${supportOn === c.id ? 'on' : ''}`} aria-pressed={supportOn === c.id} disabled={!order[1]} onClick={() => setSupport(supportOn === c.id ? null : c.id)}>
                      <ArtCard definitionId={c.definitionId} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        <section className="boss-foot">
          <div className="effect-box">
            <h3 className="ribbon">{def.traitName}</h3>
            <p>{def.description}</p>
            <h3 className="ribbon">Thắng / thua</h3>
            <ul className="boss-rules">
              <li>
                Thắng nhiều vị trí hơn thua: <strong>{boss.coins}</strong> linh thạch + 2 VP + 1 thẻ SR. Thắng Boss và 1 hộ vệ: +{BOSS_CONFIG.bonusCorePlusOneGuard}; thắng cả 3: +{BOSS_CONFIG.bonusSweep}.
              </li>
              <li>
                Thua: mất <strong>{BOSS_CONFIG.lossCoins}</strong> linh thạch (không ghi nợ). Hòa: không thưởng, không mất.
              </li>
              <li>Mọi người chơi khác cũng bị ép đánh Boss ngay lúc này bằng đội xuất chiến của họ (tự lấy thẻ dự bị mạnh nhất làm hỗ trợ).</li>
            </ul>
          </div>
          <div className="boss-cta">
            <button className="btn primary big" disabled={count === 0} onClick={() => onFight(boss.bossInstanceId, order, supportOn)}>
              <UiIcon name="battle" /> Đánh Boss
            </button>
            <p className="hint">Bắt buộc giao chiến. Hết giờ sẽ tự đánh với thứ tự hiện tại và thẻ dự bị mạnh nhất làm hỗ trợ. Vị trí trống tự thua.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

/** Recap công khai sau trận. */
export function BossRecapModal({ game, onClose }: { game: GameView; onClose: () => void }) {
  // Trận chính + các trận người khác bị Boss ép đánh (xem lần lượt từng trận).
  const all = [game.lastBossBattle!, ...(game.lastBossRaid ?? [])];
  const [idx, setIdx] = useState(0);
  const r = all[Math.min(idx, all.length - 1)];
  const def = BOSS_BY_ID.get(r.bossDefinitionId)!;
  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? game.outPlayers?.find((p) => p.id === id)?.name ?? '?';
  const who = nameOf(r.playerId);
  const labels = ['Cánh trái', 'Boss chính', 'Cánh phải'];
  const [doneIdx, setDoneIdx] = useState(-1);
  const done = doneIdx === idx;
  const setDone = (_: boolean) => setDoneIdx(idx);
  const mine = r.playerId === game.myId;
  const nextOne = idx + 1 < all.length ? all[idx + 1] : null;
  return (
    <div className="modal-backdrop boss-dark">
      <div className={`modal panel boss-modal bs-modal boss-tense ${bossBg(def.id) ? 'boss-bg' : ''}`} style={bgStyle(bossBg(def.id))} role="dialog" aria-modal="true" aria-label="Kết quả giao tranh Boss" onClick={(e) => e.stopPropagation()}>
        <h2>
          {bossArt(def.id) && <img className="boss-art recap-art" src={assetUrl(bossArt(def.id)!)} alt="" aria-hidden />}
          {who} vs {def.name} — {done ? <span className={`overall ${r.overall}`}>{OVERALL[r.overall]}</span> : <span className="overall DRAW">đang giao chiến…</span>}
        </h2>
        {all.length > 1 && (
          <p className="raid-banner" role="status">
            ⚠️ {def.name} kéo mọi người chơi vào trận! Trận {idx + 1}/{all.length}: {idx === 0 ? `${who} khiêu chiến Boss` : `${who} bị ép đánh Boss`}
            {idx > 0 && r.playerId === game.myId ? ' (bạn)' : ''}
          </p>
        )}
        {r.trace && (
          <BattleReplay
            key={r.battleId}
            trace={r.trace}
            sides={[
              r.slots.map((sl) => ({ defId: sl.playerDefinitionId, name: 'Trống', support: sl.supportDefinitionId ?? undefined })),
              r.slots.map((sl) => (sl.slot === 1 ? { image: bossArt(def.id) ?? TILE_ART.boss, name: def.name } : { defId: sl.bossGuardCardId ?? null, name: `${sl.bossGuardCount}× ${def.guardName}` })),
            ]}
            titles={[who, def.name]}
            slotLabels={labels}
            theme="boss"
            onDone={() => setDone(true)}
            intro={{ kicker: `Boss ${def.traitName}`, sub: def.name, art: bossArt(def.id) ?? TILE_ART.boss }}
            verdict={{ text: r.overall === 'WIN' ? (mine ? 'HẠ GỤC BOSS!' : `${who} HẠ BOSS`) : r.overall === 'LOSS' ? (mine ? 'BOSS QUÁ MẠNH…' : `${who} BẠI TRẬN`) : 'HÒA', sub: r.overall === 'WIN' && r.reward ? `+${r.reward.coins} linh thạch · +${r.reward.vp} VP` : r.overall === 'LOSS' && r.lossCoins ? `−${r.lossCoins} linh thạch` : undefined, tone: r.overall === 'DRAW' ? 'draw' : mine ? (r.overall === 'WIN' ? 'win' : 'lose') : 'draw' }}
            results={r.slots.map((sl) => (sl.result === 'W' ? '0' : sl.result === 'L' ? '1' : 'T'))}
            saved={r.slots.map((sl) => (sl.saved ? { side: 0 as const, by: sl.saved } : null))}
          />
        )}
        {!done && r.trace && <p className="hint">Hoạt ảnh đang chạy… (có thể bấm “Bỏ qua hoạt ảnh”)</p>}
        {(done || !r.trace) && <>
        <table className="recap">
          <thead>
            <tr>
              <th>Vị trí</th>
              <th>Thẻ</th>
              <th>Người chơi</th>
              <th>Boss</th>
              <th>Kết quả</th>
            </tr>
          </thead>
          <tbody>
            {r.slots.map((s) => (
              <tr key={s.slot} className={`res-${s.result}`}>
                <td>{labels[s.slot]}</td>
                <td>
                  {s.playerDefinitionId ? CARD_BY_ID.get(s.playerDefinitionId)?.displayName ?? s.playerDefinitionId : '—'}
                  {s.supportDefinitionId && <small className="sup-name"> + {CARD_BY_ID.get(s.supportDefinitionId)?.displayName} (hỗ trợ)</small>}
                </td>
                <td>
                  {s.playerBase}
                  {s.playerMods.map((m, i) => (
                    <span key={i} className={`mod ${m.amount < 0 ? 'neg' : 'pos'} ${m.blocked ? 'blocked' : ''}`} title={m.blocked ?? m.kind}>
                      {m.amount > 0 ? '+' : ''}
                      {m.amount}
                    </span>
                  ))}
                  <strong> = {s.playerFinal}</strong>
                </td>
                <td>
                  {s.bossBase}
                  {s.bossMods.map((m, i) => (
                    <span key={i} className={`mod ${m.amount < 0 ? 'neg' : 'pos'} ${m.blocked ? 'blocked' : ''}`} title={m.blocked ?? m.kind}>
                      {m.amount > 0 ? '+' : ''}
                      {m.amount}
                    </span>
                  ))}
                  <strong> = {s.bossFinal}</strong>
                </td>
                <td>{RES[s.result]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.frogSlot !== null && <p className="hint">🐸 {labels[r.frogSlot]} bị biến thành ếch: không dùng kỹ năng, -1 chiến lực.</p>}
        {r.blockedSupportSlot !== null && <p className="hint">Khói: {labels[r.blockedSupportSlot]} không nhận hỗ trợ từ đồng minh.</p>}
        {r.extraSpiders.length > 0 && <p className="hint">🕷️ Nhện bổ sung: {r.extraSpiders.map((i) => labels[i]).join(', ')} (+1 mỗi bên).</p>}
        {r.mirage && <p className="hint">Huyễn cảnh: {labels[r.mirage.slot]} nhận +{r.mirage.amount}.</p>}
        {r.reward ? (
          <p className="reward">
            Thưởng: <strong>{r.reward.coins}</strong> linh thạch ({r.reward.baseCoins} cơ bản{r.reward.bonusCoins ? ` + ${r.reward.bonusCoins} thắng Boss chính` : ''}
            {r.reward.fallbackCoins ? ` + ${r.reward.fallbackCoins} bù khi hết thẻ` : ''}), +{r.reward.vp} VP
            {r.reward.cardDefinitionId ? `, thẻ ${CARD_BY_ID.get(r.reward.cardDefinitionId)!.displayName} (${r.reward.cardRarity})` : ''}.
          </p>
        ) : (
          <p className="hint">{r.overall === 'LOSS' ? `Thua: mất ${r.lossCoins ?? 0} linh thạch.` : 'Hòa: không thưởng, không mất.'}{r.restCardId ? ' Một thẻ thua phải nghỉ đến hết lượt cá nhân kế tiếp.' : ''}</p>
        )}
        {idx === all.length - 1 && game.lastBossRaid && game.lastBossRaid.length > 0 && (
          <div className="raid-list">
            <h3 className="ribbon">Những người bị ép đánh Boss cùng lúc</h3>
            <ul>
              {game.lastBossRaid.map((x) => (
                <li key={x.battleId} className={`res-${x.overall === 'WIN' ? 'W' : x.overall === 'LOSS' ? 'L' : 'T'}`}>
                  <strong>{game.players.find((p) => p.id === x.playerId)?.name ?? '?'}</strong>: {x.slots.map((sl) => sl.result).join('/')} → {OVERALL[x.overall]}
                  {x.reward ? ` (+${x.reward.coins} linh thạch, +${x.reward.vp} VP${x.reward.cardDefinitionId ? `, thẻ ${CARD_BY_ID.get(x.reward.cardDefinitionId)!.displayName}` : ''})` : ''}
                  {x.lossCoins ? ` (−${x.lossCoins} linh thạch)` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        </>}
        <div className="modal-actions">
          {nextOne && (
            <AutoCloseButton key={`next-${idx}`} done={done || !r.trace} onClose={() => setIdx(idx + 1)} className="btn primary" label={`Trận tiếp: ${nameOf(nextOne.playerId)} bị ép đánh Boss ▶`} autoFocus />
          )}
          {nextOne ? (
            <button className="btn" onClick={onClose}>
              Đóng
            </button>
          ) : (
            <AutoCloseButton key={`close-${idx}`} done={done || !r.trace} onClose={onClose} autoFocus />
          )}
        </div>
      </div>
    </div>
  );
}
