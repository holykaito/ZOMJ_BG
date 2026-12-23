import { useEffect, useRef, useState } from 'react';
import { CARD_BY_ID, REGION_BY_ID, type CardFxEntry, type GameView } from '@zomj/game-core';
import { ArtCard } from '../../components/ArtCard';
import { PawnImg } from '../../components/Pawn';
import { assetUrl } from '../../components/ui';
import { ElIcon, UiIcon, regionArt } from '../../assets/registry';
import { fxMs } from './fxSpeed';
import { setCardsFlying, whenFree } from './hold';
import { inkOn } from './LogText';
import { play } from '../../audio/sound';
import { FxCanvas, type FxHandle } from '../../components/Particles';

/**
 * Lớp hiệu ứng thuần trình diễn (chỉ ở client; không chặn/trì hoãn action của engine/server):
 *  - Linh thạch / VP: nhận → icon bật ra rồi bay vào HUD người chơi; mất → icon bung ra ở HUD.
 *  - Thẻ: triệu hồi / đoạt / trao đổi → hiện thẻ lớn rồi bay về HUD người sở hữu.
 *  - Xâm nhập lãnh địa: màn dạo đầu trước khi giao tranh.
 */
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Pt = { x: number; y: number };
const centerOf = (el: Element | null): Pt | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const hudPoint = (kind: 'coins' | 'vp' | 'cards', pid: string): Pt | null => {
  const all = Array.from(document.querySelectorAll(`[data-hud="${kind}"][data-pid="${pid}"]`));
  for (const el of all) {
    const c = centerOf(el);
    if (c) return c;
  }
  return null;
};
const tilePoint = (idx: number): Pt | null => centerOf(document.querySelector(`[data-tile="${idx}"]`));
const screenCenter = (): Pt => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });

interface ResFx {
  id: number;
  res: 'coins' | 'vp';
  dir: 'gain' | 'loss';
  amount: number;
  from: Pt;
  to: Pt;
  color?: string;
}

const RARITY_STARS: Record<string, number> = { R: 1, SR: 2, SSR: 3, SP: 4 };

/** Bảng tên dưới thẻ vừa nhận (đợt 25): độ hiếm dạng ấn lớn, tên thẻ trên dải màu theo độ hiếm, rồi tới người nhận. */
function CardReveal({ entry, title, game }: { entry: CardFxEntry; title: string; game: GameView }) {
  const def = CARD_BY_ID.get(entry.definitionId);
  const owner = (id: string) => {
    const p = game.players.find((x) => x.id === id);
    return p && <b className="log-name" style={{ background: p.color, color: inkOn(p.color) }}>{p.name}</b>;
  };
  if (!def) return null;
  return (
    <div className="fx-reveal">
      <small className="fr-kind">{title}</small>
      <div className="fr-plate">
        <span className="fr-rarity">
          <b>{def.rarity}</b>
          <i>{'★'.repeat(RARITY_STARS[def.rarity] ?? 1)}</i>
        </span>
        <strong className="fr-name">{def.displayName}</strong>
        <span className="fr-els">{def.elements.map((e) => <ElIcon key={e} element={e} />)}</span>
      </div>
      <span className="fr-owner">
        {entry.fromId && <>{owner(entry.fromId)} ➜ </>}
        {owner(entry.toId)}
      </span>
    </div>
  );
}

