import { biwa, blade, clap, coins, drop, flute, growl, koto, mokugyo, puff, rin, run, shami, shime, sho, suzu, taiko, tsuzumi, type Kit } from './kit';

/**
 * Danh sách hiệu ứng âm thanh (đợt 24). Giai điệu dùng âm giai Miyako-bushi: Rê – Mi giáng – Sol – La – Si giáng.
 * Âm hay lặp (bấm, bước đi, tích tắc) thì khẽ và ngắn; âm lớn dành cho giao tranh và Boss.
 */
const D3 = 146.8, G3 = 196, A3 = 220, D4 = 293.7, EB4 = 311.1, G4 = 392, A4 = 440, BB4 = 466.2, D5 = 587.3, EB5 = 622.3, G5 = 784, A5 = 880, BB5 = 932.3, D6 = 1174.7;
// Thang âm Yo (không có nửa cung) cho triệu hồi và tin vui: Rê – Mi – Sol – La – Si, nghe sáng và ấm hơn Miyako-bushi.
const E4 = 329.6, B4 = 493.9, E5 = 659.3, B5 = 987.8, E6 = 1318.5, G6 = 1568;

export const CUES = {
  toggle: (k) => koto(k, 0, A4, 0.24),
  click: (k) => mokugyo(k, 0, 0.12, 640),
  // Xúc xắc lăn trong bát gỗ rồi dừng
  roll: (k) => { [0, 0.06, 0.13, 0.2, 0.29, 0.39, 0.52, 0.67].forEach((t, i) => mokugyo(k, t, 0.2 - i * 0.015, 560 + ((i * 97) % 260))); koto(k, 0.86, D5, 0.26); },
  step: (k) => mokugyo(k, 0, 0.13, 300),
  turn: (k) => { tsuzumi(k, 0, 0.26); koto(k, 0.12, D5, 0.26); koto(k, 0.25, G5, 0.24); koto(k, 0.38, A5, 0.28, -1); },
  arrive: (k) => { tsuzumi(k, 0, 0.32); koto(k, 0.1, G4, 0.24); koto(k, 0.2, D5, 0.24); },
  // Rút lá: hai tiếng phách, tiếng lật giấy, chuông treo lơ lửng (chưa lộ lành dữ); âm lành/dữ phát khi lá hiện ra
  event: (k) => { clap(k, 0, 0.2); clap(k, 0.16, 0.24); puff(k, 0.32, 0.2, { v: 0.08, f: 1000, f2: 3400, q: 0.9, a: 0.09, wet: 0.2 }); koto(k, 0.5, A4, 0.2); rin(k, 0.52, 440, 0.06, 2); },
  eventGood: (k) => { suzu(k, 0, 0.5, 0.035); run(k, 0.05, [D5, E5, G5, A5, B5, D6, E6], 0.065, 0.3); sho(k, 0.3, [G4, D5, G5, B5], 1.7, 0.045, 0.3); koto(k, 0.58, G5, 0.26); koto(k, 0.58, D6, 0.26); rin(k, 0.6, 784, 0.1, 3); },
  // Lành thì đi lên, dữ thì đi xuống: biwa rơi từng nửa cung, trống trầm, sáo buông
  eventBad: (k) => { taiko(k, 0, 0.75, 52); biwa(k, 0.08, BB4 / 2, 0.44, 1); biwa(k, 0.36, A3, 0.44, 1); biwa(k, 0.64, EB4 / 2, 0.5, 2); flute(k, 0.7, EB4, 1.3, 0.12, true); taiko(k, 0.92, 0.7, 46); growl(k, 0.5, 78, 1.4, 0.2); rin(k, 0.95, 155.6, 0.12, 2.6); },
  eventPlain: (k) => { tsuzumi(k, 0, 0.3); koto(k, 0.14, D5, 0.27); koto(k, 0.3, A4, 0.25); koto(k, 0.46, D5, 0.24); rin(k, 0.48, 587, 0.05, 1.8); },
  // Triệu hồi: khèn shō dâng lên, koto lướt lên và chuông; nối liền vào âm lộ thẻ (revealR/SR/SSR)
  summonTile: (k) => { sho(k, 0, [D4, A4, D5], 1.1, 0.035, 0.45); koto(k, 0.05, A4, 0.24); koto(k, 0.19, D5, 0.25); koto(k, 0.33, E5, 0.25); rin(k, 0.36, 659, 0.05, 2); },
  summon: (k) => { sho(k, 0, [D4, A4, E5], 1.5, 0.05, 0.5); run(k, 0, [D4, G4, A4, B4, D5, E5], 0.07, 0.22); suzu(k, 0.12, 0.55, 0.016); },
  revealR: (k) => { koto(k, 0, D5, 0.28); koto(k, 0.02, A5, 0.26); koto(k, 0.16, D6, 0.24); rin(k, 0.16, 587, 0.05, 2); },
  revealSR: (k) => { tsuzumi(k, 0, 0.28); run(k, 0.02, [G4, B4, D5, G5, B5], 0.07, 0.32); sho(k, 0.2, [G4, D5, B5], 1.7, 0.04, 0.25); koto(k, 0.42, G5, 0.26); koto(k, 0.42, D6, 0.26); rin(k, 0.42, 784, 0.09, 3); },
  revealSSR: (k) => { taiko(k, 0, 0.55); taiko(k, 0.2, 0.75, 64); run(k, 0.22, [D4, G4, A4, B4, D5, E5, G5, A5, B5, D6, E6, G6], 0.05, 0.3); sho(k, 0.5, [D4, G4, D5, G5, B5], 2.8, 0.05, 0.25); taiko(k, 0.86, 0.6); [G4, D5, G5, B5].forEach((f, i) => koto(k, 0.86 + i * 0.018, f, 0.27)); suzu(k, 0.86, 1.1, 0.03); rin(k, 0.88, 784, 0.13, 4.5); },
  coin: (k) => coins(k, 0, 3),
  coinLoss: (k) => coins(k, 0, 3, 0.085, true),
  vp: (k) => { rin(k, 0, 880, 0.09, 2); koto(k, 0.1, D6, 0.18); },
  vpLoss: (k) => { shami(k, 0, BB4, 0.26); shami(k, 0.16, EB4, 0.3, 1); },
  flip: (k) => { puff(k, 0, 0.13, { v: 0.09, f: 1100, f2: 3600, q: 0.9, a: 0.06, wet: 0.1 }); clap(k, 0.12, 0.1); },
  skill: (k) => { puff(k, 0, 0.4, { v: 0.05, f: 700, f2: 2600, a: 0.22, wet: 0.5 }); koto(k, 0.06, A4, 0.24, -2); koto(k, 0.2, D5, 0.26); suzu(k, 0.22, 0.3, 0.02); },
  debuff: (k) => { biwa(k, 0, EB4, 0.4, 2); biwa(k, 0.17, D4 / 2, 0.44); puff(k, 0.1, 0.4, { v: 0.06, f: 900, f2: 260, a: 0.05, wet: 0.5 }); },
  // Phong ấn: ba nhịp phách rồi chuông trầm
  seal: (k) => { [0, 0.1, 0.18].forEach((t, i) => clap(k, t, 0.14 + i * 0.04)); rin(k, 0.3, 196, 0.2, 3); },
  clash: (k) => { blade(k, 0.2, 0.13); taiko(k, 0.42, 0.75, 66); shime(k, 0.42, 0.2); },
  slotWin: (k) => { koto(k, 0, G5, 0.26); koto(k, 0.1, D6, 0.26); },
  slotLose: (k) => biwa(k, 0, D3, 0.42, 1.5),
  slotTie: (k) => tsuzumi(k, 0, 0.3),
  revive: (k) => { flute(k, 0, A4, 1.3, 0.09); run(k, 0.1, [G4, BB4, D5, G5, BB5, D6], 0.11, 0.2); suzu(k, 0.6, 0.6, 0.025); },
  intro: (k) => { taiko(k, 0, 0.7); taiko(k, 0.34, 0.7); [0.56, 0.66, 0.75].forEach((t) => shime(k, t, 0.22)); taiko(k, 0.84, 0.95, 60); shami(k, 0.86, D4, 0.36); shami(k, 0.97, G4, 0.34); },
  // Tù và horagai mở trận + trống dồn
  war: (k) => { flute(k, 0, D4, 0.62, 0.2); flute(k, 0.6, A4 / 2, 0.9, 0.2, true); [1.1, 1.32, 1.52, 1.68, 1.82].forEach((t, i) => taiko(k, t, 0.55 + i * 0.08)); shami(k, 1.86, D4, 0.34); shami(k, 1.97, EB4, 0.34); shami(k, 2.08, G4, 0.38); },
  boss: (k) => { growl(k, 0, 62, 2, 0.5); [0.15, 0.8, 1.45].forEach((t) => taiko(k, t, 0.95, 52)); biwa(k, 0.5, D3 / 2, 0.5); biwa(k, 1.12, EB4 / 4, 0.5, 1); rin(k, 1.46, 98, 0.24, 4); },
  win: (k) => { [0, 0.2, 0.4, 0.5].forEach((t) => taiko(k, t, 0.5)); run(k, 0.1, [D5, G5, A5, D6], 0.1, 0.34); shami(k, 0.52, D5, 0.3); suzu(k, 0.5, 0.7, 0.04); rin(k, 0.55, 784, 0.09, 3); },
  lose: (k) => { biwa(k, 0, BB4 / 2, 0.42); biwa(k, 0.26, A3, 0.42); biwa(k, 0.55, EB4 / 2, 0.44, 1); flute(k, 0.75, D4, 1.5, 0.11, true); taiko(k, 0.95, 0.5, 50); },
  draw: (k) => { tsuzumi(k, 0, 0.3); koto(k, 0.14, A4, 0.26); koto(k, 0.3, A4, 0.2); rin(k, 0.4, 440, 0.06, 2); },
  over: (k) => { [0, 0.28, 0.56, 0.84, 0.98, 1.12].forEach((t) => taiko(k, t, 0.65)); run(k, 0.2, [D4, G4, A4, D5, EB5, G5, A5, D6], 0.13, 0.32); flute(k, 1.25, A4, 0.7, 0.1); flute(k, 1.9, D5, 1.8, 0.11); suzu(k, 1.2, 1.2, 0.04); rin(k, 1.25, 587, 0.13, 4.5); },
  round: (k) => { taiko(k, 0, 0.55); taiko(k, 0.3, 0.65, 64); run(k, 0.34, [D5, G5, D6], 0.11, 0.26); rin(k, 0.55, 587, 0.1, 3); },
  tick: (k) => mokugyo(k, 0, 0.15, 820),
  // Âm riêng khi tới từng loại ô
  shop: (k) => { suzu(k, 0, 0.35, 0.03); shami(k, 0.2, G4, 0.28); shami(k, 0.32, A4, 0.28); shami(k, 0.44, D5, 0.3); },
  monster: (k) => { growl(k, 0, 92, 1.1, 0.3); flute(k, 0.1, EB4, 0.9, 0.1, true); clap(k, 0.75, 0.16); clap(k, 0.86, 0.2); },
  portal: (k) => { puff(k, 0, 1, { v: 0.07, f: 350, f2: 3800, a: 0.5, wet: 0.6 }); run(k, 0.1, [D4, G4, A4, D5, G5, A5, D6], 0.08, 0.2); rin(k, 0.75, 1046, 0.05, 2); },
  // Đền: rung chuông rồi vỗ tay hai cái
  shrine: (k) => { suzu(k, 0, 0.6, 0.045); rin(k, 0.1, 392, 0.12, 3.6); [0.75, 0.97].forEach((t) => puff(k, t, 0.05, { v: 0.2, f: 1250, q: 0.9, a: 0.001, wet: 0.5 })); },
  water: (k) => { [880, 1175, 990, 1480, 1320].forEach((f, i) => drop(k, i * 0.12, f, 0.11)); koto(k, 0.3, D5, 0.18); koto(k, 0.5, A5, 0.16); },
  // Khe Nứt: rơi xuống vực. Tiếng rền trầm, koto tụt dốc, hai chuông lệch nửa cung chỏi nhau, sáo buông, rồi trống trầm như cửa sập
  rift: (k) => { growl(k, 0, 74, 2.6, 0.42); puff(k, 0, 1.3, { v: 0.1, f: 3200, f2: 130, a: 0.08, wet: 0.7 }); [D6, BB5, A5, EB5, D5, BB4, A4, EB4].forEach((f, i) => koto(k, i * 0.075, f, 0.26 - i * 0.008, 1)); flute(k, 0.6, EB4, 1.5, 0.13, true); rin(k, 0.7, 207.7, 0.15, 3.4); rin(k, 0.74, 220, 0.12, 3.4); biwa(k, 1, EB4 / 2, 0.46, 3); biwa(k, 1.3, D3, 0.5, 3); taiko(k, 1.62, 1, 44); taiko(k, 1.98, 0.7, 40); },
  // Rèn trong lò: búa gỗ và than hồng
  forge: (k) => { [0, 0.22, 0.44].forEach((t, i) => { clap(k, t, 0.12 + i * 0.03); taiko(k, t, 0.28 + i * 0.08, 88); }); run(k, 0.5, [G4, BB4, D5, G5], 0.07, 0.24); },
  vaultDoor: (k) => { taiko(k, 0, 0.35, 84); coins(k, 0.18, 4, 0.06); koto(k, 0.4, G3 * 2, 0.22); },
} satisfies Record<string, (k: Kit) => void>;
export type Cue = keyof typeof CUES;
