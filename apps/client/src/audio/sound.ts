import { useSyncExternalStore } from 'react';

/**
 * Âm thanh nguyên bản tổng hợp bằng WebAudio (không dùng file/âm thanh bên thứ ba).
 * Hai công tắc riêng: hiệu ứng (zomj.sound) và nhạc nền (zomj.music), đều lưu ở localStorage, mặc định BẬT.
 * Trình duyệt chỉ cho phát sau lần bấm đầu tiên, nên trang mới mở luôn im lặng tới khi người chơi chạm vào.
 */
const KEY = 'zomj.sound';
const MUSIC_KEY = 'zomj.music';
const read = (k: string) => {
  try { return localStorage.getItem(k) !== '0'; } catch { return true; }
};
const save = (k: string, v: boolean) => {
  try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* bỏ qua */ }
};
let on = read(KEY);
let musicOn = read(MUSIC_KEY);
const subs = new Set<() => void>();
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
const notify = () => subs.forEach((f) => f());

export const useSound = () => useSyncExternalStore(subscribe, () => on);
export const useMusic = () => useSyncExternalStore(subscribe, () => musicOn);
export function setSound(v: boolean) {
  on = v;
  save(KEY, v);
  notify();
  if (v) play('toggle');
}
export function setMusic(v: boolean) {
  musicOn = v;
  save(MUSIC_KEY, v);
  notify();
  syncMusic();
}

/* ---------- Bộ máy phát ---------- */
interface Rig { ctx: AudioContext; sfx: GainNode; music: GainNode; wet: GainNode; noise: AudioBuffer }
let rig: Rig | null = null;
let unlocked = false; // đã có thao tác của người dùng

function getRig(): Rig | null {
  if (rig) return rig;
  if (!unlocked || typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    const ctx = new AC();
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    const sfx = ctx.createGain();
    sfx.gain.value = 0.8;
    const music = ctx.createGain();
    music.gain.value = 0.32;
    // Vang nhẹ kiểu sân đền: xung nhiễu tắt dần.
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    const rev = ctx.createConvolver();
    rev.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    wet.connect(rev).connect(out);
    sfx.connect(out);
    music.connect(out);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    rig = { ctx, sfx, music, wet, noise };
  } catch { return null; }
  return rig;
}

