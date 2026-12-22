/**
 * Đợt 23: chuyển động BÊN TRONG hình ô cờ. Mỗi ô có danh sách "thành tố" (vị trí đo trên ảnh 256×256, toạ độ 0–1)
 * và shader làm từng thành tố chuyển động riêng: tua đung đưa, cổng xoáy, nước chảy, đèn lập loè, bùa lơ lửng…
 * Khung vàng và phần còn lại của ảnh đứng yên. Đổi ảnh ô thì chỉnh lại toạ độ ở đây.
 */
type RGB = [number, number, number];
/** [kiểu, tâm x, tâm y, bán kính x, bán kính y, biên độ, tốc độ, pha, màu] */
type Op = [kind: number, x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase: number, color: RGB];
type Mk = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase?: number) => Op;
const op = (kind: number): Mk => (x, y, rx, ry, amp, speed, phase = 0) => [kind, x, y, rx, ry, amp, speed, phase, [0, 0, 0]];
/** Vật treo: đầu trên đứng yên, đầu dưới đung đưa. */
const hang = op(1);
/** Khói, hoa lá, vải: gợn sóng. */
const wave = op(2);
/** Vật lơ lửng lên xuống. */
const bob = op(3);
/** Xoay liên tục bên trong vòng tròn (cổng, cầu linh lực). */
const spin = op(4);
/** Dòng chảy (pha = hướng, radian; π/2 = xuống). */
const flow = op(5);
/** Gợn nước đồng tâm. */
const ripple = op(7);
/** Phồng xẹp như thở. */
const breathe = op(8);
/** Lắc quanh tâm (biên độ radian). */
const rock = op(10);
/** Ánh sáng phập phồng / lập loè (tốc độ lớn). */
const glow = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, color: RGB, phase = 0): Op => [6, x, y, rx, ry, amp, speed, phase, color];
/** Hạt bay trong vùng: biên độ = độ dày hạt, tốc độ dương rơi xuống, âm bay lên. */
const motes = (x: number, y: number, rx: number, ry: number, size: number, speed: number, color: RGB, density = 7): Op => [9, x, y, rx, ry, size, speed, density, color];
/** Vệt sáng quét qua. */
const sheen = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase: number, color: RGB): Op => [11, x, y, rx, ry, amp, speed, phase, color];

/** Cỏ lau, cành cây: gốc đứng yên, ngọn đung đưa. */
const sway = op(12);
/** Mưa xiên. */
const rain = (x: number, y: number, rx: number, ry: number, amp: number, color: RGB): Op => [13, x, y, rx, ry, amp, 1, 0, color];
/** Mặt nước / băng / kim loại lấp lánh từng điểm. */
const glitter = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, color: RGB): Op => [14, x, y, rx, ry, amp, speed, 0, color];
/** Chớp sét loé bất chợt. */
const flash = (x: number, y: number, rx: number, ry: number, amp: number, speed: number, phase: number, color: RGB): Op => [15, x, y, rx, ry, amp, speed, phase, color];
/** Lá / bụi bị gió thổi ngang (pha = độ dày lưới hạt). */
const blow = (x: number, y: number, rx: number, ry: number, size: number, speed: number, color: RGB, density = 7): Op => [16, x, y, rx, ry, size, speed, density, color];

const PINK: RGB = [1, 0.62, 0.74], GOLD: RGB = [1, 0.85, 0.42], LAMP: RGB = [1, 0.62, 0.2], CYAN: RGB = [0.35, 0.95, 1], VIOLET: RGB = [0.72, 0.4, 1];

