import { type ReactNode, useEffect, useRef, useState } from 'react';
import { BOSS_BY_ID, EVENT_BY_ID, REGION_BY_ID, TILE_META, type Element, type GameView } from '@zomj/game-core';
import { assetUrl } from '../../components/ui';
import { TILE_ART, bossArt, eventArt, regionArt } from '../../assets/registry';
import { fxMs } from './fxSpeed';
import { whenCalm } from './hold';
import { PawnImg } from '../../components/Pawn';
import { LiveArt } from '../../components/LiveArt';
import { TILE_CUE, play, type Cue } from '../../audio/sound';
import { eventTone } from '../../audio/eventTone';

/**
 * Lớp trình diễn luồng lượt (chỉ ở client, không chặn/trì hoãn action của engine/server):
 * đến lượt → gieo xúc xắc → (di chuyển) → ô đích → xử lý ô. Mọi người chơi đều thấy.
 */
export interface FlowItem {
  id: number;
  kind: 'turn' | 'roll' | 'arrive' | 'note' | 'event';
  title: string;
  sub?: string;
  color?: string;
  /** Ảnh nền popup lớn (arrive/event). */
  art?: string;
  desc?: string;
  tag?: string;
  ms?: number;
  /** Loại ô (popup đến ô): chọn hoạt ảnh + âm thanh riêng. */
  tile?: string;
  /** Âm riêng khi hiện (sự kiện: có lợi / có hại / bình thường). */
  cue?: Cue;
  /** Hệ lãnh địa (tranh động của popup). */
  element?: Element;
  /** Đợt 8: avatar token của người chơi liên quan (popup lớn + banner lượt). */
  who?: { characterId: string | null; color: string; name: string };
}

