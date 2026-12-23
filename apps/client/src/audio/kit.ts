/**
 * Đợt 24: nhạc cụ Nhật tổng hợp tại chỗ (không dùng file, không vướng bản quyền).
 * Dây gảy (koto, shamisen, biwa) dùng mô hình Karplus–Strong nên có tiếng móng gảy và độ ngân thật;
 * sáo shakuhachi có hơi thở và rung; trống taiko, phách hyōshigi, mõ mokugyo, chuông bát rin, chuông lắc suzu.
 * Không dùng sóng vuông / răng cưa trần vì nghe thô.
 */
type Ctx = BaseAudioContext;
export interface Kit { ctx: Ctx; bus: AudioNode; wet: AudioNode; noise: AudioBuffer; strings: Map<string, AudioBuffer> }

/** Bộ âm: âm thô đi qua lọc làm dịu, phần vang đi qua không gian kiểu điện gỗ. */
export function makeKit(ctx: Ctx, out: AudioNode): Kit {
  const bus = ctx.createBiquadFilter();
  bus.type = 'lowpass';
  bus.frequency.value = 9500;
  bus.Q.value = 0.3;
  bus.connect(out);
  const len = Math.floor(ctx.sampleRate * 2.4);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const x = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * x); // càng ngân càng ấm
      d[i] = lp * Math.exp(-5.2 * x) * Math.min(1, i / 300);
    }
  }
  const rev = ctx.createConvolver();
  rev.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  wet.connect(rev).connect(bus);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return { ctx, bus, wet, noise, strings: new Map() };
}

function send(k: Kit, node: AudioNode, wet: number) {
  node.connect(k.bus);
  if (wet > 0) {
    const s = k.ctx.createGain();
    s.gain.value = wet;
    node.connect(s).connect(k.wet);
  }
}
/** Bao hình âm lượng: lên nhanh, tắt theo hàm mũ. */
function env(k: Kit, at: number, v: number, attack: number, dur: number) {
  const t = k.ctx.currentTime + at;
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.02, dur));
  return { g, t };
}

