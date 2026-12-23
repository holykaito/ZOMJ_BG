import { useEffect, useRef, useState } from 'react';
import { UiIcon } from '../assets/registry';
import { setMusic, setMusicVolume, setSound, setSoundVolume, useMusic, useMusicVolume, useSound, useSoundVolume } from './sound';

function Row({ label, on, setOn, volume, setVolume }: { label: string; on: boolean; setOn: (v: boolean) => void; volume: number; setVolume: (v: number) => void }) {
  const shown = on ? volume : 0;
  return (
    <div className="ap-row">
      <span className="ap-label">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={shown}
        style={{ ['--v' as string]: `${shown}%` }}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v > 0) setVolume(v);
          if (v > 0 !== on) setOn(v > 0);
        }}
        aria-label={`Âm lượng ${label.toLowerCase()}`}
      />
      <b className="ap-num">{shown}</b>
      <button className={`icon-btn ap-mute ${on ? '' : 'off'}`} aria-pressed={on} onClick={() => setOn(!on)} aria-label={on ? `Tắt ${label.toLowerCase()}` : `Bật ${label.toLowerCase()}`}>
        {on ? '🔊' : '🔇'}
      </button>
    </div>
  );
}

/** Nút loa duy nhất: mở bảng chỉnh nhạc nền và hiệu ứng (đợt 25, gộp nút ♫ cũ). Loa gạch chéo khi cả hai đều tắt. */
export function AudioPanel({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const musicOn = useMusic(), soundOn = useSound(), musicVol = useMusicVolume(), soundVol = useSoundVolume();
  const audible = (musicOn && musicVol > 0) || (soundOn && soundVol > 0);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className={`audio-panel ${className}`} ref={box}>
      <button className="icon-btn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)} aria-label={audible ? 'Âm thanh: bật' : 'Âm thanh: tắt'} title="Âm thanh">
        <UiIcon name={audible ? 'sound-on' : 'sound-off'} />
      </button>
      {open && (
        <div className="ap-pop" role="dialog" aria-label="Chỉnh âm lượng">
          <Row label="Nhạc nền" on={musicOn} setOn={setMusic} volume={musicVol} setVolume={setMusicVolume} />
          <Row label="Hiệu ứng" on={soundOn} setOn={setSound} volume={soundVol} setVolume={setSoundVolume} />
        </div>
      )}
    </div>
  );
}