const STEP_MS = 260; // phải khớp nhịp bước của Board
/** Đợt 8: xúc xắc quay xong rồi quân mới đi (khớp PACE.diceMs ở game-core). */
export const ROLL_LEAD_MS = 900;
const ARRIVE_MS = 3400; // popup 'đến ô' kéo dài
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Mua / tiếp quản lãnh địa đã có màn riêng (Claim.tsx).
const SKIP_LOG = /gieo|xúc xắc|đến lượt|bắt đầu lượt|di chuyển|mua lãnh địa|tiếp quản .+ \(trả/i;
const EVENT_MS = 5200;
const EVENT_CUE = { good: 'eventGood', bad: 'eventBad', plain: 'eventPlain' } as const;

/** `paused`: đang xem một trận → lượt gieo / popup ô / sự kiện mới đợi, chiếu tiếp khi trận đóng (đợt 22). */
export function useFlow(game: GameView, botIds: Set<string>, paused: boolean) {
  const [items, setItems] = useState<FlowItem[]>([]);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  // Người bị Khôi Lỗi Sư đẩy chỉ xử lý ô, không phải tới lượt họ: không chiếu "Đến lượt" (đợt 37).
  const turnOwner = game.guest?.by ?? game.currentPlayerId;
  const lastTurn = useRef<string | null>(turnOwner);
  const lastRoll = useRef<number>(game.lastRoll?.rollId ?? 0);
  const lastLog = useRef<number>(game.log.length ? game.log[game.log.length - 1].seq : 0);
  const timers = useRef<number[]>([]);
  const nameOf = (id: string | null | undefined) => {
    const p = game.players.find((x) => x.id === id);
    return p ? `${p.name}${botIds.has(p.id) ? ' (Bot)' : ''}` : '';
  };
  const colorOf = (id: string | null | undefined) => game.players.find((x) => x.id === id)?.color;
  const whoOf = (id: string | null | undefined) => {
    const p = game.players.find((x) => x.id === id);
    return p ? { characterId: p.characterId, color: p.color, name: nameOf(p.id) } : undefined;
  };
  const stageEnd = useRef(0); // popup lớn xếp hàng nối đuôi nhau (không đè lên nhau)
  // Đợt 8: còn popup lớn đang chờ/đang chiếu -> màn chiến đấu và hộp thoại đợi (tuần tự từng bước).
  const [stage, setStage] = useState(false);
  const holdStage = (until: number) => {
    setStage(true);
    timers.current.push(window.setTimeout(() => { if (Date.now() >= stageEnd.current - 5) setStage(false); }, Math.max(0, until - Date.now()) + 20));
  };
  const push = (it: Omit<FlowItem, 'id'>, ms0: number, delay0 = 0) => {
    const ms = fxMs(ms0);
    const delay = delay0;
    const id = ++seq.current;
    const big = it.kind === 'arrive' || it.kind === 'event';
    let start = Date.now() + delay;
    if (big) start = Math.max(start, stageEnd.current);
    if (big) {
      stageEnd.current = start + ms + 150;
      holdStage(stageEnd.current);
    }
    const cue: Cue | null = it.kind === 'arrive' ? TILE_CUE[it.tile ?? ''] ?? 'arrive' : it.cue ?? null;
    const show = () => {
      if (cue) play(cue);
      setItems((a) => [...a.filter((x) => (x.kind === 'arrive' || x.kind === 'event') === big).slice(-2), ...a.filter((x) => (x.kind === 'arrive' || x.kind === 'event') !== big), { ...it, id, ms }]);
      timers.current.push(window.setTimeout(() => setItems((a) => a.filter((x) => x.id !== id)), ms));
    };
    const go = it.kind === 'note' ? () => whenCalm(show) : show; // thông báo kết quả đợi màn chiến đấu đóng
    const wait = start - Date.now();
    if (wait <= 0) go();
    else timers.current.push(window.setTimeout(go, wait));
    return start + ms;
  };
  const busyUntil = useRef(0);
  const holdBusy = (until: number) => {
    busyUntil.current = Math.max(busyUntil.current, until);
    setBusy(true);
    timers.current.push(window.setTimeout(() => { if (Date.now() >= busyUntil.current - 5) setBusy(false); }, Math.max(0, until - Date.now()) + 20));
  };
  /** Popup lớn "đến ô": luôn chiếu trước khi hiện kết quả của ô (thẻ, linh thạch, hộp thoại, giao tranh). */
  const pushArrive = (playerId: string, to: number, delay: number) => {
    const tile = game.tiles[to];
    const terr = game.territories.find((t) => t.tileIndex === to);
    const region = terr ? REGION_BY_ID.get(terr.regionId) : undefined;
    const boss = game.bosses.find((b) => b.tileIndex === to);
    const label = region ? `Lãnh địa ${region.name}` : boss ? `Boss ${BOSS_BY_ID.get(boss.definitionId)?.name ?? ''}` : TILE_META[tile.type].label;
    const owner = terr?.ownerId ? game.players.find((p) => p.id === terr.ownerId) : undefined;
    const mine = !!terr && terr.ownerId === playerId;
    const art = region ? regionArt(region.id, 'md') : boss ? bossArt(boss.definitionId) ?? TILE_ART.boss : TILE_ART[tile.type];
    const desc = !terr ? TILE_META[tile.type].description : mine ? 'Về lãnh địa của mình — nhận linh thạch.' : owner ? 'Lãnh địa của đối thủ: tự nộp phí qua đường rồi giao tranh!' : 'Lãnh địa chưa có chủ — có thể mua.';
    push({ kind: 'arrive', tile: tile.type, element: region?.element, title: label, sub: owner ? `Chủ: ${owner.name}` : undefined, desc, art, tag: `${nameOf(playerId)} đến ô ${to}`, color: colorOf(playerId), who: whoOf(playerId) }, ARRIVE_MS, delay);
  };
  const lastLanding = useRef(game.landing?.serial ?? 0);
  const lastEventSerial = useRef(game.lastEvent?.serial ?? 0);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (turnOwner && turnOwner !== lastTurn.current && game.phase !== 'GAME_OVER') {
      push({ kind: 'turn', title: `Đến lượt ${nameOf(turnOwner)}`, sub: turnOwner === game.myId ? 'Hãy gieo xúc xắc!' : undefined, color: colorOf(turnOwner), who: whoOf(turnOwner) }, 2400);
    }
    lastTurn.current = turnOwner;
  }, [turnOwner]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const r = game.lastRoll;
    if (paused || !r || r.rollId === lastRoll.current) return;
    lastRoll.current = r.rollId;
    const name = nameOf(r.playerId);
    if (r.stuck) {
      push({ kind: 'roll', title: `${name} gieo được ${r.value}`, sub: 'Vẫn kẹt ở Khe Nứt Thời Không', color: colorOf(r.playerId) }, 2100);
      return;
    }
    const sub = r.mapleBy ? `🍁 Bị lá phong của ${nameOf(r.mapleBy)} chặn tại ô ${r.to}` : r.trapBy ? `🐇 Bị Khiêu Muội của ${nameOf(r.trapBy)} giữ lại tại ô ${r.to}` : r.passedStart ? 'Sẽ đi qua ô Xuất phát' : undefined;
    push({ kind: 'roll', title: `${name} gieo được ${r.value}`, sub, color: colorOf(r.playerId) }, 2100);
    const walked = (r.to - r.from + game.tiles.length) % game.tiles.length;
    const arrivalAt = reduced() ? 0 : fxMs(ROLL_LEAD_MS) + walked * STEP_MS + 450;
    holdBusy(Date.now() + arrivalAt);
    pushArrive(r.playerId, r.to, arrivalAt);
  }, [game.lastRoll?.rollId, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // Popup sự kiện lớn
  useEffect(() => {
    const e = game.lastEvent;
    if (paused || !e || e.serial === lastEventSerial.current) return;
    // Đợt 32: một hành động có thể ra nhiều lá (Thần Hành Chi Thuật đưa tới ô Sự kiện khác): chiếu lá trước, popup ô mới, rồi lá sau.
    const seen = lastEventSerial.current;
    lastEventSerial.current = e.serial;
    const earlier = (game.recentEvents ?? []).filter((x) => x.serial > seen && x.serial < e.serial);
    for (const x of earlier) showEvent(x);
    const l = game.landing;
    if (earlier.length && l && l.serial !== lastLanding.current) {
      lastLanding.current = l.serial;
      pushArrive(l.playerId, l.tile, 0);
    }
    showEvent(e);
  }, [game.lastEvent?.serial, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const showEvent = (e: NonNullable<GameView['lastEvent']>) => {
    const def = EVENT_BY_ID.get(e.eventId);
    const art = eventArt(e.eventId) ?? TILE_ART.event!;
    new Image().src = assetUrl(art); // tải trước trong lúc quân còn đang đi
    const rollWait = reduced() || !game.lastRoll ? 0 : fxMs(ROLL_LEAD_MS) + game.lastRoll.value * STEP_MS + 450;
    const end = push({ kind: 'event', cue: EVENT_CUE[eventTone(e.eventId, e.playerId, game)], title: def?.name ?? e.eventId, desc: def?.description, sub: e.note, tag: `Sự kiện · ${nameOf(e.playerId)}`, art, color: colorOf(e.playerId), who: whoOf(e.playerId) }, EVENT_MS, rollWait + fxMs(ARRIVE_MS) * 0.8);
    // Hộp thoại chọn của sự kiện chỉ hiện sau khi popup đọc xong
    holdBusy(end - 600);
  };

  // Tới ô không bằng xúc xắc (dịch chuyển, sự kiện): cũng phải có popup "đến ô" trước khi ô kích hoạt.
  const rollSeen = useRef(game.lastRoll?.rollId ?? 0);
  useEffect(() => {
    if (paused) return;
    const l = game.landing;
    const r = game.lastRoll;
    const rolled = !!r && r.rollId !== rollSeen.current;
    rollSeen.current = r?.rollId ?? 0;
    if (!l || l.serial === lastLanding.current) return;
    lastLanding.current = l.serial;
    if (rolled && r.to === l.tile) return; // popup của lượt gieo đã lo
    pushArrive(l.playerId, l.tile, 0);
  }, [game.landing?.serial, game.lastRoll?.rollId, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // Thông báo hiệu ứng/kết quả (dòng nhật ký mới) cho mọi người chơi
  useEffect(() => {
    const fresh = game.log.filter((l) => l.seq > lastLog.current);
    if (fresh.length) lastLog.current = fresh[fresh.length - 1].seq;
    for (const l of fresh.slice(-1)) {
      if (SKIP_LOG.test(l.text)) continue;
      push({ kind: 'note', title: l.text, color: colorOf(l.playerId) }, 4200, reduced() ? 0 : 400);
    }
  }, [game.log.length ? game.log[game.log.length - 1].seq : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trạng thái mới về nhưng effect ở trên chưa chạy: đã tính là "đang chiếu" để không lộ kết quả dù chỉ 1 khung hình.
  const unseen = (game.lastRoll?.rollId ?? 0) !== lastRoll.current || (game.lastEvent?.serial ?? 0) !== lastEventSerial.current || (game.landing?.serial ?? 0) !== lastLanding.current;
  const staging = stage || unseen;
  return { items, busy: busy || staging, stage: staging };
}

/** `text`: tô nổi tên người chơi, thức thần, độ hiếm, vùng, sự kiện (LogText.tsx). */
export function FlowBanners({ items, text }: { items: FlowItem[]; text: (s: string, words?: boolean) => ReactNode }) {
  const small = items.filter((i) => i.kind !== 'arrive' && i.kind !== 'event');
  const big = items.filter((i) => i.kind === 'arrive' || i.kind === 'event');
  return (
    <>
      <div className="flow-banners" aria-live="polite">
        {small.map((it) => (
          <div key={it.id} className={`flow-banner ${it.kind}`} style={it.color ? { ['--seat' as string]: it.color } : undefined}>
            {it.who && <PawnImg characterId={it.who.characterId} color={it.who.color} className="fb-av" />}
            <span className="fb-text">
              <strong>{text(it.title)}</strong>
              {it.sub && <span>{text(it.sub)}</span>}
            </span>
          </div>
        ))}
      </div>
      <div className="flow-stage" aria-live="polite">
        {big.map((it) => (
          <div key={it.id} className={`flow-pop ${it.kind} t-${it.tile ?? 'none'}`} style={{ ...(it.color ? { ['--seat' as string]: it.color } : {}), ['--out' as string]: `${Math.max(0, (it.ms ?? 3000) - 450)}ms` }} role="status">
            {it.art && <div className="fp-bg" style={{ backgroundImage: `url(${assetUrl(it.art)})` }} />}
            <div className="fp-shine" />
            {it.art && (
              <span className={`fp-art ${it.art.includes('/bosses/') ? 'is-boss' : it.art.includes('/regions/') ? 'is-scene' : it.art.includes('/events/') ? 'is-event' : ''}`}>
                <img src={assetUrl(it.art)} alt="" draggable={false} />
                {!it.art.includes('/events/') && <LiveArt src={assetUrl(it.art)} element={it.element ?? 'Hỏa'} kind={/\/tiles\//.test(it.art) ? 'tile' : it.art.includes('/regions/') ? 'scene' : 'figure'} />}
              </span>
            )}
            {it.who && (
              <div className="fp-who" aria-label={`Lượt của ${it.who.name}`}>
                <PawnImg characterId={it.who.characterId} color={it.who.color} className="fp-av" />
                <span className="fp-who-name">{it.who.name}</span>
              </div>
            )}
            <div className="fp-text">
              {it.tag && <small className="fp-tag">{it.tag}</small>}
              <h2>{it.title}</h2>
              {it.sub && <p className="fp-sub">{text(it.sub)}</p>}
              {it.desc && <p className="fp-desc">{text(it.desc, true)}</p>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Nháy sáng khi giá trị đổi (linh thạch, VP, số thức thần): xanh khi tăng, đỏ khi giảm. */
export function Flash({ value, children }: { value: number; children?: React.ReactNode }) {
  const prev = useRef(value);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    if (prev.current === value) return;
    setDir(value > prev.current ? 'up' : 'down');
    setK((x) => x + 1);
    prev.current = value;
    const t = window.setTimeout(() => setDir(null), 1500);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <span key={k} className={`flash ${dir ? `flash-${dir}` : ''}`}>
      {children ?? value}
    </span>
  );
}