/* ---------- Dây gảy ---------- */
type StringKind = 'koto' | 'shami' | 'biwa';
const STRING: Record<StringKind, { t60: number; bright: number; pick: number; snap: number }> = {
  koto: { t60: 2.6, bright: 0.62, pick: 0.17, snap: 0.1 },
  shami: { t60: 0.75, bright: 0.72, pick: 0.09, snap: 0.42 },
  biwa: { t60: 1.5, bright: 0.5, pick: 0.11, snap: 0.36 },
};
/** Tính sẵn 1 lần cho mỗi nốt rồi dùng lại. */
function stringBuffer(k: Kit, kind: StringKind, f: number): AudioBuffer {
  const key = `${kind}${Math.round(f * 10)}`;
  const had = k.strings.get(key);
  if (had) return had;
  const o = STRING[kind];
  const sr = k.ctx.sampleRate;
  const n = Math.floor(sr * Math.min(2.6, o.t60 * 1.1));
  const buf = k.ctx.createBuffer(1, n, sr);
  const out = buf.getChannelData(0);
  const period = sr / f - 0.5; // trừ độ trễ của bộ lọc trung bình
  const N = Math.floor(period);
  const frac = period - N;
  // Kích thích: nhiễu đã làm mềm, trừ bản trễ theo vị trí gảy.
  const ex = new Float32Array(N + 1);
  let lp = 0;
  for (let i = 0; i <= N; i++) { lp += (Math.random() * 2 - 1 - lp) * o.bright; ex[i] = lp; }
  const d = Math.max(1, Math.floor(N * o.pick));
  const line = new Float32Array(N + 1);
  let mean = 0;
  for (let i = 0; i <= N; i++) { line[i] = ex[i] - ex[(i + N + 1 - d) % (N + 1)]; mean += line[i] / (N + 1); }
  for (let i = 0; i <= N; i++) line[i] -= mean;
  const loss = Math.pow(0.001, 1 / (f * o.t60));
  let p = 0, prev = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const a = line[p], b = line[(p + 1) % (N + 1)];
    const x = b + (a - b) * frac; // đọc trễ lẻ để đúng cao độ
    out[i] = x;
    line[p] = (x + prev) * 0.5 * loss;
    prev = x;
    p = (p + 1) % (N + 1);
    if (Math.abs(x) > peak) peak = Math.abs(x);
  }
  const fade = Math.floor(sr * 0.05);
  for (let i = 0; i < n; i++) out[i] = (out[i] / (peak || 1)) * Math.min(1, i / 24) * Math.min(1, (n - i) / fade);
  k.strings.set(key, buf);
  return buf;
}
/** `bend`: nhấn dây (oshide) — bắt đầu lệch bấy nhiêu nửa cung rồi trượt về nốt. */
function pluck(k: Kit, kind: StringKind, at: number, f: number, v: number, wet: number, bend = 0) {
  const t = k.ctx.currentTime + at;
  const s = k.ctx.createBufferSource();
  s.buffer = stringBuffer(k, kind, f);
  if (bend) {
    s.playbackRate.setValueAtTime(2 ** (bend / 12), t);
    s.playbackRate.setTargetAtTime(1, t + 0.05, 0.05);
  }
  const g = k.ctx.createGain();
  g.gain.value = v * 1.45; // dây gảy tắt nhanh nên nghe nhỏ hơn trống
  // Thùng đàn gỗ
  const body = k.ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = kind === 'shami' ? 520 : kind === 'biwa' ? 240 : 330;
  body.Q.value = 0.9;
  body.gain.value = 5;
  s.connect(body).connect(g);
  send(k, g, wet);
  s.start(t);
  const snap = STRING[kind].snap; // tiếng miếng gảy chạm mặt đàn
  puff(k, at, 0.035, { v: v * snap, f: kind === 'biwa' ? 900 : 1900, q: 0.8, wet: 0 });
}
export const koto = (k: Kit, at: number, f: number, v = 0.3, bend = 0) => pluck(k, 'koto', at, f, v, 0.45, bend);
export const shami = (k: Kit, at: number, f: number, v = 0.32, bend = 0) => pluck(k, 'shami', at, f, v, 0.2, bend);
export const biwa = (k: Kit, at: number, f: number, v = 0.42, bend = 0) => pluck(k, 'biwa', at, f, v, 0.35, bend);
/** Lướt dây koto (gliss). */
export const run = (k: Kit, at: number, fs: number[], gap: number, v = 0.2) => fs.forEach((f, i) => koto(k, at + i * gap, f, v * (0.7 + (0.3 * i) / fs.length)));

