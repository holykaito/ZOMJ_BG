import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Element } from '@zomj/game-core';
import { useFxMode } from '../features/game/fxSpeed';
import { elementFrag } from './elementFx';
import { tileFrag, tileMotionKey } from './tileMotion';

/**
 * Tranh động bằng WebGL trên ảnh tĩnh sẵn có. Thức thần/Boss: ảnh đứng yên, phủ hiệu ứng riêng của từng hệ (đợt 24).
 * Ô cờ và vùng lãnh địa: từng thành tố trong ảnh chuyển động (tileMotion.ts).
 * Không có WebGL, bật "giảm chuyển động" hoặc chế độ hoạt ảnh nhanh → trả null, ảnh tĩnh bên dưới vẫn hiển thị.
 *
 * Đợt 26 (giảm lag):
 *  - Mỗi nhịp vẽ gom mọi tranh vào MỘT canvas WebGL rồi mới chép ra, thay vì vẽ và chép xen kẽ từng tranh (mỗi lần xen kẽ bắt GPU dừng chờ).
 *  - Ô trùng ảnh (vd 6 ô Triệu hồi) chỉ vẽ một lần. Vùng lãnh địa chỉ vẽ phần tam giác nhìn thấy.
 *  - Có popup / cửa sổ / trận đấu che thì tranh trên bàn cờ tạm dừng.
 *  - Shader nhỏ riêng từng ảnh, biên dịch lần lượt và không chặn trang. Ảnh giải mã ngoài luồng chính.
 *  - Đo nhịp khung hình thật của trang: máy không kịp thì tự hạ mức (xem LEVELS).
 */
/** 'tile' / 'scene': ảnh ô cờ / vùng lãnh địa, từng thành tố bên trong chuyển động riêng (tileMotion.ts). */
export type LiveKind = 'figure' | 'scene' | 'tile';
const FX: Record<Element, number> = { 'Bách Tướng': 0, Hỏa: 1, Thủy: 2, Phong: 3, Mộc: 4, Thổ: 5, Kim: 6, Lôi: 7, Hàn: 8, Ám: 9, Quang: 10 };

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';

interface Inst { out: CanvasRenderingContext2D; el: HTMLCanvasElement; src: string; /** Khoá shader: "tile:summon" hoặc "fx:1:-1". */ prog: string; frag: () => string; board: boolean; zone: string | null; seen: boolean; ready: () => void; shown: boolean; at: number }
interface Prog { pr: WebGLProgram; vs: WebGLShader; fs: WebGLShader; state: 'pending' | 'ok' | 'bad'; loc: { t: WebGLUniformLocation | null; seed: WebGLUniformLocation | null; asp: WebGLUniformLocation | null } }
interface Tex { tex: WebGLTexture | null; w: number; h: number; used: number }
interface GL { gl: WebGLRenderingContext; cv: HTMLCanvasElement; par: { COMPLETION_STATUS_KHR: number } | null }

const ATLAS_W = 1280, ATLAS_H = 1024;
const MAX_TEXTURES = 40;
/** Canvas 2D nhỏ hơn cỡ này có thể bị trình duyệt vẽ bằng CPU, khiến mỗi lần chép phải đọc ngược từ GPU. */
const MIN_AREA = 130 * 130;
/** Mức chất lượng, tự hạ khi máy không kịp: nhịp vẽ (ms) của thẻ và của bàn cờ (0 = tắt, còn ảnh tĩnh), tỉ lệ độ phân giải. */
const LEVELS = [
  { figure: 30, board: 48, scale: 1 },
  { figure: 48, board: 95, scale: 0.75 },
  { figure: 64, board: 0, scale: 0.6 },
  { figure: 0, board: 0, scale: 0.6 },
];

const insts = new Set<Inst>();
const textures = new Map<string, Tex>();
const programs = new Map<string, Prog>();
let G: GL | null | undefined;
let raf = 0;
let lastTick = 0;

