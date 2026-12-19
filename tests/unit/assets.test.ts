import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ELEMENTS, TILE_TYPES } from '../../packages/game-core/src/index';
import { ELEMENT_ART, SPARE_ELEMENT_ART, SPARE_TILE_ART, SPARE_UI_ICONS, TILE_ART, UI_ICONS, territoryArt } from '../../apps/client/src/assets/registry';

const root = new URL('../../', import.meta.url).pathname;
const has = (p: string) => existsSync(root + p);
const regions = JSON.parse(readFileSync(root + 'data/regions.json', 'utf8')) as { id: string }[];

describe('Asset Registry', () => {
  it('mọi lãnh địa trong data/regions.json có ảnh ô 256px', () => {
    for (const r of regions) expect(has(territoryArt(r.id)), r.id).toBe(true);
  });
  it('loại ô đã ánh xạ trỏ tới file có thật; mọi loại ô (kể cả Yêu quái) có ảnh', () => {
    for (const t of TILE_TYPES) if (TILE_ART[t]) expect(has(TILE_ART[t]!), t).toBe(true);
    expect(TILE_ART.monster).toBe('assets/ui/tiles/monster.webp');
    expect(has('assets/ui/tiles/spirit-stone.webp')).toBe(false);
    for (const p of SPARE_TILE_ART) expect(has(p), p).toBe(true);
  });
  it('icon hệ: 11 hệ có ảnh (Bách Tướng = ô 11 của sheet hệ)', () => {
    for (const e of ELEMENTS) {
      const f = ELEMENT_ART[e];
      expect(has(`assets/ui/elements/${f}.webp`), e).toBe(true);
    }
    for (const n of SPARE_ELEMENT_ART) expect(has(`assets/ui/elements/${n}.webp`)).toBe(true);
  });
  it('20 icon UI có đủ file và bản gốc sprite sheet được giữ', () => {
    for (const k of Object.keys(UI_ICONS)) expect(has(`assets/ui/icons/${k}.webp`), k).toBe(true);
    expect(Object.keys(UI_ICONS)).toHaveLength(20);
    expect(SPARE_UI_ICONS).toEqual([]); // speed đã dùng cho nút tốc độ hoạt ảnh
    for (const f of ['tiles', 'territories', 'elements', 'ui']) expect(has(`assets/source/${f}.png`), f).toBe(true);
  });
});