/* ---------- Hơi, gió ---------- */
export function puff(k: Kit, at: number, d: number, o: { v?: number; f?: number; f2?: number; q?: number; type?: BiquadFilterType; a?: number; wet?: number } = {}) {
  const { g, t } = env(k, at, o.v ?? 0.1, o.a ?? 0.004, d);
  const s = k.ctx.createBufferSource();
  s.buffer = k.noise;
  s.loop = true;
  const fl = k.ctx.createBiquadFilter();
  fl.type = o.type ?? 'bandpass';
  fl.Q.value = o.q ?? 1;
  fl.frequency.setValueAtTime(o.f ?? 1500, t);
  if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + d);
  s.connect(fl).connect(g);
  send(k, g, o.wet ?? 0.3);
  s.start(t, Math.random() * 0.5);
  s.stop(t + d + 0.05);
}
function sine(k: Kit, at: number, f: number, d: number, o: { v: number; a?: number; f2?: number; fd?: number; wet?: number; det?: number }) {
  const { g, t } = env(k, at, o.v, o.a ?? 0.003, d);
  const osc = k.ctx.createOscillator();
  osc.type = 'sine';
  osc.detune.value = o.det ?? 0;
  osc.frequency.setValueAtTime(f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd ?? d));
  osc.connect(g);
  send(k, g, o.wet ?? 0);
  osc.start(t);
  osc.stop(t + d + 0.05);
}
/** Sáo trúc shakuhachi: vào nốt từ dưới lên, hơi thở, rung dần. `fall`: buông rơi cuối nốt. */
export function flute(k: Kit, at: number, f: number, d: number, v = 0.13, fall = false) {
  const t = k.ctx.currentTime + at;
  const g = k.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.09);
  g.gain.setValueAtTime(v * 0.85, t + d * 0.55);
  g.gain.linearRampToValueAtTime(0.0001, t + d);
  const lfo = k.ctx.createOscillator();
  lfo.frequency.value = 5.1;
  const dep = k.ctx.createGain();
  dep.gain.setValueAtTime(0, t);
  dep.gain.linearRampToValueAtTime(16, t + d * 0.8);
  lfo.connect(dep);
  for (const [m, a] of [[1, 1], [2, 0.22], [3, 0.09]]) {
    const o = k.ctx.createOscillator();
    o.frequency.setValueAtTime(f * m * 0.93, t);
    o.frequency.exponentialRampToValueAtTime(f * m, t + 0.13);
    if (fall) { o.frequency.setValueAtTime(f * m, t + d * 0.6); o.frequency.exponentialRampToValueAtTime(f * m * 0.8, t + d); }
    dep.connect(o.detune);
    const og = k.ctx.createGain();
    og.gain.value = a;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + d + 0.05);
  }
  lfo.start(t);
  lfo.stop(t + d + 0.05);
  send(k, g, 0.7);
  puff(k, at, d * 0.9, { v: v * 0.5, f: f * 2, q: 2.5, a: 0.05, wet: 0.5 });
}

/** Khèn shō (nhã nhạc): chùm nốt dâng lên rồi tan, sáng và êm, không có tiếng hơi. */
export function sho(k: Kit, at: number, fs: number[], d: number, v = 0.05, swell = 0.4) {
  for (const f of fs)
    for (const [m, a] of [[1, 1], [2, 0.34], [3, 0.14], [4, 0.05]])
      for (const det of [-5, 5]) sine(k, at, f * m, d, { v: (v * a) / 2, a: d * swell, wet: 0.6, det });
}

