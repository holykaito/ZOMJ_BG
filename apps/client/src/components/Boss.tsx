import { useMemo, useState } from 'react';
import { BOSS_BY_ID, BOSS_CONFIG, CARD_BY_ID, type BossView, type CardView, type GameView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';
import { BattleReplay } from './BattleReplay';
import { ElIcon, TILE_ART, UiIcon, bossArt } from '../assets/registry';
import { SlotPicker } from './SlotPicker';
import { cardUsage } from './usage';
import { Countdown } from './Pvp';
import { assetUrl } from './ui';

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
        Thưởng: {boss.coins} linh thạch + 2 VP + 1 thẻ SR (thắng nhiều vị trí hơn thua). Thắng Boss chính + 1 hộ vệ: +50; thắng cả 3: +100.
      </p>
      {boss.state === 'DEFEATED_WAIT' && <p className="tag warn">Đã bị đánh bại — hồi sinh vòng {boss.respawnAtRound}</p>}
    </div>
  );
}

/** Hộp thoại gặp Boss: xếp 3 slot từ đội xuất chiến, đánh hoặc bỏ qua. */
export function BossEncounterModal({ game, onFight, onSkip }: { game: GameView; onFight: (bossId: string, order: (string | null)[]) => void; onSkip: () => void }) {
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
  const nameOf = (id: string | null) => (id ? CARD_BY_ID.get(game.myCards.find((c) => c.id === id)!.definitionId)!.displayName : '— trống (tự thua) —');
  const powerOf = (id: string | null) => (id ? CARD_BY_ID.get(game.myCards.find((c) => c.id === id)!.definitionId)!.basePower : 0);
  const labels = ['Cánh trái', 'Boss chính', 'Cánh phải'];
  const count = order.filter(Boolean).length;

  const bossTotal = boss.basePowers[0] + boss.basePowers[1] + boss.basePowers[2];
  const teamTotal = order.reduce((acc, id) => acc + powerOf(id), 0);
  const art = bossArt(def.id) ?? TILE_ART.boss;
  const slotNames = ['Cánh trái', 'Boss chính', 'Cánh phải'];
  const guardLabel = (i: number) => (i === 1 ? def.name : `${boss.guardCounts[i === 0 ? 0 : 1]}× ${def.guardName}`);
  return (
    <div className="modal-backdrop boss-dark">
      <div className="modal boss-screen boss-tense" role="dialog" aria-modal="true" aria-label={`Gặp Boss ${def.name}`}>
        <section className="boss-hero">
          <img className="boss-art" src={assetUrl(art)} alt="" aria-hidden />
          <div className="boss-nameplate">
            <h2>{def.name}</h2>
            <div className="boss-meta">
              <span className={`tag tier-${boss.tierId}`}>{TIER_LABEL[boss.tierId] ?? boss.tierId}</span>
              <span>
                Hệ <ElIcon element={def.element} /> {def.element}
              </span>
              <span>Hộ vệ: {def.guardName} ({boss.guardCards.map((id) => CARD_BY_ID.get(id)?.displayName).join(', ')})</span>
              <Countdown deadline={game.deadline} />
            </div>
          </div>
          <div className="boss-power" title="Tổng chiến lực cơ bản của Boss">
            Chiến lực cơ bản <strong>{bossTotal}</strong>
          </div>
        </section>
        <section className="boss-battle">
          <SlotPicker
            order={order}
            labels={slotNames}
            options={eligible.map((c: CardView) => ({ id: c.id, definitionId: c.definitionId, card: c }))}
            onSet={set}
            usage={(o) => (o.card ? cardUsage(game, o.card) : undefined)}
            top={[0, 1, 2].map((i) => (
              <div key={i} className={`foe-tile ${i === 1 ? 'core' : ''}`}>
                <span className="bt-label">{slotNames[i]}</span>
                {i !== 1 && <ArtCard definitionId={boss.guardCards[i === 0 ? 0 : 1]} power={boss.basePowers[i]} className="mini guard-art" />}
                <strong>{boss.basePowers[i]}</strong>
                {enc.maskedGuardSlot === i && <span className="tag warn" title="Hải Thị Huyễn Cảnh">+0–2 ẩn</span>}
                <small>{guardLabel(i)}</small>
              </div>
            ))}
          />
        </section>
        <section className="boss-info-grid">
          <div className="effect-box">
            <h3 className="ribbon">Hiệu ứng Boss</h3>
            <p>
              <strong>{def.traitName}.</strong> {def.description}
            </p>
            <h3 className="ribbon">Điều kiện thắng và phần thưởng</h3>
            <p className="muted">
              Thắng từ 2 vị trí trở lên: {boss.coins} linh thạch + 2 VP + 1 thẻ SR. Thắng Boss chính và 1 hộ vệ: +{BOSS_CONFIG.bonusCorePlusOneGuard} linh thạch; thắng cả 3 vị trí: +{BOSS_CONFIG.bonusSweep}. Khi bạn đánh Boss, mọi người chơi khác bị ép đánh Boss cùng lúc (tự dùng đội xuất chiến).
            </p>
          </div>
          <div className="boss-side">
            <div className="team-total" role="status">
              <span>Chiến lực đội (cơ bản)</span>
              <strong>{teamTotal}</strong>
              <small>Chưa dự báo hiệu ứng, chỉ cộng chiến lực cơ bản</small>
            </div>
            <p className="hint">Vị trí trống tự thua. Quá giờ = bỏ qua Boss. Hộ vệ dùng thức thần độ hiếm theo độ khó (R / SR / SSR).</p>
            <div className="modal-actions">
              <button className="btn primary big" disabled={count === 0} onClick={() => onFight(boss.bossInstanceId, order)}>
                <UiIcon name="battle" /> Đánh Boss
              </button>
              <button className="btn" onClick={onSkip}>
                Bỏ qua
              </button>
            </div>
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
      <div className="modal panel boss-modal bs-modal boss-tense" role="dialog" aria-modal="true" aria-label="Kết quả giao tranh Boss" onClick={(e) => e.stopPropagation()}>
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
              r.slots.map((sl) => ({ defId: sl.playerDefinitionId, name: 'Trống' })),
              r.slots.map((sl) => (sl.slot === 1 ? { image: bossArt(def.id) ?? TILE_ART.boss, name: def.name } : { defId: sl.bossGuardCardId ?? null, name: `${sl.bossGuardCount}× ${def.guardName}` })),
            ]}
            titles={[who, def.name]}
            slotLabels={labels}
            theme="boss"
            onDone={() => setDone(true)}
            intro={{ kicker: `Boss ${def.traitName}`, sub: def.name, art: bossArt(def.id) ?? TILE_ART.boss }}
            verdict={{ text: r.overall === 'WIN' ? (mine ? 'HẠ GỤC BOSS!' : `${who} HẠ BOSS`) : r.overall === 'LOSS' ? (mine ? 'BOSS QUÁ MẠNH…' : `${who} BẠI TRẬN`) : 'HÒA', sub: r.overall === 'WIN' && r.reward ? `+${r.reward.coins} linh thạch · +${r.reward.vp} VP` : undefined, tone: r.overall === 'DRAW' ? 'draw' : mine ? (r.overall === 'WIN' ? 'win' : 'lose') : 'draw' }}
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
                <td>{s.playerDefinitionId ? CARD_BY_ID.get(s.playerDefinitionId)?.displayName ?? s.playerDefinitionId : '—'}</td>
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
          <p className="hint">{r.overall === 'LOSS' ? 'Thua: không mất tiền/VP.' : 'Hòa: không thưởng.'}{r.restCardId ? ' Một thẻ thua phải nghỉ đến hết lượt cá nhân kế tiếp.' : ''}</p>
        )}
        {idx === all.length - 1 && game.lastBossRaid && game.lastBossRaid.length > 0 && (
          <div className="raid-list">
            <h3 className="ribbon">Những người bị ép đánh Boss cùng lúc</h3>
            <ul>
              {game.lastBossRaid.map((x) => (
                <li key={x.battleId} className={`res-${x.overall === 'WIN' ? 'W' : x.overall === 'LOSS' ? 'L' : 'T'}`}>
                  <strong>{game.players.find((p) => p.id === x.playerId)?.name ?? '?'}</strong>: {x.slots.map((sl) => sl.result).join('/')} → {OVERALL[x.overall]}
                  {x.reward ? ` (+${x.reward.coins} linh thạch, +${x.reward.vp} VP${x.reward.cardDefinitionId ? `, thẻ ${CARD_BY_ID.get(x.reward.cardDefinitionId)!.displayName}` : ''})` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        </>}
        <div className="modal-actions">
          {nextOne && (
            <button className="btn primary" onClick={() => setIdx(idx + 1)} autoFocus>
              Trận tiếp: {nameOf(nextOne.playerId)} bị ép đánh Boss ▶
            </button>
          )}
          <button className="btn" onClick={onClose} autoFocus={!nextOne}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
