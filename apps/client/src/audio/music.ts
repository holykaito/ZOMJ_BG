/**
 * Đợt 23: nhạc nền là 4 bản Toàn gửi (assets/audio/*.m4a): sảnh chờ, trong trận, giao tranh, đánh Boss.
 * Chỉ tải bản cần phát. Tải nguyên file rồi phát từ bộ nhớ nên không phụ thuộc máy chủ có hỗ trợ tua (Range) hay không.
 * Hết bài thì bài đó tự nối lại từ đầu, chồng tiếng vài giây để không bị hụt.
 */
export type MusicMode = 'off' | 'lobby' | 'calm' | 'battle' | 'boss';
type Track = Exclude<MusicMode, 'off'>;

const SWITCH_S = 1.2; // chuyển bài
const HIT_S = 0.25; // nhạc giao tranh vào nhanh ngay lúc có thông báo
const LOOP_S = 4; // nối lại từ đầu

interface Voice { track: Track; el: HTMLAudioElement; gain: GainNode; node: MediaElementAudioSourceNode; ending: boolean }
let voice: Voice | null = null;
/** Nhạc trong trận quay lại đúng chỗ đang nghe sau mỗi lần giao tranh. */
let calmAt = 0;
let want: Track | null = null;

const files = new Map<Track, Promise<string | null>>();
function load(track: Track) {
  let p = files.get(track);
  if (!p) {
    p = fetch(`/assets/audio/${track}.m4a`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => URL.createObjectURL(b))
      .catch(() => {
        files.delete(track); // lần sau thử tải lại
        return null;
      });
    files.set(track, p);
  }
  return p;
}

export const preload = (tracks: Track[]) => tracks.forEach((t) => void load(t));

function fadeOut(ctx: AudioContext, v: Voice, secs: number) {
  if (v.track === 'calm' && !v.ending) calmAt = v.el.currentTime;
  v.ending = true;
  const t = ctx.currentTime;
  v.gain.gain.cancelScheduledValues(t);
  v.gain.gain.setValueAtTime(v.gain.gain.value, t);
  v.gain.gain.linearRampToValueAtTime(0, t + secs);
  window.setTimeout(() => {
    v.el.pause();
    v.node.disconnect();
    v.gain.disconnect();
  }, secs * 1000 + 100);
}

function start(ctx: AudioContext, bus: AudioNode, track: Track, url: string, from: number, fade: number) {
  const el = new Audio(url);
  el.preload = 'auto';
  const node = ctx.createMediaElementSource(el);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(1, ctx.currentTime + fade);
  node.connect(gain).connect(bus);
  const v: Voice = { track, el, gain, node, ending: false };
  if (from > 0) el.currentTime = from;
  const again = () => {
    if (voice !== v || v.ending) return;
    calmAt = 0;
    v.ending = true;
    start(ctx, bus, track, url, 0, LOOP_S / 2);
    fadeOut(ctx, v, LOOP_S - 0.2);
  };
  el.addEventListener('timeupdate', () => {
    if (el.duration && el.duration - el.currentTime < LOOP_S) again();
  });
  el.addEventListener('ended', again);
  voice = v;
  el.play().catch(() => {
    // Trình duyệt chưa cho phát: bỏ, lần bấm kế tiếp gọi lại.
    if (voice === v) voice = null;
  });
}

/** Phát đúng bài `track` (null = im lặng). Gọi lại nhiều lần với cùng bài thì không làm gì. */
export function setTrack(ctx: AudioContext, bus: AudioNode, track: Track | null) {
  want = track;
  if (voice && voice.track !== track) {
    fadeOut(ctx, voice, SWITCH_S);
    voice = null;
  }
  if (voice?.el.paused && !voice.el.ended) voice.el.play().catch(() => undefined); // trình duyệt đã tự dừng bài khi trang chạy nền
  if (!track || voice) return;
  void load(track).then((url) => {
    if (!url || want !== track || voice) return;
    start(ctx, bus, track, url, track === 'calm' ? calmAt : 0, track === 'battle' || track === 'boss' ? HIT_S : SWITCH_S);
  });
}