type Wave = OscillatorType;
/** 1 nốt: f (có thể trượt tới f2), bắt đầu sau `at` giây, dài d giây. */
function tone(r: Rig, bus: GainNode, at: number, f: number, d: number, o: { v?: number; w?: Wave; f2?: number; a?: number; wet?: number } = {}) {
  const t = r.ctx.currentTime + at;
  const osc = r.ctx.createOscillator();
  const g = r.ctx.createGain();
  osc.type = o.w ?? 'triangle';
  osc.frequency.setValueAtTime(f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.v ?? 0.14, t + (o.a ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  osc.connect(g).connect(bus);
  if (o.wet) {
    const s = r.ctx.createGain();
    s.gain.value = o.wet;
    g.connect(s).connect(r.wet);
  }
  osc.start(t);
  osc.stop(t + d + 0.03);
}
/** Tiếng nhiễu lọc dải: gió, vải, va chạm. */
function hiss(r: Rig, bus: GainNode, at: number, d: number, o: { v?: number; f?: number; f2?: number; q?: number; type?: BiquadFilterType; a?: number; wet?: number } = {}) {
  const t = r.ctx.currentTime + at;
  const s = r.ctx.createBufferSource();
  s.buffer = r.noise;
  s.loop = true;
  const fl = r.ctx.createBiquadFilter();
  fl.type = o.type ?? 'bandpass';
  fl.Q.value = o.q ?? 1;
  fl.frequency.setValueAtTime(o.f ?? 1500, t);
  if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + d);
  const g = r.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.v ?? 0.12, t + (o.a ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(bus);
  if (o.wet) {
    const w = r.ctx.createGain();
    w.gain.value = o.wet;
    g.connect(w).connect(r.wet);
  }
  s.start(t, Math.random() * 0.5);
  s.stop(t + d + 0.03);
}
/** Đàn koto: dây gảy = nốt chính + bồi âm tắt nhanh. */
const koto = (r: Rig, bus: GainNode, at: number, f: number, v = 0.16, d = 1.1) => {
  tone(r, bus, at, f * 1.012, d, { v, w: 'triangle', f2: f, a: 0.003, wet: 0.5 });
  tone(r, bus, at, f * 2, d * 0.45, { v: v * 0.45, w: 'sawtooth', a: 0.002 });
  tone(r, bus, at, f * 3, d * 0.2, { v: v * 0.25, w: 'sine', a: 0.002 });
};
/** Trống taiko. */
const taiko = (r: Rig, bus: GainNode, at: number, v = 0.5, f = 92) => {
  tone(r, bus, at, f * 1.7, 0.42, { v, w: 'sine', f2: f * 0.55, a: 0.003, wet: 0.3 });
  hiss(r, bus, at, 0.07, { v: v * 0.3, f: 420, type: 'lowpass' });
};
/** Chuông đền. */
const bell = (r: Rig, bus: GainNode, at: number, f: number, v = 0.12, d = 2.2) =>
  [1, 2.01, 2.74, 4.1].forEach((k, i) => tone(r, bus, at, f * k, d / (i + 1), { v: v / (i + 1), w: 'sine', a: 0.004, wet: 0.6 }));
const metal = (r: Rig, bus: GainNode, at: number, v = 0.12) => {
  [1870, 2630, 3490, 4710].forEach((f) => tone(r, bus, at, f, 0.32, { v: v * 0.35, w: 'square', a: 0.002, wet: 0.4 }));
  hiss(r, bus, at, 0.16, { v, f: 5200, q: 0.8 });
};

/* ---------- Danh sách âm ---------- */
// Âm giai In (Nhật cổ): Rê – Mi giáng – Sol – La – Si giáng.
const D4 = 293.7, EB4 = 311.1, G4 = 392, A4 = 440, BB4 = 466.2, D5 = 587.3, EB5 = 622.3, G5 = 784, A5 = 880, D6 = 1174.7;

const CUES = {
  toggle: (r, b) => koto(r, b, 0, A5, 0.12, 0.4),
  click: (r, b) => { hiss(r, b, 0, 0.03, { v: 0.05, f: 2400 }); tone(r, b, 0, 720, 0.05, { v: 0.05, f2: 480 }); },
  roll: (r, b) => { [0, 0.07, 0.13, 0.21, 0.3, 0.41, 0.55, 0.68].forEach((t, i) => { hiss(r, b, t, 0.045, { v: 0.22 - i * 0.015, f: 1700 + (i % 3) * 500, q: 3 }); tone(r, b, t, 330 + ((i * 97) % 160), 0.05, { v: 0.1, f2: 180 }); }); koto(r, b, 0.82, D5, 0.14, 0.7); },
  step: (r, b) => { tone(r, b, 0, 250, 0.08, { v: 0.16, f2: 130, w: 'sine' }); hiss(r, b, 0, 0.05, { v: 0.07, f: 900 }); },
  turn: (r, b) => { koto(r, b, 0, D5); koto(r, b, 0.13, G5); koto(r, b, 0.26, A5, 0.18); },
  arrive: (r, b) => { taiko(r, b, 0, 0.35, 110); hiss(r, b, 0, 0.35, { v: 0.08, f: 500, f2: 2600 }); koto(r, b, 0.12, G5, 0.12, 0.8); },
  event: (r, b) => { [D5, EB5, G5, A5, D6].forEach((f, i) => koto(r, b, i * 0.09, f, 0.1, 1.2)); bell(r, b, 0.45, 520, 0.12); },
  summon: (r, b) => { hiss(r, b, 0, 0.9, { v: 0.1, f: 400, f2: 5200, a: 0.5, wet: 0.6 }); [D4, G4, A4, D5].forEach((f, i) => koto(r, b, 0.12 * i, f, 0.11)); },
  revealR: (r, b) => { koto(r, b, 0, D5); koto(r, b, 0.1, A5); },
  revealSR: (r, b) => { [G4, A4, D5, G5].forEach((f, i) => koto(r, b, i * 0.08, f)); bell(r, b, 0.32, 660, 0.12); },
  revealSSR: (r, b) => { taiko(r, b, 0, 0.6); taiko(r, b, 0.16, 0.6); [D4, G4, A4, D5, G5, A5, D6].forEach((f, i) => koto(r, b, 0.2 + i * 0.07, f, 0.15, 1.4)); bell(r, b, 0.7, 784, 0.16, 3); },
  coin: (r, b) => [1568, 2093, 2637].forEach((f, i) => tone(r, b, i * 0.06, f, 0.18, { v: 0.09, w: 'sine', wet: 0.2 })),
  coinLoss: (r, b) => [1568, 1175, 784].forEach((f, i) => tone(r, b, i * 0.08, f, 0.16, { v: 0.08, w: 'sine' })),
  vp: (r, b) => { bell(r, b, 0, 880, 0.1, 1.4); koto(r, b, 0.08, D6, 0.1); },
  vpLoss: (r, b) => { tone(r, b, 0, BB4, 0.3, { v: 0.12, f2: EB4 }); taiko(r, b, 0.1, 0.25, 70); },
  flip: (r, b) => { hiss(r, b, 0, 0.14, { v: 0.16, f: 900, f2: 4200 }); hiss(r, b, 0.12, 0.06, { v: 0.14, f: 2200 }); },
  skill: (r, b) => { hiss(r, b, 0, 0.42, { v: 0.12, f: 600, f2: 3800, a: 0.2, wet: 0.4 }); tone(r, b, 0.05, 440, 0.4, { v: 0.09, f2: 990, w: 'sine', wet: 0.5 }); tone(r, b, 0.42, 1320, 0.3, { v: 0.08, w: 'sine', wet: 0.5 }); },
  debuff: (r, b) => { tone(r, b, 0, 520, 0.5, { v: 0.12, f2: 130, w: 'sawtooth', wet: 0.3 }); hiss(r, b, 0.32, 0.2, { v: 0.16, f: 700, type: 'lowpass' }); },
  seal: (r, b) => { [0, 0.09, 0.18].forEach((t) => metal(r, b, t, 0.07)); bell(r, b, 0.28, 196, 0.2, 1.6); },
  clash: (r, b) => { hiss(r, b, 0.12, 0.26, { v: 0.12, f: 900, f2: 5200, a: 0.18 }); metal(r, b, 0.42, 0.2); taiko(r, b, 0.42, 0.7, 80); },
  slotWin: (r, b) => { koto(r, b, 0, G5, 0.13, 0.6); koto(r, b, 0.09, D6, 0.13, 0.7); },
  slotLose: (r, b) => { tone(r, b, 0, 220, 0.3, { v: 0.14, f2: 110, w: 'triangle' }); },
  slotTie: (r, b) => koto(r, b, 0, A4, 0.12, 0.5),
  revive: (r, b) => { [G4, BB4, D5, G5, BB4 * 2, D6].forEach((f, i) => koto(r, b, i * 0.1, f, 0.1, 1.5)); },
  intro: (r, b) => { taiko(r, b, 0, 0.7); taiko(r, b, 0.32, 0.7); taiko(r, b, 0.5, 0.5); taiko(r, b, 0.64, 0.9, 74); metal(r, b, 0.66, 0.12); },
  war: (r, b) => { [0, 0.55].forEach((t) => { tone(r, b, t, 146.8, 0.5, { v: 0.16, w: 'sawtooth', f2: 155, a: 0.08, wet: 0.5 }); tone(r, b, t, 220, 0.5, { v: 0.1, w: 'sawtooth', a: 0.08 }); }); [1.05, 1.25, 1.45, 1.6, 1.75].forEach((t) => taiko(r, b, t, 0.7)); },
  boss: (r, b) => { tone(r, b, 0, 78, 1.7, { v: 0.4, f2: 38, w: 'sawtooth', a: 0.18, wet: 0.6 }); hiss(r, b, 0, 1.5, { v: 0.32, f: 260, f2: 90, a: 0.25, type: 'lowpass', wet: 0.5 }); [0.2, 0.75, 1.3].forEach((t) => taiko(r, b, t, 0.9, 62)); },
  win: (r, b) => { [D5, G5, A5, D6].forEach((f, i) => koto(r, b, i * 0.11, f, 0.17, 1.2)); [0, 0.22, 0.44, 0.55].forEach((t) => taiko(r, b, t, 0.5)); bell(r, b, 0.46, 784, 0.12); },
  lose: (r, b) => { [BB4, A4, EB4, D4].forEach((f, i) => koto(r, b, i * 0.2, f, 0.15, 1.2)); taiko(r, b, 0.8, 0.6, 58); },
  draw: (r, b) => { koto(r, b, 0, A4); koto(r, b, 0.16, A4); bell(r, b, 0.3, 440, 0.08, 1.2); },
  over: (r, b) => { [D4, G4, A4, D5, EB5, G5, A5, D6].forEach((f, i) => koto(r, b, i * 0.13, f, 0.17, 1.8)); [0, 0.26, 0.52, 0.78, 0.91, 1.04].forEach((t) => taiko(r, b, t, 0.7)); bell(r, b, 1.1, 587, 0.18, 3.5); },
  round: (r, b) => { taiko(r, b, 0, 0.6); taiko(r, b, 0.28, 0.7, 80); [D5, G5, D6].forEach((f, i) => koto(r, b, 0.3 + i * 0.1, f, 0.13, 1.2)); bell(r, b, 0.5, 587, 0.14, 2.4); },
  tick: (r, b) => { tone(r, b, 0, 1250, 0.05, { v: 0.09, w: 'square' }); },
  // Âm riêng khi tới từng loại ô
  shop: (r, b) => { [1, 1.26, 1.5].forEach((k, i) => bell(r, b, i * 0.12, 1046 * k, 0.07, 0.9)); },
  monster: (r, b) => { tone(r, b, 0, 190, 0.9, { v: 0.16, f2: 82, w: 'sawtooth', a: 0.1, wet: 0.6 }); hiss(r, b, 0.05, 0.8, { v: 0.12, f: 700, f2: 220, a: 0.2, wet: 0.5 }); },
  portal: (r, b) => { tone(r, b, 0, 180, 1, { v: 0.12, f2: 1440, w: 'sine', a: 0.2, wet: 0.7 }); hiss(r, b, 0, 1, { v: 0.1, f: 300, f2: 6000, a: 0.5, wet: 0.6 }); },
  shrine: (r, b) => { bell(r, b, 0, 392, 0.17, 3); [0.5, 0.62].forEach((t) => hiss(r, b, t, 0.05, { v: 0.25, f: 1300, q: 1.5 })); },
  water: (r, b) => [880, 1175, 990, 1480, 1320].forEach((f, i) => tone(r, b, i * 0.11, f, 0.16, { v: 0.09, f2: f * 1.5, w: 'sine', wet: 0.7 })),
  rift: (r, b) => { tone(r, b, 0, 640, 1.1, { v: 0.12, f2: 55, w: 'sawtooth', wet: 0.6 }); tone(r, b, 0, 655, 1.1, { v: 0.1, f2: 52, w: 'square' }); },
} satisfies Record<string, (r: Rig, bus: GainNode) => void>;
export type Cue = keyof typeof CUES;

const lastAt: Partial<Record<Cue, number>> = {};
export function play(cue: Cue, delayMs = 0) {
  if (!on) return;
  if (delayMs > 0) { window.setTimeout(() => play(cue), delayMs); return; }
  const r = getRig();
  if (!r) return;
  // Chống dồn: cùng một âm không phát chồng trong 60ms.
  const now = performance.now();
  if (now - (lastAt[cue] ?? -1e9) < 60) return;
  lastAt[cue] = now;
  try {
    if (r.ctx.state === 'suspended') void r.ctx.resume();
    CUES[cue](r, r.sfx);
  } catch { /* trình duyệt chặn audio: bỏ qua */ }
}

/** Âm khi quân tới ô, theo loại ô. */
export const TILE_CUE: Record<string, Cue> = {
  start: 'turn', summon: 'summon', event: 'event', boss: 'boss', monster: 'monster', merchant: 'shop', teleport: 'portal', territory: 'arrive',
  fusion: 'skill', vault: 'coin', shrine: 'shrine', spring: 'water', exchange: 'flip', rift: 'rift',
};

/* ---------- Nhạc nền sinh ngẫu nhiên theo âm giai In ---------- */
export type MusicMode = 'off' | 'calm' | 'battle' | 'boss';
let mode: MusicMode = 'off';
let timer = 0;
let nextAt = 0;
let beat = 0;
let degree = 4;
const SCALE = [D4 / 2, EB4 / 2, G4 / 2, A4 / 2, D4, EB4, G4, A4, BB4, D5, EB5, G5];

export function setMusicMode(m: MusicMode) {
  if (mode === m) return;
  mode = m;
  beat = 0;
  syncMusic();
}
function syncMusic() {
  const want = musicOn && mode !== 'off' && !document.hidden;
  if (!want) {
    window.clearInterval(timer);
    timer = 0;
    return;
  }
  if (timer) return;
  const r = getRig();
  if (!r) return; // chờ thao tác đầu tiên
  if (r.ctx.state === 'suspended') void r.ctx.resume();
  nextAt = r.ctx.currentTime + 0.1;
  timer = window.setInterval(schedule, 200);
}
function schedule() {
  const r = rig;
  if (!r) return;
  const len = mode === 'calm' ? 0.46 : mode === 'battle' ? 0.21 : 0.26;
  if (nextAt < r.ctx.currentTime) nextAt = r.ctx.currentTime + 0.05; // tab vừa ngủ dậy
  while (nextAt < r.ctx.currentTime + 0.5) {
    note(r, nextAt - r.ctx.currentTime, beat++);
    nextAt += len;
  }
}
function note(r: Rig, at: number, i: number) {
  const b = r.music;
  const walk = () => (degree = Math.max(1, Math.min(SCALE.length - 1, degree + Math.floor(Math.random() * 5) - 2)));
  if (mode === 'calm') {
    if (i % 16 === 0) { tone(r, b, at, SCALE[0], 6, { v: 0.09, w: 'sine', a: 1.6, wet: 0.5 }); tone(r, b, at, SCALE[3], 6, { v: 0.05, w: 'sine', a: 2.2, wet: 0.5 }); }
    if (i % 32 === 24) tone(r, b, at, SCALE[6 + (i % 3)], 2.6, { v: 0.07, w: 'sine', a: 0.5, f2: SCALE[6 + (i % 3)] * 0.99, wet: 0.9 }); // sáo xa
    const p = [0.85, 0.1, 0.45, 0.2, 0.6, 0.1, 0.4, 0.05][i % 8];
    if (Math.random() < p) koto(r, b, at, SCALE[walk()], 0.17, 1.9);
    return;
  }
  const boss = mode === 'boss';
  const hit = (boss ? [1, 0, 0, 0.5, 0.9, 0, 0.5, 0.5] : [1, 0, 0.4, 0.7, 0, 0.7, 0.4, 0])[i % 8];
  if (hit) taiko(r, b, at, 0.85 * hit, boss ? 62 : 84);
  if (i % 16 === 0) tone(r, b, at, boss ? 55 : 73.4, boss ? 4 : 3, { v: 0.16, w: 'sawtooth', a: 0.4, wet: 0.3 });
  if (Math.random() < (boss ? 0.28 : 0.45)) koto(r, b, at, SCALE[walk()] * (boss ? 0.5 : 1), 0.13, 0.6);
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    unlocked = true;
    const r = on || musicOn ? getRig() : null;
    if (r?.ctx.state === 'suspended') void r.ctx.resume();
    syncMusic();
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('visibilitychange', syncMusic);
  // Tiếng bấm nhẹ cho mọi nút.
  document.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest?.('button');
    if (el && !(el as HTMLButtonElement).disabled) play('click');
  });
}
