import { LevelCrest } from '../board/Board';
import { AutoCloseButton } from './AutoClose';
import { LiveArt } from './LiveArt';
import { DnDSlots } from './DnDSlots';
import { cardUsage, cardUsageInfo } from './usage';
import { useEffect, useMemo, useState } from 'react';
import { BattleReplay } from './BattleReplay';
import { CARD_BY_ID, EVENT_BY_ID, REGION_BY_ID, RULES, justAcquired, monsterWinCoins, sellPrice, type CardView, type EventStatus, type GameView } from '@zomj/game-core';
import { Card } from './Card';
import { ArtCard, CardBack } from './ArtCard';
import { ElIcon, SCENE_ART, StatusIcon, TILE_ART, UiIcon, eventArt, regionArt } from '../assets/registry';
import { assetUrl } from './ui';
import { SlotPicker } from './SlotPicker';
import { Countdown } from './Pvp';
import { faceOf } from './PlayerTag';
import { PawnImg } from './Pawn';
import { Rich } from './Rich';

type Act = (a: Record<string, unknown>) => void;

const cardName = (c: CardView) => `${CARD_BY_ID.get(c.definitionId)!.displayName} (${CARD_BY_ID.get(c.definitionId)!.basePower})`;
const discountLabel = (game: GameView, source: string) => {
  if (source === 'EVT04') return 'Ưu đãi sự kiện (-50%)';
  const c = game.myCards.find((x) => x.id === source);
  return c ? `Kỹ năng ${CARD_BY_ID.get(c.definitionId)!.displayName}` : source;
};
/** Nguồn giảm giá nâng cấp (client chỉ gợi ý; server xác thực). */
const upgradeDiscounts = (game: GameView, slot: number, cost: number) => {
  const out: { source: string; price: number }[] = [];
  if (game.statuses.some((s) => s.statusKey === 'TERRITORY_DISCOUNT' && s.targetId === game.myId)) out.push({ source: 'EVT04', price: Math.floor(cost / 2) });
  for (const c of game.myCards) {
    if (c.restUntilTurn !== null) continue;
    const k = CARD_BY_ID.get(c.definitionId)!.effectKey;
    const active = c.assignment.kind === 'active';
    if (active && k === 'upgrade_discount_100') out.push({ source: c.id, price: Math.max(0, cost - RULES.skills.upgradeDiscount) });
    if (active && k === 'attack_upgrade') out.push({ source: c.id, price: Math.max(0, cost - 60) });
  }
  return out;
};
const slotOf = (c: CardView) => (c.assignment.kind === 'active' ? c.assignment.slot : 99);
const regionName = (game: GameView, slot: number) => {
  const t = game.territories.find((x) => x.regionSlot === slot);
  return t ? `${REGION_BY_ID.get(t.regionId)!.icon} ${REGION_BY_ID.get(t.regionId)!.name}` : `Vùng ${slot + 1}`;
};

