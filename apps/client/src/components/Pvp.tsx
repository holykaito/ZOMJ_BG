import { AutoCloseButton } from './AutoClose';
import { useEffect, useState, type ReactNode } from 'react';
import { BattleReplay } from './BattleReplay';
import { CARD_BY_ID, REGION_BY_ID, RULES, type CardView, type GameView, type PvpRecap } from '@zomj/game-core';
import { PawnImg } from './Pawn';
import { UiIcon, regionArt } from '../assets/registry';
import { assetUrl } from './ui';
import { ArtCard, CardBack } from './ArtCard';
import { faceOf } from './PlayerTag';
import { SlotPicker } from './SlotPicker';
import { cardUsage } from './usage';
import { Rich } from './Rich';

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
const ENCOUNTER_BLOCK: Record<string, string> = {
  BATTLE_USED: 'Lượt này bạn đã giao tranh',
  CEASEFIRE: 'Đang đình chiến',
  PAIR_USED: 'Đã đấu với người này trong vòng này',
  NO_CARDS: 'Bạn chưa có thẻ xuất chiến',
  FOE_NO_CARDS: 'Đối thủ không có thẻ xuất chiến',
};

export function EncounterModal({ game, act }: { game: GameView; act: Act }) {
  const targets = game.encounter!.targets;
  const [trade, setTrade] = useState<string | null>(null);
  if (trade) return <TradeForm game={game} targetId={trade} act={act} onBack={() => setTrade(null)} />;
  return (
    <div className="modal-backdrop">
      <div className="modal panel boss-modal" role="dialog" aria-modal="true" aria-label="Gặp mặt người chơi">
        <h2>🤝 Gặp mặt</h2>
        {targets.map((t) => {
          const p = game.players.find((x) => x.id === t.id);
          return (
            <div key={t.id} className="meet-row" style={{ ['--seat' as string]: p?.color }}>
              {p && <PawnImg characterId={p.characterId} color={p.color} className="meet-av" />}
              <div className="meet-who">
                <h3>{nm(game, t.id)}</h3>
                {!t.canChallenge && <small className="hint">⚔ {ENCOUNTER_BLOCK[t.block ?? ''] ?? 'Chưa thách đấu được'}</small>}
              </div>
              <button className="btn primary" disabled={!t.canChallenge} onClick={() => act({ type: 'challenge', targetId: t.id })}>
                Thách đấu
              </button>
              <button className="btn" onClick={() => setTrade(t.id)}>
                Giao dịch
              </button>
            </div>
          );
        })}
        <p className="hint">
          <Rich>
            Thắng: +{RULES.combat.pvpDirectReward} linh thạch, +{RULES.gameEnd.pvpWinVP} VP · thua: −{RULES.combat.pvpDirectReward} linh thạch · đối thủ {game.settings.mode === 'casual' ? 'từ chối' : 'rút lui'} trả bạn {game.settings.mode === 'casual' ? RULES.combat.declineFee : RULES.combat.retreatFee} linh thạch
          </Rich>
        </p>
        <div className="modal-actions">
          <button className="btn" onClick={() => act({ type: 'encounterSkip' })}>
            Bỏ qua
          </button>
        </div>
      </div>
    </div>
  );
}

