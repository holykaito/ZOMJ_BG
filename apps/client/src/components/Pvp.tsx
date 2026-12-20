import { AutoCloseButton } from './AutoClose';
import { useEffect, useState } from 'react';
import { BattleReplay } from './BattleReplay';
import { CARD_BY_ID, REGION_BY_ID, RULES, type CardView, type GameView, type PvpRecap } from '@zomj/game-core';
import { UiIcon, regionArt } from '../assets/registry';
import { assetUrl } from './ui';
import { ArtCard } from './ArtCard';
import { SlotPicker } from './SlotPicker';
import { cardUsage } from './usage';

type Act = (a: Record<string, unknown>) => void;
const nm = (game: GameView, id: string) => game.players.find((p) => p.id === id)?.name ?? '?';
const cname = (definitionId: string) => `${CARD_BY_ID.get(definitionId)!.displayName} (${CARD_BY_ID.get(definitionId)!.basePower})`;
const myCard = (game: GameView, id: string | null) => (id ? game.myCards.find((c) => c.id === id) : undefined);

export function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const s = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <span className={`timer ${s <= 5 ? 'low' : ''}`}><UiIcon name="timer" /> {s}s</span>;
}

/** Gặp mặt: người đang lượt chọn bỏ qua / thách đấu / giao dịch. */
export function EncounterModal({ game, act }: { game: GameView; act: Act }) {
  const targets = game.encounter!.targets;
  const [trade, setTrade] = useState<string | null>(null);
  if (trade) return <TradeForm game={game} targetId={trade} act={act} onBack={() => setTrade(null)} />;
  return (
    <div className="modal-backdrop">
      <div className="modal panel boss-modal" role="dialog" aria-modal="true" aria-label="Gặp mặt người chơi">
        <h2>🤝 Gặp mặt</h2>
        <p>Bạn dừng cùng ô với người khác. Chọn tối đa một đối thủ và một hành động (quá giờ = bỏ qua). Thua trận trực tiếp mất tối đa {RULES.combat.pvpDirectReward} linh thạch, thắng +{RULES.gameEnd.pvpWinVP} VP.</p>
        {game.settings.mode === 'casual' ? <p className="hint">Phòng Giải trí: đối thủ có thể từ chối miễn phí.</p> : <p className="hint">Phòng Tranh bá: đối thủ phải đánh hoặc trả {RULES.combat.retreatFee} linh thạch để rút lui.</p>}
        {targets.map((t) => (
          <div key={t.id} className="terr-manage">
            <h3>{nm(game, t.id)}</h3>
            <div className="modal-actions">
              <button className="btn primary" disabled={!t.canChallenge} onClick={() => act({ type: 'challenge', targetId: t.id })}>
                Thách đấu
              </button>
              <button className="btn" onClick={() => setTrade(t.id)}>
                Giao dịch
              </button>
              {(game.encounter!.stealCards ?? []).length > 0 && (
                <button className="btn" onClick={() => act({ type: 'encounterSteal', targetId: t.id, cardId: game.encounter!.stealCards![0] })}>
                  Nguyệt Dẫn (lấy tối đa 30)
                </button>
              )}
            </div>
            {!t.canChallenge && <p className="hint">Không thể thách đấu (thiếu thẻ xuất chiến hoặc đã giao tranh với người này vòng này).</p>}
          </div>
        ))}
        <div className="modal-actions">
          <button className="btn" onClick={() => act({ type: 'encounterSkip' })} autoFocus>
            Bỏ qua
          </button>
        </div>
      </div>
    </div>
  );
}

