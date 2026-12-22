/**
 * Đợt 23: chuyển động BÊN TRONG hình ô cờ. Mỗi ô có danh sách "thành tố" (vị trí đo trên ảnh 256×256, toạ độ 0–1)
 * và shader làm từng thành tố chuyển động riêng: tua đung đưa, cổng xoáy, nước chảy, đèn lập loè, bùa lơ lửng…
 * Khung vàng và phần còn lại của ảnh đứng yên. Đổi ảnh ô thì chỉnh lại toạ độ ở đây.
 */
type RGB = [number, number, number];
/** [kiểu, tâm x, tâm y, bán kính x, bán kính y, biên độ, tốc độ, pha, màu] */
type Op = [kind: number, x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase: number, color: RGB];
type Mk = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase?: number) => Op;
const op = (kind: number): Mk => (x, y, rx, ry, amp, speed, phase = 0) => [kind, x, y, rx, ry, amp, speed, phase, [0, 0, 0]];
/** Vật treo: đầu trên đứng yên, đầu dưới đung đưa. */
const hang = op(1);
/** Khói, hoa lá, vải: gợn sóng. */
const wave = op(2);
/** Vật lơ lửng lên xuống. */
const bob = op(3);
/** Xoay liên tục bên trong vòng tròn (cổng, cầu linh lực). */
const spin = op(4);
/** Dòng chảy (pha = hướng, radian; π/2 = xuống). */
const flow = op(5);
/** Gợn nước đồng tâm. */
const ripple = op(7);
/** Phồng xẹp như thở. */
const breathe = op(8);
/** Lắc quanh tâm (biên độ radian). */
const rock = op(10);
/** Ánh sáng phập phồng / lập loè (tốc độ lớn). */
const glow = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, color: RGB, phase = 0): Op => [6, x, y, rx, ry, amp, speed, phase, color];
/** Hạt bay trong vùng: biên độ = độ dày hạt, tốc độ dương rơi xuống, âm bay lên. */
const motes = (x: number, y: number, rx: number, ry: number, size: number, speed: number, color: RGB, density = 7): Op => [9, x, y, rx, ry, size, speed, density, color];
/** Vệt sáng quét qua. */
const sheen = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase: number, color: RGB): Op => [11, x, y, rx, ry, amp, speed, phase, color];

const PINK: RGB = [1, 0.62, 0.74], GOLD: RGB = [1, 0.85, 0.42], LAMP: RGB = [1, 0.62, 0.2], CYAN: RGB = [0.35, 0.95, 1], VIOLET: RGB = [0.72, 0.4, 1];

