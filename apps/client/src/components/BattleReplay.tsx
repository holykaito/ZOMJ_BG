import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BOSS_BY_ID, CARD_BY_ID, type BattleTrace, type TraceStage, type TraceStep } from '@zomj/game-core';
import { ArtCard, CardBack, powerTone } from './ArtCard';
import { assetUrl } from './ui';
import { fxMs } from '../features/game/fxSpeed';
import { play, type Cue } from '../audio/sound';
import { LiveArt } from './LiveArt';
import { FxCanvas, type FxHandle } from './Particles';
import { PawnImg } from './Pawn';
import { Rich } from './Rich';
import { UiIcon } from '../assets/registry';

/**
 * Màn chiến đấu chạy từng giai đoạn (chỉ trình diễn dữ liệu trace đã chốt từ server):
 * chuỗi dọc thứ tự xử lý, thẻ nguồn nháy sáng, pop-up ngắn chi tiết, tổng chiến lực chạy theo từng bước, rồi so sánh từng vị trí.
 */
export interface ReplayUnit {
  defId?: string | null;
  image?: string;
  name?: string;
  note?: string;
  /** Đợt 8: thẻ hỗ trợ đứng cùng vị trí này (trận Boss, vị trí giữa). */
  support?: string;
}

/** Người chơi đứng sau một bên (để hiện quân cờ + màu phe cạnh tên). */
export interface ReplayFace {
  characterId: string | null;
  color: string;
}

/** Màu tia kỹ năng theo hệ của thẻ nguồn. */
const EL_COLOR: Record<string, string> = { 'Bách Tướng': '#ffd27a', Hỏa: '#ff7a2a', Thủy: '#4ab8ff', Phong: '#9dffd0', Mộc: '#8be05a', Thổ: '#e0b066', Kim: '#fff0b0', Lôi: '#b89cff', Hàn: '#bff0ff', Ám: '#a04bff', Quang: '#fff3a0' };

const STAGE_LABEL: Record<TraceStage, string> = {
  SEAL: 'Phong ấn',
  REGION: 'Hệ & tích lũy',
  SUPPORT: 'Thẻ thứ hai đấu Boss',
  SKILL: 'Kỹ năng thức thần',
  EVENT: 'Sự kiện',
  BOSS: 'Nội tại Boss',
  LATE: 'Kích hoạt sau so sánh sơ bộ',
};

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

function sourceOf(st: TraceStep): { name: string; desc: string } {
  if (st.effectKey.startsWith('boss_element')) return { name: CARD_BY_ID.get(st.defId)?.displayName ?? st.label, desc: 'Thuộc hệ được cộng chiến lực khi đánh Boss này.' };
  if (st.effectKey === 'mark_tile_vp' && st.seal) return { name: 'Bỉ Ngạn Hoa', desc: 'Đã giẫm dấu ấn: thẻ này bị khóa kỹ năng trong trận.' };
  if (st.effectKey === 'boss_support') return { name: CARD_BY_ID.get(st.defId)?.displayName ?? 'Thẻ thứ hai', desc: 'Cùng đối đầu Boss chính: cộng chiến lực gốc (không kích hoạt kỹ năng).' };
  if (st.defId) {
    const d = CARD_BY_ID.get(st.defId);
    return { name: d?.displayName ?? st.defId, desc: d?.effectText ?? st.label };
  }
  if (st.bossId) {
    const b = BOSS_BY_ID.get(st.bossId);
    return { name: b?.traitName ?? st.label, desc: b?.description ?? '' };
  }
  return { name: st.label, desc: '' };
}

export interface ReplayIntro {
  kicker: string;
  sub?: string;
  /** Ảnh lớn ở giữa màn dạo đầu (Boss...). */
  art?: string;
}
export interface ReplayVerdict {
  text: string;
  sub?: string;
  tone: 'win' | 'lose' | 'draw';
  /** Màu chữ khi người xem không tham gia trận: thắng xanh lục, thua đỏ. */
  hue?: 'win' | 'lose';
}