export const TILE_MOTION: Record<string, Op[]> = {
  start: [hang(0.51, 0.52, 0.2, 0.14, 0.045, 1.9), wave(0.1, 0.55, 0.17, 0.27, 0.016, 1.6), wave(0.87, 0.8, 0.14, 0.18, 0.014, 1.4, 2), wave(0.88, 0.2, 0.13, 0.15, 0.014, 1.5, 4), flow(0.5, 0.68, 0.24, 0.09, 0.05, 0.22), glow(0.51, 0.16, 0.2, 0.18, 0.4, 1.5, [1, 0.5, 0.3]), motes(0.5, 0.55, 0.5, 0.5, 0.17, 0.75, PINK, 5)],
  summon: [spin(0.5, 0.4, 0.25, 0.25, 0.55, 1), wave(0.7, 0.2, 0.22, 0.2, 0.034, 1.9), wave(0.13, 0.45, 0.14, 0.27, 0.03, 1.7, 2), wave(0.87, 0.4, 0.12, 0.17, 0.03, 1.8, 4), hang(0.2, 0.83, 0.11, 0.15, 0.05, 1.8), hang(0.8, 0.83, 0.11, 0.15, 0.05, 1.8, 1.2), glow(0.5, 0.4, 0.34, 0.34, 0.5, 2, VIOLET), motes(0.5, 0.35, 0.4, 0.4, 0.13, -0.9, [0.8, 0.7, 1], 8)],
  event: [hang(0.61, 0.78, 0.16, 0.2, 0.055, 1.7), hang(0.88, 0.61, 0.12, 0.14, 0.035, 2.1, 1), wave(0.42, 0.5, 0.22, 0.3, 0.012, 1.4), rock(0.3, 0.11, 0.14, 0.11, 0.3, 1.2), rock(0.92, 0.31, 0.08, 0.09, 0.4, 1.5, 1), rock(0.86, 0.86, 0.12, 0.11, 0.3, 1.1, 3), rock(0.1, 0.82, 0.08, 0.09, 0.4, 1.4, 4), glow(0.56, 0.52, 0.13, 0.13, 0.55, 2.2, [1, 0.35, 0.2]), motes(0.5, 0.5, 0.5, 0.5, 0.17, 0.8, [1, 0.45, 0.2], 5)],
  monster: [wave(0.21, 0.24, 0.23, 0.25, 0.026, 3.2), bob(0.21, 0.28, 0.24, 0.26, 0.022, 1.7), rock(0.75, 0.34, 0.25, 0.36, 0.06, 1.3, 1), breathe(0.5, 0.66, 0.32, 0.3, 0.035, 2.1), wave(0.87, 0.68, 0.12, 0.22, 0.026, 1.8, 3), wave(0.1, 0.68, 0.11, 0.18, 0.026, 1.7, 5), glow(0.17, 0.33, 0.06, 0.05, 1, 3.1, [1, 0.8, 0.3]), glow(0.28, 0.33, 0.06, 0.05, 1, 3.1, [1, 0.8, 0.3]), glow(0.4, 0.46, 0.13, 0.06, 0.55, 2.3, CYAN, 2), motes(0.25, 0.4, 0.35, 0.5, 0.13, -0.8, VIOLET, 7)],
  teleport: [spin(0.51, 0.47, 0.25, 0.26, 1.15, 1), wave(0.16, 0.2, 0.12, 0.14, 0.032, 1.9), wave(0.9, 0.23, 0.09, 0.14, 0.03, 1.8, 2), wave(0.86, 0.82, 0.12, 0.14, 0.03, 1.7, 4), hang(0.19, 0.52, 0.07, 0.11, 0.035, 2), hang(0.82, 0.52, 0.07, 0.11, 0.035, 2, 1.4), glow(0.51, 0.48, 0.36, 0.36, 0.5, 1.9, CYAN), motes(0.5, 0.5, 0.4, 0.45, 0.13, -1, [0.6, 1, 1], 8)],
  fusion: [spin(0.28, 0.35, 0.145, 0.145, 0.9, 1), spin(0.78, 0.34, 0.135, 0.135, -0.9, 1), spin(0.53, 0.52, 0.115, 0.115, 1.6, 1), wave(0.25, 0.15, 0.2, 0.13, 0.03, 1.8), wave(0.72, 0.17, 0.2, 0.13, 0.03, 1.7, 3), wave(0.53, 0.37, 0.12, 0.09, 0.022, 3, 1), hang(0.3, 0.85, 0.1, 0.13, 0.05, 1.8), hang(0.77, 0.85, 0.1, 0.13, 0.05, 1.8, 1.2), glow(0.53, 0.52, 0.22, 0.22, 0.7, 2.4, LAMP), motes(0.53, 0.45, 0.4, 0.4, 0.13, -0.9, GOLD, 8)],
  vault: [rock(0.5, 0.485, 0.15, 0.15, 0.75, 0.9), hang(0.36, 0.23, 0.06, 0.09, 0.035, 2), hang(0.65, 0.23, 0.06, 0.09, 0.035, 2, 1.5), glow(0.11, 0.55, 0.13, 0.12, 0.75, 7, LAMP), glow(0.9, 0.55, 0.13, 0.12, 0.75, 7, LAMP, 2.5), glow(0.5, 0.72, 0.18, 0.1, 0.75, 2.2, CYAN), sheen(0.5, 0.48, 0.32, 0.32, 0.45, 0.22, 0, GOLD), sheen(0.55, 0.85, 0.18, 0.1, 0.7, 0.34, 0.4, GOLD), motes(0.5, 0.68, 0.3, 0.22, 0.13, -0.6, [0.6, 1, 0.95], 9)],
  shrine: [bob(0.17, 0.36, 0.07, 0.07, 0.024, 1.8), bob(0.12, 0.47, 0.07, 0.07, 0.024, 1.6, 1.5), bob(0.25, 0.56, 0.07, 0.07, 0.024, 1.9, 3), bob(0.9, 0.27, 0.06, 0.07, 0.024, 1.7, 4), bob(0.82, 0.57, 0.08, 0.08, 0.024, 1.5, 5), hang(0.4, 0.42, 0.06, 0.1, 0.035, 1.9), hang(0.62, 0.42, 0.06, 0.1, 0.035, 1.9, 1.3), wave(0.14, 0.12, 0.18, 0.15, 0.014, 1.5), wave(0.86, 0.12, 0.18, 0.15, 0.014, 1.4, 3), glow(0.5, 0.12, 0.28, 0.32, 0.5, 1.1, [1, 0.9, 0.55]), sheen(0.49, 0.53, 0.1, 0.1, 0.9, 0.3, 0, [1, 1, 1]), glow(0.2, 0.72, 0.1, 0.1, 0.7, 7, LAMP), glow(0.8, 0.72, 0.1, 0.1, 0.7, 7, LAMP, 2.5), motes(0.5, 0.5, 0.5, 0.5, 0.16, 0.7, PINK, 6)],
  spring: [flow(0.54, 0.41, 0.06, 0.15, 0.11, 1.5, 1.5708), ripple(0.55, 0.535, 0.29, 0.1, 0.02, 4.2), wave(0.72, 0.27, 0.13, 0.15, 0.036, 1.7), wave(0.14, 0.31, 0.13, 0.16, 0.018, 1.8), wave(0.22, 0.76, 0.2, 0.18, 0.016, 1.6, 3), glow(0.55, 0.53, 0.28, 0.1, 0.4, 2.1, CYAN), sheen(0.55, 0.53, 0.26, 0.08, 0.5, 0.3, 0, [0.85, 1, 1]), motes(0.56, 0.42, 0.22, 0.14, 0.13, -0.9, [0.85, 1, 1], 11)],
  exchange: [rock(0.26, 0.38, 0.22, 0.24, 0.11, 1.4), bob(0.26, 0.4, 0.24, 0.28, 0.022, 1.7), rock(0.73, 0.42, 0.22, 0.24, 0.11, 1.4, 3), bob(0.73, 0.43, 0.24, 0.28, 0.022, 1.7, 3), hang(0.18, 0.7, 0.13, 0.15, 0.05, 1.9), hang(0.78, 0.76, 0.14, 0.15, 0.05, 1.9, 1.5), sheen(0.53, 0.2, 0.2, 0.11, 1, 0.42, 0, [1, 1, 0.75]), sheen(0.5, 0.72, 0.2, 0.12, 1, -0.42, 0.5, [1, 1, 0.75]), motes(0.5, 0.45, 0.42, 0.42, 0.12, -0.6, GOLD, 8)],
  rift: [wave(0.42, 0.45, 0.16, 0.5, 0.022, 4.2), spin(0.44, 0.38, 0.1, 0.09, 1.4, 1), rock(0.66, 0.63, 0.22, 0.27, 0.16, 1.2), rock(0.24, 0.22, 0.2, 0.2, 0.22, 0.9, 2), bob(0.73, 0.17, 0.08, 0.09, 0.03, 1.6), bob(0.9, 0.2, 0.08, 0.09, 0.03, 1.4, 2), bob(0.08, 0.48, 0.07, 0.08, 0.03, 1.5, 4), bob(0.2, 0.77, 0.08, 0.08, 0.03, 1.7, 1), glow(0.42, 0.45, 0.17, 0.5, 0.8, 9, VIOLET), flow(0.67, 0.64, 0.05, 0.07, 0.04, 1.2, 1.5708), motes(0.45, 0.5, 0.45, 0.5, 0.13, -1, [0.9, 0.7, 1], 8)],
  shop: [hang(0.3, 0.41, 0.12, 0.17, 0.05, 1.6), hang(0.9, 0.45, 0.09, 0.17, 0.05, 1.6, 1.3), hang(0.06, 0.5, 0.06, 0.14, 0.035, 2, 2), wave(0.63, 0.4, 0.24, 0.1, 0.02, 2.6), wave(0.8, 0.1, 0.22, 0.12, 0.014, 1.5), glow(0.3, 0.42, 0.13, 0.14, 0.6, 6, LAMP), glow(0.9, 0.44, 0.1, 0.13, 0.6, 6, LAMP, 2.5), glow(0.45, 0.52, 0.2, 0.12, 0.3, 5, LAMP, 1), sheen(0.69, 0.63, 0.1, 0.11, 0.6, 0.25, 0.3, [0.9, 0.95, 1]), motes(0.6, 0.4, 0.4, 0.45, 0.16, 0.7, PINK, 6)],
};

