/**
 * Nhân vật Âm Dương Sư (quân cờ di chuyển). Mỗi nhân vật có 1 màu viền duy nhất dùng cho quân cờ,
 * token thức thần (trấn thủ) và chiếm hữu lãnh địa. Ảnh là asset import (assets/pawns/*.webp).
 * Hai ô "dự phòng" dành cho người chơi thứ 7–8 (chưa có nhân vật) — chủ dự án sẽ thay bằng nhân vật thật.
 */
export interface Character {
  id: string;
  name: string;
  color: string;
  colorName: string;
  /** Đường dẫn ảnh (tương đối gốc server). null = dùng quân cờ biểu tượng cũ. */
  image: string | null;
  /** true = ô dự phòng, không chọn được; chỉ cấp khi hết nhân vật thật. */
  extra?: boolean;
}

export const CHARACTERS: readonly Character[] = [
  { id: 'seimei', name: 'Seimei', color: '#3e8ed0', colorName: 'Xanh lam', image: 'assets/pawns/seimei.webp' },
  { id: 'michinaga', name: 'Michinaga', color: '#e0b13a', colorName: 'Vàng', image: 'assets/pawns/michinaga.webp' },
  { id: 'yorimitsu', name: 'Yorimitsu', color: '#a067c9', colorName: 'Tím', image: 'assets/pawns/yorimitsu.webp' },
  { id: 'yaobikuni', name: 'Yaobikuni', color: '#4caf7a', colorName: 'Lục', image: 'assets/pawns/yaobikuni.webp' },
  { id: 'hiromasa', name: 'Hiromasa', color: '#d9534f', colorName: 'Đỏ', image: 'assets/pawns/hiromasa.webp' },
  { id: 'kagura', name: 'Kagura', color: '#d96fa6', colorName: 'Hồng', image: 'assets/pawns/kagura.webp' },
  { id: 'extra-7', name: 'Quân dự phòng 7', color: '#e07b39', colorName: 'Cam', image: null, extra: true },
  { id: 'extra-8', name: 'Quân dự phòng 8', color: '#2fb5b0', colorName: 'Lục lam', image: null, extra: true },
];

export const CHARACTER_BY_ID: ReadonlyMap<string, Character> = new Map(CHARACTERS.map((c) => [c.id, c]));
export const SELECTABLE_CHARACTERS = CHARACTERS.filter((c) => !c.extra);
export const EXTRA_CHARACTERS = CHARACTERS.filter((c) => c.extra);

/**
 * Chốt nhân vật: giữ lựa chọn đã có; người chưa chọn (theo thứ tự `order`) lấy nhân vật thật còn trống
 * (`rand` quyết định chọn ngẫu nhiên cho bot), hết nhân vật thật thì lấy ô dự phòng.
 */
export function assignCharacters(chosen: Record<string, string>, order: { id: string; bot: boolean }[], rand: () => number = Math.random): Record<string, string> {
  const out: Record<string, string> = { ...chosen };
  const taken = new Set(Object.values(out));
  const free = () => SELECTABLE_CHARACTERS.filter((c) => !taken.has(c.id));
  const extras = () => EXTRA_CHARACTERS.filter((c) => !taken.has(c.id));
  for (const p of order) {
    if (out[p.id]) continue;
    const f = free();
    const pick = f.length ? (p.bot ? f[Math.floor(rand() * f.length)] : f[0]) : extras()[0];
    if (!pick) throw new Error('Không còn nhân vật để chia');
    out[p.id] = pick.id;
    taken.add(pick.id);
  }
  return out;
}
