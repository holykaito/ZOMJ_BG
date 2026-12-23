import { useSyncExternalStore } from 'react';
import { preload, setTrack, type MusicMode } from './music';
import { makeKit, type Kit } from './kit';
import { CUES, type Cue } from './cues';
export type { Cue };

/**
 * Hiệu ứng âm thanh tổng hợp bằng WebAudio theo nhạc cụ Nhật (kit.ts + cues.ts, đợt 24); nhạc nền phát từ file (music.ts, đợt 23).
 * Công tắc và âm lượng riêng cho hiệu ứng (zomj.sound, zomj.soundVol) và nhạc nền (zomj.music, zomj.musicVol), lưu ở localStorage, mặc định BẬT.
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
const SOUND_VOL_KEY = 'zomj.soundVol';
const MUSIC_VOL_KEY = 'zomj.musicVol';
const readVol = (k: string, d: number) => {
  try {
    const v = Number(localStorage.getItem(k) ?? d);
    return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : d;
  } catch { return d; }
};
/** 0–100 → độ lợi; bình phương để thanh kéo nghe đều tay. */
const toGain = (v: number, max: number) => (v / 100) ** 2 * max;
const SFX_MAX = 1.25; // mức 80 = âm lượng hiệu ứng cũ
const MUSIC_MAX = 1.1;
let on = read(KEY);
let musicOn = read(MUSIC_KEY);
let soundVol = readVol(SOUND_VOL_KEY, 80);
let musicVol = readVol(MUSIC_VOL_KEY, 60);
const subs = new Set<() => void>();
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
const notify = () => subs.forEach((f) => f());

export const useSound = () => useSyncExternalStore(subscribe, () => on);
export const useMusic = () => useSyncExternalStore(subscribe, () => musicOn);
export const useSoundVolume = () => useSyncExternalStore(subscribe, () => soundVol);
export const useMusicVolume = () => useSyncExternalStore(subscribe, () => musicVol);
const saveVol = (k: string, v: number) => {
  try { localStorage.setItem(k, String(v)); } catch { /* bỏ qua */ }
};
export function setSoundVolume(v: number) {
  soundVol = v;
  saveVol(SOUND_VOL_KEY, v);
  if (rig) rig.sfx.gain.value = toGain(v, SFX_MAX);
  notify();
  play('click');
}
export function setMusicVolume(v: number) {
  musicVol = v;
  saveVol(MUSIC_VOL_KEY, v);
  if (rig) rig.music.gain.setTargetAtTime(toGain(v, MUSIC_MAX), rig.ctx.currentTime, 0.03);
  notify();
}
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
interface Rig extends Kit { ctx: AudioContext; sfx: GainNode; music: GainNode }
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
    sfx.gain.value = toGain(soundVol, SFX_MAX);
    const music = ctx.createGain();
    music.gain.value = toGain(musicVol, MUSIC_MAX);
    sfx.connect(out);
    music.connect(out);
    rig = { ...makeKit(ctx, sfx), ctx, sfx, music };
  } catch { return null; }
  return rig;
}

/** Trình duyệt có thể tự ngắt bộ máy phát (điện thoại khóa màn hình, cuộc gọi…): bật lại khi cần. */
const wake = (r: Rig) => {
  if (r.ctx.state !== 'running') void r.ctx.resume().catch(() => undefined);
};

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
    wake(r);
    CUES[cue](r);
  } catch { /* trình duyệt chặn audio: bỏ qua */ }
}

/** Âm khi quân tới ô, theo loại ô. */
export const TILE_CUE: Record<string, Cue> = {
  start: 'turn', summon: 'summonTile', event: 'event', boss: 'boss', monster: 'monster', merchant: 'shop', teleport: 'portal', territory: 'arrive',
  fusion: 'forge', vault: 'vaultDoor', shrine: 'shrine', spring: 'water', exchange: 'flip', rift: 'rift',
};

/* ---------- Nhạc nền ---------- */
let mode: MusicMode = 'off';
export function setMusicMode(m: MusicMode) {
  if (mode === m) return;
  mode = m;
  syncMusic();
}
/** Tải sẵn nhạc giao tranh và Boss để phát được ngay khi có thông báo (mỗi bài ~2,7 MB). */
export function preloadBattleMusic() {
  if (musicOn) preload(['battle', 'boss']);
}
function syncMusic() {
  const track = musicOn && mode !== 'off' ? mode : null;
  if (typeof document !== 'undefined') document.documentElement.dataset.music = track ?? 'off'; // để kiểm thử
  const r = track ? getRig() : rig;
  if (!r) return; // chờ thao tác đầu tiên
  if (track) wake(r);
  setTrack(r.ctx, r.music, track);
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    unlocked = true;
    const r = on || musicOn ? getRig() : null;
    if (r) wake(r);
    syncMusic();
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  // Đợt 25: mở tab khác hoặc thu nhỏ cửa sổ thì nhạc và hiệu ứng VẪN phát. Quay lại mà trình duyệt đã tự ngắt thì phát tiếp.
  const back = () => {
    if (document.hidden || !rig || !(on || musicOn)) return;
    wake(rig);
    syncMusic();
  };
  document.addEventListener('visibilitychange', back);
  window.addEventListener('focus', back);
  window.addEventListener('pageshow', back);
  // Tiếng bấm nhẹ cho mọi nút.
  document.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest?.('button');
    if (el && !(el as HTMLButtonElement).disabled) play('click');
  });
}