/**
 * Đợt 24: 11 vùng lãnh địa. Toạ độ đo trên ảnh 16:9 trong assets/regions (md và thumb cùng bố cục).
 * Nền và công trình đứng yên; chỉ mây, sương, nước, cây, đèn, rèm, lửa… chuyển động.
 */
const WHITE: RGB = [1, 1, 1], SUN: RGB = [1, 0.75, 0.35], FIRE: RGB = [1, 0.38, 0.08], MOON: RGB = [0.8, 0.88, 1], ICE: RGB = [0.75, 0.93, 1], LEAF: RGB = [1, 0.3, 0.12];
const DOWN = 1.5708, UP = -1.5708, RIGHT = 0;
export const REGION_MOTION: Record<string, Op[]> = {
  'binh-an-kinh': [wave(0.26, 0.09, 0.34, 0.2, 0.007, 1.5), wave(0.92, 0.42, 0.13, 0.17, 0.006, 1.4, 2), wave(0.92, 0.82, 0.13, 0.17, 0.008, 1.6, 4), sway(0.09, 0.73, 0.1, 0.12, 0.012, 1.6), sway(0.05, 0.91, 0.08, 0.1, 0.012, 1.5, 2), hang(0.13, 0.42, 0.13, 0.08, 0.01, 1.7), hang(0.58, 0.485, 0.07, 0.05, 0.008, 1.9, 1), flow(0.62, 0.09, 0.4, 0.1, 0.04, 0.07, RIGHT), flow(0.45, 0.3, 0.2, 0.07, 0.03, 0.06, RIGHT), ripple(0.2, 0.9, 0.13, 0.08, 0.004, 3), glitter(0.2, 0.9, 0.13, 0.08, 0.9, 2, SUN), glow(0.755, 0.1, 0.16, 0.2, 0.35, 0.9, GOLD), blow(0.5, 0.5, 0.75, 0.75, 0.15, 0.55, PINK, 7), motes(0.5, 0.5, 0.75, 0.75, 0.13, 0.7, PINK, 9)],
  'cao-thien-nguyen': [flow(0.5, 0.66, 0.42, 0.26, 0.05, 0.08, RIGHT), flow(0.35, 0.09, 0.25, 0.1, 0.04, 0.07, RIGHT), flow(0.55, 0.42, 0.14, 0.08, 0.04, 0.09, RIGHT), flow(0.895, 0.62, 0.05, 0.12, 0.05, 0.9, DOWN), flow(0.96, 0.44, 0.05, 0.08, 0.04, 1, DOWN), flow(0.75, 0.74, 0.03, 0.06, 0.04, 1, DOWN), wave(0.05, 0.4, 0.1, 0.3, 0.007, 1.5), wave(0.08, 0.89, 0.13, 0.14, 0.008, 1.6, 2), wave(0.93, 0.83, 0.11, 0.15, 0.008, 1.5, 4), wave(0.2, 0.1, 0.13, 0.1, 0.005, 1.4, 1), hang(0.87, 0.3, 0.09, 0.06, 0.009, 1.8), glow(0.475, 0.31, 0.3, 0.38, 0.6, 1, GOLD), sheen(0.23, 0.3, 0.12, 0.22, 0.6, 0.16, 0, GOLD), sheen(0.87, 0.14, 0.13, 0.12, 0.5, 0.16, 0.5, GOLD), motes(0.5, 0.5, 0.75, 0.75, 0.14, 0.5, PINK, 8), motes(0.5, 0.45, 0.6, 0.6, 0.11, -0.5, GOLD, 8)],
  'dai-giang-son': [flow(0.76, 0.05, 0.13, 0.13, 0.05, 0.35, UP), flow(0.65, 0.12, 0.09, 0.13, 0.04, 0.28, UP), glow(0.76, 0.14, 0.14, 0.18, 1, 5, FIRE), flow(0.638, 0.6, 0.035, 0.08, 0.05, 0.9, DOWN), flow(0.64, 0.52, 0.12, 0.05, 0.025, 0.35, RIGHT), glow(0.64, 0.57, 0.17, 0.15, 0.9, 4.5, FIRE), glow(0.71, 0.27, 0.11, 0.12, 0.7, 4.2, FIRE, 2), flow(0.4, 0.5, 0.28, 0.12, 0.04, 0.08, RIGHT), glow(0.38, 0.26, 0.13, 0.2, 0.45, 1.2, SUN), glow(0.08, 0.61, 0.08, 0.12, 0.9, 7, LAMP), glow(0.94, 0.63, 0.07, 0.12, 0.9, 7, LAMP, 2.5), glow(0.965, 0.3, 0.05, 0.32, 0.6, 5, FIRE, 1), wave(0.04, 0.46, 0.09, 0.1, 0.007, 1.7), wave(0.95, 0.54, 0.07, 0.07, 0.007, 1.6, 2), wave(0.28, 0.08, 0.15, 0.08, 0.005, 1.5), motes(0.5, 0.5, 0.75, 0.75, 0.12, -1.2, FIRE, 9), motes(0.7, 0.35, 0.35, 0.45, 0.14, -1.6, SUN, 13)],
  'hac-da-son': [sway(0.15, 0.68, 0.2, 0.2, 0.03, 1.7), sway(0.3, 0.88, 0.22, 0.13, 0.024, 1.8, 1), wave(0.2, 0.12, 0.2, 0.17, 0.01, 2.2), flow(0.5, 0.24, 0.32, 0.1, 0.07, 0.17, RIGHT), flow(0.68, 0.07, 0.12, 0.09, 0.05, 0.16, RIGHT), flow(0.45, 0.68, 0.2, 0.16, 0.06, 0.13, RIGHT), glow(0.778, 0.11, 0.14, 0.24, 0.5, 1.2, MOON), flow(0.88, 0.51, 0.025, 0.08, 0.045, 1, DOWN), flow(0.745, 0.71, 0.03, 0.1, 0.045, 1, DOWN), glow(0.87, 0.64, 0.04, 0.07, 0.9, 7, LAMP), glow(0.965, 0.6, 0.035, 0.06, 0.9, 7, LAMP, 2.5), glow(0.92, 0.26, 0.08, 0.08, 0.5, 5, LAMP, 1), glow(0.76, 0.48, 0.04, 0.05, 0.6, 5, LAMP, 3), blow(0.5, 0.5, 0.75, 0.75, 0.13, 1.5, LEAF, 7), sheen(0.45, 0.35, 0.6, 0.3, 0.22, 0.3, 0, MOON)],
  'linh-loc-son': [flash(0.72, 0.12, 0.4, 0.34, 1.1, 1.1, 0, [0.8, 0.7, 1]), flash(0.8, 0.05, 0.22, 0.24, 1.2, 0.8, 3, WHITE), flow(0.45, 0.08, 0.3, 0.12, 0.05, 0.13, RIGHT), flow(0.42, 0.52, 0.28, 0.12, 0.05, 0.11, RIGHT), flow(0.42, 0.85, 0.2, 0.12, 0.05, 0.11, RIGHT), wave(0.2, 0.17, 0.2, 0.14, 0.008, 2.4), wave(0.07, 0.86, 0.13, 0.17, 0.009, 2), wave(0.77, 0.42, 0.08, 0.09, 0.008, 2, 2), wave(0.96, 0.3, 0.06, 0.18, 0.008, 2.1, 4), flow(0.686, 0.42, 0.018, 0.09, 0.04, 1.1, DOWN), flow(0.77, 0.36, 0.015, 0.07, 0.04, 1.1, DOWN), glow(0.94, 0.8, 0.07, 0.12, 0.9, 6, LAMP), glow(0.81, 0.65, 0.035, 0.06, 0.8, 7, LAMP, 2), glow(0.9, 0.34, 0.09, 0.08, 0.5, 5, LAMP, 1), glitter(0.79, 0.9, 0.1, 0.12, 0.9, 3, SUN), rain(0.5, 0.5, 0.75, 0.75, 0.4, [0.8, 0.8, 1])],
  'minh-phu': [hang(0.19, 0.14, 0.17, 0.19, 0.018, 1.5), glow(0.05, 0.57, 0.08, 0.14, 1.1, 5, [0.2, 0.75, 1]), glow(0.235, 0.41, 0.035, 0.07, 1, 6, [0.2, 0.75, 1], 2), glow(0.11, 0.44, 0.03, 0.06, 1, 6, [0.2, 0.75, 1], 4), glow(0.13, 0.32, 0.03, 0.05, 1, 6, [0.2, 0.75, 1], 1), glow(0.77, 0.17, 0.2, 0.28, 0.5, 1.1, VIOLET), flow(0.72, 0.47, 0.02, 0.1, 0.045, 1, DOWN), flow(0.87, 0.43, 0.02, 0.08, 0.045, 1, DOWN), flow(0.65, 0.46, 0.015, 0.08, 0.045, 1, DOWN), flow(0.55, 0.6, 0.34, 0.09, 0.06, 0.1, RIGHT), wave(0.62, 0.84, 0.28, 0.15, 0.007, 1.7), glitter(0.62, 0.8, 0.3, 0.17, 0.8, 2, [0.8, 0.6, 1]), sway(0.17, 0.82, 0.07, 0.1, 0.014, 1.6), sway(0.96, 0.69, 0.06, 0.09, 0.014, 1.5, 2), sway(0.93, 0.92, 0.07, 0.08, 0.014, 1.4, 4), motes(0.5, 0.55, 0.7, 0.6, 0.15, -0.6, [0.35, 0.8, 1], 6), motes(0.3, 0.3, 0.4, 0.4, 0.12, 0.5, [0.85, 0.65, 1], 8)],
  'nhat-luan-thanh': [wave(0.22, 0.12, 0.24, 0.18, 0.009, 1.7), wave(0.1, 0.42, 0.11, 0.15, 0.008, 1.6, 2), wave(0.39, 0.54, 0.08, 0.09, 0.007, 1.5, 4), wave(0.96, 0.82, 0.07, 0.1, 0.008, 1.6, 1), glow(0.61, 0.16, 0.2, 0.32, 0.6, 1.1, SUN), flow(0.5, 0.1, 0.12, 0.08, 0.04, 0.08, RIGHT), flow(0.3, 0.4, 0.16, 0.06, 0.04, 0.07, RIGHT), flow(0.105, 0.83, 0.028, 0.06, 0.045, 1, DOWN), ripple(0.14, 0.89, 0.09, 0.05, 0.004, 3.4), hang(0.75, 0.45, 0.13, 0.06, 0.008, 1.9), sheen(0.84, 0.13, 0.08, 0.13, 1, 0.24, 0, GOLD), sheen(0.82, 0.29, 0.2, 0.12, 0.7, 0.2, 0.4, GOLD), glow(0.555, 0.6, 0.035, 0.07, 0.8, 7, LAMP), glow(0.94, 0.57, 0.035, 0.08, 0.8, 7, LAMP, 2.5), glitter(0.55, 0.82, 0.4, 0.17, 0.9, 1.7, GOLD), motes(0.45, 0.5, 0.7, 0.75, 0.14, 0.7, [1, 0.75, 0.15], 8), sheen(0.55, 0.8, 0.45, 0.2, 0.3, 0.12, 0.6, SUN)],
  'phung-ma-chi-nguyen': [wave(0.47, 0.6, 0.32, 0.14, 0.004, 2), sheen(0.47, 0.6, 0.4, 0.16, 0.35, 0.22, 0, GOLD), sway(0.17, 0.72, 0.11, 0.13, 0.018, 1.8), sway(0.31, 0.89, 0.09, 0.08, 0.016, 1.7, 2), sway(0.38, 0.93, 0.14, 0.07, 0.012, 1.9, 1), wave(0.03, 0.5, 0.06, 0.1, 0.008, 1.7), wave(0.95, 0.72, 0.07, 0.16, 0.008, 1.6, 2), wave(0.9, 0.1, 0.1, 0.1, 0.006, 1.5, 4), wave(0.2, 0.08, 0.16, 0.1, 0.005, 1.5), hang(0.09, 0.29, 0.07, 0.07, 0.012, 2), flow(0.5, 0.36, 0.3, 0.09, 0.05, 0.08, RIGHT), flow(0.68, 0.07, 0.3, 0.09, 0.04, 0.07, RIGHT), glow(0.425, 0.1, 0.12, 0.2, 0.5, 1.1, SUN), glow(0.09, 0.64, 0.06, 0.08, 0.9, 7, LAMP), glow(0.915, 0.64, 0.04, 0.07, 0.9, 7, LAMP, 2.5), blow(0.5, 0.6, 0.75, 0.6, 0.11, 0.9, [1, 0.8, 0.45], 10), blow(0.6, 0.5, 0.7, 0.7, 0.13, 0.8, LEAF, 6)],
  'song-hoang-xuyen': [flow(0.4, 0.7, 0.36, 0.2, 0.05, 0.16, RIGHT), wave(0.45, 0.7, 0.4, 0.2, 0.004, 2.2), glitter(0.635, 0.66, 0.07, 0.24, 1.3, 2.6, WHITE), glitter(0.45, 0.72, 0.4, 0.2, 0.5, 1.8, CYAN), glow(0.68, 0.085, 0.14, 0.24, 0.5, 1.2, MOON), glow(0.635, 0.6, 0.09, 0.26, 0.3, 1.6, MOON), hang(0.88, 0.2, 0.11, 0.26, 0.022, 1.4), sway(0.1, 0.63, 0.12, 0.14, 0.022, 1.7), sway(0.88, 0.82, 0.14, 0.15, 0.022, 1.6, 2), wave(0.2, 0.12, 0.2, 0.17, 0.008, 1.6), wave(0.1, 0.34, 0.1, 0.08, 0.007, 1.5, 2), flow(0.5, 0.33, 0.3, 0.08, 0.05, 0.1, RIGHT), flow(0.85, 0.46, 0.12, 0.08, 0.04, 0.1, RIGHT), glow(0.75, 0.3, 0.09, 0.08, 0.5, 5, LAMP), ripple(0.2, 0.83, 0.09, 0.06, 0.004, 4), motes(0.4, 0.5, 0.65, 0.7, 0.14, 0.6, PINK, 8)],
  'that-giac-son': [wave(0.36, 0.07, 0.17, 0.12, 0.009, 1.7), wave(0.07, 0.14, 0.12, 0.16, 0.009, 1.6, 2), wave(0.6, 0.33, 0.1, 0.16, 0.005, 1.4, 1), wave(0.36, 0.25, 0.08, 0.2, 0.005, 1.4, 3), sway(0.1, 0.9, 0.12, 0.1, 0.014, 1.7), sway(0.31, 0.83, 0.07, 0.08, 0.014, 1.8, 2), sway(0.03, 0.72, 0.06, 0.1, 0.01, 1.6, 4), hang(0.95, 0.3, 0.06, 0.17, 0.016, 1.6), hang(0.86, 0.36, 0.06, 0.05, 0.009, 1.9), glow(0.24, 0.32, 0.16, 0.45, 0.45, 0.9, GOLD), sheen(0.27, 0.35, 0.18, 0.4, 0.4, 0.09, 0, GOLD), flow(0.45, 0.42, 0.14, 0.2, 0.04, 0.09, RIGHT), flow(0.785, 0.77, 0.05, 0.05, 0.03, 0.9, DOWN), glitter(0.78, 0.79, 0.07, 0.06, 1, 3, WHITE), glow(0.93, 0.61, 0.05, 0.08, 0.9, 6, LAMP), glow(0.47, 0.8, 0.18, 0.15, 0.3, 1.1, GOLD, 2), motes(0.5, 0.5, 0.75, 0.7, 0.13, -0.4, [0.85, 1, 0.4], 7), motes(0.5, 0.4, 0.7, 0.6, 0.13, 0.6, [0.5, 0.9, 0.25], 9)],
  'tuyet-vuc': [flow(0.42, 0.42, 0.34, 0.12, 0.05, 0.09, RIGHT), flow(0.6, 0.05, 0.4, 0.08, 0.04, 0.07, RIGHT), wave(0.15, 0.12, 0.2, 0.15, 0.005, 1.5), wave(0.05, 0.69, 0.09, 0.1, 0.008, 1.7), wave(0.95, 0.7, 0.05, 0.12, 0.008, 1.6, 2), sway(0.07, 0.91, 0.1, 0.1, 0.01, 1.7), glitter(0.5, 0.83, 0.42, 0.17, 1.1, 1.8, WHITE), sheen(0.45, 0.72, 0.45, 0.2, 0.35, 0.13, 0, ICE), glitter(0.93, 0.46, 0.07, 0.17, 1.2, 2.2, WHITE), sheen(0.92, 0.46, 0.08, 0.18, 0.7, 0.25, 0.3, ICE), glow(0.88, 0.86, 0.09, 0.16, 0.6, 1.6, CYAN), sheen(0.88, 0.86, 0.08, 0.14, 0.9, 0.3, 0.6, WHITE), glow(0.17, 0.56, 0.09, 0.06, 0.5, 5, LAMP), glow(0.89, 0.23, 0.08, 0.08, 0.5, 5, LAMP, 2), wave(0.82, 0.73, 0.08, 0.09, 0.005, 1.8), motes(0.5, 0.5, 0.75, 0.75, 0.16, 0.7, WHITE, 8), motes(0.5, 0.5, 0.75, 0.75, 0.12, 1.1, WHITE, 14)],
};
export const MAX_OPS = 18;