function init(): GL | null {
  if (G !== undefined) return G;
  G = null;
  try {
    const cv = document.createElement('canvas');
    cv.width = ATLAS_W;
    cv.height = ATLAS_H;
    const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return G;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    cv.addEventListener('webglcontextlost', () => { G = null; textures.clear(); programs.clear(); cancelAnimationFrame(raf); raf = 0; insts.forEach((i) => (i.el.style.opacity = '0')); });
    G = { gl, cv, par: gl.getExtension('KHR_parallel_shader_compile') };
  } catch (e) {
    console.warn('Tranh động không dùng được, giữ ảnh tĩnh.', e);
  }
  return G;
}

/** Bắt đầu biên dịch, không chờ kết quả (hỏi lại ở nhịp sau bằng settle). */
function startProgram({ gl }: GL, key: string, frag: string) {
  const mk = (type: number, s: string) => { const sh = gl.createShader(type)!; gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
  const pr = gl.createProgram()!;
  const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, frag);
  gl.attachShader(pr, vs);
  gl.attachShader(pr, fs);
  gl.bindAttribLocation(pr, 0, 'p');
  gl.linkProgram(pr);
  programs.set(key, { pr, vs, fs, state: 'pending', loc: { t: null, seed: null, asp: null } });
}

function settle({ gl, par }: GL, key: string, p: Prog) {
  if (par && !gl.getProgramParameter(p.pr, par.COMPLETION_STATUS_KHR)) return;
  if (gl.getProgramParameter(p.pr, gl.LINK_STATUS)) {
    p.state = 'ok';
    p.loc = { t: gl.getUniformLocation(p.pr, 't'), seed: gl.getUniformLocation(p.pr, 'seed'), asp: gl.getUniformLocation(p.pr, 'asp') };
  } else {
    p.state = 'bad';
    if (!gl.isContextLost()) console.warn(`Tranh động ${key} không dùng được, giữ ảnh tĩnh.`, gl.getShaderInfoLog(p.fs), gl.getProgramInfoLog(p.pr));
  }
  gl.deleteShader(p.vs);
  gl.deleteShader(p.fs);
}

async function loadTexture(g: GL, src: string, slot: Tex) {
  const { gl } = g;
  try {
    const blob = await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
    if (G !== g || textures.get(src) !== slot) return bmp.close();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    Object.assign(slot, { tex, w: bmp.width, h: bmp.height });
    bmp.close();
  } catch { /* giữ ảnh tĩnh */ }
}

function texture(g: GL, src: string, now: number): Tex {
  let t = textures.get(src);
  if (!t) {
    if (textures.size >= MAX_TEXTURES) {
      const inUse = new Set([...insts].map((i) => i.src));
      const old = [...textures].filter(([k]) => !inUse.has(k)).sort((a, b) => a[1].used - b[1].used)[0];
      if (old) { g.gl.deleteTexture(old[1].tex); textures.delete(old[0]); }
    }
    t = { tex: null, w: 0, h: 0, used: now };
    textures.set(src, t);
    void loadTexture(g, src, t);
  }
  t.used = now;
  return t;
}

/** Phần nhìn thấy của một vùng lãnh địa (tam giác, xem .zone-* trong global.css) đổi sang toạ độ ảnh (object-fit: cover). */
const ZONE_TRI: Record<string, number[]> = { top: [0, 0, 1, 0, 0.5, 0.5], right: [1, 0, 1, 1, 0.5, 0.5], bottom: [1, 1, 0, 1, 0.5, 0.5], left: [0, 1, 0, 0, 0.5, 0.5] };
const FULL = new Float32Array([-1, -1, 3, -1, -1, 3]);
function mesh(i: Inst, tx: Tex): Float32Array {
  const tri = i.zone ? ZONE_TRI[i.zone] : undefined;
  const W = i.el.clientWidth, H = i.el.clientHeight;
  if (!tri || !W || !H) return FULL;
  const s = Math.max(W / tx.w, H / tx.h), iw = tx.w * s, ih = tx.h * s;
  const ox = (W - iw) * 0.5, oy = (H - ih) * (i.zone === 'top' ? 0.3 : 0.5);
  const cx = (tri[0] + tri[2] + tri[4]) / 3, cy = (tri[1] + tri[3] + tri[5]) / 3;
  const out = new Float32Array(6);
  for (let k = 0; k < 6; k += 2) {
    // nới 4% quanh trọng tâm để mép không hở
    const x = (cx + (tri[k] - cx) * 1.04) * W, y = (cy + (tri[k + 1] - cy) * 1.04) * H;
    out[k] = ((x - ox) / iw) * 2 - 1;
    out[k + 1] = 1 - ((y - oy) / ih) * 2;
  }
  return out;
}

