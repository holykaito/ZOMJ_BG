import { useState, type CSSProperties } from 'react';
import { elementsOfRegion, type Element, type Region, type TileType } from '@zomj/game-core';
import { ELEMENT_ICON, assetUrl } from '../components/ui';

/**
 * Asset Registry: ánh xạ ID dữ liệu -> ảnh. Component chỉ tra theo ID; thiếu ảnh -> emoji/placeholder, không crash.
 * File sinh ra từ assets/source/*.png bằng scripts/cut_assets.py (xem ASSET_GUIDE.md).
 * Chỉ ánh xạ hình; không ảnh hưởng luật chơi.
 */
const UI = 'assets/ui';

/** Loại ô (TileType trong game) -> ảnh ô chức năng. Loại ô thiếu ảnh để undefined -> dùng emoji dự phòng. */
export const TILE_ART: Partial<Record<TileType, string>> = {
  start: `${UI}/tiles/start.webp`,
  summon: `${UI}/tiles/summon.webp`,
  event: `${UI}/tiles/event.webp`,
  boss: `${UI}/tiles/boss.webp`,
  teleport: `${UI}/tiles/teleport.webp`,
  merchant: `${UI}/tiles/shop.webp`,
  monster: `${UI}/tiles/monster.webp`,
  // Đợt 10: 6 ô mới — 256×256 WebP nền trong suốt, ghi đè file cùng tên để thay ảnh.
  // Ảnh của Toàn: cắt từ assets/source/tiles-round10.png (sheet 3×2, mỗi ô 512px -> 256px).
  fusion: `${UI}/tiles/fusion.webp`,
  vault: `${UI}/tiles/vault.webp`,
  shrine: `${UI}/tiles/shrine.webp`,
  spring: `${UI}/tiles/spring.webp`,
  exchange: `${UI}/tiles/exchange.webp`,
  rift: `${UI}/tiles/rift.webp`,
};
/** Đợt 7f: tranh Boss dọc 5:7 của Toàn. full = 720×1008 (màn lớn), thumb = 300×420 (ô bàn cờ, chỗ nhỏ). Chưa có asset -> undefined, UI dùng hình chung của ô Boss. */
const BOSS_IDS = new Set(['01', '02', '03', '04', '05', '06', '07'].map((n) => `BOSS${n}`));
export const bossArt = (bossId: string, size: 'full' | 'thumb' = 'full'): string | undefined =>
  BOSS_IDS.has(bossId) ? (size === 'full' ? `assets/ui/bosses/${bossId}.webp` : `assets/ui/bosses/thumb/${bossId}.webp`) : undefined;

/** Đợt 7g: nền giao tranh riêng từng Boss (ảnh ngang của Toàn, 1600×900). */
export const bossBg = (bossId: string): string | undefined => (BOSS_IDS.has(bossId) ? `assets/ui/bosses/bg/${bossId}.webp` : undefined);

/** Tranh lá sự kiện (Toàn, dọc 5:7): full = 720×1008, thumb = 300×420. Thêm ảnh: scripts/event_art.py rồi thêm mã vào đây. */
export const EVENT_ART_IDS: ReadonlySet<string> = new Set(Array.from({ length: 35 }, (_, i) => `EVT${String(i + 1).padStart(2, '0')}`));
/** Lá chưa có tranh -> undefined, nơi hiển thị dùng hình chung của ô Sự kiện. */
export const eventArt = (eventId: string, size: 'full' | 'thumb' = 'full'): string | undefined =>
  EVENT_ART_IDS.has(eventId) ? `${UI}/events/${size === 'full' ? '' : 'thumb/'}${eventId}.webp` : undefined;

/** Ảnh ô dự phòng — game chưa có loại ô tương ứng (không tự thêm cơ chế). */
export const SPARE_TILE_ART = ['protection', 'healing', 'pvp', 'underworld', 'treasure'].map((n) => `${UI}/tiles/${n}.webp`);

/** Nền màn hình 1920×1080 (lobby: trang chủ, phòng chờ, chọn token, màn đợi vào phòng; game: màn chơi chính) và logo của Toàn (sinh bằng scripts/scene_art.py). duel = giao tranh giữa người chơi ngoài lãnh địa. */
export const SCENE_ART = Object.fromEntries((['game', 'lobby', 'monster', 'duel', 'ranking'] as const).map((n) => [n, `${UI}/scenes/${n}.webp`])) as Record<'game' | 'lobby' | 'monster' | 'duel' | 'ranking', string>;
/** Icon hiệu ứng sự kiện của Toàn, tên file = statusKey (cắt bằng scripts/status_icons.py). */
export const statusIcon = (key: string): string => `${UI}/status/${key}.webp`;
/** Icon hiệu ứng sự kiện; thiếu file thì hiện 📜. */
export const StatusIcon = ({ statusKey }: { statusKey: string }) => <Img src={statusIcon(statusKey)} fallback="📜" className="status-ico" />;
export const LOGO = `${UI}/logo.webp`;
/** Biến CSS --scene cho phần tử dùng lớp .scene-bg (styles/scenes.css). */
export const sceneStyle = (n: keyof typeof SCENE_ART) => ({ ['--scene' as string]: `url(${assetUrl(SCENE_ART[n])})` }) as CSSProperties;