export const TILE_MOTION: Record<string, Op[]> = {
  start: [hang(0.51, 0.52, 0.2, 0.14, 0.045, 1.9), wave(0.1, 0.55, 0.17, 0.27, 0.016, 1.6), wave(0.87, 0.8, 0.14, 0.18, 0.014, 1.4, 2), wave(0.88, 0.2, 0.13, 0.15, 0.014, 1.5, 4), flow(0.5, 0.68, 0.24, 0.09, 0.05, 0.22), glow(0.51, 0.16, 0.2, 0.18, 0.4, 1.5, [1, 0.5, 0.3]), motes(0.5, 0.55, 0.5, 0.5, 0.17, 0.75, PINK, 5)],
  summon: [spin(0.5, 0.4, 0.25, 0.25, 0.55, 1), wave(0.7, 0.2, 0.22, 0.2, 0.034, 1.9), wave(0.13, 0.45, 0.14, 0.27, 0.03, 1.7, 2), wave(0.87, 0.4, 0.12, 0.17, 0.03, 1.8, 4), hang(0.2, 0.83, 0.11, 0.15, 0.05, 1.8), hang(0.8, 0.83, 0.11, 0.15, 0.05, 1.8, 1.2), glow(0.5, 0.4, 0.34, 0.34, 0.5, 2, VIOLET), motes(0.5, 0.35, 0.4, 0.4, 0.13, -0.9, [0.8, 0.7, 1], 8)],
  event: [hang(0.61, 0.78, 0.16, 0.2, 0.055, 1.7), hang(0.88, 0.61, 0.12, 0.14, 0.035, 2.1, 1), wave(0.42, 0.5, 0.22, 0.3, 0.012, 1.4), rock(0.3, 0.11, 0.14, 0.11, 0.3, 1.2), rock(0.92, 0.31, 0.08, 0.09, 0.4, 1.5, 1), rock(0.86, 0.86, 0.12, 0.11, 0.3, 1.1, 3), rock(0.1, 0.82, 0.08, 0.09, 0.4, 1.4, 4), glow(0.56, 0.52, 0.13, 0.13, 0.55, 2.2, [1, 0.35, 0.2]), motes(0.5, 0.5, 0.5, 0.5, 0.17, 0.8, [1, 0.45, 0.2], 5)],
  monster: [wave(0.21, 0.24, 0.23, 0.25, 0.026, 3.2), bob(0.21, 0.28, 0.24, 0.26, 0.022, 1.7), rock(0.75, 0.34, 0.25, 0.36, 0.06, 1.3, 1), breathe(0.5, 0.66, 0.32, 0.3, 0.035, 2.1), wave(0.87, 0.68, 0.12, 0.22, 0.026, 1.8, 3), wave(0.1, 0.68, 0.11, 0.18, 0.026, 1.7, 5), glow(0.17, 0.33, 0.06, 0.05, 1, 3.1, [1, 0.8, 0.3]), glow(0.28, 0.33, 0.06, 0.05, 1, 3.1, [1, 0.8, 0.3]), glow(0.4, 0.46, 0.13, 0.06, 0.55, 2.3, CYAN, 2), motes(0.25, 0.4, 0.35, 0.5, 0.13, -0.8, VIOLET, 7)],
  teleport: [spin(0.51, 0.47, 0.25, 0.26, 1.15, 1), wave(0.16, 0.2, 0.12, 0.14, 0.032, 1.9), wave(0.9, 0.23, 0.09, 0.14, 0.03, 1.8, 2), wave(0.86, 0.82, 0.12, 0.14, 0.03, 1.7, 4), hang(0.19, 0.52, 0.07, 0.11, 0.035, 2), hang(0.82, 0.52, 0.07, 0.11, 0.035, 2, 1.4), glow(0.51, 0.48, 0.36, 0.36, 0.5, 1.9, CYAN), motes(0.5, 0.5, 0.4, 0.45, 0.13, -1, [0.6, 1, 1], 8)],
  fusion: [spin(0.28, 0.35, 0.145, 0.145, 0.9, 1), spin(0.78, 0.34, 0.135, 0.135, -0.9, 1), spin(0.53, 0.52, 0.115, 0.115, 1.6, 1), wave(0.25, 0.15, 0.2, 0.13, 0.03, 1.8), wave(0.72, 0.17, 0.2, 0.13, 0.03, 1.7, 3), wave(0.53, 0.37, 0.12, 0.09, 0.022, 3, 1), hang(0.3, 0.85, 0.1, 0.13, 0.05, 1.8), hang(0.77, 0.85, 0.1, 0.13, 0.05, 1.8, 1.2), glow(0.53, 0.52, 0.22, 0.22, 0.7, 2.4, LAMP), motes(0.53, 0.45, 0.4, 0.4, 0.13, -0.9, GOLD, 8)],
  vault: [rock(0.5, 0.485, 0.15, 0.15, 0.75, 0.9), hang(0.36, 0.23, 0.06, 0.09, 0.035, 2), hang(0.65, 0.23, 0.06, 0.09, 0.035, 2, 1.5), glow(0.11, 0.55, 0.13, 0.12, 0.75, 7, LAMP), glow(0.9, 0.55, 0.13, 0.12, 0.75, 7, LAMP, 2.5), glow(0.5, 0.72, 0.18, 0.1, 0.75, 2.2, CYAN), sheen(0.5, 0.48, 0.32, 0.32, 0.45, 0.22, 0, GOLD), sheen(0.55, 0.85, 0.18, 0.1, 0.7, 0.34, 0.4, GOLD), motes(0.5, 0.68, 0.3, 0.22, 0.13, -0.6, [0.6, 1, 0.95], 9)],
  shrine: [bob(0.17, 0.36, 0.07, 0.07, 0.024, 1.8), bob(0.12, 0.47, 0.07, 0.07, 0.024, 1.6, 1.5), bob(0.25, 0.56, 0.07, 0.07, 0.024, 1.9, 3), bob(0.9, 0.27, 0.06, 0.07, 0.024, 1.7, 4), bob(0.82, 0.57, 0.08, 0.08, 0.024, 1.5, 5), hang(0.4, 0.42, 0.06, 0.1, 0.035, 1.9), hang(0.62, 0.42, 0.06, 0.1, 0.035, 1.9, 1.3), wave(0.14, 0.12, 0.18, 0.15, 0.014, 1.5), wave(0.86, 0.12, 0.18, 0.15, 0.014, 1.4, 3), glow(0.5, 0.12, 0.28, 0.32, 0.5, 1.1, [1, 0.9, 0.55]), sheen(0.49, 0.53, 0.1, 0.1, 0.9, 0.3, 0, [1, 1, 1]), glow(0.2, 0.72, 0.1, 0.1, 0.7, 7, LAMP), glow(0.8, 0.72, 0.1, 0.1, 0.7, 7, LAMP, 2.5), motes(0.5, 0.5, 0.5, 0.5, 0.16, 0.7, PINK, 6)],
  spring: [flow(0.54, 0.41, 0.06, 0.15, 0.11, 1.5, 1.5708), ripple(0.55, 0.535, 0.29, 0.1, 0.02, 4.2), wave(0.72, 0.27, 0.13, 0.15, 0.036, 1.7), wave(0.14, 0.31, 0.13, 0.16, 0.018, 1.8), wave(0.22, 0.76, 0.2, 0.18, 0.016, 1.6, 3), glow(0.55, 0.53, 0.28, 0.1, 0.4, 2.1, CYAN), sheen(0.55, 0.53, 0.26, 0.08, 0.5, 0.3, 0, [0.85, 1, 1]), motes(0.56, 0.42, 0.22, 0.14, 0.13, -0.9, [0.85, 1, 1], 11)],
  exchange: [rock(0.26, 0.38, 0.22, 0.24, 0.11, 1.4), bob(0.26, 0.4, 0.24, 0.28, 0.022, 1.7), rock(0.73, 0.42, 0.22, 0.24, 0.11, 1.4, 3), bob(0.73, 0.43, 0.24, 0.28, 0.022, 1.7, 3), hang(0.18, 0.7, 0.13, 0.15, 0.05, 1.9), hang(0.78, 0.76, 0.14, 0.15, 0.05, 1.9, 1.5), sheen(0.53, 0.2, 0.2, 0.11, 1, 0.42, 0, [1, 1, 0.75]), sheen(0.5, 0.72, 0.2, 0.12, 1, -0.42, 0.5, [1, 1, 0.75]), motes(0.5, 0.45, 0.42, 0.42, 0.12, -0.6, GOLD, 8)],
  rift: [wave(0.42, 0.45, 0.16, 0.5, 0.022, 4.2), spin(0.44, 0.38, 0.1, 0.09, 1.4, 1), rock(0.66, 0.63, 0.22, 0.27, 0.16, 1.2), rock(0.24, 0.22, 0.2, 0.2, 0.22, 0.9, 2), bob(0.73, 0.17, 0.08, 0.09, 0.03, 1.6), bob(0.9, 0.2, 0.08, 0.09, 0.03, 1.4, 2), bob(0.08, 0.48, 0.07, 0.08, 0.03, 1.5, 4), bob(0.2, 0.77, 0.08, 0.08, 0.03, 1.7, 1), glow(0.42, 0.45, 0.17, 0.5, 0.8, 9, VIOLET), flow(0.67, 0.64, 0.05, 0.07, 0.04, 1.2, 1.5708), motes(0.45, 0.5, 0.45, 0.5, 0.13, -1, [0.9, 0.7, 1], 8)],
  shop: [hang(0.3, 0.41, 0.12, 0.17, 0.05, 1.6), hang(0.9, 0.45, 0.09, 0.17, 0.05, 1.6, 1.3), hang(0.06, 0.5, 0.06, 0.14, 0.035, 2, 2), wave(0.63, 0.4, 0.24, 0.1, 0.02, 2.6), wave(0.8, 0.1, 0.22, 0.12, 0.014, 1.5), glow(0.3, 0.42, 0.13, 0.14, 0.6, 6, LAMP), glow(0.9, 0.44, 0.1, 0.13, 0.6, 6, LAMP, 2.5), glow(0.45, 0.52, 0.2, 0.12, 0.3, 5, LAMP, 1), sheen(0.69, 0.63, 0.1, 0.11, 0.6, 0.25, 0.3, [0.9, 0.95, 1]), motes(0.6, 0.4, 0.4, 0.45, 0.16, 0.7, PINK, 6)],
};
export const MAX_OPS = 14;