/** Đợt 8: ô nhập linh thạch dùng được (gõ số, nút ± nhanh), giới hạn [0, max]. */
function CoinInput({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  const clamp = (n: number) => Math.max(0, Math.min(max, Math.floor(Number.isFinite(n) ? n : 0)));
  const commit = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '').slice(0, 7);
    onChange(clamp(digits === '' ? 0 : Number(digits)));
  };
  return (
    <div className="trade-coins" role="group" aria-label={label}>
      <UiIcon name="currency" label="Linh thạch" />
      <button type="button" className="btn small" onClick={() => onChange(clamp(value - 10))} disabled={value <= 0} aria-label={`${label}: bớt 10`}>−10</button>
      <input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={label} value={String(value)} onChange={(e) => commit(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn small" onClick={() => onChange(clamp(value + 10))} disabled={value >= max} aria-label={`${label}: thêm 10`}>+10</button>
      <button type="button" className="btn small" onClick={() => onChange(clamp(value + 50))} disabled={value >= max} aria-label={`${label}: thêm 50`}>+50</button>
      <small className="muted">tối đa {max}</small>
    </div>
  );
}

/** Lưới hình thẻ chọn được (bấm để chọn/bỏ). */
function TradeCards({ cards, sel, onToggle, empty }: { cards: CardView[]; sel: string[]; onToggle: (id: string) => void; empty: string }) {
  if (cards.length === 0) return <p className="hint">{empty}</p>;
  return (
    <div className="trade-cards">
      {cards.map((c) => (
        <div key={c.id} className={`trade-pick ${sel.includes(c.id) ? 'on' : ''}`}>
          <ArtCard definitionId={c.definitionId} card={c} selected={sel.includes(c.id)} onOpen={() => onToggle(c.id)} />
          {sel.includes(c.id) && <span className="trade-check" aria-hidden>✓</span>}
        </div>
      ))}
    </div>
  );
}

function TradeForm({ game, targetId, act, onBack }: { game: GameView; targetId: string; act: Act; onBack: () => void }) {
  const target = game.encounter!.targets.find((t) => t.id === targetId)!;
  const mine = game.myCards.filter((c) => c.assignment.kind === 'reserve');
  const myCoins = game.players.find((p) => p.id === game.myId)!.coins;
  const theirCoins = game.players.find((p) => p.id === targetId)?.coins ?? 0;
  const [give, setGive] = useState<string[]>([]);
  const [want, setWant] = useState<string[]>([]);
  const [giveCoins, setGiveCoins] = useState(0);
  const [wantCoins, setWantCoins] = useState(0);
  const tog = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id].slice(0, 5));
  const valid = giveCoins + give.length > 0 && wantCoins + want.length > 0;
  return (
    <div className="modal-backdrop">
      <div className="modal panel boss-modal trade-modal" role="dialog" aria-modal="true" aria-label="Đề nghị giao dịch">
        <h2>🤝 Giao dịch với {nm(game, targetId)}</h2>
        <p className="hint">Chỉ thẻ dự bị. Hai phía đều phải có đối ứng; đối thủ phải xác nhận. Bấm vào thẻ để chọn.</p>
        <div className="trade-cols">
          <section className="trade-side give">
            <h3 className="ribbon">Bạn đưa</h3>
            <TradeCards cards={mine} sel={give} onToggle={(id) => tog(give, setGive, id)} empty="Bạn không có thẻ dự bị." />
            <CoinInput label="Linh thạch bạn đưa" value={giveCoins} max={myCoins} onChange={setGiveCoins} />
          </section>
          <section className="trade-side want">
            <h3 className="ribbon">Bạn nhận</h3>
            <TradeCards cards={target.reserve ?? []} sel={want} onToggle={(id) => tog(want, setWant, id)} empty="Đối thủ không có thẻ dự bị." />
            <CoinInput label="Linh thạch bạn nhận" value={wantCoins} max={theirCoins} onChange={setWantCoins} />
          </section>
        </div>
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
  const waiting = (txt: ReactNode) => (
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
    // Mọi người xếp đội cùng lúc; đợt 22: không liệt kê ai đang đánh.
    return waiting(
      <>Đang chờ kết quả Boss…</>,
    );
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
            <Rich>Thua: mất tối đa {RULES.combat.pvpDirectReward} linh thạch. {casual ? `Từ chối phải trả ${RULES.combat.declineFee} linh thạch cho người thách đấu (thiếu thì ghi nợ).` : `Bạn có thể rút lui bằng ${RULES.combat.retreatFee} linh thạch (trả người thách đấu).`}</Rich> <Countdown deadline={game.deadline} />
          </p>
          <div className="modal-actions">
            <button className="btn primary" onClick={() => act({ type: 'respondChallenge', response: 'accept' })}>
              Chấp nhận
            </button>
            {casual ? (
              <button className="btn" onClick={() => act({ type: 'respondChallenge', response: 'decline' })}>
                Từ chối −{RULES.combat.declineFee} <UiIcon name="currency" label="linh thạch" />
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
  const side = (title: string, coins: number, defs: string[] | undefined, n: number) => (
    <section className="trade-side">
      <h3 className="ribbon">{title}</h3>
      {n > 0 ? (
        <div className="trade-cards">{(defs ?? []).map((d, i) => (d ? <ArtCard key={i} definitionId={d} /> : <div key={i} className="art-card empty-slot">?</div>))}</div>
      ) : (
        <p className="hint">Không có thẻ.</p>
      )}
      <p className="trade-coin-line">
        <UiIcon name="currency" label="Linh thạch" /> <strong>{coins}</strong>
      </p>
    </section>
  );
  return (
    <div className="modal-backdrop">
      <div className="modal panel trade-modal" role="dialog" aria-modal="true" aria-label="Đề nghị giao dịch">
        <h2>🤝 {nm(game, o.proposerId)} đề nghị giao dịch <Countdown deadline={game.deadline} /></h2>
        <div className="trade-cols">
          {side('Bạn nhận', o.giveCoins, o.giveDefinitionIds, o.giveCardIds.length)}
          {side('Bạn đưa', o.wantCoins, o.wantDefinitionIds, o.wantCardIds.length)}
        </div>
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

const TARGET_KEYS = new Set(['weaken_two_1', 'seal_weaken_adjacent_2', 'guard_ally_2', 'boost_ally_2']);
/** Phán Quan (đợt 9): chọn 1 vị trí bất kỳ của đối phương; mặc định = đối diện. */
const ENEMY_ANY_KEYS = new Set(['judge_skill_user_3']);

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
          const key = c ? CARD_BY_ID.get(c.definitionId)!.effectKey : '';
          const anyEnemy = ENEMY_ANY_KEYS.has(key);
          if (!c || (!TARGET_KEYS.has(key) && !anyEnemy)) return null;
          return (
            <label key={id} className="pair-player">
              <span className="pair-label">{CARD_BY_ID.get(c.definitionId)!.displayName}: {anyEnemy ? 'vị trí đối phương' : 'mục tiêu liền kề'}</span>
              <select value={targets[id!] ?? ''} onChange={(e) => setTargets((t) => { const n = { ...t }; if (e.target.value === '') delete n[id!]; else n[id!] = Number(e.target.value); return n; })}>
                <option value="">{anyEnemy ? `Mặc định (đối diện, vị trí ${i + 1})` : 'Mặc định (trái trước)'}</option>
                {(anyEnemy ? [0, 1, 2] : [i - 1, i + 1].filter((x) => x >= 0 && x <= 2)).map((x) => <option key={x} value={x}>Vị trí {x + 1}</option>)}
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
        <ArtCard definitionId={c.definitionId} power={c.final} base={c.base} note={c.sealed ? 'Phong ấn' : undefined} />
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
    <p><Rich>
      {r.territorySlot === null && r.outcome !== 'DRAW' && `Chuyển ${r.coinsMoved} linh thạch, +${r.vp} VP cho người thắng. `}
      {r.territorySlot === null && r.outcome === 'DRAW' && 'Hòa: không thưởng. '}
      {r.territorySlot !== null && r.outcome === 'ATTACKER' && (r.shielded ? 'Người tấn công chiến thắng, nhưng lá chắn Nhất Mục Liên giữ nguyên lãnh địa (không bị chiếm/hạ cấp). ' : r.downgraded ? `Người tấn công chiến thắng: lãnh địa bị hạ từ cấp ${r.downgraded.from} xuống cấp ${r.downgraded.to}, vẫn thuộc chủ cũ. ` : 'Người tấn công chiến thắng và có quyền tiếp quản lãnh địa. ')}
      {r.territorySlot !== null && r.outcome !== 'ATTACKER' && `Người tấn công thua: nộp thêm ${r.tollPaid}${r.tollDebt ? `, ghi nợ ${r.tollDebt}` : ''} (đã nộp phí lúc tới). `}
      {r.autoWin && '(Không có trấn thủ.)'}
          {r.absentDefinitionId && ` 🌫️ Hộ Vệ Ly Tán: ${CARD_BY_ID.get(r.absentDefinitionId)?.displayName ?? 'một thẻ trấn thủ'} vắng mặt (ô tính là trống).`}
          {r.bounty ? ` 🎯 Truy nã: người thắng nhận thêm ${r.bounty} linh thạch.` : ''}
      {r.swaps?.map((w, k) => <span key={k}> 🌫️ Yên Yên La đổi chỗ vị trí {w.slots[0] + 1} và {w.slots[1] + 1} của {w.side === 'A' ? 'bên tấn công' : 'bên phòng thủ'}.</span>)}
    </Rich></p>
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
            faces={[faceOf(game, r.attackerId), faceOf(game, r.defenderId)]}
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
            saved={r.slots.map((sl) => (sl.saved ? { side: sl.saved.side === 'A' ? (0 as const) : (1 as const), by: sl.saved.by } : sl.lightWin ? { side: sl.lightWin === 'A' ? (0 as const) : (1 as const), by: 'light' as const } : null))}
            footer={(done) => (
              <div className="bs-footer">
                <h2 className="duel-title">
                  Giao tranh — {done ? <span className={`overall ${r.outcome === 'ATTACKER' ? 'WIN' : r.outcome === 'DRAW' ? 'DRAW' : 'LOSS'}`}>{r.outcome === 'DRAW' ? 'HÒA' : `${r.outcome === 'ATTACKER' ? a : d} THẮNG`}</span> : <span className="overall DRAW">đang xử lý…</span>}
                </h2>
                {done && summary}
                {done && <div className="modal-actions">
                  <AutoCloseButton done={done} onClose={onClose} autoFocus />
                </div>}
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
          <div className="duel-row">{r.slots.map((s, i) => <div key={i} className={shown(i) ? 'reveal' : 'facedown'}>{shown(i) ? cell(s.attackerCard) : <CardBack />}</div>)}</div>
        </div>
        <div className="duel-vs" role="group" aria-label="Tổng chiến lực">
          <span className="score atk">{sum('attackerCard')}</span>
          <span className="vs">VS</span>
          <span className="score def">{sum('defenderCard')}</span>
        </div>
        <div className="duel-side def">
          <span className="duel-name">{d}</span>
          <div className="duel-row">{r.slots.map((s, i) => <div key={i} className={shown(i) ? 'reveal' : 'facedown'}>{shown(i) ? cell(s.defenderCard) : <CardBack />}</div>)}</div>
        </div>
        <ol className="slot-results" aria-label="Kết quả từng vị trí">
          {r.slots.map((s, i) => shown(i) && (
            <li key={i} className={`res-${s.result === 'A' ? 'W' : s.result === 'D' ? 'L' : 'T'}`}>
              Vị trí {i + 1}: {s.result === 'T' ? 'Hòa' : s.result === 'A' ? a : d}
            </li>
          ))}
        </ol>
        {done && <p><Rich>
          {r.territorySlot === null && r.outcome !== 'DRAW' && `Chuyển ${r.coinsMoved} linh thạch, +${r.vp} VP cho người thắng. `}
          {r.territorySlot === null && r.outcome === 'DRAW' && 'Hòa: không thưởng. '}
          {r.territorySlot !== null && r.outcome === 'ATTACKER' && (r.shielded ? 'Người tấn công chiến thắng, nhưng lá chắn Nhất Mục Liên giữ nguyên lãnh địa (không bị chiếm/hạ cấp). ' : r.downgraded ? `Người tấn công chiến thắng: lãnh địa bị hạ từ cấp ${r.downgraded.from} xuống cấp ${r.downgraded.to}, vẫn thuộc chủ cũ. ` : 'Người tấn công chiến thắng và có quyền tiếp quản lãnh địa. ')}
          {r.territorySlot !== null && r.outcome !== 'ATTACKER' && `Người tấn công thua: nộp thêm ${r.tollPaid}${r.tollDebt ? `, ghi nợ ${r.tollDebt}` : ''} (đã nộp phí lúc tới). `}
          {r.autoWin && '(Không có trấn thủ.)'}
          {r.absentDefinitionId && ` 🌫️ Hộ Vệ Ly Tán: ${CARD_BY_ID.get(r.absentDefinitionId)?.displayName ?? 'một thẻ trấn thủ'} vắng mặt (ô tính là trống).`}
          {r.bounty ? ` 🎯 Truy nã: người thắng nhận thêm ${r.bounty} linh thạch.` : ''}
      {r.swaps?.map((w, k) => <span key={k}> 🌫️ Yên Yên La đổi chỗ vị trí {w.slots[0] + 1} và {w.slots[1] + 1} của {w.side === 'A' ? 'bên tấn công' : 'bên phòng thủ'}.</span>)}
        </Rich></p>}
        {done && <div className="modal-actions">
          <AutoCloseButton done={done} onClose={onClose} autoFocus />
        </div>}
      </div>
    </div>
  );
}
