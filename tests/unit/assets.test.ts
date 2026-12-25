import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ELEMENTS, TILE_TYPES } from '../../packages/game-core/src/index';
import { statusIcon, LOGO, SCENE_ART, ELEMENT_ART, EVENT_ART_IDS, SPARE_ELEMENT_ART, SPARE_TILE_ART, SPARE_UI_ICONS, TILE_ART, UI_ICONS, eventArt, territoryArt } from '../../apps/client/src/assets/registry';

const root = new URL('../../', import.meta.url).pathname;
const has = (p: string) => existsSync(root + p);
const regions = JSON.parse(readFileSync(root + 'data/regions.json', 'utf8')) as { id: string }[];

describe('Asset Registry', () => {
  it('mọi hiệu ứng sự kiện có icon riêng', () => {
    const types = readFileSync(root + 'packages/game-core/src/types.ts', 'utf8');
    const keys = [...types.split('export type EventStatusKey')[1].split(';')[0].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
    expect(keys).toHaveLength(21);
    for (const k of keys) expect(has(statusIcon(k)), k).toBe(true);
  });
  it('nền màn hình và logo trỏ tới file có thật', () => {
    for (const p of [...Object.values(SCENE_ART), LOGO]) expect(has(p), p).toBe(true);
  });
  it('mọi lãnh địa trong data/regions.json có ảnh ô 256px', () => {
    for (const r of regions) expect(has(territoryArt(r.id)), r.id).toBe(true);
  });
  it('loại ô đã ánh xạ trỏ tới file có thật; mọi loại ô (kể cả Yêu quái) có ảnh', () => {
    for (const t of TILE_TYPES) if (TILE_ART[t]) expect(has(TILE_ART[t]!), t).toBe(true);
    expect(TILE_ART.monster).toBe('assets/ui/tiles/monster.webp');
    expect(has('assets/ui/tiles/spirit-stone.webp')).toBe(false);
    for (const p of SPARE_TILE_ART) expect(has(p), p).toBe(true);
  });
  it('tranh lá sự kiện: mã khớp data/events.json và khớp đúng các file trong assets/ui/events', () => {
    const { events } = JSON.parse(readFileSync(root + 'data/events.json', 'utf8')) as { events: { id: string }[] };
    const files = readdirSync(root + 'assets/ui/events').filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', ''));
    expect([...EVENT_ART_IDS].sort()).toEqual(files.sort());
    for (const id of EVENT_ART_IDS) {
      expect(events.some((e) => e.id === id), id).toBe(true);
      expect(has(eventArt(id)!) && has(eventArt(id, 'thumb')!), id).toBe(true);
    }
    expect(eventArt('EVT99')).toBeUndefined();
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
