import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Element } from '@zomj/game-core';
import { useFxMode } from '../features/game/fxSpeed';
import { TILE_FRAG, packOps, tileMotionKey } from './tileMotion';

/**
 * Tranh động: lấy đúng ảnh tĩnh sẵn có rồi cho chuyển động bằng WebGL (tà áo/tóc/khói lay, nhân vật thở, hạt theo hệ).
 * Một canvas WebGL dùng chung vẽ cho mọi tranh rồi chép sang canvas 2D của từng tranh, nên không vướng giới hạn số context.
 * Không có WebGL, bật "giảm chuyển động" hoặc chế độ hoạt ảnh nhanh → trả null, ảnh tĩnh bên dưới vẫn hiển thị.
 */
/** 'tile': ảnh ô cờ, từng thành tố bên trong chuyển động riêng (tileMotion.ts). */
export type LiveKind = 'figure' | 'scene' | 'tile';
const FX: Record<Element, number> = { 'Bách Tướng': 0, Hỏa: 1, Thủy: 2, Phong: 3, Mộc: 4, Thổ: 5, Kim: 6, Lôi: 7, Hàn: 8, Ám: 9, Quang: 10 };

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision mediump float;
varying vec2 v;uniform sampler2D tex;uniform float t,fx,scene,seed,asp;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}
bool is(float k){return abs(fx-k)<.5;}
// hạt bay: lưới ô, mỗi ô tối đa 1 hạt
float mote(vec2 u,vec2 dir,float d,float r){u=u*vec2(1.,1./asp)*d-dir*t;vec2 c=floor(u);float k=h(c+seed);if(k<.62)return 0.;
 vec2 o=vec2(h(c+1.7),h(c+5.1))*.6+.2;o.x+=sin(t*1.3+k*40.)*.12;return smoothstep(r,0.,length(fract(u)-o))*(.55+.45*sin(t*3.+k*60.));}
