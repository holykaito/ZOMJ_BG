import { useSyncExternalStore } from 'react';

/** Âm thanh nguyên bản tổng hợp bằng WebAudio (không dùng file/âm thanh bên thứ ba). Mặc định TẮT; lưu lựa chọn ở localStorage. */
const KEY = 'zomj.sound';
let on = typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
const subs = new Set<() => void>();
let ctx: AudioContext | null = null;

export const soundEnabled = () => on;
export function setSound(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* bỏ qua */ }
  subs.forEach((f) => f());
  if (v) play('toggle');
}
export const useSound = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => on);

type Cue = 'toggle' | 'roll' | 'turn' | 'win' | 'lose' | 'over' | 'coin';
const NOTES: Record<Cue, [number, number][]> = {
  toggle: [[660, 0.08]],
  roll: [[300, 0.05], [380, 0.05], [460, 0.05], [560, 0.08]],
  turn: [[523, 0.1], [784, 0.16]],
  win: [[523, 0.1], [659, 0.1], [784, 0.2]],
  lose: [[330, 0.12], [247, 0.22]],
  over: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.35]],
  coin: [[880, 0.06], [1175, 0.1]],
};

export function play(cue: Cue) {
  if (!on || typeof window === 'undefined') return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  try {
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    let t = ctx.currentTime;
    for (const [f, d] of NOTES[cue]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + d + 0.02);
      t += d;
    }
  } catch { /* trình duyệt chặn audio: bỏ qua */ }
}