/* ---- Tự chỉnh mức theo nhịp khung hình thật ---- */
let level = 0;
let deltas: number[] = [];
let lastRaf = 0;
let skip = 1; // bỏ lượt đo ngay sau khi đổi mức / vừa vào trận
let badRuns = 0;
let goodRuns = 0;
let raises = 0;
let before = 0; // nhịp trước lần hạ gần nhất, để biết hạ có ích không
let floorLevel = LEVELS.length - 1;
/** localStorage zomj.live = 'full': luôn vẽ đủ (dùng khi kiểm thử trên máy không có GPU). */
const pinned = (() => { try { return localStorage.getItem('zomj.live') === 'full'; } catch { return false; } })();

function setLevel(n: number) {
  level = n;
  skip = 1;
  badRuns = goodRuns = 0;
  document.documentElement.dataset.live = String(n);
  // Loại tranh bị tắt ở mức này: trả về ảnh tĩnh bên dưới.
  insts.forEach((i) => { if (!(i.board ? LEVELS[n].board : LEVELS[n].figure)) { i.el.style.opacity = '0'; i.shown = false; } });
}

function watch(now: number, drawing: boolean) {
  const d = now - lastRaf;
  lastRaf = now;
  if (pinned || !drawing || d > 1000) return;
  deltas.push(d);
  if (deltas.length < 45) return;
  const avg = deltas.reduce((x, y) => x + y, 0) / deltas.length;
  deltas = [];
  if (skip) { skip--; return; }
  const bad = avg > 23; // dưới ~43 khung/giây
  badRuns = bad ? badRuns + 1 : 0;
  goodRuns = bad ? 0 : goodRuns + 1;
  if (before) {
    // Hạ mức mà nhịp không khá lên (vd màn hình 30 Hz, chế độ tiết kiệm pin): lỗi không ở tranh động, trả lại mức cũ.
    if (avg > before * 0.92 && avg < 45) { floorLevel = level - 1; setLevel(level - 1); }
    before = 0;
    return;
  }
  if (badRuns >= 2 && level < floorLevel) {
    before = avg;
    setLevel(level + 1);
  } else if (goodRuns >= 30 && level > 0 && raises < 2) {
    raises++;
    setLevel(level - 1);
  }
}

/** Bàn cờ đang bị popup, cửa sổ hoặc màn trận che. */
const covered = (figures: boolean) => figures || !!document.querySelector('.modal-backdrop, .fx-war, .flow-pop');