/* ---------- Gõ ---------- */
/** Trống taiko lớn: da trống chùng dần + tiếng dùi. */
export function taiko(k: Kit, at: number, v = 0.6, f = 72) {
  sine(k, at, f * 1.9, 0.75, { v, f2: f, fd: 0.09, a: 0.002, wet: 0.25 });
  sine(k, at, f * 3, 0.28, { v: v * 0.35, f2: f * 1.6, fd: 0.07, a: 0.002 });
  puff(k, at, 0.09, { v: v * 0.5, f: 380, type: 'lowpass', q: 0.4, a: 0.001, wet: 0.2 });
  puff(k, at, 0.018, { v: v * 0.16, f: 2200, q: 0.7, a: 0.001, wet: 0 });
}
/** Trống nhỏ shime-daiko: căng, đanh. */
export function shime(k: Kit, at: number, v = 0.28) {
  sine(k, at, 520, 0.12, { v, f2: 395, fd: 0.03, a: 0.001, wet: 0.2 });
  puff(k, at, 0.07, { v: v * 0.55, f: 1500, q: 0.7, a: 0.001, wet: 0.2 });
}
/** Trống tay tsuzumi: "pon" trượt lên. */
export function tsuzumi(k: Kit, at: number, v = 0.32) {
  sine(k, at, 205, 0.34, { v, f2: 285, fd: 0.11, a: 0.003, wet: 0.4 });
  puff(k, at, 0.03, { v: v * 0.3, f: 1100, q: 1, a: 0.001, wet: 0.2 });
}
/** Phách gỗ hyōshigi (kịch kabuki). */
export function clap(k: Kit, at: number, v = 0.26) {
  for (const [f, a, d] of [[1080, 1, 0.09], [2330, 0.5, 0.05], [3560, 0.22, 0.03]]) sine(k, at, f, d, { v: v * a, a: 0.001, wet: 0.55 });
  puff(k, at, 0.02, { v: v * 0.5, f: 2600, q: 0.8, a: 0.001, wet: 0.4 });
}
/** Mõ gỗ mokugyo: tròn, ấm. */
export function mokugyo(k: Kit, at: number, v = 0.22, f = 420) {
  sine(k, at, f * 1.25, 0.13, { v, f2: f, fd: 0.02, a: 0.001, wet: 0.2 });
  sine(k, at, f * 2.3, 0.05, { v: v * 0.3, a: 0.001 });
}
/** Chuông bát rin / chuông chùa: các bồi âm lệch và phách nhau, ngân dài. */
export function rin(k: Kit, at: number, f: number, v = 0.12, d = 3) {
  for (const [m, a, l] of [[1, 1, 1], [2.71, 0.5, 0.6], [5.15, 0.2, 0.32], [8.4, 0.07, 0.15]]) {
    sine(k, at, f * m, d * l, { v: v * a, a: 0.004, wet: 0.5, det: -3 });
    sine(k, at, f * m, d * l, { v: v * a * 0.6, a: 0.004, wet: 0.5, det: 4 });
  }
}
/** Chuông lắc suzu của vu nữ. */
export function suzu(k: Kit, at: number, d = 0.45, v = 0.035) {
  const n = Math.round(d * 26);
  for (let i = 0; i < n; i++) {
    const t = at + (i / n) * d + Math.random() * 0.018;
    const f = [3150, 3720, 4230, 5010][Math.floor(Math.random() * 4)];
    sine(k, t, f * (0.985 + Math.random() * 0.03), 0.16, { v: v * (0.5 + Math.random() * 0.5) * Math.sin((Math.PI * (i + 1)) / (n + 1)), a: 0.001, wet: 0.5 });
  }
}
/** Lưỡi kiếm: gió rít rồi ngân thép. */
export function blade(k: Kit, at: number, v = 0.11) {
  puff(k, at, 0.2, { v: v * 1.1, f: 1300, f2: 6200, q: 1.4, a: 0.12, wet: 0.35 });
  for (const [f, a] of [[2217, 1], [3401, 0.6], [5183, 0.3]]) sine(k, at + 0.17, f, 0.55, { v: v * 0.42 * a, a: 0.002, wet: 0.6 });
}
/** Giọt nước / ống tre. */
export const drop = (k: Kit, at: number, f: number, v = 0.12) => sine(k, at, f, 0.14, { v, f2: f * 1.55, fd: 0.09, a: 0.004, wet: 0.8 });
/** Tiếng trầm rền (yêu khí). */
export function growl(k: Kit, at: number, f: number, d: number, v = 0.3) {
  for (const det of [-18, 0, 21]) sine(k, at, f, d, { v: v / 2.2, f2: f * 0.72, a: d * 0.3, wet: 0.5, det });
  puff(k, at, d, { v: v * 0.55, f: f * 3.2, f2: f * 1.6, type: 'lowpass', q: 0.7, a: d * 0.35, wet: 0.5 });
}
/** Đồng tiền xu cổ chạm nhau. */
export function coins(k: Kit, at: number, n: number, v = 0.11, down = false) {
  for (let i = 0; i < n; i++) {
    const p = down ? n - 1 - i : i;
    const f = 2350 * 1.09 ** p;
    sine(k, at + i * 0.065, f, 0.2, { v, a: 0.001, wet: 0.3 });
    sine(k, at + i * 0.065, f * 1.51, 0.12, { v: v * 0.45, a: 0.001, wet: 0.3 });
  }
}