/** Trải danh sách thành uniform (đệm 0 cho đủ MAX_OPS). */
const packed = new Map<string, { a: Float32Array; b: Float32Array; c: Float32Array }>();
export function packOps(key: string) {
  let p = packed.get(key);
  if (p) return p;
  p = { a: new Float32Array(MAX_OPS * 4), b: new Float32Array(MAX_OPS * 4), c: new Float32Array(MAX_OPS * 3) };
  (TILE_MOTION[key] ?? []).slice(0, MAX_OPS).forEach(([k, x, y, rx, ry, amp, speed, phase, color], i) => {
    p!.a.set([x, y, rx, ry], i * 4);
    p!.b.set([k, amp, speed, phase], i * 4);
    p!.c.set(color, i * 3);
  });
  packed.set(key, p);
  return p;
}

/** Tên file ảnh ô (…/tiles/summon.webp) → khoá trong TILE_MOTION. */
export const tileMotionKey = (src: string) => {
  const k = /\/tiles\/([\w-]+)\.webp/.exec(src)?.[1];
  return k && TILE_MOTION[k] ? k : null;
};

export const TILE_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D tex;uniform float t,seed;
uniform vec4 A[${MAX_OPS}];uniform vec4 B[${MAX_OPS}];uniform vec3 C[${MAX_OPS}];
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
bool is(float a,float b){return abs(a-b)<.5;}
vec2 rot(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec3 px(vec2 u){vec4 c=texture2D(tex,clamp(u,.01,.99));return c.rgb/max(c.a,.02);}
void main(){
 vec4 raw=texture2D(tex,v);
 // khung vàng đứng yên
 vec2 e=min(v,1.-v);float inner=smoothstep(.045,.085,min(e.x,e.y));
 vec2 u=v;
 for(int i=0;i<${MAX_OPS};i++){
  vec4 a=A[i],b=B[i];float k=b.x;if(k<.5)break;
  vec2 d=(v-a.xy)/a.zw;float L=length(d);if(L>1.)continue;
  float m=smoothstep(1.,.55,L)*inner,w=t*b.z+b.w+seed*6.;
  if(is(k,1.)){float y=clamp((d.y+1.)*.5,0.,1.);float s=sin(w)+.35*sin(w*2.3+1.);u.x+=s*b.y*y*m;u.y-=abs(s)*b.y*.25*y*m;}
  else if(is(k,2.)){u+=vec2(sin(w+v.y*21.)+.5*sin(w*1.7+v.y*37.+v.x*9.),cos(w*1.2+v.x*19.)*.7)*b.y*m;}
  else if(is(k,3.)){u+=vec2(sin(w*.6)*.35,sin(w))*b.y*m;}
  else if(is(k,7.)){u+=normalize(d+1e-4)*a.zw*sin(L*17.-w)*b.y/max(a.z,.01)*1.6*m;}
  else if(is(k,8.)){u-=(v-vec2(a.x,a.y+a.w*.8))*sin(w)*b.y*m;}
  else if(is(k,10.)){vec2 q=v-a.xy;u+=(rot(q,sin(w)*b.y)-q)*smoothstep(1.,.7,L)*inner;}
 }
 vec3 c=px(u);vec3 add=vec3(0.);
 for(int i=0;i<${MAX_OPS};i++){
  vec4 a=A[i],b=B[i];float k=b.x;if(k<.5)break;
  vec2 q=v-a.xy,d=q/a.zw;float L=length(d);if(L>1.)continue;
  float m=smoothstep(1.,.55,L)*inner,T=t+seed*9.;
  if(is(k,4.)){c=mix(c,px(a.xy+rot(d,-T*b.y)*a.zw*(1.+.03*sin(T*1.7))),smoothstep(1.,.8,L));}
  else if(is(k,5.)){vec2 g=vec2(cos(b.w),sin(b.w))*b.y;float f=fract(T*b.z),f2=fract(f+.5);
   c=mix(c,mix(px(u-g*(f-.5)),px(u-g*(f2-.5)),abs(f*2.-1.)),m);}
  else if(is(k,6.)){float s=b.z>4.?.55+.25*sin(T*b.z+b.w)+.2*sin(T*b.z*2.7+b.w*3.):.5+.5*sin(T*b.z+b.w);add+=C[i]*s*b.y*pow(1.-L,1.5)*inner;}
  else if(is(k,9.)){vec2 g=v*b.w-vec2(.25*sin(T*.5),T*b.z);vec2 o=floor(g);float r=h(o+seed);
   if(r>.6){vec2 z=vec2(h(o+1.7),h(o+5.1))*.6+.2;z.x+=sin(T*1.4+r*40.)*.14;add+=C[i]*smoothstep(b.y,b.y*.25,length(fract(g)-z))*(.55+.45*sin(T*3.+r*60.))*smoothstep(1.,.7,L)*inner;}}
  else if(is(k,11.)){float p=fract(T*b.z+b.w)*3.-1.5;add+=C[i]*b.y*smoothstep(.22,0.,abs(d.x+d.y*.35-p))*m;}
 }
 c=1.-(1.-clamp(c,0.,1.))*(1.-clamp(add,0.,1.));
 c=mix(raw.rgb/max(raw.a,.02),c,inner);
 gl_FragColor=vec4(c*raw.a,raw.a);
}`;
