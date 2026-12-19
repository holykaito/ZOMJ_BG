import { useEffect, useRef, useState } from 'react';
import { CARD_BY_ID, REGION_BY_ID, type CardFxEntry, type GameView } from '@zomj/game-core';
import { ArtCard } from '../../components/ArtCard';
import { PawnImg } from '../../components/Pawn';
import { assetUrl } from '../../components/ui';
import { UiIcon, territoryArt } from '../../assets/registry';
import { fxMs } from './fxSpeed';
import { whenFree } from './hold';

/**
 * Lớp hiệu ứng thuần trình diễn (chỉ ở client; không chặn/trì hoãn action của engine/server):
 *  - Linh thạch / VP: nhận → icon bật ra rồi bay vào HUD người chơi; mất → icon bung ra ở HUD.
 *  - Thẻ: triệu hồi / đoạt / trao đổi → hiện thẻ lớn rồi bay về HUD người sở hữu.
 *  - Xâm nhập lãnh địa: màn dạo đầu trước khi giao tranh.
 */
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const STEP_MS = 260;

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

export function FxLayer({ game, myId, onBusy }: { game: GameView; myId: string; onBusy?: (b: boolean) => void }) {
  const [waitCards, setWaitCards] = useState(false);
  const [res, setRes] = useState<ResFx[]>([]);
  const [cardNow, setCardNow] = useState<{ entry: CardFxEntry; from: Pt; to: Pt } | null>(null);
  const [war, setWar] = useState<{ id: number; region: string; img: string; who: string; owner: string; color?: string; pawn: { characterId: string | null | undefined; color: string } } | null>(null);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);
  const prev = useRef<Record<string, { coins: number; vp: number }>>(Object.fromEntries(game.players.map((p) => [p.id, { coins: p.coins, vp: p.totalVP }])));
  const lastRoll = useRef(game.lastRoll?.rollId ?? 0);
  const rollAt = useRef<number>(0); // thời điểm quân cờ sẽ dừng (để hiệu ứng linh thạch đợi quân cờ đi xong)
  const lastCardSeq = useRef(game.cardFx.length ? game.cardFx[game.cardFx.length - 1].seq : 0);
  const cardQueue = useRef<CardFxEntry[]>([]);
  const cardBusy = useRef(false);
  const lastLog = useRef(game.log.length ? game.log[game.log.length - 1].seq : 0);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Gieo xúc xắc mới: ghi thời điểm quân cờ dừng
  useEffect(() => {
    const r = game.lastRoll;
    if (!r || r.rollId === lastRoll.current) return;
    lastRoll.current = r.rollId;
    rollAt.current = Date.now() + (reduced() ? 0 : r.value * STEP_MS + 450);
  }, [game.lastRoll?.rollId]);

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
        const wait = Math.max(0, rollAt.current - Date.now());
        const delay = reduced() ? 0 : wait + 150;
        const gain = now > was;
        const id = ++seq.current;
        later(() => whenFree(() => {
          const to = hudPoint(kind, p.id);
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
      return;
    }
    cardBusy.current = true;
    const to = hudPoint('cards', next.toId) ?? screenCenter();
    const from = next.fromId ? hudPoint('cards', next.fromId) ?? screenCenter() : screenCenter();
    setCardNow({ entry: next, from, to });
    later(runNextCard, reduced() ? 1200 : fxMs(3400));
  };
  useEffect(() => {
    const fresh = game.cardFx.filter((c) => c.seq > lastCardSeq.current);
    if (!fresh.length) return;
    lastCardSeq.current = fresh[fresh.length - 1].seq;
    const wait = Math.max(0, rollAt.current - Date.now()) + 300;
    setWaitCards(true);
    later(() => whenFree(() => {
      cardQueue.current.push(...fresh.slice(-4));
      if (!cardBusy.current) runNextCard();
    }), reduced() ? 0 : wait);
  }, [game.cardFx.length ? game.cardFx[game.cardFx.length - 1].seq : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Xâm nhập lãnh địa (tuyên chiến): dựa vào dòng nhật ký mới
  useEffect(() => {
    const fresh = game.log.filter((l) => l.seq > lastLog.current);
    if (fresh.length) lastLog.current = fresh[fresh.length - 1].seq;
    for (const l of fresh) {
      if (!/tuyên chiến lãnh địa/.test(l.text)) continue;
      const region = Array.from(REGION_BY_ID.values()).find((r) => l.text.includes(r.name));
      const att = game.players.find((p) => p.id === l.playerId);
      if (!region || !att) continue;
      const m = l.text.match(/của (.+)\.$/);
      const wait = Math.max(0, rollAt.current - Date.now());
      later(() => {
        setWar({ id: ++seq.current, region: region.name, img: region.imagePath || territoryArt(region.id), who: att.name, owner: m?.[1] ?? '', color: att.color, pawn: { characterId: att.characterId, color: att.color } });
        later(() => setWar(null), reduced() ? 1200 : fxMs(3200));
      }, reduced() ? 0 : wait + fxMs(2200)); // sau khi popup "đến ô" hiện một lúc
    }
  }, [game.log.length ? game.log[game.log.length - 1].seq : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onBusy?.(!!cardNow || !!war || waitCards);
  }, [cardNow, war, waitCards]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (id: string) => game.players.find((p) => p.id === id)?.name ?? '';
  const KIND_TITLE: Record<CardFxEntry['kind'], string> = { summon: 'Triệu hồi!', buy: 'Mua thức thần', reward: 'Phần thưởng', steal: 'Đoạt thẻ!', trade: 'Trao đổi thẻ' };

  return (
    <div className="fx-layer" aria-hidden>
      {res.map((f) =>
        f.dir === 'gain' ? (
          <div key={f.id} className={`fx-res fx-gain ${f.res}`} style={{ ['--sx' as string]: `${f.from.x}px`, ['--sy' as string]: `${f.from.y}px`, ['--tx' as string]: `${f.to.x}px`, ['--ty' as string]: `${f.to.y}px`, ['--seat' as string]: f.color }}>
            <UiIcon name={f.res === 'coins' ? 'currency' : 'victory-point'} />
            <b>+{f.amount}</b>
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
          <div className="fx-card" style={{ ['--sx' as string]: `${cardNow.from.x - window.innerWidth / 2}px`, ['--sy' as string]: `${cardNow.from.y - window.innerHeight / 2}px`, ['--tx' as string]: `${cardNow.to.x - window.innerWidth / 2}px`, ['--ty' as string]: `${cardNow.to.y - window.innerHeight / 2}px` }}>
            <ArtCard definitionId={cardNow.entry.definitionId} />
          </div>
          <div className="fx-card-title">
            <strong>{KIND_TITLE[cardNow.entry.kind]}</strong>
            <span>
              {cardNow.entry.fromId ? `${nameOf(cardNow.entry.fromId)} → ${nameOf(cardNow.entry.toId)}` : nameOf(cardNow.entry.toId)}
              {' · '}
              {CARD_BY_ID.get(cardNow.entry.definitionId)?.displayName} ({CARD_BY_ID.get(cardNow.entry.definitionId)?.rarity})
              {cardNow.entry.toId === myId ? ' — về túi của bạn' : ''}
            </span>
          </div>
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