/** Trải danh sách thành uniform (đệm 0 cho đủ MAX_OPS). */
const packed = new Map<string, { a: Float32Array; b: Float32Array; c: Float32Array }>();
export function packOps(key: string) {
  let p = packed.get(key);
  if (p) return p;
  p = { a: new Float32Array(MAX_OPS * 4), b: new Float32Array(MAX_OPS * 4), c: new Float32Array(MAX_OPS * 3) };
  (TILE_MOTION[key] ?? REGION_MOTION[key] ?? []).slice(0, MAX_OPS).forEach(([k, x, y, rx, ry, amp, speed, phase, color], i) => {
    p!.a.set([x, y, rx, ry], i * 4);
    p!.b.set([k, amp, speed, phase], i * 4);
    p!.c.set(color, i * 3);
  });
  packed.set(key, p);
  return p;
}

/** Tên file ảnh ô (…/tiles/summon.webp) hoặc vùng (assets/regions/md/tuyet-vuc.webp) → khoá chuyển động. */
export const tileMotionKey = (src: string) => {
  const k = /\/tiles\/([\w-]+)\.webp/.exec(src)?.[1];
  if (k && TILE_MOTION[k]) return k;
  const r = /assets\/regions\/(?:\w+\/)?([\w-]+)\.webp/.exec(src)?.[1];
  return r && REGION_MOTION[r] ? r : null;
};