/** `held`: đang chiếu popup ô / màn chiến đấu → mọi phần thưởng (thẻ, linh thạch, VP) xếp hàng chờ. */
export function FxLayer({ game, myId, warLog, onWarDone, onShowing, onWaiting }: { game: GameView; myId: string; warLog: GameView['log'][number] | null; onWarDone: (seq: number) => void; onShowing: (b: boolean) => void; onWaiting: (b: boolean) => void }) {
  const fxc = useRef<FxHandle>(null);
  const cardEl = useRef<HTMLDivElement>(null);
  const [waitCards, setWaitCards] = useState(false);
  const [res, setRes] = useState<ResFx[]>([]);
  const [cardNow, setCardNow] = useState<{ entry: CardFxEntry; from: Pt; to: Pt } | null>(null);
  const [war, setWar] = useState<{ id: number; region: string; img: string; who: string; owner: string; color?: string; pawn: { characterId: string | null | undefined; color: string } } | null>(null);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);
  const prev = useRef<Record<string, { coins: number; vp: number }>>(Object.fromEntries(game.players.map((p) => [p.id, { coins: p.coins, vp: p.totalVP }])));
  const lastCardSeq = useRef(game.cardFx.length ? game.cardFx[game.cardFx.length - 1].seq : 0);
  const cardQueue = useRef<CardFxEntry[]>([]);
  const cardBusy = useRef(false);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => { timers.current.forEach(clearTimeout); setCardsFlying(false); }, []);

  // Linh thạch / VP đổi
  useEffect(() => {
    for (const p of game.players) {
      const old = prev.current[p.id];
      prev.current[p.id] = { coins: p.coins, vp: p.totalVP };
      if (!old) continue;
      (['coins', 'vp'] as const).forEach((kind) => {
        const now = kind === 'coins' ? p.coins : p.totalVP;
        const was = kind === 'coins' ? old.coins : old.vp;
        if (now === was) return;
        const delay = reduced() ? 0 : 150;
        const gain = now > was;
        const id = ++seq.current;
        later(() => whenFree(() => {
          const to = hudPoint(kind, p.id);
          if (p.id === myId || p.id === game.currentPlayerId) play(kind === 'coins' ? (gain ? 'coin' : 'coinLoss') : gain ? 'vp' : 'vpLoss');
          if (!to) return;
          const from = gain ? tilePoint(p.position) ?? screenCenter() : to;
          setRes((a) => [...a.slice(-7), { id, res: kind, dir: gain ? 'gain' : 'loss', amount: Math.abs(now - was), from, to, color: p.color }]);
          later(() => setRes((a) => a.filter((x) => x.id !== id)), fxMs(gain ? 2100 : 1500));
        }), delay);
      });
    }
  }, [game.players.map((p) => `${p.id}:${p.coins}:${p.totalVP}`).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Thẻ đổi chủ / triệu hồi
  const runNextCard = () => {
    const next = cardQueue.current.shift();
    if (!next) {
      cardBusy.current = false;
      setCardNow(null);
      setWaitCards(false);
      setCardsFlying(false);
      return;
    }
    cardBusy.current = true;
    const to = hudPoint('cards', next.toId) ?? screenCenter();
    const from = next.fromId ? hudPoint('cards', next.fromId) ?? screenCenter() : screenCenter();
    setCardNow({ entry: next, from, to });
    const rar = CARD_BY_ID.get(next.definitionId)?.rarity ?? 'R';
    play('summon');
    play(rar === 'R' ? 'revealR' : rar === 'SR' ? 'revealSR' : 'revealSSR', fxMs(420));
    later(() => fxc.current?.burst(cardEl.current, rar === 'R' ? '#7fb2ff' : rar === 'SR' ? '#c18bff' : '#ffcf4a', rar === 'R' ? 30 : rar === 'SR' ? 60 : 120), fxMs(520));
    if (rar !== 'R') later(() => fxc.current?.burst(cardEl.current, '#ffc2d6', 40, 'petal'), fxMs(700));
    later(runNextCard, reduced() ? 1200 : fxMs(3400));
  };
  useEffect(() => {
    const fresh = game.cardFx.filter((c) => c.seq > lastCardSeq.current);
    if (!fresh.length) return;
    lastCardSeq.current = fresh[fresh.length - 1].seq;
    setWaitCards(true);
    setCardsFlying(true);
    later(() => whenFree(() => {
      cardQueue.current.push(...fresh.slice(-4));
      if (!cardBusy.current) runNextCard();
    }), reduced() ? 0 : 300);
  }, [game.cardFx.length ? game.cardFx[game.cardFx.length - 1].seq : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Xâm nhập lãnh địa (tuyên chiến): GameScreen đưa dòng nhật ký vào khi popup "đến ô" đã chiếu xong; xong thì báo để mở màn chiến đấu.
  useEffect(() => {
    if (!warLog) return;
    const region = Array.from(REGION_BY_ID.values()).find((r) => warLog.text.includes(r.name));
    const att = game.players.find((p) => p.id === warLog.playerId);
    if (!region || !att) return onWarDone(warLog.seq);
    const m = warLog.text.match(/của (.+)\.$/);
    setWar({ id: ++seq.current, region: region.name, img: regionArt(region.id), who: att.name, owner: m?.[1] ?? '', color: att.color, pawn: { characterId: att.characterId, color: att.color } });
    play('war');
    const t = window.setTimeout(() => {
      setWar(null);
      onWarDone(warLog.seq);
    }, reduced() ? 1200 : fxMs(3200));
    return () => clearTimeout(t);
  }, [warLog?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onShowing(!!cardNow), [cardNow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onWaiting(waitCards), [waitCards]); // eslint-disable-line react-hooks/exhaustive-deps

  const KIND_TITLE: Record<CardFxEntry['kind'], string> = { summon: 'Triệu hồi!', buy: 'Mua thức thần', reward: 'Phần thưởng', steal: 'Đoạt thẻ!', trade: 'Trao đổi thẻ' };

  return (
    <div className="fx-layer" aria-hidden>
      <FxCanvas handle={fxc} className="top" />
      {res.map((f) =>
        f.dir === 'gain' ? (
          <div key={f.id} className={`fx-res fx-gain ${f.res}`} style={{ ['--sx' as string]: `${f.from.x}px`, ['--sy' as string]: `${f.from.y}px`, ['--tx' as string]: `${f.to.x}px`, ['--ty' as string]: `${f.to.y}px`, ['--seat' as string]: f.color }}>
            <UiIcon name={f.res === 'coins' ? 'currency' : 'victory-point'} />
            <b>+{f.amount}</b>
            {[1, 2, 3, 4].map((k) => (
              <span key={k} className="coinlet" style={{ ['--k' as string]: k, ['--jx' as string]: `${((k * 37 + f.id * 13) % 70) - 35}px`, ['--jy' as string]: `${((k * 53 + f.id * 29) % 60) - 30}px` }}>
                <UiIcon name={f.res === 'coins' ? 'currency' : 'victory-point'} />
              </span>
            ))}
          </div>
        ) : (
          <div key={f.id} className={`fx-res fx-loss ${f.res}`} style={{ left: f.to.x, top: f.to.y }}>
            <UiIcon name={f.res === 'coins' ? 'currency' : 'victory-point'} />
            <b>−{f.amount}</b>
            {Array.from({ length: 9 }).map((_, i) => {
              const a = (i / 9) * Math.PI * 2 + (f.id % 5) * 0.3;
              const d = 46 + ((i * 17) % 28);
              return <i key={i} className="shard" style={{ ['--px' as string]: `${Math.cos(a) * d}px`, ['--py' as string]: `${Math.sin(a) * d}px`, ['--pr' as string]: `${(i * 67) % 360}deg` }} />;
            })}
          </div>
        ),
      )}

      {cardNow && (
        <div key={cardNow.entry.seq} className={`fx-card-stage kind-${cardNow.entry.kind} r-${CARD_BY_ID.get(cardNow.entry.definitionId)?.rarity ?? 'R'}`}>
          <div className="fx-portal" />
          <div className="fx-card" ref={cardEl} style={{ ['--sx' as string]: `${cardNow.from.x - window.innerWidth / 2}px`, ['--sy' as string]: `${cardNow.from.y - window.innerHeight / 2}px`, ['--tx' as string]: `${cardNow.to.x - window.innerWidth / 2}px`, ['--ty' as string]: `${cardNow.to.y - window.innerHeight / 2}px` }}>
            <ArtCard live definitionId={cardNow.entry.definitionId} />
          </div>
          <CardReveal entry={cardNow.entry} title={KIND_TITLE[cardNow.entry.kind]} game={game} />
        </div>
      )}

      {war && (
        <div key={war.id} className="fx-war" style={{ ['--seat' as string]: war.color }}>
          <div className="fx-war-bg" style={{ backgroundImage: `url(${assetUrl(war.img)})` }} />
          <div className="fx-war-gate l" />
          <div className="fx-war-gate r" />
          <div className="fx-war-text">
            <small>Lãnh địa</small>
            <h2>{war.region}</h2>
            {war.owner && <span>của {war.owner}</span>}
            <div className="fx-war-intruder">
              <PawnImg characterId={war.pawn.characterId} color={war.pawn.color} />
              <strong>{war.who} xâm nhập!</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