// Nhịp chạy (chậm, dễ đọc): màn dạo đầu → chiến lực gốc → từng bước kỹ năng → so sánh từng vị trí → phán quyết.
const INTRO_MS = 2400;
const BASE_MS = 1500;
const STEP_MS = 2100;
const STEP_SHORT_MS = 1500;
const CMP_MS = 1900;
const VERDICT_MS = 3200;

export function BattleReplay({ trace, sides, titles, results, slotLabels, footer, theme = 'pvp', intro, verdict, onDone, saved, faces }: { faces?: [ReplayFace | null, ReplayFace | null]; saved?: ({ side: 0 | 1; by: 'revive' | 'event' | 'light' } | null)[]; trace: BattleTrace; sides: [ReplayUnit[], ReplayUnit[]]; titles: [string, string]; results: ('0' | '1' | 'T')[]; slotLabels?: string[]; footer?: (done: boolean) => ReactNode; theme?: 'pvp' | 'monster' | 'boss'; intro?: ReplayIntro; verdict?: ReplayVerdict; onDone?: () => void }) {
  const N = trace.steps.length;
  const [tick, setTick] = useState(() => (reduced() ? N + 4 : 0));
  const [introOn, setIntroOn] = useState(() => !reduced());
  const [verdictOn, setVerdictOn] = useState(false);
  const skipped = useRef(false);
  const [pinned, setPinned] = useState<string | null>(null); // bấm thẻ để xem hiệu ứng
  const done = tick >= N + 4; // đã so xong cả 3 vị trí
  /** Phán quyết đã chiếu xong: tới lúc này mới hiện bảng kết quả + phần thưởng. */
  const [settled, setSettled] = useState(false);
  const fx = useRef<FxHandle>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const cellEl = (side: number, slot: number) => rootRef.current?.querySelector(`[data-cell="${side}:${slot}"]`) ?? null;
  const cur = tick >= 1 && tick <= N ? tick - 1 : -1;
  /** Trước bước đầu tiên: thẻ úp (mặt sau), rồi lật đồng thời. Chỉ trình diễn. */
  const faceDown = tick === 0;
  const chainRef = useRef<HTMLOListElement>(null);

  const endVerdict = () => {
    setVerdictOn(false);
    setSettled(true);
  };
  useEffect(() => {
    if (!introOn) return;
    const t = setTimeout(() => setIntroOn(false), fxMs(INTRO_MS));
    return () => clearTimeout(t);
  }, [introOn]);

  useEffect(() => {
    if (settled) onDone?.();
  }, [settled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!done) return;
    play(verdict?.tone ?? 'draw');
    if (reduced() || skipped.current || !verdict) {
      setSettled(true);
      return;
    }
    setVerdictOn(true);
    const t = setTimeout(endVerdict, fxMs(VERDICT_MS));
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tiếng dạo đầu (nhạc trận do GameScreen mở ngay từ lúc có thông báo giao tranh, đợt 24).
  useEffect(() => {
    if (!reduced()) play(theme === 'boss' ? 'boss' : 'intro');
  }, [theme]);

  // Âm thanh + hạt theo từng nhịp (đúng lúc hình chạy, không báo trước kết quả).
  useEffect(() => {
    if (introOn || skipped.current || reduced()) return;
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, fxMs(ms)));
    if (tick === 1) play('flip');
    const st = tick >= 1 && tick <= N ? trace.steps[tick - 1] : null;
    if (st) {
      const color = st.seal ? '#b388ff' : (st.defId && EL_COLOR[CARD_BY_ID.get(st.defId)?.elements[0] ?? '']) || (st.bossId ? '#ff4b3a' : '#ffd27a');
      const src = st.srcSlot !== null && st.srcSlot !== undefined ? cellEl(st.side, st.srcSlot) : null;
      const tgt = cellEl(st.targetSide, st.targetSlot);
      const bad = !!st.seal || st.amount < 0;
      at(tick === 1 ? 260 : 60, () => play(st.seal ? 'seal' : bad ? 'debuff' : 'skill'));
      at(250, () => (src && src !== tgt ? fx.current?.beam(src, tgt, color, bad) : fx.current?.burst(tgt, color)));
    }
    const k = tick - N - 1; // vị trí đang so
    if (k >= 0 && k < 3) {
      play('clash');
      at(420, () => fx.current?.slash(cellEl(0, k), cellEl(1, k)));
    }
    const p = k - 1; // vị trí vừa có kết quả
    if (p >= 0 && p < 3) {
      const sv = saved?.[p];
      const cue: Cue = sv?.by === 'revive' ? 'revive' : results[p] === 'T' ? 'slotTie' : results[p] === '0' ? 'slotWin' : 'slotLose';
      at(40, () => play(cue));
      if (sv?.by === 'revive') at(500, () => fx.current?.burst(cellEl(sv.side, p), '#ffb0cc', 46, 'petal'));
      else if (results[p] !== 'T') at(80, () => fx.current?.burst(cellEl(Number(results[p]), p), '#8dffb4', 26));
    }
    return () => timers.forEach(clearTimeout);
  }, [tick, introOn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (done || introOn) return;
    const st = tick >= 1 && tick <= N ? trace.steps[tick - 1] : null;
    const ms = tick === 0 ? fxMs(BASE_MS) : st ? (st.blocked || st.seal ? fxMs(STEP_SHORT_MS) : fxMs(STEP_MS)) : fxMs(CMP_MS);
    const t = setTimeout(() => setTick((x) => x + 1), ms);
    return () => clearTimeout(t);
  }, [tick, done, introOn, N, trace.steps]);

  useEffect(() => {
    const el = chainRef.current?.querySelector('li.on') as HTMLElement | null;
    const box = chainRef.current;
    if (el && box) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2);
  }, [tick]);

  const applied = Math.min(N, Math.max(0, tick));
  const totals = useMemo(() => {
    const t: [number[], number[]] = [trace.base[0].slice(), trace.base[1].slice()];
    for (let i = 0; i < applied; i++) {
      const s = trace.steps[i];
      if (s.blocked || s.seal) continue;
      t[s.targetSide][s.targetSlot] = Math.max(0, t[s.targetSide][s.targetSlot] + s.amount);
    }
    return applied >= N ? ([trace.finals[0].slice(), trace.finals[1].slice()] as [number[], number[]]) : t;
  }, [applied, trace, N]);
  const sealed = useMemo(() => {
    const m = new Set<string>();
    for (let i = 0; i < applied; i++) if (trace.steps[i].seal) m.add(`${trace.steps[i].targetSide}:${trace.steps[i].targetSlot}`);
    return m;
  }, [applied, trace.steps]);

  /** Thẻ mất kỹ năng do giẫm dấu Bỉ Ngạn Hoa (không phải bị phong ấn trong trận). */
  const locked = new Set(trace.steps.filter((x) => x.seal && x.effectKey === 'mark_tile_vp').map((x) => `${x.targetSide}:${x.targetSlot}`));
  const step = cur >= 0 ? trace.steps[cur] : null;
  const cmp = Math.max(0, tick - N);
  const chain: ({ head: string } | { idx: number })[] = [{ head: 'Chiến lực gốc' }];
  let last: TraceStage | null = null;
  trace.steps.forEach((s, idx) => {
    if (s.stage !== last) {
      chain.push({ head: STAGE_LABEL[s.stage] });
      last = s.stage;
    }
    chain.push({ idx });
  });
  chain.push({ head: 'So sánh từng vị trí' });

  // Đợt 8c: trận Boss có thẻ thứ hai → Boss chính đối diện 2 thẻ (vị trí giữa + thẻ thứ hai), hàng người chơi 4 ô.
  const pair = sides[0][1]?.support ?? null;
  const supStep = trace.steps.findIndex((x) => x.effectKey === 'boss_support');
  const supBase = supStep >= 0 ? trace.steps[supStep].amount : pair ? CARD_BY_ID.get(pair)?.basePower ?? 0 : 0;
  // Đợt 23: +1 hệ của thẻ thứ hai hiện trên chính thẻ đó.
  const supElStep = trace.steps.findIndex((x) => x.effectKey === 'boss_element_support');
  const ran = (idx: number) => idx >= 0 && (idx < applied || applied >= N);
  const supPower = supBase + (ran(supElStep) ? trace.steps[supElStep].amount : 0);
  const ownMid = totals[0][1] - (ran(supStep) ? supBase : 0) - (supPower - supBase);
  const supportCell = () => {
    if (!pair) return null;
    const win = cmp > 1 ? results[1] : null;
    const state = win === 'T' ? 'tie' : win === '0' ? 'win' : win ? 'lose' : '';
    return (
      <div key="sup" className={`bs-cell ${state}`} onClick={() => setPinned(null)}>
        <ArtCard definitionId={pair} power={supPower} base={supBase} live />
        {win && <span className={`bs-badge ${state}`}>{state === 'win' ? 'Thắng' : state === 'lose' ? 'Thua' : 'Hòa'}</span>}
      </div>
    );
  };
  const unitCell = (side: 0 | 1, i: number) => {
    const u = sides[side][i];
    const isSrc = !!step && step.side === side && step.srcSlot === i;
    const isTgt = !!step && step.targetSide === side && step.targetSlot === i && !step.seal;
    const isSealTgt = !!step && step.seal && step.targetSide === side && step.targetSlot === i;
    const win = cmp > i ? results[i] : null;
    const state = win === 'T' ? 'tie' : win === (side === 0 ? '0' : '1') ? 'win' : win ? 'lose' : '';
    const clash = cmp === i + 1 && !done ? 'clash' : '';
    const sv = saved?.[i] && saved[i]!.side === side && cmp > i ? saved[i]! : null;
    const shown = side === 0 && i === 1 && pair ? ownMid : totals[side][i];
    const delta = isTgt && step && step.amount && !step.blocked ? step.amount : 0;
    return (
      <div key={`${side}${i}`} data-cell={`${side}:${i}`} role="button" tabIndex={0} aria-label={faceDown ? 'Thẻ chưa lật' : `Xem hiệu ứng ${u?.name ?? 'thẻ'}`} onClick={() => !faceDown && setPinned((p) => (p === `${side}:${i}` ? null : `${side}:${i}`))} onKeyDown={(e) => e.key === 'Enter' && !faceDown && setPinned((p) => (p === `${side}:${i}` ? null : `${side}:${i}`))} className={`bs-cell clickable ${faceDown ? 'face-down' : tick === 1 ? 'flip-in' : ''} ${isSrc ? 'src-flash' : ''} ${isTgt ? 'tgt-flash' : ''} ${isSealTgt ? 'seal-flash' : ''} ${sealed.has(`${side}:${i}`) ? 'is-sealed' : ''} ${state} ${clash} ${sv ? `saved-${sv.by}` : ''}`}>
        {faceDown && (u?.defId || u?.image) ? (
          <CardBack />
        ) : u?.defId ? (
          <ArtCard live definitionId={u.defId} power={shown} base={trace.base[side][i]} note={sealed.has(`${side}:${i}`) ? (locked.has(`${side}:${i}`) ? 'Khóa kỹ năng' : 'Phong ấn') : u.note} />
        ) : u?.image ? (
          <div className="art-card foe-art" role="group" aria-label={u.name}>
            <img className="ac-art" src={assetUrl(u.image)} alt="" draggable={false} />
            {u.image.includes('/bosses/') && <LiveArt src={assetUrl(u.image)} element="Hỏa" className="ac-art boss-cover" />}
            <span className="ac-plate">
              <span className="ac-name">{u.name}</span>
              <span className={`ac-power ${powerTone(totals[side][i], trace.base[side][i])}`} title="Chiến lực">
                <UiIcon name="battle" /> {totals[side][i]}
              </span>
            </span>
          </div>
        ) : (
          <div className="art-card empty-slot">
            {u?.name ?? 'Trống'}
            <b className="bs-num">{totals[side][i]}</b>
          </div>
        )}
        {sv && (
          <span className="bs-saved" role="status">
            {sv.by === 'revive' ? <><i className="petals" aria-hidden>🌸🌸🌸</i>Đào Hoa hồi sinh · Hòa</> : sv.by === 'light' ? <>☀ Thiên Chiếu · Hòa → Thắng</> : <>Thần Điện Ban Ân · Hòa</>}
          </span>
        )}
        {delta !== 0 && <span key={`${tick}`} className={`bs-delta ${delta > 0 ? 'up' : 'down'}`}>{sign(delta)}</span>}
        {isSrc && step && !step.seal && (
          <div className="bs-pop" role="status">
            <strong>{sourceOf(step).name}</strong>
            <span><Rich>{sourceOf(step).desc}</Rich></span>
            <em>
              {step.targetSide === step.side && step.targetSlot === step.srcSlot ? 'Tự thân' : `${titles[step.targetSide]} · ${slotLabels?.[step.targetSlot] ?? `Vị trí ${step.targetSlot + 1}`}`}: {sign(step.amount)}
              {step.blocked ? ` (${step.blocked})` : ''}
            </em>
          </div>
        )}
        {isSrc && step?.seal && (
          <div className="bs-pop" role="status">
            <strong>{sourceOf(step).name}</strong>
            <span>Phong ấn thức thần đối diện: mất kỹ năng trong trận này.</span>
          </div>
        )}
        {(isTgt || isSealTgt) && step && step.srcSlot === null && (step.effectKey === 'mark_tile_vp' || step.effectKey.startsWith('boss_element')) && (
          <div className="bs-pop" role="status">
            <strong>{sourceOf(step).name}</strong>
            <span>{sourceOf(step).desc}</span>
          </div>
        )}
        {win && <span className={`bs-badge ${state}`}>{state === 'win' ? 'Thắng' : state === 'lose' ? 'Thua' : 'Hòa'}</span>}
      </div>
    );
  };

  const sideName = (i: 0 | 1) => {
    const f = faces?.[i];
    return (
      <span className={`duel-name ${f ? 'with-face' : ''}`} style={f ? { ['--seat' as string]: f.color } : undefined}>
        {f && <PawnImg characterId={f.characterId} color={f.color} className="dn-av" />}
        {titles[i]}
      </span>
    );
  };

  return (
    <div ref={rootRef} className={`bs theme-${theme} ${introOn ? 'in-intro' : ''} ${step && !step.seal && !step.blocked ? 'hit' : ''}`}>
      {pinned && (() => {
        const [ps, pi] = pinned.split(':').map(Number) as [0 | 1, number];
        const u = sides[ps][pi];
        return createPortal(
          <div className="bs-info-backdrop" onClick={() => setPinned(null)}>
            <div className="bs-info" role="dialog" aria-label="Hiệu ứng thức thần" onClick={(e) => e.stopPropagation()}>
              {u?.defId && <ArtCard live definitionId={u.defId} power={totals[ps][pi]} base={trace.base[ps][pi]} />}
              <strong>{u?.defId ? CARD_BY_ID.get(u.defId)?.displayName : u?.name ?? 'Trống'}</strong>
              <span><Rich>{u?.defId ? CARD_BY_ID.get(u.defId)?.effectText || 'Không có kỹ năng.' : u?.image ? 'Không có thông tin thêm.' : 'Vị trí trống.'}</Rich></span>
              <em>Chiến lực hiện tại: {totals[ps][pi]}</em>
              <button className="btn" onClick={() => setPinned(null)}>Đóng</button>
            </div>
          </div>,
          document.body,
        );
      })()}
      {introOn && (
        <div className="bs-intro" role="presentation" onClick={() => setIntroOn(false)}>
          <div className="bs-intro-side l">{titles[0]}</div>
          <div className="bs-intro-mid">
            {intro?.art && (
              <span className="bs-intro-art">
                <img src={assetUrl(intro.art)} alt="" draggable={false} />
                {intro.art.includes('/bosses/') && <LiveArt src={assetUrl(intro.art)} element="Hỏa" />}
              </span>
            )}
            <small>{intro?.kicker ?? 'Giao tranh'}</small>
            <b>VS</b>
            {intro?.sub && <em>{intro.sub}</em>}
          </div>
          <div className="bs-intro-side r">{titles[1]}</div>
        </div>
      )}
      {verdictOn && verdict && (
        <div className={`bs-verdict ${verdict.tone} ${verdict.hue ? `hue-${verdict.hue}` : ''}`} role="status" onClick={endVerdict}>
          <div className="bs-verdict-burst" />
          <strong>{verdict.text}</strong>
          {verdict.sub && <span><Rich>{verdict.sub}</Rich></span>}
          {verdict.tone === 'win' && Array.from({ length: 14 }).map((_, i) => <i key={i} className="confetti" style={{ ['--cx' as string]: `${(i - 7) * 38}px`, ['--cd' as string]: `${(i % 5) * 0.12}s`, ['--ch' as string]: `${(i * 47) % 360}` }} />)}
        </div>
      )}
      <div className="bs-board">
        <FxCanvas handle={fx} />
        <div className="bs-side">
          {sideName(0)}
          <div className={`bs-row ${pair ? 'four' : ''}`}>
            {pair ? [unitCell(0, 0), unitCell(0, 1), supportCell(), unitCell(0, 2)] : [0, 1, 2].map((i) => unitCell(0, i))}
          </div>
          {pair && <div className="bs-pairsum" role="status">{ownMid} + {supPower} = <b>{ownMid + supPower}</b></div>}
        </div>
        <div className="bs-vs">VS</div>
        <div className="bs-side">
          {sideName(1)}
          <div className={`bs-row ${pair ? 'four' : ''}`}>
            {[0, 1, 2].map((i) => (pair && i === 1 ? <div key={i} className="bs-span2">{unitCell(1, i)}</div> : unitCell(1, i)))}
          </div>
        </div>
      </div>
      <aside className="bs-chain-box" aria-label="Chuỗi xử lý">
        <h3 className="ribbon">Chuỗi xử lý</h3>
        <ol className="bs-chain" ref={chainRef}>
          {chain.map((c, k) => {
            if ('head' in c) {
              const isCmp = c.head === 'So sánh từng vị trí';
              const on = isCmp ? tick > N && !done : c.head === 'Chiến lực gốc' ? tick === 0 : false;
              return (
                <li key={`h${k}`} className={`bs-head ${on ? 'on' : ''}`}>
                  {c.head}
                  {c.head === 'Chiến lực gốc' && <small> {trace.base[0].join(' / ')} · {trace.base[1].join(' / ')}</small>}
                  {isCmp && tick > N && <small> {totals[0].join(' / ')} · {totals[1].join(' / ')}</small>}
                </li>
              );
            }
            const s = trace.steps[c.idx];
            const src = sourceOf(s);
            const state = c.idx === cur ? 'on' : c.idx < applied ? 'done' : '';
            return (
              <li key={`s${c.idx}`} className={`bs-step ${state} ${s.blocked ? 'blocked' : ''}`}>
                <b>{src.name}</b> → {titles[s.targetSide]} · {slotLabels?.[s.targetSlot] ?? `V${s.targetSlot + 1}`}: {s.seal ? (s.effectKey === 'mark_tile_vp' ? 'khóa kỹ năng' : 'phong ấn') : <strong className={s.amount < 0 ? 'neg' : 'pos'}>{sign(s.amount)}</strong>}
                {s.blocked && <small> ({s.blocked})</small>}
              </li>
            );
          })}
          {N === 0 && <li className="bs-step muted">Không có hiệu ứng nào kích hoạt.</li>}
        </ol>
        {!done && (
          <button className="btn" onClick={() => { skipped.current = true; setIntroOn(false); setTick(N + 4); }}>
            Bỏ qua hoạt ảnh
          </button>
        )}
      </aside>
      {footer?.(settled)}
    </div>
  );
}