function TradeForm({ game, targetId, act, onBack }: { game: GameView; targetId: string; act: Act; onBack: () => void }) {
  const target = game.encounter!.targets.find((t) => t.id === targetId)!;
  const mine = game.myCards.filter((c) => c.assignment.kind === 'reserve');
  const [give, setGive] = useState<string[]>([]);
  const [want, setWant] = useState<string[]>([]);
  const [giveCoins, setGiveCoins] = useState(0);
  const [wantCoins, setWantCoins] = useState(0);
  const tog = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id].slice(0, 5));
  const valid = giveCoins + give.length > 0 && wantCoins + want.length > 0;
  const list = (cards: CardView[], sel: string[], set: (v: string[]) => void) =>
    cards.length === 0 ? <p className="hint">Không có thẻ dự bị.</p> : cards.map((c) => (
      <label key={c.id} className="check">
        <input type="checkbox" checked={sel.includes(c.id)} onChange={() => tog(sel, set, c.id)} /> {cname(c.definitionId)}
      </label>
    ));
  return (
    <div className="modal-backdrop">
      <div className="modal panel boss-modal" role="dialog" aria-modal="true" aria-label="Đề nghị giao dịch">
        <h2>Giao dịch với {nm(game, targetId)}</h2>
        <p className="hint">Chỉ thẻ dự bị. Hai phía đều phải có đối ứng; đối thủ phải xác nhận.</p>
        <h3>Bạn đưa</h3>
        {list(mine, give, setGive)}
        <label className="check">
          Linh thạch <input type="number" min={0} max={Math.min(100000, game.players.find((p) => p.id === game.myId)!.coins)} value={giveCoins} onChange={(e) => setGiveCoins(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
        </label>
        <h3>Bạn nhận</h3>
        {list(target.reserve ?? [], want, setWant)}
        <label className="check">
          Linh thạch <input type="number" min={0} max={100000} value={wantCoins} onChange={(e) => setWantCoins(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
        </label>
        <div className="modal-actions">
          <button className="btn primary" disabled={!valid} onClick={() => act({ type: 'proposeTrade', targetId, giveCoins, giveCardIds: give, wantCoins, wantCardIds: want })}>
            Gửi đề nghị
          </button>
          <button className="btn" onClick={onBack}>
            Quay lại
          </button>
        </div>
      </div>
    </div>
  );
}

/** Phản hồi/chờ các interrupt: thách đấu, sắp xếp đội, thẻ nghỉ, giao dịch. */
export function InterruptModal({ game, act }: { game: GameView; act: Act }) {
  const it = game.interrupt!;
  const me = game.myId!;
  const mineWait = it.awaiting.includes(me);
  const waiting = (txt: string) => (
    <div className="modal-backdrop">
      <div className="modal panel" role="status" aria-label="Đang chờ">
        <p>
          {txt} <Countdown deadline={game.deadline} />
        </p>
      </div>
    </div>
  );
  if (it.kind === 'bossRaid') {
    if (mineWait) return null; // màn xếp đội Boss hiện ở GameScreen
    return waiting(`${nm(game, it.bossRaidQueue![0])} đang xếp đội đánh Boss…`);
  }
  if (it.kind === 'challenge') {
    if (!mineWait) return waiting(`${nm(game, it.defenderId!)} đang trả lời lời thách đấu của ${nm(game, it.challengerId!)}…`);
    const casual = game.settings.mode === 'casual';
    const me0 = game.players.find((p) => p.id === me)!;
    return (
      <div className="modal-backdrop">
        <div className="modal panel" role="dialog" aria-modal="true" aria-label="Bị thách đấu">
          <h2><UiIcon name="battle" /> {nm(game, it.challengerId!)} thách đấu bạn</h2>
          <p>
            Thua: mất tối đa {RULES.combat.pvpDirectReward} linh thạch. {casual ? 'Bạn có thể từ chối miễn phí.' : `Bạn có thể rút lui bằng ${RULES.combat.retreatFee} linh thạch (trả người thách đấu).`} <Countdown deadline={game.deadline} />
          </p>
          <div className="modal-actions">
            <button className="btn primary" onClick={() => act({ type: 'respondChallenge', response: 'accept' })}>
              Chấp nhận
            </button>
            {casual ? (
              <button className="btn" onClick={() => act({ type: 'respondChallenge', response: 'decline' })}>
                Từ chối
              </button>
            ) : (
              <button className="btn" disabled={me0.coins < RULES.combat.retreatFee} onClick={() => act({ type: 'respondChallenge', response: 'retreat' })}>
                Rút lui −{RULES.combat.retreatFee} <UiIcon name="currency" label="linh thạch" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
  if (it.kind === 'arrange') return <Arrange game={game} act={act} />;
  if (it.kind === 'preview') {
    if (!mineWait) return waiting('Người bị thách đấu đang dùng Bỉ Ngạn Hoa…');
    return <PreviewSwap game={game} act={act} />;
  }
  if (it.kind === 'rest') {
    if (it.restPlayerId !== me) return waiting(`${nm(game, it.restPlayerId!)} chọn thẻ cho nghỉ…`);
    return (
      <div className="modal-backdrop">
        <div className="modal panel" role="dialog" aria-modal="true" aria-label="Chọn thẻ nghỉ">
          <h2>Bạn thua trận</h2>
          <p>
            Chọn 1 thẻ thất bại cho nghỉ đến hết lượt cá nhân kế tiếp. <Countdown deadline={game.deadline} />
          </p>
          <div className="modal-actions">
            {(it.restCandidates ?? []).map((id) => (
              <button key={id} className="btn" onClick={() => act({ type: 'chooseRest', cardId: id })}>
                {myCard(game, id) ? cname(myCard(game, id)!.definitionId) : id}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
  // trade
  if (!it.trade || !mineWait) return waiting('Đang chờ xác nhận giao dịch…');
  const o = it.trade;
  const mineCards = (ids: string[]) => ids.map((id) => myCard(game, id)).filter(Boolean).map((c) => cname(c!.definitionId));
  return (
    <div className="modal-backdrop">
      <div className="modal panel" role="dialog" aria-modal="true" aria-label="Đề nghị giao dịch">
        <h2>🤝 {nm(game, o.proposerId)} đề nghị giao dịch</h2>
        <p>
          Họ đưa: {o.giveCoins} <UiIcon name="currency" label="linh thạch" />{o.giveCardIds.length ? ` + ${o.giveCardIds.length} thẻ` : ''}. Họ muốn: {o.wantCoins} <UiIcon name="currency" label="linh thạch" />{o.wantCardIds.length ? ` + ${mineCards(o.wantCardIds).join(', ') || `${o.wantCardIds.length} thẻ`} của bạn` : ''}. <Countdown deadline={game.deadline} />
        </p>
        <div className="modal-actions">
          <button className="btn primary" onClick={() => act({ type: 'respondTrade', accept: true })}>
            Đồng ý
          </button>
          <button className="btn" onClick={() => act({ type: 'respondTrade', accept: false })}>
            Từ chối
          </button>
        </div>
      </div>
    </div>
  );
}

const TARGET_KEYS = new Set(['weaken_two_1', 'seal_weaken_adjacent_2', 'guard_ally_2', 'boost_ally_2', 'cleanse_ally', 'summon_choose_2_protect']);

/** Bỉ Ngạn Hoa: xem 1 thẻ đối diện, đổi chỗ 2 đồng minh (tùy chọn). */
function PreviewSwap({ game, act }: { game: GameView; act: Act }) {
  const it = game.interrupt!;
  const lineup = it.myLineup ?? [null, null, null];
  const [a, setA] = useState(0);
  const [b, setB] = useState(1);
  const def = it.previewDefinitionId ? CARD_BY_ID.get(it.previewDefinitionId) : null;
  return (
    <div className="modal-backdrop">
      <div className="modal panel boss-modal" role="dialog" aria-modal="true" aria-label="Bỉ Ngạn Hoa">
        <h2>🌸 Bỉ Ngạn Hoa</h2>
        <p>
          Vị trí {(it.previewSlot ?? 0) + 1} của đối thủ: <strong>{def ? `${def.displayName} (${def.basePower})` : 'trống'}</strong>. Bạn có thể đổi chỗ 2 thẻ của mình. <Countdown deadline={game.deadline} />
        </p>
        <div className="boss-pairs">
          {[a, b].map((v, k) => (
            <label key={k} className="pair-player">
              <span className="pair-label">Đổi vị trí {k + 1}</span>
              <select value={v} onChange={(e) => (k === 0 ? setA : setB)(Number(e.target.value))}>
                {lineup.map((id, i) => <option key={i} value={i}>Vị trí {i + 1}{id ? ` — ${myCard(game, id) ? cname(myCard(game, id)!.definitionId) : ''}` : ' (trống)'}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button className="btn primary" disabled={a === b} onClick={() => act({ type: 'previewSwap', swap: [a, b] })}>
            Đổi chỗ
          </button>
          <button className="btn" onClick={() => act({ type: 'previewSwap', swap: null })}>
            Giữ nguyên
          </button>
        </div>
      </div>
    </div>
  );
}

function Arrange({ game, act }: { game: GameView; act: Act }) {
  const it = game.interrupt!;
  const me = game.myId!;
  const inBattle = me === it.attackerId || me === it.defenderId;
  const pool = it.myPool ?? [];
  const [order, setOrder] = useState<(string | null)[]>(it.myLineup ?? [null, null, null]);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const set = (i: number, id: string | null) =>
    setOrder((o) => {
      const n = o.slice();
      if (id) n.forEach((x, j) => x === id && (n[j] = null));
      n[i] = id;
      return n;
    });
  const where = it.territorySlot != null ? ` — lãnh địa ${REGION_BY_ID.get(game.territories.find((t) => t.regionSlot === it.territorySlot)!.regionId)!.name}` : '';
  const title = `⚔️ ${nm(game, it.attackerId!)} vs ${nm(game, it.defenderId!)}${where}`;
  const arrRegion = it.territorySlot != null ? game.territories.find((t) => t.regionSlot === it.territorySlot)?.regionId : undefined;
  const arrBg = arrRegion ? regionArt(arrRegion) : null;
  if (!inBattle || it.locked?.includes(me)) {
    return (
      <div className="modal-backdrop">
        <div className="modal panel" role="status" aria-label="Đang sắp xếp đội">
          <h2>{title}</h2>
          <p>
            {inBattle ? 'Bạn đã khóa đội. ' : ''}Đang chờ {it.awaiting.map((id) => nm(game, id)).join(', ')} khóa đội hình… <Countdown deadline={game.deadline} />
          </p>
          <p className="hint">Chỉ trạng thái "đã khóa" được công khai, thứ tự thẻ chỉ lộ khi lật.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="modal-backdrop">
      <div className={`modal panel boss-modal ${arrBg ? 'war-bg' : ''}`} style={arrBg ? { ['--war-bg' as string]: `url(${assetUrl(arrBg)})` } : undefined} role="dialog" aria-modal="true" aria-label="Sắp xếp đội hình">
        <h2>{title}</h2>
        <p>
          Sắp xếp 3 vị trí (bí mật, chỉ dùng thẻ đã chốt khi thách đấu). Slot trống tự thua. <Countdown deadline={game.deadline} />
        </p>
        <SlotPicker order={order} options={pool.flatMap((id) => { const c = myCard(game, id); return c ? [{ id, definitionId: c.definitionId, card: c }] : []; })} onSet={set} usage={(o) => (o.card ? cardUsage(game, o.card) : undefined)} />
        {order.map((id, i) => {
          const c = myCard(game, id);
          if (!c || !TARGET_KEYS.has(CARD_BY_ID.get(c.definitionId)!.effectKey)) return null;
          return (
            <label key={id} className="pair-player">
              <span className="pair-label">{CARD_BY_ID.get(c.definitionId)!.displayName}: mục tiêu liền kề</span>
              <select value={targets[id!] ?? ''} onChange={(e) => setTargets((t) => { const n = { ...t }; if (e.target.value === '') delete n[id!]; else n[id!] = Number(e.target.value); return n; })}>
                <option value="">Mặc định (trái trước)</option>
                {[i - 1, i + 1].filter((x) => x >= 0 && x <= 2).map((x) => <option key={x} value={x}>Vị trí {x + 1}</option>)}
              </select>
            </label>
          );
        })}
        <div className="modal-actions">
          <button className="btn primary" disabled={!order.some(Boolean)} onClick={() => act({ type: 'lockLineup', order, ...(Object.keys(targets).length ? { targets } : {}) })}>
            Khóa đội hình
          </button>
        </div>
      </div>
    </div>
  );
}

/** Kết quả công khai sau lật. */
export function PvpRecapModal({ game, onClose }: { game: GameView; onClose: () => void }) {
  const r: PvpRecap = game.lastPvpBattle!;
  const a = nm(game, r.attackerId);
  const d = nm(game, r.defenderId);
  type RC = PvpRecap['slots'][number]['attackerCard'];
  const cell = (c: RC) =>
    c ? (
      <div className="recap-card">
        <ArtCard definitionId={c.definitionId} power={c.final} note={c.sealed ? 'Phong ấn' : undefined} />
        {c.mods.length > 0 && (
          <small className="mods" title={c.mods.map((m) => `${m.label} ${m.amount > 0 ? '+' : ''}${m.amount}`).join(', ')}>
            {c.base}
            {c.mods.map((m, i) => (
              <span key={i} className={m.amount < 0 ? 'neg' : 'pos'}>
                {m.amount > 0 ? '+' : ''}
                {m.amount}
              </span>
            ))}
          </small>
        )}
      </div>
    ) : (
      <div className="recap-card">
        <div className="art-card empty-slot">Trống</div>
      </div>
    );
  // Lật lần lượt từng vị trí (chỉ trình diễn; dữ liệu đã chốt từ server). Giảm chuyển động: hiện hết ngay.
  const [step, setStep] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? r.slots.length + 1 : 0));
  useEffect(() => {
    if (step > r.slots.length) return;
    const t = setTimeout(() => setStep((x) => x + 1), step === 0 ? 700 : 900);
    return () => clearTimeout(t);
  }, [step, r.slots.length]);
  const done = step > r.slots.length;
  const shown = (i: number) => step > i;
  const sum = (side: 'attackerCard' | 'defenderCard') => r.slots.reduce((acc, s, i) => acc + (shown(i) ? s[side]?.final ?? 0 : 0), 0);
  const summary = (
    <p>
      {r.territorySlot === null && r.outcome !== 'DRAW' && `Chuyển ${r.coinsMoved} linh thạch, +${r.vp} VP cho người thắng. `}
      {r.territorySlot === null && r.outcome === 'DRAW' && 'Hòa: không thưởng. '}
      {r.territorySlot !== null && r.outcome === 'ATTACKER' && (r.downgraded ? `Người tấn công chiến thắng: lãnh địa bị hạ từ cấp ${r.downgraded.from} xuống cấp ${r.downgraded.to}, vẫn thuộc chủ cũ. ` : 'Người tấn công chiến thắng và có quyền tiếp quản lãnh địa. ')}
      {r.territorySlot !== null && r.outcome !== 'ATTACKER' && `Người tấn công thua: nộp thêm ${r.tollPaid}${r.tollDebt ? `, ghi nợ ${r.tollDebt}` : ''} (đã nộp phí lúc tới). `}
      {r.autoWin && '(Không có trấn thủ.)'}
    </p>
  );
  const warRegion = r.territorySlot !== null ? game.territories.find((t) => t.regionSlot === r.territorySlot)?.regionId : undefined;
  const warBg = warRegion ? regionArt(warRegion) : null;
  if (r.trace) {
    const cells = (side: 'attackerCard' | 'defenderCard') => r.slots.map((sl) => ({ defId: sl[side]?.definitionId ?? null, name: 'Trống', note: sl[side]?.sealed ? 'Phong ấn' : undefined }));
    return (
      <div className="modal-backdrop">
        <div className={`modal duel bs-modal ${warBg ? 'war-bg' : ''}`} style={warBg ? { ['--war-bg' as string]: `url(${assetUrl(warBg)})` } : undefined} role="dialog" aria-modal="true" aria-label="Kết quả giao tranh" onClick={(e) => e.stopPropagation()}>
          <BattleReplay
            trace={r.trace}
            sides={[cells('attackerCard'), cells('defenderCard')]}
            titles={[a, d]}
            theme="pvp"
            intro={{ kicker: r.territorySlot !== null ? 'Chiến tranh lãnh địa' : 'Giao tranh', sub: r.territorySlot !== null ? REGION_BY_ID.get(game.territories.find((t) => t.regionSlot === r.territorySlot)?.regionId ?? '')?.name : undefined }}
            verdict={(() => {
              const winner = r.outcome === 'ATTACKER' ? a : r.outcome === 'DEFENDER' ? d : null;
              const mineId = game.myId;
              const iWon = (r.outcome === 'ATTACKER' && mineId === r.attackerId) || (r.outcome === 'DEFENDER' && mineId === r.defenderId);
              const involved = mineId === r.attackerId || mineId === r.defenderId;
              if (!winner) return { text: 'HÒA', tone: 'draw' as const };
              return { text: involved ? (iWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI') : `${winner} THẮNG`, sub: `Tỉ số ${Math.max(r.attackerWins, r.defenderWins)}–${Math.min(r.attackerWins, r.defenderWins)}`, tone: involved ? (iWon ? ('win' as const) : ('lose' as const)) : ('draw' as const) };
            })()}
            results={r.slots.map((sl) => (sl.result === 'A' ? '0' : sl.result === 'D' ? '1' : 'T'))}
            saved={r.slots.map((sl) => (sl.saved ? { side: sl.saved.side === 'A' ? (0 as const) : (1 as const), by: sl.saved.by } : null))}
            footer={(done) => (
              <div className="bs-footer">
                <h2 className="duel-title">
                  Giao tranh — {done ? <span className={`overall ${r.outcome === 'ATTACKER' ? 'WIN' : r.outcome === 'DRAW' ? 'DRAW' : 'LOSS'}`}>{r.outcome === 'DRAW' ? 'HÒA' : `${r.outcome === 'ATTACKER' ? a : d} THẮNG`}</span> : <span className="overall DRAW">đang xử lý…</span>}
                </h2>
                {done && summary}
                <div className="modal-actions">
                  <AutoCloseButton done={done} onClose={onClose} autoFocus />
                </div>
              </div>
            )}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="modal-backdrop">
      <div className="modal duel" role="dialog" aria-modal="true" aria-label="Kết quả giao tranh" onClick={(e) => e.stopPropagation()}>
        <h2 className="duel-title">
          Giao tranh — {done ? <span className={`overall ${r.outcome === 'ATTACKER' ? 'WIN' : r.outcome === 'DRAW' ? 'DRAW' : 'LOSS'}`}>{r.outcome === 'DRAW' ? 'HÒA' : `${r.outcome === 'ATTACKER' ? a : d} THẮNG`}</span> : <span className="overall DRAW">đang so chiến lực…</span>}
        </h2>
        <div className="duel-side atk">
          <span className="duel-name">{a}</span>
          <div className="duel-row">{r.slots.map((s, i) => <div key={i} className={shown(i) ? 'reveal' : 'facedown'}>{shown(i) ? cell(s.attackerCard) : <div className="art-card empty-slot">?</div>}</div>)}</div>
        </div>
        <div className="duel-vs" role="group" aria-label="Tổng chiến lực">
          <span className="score atk">{sum('attackerCard')}</span>
          <span className="vs">VS</span>
          <span className="score def">{sum('defenderCard')}</span>
        </div>
        <div className="duel-side def">
          <span className="duel-name">{d}</span>
          <div className="duel-row">{r.slots.map((s, i) => <div key={i} className={shown(i) ? 'reveal' : 'facedown'}>{shown(i) ? cell(s.defenderCard) : <div className="art-card empty-slot">?</div>}</div>)}</div>
        </div>
        <ol className="slot-results" aria-label="Kết quả từng vị trí">
          {r.slots.map((s, i) => shown(i) && (
            <li key={i} className={`res-${s.result === 'A' ? 'W' : s.result === 'D' ? 'L' : 'T'}`}>
              Vị trí {i + 1}: {s.result === 'T' ? 'Hòa' : s.result === 'A' ? a : d}
            </li>
          ))}
        </ol>
        {done && <p>
          {r.territorySlot === null && r.outcome !== 'DRAW' && `Chuyển ${r.coinsMoved} linh thạch, +${r.vp} VP cho người thắng. `}
          {r.territorySlot === null && r.outcome === 'DRAW' && 'Hòa: không thưởng. '}
          {r.territorySlot !== null && r.outcome === 'ATTACKER' && (r.downgraded ? `Người tấn công chiến thắng: lãnh địa bị hạ từ cấp ${r.downgraded.from} xuống cấp ${r.downgraded.to}, vẫn thuộc chủ cũ. ` : 'Người tấn công chiến thắng và có quyền tiếp quản lãnh địa. ')}
          {r.territorySlot !== null && r.outcome !== 'ATTACKER' && `Người tấn công thua: nộp thêm ${r.tollPaid}${r.tollDebt ? `, ghi nợ ${r.tollDebt}` : ''} (đã nộp phí lúc tới). `}
          {r.autoWin && '(Không có trấn thủ.)'}
        </p>}
        <div className="modal-actions">
          <AutoCloseButton done={done} onClose={onClose} autoFocus />
        </div>
      </div>
    </div>
  );
}
