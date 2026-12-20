/**
 * 12 token tròn (quân cờ di chuyển), mỗi người chọn 1 token chưa ai lấy (tối đa 8 người). Mỗi token có 1 màu viền
 * duy nhất (12 màu khác nhau) dùng cho quân cờ, token thức thần (trấn thủ) và chiếm hữu lãnh địa.
 * Ảnh là asset import (assets/pawns/*.webp).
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
  { id: 'cau-be-soi', name: 'Cậu Bé Và Sói', color: '#3e8ed0', colorName: 'Xanh lam', image: 'assets/pawns/cau-be-soi.webp' },
  { id: 'ca-do', name: 'Cá Đỏ', color: '#e0453a', colorName: 'Đỏ', image: 'assets/pawns/ca-do.webp' },
  { id: 'meo-ruou', name: 'Mèo Rượu', color: '#9b2f4a', colorName: 'Đỏ đô', image: 'assets/pawns/meo-ruou.webp' },
  { id: 'gau-truc', name: 'Gấu Trúc', color: '#4caf5a', colorName: 'Lục', image: 'assets/pawns/gau-truc.webp' },
  { id: 'cao-bi-ngo', name: 'Cáo Bí Ngô', color: '#9a63c9', colorName: 'Tím', image: 'assets/pawns/cao-bi-ngo.webp' },
  { id: 'thu-nuoc', name: 'Thú Nước', color: '#2fb5b0', colorName: 'Lục lam', image: 'assets/pawns/thu-nuoc.webp' },
  { id: 'meo-den', name: 'Mèo Đen', color: '#aab2bd', colorName: 'Bạc', image: 'assets/pawns/meo-den.webp' },
  { id: 'meo-halloween', name: 'Mèo Halloween', color: '#ee7d2b', colorName: 'Cam', image: 'assets/pawns/meo-halloween.webp' },
  { id: 'gau-den-tim', name: 'Gấu Đen Trái Tim', color: '#e0709a', colorName: 'Hồng', image: 'assets/pawns/gau-den-tim.webp' },
  { id: 'capybara', name: 'Capybara', color: '#a9743f', colorName: 'Nâu', image: 'assets/pawns/capybara.webp' },
  { id: 'meo-choang-den', name: 'Mèo Choàng Đen', color: '#b5cc3a', colorName: 'Xanh chanh', image: 'assets/pawns/meo-choang-den.webp' },
  { id: 'meo-vang', name: 'Mèo Vàng', color: '#e8c030', colorName: 'Vàng', image: 'assets/pawns/meo-vang.webp' },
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