export const TILE_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D tex;uniform float t,seed,asp,framed;
uniform vec4 A[${MAX_OPS}];uniform vec4 B[${MAX_OPS}];uniform vec3 C[${MAX_OPS}];
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
bool is(float a,float b){return abs(a-b)<.5;}
vec2 rot(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec3 px(vec2 u){vec4 c=texture2D(tex,clamp(u,.002,.998));return c.rgb/max(c.a,.02);}
void main(){
 vec4 raw=texture2D(tex,v);
 // khung vàng đứng yên
 vec2 e=min(v,1.-v);float inner=mix(1.,smoothstep(.045,.085,min(e.x,e.y)),framed);
 vec2 sq=vec2(asp,1.);
 vec2 u=v;
 for(int i=0;i<${MAX_OPS};i++){
  vec4 a=A[i],b=B[i];float k=b.x;if(k<.5)break;
  vec2 d=(v-a.xy)/a.zw;float L=length(d);if(L>1.)continue;
  float m=smoothstep(1.,.55,L)*inner,w=t*b.z+b.w+seed*6.;
  if(is(k,1.)){float y=clamp((d.y+1.)*.5,0.,1.);float s=sin(w)+.35*sin(w*2.3+1.);u.x+=s*b.y*y*m;u.y-=abs(s)*b.y*.25*y*m;}
  else if(is(k,2.)){u+=vec2(sin(w+v.y*21.)+.5*sin(w*1.7+v.y*37.+v.x*9.),cos(w*1.2+v.x*19.)*.7)*b.y*m;}
  else if(is(k,3.)){u+=vec2(sin(w*.6)*.35,sin(w))*b.y*m;}
  else if(is(k,7.)){u+=normalize(d+1e-4)*a.zw*sin(L*17.-w)*b.y/max(a.z,.01)*1.6*m;}
  else if(is(k,8.)){u-=(v-vec2(a.x,a.y+a.w*.8))*sin(w)*b.y*m;}
  else if(is(k,10.)){vec2 q=(v-a.xy)*sq;u+=(rot(q,sin(w)*b.y)-q)/sq*smoothstep(1.,.7,L)*inner;}
  else if(is(k,12.)){float y=clamp((1.-d.y)*.5,0.,1.);float s=sin(w-v.x*9.)+.4*sin(w*2.1-v.x*17.);u.x+=s*b.y*y*m;u.y+=abs(s)*b.y*.2*y*m;}
 }
 u=mix(v,u,smoothstep(0.,.03,min(e.x,e.y)));
 vec3 c=px(u);vec3 add=vec3(0.);
 for(int i=0;i<${MAX_OPS};i++){
  vec4 a=A[i],b=B[i];float k=b.x;if(k<.5)break;
  vec2 q=v-a.xy,d=q/a.zw;float L=length(d);if(L>1.)continue;
  float m=smoothstep(1.,.55,L)*inner,T=t+seed*9.;
  if(is(k,4.)){c=mix(c,px(a.xy+rot(d,-T*b.y)*a.zw*(1.+.03*sin(T*1.7))),smoothstep(1.,.8,L));}
  else if(is(k,5.)){vec2 g=vec2(cos(b.w),sin(b.w))*b.y;float f=fract(T*b.z),f2=fract(f+.5);
   c=mix(c,mix(px(u-g*(f-.5)),px(u-g*(f2-.5)),abs(f*2.-1.)),m);}
  else if(is(k,6.)){float s=b.z>4.?.55+.25*sin(T*b.z+b.w)+.2*sin(T*b.z*2.7+b.w*3.):.5+.5*sin(T*b.z+b.w);add+=C[i]*s*b.y*pow(1.-L,1.5)*inner;}
  else if(is(k,9.)){vec2 g=v*sq*b.w-vec2(.25*sin(T*.5),T*b.z);vec2 o=floor(g);float r=h(o+seed);
   if(r>.6){vec2 z=vec2(h(o+1.7),h(o+5.1))*.6+.2;z.x+=sin(T*1.4+r*40.)*.14;add+=C[i]*smoothstep(b.y,b.y*.25,length(fract(g)-z))*(.55+.45*sin(T*3.+r*60.))*smoothstep(1.,.7,L)*inner;}}
  else if(is(k,11.)){float p=fract(T*b.z+b.w)*3.-1.5;add+=C[i]*b.y*smoothstep(.22,0.,abs(d.x+d.y*.35-p))*m;}
  else if(is(k,13.)){vec2 g=v*sq*vec2(46.,5.)+vec2(v.y*9.,0.);g.y-=T*(5.+2.*h(vec2(floor(g.x),2.)));vec2 o=floor(g);float r=h(o+seed);
   if(r>.55){vec2 f=fract(g);add+=C[i]*b.y*smoothstep(.16,0.,abs(f.x-.5))*smoothstep(0.,.5,f.y)*smoothstep(1.,.7,f.y)*(r-.35);}}
  else if(is(k,14.)){vec2 g=v*sq*vec2(38.,78.);g.x+=sin(floor(g.y)*7.)*3.;vec2 o=floor(g);float r=h(o+seed);
   if(r>.6){vec2 f=fract(g)-.5;add+=C[i]*b.y*pow(.5+.5*sin(T*b.z+r*90.),7.)*smoothstep(.5,.05,length(f*vec2(.8,1.)))*m*smoothstep(.2,.6,dot(c,vec3(.34)));}}
  else if(is(k,15.)){float g=T*b.z+b.w,o=floor(g),f=fract(g);float on=step(.6,h(vec2(o,b.w+1.)));add+=C[i]*b.y*on*(pow(1.-f,5.)+.6*step(.16,f)*pow(max(1.-(f-.16)*1.6,0.),7.))*pow(1.-L,.9)*(.25+1.1*dot(c,vec3(.34)));}
  else if(is(k,16.)){vec2 g=v*sq*b.w-vec2(T*b.z,T*b.z*.28+.35*sin(T*.9+v.x*4.));vec2 o=floor(g);float r=h(o+seed);
   if(r>.66){vec2 z=fract(g)-(vec2(h(o+1.7),h(o+5.1))*.6+.2);z=rot(z,T*2.+r*40.);add+=C[i]*smoothstep(1.,.35,length(z/vec2(b.y,b.y*.5)))*.9*smoothstep(1.,.7,L)*inner;}}
 }
 c=1.-(1.-clamp(c,0.,1.))*(1.-clamp(add,0.,1.));
 c=mix(raw.rgb/max(raw.a,.02),c,inner);
 gl_FragColor=vec4(c*raw.a,raw.a);
}`;
