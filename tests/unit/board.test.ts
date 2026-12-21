import { describe, expect, it } from 'vitest';
import { REGIONS, RULES, Rng, buildBoard, moveForward, pickRegions, NEUTRAL_REGION_IMAGE } from '@zomj/game-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('board', () => {
  it('có đúng 28 ô, index liên tục, lãnh địa ở 3/10/17/24 với slot 0..3', () => {
    const tiles = buildBoard();
    expect(tiles).toHaveLength(28);
    const terr = tiles.filter((t) => t.type === 'territory');
    expect(terr.map((t) => t.index)).toEqual([3, 10, 17, 24]);
    expect(terr.map((t) => t.regionSlot)).toEqual([0, 1, 2, 3]);
    const count = (type: string) => tiles.filter((t) => t.type === type).length;
    expect(count('start')).toBe(1);
    expect(count('teleport')).toBe(1);
    // Đợt 10: 6 ô mới thay 2 Triệu hồi, 2 Sự kiện, 1 Yêu quái, 1 Thương hội (ô góc 14).
    expect(count('summon')).toBe(6);
    expect(count('event')).toBe(4);
    expect(count('monster')).toBe(3);
    expect(count('merchant')).toBe(2);
    expect(count('boss')).toBe(1);
    for (const t of ['fusion', 'vault', 'shrine', 'spring', 'exchange', 'rift']) expect(count(t), t).toBe(1);
    expect(tiles[14].type).toBe('rift');
    expect(tiles[21].type).toBe('teleport');
  });

  it('11 vùng đều có ảnh tồn tại (và ảnh fallback trung tính)', () => {
    expect(REGIONS).toHaveLength(11);
    expect(new Set(REGIONS.map((r) => r.id)).size).toBe(11);
    for (const r of REGIONS) expect(existsSync(resolve(r.imagePath)), r.imagePath).toBe(true);
    expect(existsSync(resolve(NEUTRAL_REGION_IMAGE))).toBe(true);
  });

  it('chọn 4 vùng khác nhau; sampler phủ đủ 330 tổ hợp', () => {
    const combos = new Set<string>();
    const ordered = new Set<string>();
    for (let seed = 1; seed <= 40000; seed++) {
      const ids = pickRegions(new Rng(seed), REGIONS, 4);
      expect(new Set(ids).size).toBe(4);
      combos.add(ids.slice().sort().join('|'));
      ordered.add(ids.join('|'));
    }
    expect(combos.size).toBe(330);
    expect(ordered.size).toBeLessThanOrEqual(7920);
    expect(ordered.size).toBeGreaterThan(7000);
  });

  it('chọn vùng thủ công được validate', () => {
    const ids = REGIONS.slice(0, 4).map((r) => r.id);
    expect(pickRegions(new Rng(1), REGIONS, 4, ids)).toEqual(ids);
    expect(() => pickRegions(new Rng(1), REGIONS, 4, [ids[0], ids[0], ids[1], ids[2]])).toThrow();
    expect(() => pickRegions(new Rng(1), REGIONS, 4, ['khong-co', ids[1], ids[2], ids[3]])).toThrow();
  });
});

describe('di chuyển', () => {
  it('wrap 27 -> 0 và tính qua START đúng một lần', () => {
    expect(moveForward(27, 1)).toEqual({ to: 0, startPasses: 1 });
    expect(moveForward(25, 6)).toEqual({ to: 3, startPasses: 1 });
    expect(moveForward(0, 6)).toEqual({ to: 6, startPasses: 0 });
    expect(moveForward(21, 6)).toEqual({ to: 27, startPasses: 0 });
  });
  it('clamp số bước tối thiểu 1', () => {
    expect(moveForward(5, 0).to).toBe(6);
    expect(moveForward(5, -3).to).toBe(6);
  });
  it('xúc xắc d6 chỉ ra 1..6 và phân bố đều', () => {
    const rng = new Rng(42);
    const hist = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60000; i++) hist[rng.die(RULES.board.diceSides) - 1]++;
    for (const h of hist) expect(Math.abs(h - 10000)).toBeLessThan(500);
  });
});
