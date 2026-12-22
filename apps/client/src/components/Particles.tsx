import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useFxMode } from '../features/game/fxSpeed';

/** Lớp hạt vẽ bằng canvas 2D, dùng cho màn chiến đấu (tia kỹ năng, vụ nổ, vết chém) và cánh hoa bay trên bàn cờ. */
interface P { x: number; y: number; vx: number; vy: number; g: number; drag: number; life: number; age: number; size: number; color: string; shape: 'dot' | 'petal'; rot: number; vr: number }
interface Beam { x0: number; y0: number; x1: number; y1: number; age: number; life: number; color: string; bad: boolean }
interface Slash { x: number; y: number; age: number; life: number; r: number }
export interface FxHandle {
  beam: (from: Element | null, to: Element | null, color: string, bad?: boolean) => void;
  burst: (at: Element | null, color: string, n?: number, shape?: 'dot' | 'petal') => void;
  slash: (a: Element | null, b: Element | null) => void;
}
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function FxCanvas({ handle, ambient = false, className = '' }: { handle?: Ref<FxHandle>; ambient?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<FxHandle | null>(null);
  const mode = useFxMode();
  const on = !reduced() && (!ambient || mode === 'normal');
  useImperativeHandle(handle, () => ({
    beam: (...a) => api.current?.beam(...a),
    burst: (...a) => api.current?.burst(...a),
    slash: (...a) => api.current?.slash(...a),
  }), []);
  useEffect(() => {
    const cv = ref.current;
    const c = cv?.getContext('2d');
    if (!on || !cv || !c) return;
    let ps: P[] = [];
    let beams: Beam[] = [];
    let slashes: Slash[] = [];
    let raf = 0;
    let last = 0;
    let W = 0, H = 0;
    const fit = () => {
      const k = Math.min(1.5, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      c.setTransform(k, 0, 0, k, 0, 0);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    fit();
    const pt = (el: Element) => {
      const a = el.getBoundingClientRect(), b = cv.getBoundingClientRect();
      const sx = b.width ? W / b.width : 1, sy = b.height ? H / b.height : 1;
      return { x: (a.left + a.width / 2 - b.left) * sx, y: (a.top + a.height / 2 - b.top) * sy };
    };
    const petal = (fresh: boolean): P => ({ x: rnd(-0.1, 1) * W, y: fresh ? rnd(0, H) : -12, vx: rnd(8, 26), vy: rnd(14, 34), g: 0, drag: 0, life: 1e9, age: rnd(0, 9), size: rnd(3.5, 7), color: ['#ffc2d6', '#ffd9e6', '#ff9fbf'][Math.floor(rnd(0, 3))], shape: 'petal', rot: rnd(0, 6), vr: rnd(-1.6, 1.6) });
    if (ambient) for (let i = 0; i < 22; i++) ps.push(petal(true));
    const draw = (now: number) => {
      raf = 0;
      if (ambient && now - last < 33) { raf = requestAnimationFrame(draw); return; }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      c.clearRect(0, 0, W, H);
      ps = ps.filter((p) => p.age < p.life);
      for (const p of ps) {
        p.age += dt;
        p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.g * dt;
        p.x += (p.vx + (p.shape === 'petal' ? Math.sin(p.age * 1.7) * 16 : 0)) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (ambient && (p.y > H + 14 || p.x > W + 14)) Object.assign(p, petal(false));
        const k = ambient ? 0.75 : 1 - p.age / p.life;
        c.globalAlpha = Math.max(0, k);
        c.fillStyle = p.color;
        if (p.shape === 'petal') {
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(p.age * 1.9)));
          c.beginPath(); c.moveTo(0, -p.size); c.quadraticCurveTo(p.size, -p.size * 0.3, 0, p.size); c.quadraticCurveTo(-p.size, -p.size * 0.3, 0, -p.size); c.fill(); c.restore();
        } else {
          c.globalCompositeOperation = 'lighter';
          c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, 7); c.fill();
          c.globalCompositeOperation = 'source-over';
        }
      }
      beams = beams.filter((b) => b.age < b.life);
      for (const b of beams) {
        b.age += dt;
        const f = Math.min(1, b.age / b.life);
        const e = f * f * (3 - 2 * f);
        const mx = (b.x0 + b.x1) / 2 + (b.y1 - b.y0) * 0.25, my = (b.y0 + b.y1) / 2 - Math.abs(b.x1 - b.x0) * 0.25 - 30;
        const x = (1 - e) ** 2 * b.x0 + 2 * (1 - e) * e * mx + e * e * b.x1, y = (1 - e) ** 2 * b.y0 + 2 * (1 - e) * e * my + e * e * b.y1;
        c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(x, y, 0, x, y, 26);
        g.addColorStop(0, '#fff'); g.addColorStop(0.3, b.color); g.addColorStop(1, 'transparent');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, 26, 0, 7); c.fill();
        c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 3; i++) ps.push({ x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: rnd(-26, 26), vy: rnd(-26, 26), g: b.bad ? 60 : -40, drag: 1, life: rnd(0.3, 0.7), age: 0, size: rnd(1.5, 4), color: b.color, shape: 'dot', rot: 0, vr: 0 });
        if (f >= 1) boom(b.x1, b.y1, b.color, 26, 'dot');
      }
      slashes = slashes.filter((s) => s.age < s.life);
      for (const s of slashes) {
        s.age += dt;
        const f = s.age / s.life, a = Math.min(1, f * 3.2);
        c.globalAlpha = Math.max(0, 1 - f); c.globalCompositeOperation = 'lighter';
        for (const d of [-1, 1]) {
          const x0 = s.x - s.r * d, y0 = s.y - s.r * 0.75, x1 = x0 + 2 * s.r * d * a, y1 = y0 + 1.5 * s.r * a;
          const nx = (1 - f) * 7;
          c.fillStyle = '#fff6d8';
          c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + nx * d, (y0 + y1) / 2 - nx, x1, y1); c.quadraticCurveTo((x0 + x1) / 2 - nx * d, (y0 + y1) / 2 + nx, x0, y0); c.fill();
        }
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = 1;
      if (ps.length || beams.length || slashes.length) raf = requestAnimationFrame(draw);
      else last = 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const boom = (x: number, y: number, color: string, n: number, shape: 'dot' | 'petal') => {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.28), v = rnd(40, 260);
        ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (shape === 'petal' ? 60 : 0), g: shape === 'petal' ? 70 : 160, drag: 2.4, life: rnd(0.45, shape === 'petal' ? 2 : 1.1), age: 0, size: rnd(2, shape === 'petal' ? 7 : 4.5), color, shape, rot: rnd(0, 6), vr: rnd(-5, 5) });
      }
    };
    api.current = {
      beam: (from, to, color, bad = false) => { if (!from || !to) return; const a = pt(from), b = pt(to); beams.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, age: 0, life: 0.6, color, bad }); wake(); },
      burst: (at, color, n = 34, shape = 'dot') => { if (!at) return; const a = pt(at); boom(a.x, a.y, color, n, shape); wake(); },
      slash: (a, b) => { if (!a || !b) return; const p = pt(a), q = pt(b); const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2; slashes.push({ x, y, age: 0, life: 0.55, r: 62 }); boom(x, y, '#ffd97a', 40, 'dot'); wake(); },
    };
    wake();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); api.current = null; };
  }, [on, ambient]);
  return on ? <canvas ref={ref} className={`fx-canvas ${className}`} aria-hidden /> : null;
}
