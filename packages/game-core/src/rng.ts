/**
 * RNG xác định (mulberry32). Trạng thái là 1 số uint32 lưu trong GameState
 * để server có thể snapshot/replay. Seed sinh bằng crypto ở server và
 * KHÔNG bao giờ gửi cho client (xem view.ts).
 */
export class Rng {
  constructor(public state: number) {
    this.state = state >>> 0;
  }
  /** Số thực [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Số nguyên [0, n). */
  int(n: number): number {
    if (!Number.isInteger(n) || n <= 0) throw new Error(`Rng.int: n không hợp lệ (${n})`);
    return Math.floor(this.next() * n);
  }
  /** Xúc xắc 1..sides. */
  die(sides: number): number {
    return this.int(sides) + 1;
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /** Chọn k phần tử không hoàn lại, thứ tự ngẫu nhiên. */
  sample<T>(arr: readonly T[], k: number): T[] {
    if (k > arr.length) throw new Error('Rng.sample: k lớn hơn số phần tử');
    return this.shuffle(arr).slice(0, k);
  }
}