/** Hộp thoại tương tác ô đang chờ của người đang lượt. */
export function PendingModal({ game, act }: { game: GameView; act: Act }) {
  const pd = game.pending!;
  const me = game.players.find((p) => p.id === game.myId)!;
  const skip = () => act({ type: 'resolveTile' });
  const [discountSrc, setDiscountSrc] = useState<string>('');
  const eligible = useMemo(() => game.myCards.filter((c) => c.assignment.kind === 'active' && c.restUntilTurn === null && !game.statuses.some((s) => s.statusKey === 'EVENT_CARD_LOCK' && s.targetId === c.id)).sort((a, b) => slotOf(a) - slotOf(b)), [game.myCards, game.statuses]);
  const [order, setOrder] = useState<(string | null)[]>(() => [0, 1, 2].map((i) => eligible[i]?.id ?? null));
  const setSlot = (i: number, id: string | null) =>
    setOrder((o) => {
      const n = o.slice();
      if (id) n.forEach((x, j) => x === id && (n[j] = null));
      n[i] = id;
      return n;
    });

  // Đợt 10: thẻ đem ghép/đổi được (dự bị/xuất chiến, không nghỉ/khóa).
  const tradable = game.myCards.filter((c) => (c.assignment.kind === 'reserve' || c.assignment.kind === 'active') && c.restUntilTurn === null && !game.statuses.some((s) => s.statusKey === 'EVENT_CARD_LOCK' && s.targetId === c.id));
  const [fuseSel, setFuseSel] = useState<string[]>([]);
  const rarityOf = (c: CardView) => CARD_BY_ID.get(c.definitionId)!.rarity;

  let title = '';
  let body: React.ReactNode = null;
  if (pd.kind === 'fusion') {
    const inputs = pd.fusionInputs ?? RULES.specialTiles.fusion.inputCount;
    const selCards = fuseSel.map((id) => tradable.find((c) => c.id === id)).filter((c): c is CardView => !!c);
    const selRarity = selCards[0] ? rarityOf(selCards[0]) : null;
    const need = selRarity === 'R' || selRarity === 'SR' ? inputs[selRarity] : null;
    const nextOf: Record<string, string> = { R: 'SR', SR: 'SSR' };
    const keepOk = game.myCards.length - (need ?? 0) + 1 >= RULES.merchant.minCardsAfterSell;
    const toggle = (c: CardView) =>
      setFuseSel((sel) => (sel.includes(c.id) ? sel.filter((x) => x !== c.id) : selRarity && rarityOf(c) !== selRarity ? [c.id] : [...sel, c.id].slice(-(inputs[rarityOf(c) as 'R'] ?? 3))));
    title = '🔥 Điện Dung Hợp';
    body = (
      <>
        <p>
          Ghép <strong>{inputs.R} thẻ R</strong> thành 1 SR, hoặc <strong>{inputs.SR} thẻ SR</strong> thành 1 SSR ngẫu nhiên. Dùng thẻ dự bị hoặc xuất chiến (thẻ mới vào vị trí xuất chiến trống). 1 lần mỗi lần ghé. <Countdown deadline={game.deadline} />
        </p>
        <div className="pick-grid fuse-grid">
          {tradable
            .filter((c) => rarityOf(c) === 'R' || rarityOf(c) === 'SR')
            .sort((a, b) => rarityOf(a).localeCompare(rarityOf(b)) || CARD_BY_ID.get(a.definitionId)!.basePower - CARD_BY_ID.get(b.definitionId)!.basePower)
            .map((c) => (
              <button key={c.id} type="button" className={`sell-item fuse-item ${fuseSel.includes(c.id) ? 'selected' : ''}`} aria-pressed={fuseSel.includes(c.id)} onClick={() => toggle(c)}>
                <ArtCard definitionId={c.definitionId} card={c} className="pickable" usage={cardUsageInfo(game, c)} />
              </button>
            ))}
        </div>
        {!keepOk && <p className="hint">Phải giữ tối thiểu {RULES.merchant.minCardsAfterSell} thức thần sau khi dung hợp.</p>}
        <div className="modal-actions">
          <button className="btn primary" disabled={!need || selCards.length !== need || !keepOk} onClick={() => act({ type: 'fuse', cardIds: fuseSel })}>
            {need ? `Dung hợp ${selCards.length}/${need} thẻ ${selRarity} → 1 ${nextOf[selRarity!]}` : 'Chọn thẻ cùng độ hiếm'}
          </button>
          <button className="btn" onClick={skip}>
            Bỏ qua
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'arena') {
    title = '⚔️ Đấu Linh Đài';
    body = (
      <>
        <p>
          Chọn 1 đối thủ để ép giao tranh ngay, họ <strong>không được từ chối</strong>. <Countdown deadline={game.deadline} />
        </p>
        {pd.arenaTargets!.map((id) => {
          const p = game.players.find((x) => x.id === id);
          return p ? (
            <div key={id} className="meet-row" style={{ ['--seat' as string]: p.color }}>
              <PawnImg characterId={p.characterId} color={p.color} className="meet-av" />
              <div className="meet-who">
                <h3>{p.name}</h3>
                <small className="hint">{p.totalVP} VP · {p.coins} linh thạch</small>
              </div>
              <button className="btn primary" aria-label={`Ép ${p.name} giao tranh`} onClick={() => act({ type: 'arenaDuel', targetId: id })}>
                Giao tranh
              </button>
            </div>
          ) : null;
        })}
        <p className="hint">
          Thắng: +{RULES.combat.pvpDirectReward} linh thạch, +{RULES.gameEnd.pvpWinVP} VP · thua: −{RULES.combat.pvpDirectReward} linh thạch, đối thủ +{RULES.gameEnd.pvpWinVP} VP
        </p>
        <div className="modal-actions">
          <button className="btn" onClick={skip}>
            Bỏ qua
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'vault') {
    const q = pd.vaultQuote!;
    const matureAt = game.tableRound + q.rounds;
    const late = matureAt > game.maxTableRounds;
    const mine = game.players.find((x) => x.id === game.myId)?.vault ?? [];
    title = '🏦 Linh Khố';
    body = (
      <>
        <div className="vault-terms">
          <span><small>Lãi</small><b>+{Math.round(q.interestRate * 100)}%</b></span>
          <span><small>Thời gian</small><b>{q.rounds} vòng</b></span>
          <span><small>Nhận lại</small><b>vòng {matureAt}</b></span>
          <span><small>Còn chỗ</small><b>{q.slotsLeft}</b></span>
        </div>
        <p className="hint">Không rút sớm được. <Countdown deadline={game.deadline} /></p>
        {late && (
          <p className="vault-warn">⚠️ Vòng {matureAt} quá vòng cuối ({game.maxTableRounds}): nếu trận kết thúc trước, chỉ được hoàn gốc, không lãi.</p>
        )}
        {mine.length > 0 && <VaultPanel deposits={mine} round={game.tableRound} />}
        <div className="vault-tiers" role="group" aria-label="Chọn mức gửi">
          {q.amounts.map((a) => {
            const out = a + Math.floor(a * q.interestRate);
            return (
              <button key={a} className="btn primary vault-tier" disabled={me.coins < a} onClick={() => act({ type: 'vaultDeposit', amount: a })} aria-label={`Gửi ${a}, nhận ${out} ở vòng ${matureAt}`}>
                <span>Gửi <strong>{a}</strong></span>
                <span className="vt-out">→ nhận <strong>{out}</strong> <UiIcon name="currency" label="linh thạch" /></span>
                <small>+{out - a} lãi · vòng {matureAt}</small>
              </button>
            );
          })}
        </div>
        <div className="modal-actions">
          <button className="btn" onClick={skip}>
            Không gửi
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'monster') {
    title = 'Yêu quái';
    body = (
      <>
        <p>
          Đối thủ là <strong>3 thức thần ngẫu nhiên</strong> — chiến lực được giữ kín tới lúc giao tranh. Thắng nhiều vị trí hơn thua: +{monsterWinCoins(game.tableRound)} linh thạch. Slot trống tự thua. <Countdown deadline={game.deadline} />
        </p>
        <SlotPicker
          order={order}
          options={eligible.map((c) => ({ id: c.id, definitionId: c.definitionId, card: c }))}
          onSet={setSlot}
          usage={(o) => (o.card ? cardUsage(game, o.card) : undefined)}
          top={[0, 1, 2].map((i) => (
            <div key={i} className="foe-tile hidden-foe">
              <CardBack size="thumb" />
            </div>
          ))}
        />
        <div className="modal-actions">
          <button className="btn primary" disabled={!order.some(Boolean)} onClick={() => act({ type: 'monsterFight', order })}>
            Giao tranh
          </button>
          <button className="btn" onClick={skip}>
            Bỏ qua
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'merchant') {
    title = '🏮 Thương hội';
    body = (
      <>
        <p>
          Mua tối đa {RULES.merchant.maxPurchasesPerVisit} thẻ mỗi lần ghé (vào dự bị). Không mất tiền nếu không mua.
          {(pd.merchantBoughtCount ?? 0) > 0 && <span className="merchant-bought"> Đã mua {pd.merchantBoughtCount}/{RULES.merchant.maxPurchasesPerVisit}.</span>}
        </p>
        <div className="offers merchant-offers">
          {pd.merchantOffers!.map((o, i) => (
            <div key={o.definitionId} className="offer">
              <ArtCard definitionId={o.definitionId} />
              <div className="offer-info">
                <strong>{CARD_BY_ID.get(o.definitionId)?.displayName}</strong>
                <span className="offer-meta">{CARD_BY_ID.get(o.definitionId)?.rarity} · {CARD_BY_ID.get(o.definitionId)?.elements.join(', ')} · ⚔ {CARD_BY_ID.get(o.definitionId)?.basePower}</span>
                <p className="offer-effect">{CARD_BY_ID.get(o.definitionId)?.effectText}</p>
              </div>
              <button className="btn primary" disabled={me.coins < o.price} onClick={() => act({ type: 'merchantBuy', offerIndex: i })}>
                Mua {o.price} <UiIcon name="currency" label="linh thạch" />
              </button>
            </div>
          ))}
        </div>
        {game.myCards.length > RULES.merchant.minCardsAfterSell && game.myCards.some((c) => c.assignment.kind === 'reserve' && c.restUntilTurn === null) && (
          <div className="sell-box">
            <h3 className="ribbon">Bán thức thần dự bị (nhận {Math.round(RULES.merchant.sellRatio * 100)}% giá mua)</h3>
            <div className="pick-grid">
              {game.myCards
                .filter((c) => c.assignment.kind === 'reserve' && c.restUntilTurn === null)
                .map((c) => (
                  <div key={c.id} className="sell-item">
                    <ArtCard definitionId={c.definitionId} card={c} className="pickable" />
                    <button className="btn" onClick={() => act({ type: 'merchantSell', cardId: c.id })}>
                      Bán +{sellPrice(c.definitionId)} <UiIcon name="currency" label="linh thạch" />
                    </button>
                  </div>
                ))}
            </div>
            <small className="hint">Phải giữ tối thiểu {RULES.merchant.minCardsAfterSell} thức thần.</small>
          </div>
        )}
        <div className="modal-actions">
          {pd.canRefresh && (
            <button className="btn" onClick={() => act({ type: 'merchantRefresh' })}>
              Làm mới miễn phí (Thanh Oa)
            </button>
          )}
          <button className="btn" onClick={skip}>
            {(pd.merchantBoughtCount ?? 0) > 0 ? 'Rời thương hội' : 'Bỏ qua'}
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'upgrade') {
    // Đợt 9: về lãnh địa của mình -> hỏi nâng cấp ngay.
    const q = pd.upgradeQuote!;
    const opts = pd.discounts ?? [];
    const picked = opts.find((d) => d.source === discountSrc) ?? null;
    const price = picked ? picked.price : q.price;
    const t = game.territories.find((x) => x.regionSlot === pd.territorySlot);
    title = `🏯 ${regionName(game, pd.territorySlot!)}`;
    body = (
      <>
        <p>
          Bạn về lãnh địa của mình (cấp {q.level}). Nâng lên <strong>cấp {q.level + 1}</strong>: phí qua đường {RULES.territory.tollByLevel[String(q.level + 1)]} linh thạch, +{RULES.territory.vpByLevel[String(q.level + 1)] - RULES.territory.vpByLevel[String(q.level)]} VP. Mỗi lượt nâng cấp tối đa 1 lần.
        </p>
        {t && <LevelCrest level={t.level} />}
        {opts.length > 0 && (
          <label className="check">
            Giảm giá (chỉ 1 nguồn):{' '}
            <select value={discountSrc} onChange={(e) => setDiscountSrc(e.target.value)}>
              <option value="">Không dùng</option>
              {opts.map((d) => (
                <option key={d.source} value={d.source}>{discountLabel(game, d.source)} → {d.price}</option>
              ))}
            </select>
          </label>
        )}
        <div className="modal-actions">
          <button className="btn primary" disabled={me.coins < price} onClick={() => act(picked ? { type: 'upgrade', territorySlot: pd.territorySlot, discount: picked.source } : { type: 'upgrade', territorySlot: pd.territorySlot })}>
            Nâng cấp lên cấp {q.level + 1} — {price} <UiIcon name="currency" label="linh thạch" />
          </button>
          <button className="btn" onClick={skip}>
            Để sau
          </button>
        </div>
        {me.coins < price && <p className="hint">Không đủ linh thạch.</p>}
      </>
    );
  } else if (pd.kind === 'buy') {
    const q = pd.buyQuote!;
    const opts = pd.discounts ?? [];
    const picked = opts.find((d) => d.source === discountSrc) ?? null;
    const price = picked ? picked.price : q.base;
    title = `🏯 ${regionName(game, pd.territorySlot!)}`;
    body = (
      <>
        <p>Lãnh địa chưa có chủ. Mua để sở hữu cấp 1 (+1 VP, phí qua đường {RULES.territory.tollByLevel['1']} linh thạch). Lượt mua không nâng cấp được. Sau khi mua có thể phân công trấn thủ ở bước quản lý.</p>
        {opts.length > 0 && (
          <label className="check">
            Giảm giá (chỉ 1 nguồn):{' '}
            <select value={discountSrc} onChange={(e) => setDiscountSrc(e.target.value)}>
              <option value="">Không dùng</option>
              {opts.map((d) => (
                <option key={d.source} value={d.source}>{discountLabel(game, d.source)} → {d.price}</option>
              ))}
            </select>
          </label>
        )}
        <div className="modal-actions">
          <button className="btn primary" disabled={me.coins < price} onClick={() => act(picked ? { type: 'buyTerritory', discount: picked.source } : { type: 'buyTerritory' })}>
            Mua {price} <UiIcon name="currency" label="linh thạch" />
          </button>
          <button className="btn" onClick={skip}>
            Không mua
          </button>
        </div>
        {me.coins < price && <p className="hint">Không đủ linh thạch.</p>}
      </>
    );
  } else if (pd.kind === 'capture') {
    const price = pd.captureQuote!.price;
    title = `🏯 Chiến thắng ${regionName(game, pd.territorySlot!)}`;
    body = (
      <>
        <p>Bạn thắng lãnh địa cấp {game.territories.find((x) => x.regionSlot === pd.territorySlot)?.level}. Tiếp quản với {price} linh thạch (trả chủ cũ): lãnh địa lên cấp 1, trấn thủ cũ về dự bị của chủ cũ. Nếu không đủ tiền, lãnh địa trở thành vô chủ.</p>
        <div className="modal-actions">
          <button className={`btn ${me.coins < price ? 'danger' : 'primary'}`} onClick={() => act({ type: 'captureTerritory', take: true })}>
            {me.coins < price ? `Thiếu tiền (${price}): lãnh địa thành vô chủ` : `Tiếp quản ${price}`} <UiIcon name="currency" label="linh thạch" />
          </button>
          <button className="btn" onClick={() => act({ type: 'captureTerritory', take: false })}>
            Không tiếp quản
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'teleport') {
    title = '🌀 Dịch chuyển';
    body = (
      <>
        <p>Chọn 1 lãnh địa để tới (không nhận thưởng Xuất phát) hoặc bỏ qua.</p>
        <div className="modal-actions">
          {pd.teleportSlots!.map((s) => (
            <button key={s} className="btn" onClick={() => act({ type: 'teleportTo', territorySlot: s })}>
              {regionName(game, s)}
            </button>
          ))}
          <button className="btn ghost" onClick={skip}>
            Bỏ qua
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'eventPick') {
    title = '📜 Hồng Diệp — chọn 1 trong 2 sự kiện';
    body = (
      <>
        <p className="hint">Lá còn lại được đặt xuống đáy bộ bài. Quá giờ = lá đầu tiên.</p>
        <div className="modal-actions">
          {pd.pickOptions!.map((id) => (
            <button key={id} className="btn" onClick={() => act({ type: 'eventChoose', choice: id })}>
              <strong>{EVENT_BY_ID.get(id)?.name ?? id}</strong>
              <br />
              <small>{EVENT_BY_ID.get(id)?.description}</small>
            </button>
          ))}
        </div>
      </>
    );
  } else if (pd.kind === 'summonPick') {
    title = `🔮 Linh Khí Thịnh Thế — chọn 1 trong ${pd.pickOptions!.length} thẻ`;
    body = (
      <div className="offers">
        {pd.pickOptions!.map((id, i) => (
          <div key={id + i} className="offer">
            <Card card={{ id: `pick${i}`, definitionId: id, assignment: { kind: 'reserve' }, restUntilTurn: null }} />
            <button className="btn primary" onClick={() => act({ type: 'summonChoose', index: i })}>
              Giữ thẻ này
            </button>
          </div>
        ))}
      </div>
    );
  } else if (pd.kind === 'postMove') {
    title = '👣 Tu Tá Chi Nam — di chuyển sau thắng';
    body = (
      <>
        <p className="hint">Tiến 0–2 ô, không kích hoạt ô mới nhưng vẫn nhận thưởng Xuất phát nếu đi qua. Chỉ 1 lần/lượt.</p>
        <div className="modal-actions">
          {[1, 2].map((n) => (
            <button key={n} className="btn primary" onClick={() => act({ type: 'postMove', steps: n })}>
              Tiến {n} ô
            </button>
          ))}
          <button className="btn" onClick={() => act({ type: 'postMove', steps: 0 })}>
            Đứng yên
          </button>
        </div>
      </>
    );
  } else if (pd.kind === 'event') {
    const def = EVENT_BY_ID.get(pd.eventId!)!;
    title = `📜 ${def.name}`;
    const pname = (id: string) => game.players.find((p) => p.id === id)?.name ?? id;
    const label = (o: string | number) => {
      if (pd.choose === 'PLAYER') return pname(String(o));
      if (pd.choose === 'TERRITORY') return regionName(game, Number(o));
      if (pd.choose === 'ELEMENT') return `Hệ ${o}`;
      if (pd.choose === 'SWAP') {
        // EVT31: "đối thủ:thẻ của mình" — chỉ lộ tên đối thủ và thẻ của chính mình.
        const [opp, cardId] = String(o).split(':');
        const c = game.myCards.find((x) => x.id === cardId);
        return `${c ? CARD_BY_ID.get(c.definitionId)?.displayName ?? cardId : cardId} ⇄ ${pname(opp)}`;
      }
      return `${o} ô`;
    };
    const HINT: Record<string, string> = {
      PLAYER: 'Chọn người chơi mục tiêu.',
      TERRITORY: 'Chọn lãnh địa mục tiêu.',
      ELEMENT: 'Chọn hệ (từ 4 lãnh địa trên bàn).',
      SWAP: 'Chọn thẻ dự bị của bạn và đối thủ để hoán đổi (thẻ nhận về là ngẫu nhiên, cùng độ hiếm).',
      STEPS: 'Chọn số ô tiến thêm (không thưởng Xuất phát).',
    };
    body = (
      <>
        {eventArt(def.id) && <img className="event-choice-art" src={assetUrl(eventArt(def.id)!)} alt="" />}
        <p>{def.description}</p>
        <p className="hint">{HINT[pd.choose ?? 'STEPS']} Quá giờ = lựa chọn đầu tiên.</p>
        <div className="modal-actions">
          {pd.options!.map((o) => (
            <button key={String(o)} className="btn" onClick={() => act({ type: 'eventChoose', choice: o })}>
              <Rich>{label(o)}</Rich>
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <div className="modal-backdrop">
      <div className={`modal panel boss-modal ${pd.kind === 'merchant' ? 'merchant-modal' : pd.kind === 'monster' ? 'war-bg dim-art' : ''}`} style={pd.kind === 'monster' ? { ['--war-bg' as string]: `url(${assetUrl(SCENE_ART.monster)})` } : undefined} role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {body}
      </div>
    </div>
  );
}

/** Đổi đội xuất chiến, phân công trấn thủ, nâng cấp lãnh địa. */
export function ManageModal({ game, act, onClose, onlySlot }: { game: GameView; act: Act; onClose: () => void; onlySlot?: number }) {
  const me = game.players.find((p) => p.id === game.myId)!;
  const mine = game.territories.filter((t) => t.ownerId === game.myId && (onlySlot === undefined || t.regionSlot === onlySlot));
  const locked = (c: CardView) => game.statuses.some((s) => s.statusKey === 'EVENT_CARD_LOCK' && s.targetId === c.id);
  const team = [0, 1, 2].map((i) => game.myCards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i)?.id ?? null);
  // EVT30 Thiên Công Đình Trệ: server từ chối nâng cấp; tắt nút và nêu lý do.
  const upBlocked = game.statuses.some((s) => s.statusKey === 'BLOCK_TERRITORY_UPGRADE' && s.targetId === game.myId);
  const canUpgrade = game.phase === 'TURN_MANAGE' || game.phase === 'OPTIONAL_ENCOUNTER' || (game.phase === 'WAIT_ROLL' && !!game.bonusRoll?.waiting);
  const canEdit = game.currentPlayerId === game.myId && (game.phase === 'WAIT_ROLL' || game.phase === 'TURN_MANAGE');
  const [upSrc, setUpSrc] = useState<Record<number, string>>({});
  const usable = (c: CardView) => c.restUntilTurn === null && !locked(c);
  const garrisonOf = (slot: number) => game.myCards.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === slot).sort((a, b) => (a.assignment.kind === 'garrison' && b.assignment.kind === 'garrison' ? a.assignment.slot - b.assignment.slot : 0));
  // Đợt 24: mỗi lần chỉ hiện một lãnh địa (tab chọn), mở sẵn lãnh địa đang đứng.
  const [slot, setSlot] = useState<number | null>(null);
  const t = mine.find((x) => x.regionSlot === slot) ?? mine.find((x) => x.tileIndex === me.position) ?? mine[0];
  const detail = () => {
    if (!t) return null;
    const g = garrisonOf(t.regionSlot);
    const region = REGION_BY_ID.get(t.regionId);
    const cost = t.level < 3 ? RULES.territory.upgradeCosts[String(t.level + 1)] : null;
    const ups = cost !== null ? upgradeDiscounts(game, t.regionSlot, cost) : [];
    const pick = ups.find((d) => d.source === upSrc[t.regionSlot]) ?? null;
    const price = pick ? pick.price : cost;
    const power = g.reduce((a, c) => a + (CARD_BY_ID.get(c.definitionId)?.basePower ?? 0), 0);
    const here = me.position === t.tileIndex;
    const fresh = justAcquired(game, t);
    const art = region ? assetUrl(regionArt(region.id, 'md')) : null;
    return (
      <section key={t.regionSlot} className="terr-card" style={{ ['--region' as string]: region?.color ?? '#777' }}>
        <header className="terr-hero">
          {art && <img src={art} alt="" />}
          {art && <LiveArt src={art} kind="scene" />}
          <div className="terr-hero-text">
            <h3>{region && <ElIcon element={region.element} />} {region?.name ?? regionName(game, t.regionSlot)}</h3>
            <div className="terr-stats">
              <LevelCrest level={t.level} />
              <span title="Phí qua đường"><UiIcon name="currency" label="Phí qua đường" /> {RULES.territory.tollByLevel[String(t.level)]}</span>
              <span title="Tổng chiến lực trấn thủ" aria-label={`Chiến lực trấn thủ ${power}`}>⚔ {power}</span>
            </div>
          </div>
        </header>
        <DnDSlots
          compact
          order={[0, 1, 2].map((k) => g[k]?.id ?? null)}
          labels={['Trấn thủ 1', 'Trấn thủ 2', 'Trấn thủ 3']}
          cards={game.myCards.filter((c) => (c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot) || usable(c))}
          disabled={!canEdit}
          noteFor={(c) => (c.assignment.kind === 'garrison' && c.assignment.territorySlot === t.regionSlot ? undefined : cardUsage(game, c))}
          usageFor={(c) => cardUsageInfo(game, c)}
          trayTitle={canEdit ? '' : 'Chỉ đổi được trong lượt của bạn'}
          onChange={(order) => act({ type: 'setGarrison', territorySlot: t.regionSlot, cardIds: order.filter((x): x is string => !!x) })}
        />
        {cost !== null && (
          <div className="terr-up">
            {ups.length > 0 && (
              <select aria-label="Giảm giá nâng cấp" value={upSrc[t.regionSlot] ?? ''} onChange={(e) => setUpSrc((m) => ({ ...m, [t.regionSlot]: e.target.value }))}>
                <option value="">Không giảm giá</option>
                {ups.map((d) => (
                  <option key={d.source} value={d.source}>{discountLabel(game, d.source)} → {d.price}</option>
                ))}
              </select>
            )}
            <button className="btn primary" title={upBlocked ? 'Thiên Công Đình Trệ: không thể nâng cấp tới hết lượt cá nhân kế tiếp' : undefined} disabled={upBlocked || fresh || !canUpgrade || game.currentPlayerId !== game.myId || !here || me.coins < (price ?? 0)} onClick={() => act(pick ? { type: 'upgrade', territorySlot: t.regionSlot, discount: pick.source } : { type: 'upgrade', territorySlot: t.regionSlot })}>
              ▲ Nâng cấp lên cấp {t.level + 1} · {price} <UiIcon name="currency" label="linh thạch" />
            </button>
            {!here ? <small className="hint">Cần đứng tại ô này</small> : fresh && <small className="hint">Vừa sở hữu, lượt sau mới nâng cấp được</small>}
          </div>
        )}
      </section>
    );
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal panel terr-modal" role="dialog" aria-modal="true" aria-label="Quản lý lãnh địa" onClick={(e) => e.stopPropagation()}>
        <header className="terr-top">
          <h2>{onlySlot === undefined ? 'Lãnh địa' : 'Đổi trấn thủ'}</h2>
          <button className="btn" onClick={onClose} autoFocus>
            Đóng
          </button>
        </header>
        {mine.length === 0 && <p className="hint terr-empty">Bạn chưa có lãnh địa nào.</p>}
        {mine.length > 1 && (
          <div className="terr-tabs" role="tablist" aria-label="Chọn lãnh địa">
            {mine.map((x) => {
              const r = REGION_BY_ID.get(x.regionId);
              const n = garrisonOf(x.regionSlot).length;
              return (
                <button key={x.regionSlot} role="tab" aria-selected={x === t} className={`terr-tab ${x === t ? 'on' : ''}`} style={{ ['--region' as string]: r?.color ?? '#777', ...(r ? { backgroundImage: `linear-gradient(#0a0e1a55, #0a0e1acc), url(${assetUrl(regionArt(r.id, 'thumb'))})` } : {}) }} onClick={() => setSlot(x.regionSlot)}>
                  <b>{r?.name}</b>
                  <span aria-label={`Cấp ${x.level}, ${n} trấn thủ`}>{'★'.repeat(x.level) || 'Cấp 0'} <i>{'●'.repeat(n)}{'○'.repeat(3 - n)}</i></span>
                </button>
              );
            })}
          </div>
        )}
        {detail()}
      </div>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = {
  WAIVE_TOLL: 'Miễn 1 phí qua đường',
  TERRITORY_DISCOUNT: '-50% mua/nâng cấp lãnh địa',
  NEXT_BATTLE_LOSS_DRAW: 'Trận kế: vị trí thua tính hòa',
  NEXT_BATTLE_SKILL_LOCK: `Trận kế: mỗi thẻ ${Math.round(RULES.skills.markSkillLockChance * 100)}% bị khóa kỹ năng`,
  SKIP_MOVE: 'Bỏ di chuyển lượt kế',
  EVENT_CARD_LOCK: 'Thẻ bị khóa',
  BLOCK_TERRITORY_TOLL: 'Phong tỏa thu phí',
  DISABLE_REGION_BONUS: 'Tắt buff hệ lãnh địa',
  MERCHANT_DISCOUNT: 'Thương hội -50%',
  DISABLE_GUARD_COMBAT_BONUS: 'Tắt buff trấn thủ',
  FUSION_REDUCED_MATERIALS: 'Dung hợp kế: chỉ cần 2 thẻ',
  VAULT_NEXT_RATE: 'Linh Khố: lãi ưu đãi lần gửi kế',
  BLOCK_ROLL_SKILLS: 'Khóa kỹ năng xúc xắc',
  BLOCK_TERRITORY_UPGRADE: 'Không thể nâng cấp lãnh địa',
  PVP_BOUNTY: 'Bị truy nã',
  NEXT_GARRISON_SUPPRESSION: '1 trấn thủ vắng mặt lần thủ kế',
  BLOCK_DIRECT_PVP: 'Đình chiến: cấm PvP trực tiếp',
  SUMMON_EXTRA_CHOICE: 'Triệu hồi: chọn 1 trong 2',
};

/** Nhãn trạng thái; mức chiến lực và tiền truy nã lấy từ chính trạng thái. */
export function statusLabel(s: EventStatus): string {
  if (s.statusKey === 'NEXT_BATTLE_EVENT_BUFF' || s.statusKey === 'NEXT_BATTLE_EVENT_WEAKEN' || s.statusKey === 'NEXT_BATTLE_EVENT_CURSE') {
    const n = s.amount ?? (s.statusKey === 'NEXT_BATTLE_EVENT_BUFF' ? 1 : -1);
    return `Trận kế: ${n > 0 ? '+' : ''}${n} chiến lực/thẻ`;
  }
  if (s.statusKey === 'PVP_BOUNTY' && s.amount) return `Bị truy nã: ${s.amount} linh thạch`;
  return STATUS_LABEL[s.statusKey] ?? s.statusKey;
}

/** Dải trạng thái sự kiện + nợ + lá sự kiện gần nhất. */
export function StatusStrip({ game, onOpenEvents }: { game: GameView; onOpenEvents?: () => void }) {
  const mineOrGlobal = game.statuses.filter((s) => s.scope === 'GLOBAL' || s.targetId === game.myId || s.scope === 'TERRITORY' || (s.scope === 'CARD' && game.myCards.some((c) => c.id === s.targetId)));
  const ev = game.lastEvent ? EVENT_BY_ID.get(game.lastEvent.eventId) : null;
  return (
    <div className="status-strip" aria-label="Trạng thái sự kiện">
      {onOpenEvents && (
        <button className="chip ev-open" onClick={onOpenEvents} aria-label={`Xem sự kiện đang hoạt động (${game.statuses.length})`} title="Xem các sự kiện đang hoạt động">
          📜 Sự kiện <b className="ev-count">{game.statuses.length}</b>
        </button>
      )}
      {ev && (
        <span className="chip" title={game.lastEvent!.note}>
          📜 {ev.name}
        </span>
      )}
      {mineOrGlobal.map((s, i) => (
        <span key={i} className={`chip ${s.scope === 'GLOBAL' ? 'global' : ''}`} title={EVENT_BY_ID.get(s.sourceEventId)?.description}>
          <StatusIcon statusKey={s.statusKey} /><Rich>{statusLabel(s)}</Rich>
          {s.scope === 'TERRITORY' ? ` (${regionName(game, Number(s.targetId))})` : ''}
        </span>
      ))}
      {game.myDebts.length > 0 && <span className="chip warn">Nợ {game.myDebts.reduce((a, d) => a + d.amount, 0)} <UiIcon name="currency" label="linh thạch" /></span>}
    </div>
  );
}

/** Kết quả trận Yêu quái, mọi người chơi đều xem được. Người xem (không phải người đánh) tự đóng sau khi chạy xong. */
export function MonsterRecapModal({ game, onClose }: { game: GameView; onClose: () => void }) {
  const r = game.lastMonsterBattle!;
  const who = game.players.find((p) => p.id === r.playerId)?.name ?? '?';
  const mine = r.playerId === game.myId;
  const label = { WIN: 'THẮNG', LOSS: 'THUA', DRAW: 'HÒA' }[r.outcome];
  return (
    <div className="modal-backdrop">
      <div className="modal duel bs-modal war-bg dim-art" style={{ ['--war-bg' as string]: `url(${assetUrl(SCENE_ART.monster)})` }} role="dialog" aria-modal="true" aria-label="Kết quả Yêu quái" onClick={(e) => e.stopPropagation()}>
        <BattleReplay
          trace={r.trace}
          sides={[
            r.slots.map((sl) => ({ defId: sl.definitionId, name: 'Trống (tự thua)' })),
            r.slots.map((sl, i) => ({ defId: r.monsterCardIds[i], name: `Yêu quái ${r.powers[i]}` })),
          ]}
          titles={[who, 'Yêu quái']}
          faces={[faceOf(game, r.playerId), null]}
          theme="monster"
          intro={{ kicker: 'Yêu quái xuất hiện!', sub: '3 thức thần chặn đường' }}
          verdict={{ text: r.outcome === 'WIN' ? (mine ? 'CHIẾN THẮNG!' : `${who} THẮNG`) : r.outcome === 'LOSS' ? (mine ? 'THẤT BẠI' : `${who} THUA`) : 'HÒA', sub: r.outcome === 'WIN' ? `+${r.coins} linh thạch` : undefined, tone: r.outcome === 'DRAW' ? 'draw' : mine ? (r.outcome === 'WIN' ? 'win' : 'lose') : 'draw', hue: r.outcome === 'WIN' ? 'win' : r.outcome === 'LOSS' ? 'lose' : undefined }}
          results={r.slots.map((sl) => (sl.result === 'W' ? '0' : sl.result === 'L' ? '1' : 'T'))}
          saved={r.slots.map((sl) => (sl.saved ? { side: 0 as const, by: sl.saved } : sl.lightWin ? { side: 0 as const, by: 'light' as const } : null))}
          footer={(done) => (
            <div className="bs-footer">
              <h2 className="duel-title">
                {who} vs Yêu quái — {done ? <span className={`overall ${r.outcome === 'WIN' ? 'WIN' : r.outcome === 'DRAW' ? 'DRAW' : 'LOSS'}`}>{label}</span> : <span className="overall DRAW">đang xử lý…</span>}
              </h2>
              {done && r.coins > 0 && (
                <p className="recap-note">
                  <Rich>{`+${r.coins} linh thạch`}</Rich>
                </p>
              )}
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

type Deposits = GameView['players'][number]['vault'];

/** Đợt 22: khoản Linh Khố dạng thẻ nổi — đã gửi, nhận lại, còn mấy vòng (thanh tiến độ). Dùng cho tiền của mình và hộp thoại ô. */
export function VaultPanel({ deposits, round }: { deposits: Deposits; round: number }) {
  return (
    <section className="vault-panel" aria-label="Linh thạch đang gửi ở Linh Khố">
      <h3>
        <img src={assetUrl(TILE_ART.vault!)} alt="" /> Linh Khố
      </h3>
      {deposits.map((v, i) => {
        const left = v.maturesAtRound - round;
        const total = Math.max(1, v.maturesAtRound - v.depositedRound);
        return (
          <div key={i} className={`vp-item ${left <= 0 ? 'due' : ''}`}>
            <div className="vp-money">
              <span>
                <small>Đã gửi</small>
                <b>{v.amount}</b>
              </span>
              <i aria-hidden>➜</i>
              <span className="vp-out">
                <small>Nhận lại</small>
                <b>
                  {v.payout} <UiIcon name="currency" label="linh thạch" />
                </b>
              </span>
            </div>
            <div className="vp-time">
              <span className="vp-pips" aria-hidden>
                {Array.from({ length: total }, (_, k) => <i key={k} className={k < total - left ? 'on' : ''} />)}
              </span>
              <strong>{left > 0 ? `Còn ${left} vòng` : 'Nhận ở lượt tới'}</strong>
              <small>vòng {v.maturesAtRound}</small>
            </div>
          </div>
        );
      })}
    </section>
  );
}