function frame(now: number) {
  raf = insts.size && level < LEVELS.length - 1 ? requestAnimationFrame(frame) : 0;
  const g = G;
  if (!g || document.hidden) return;
  if (now - lastTick < 30) return watch(now, true);
  lastTick = now;
  const { gl, cv } = g;
  const L = LEVELS[level];

  // 1. Gom tranh cùng ảnh + cùng cỡ thành nhóm, chỉ lấy nhóm tới hạn vẽ.
  const seen = [...insts].filter((i) => i.seen);
  const pause = covered(seen.some((i) => !i.board));
  const groups = new Map<string, { list: Inst[]; tx: Tex; w: number; h: number; at: number }>();
  let compiling = false;
  let want: Inst | undefined;
  for (const [k, p] of programs) if (p.state === 'pending') { settle(g, k, p); compiling ||= p.state === 'pending'; }
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  for (const i of seen) {
    const p = programs.get(i.prog);
    if (!p && (!want || (want.board && !i.board))) want = i;
    const every = i.board ? L.board : L.figure;
    if (!every || (i.shown && ((i.board && pause) || now - i.at < every))) continue;
    const tx = texture(g, i.src, now);
    if (!tx.tex || p?.state !== 'ok') continue;
    let w = Math.max(48, Math.min(tx.w, Math.round(i.el.clientWidth * dpr), 640)) * L.scale;
    w = Math.max(w, Math.sqrt((MIN_AREA * tx.w) / tx.h));
    w = Math.round(Math.min(w, ATLAS_W, (ATLAS_H * tx.w) / tx.h));
    const h = Math.min(ATLAS_H, Math.round((w * tx.h) / tx.w));
    const key = `${i.src}|${i.prog}|${w}|${i.zone ?? ''}`;
    const e = groups.get(key);
    if (e) { e.list.push(i); e.at = Math.min(e.at, i.at); } else groups.set(key, { list: [i], tx, w, h, at: i.at });
  }
  if (want && !compiling) { startProgram(g, want.prog, want.frag()); compiling = true; }
  watch(now, !compiling);
  if (!groups.size) return;

  // 2. Vẽ hết vào một canvas (nhóm chờ lâu nhất trước; không đủ chỗ thì nhường nhịp sau).
  const placed: { list: Inst[]; x: number; y: number; w: number; h: number }[] = [];
  let x = 0, y = 0, row = 0;
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  for (const { list, tx, w, h } of [...groups.values()].sort((a, b) => a.at - b.at || b.h - a.h)) {
    if (x + w > ATLAS_W) { x = 0; y += row; row = 0; }
    if (y + h > ATLAS_H) continue;
    const { pr, loc } = programs.get(list[0].prog)!;
    gl.viewport(x, ATLAS_H - y - h, w, h);
    gl.useProgram(pr);
    gl.bindTexture(gl.TEXTURE_2D, tx.tex);
    gl.bufferData(gl.ARRAY_BUFFER, mesh(list[0], tx), gl.STREAM_DRAW);
    gl.uniform1f(loc.t, (now / 1000) % 1000);
    gl.uniform1f(loc.seed, seedOf(list[0].src));
    gl.uniform1f(loc.asp, w / h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    placed.push({ list, x, y, w, h });
    x += w;
    row = Math.max(row, h);
  }

  // 3. Chép ra canvas của từng tranh.
  for (const { list, x: sx, y: sy, w, h } of placed)
    for (const i of list) {
      if (i.el.width !== w || i.el.height !== h) { i.el.width = w; i.el.height = h; } else i.out.clearRect(0, 0, w, h);
      i.out.drawImage(cv, sx, sy, w, h, 0, 0, w, h);
      i.at = now;
      if (!i.shown) { i.shown = true; i.el.style.opacity = '1'; i.ready(); }
    }
}

/** Độ lệch pha 0..1 cố định theo ảnh, để các ảnh khác nhau không chuyển động cùng nhịp. */
const seedOf = (s: string) => { let h = 7; for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) % 997; return h / 997; };

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function LiveArt({ src, element, element2, kind = 'figure', className = '', style }: { src: string; element?: Element; element2?: Element; kind?: LiveKind; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mode = useFxMode();
  const [show, setShow] = useState(false);
  const tile = kind === 'figure' ? null : tileMotionKey(src);
  const enabled = mode === 'normal' && !reduced() && (kind === 'figure' || !!tile);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || level >= LEVELS.length - 1 || !init()) return;
    const out = el.getContext('2d');
    if (!out) return;
    setShow(false);
    const a = element ? FX[element] ?? 0 : 0, b = element2 ? FX[element2] ?? -1 : -1;
    const zone = /zone-(top|right|bottom|left)/.exec(el.closest('.zone')?.className ?? '')?.[1] ?? null;
    const inst: Inst = { out, el, src, prog: tile ? `tile:${tile}` : `fx:${a}:${b}`, frag: () => (tile ? tileFrag(tile) : elementFrag(a, b)), board: !!el.closest('.board'), zone, seen: false, ready: () => setShow(true), shown: false, at: 0 };
    const io = new IntersectionObserver((es) => { inst.seen = es[es.length - 1].isIntersecting; });
    io.observe(el);
    insts.add(inst);
    if (!raf) raf = requestAnimationFrame(frame);
    return () => { io.disconnect(); insts.delete(inst); };
  }, [enabled, src, element, element2, kind, tile]);
  if (!enabled) return null;
  return <canvas ref={ref} className={`live-art ${className}`} style={{ ...style, opacity: show ? 1 : 0 }} aria-hidden />;
}