void main(){
 vec2 u=v;float T=t+seed*11.;
 if(scene<.5){
  // giữ mặt/thân đứng yên, rìa tranh lay mạnh
  float m=smoothstep(.16,.62,length((u-vec2(.5,.34))*vec2(1.25,.95)));
  u=(u-vec2(.5,1.))/(1.+.013*sin(T*1.7)*smoothstep(1.,.2,u.y))+vec2(.5,1.);
  u=(u-.5)*.955+.5;
  u.x+=sin(T*.55)*.007*(1.-u.y);
  vec2 q=vec2(fbm(u*3.+vec2(T*.32,T*.1)),fbm(u*3.+vec2(-T*.22,T*.27)+9.))-.5;
  u+=q*vec2(.05,.034)*m;
  u.x+=sin(T*1.5+u.y*7.)*.0055*m;
 }else{
  u=(u-.5)*(.9-.035*sin(T*.18))+.5+vec2(sin(T*.13),cos(T*.11))*.03;
  u+=(vec2(fbm(u*4.+T*.2),fbm(u*4.-T*.17+4.))-.5)*.012;
 }
 if(is(1.))u.x+=sin(u.y*38.-T*5.)*.0022*smoothstep(.2,1.,u.y);
 if(is(2.))u+=vec2(sin(u.y*26.+T*2.2),cos(u.x*22.+T*1.9))*.0034*smoothstep(.35,1.,u.y);
 vec3 c=texture2D(tex,clamp(u,.002,.998)).rgb;vec3 a=vec3(0.);
 if(is(1.)){a+=vec3(1.,.45,.12)*(mote(v,vec2(.15,-.9),7.,.13)+mote(v+3.,vec2(-.1,-1.4),11.,.12));a+=vec3(1.,.32,.05)*pow(v.y,3.)*fbm(vec2(v.x*4.,v.y*3.+T*1.6))*.55;}
 else if(is(2.)){float w=sin(v.x*19.+sin(v.y*14.+T)*1.7+T*.9)*sin(v.y*17.-T*1.1);a+=vec3(.35,.75,1.)*pow(max(w,0.),5.)*.45;a+=vec3(.7,.9,1.)*mote(v,vec2(0.,-.5),7.,.1);}
 else if(is(3.)){float s=n(vec2(v.x*2.-T*1.7,v.y*26.+v.x*5.));a+=vec3(.85,1.,.95)*smoothstep(.8,1.,s)*.34;a+=vec3(.8,1.,.85)*mote(v,vec2(1.7,.25),7.,.1);}
 else if(is(4.)){a+=vec3(.55,.95,.35)*(mote(v,vec2(.35,.45),6.,.13)+mote(v+5.,vec2(-.25,.3),9.,.11));}
 else if(is(5.)){a+=vec3(1.,.78,.42)*(mote(v,vec2(.4,-.12),8.,.1)+mote(v+2.,vec2(.7,-.2),13.,.1))*.8;}
 else if(is(6.)){float g=fract((v.x+v.y*.45)*.55-T*.16);a+=vec3(1.,.96,.8)*smoothstep(.06,0.,abs(g-.5))*.42;a+=vec3(1.,.9,.6)*mote(v,vec2(.05,-.15),9.,.08);}
 else if(is(7.)){float k=floor(T*1.4);float f=step(.72,h(vec2(k,seed)))*pow(1.-fract(T*1.4),2.);float x=.5+(h(vec2(k,3.))-.5)*.8+(n(vec2(v.y*9.,k*7.))-.5)*.34;a+=vec3(.75,.65,1.)*f*(.16+.012/(abs(v.x-x)+.008));a+=vec3(.75,.6,1.)*mote(v,vec2(.2,-.5),9.,.08);}
 else if(is(8.)){a+=vec3(.9,.97,1.)*(mote(v,vec2(.2,.55),6.,.12)+mote(v+4.,vec2(-.15,.85),11.,.12)*.8);}
 else if(is(9.)){float s=fbm(vec2(v.x*3.+T*.2,v.y*3.+T*.35));c*=1.-.38*smoothstep(.42,.8,s)*smoothstep(.1,.9,v.y);a+=vec3(.62,.25,.95)*mote(v,vec2(.1,-.45),7.,.13)+vec3(.3,.1,.5)*smoothstep(.5,.85,s)*.3;}
 else if(is(10.)){float g=atan(v.x-.5,v.y+.25);a+=vec3(1.,.93,.65)*pow(.5+.5*sin(g*16.+T*.5)*sin(g*9.-T*.3),3.)*(1.-v.y)*.42;a+=vec3(1.,.95,.7)*mote(v,vec2(.05,-.25),7.,.1);}
 else{a+=vec3(1.,.82,.45)*mote(v,vec2(.25,-.35),7.,.1);}
 gl_FragColor=vec4(1.-(1.-c)*(1.-clamp(a,0.,1.)),1.);}`;

interface Inst { out: CanvasRenderingContext2D; el: HTMLCanvasElement; src: string; fx: number; scene: boolean; tile: string | null; seed: number; seen: boolean; ready: () => void; shown: boolean }
type Loc = Record<string, WebGLUniformLocation | null>;
interface Prog { pr: WebGLProgram; loc: Loc }
interface GL { gl: WebGLRenderingContext; cv: HTMLCanvasElement; art: Prog; tile: Prog | null }

const insts = new Set<Inst>();
const textures = new Map<string, { tex: WebGLTexture | null; w: number; h: number; bad: boolean }>();
let G: GL | null | undefined;
let raf = 0;
let lastT = 0;
let gap = 33; // ~30 khung/giây; máy yếu tự giãn ra
let cost = 0;

function init(): GL | null {
  if (G !== undefined) return G;
  G = null;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) return G;
    const mk = (type: number, s: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
      return sh;
    };
    const link = (frag: string, names: string[]): Prog => {
      const pr = gl.createProgram()!;
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, frag));
      gl.bindAttribLocation(pr, 0, 'p');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
      return { pr, loc: Object.fromEntries(names.map((k) => [k, gl.getUniformLocation(pr, k)])) };
    };
    const art = link(FRAG, ['t', 'fx', 'scene', 'seed', 'asp']);
    let tile: Prog | null = null;
    try { tile = link(TILE_FRAG, ['t', 'seed', 'A', 'B', 'C']); } catch (e) { console.warn('Ô động không dùng được, giữ ảnh tĩnh.', e); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    cv.addEventListener('webglcontextlost', () => { G = null; textures.clear(); cancelAnimationFrame(raf); raf = 0; insts.forEach((i) => (i.el.style.opacity = '0')); });
    G = { gl, cv, art, tile };
  } catch (e) {
    console.warn('Tranh động không dùng được, giữ ảnh tĩnh.', e);
  }
  return G;
}

function texture(g: GL, src: string) {
  let t = textures.get(src);
  if (t) return t;
  t = { tex: null, w: 0, h: 0, bad: false };
  textures.set(src, t);
  const slot = t;
  const img = new Image();
  img.onload = () => {
    try {
      const { gl } = g;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      Object.assign(slot, { tex, w: img.naturalWidth, h: img.naturalHeight });
    } catch { slot.bad = true; }
  };
  img.onerror = () => { slot.bad = true; };
  img.src = src;
  return t;
}

function frame(now: number) {
  raf = insts.size ? requestAnimationFrame(frame) : 0;
  if (now - lastT < gap || document.hidden || !G) return;
  lastT = now;
  const t0 = performance.now();
  const { gl, cv } = G;
  let drawn = 0;
  for (const i of insts) {
    if (!i.seen) continue;
    const prog = i.tile ? G.tile : G.art;
    if (!prog) continue;
    const { loc } = prog;
    const tx = texture(G, i.src);
    if (!tx.tex) continue;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(48, Math.min(tx.w, Math.round(i.el.clientWidth * dpr), 640));
    const h = Math.round((w * tx.h) / tx.w);
    if (i.el.width !== w || i.el.height !== h) { i.el.width = w; i.el.height = h; }
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, tx.tex);
    gl.useProgram(prog.pr);
    gl.uniform1f(loc.t, (now / 1000) % 1000);
    gl.uniform1f(loc.seed, i.seed);
    if (i.tile) {
      const o = packOps(i.tile);
      gl.uniform4fv(loc.A, o.a);
      gl.uniform4fv(loc.B, o.b);
      gl.uniform3fv(loc.C, o.c);
    } else {
      gl.uniform1f(loc.fx, i.fx);
      gl.uniform1f(loc.scene, i.scene ? 1 : 0);
      gl.uniform1f(loc.asp, w / h);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    i.out.clearRect(0, 0, w, h);
    i.out.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
    if (!i.shown) { i.shown = true; i.ready(); }
    drawn++;
  }
  // Máy yếu: giãn nhịp vẽ, tệ quá thì thôi (ảnh tĩnh bên dưới vẫn còn).
  if (drawn) {
    cost = cost * 0.94 + (performance.now() - t0) * 0.06;
    gap = cost > 24 ? 125 : cost > 11 ? 66 : 33;
  }
}

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function LiveArt({ src, element, kind = 'figure', className = '', style }: { src: string; element?: Element; kind?: LiveKind; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mode = useFxMode();
  const [show, setShow] = useState(false);
  const tile = kind === 'tile' ? tileMotionKey(src) : null;
  const enabled = mode === 'normal' && !reduced() && (kind !== 'tile' || !!tile);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || !init()) return;
    const out = el.getContext('2d');
    if (!out) return;
    setShow(false);
    const inst: Inst = { out, el, src, fx: element ? FX[element] ?? 0 : 0, scene: kind === 'scene', tile, seed: Math.random(), seen: false, ready: () => setShow(true), shown: false };
    const io = new IntersectionObserver((es) => { inst.seen = es[es.length - 1].isIntersecting; });
    io.observe(el);
    insts.add(inst);
    if (!raf) raf = requestAnimationFrame(frame);
    return () => { io.disconnect(); insts.delete(inst); };
  }, [enabled, src, element, kind, tile]);
  if (!enabled) return null;
  return <canvas ref={ref} className={`live-art ${className}`} style={{ ...style, opacity: show ? 1 : 0 }} aria-hidden />;
}