/** ID lãnh địa (data/regions.json) -> ảnh ô lãnh địa 256px. */
/** Mặt sau thẻ thức thần khi chưa lật (ảnh của Toàn, nguồn assets/source/card-back.png). */
export const CARD_BACK = { full: `${UI}/card-back.webp`, thumb: `${UI}/card-back-thumb.webp` } as const;

export const territoryArt = (regionId: string): string => `${UI}/territories/${regionId}.webp`;
/** Đợt 7d: ảnh nền lãnh địa do Toàn cung cấp (1920×1080). full = nền giao tranh/màn lớn; md = 960×540 cho vùng trong bàn cờ; thumb = 480×270 cho ô nhỏ. */
export const regionArt = (regionId: string, size: 'full' | 'md' | 'thumb' = 'full'): string => (size === 'full' ? `assets/regions/${regionId}.webp` : `assets/regions/${size}/${regionId}.webp`);

/** Hệ -> icon. Theo Toàn: ô thứ 11 của sheet hệ (neutral) là icon của hệ Bách Tướng. Đa hệ là dự phòng. */
export const ELEMENT_ART: Partial<Record<Element, string>> = {
  'Bách Tướng': 'neutral', Hỏa: 'fire', Thủy: 'water', Mộc: 'wood', Thổ: 'earth', Kim: 'metal', Phong: 'wind', Lôi: 'thunder', Hàn: 'ice', Quang: 'light', Ám: 'dark',
};
export const SPARE_ELEMENT_ART = ['multi'];

/** ID chức năng UI -> {file, emoji dự phòng}. */
export const UI_ICONS = {
  currency: '💎', 'victory-point': '🏆', cards: '🎴', battle: '⚔️', territory: '⚑', history: '📖', timer: '⏱', settings: '⚙',
  'sound-on': '🔊', 'sound-off': '🔇', 'zoom-in': '＋', 'zoom-out': '－', fullscreen: '⛶', help: '?', back: '←', next: '→', close: '✕', confirm: '✓', leader: '👑',
  speed: '⏩',
} as const;
export type UiIconId = keyof typeof UI_ICONS;
/** Icon UI chưa dùng: không còn (speed = nút tốc độ hoạt ảnh). */
export const SPARE_UI_ICONS: UiIconId[] = [];

function Img({ src, fallback, className, label, style }: { src: string | undefined; fallback: string; className?: string; label?: string; style?: CSSProperties }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return (
      <span className={`ico-fb ${className ?? ''}`} style={style} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined}>
        {fallback}
      </span>
    );
  }
  return (
    <img className={className} style={style} src={assetUrl(src)} alt={label ?? ''} aria-hidden={label ? undefined : true} loading="lazy" draggable={false} onError={() => setBad(true)} />
  );
}

/** Icon hệ; tooltip tên hệ khi hover. */
export function ElIcon({ element, className }: { element: Element; className?: string }) {
  const f = ELEMENT_ART[element];
  return (
    <span className={`el-ico ${className ?? ''}`} title={element}>
      <Img src={f ? `${UI}/elements/${f}.webp` : undefined} fallback={ELEMENT_ICON[element]} label={undefined} />
    </span>
  );
}

/** Icon + tên các hệ của lãnh địa (Nhật Luân Thành có hai). */
export const RegionEls = ({ region }: { region: Region }) => (
  <>
    {elementsOfRegion(region).map((e) => (
      <span key={e} className="region-el">
        <ElIcon element={e} /> {e}{' '}
      </span>
    ))}
  </>
);

/** Icon UI theo ID chức năng. `label` có thì là hình có nghĩa độc lập (aria-label), không thì trang trí. */
export function UiIcon({ name, label, className }: { name: UiIconId; label?: string; className?: string }) {
  return <Img src={`${UI}/icons/${name}.webp`} fallback={UI_ICONS[name]} className={`ui-ico ${className ?? ''}`} label={label} />;
}

/** Ảnh nền ô trên bàn cờ: ưu tiên ảnh lãnh địa theo region, nếu không thì ảnh theo loại ô. Đợt 6: ô lãnh địa dùng nguyên ảnh lãnh địa; đợt 7f: ô Boss dùng tranh Boss hiện tại. */
export const tileArtSrc = (type: TileType, regionId?: string, bossId?: string) => (regionId ? regionArt(regionId, 'thumb') : (bossId && bossArt(bossId, 'thumb')) || TILE_ART[type]);
/** Thiếu ảnh thì hiện emoji. */
export function TileArt({ type, regionId, bossId, fallback }: { type: TileType; regionId?: string; bossId?: string; fallback: string }) {
  return <Img src={tileArtSrc(type, regionId, bossId)} fallback={fallback} className="tile-art" />;
}
