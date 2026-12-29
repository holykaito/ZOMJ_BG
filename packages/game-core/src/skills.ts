/**
 * Bộ giải kỹ năng chiến đấu 3v3 (SHIKIGAMI_SKILLS.md §2) — pure, không đụng GameState.
 * Dùng chung cho PvP, Yêu quái và Boss (phía người chơi). Không eval text: chỉ registry typed theo effectKey.
 */

import { CARD_BY_ID, RULES } from './config';
import { Rng } from './rng';

export interface SUnit {
  cardId: string;
  defId: string;
  key: string;
  base: number;
  runtime: number;
  elements: string[];
  /** Đợt 14: điểm tích của Khiêu Ca (instance). */
  charge?: number;
  /** Đợt 23/37: Hoa Điểu Quyển (qua Suối Linh Tuyền) hoặc Truy Nguyệt Thần (gieo ra 1/6) đã được nạp cho trận kế tiếp. */
  primed?: boolean;
}
export type Role = 'DIRECT' | 'ATTACK' | 'DEFEND' | 'PVE';
export interface SSide {
  units: (SUnit | null)[];
  role: Role;
  /** cardId -> slot mục tiêu được chọn trước khi lật (không hợp lệ -> fallback trái rồi phải). */
  targets: Record<string, number>;
  /** Modifier nền ngoài kỹ năng (sự kiện...) theo slot. */
  extra?: { slot: number; amount: number; label: string }[];
  /** Phía không có kỹ năng thẻ (Yêu quái/Boss): miễn phong ấn (BOSS_SYSTEM_7 §6.1). */
  sealImmune?: boolean;
  /** Trận Boss: thẻ hỗ trợ (vị trí 4) tính là 1 đồng minh đã kích hoạt cho Cô Hoạch Điểu (đợt 9b). */
  extraAllyActivations?: number;
  /** Đợt 14: linh thạch của chủ phe lúc giao tranh (Hấp Huyết Cơ; chỉ có ở PvP). */
  coins?: number;
  /** Đợt 37: Yên Yên La (srcSlot) vừa đổi chỗ các vị trí này của đối phương. */
  swapped?: { srcSlot: number; targetSlots: number[] };
  /** Đợt 23: slot bị Bỉ Ngạn Hoa khóa kỹ năng trước trận (không phát phong ấn/vô hiệu hóa, như thẻ bị phong ấn). */
  locked?: boolean[];
}
export interface SInfo {
  regionId: string | null;
  /** Hệ được +2 (null nếu không phải trận lãnh địa hoặc EVT20). */
  regionElement: string | null;
  disableGuardBonus: boolean;
  /** RNG server [0,1) cho kỹ năng chọn ngẫu nhiên (Vũ Nữ). Không có -> chọn đồng minh slot nhỏ nhất. */
  rand?: () => number;
}
export type ModKind = 'SELF' | 'ALLY_BUFF' | 'ENEMY_DEBUFF' | 'ANTI' | 'TRIGGER' | 'EXTRA';
export interface SMod {
  side: 0 | 1;
  srcSlot: number;
  targetSide: 0 | 1;
  targetSlot: number;
  defId: string;
  effectKey: string;
  amount: number;
  kind: ModKind;
  label: string;
  blocked?: string;
  /** Đợt 13: modifier sinh ra do Hồ Điệp Tinh tái kích hoạt (không được tái kích hoạt tiếp). */
  echo?: boolean;
}
export interface SResult {
  mods: SMod[];
  sealed: [boolean[], boolean[]];
  protectedSlots: [Set<number>, Set<number>];
  restricted: [Set<number>, Set<number>];
  region: [number[], number[]];
  finals: [number[], number[]];
  /** Nguồn bảo hộ / giải trừ (để Boss lọc nguồn bị ếch và áp giải trừ lên debuff thường của Boss). */
  protections: { side: 0 | 1; srcSlot: number; targetSlot: number }[];
  cleanses: { side: 0 | 1; srcSlot: number; targetSlot: number }[];
  /** Đợt 14: Thực Mộng Mô vô hiệu hóa kỹ năng thẻ đối thủ (đánh dấu trong `sealed`). */
  nullified: { side: 0 | 1; srcSlot: number; targetSlot: number }[];
  /** Đợt 37: xúc xắc đầu trận của Bất Tương Hồ Thiền (kể cả khi không ra mặt kích hoạt). */
  battleDice: { side: 0 | 1; srcSlot: number; face: number; hit: boolean }[];
}

const SEALERS = new Set(['seal_opposite', 'seal_weaken_adjacent_2', 'guard_seal']);
const GUARD_BUFF_KEYS = new Set(['guard_ally_2', 'guard_self_2', 'guard_self_3', 'step_coin_chance', 'guard_seal', 'guard_wood_chance_3']);
/** Đợt 14: Thực Mộng Mô. */
export const DREAM_KEY = 'dream_nullify';

const adj = (i: number) => [i - 1, i + 1].filter((x) => x >= 0 && x <= 2);

export function resolveSkills(sides: [SSide, SSide], info: SInfo): SResult {
  const U = (s: 0 | 1, i: number) => sides[s].units[i];
  const mods: SMod[] = [];
  const opp = (s: 0 | 1) => (1 - s) as 0 | 1;

  // 1) SEAL đồng thời từ snapshot final.
  // Đợt 23: thẻ bị Bỉ Ngạn Hoa khóa kỹ năng từ trước trận coi như bị phong ấn và không phát được phong ấn.
  const locked = (s: 0 | 1, i: number) => !!sides[s].locked?.[i] && !!U(s, i);
  const sealed: [boolean[], boolean[]] = [0, 1].map((s) => [0, 1, 2].map((i) => locked(s as 0 | 1, i))) as [boolean[], boolean[]];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = U(s, i);
      if (!u || !SEALERS.has(u.key) || locked(s, i)) continue;
      if (u.key === 'guard_seal' && sides[s].role !== 'DEFEND') continue;
      // Yêu quái/Boss (sealImmune) miễn phong ấn.
      if (U(opp(s), i) && !sides[opp(s)].sealImmune) sealed[opp(s)][i] = true;
    }
  // 1b) Đợt 14 — Thực Mộng Mô: cùng lúc với phong ấn (bản thân bị phong ấn vẫn phát, như phong ấn đồng thời).
  // Lần lượt từng thẻ đối thủ có kỹ năng, chưa bị phong ấn, trái -> phải: RNG server < tỉ lệ thì vô hiệu hóa (như phong ấn);
  // mỗi lần thành công tỉ lệ còn một nửa. Nhiều bản cùng phe chỉ tính bản đầu. Không có RNG / Yêu quái-Boss -> không có tác dụng.
  const nullified: SResult['nullified'] = [];
  for (const s of [0, 1] as const) {
    const di = [0, 1, 2].find((i) => U(s, i)?.key === DREAM_KEY && !locked(s, i));
    if (di === undefined || !info.rand || sides[opp(s)].sealImmune) continue;
    let chance = RULES.skills.dreamNullifyChance;
    for (let j = 0; j < 3; j++) {
      const e = U(opp(s), j);
      if (!e || !e.key || sealed[opp(s)][j]) continue;
      if (info.rand() >= chance) continue;
      sealed[opp(s)][j] = true;
      nullified.push({ side: s, srcSlot: di, targetSlot: j });
      chance /= 2;
    }
  }
  const live = (s: 0 | 1, i: number) => {
    const u = U(s, i);
    return u && !sealed[s][i] ? u : null;
  };
  const guardOff = (key: string) => info.disableGuardBonus && GUARD_BUFF_KEYS.has(key);

  // Chọn mục tiêu liền kề: ưu tiên lựa chọn hợp lệ, sau đó trái rồi phải.
  const pick = (cands: number[], wanted: number | undefined): number | null => {
    if (wanted !== undefined && cands.includes(wanted)) return wanted;
    return cands.length ? Math.min(...cands) : null;
  };
  const allyAdj = (s: 0 | 1, i: number) => adj(i).filter((j) => U(s, j));
  const enemyAdj = (s: 0 | 1, i: number, exclSealed = false) => adj(i).filter((j) => U(opp(s), j) && !(exclSealed && sealed[opp(s)][j]));

  const protectedSlots: [Set<number>, Set<number>] = [new Set(), new Set()];
  const restricted: [Set<number>, Set<number>] = [new Set(), new Set()];
  // Đợt 29 — Bạch Vô Thường: thẻ đối diện không nhận chiến lực cộng từ mọi kỹ năng thức thần (của chính nó lẫn đồng minh).
  const noGain: [Set<number>, Set<number>] = [new Set(), new Set()];
  const protections: SResult['protections'] = [];
  const cleanses: SResult['cleanses'] = [];
  const cleansed = new Set<string>();
  const add = (s: 0 | 1, srcSlot: number, ts: 0 | 1, tSlot: number, amount: number, kind: ModKind, label?: string) => {
    const u = U(s, srcSlot)!;
    mods.push({ side: s, srcSlot, targetSide: ts, targetSlot: tSlot, defId: u.defId, effectKey: u.key, amount, kind, label: label ?? u.key });
  };

  // 2) PROTECT_AND_RESTRICT
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u) continue;
      if (u.key === 'freeze_support' && U(opp(s), i)) restricted[opp(s)].add(i);
      if (u.key === 'weaken_lock_2' && U(opp(s), i)) noGain[opp(s)].add(i);
      // Đợt 12: Nhất Mục Liên / Hoa Điểu Quyển đổi sang kỹ năng bản đồ -> hiện không còn thẻ bảo hộ trong trận
      // (giữ cơ chế protectedSlots cho bảo hộ sau này).
    }

  // Đợt 37 — Yên Yên La: thẻ bị đổi chỗ không thuộc hệ miễn -foeSwapWeaken. Đổi chỗ xảy ra trước phong ấn nên phần trừ này cũng không bị phong ấn chặn.
  for (const s of [0, 1] as const) {
    const w = sides[s].swapped;
    if (!w || !U(s, w.srcSlot) || !RULES.skills.foeSwapWeaken) continue;
    for (const t of w.targetSlots) {
      const e = U(opp(s), t);
      if (e && !e.elements.some((x) => (RULES.skills.foeSwapSafeElements as string[]).includes(x))) add(s, w.srcSlot, opp(s), t, -RULES.skills.foeSwapWeaken, 'ENEMY_DEBUFF', 'Đổi chỗ');
    }
  }

  // 3) BASE_MODIFIERS
  const battleDice: SResult['battleDice'] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u) continue;
      const o = U(opp(s), i);
      const role = sides[s].role;
      const self = (n: number) => add(s, i, s, i, n, 'SELF');
      const ally = (j: number, n: number) => add(s, i, s, j, n, 'ALLY_BUFF');
      const hit = (j: number, n: number) => add(s, i, opp(s), j, n, 'ENEMY_DEBUFF');
      switch (u.key) {
        case 'ambush_stronger': if (o && o.base > u.base) self(2); break;
        case 'dominate_weaker': if (o && o.base < u.base) self(2); break;
        case 'ambush_stronger_3': if (o && o.base > u.base) self(3); break;
        case 'weaken_lock_2': if (o) hit(i, -2); break;
        case 'weaken_all_1': for (let j = 0; j < 3; j++) if (U(opp(s), j)) hit(j, -1); break;
        case 'weaken_two_1': {
          if (o) hit(i, -1);
          const t = pick(enemyAdj(s, i), sides[s].targets[u.cardId]);
          if (t !== null) hit(t, -1);
          break;
        }
        case 'weaken_revive_reserve': {
          if (!o) break;
          hit(i, -1);
          // Truyền 1 chiến lực sang đồng minh yếu nhất (base thấp nhất, hòa thì slot nhỏ).
          const allies = [0, 1, 2].filter((j) => j !== i && U(s, j));
          if (allies.length) ally(allies.sort((a, b) => U(s, a)!.base - U(s, b)!.base || a - b)[0], 1);
          break;
        }
        case 'weaken_income': if (o) hit(i, -2); break;
        case 'weaken_dice_minus': if (o) hit(i, -2); break;
        case 'seal_weaken_adjacent_2': {
          if (o) {
            const t = pick(enemyAdj(s, i, true), sides[s].targets[u.cardId]);
            if (t !== null) hit(t, -2);
          }
          break;
        }
        case 'guard_ally_2': {
          if (role !== 'DEFEND' || guardOff(u.key)) break;
          const t = pick(allyAdj(s, i), sides[s].targets[u.cardId]);
          if (t !== null) ally(t, 2);
          break;
        }
        case 'boost_ally_2': {
          const t = pick(allyAdj(s, i), sides[s].targets[u.cardId]);
          if (t !== null) ally(t, 2);
          break;
        }
        case 'middle_link_1': if (i === 1) for (const j of allyAdj(s, i)) ally(j, 1); break;
        case 'middle_boost_2': if (i === 1) for (const j of allyAdj(s, i)) ally(j, 2); break;
        case 'light_link': {
          const quang = [0, 1, 2].filter((j) => j !== i && U(s, j) && U(s, j)!.elements.includes('Quang'));
          for (const j of quang) ally(j, 1);
          if (quang.length) self(Math.min(2, quang.length));
          break;
        }
        case 'river_domain': if (info.regionId === 'song-hoang-xuyen') self(3); break;
        case 'guard_self_2': if (role === 'DEFEND' && !guardOff(u.key)) self(2); break;
        case 'guard_self_3': if (role === 'DEFEND' && !guardOff(u.key)) self(3); break;
        case 'step_coin_chance': if (role === 'DEFEND' && !guardOff(u.key)) self(2); break;
        case 'guard_seal': if (role === 'DEFEND' && !guardOff(u.key)) self(2); break;
        case 'attack_upgrade': if (role === 'ATTACK') self(2); break;
        // Cổ Độc Sư (đợt 29, Toàn): mọi thức thần hệ Mộc bên đối phương -woodWeakenAmount.
        case 'weaken_wood_2': for (let j = 0; j < 3; j++) if (U(opp(s), j)?.elements.includes('Mộc')) hit(j, -RULES.skills.woodWeakenAmount); break;
        // Đợt 13: Hà Đồng — +1 mỗi thức thần hệ Thủy bên đối phương có mặt, tối đa waterFoeGrowthMax.
        case 'water_foe_growth': {
          const n = [0, 1, 2].filter((j) => U(opp(s), j)?.elements.includes('Thủy')).length;
          if (n) self(Math.min(RULES.skills.waterFoeGrowthMax, n));
          break;
        }
        // Đợt 14 (Toàn): Yêu Hồ — tung liên tiếp foxChainChance, mỗi lần thành công +1, dừng khi trượt hoặc base+tích lũy+cộng đạt foxChainMaxPower.
        case 'fox_chain_7': {
          if (!info.rand) break;
          const cap = Math.max(0, RULES.skills.foxChainMaxPower - u.base - u.runtime);
          let n = 0;
          while (n < cap && info.rand() < RULES.skills.foxChainChance) n++;
          if (n) self(n);
          break;
        }
        // Đợt 14: Vạn Niên Trúc — chỉ khi trấn thủ (phòng thủ lãnh địa): bambooGuardChance + bambooWoodBonusChance mỗi thẻ hệ Mộc KHÁC có mặt (cả hai phe).
        case 'guard_wood_chance_3': {
          if (role !== 'DEFEND' || guardOff(u.key) || !info.rand) break;
          let wood = 0;
          for (const t of [0, 1] as const) for (let j = 0; j < 3; j++) if (!(t === s && j === i) && U(t, j)?.elements.includes('Mộc')) wood++;
          if (info.rand() < Math.min(1, RULES.skills.bambooGuardChance + wood * RULES.skills.bambooWoodBonusChance)) self(RULES.skills.bambooBoost);
          break;
        }
        // Đợt 14: Hải Phường Chủ — giao tranh với Yêu quái/Boss.
        case 'pve_boost_2': if (role === 'PVE') self(RULES.skills.pveBoost); break;
        // Đợt 14: Hấp Huyết Cơ — PvP (gặp mặt, EVT18, tranh lãnh địa): chủ phe ít linh thạch hơn đối thủ.
        case 'poor_pvp_3': {
          const mine = sides[s].coins;
          const theirs = sides[opp(s)].coins;
          if (role !== 'PVE' && mine !== undefined && theirs !== undefined && mine < theirs) self(RULES.skills.poorPvpBoost);
          break;
        }
        // Đợt 14: Khiêu Ca — đủ điểm tích thì trận này +songBoost (điểm bị dùng hết sau trận, xem mapskills.consumeSong).
        case 'pve_loss_song_3': if ((u.charge ?? 0) >= RULES.skills.songChargeNeed) self(RULES.skills.songBoost); break;
        // Đợt 37 (Toàn): Bất Tương Hồ Thiền — đầu trận lắc 1 xúc xắc (RNG server), ra battleDiceFaces thì mọi đối thủ -battleDiceWeaken.
        case 'battle_dice_weaken_3': {
          if (!info.rand) break;
          const face = 1 + Math.min(RULES.board.diceSides - 1, Math.floor(info.rand() * RULES.board.diceSides));
          const hits = RULES.skills.battleDiceFaces.includes(face);
          battleDice.push({ side: s, srcSlot: i, face, hit: hits });
          if (hits) for (let j = 0; j < 3; j++) if (U(opp(s), j)) hit(j, -RULES.skills.battleDiceWeaken);
          break;
        }
        // Đợt 37: Truy Nguyệt Thần — đã gieo ra 1/6 -> trận này +diceFaceBoost (dùng hết sau trận).
        case 'dice_face_coins': if (u.primed) self(RULES.skills.diceFaceBoost); break;
        // Đợt 23: Hoa Điểu Quyển — đã đi qua Suối Linh Tuyền -> trận này +springPassBoost (dùng hết sau trận).
        case 'spring_pass_boost_2': if (u.primed) self(RULES.skills.springPassBoost); break;
        default: break;
      }
    }
  for (const s of [0, 1] as const) for (const e of sides[s].extra ?? []) mods.push({ side: s, srcSlot: e.slot, targetSide: s, targetSlot: e.slot, defId: '', effectKey: 'EVENT', amount: e.amount, kind: 'EXTRA', label: e.label });

  // Một stage: cùng definitionId + effectKey + target chỉ áp dụng một lần (nhiều bản sao không cộng lặp).
  const dedupe = () => {
    const seen = new Set<string>();
    for (const m of mods) {
      if (m.blocked || !m.defId) continue;
      const k = `${m.side}|${m.defId}|${m.effectKey}|${m.kind}|${m.targetSide}|${m.targetSlot}`;
      if (seen.has(k)) m.blocked = 'Trùng hiệu ứng cùng tên';
      else seen.add(k);
    }
  };
  dedupe();

  // Bảo hộ + hạn chế support.
  const restrict = () => {
    for (const m of mods) {
      if (m.blocked) continue;
      if (m.kind === 'ENEMY_DEBUFF' && m.amount < 0 && protectedSlots[m.targetSide].has(m.targetSlot)) m.blocked = 'Được bảo hộ';
      if ((m.kind === 'ALLY_BUFF' || m.kind === 'TRIGGER') && m.amount > 0 && m.srcSlot !== m.targetSlot && restricted[m.targetSide].has(m.targetSlot)) m.blocked = 'Tuyết Nữ chặn hỗ trợ';
      if (!m.blocked && m.kind !== 'EXTRA' && m.amount > 0 && noGain[m.targetSide].has(m.targetSlot)) m.blocked = 'Bạch Vô Thường chặn tăng chiến lực';
    }
  };
  restrict();

  // 4) CLEANSE (Vũ Nữ, đợt 12): xóa MỌI modifier âm từ kỹ năng đối phương trên bản thân và 1 đồng minh ngẫu nhiên có mặt.
  const rand = info.rand ?? (() => 0);
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'cleanse_self_ally') continue;
      const others = [0, 1, 2].filter((j) => j !== i && U(s, j));
      const targets = [i, ...(others.length ? [others[Math.min(others.length - 1, Math.floor(rand() * others.length))]] : [])];
      for (const t of targets) {
        cleanses.push({ side: s, srcSlot: i, targetSlot: t });
        for (const m of mods)
          if (m.targetSide === s && m.targetSlot === t && m.kind === 'ENEMY_DEBUFF' && m.amount < 0 && !m.blocked) {
            m.blocked = 'Vũ Nữ giải trừ';
            cleansed.add(`${s}|${i}`);
          }
      }
    }

  // Tổng tạm.
  const region: [number[], number[]] = [[0, 0, 0], [0, 0, 0]];
  for (const s of [0, 1] as const) for (let i = 0; i < 3; i++) {
    const u = U(s, i);
    if (u && info.regionElement && u.elements.includes(info.regionElement)) region[s][i] = 2;
  }
  const totals = (): [number[], number[]] => {
    const r: [number[], number[]] = [[0, 0, 0], [0, 0, 0]];
    for (const s of [0, 1] as const) for (let i = 0; i < 3; i++) {
      const u = U(s, i);
      if (!u) continue;
      let v = u.base + u.runtime + region[s][i];
      for (const m of mods) if (m.targetSide === s && m.targetSlot === i && !m.blocked) v += m.amount;
      r[s][i] = Math.max(0, v);
    }
    return r;
  };

  // 5) PRELIMINARY: Tỳ Mộc một lần.
  const snap = totals();
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'overflow_support' || !U(opp(s), i)) continue;
      if (snap[s][i] - snap[opp(s)][i] >= 3) for (const j of allyAdj(s, i)) add(s, i, s, j, 1, 'TRIGGER');
    }
  dedupe();
  restrict();

  // 6) ANTI_BUFF (Trậm): trừ tối đa 3 điểm cộng từ kỹ năng cường hóa của đồng minh khác trên đối diện.
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'anti_buff_3') continue;
      const t = opp(s);
      if (!U(t, i)) continue;
      const sum = mods.filter((m) => m.targetSide === t && m.targetSlot === i && !m.blocked && m.amount > 0 && (m.kind === 'ALLY_BUFF' || m.kind === 'TRIGGER') && m.srcSlot !== i).reduce((a, m) => a + m.amount, 0);
      const r = Math.min(3, sum);
      if (r > 0) add(s, i, t, i, -r, 'ANTI');
    }

  // 7) Đợt 9 — "kích hoạt kỹ năng" = kỹ năng trong trận đã tạo hiệu ứng thật ở các bước trên:
  // phát phong ấn, cho bảo hộ, chặn hỗ trợ (Tuyết Nữ), giải trừ được 1 debuff, hoặc có modifier không bị chặn.
  // Kỹ năng bản đồ/kinh tế/hậu chiến không tính.
  const fired = (s: 0 | 1, i: number): boolean => {
    const u = U(s, i);
    if (!u || !u.key || locked(s, i)) return false;
    const o = opp(s);
    if (SEALERS.has(u.key) && !(u.key === 'guard_seal' && sides[s].role !== 'DEFEND') && U(o, i) && sealed[o][i]) return true;
    if (u.key === DREAM_KEY && nullified.some((x) => x.side === s && x.srcSlot === i)) return true;
    if (sealed[s][i]) return false;
    if (protections.some((x) => x.side === s && x.srcSlot === i)) return true;
    if (u.key === 'freeze_support' && U(o, i)) return true;
    if (cleansed.has(`${s}|${i}`)) return true;
    return mods.some((m) => m.side === s && m.srcSlot === i && m.defId && m.kind !== 'EXTRA' && !m.blocked);
  };
  // 7a) Cô Hoạch Điểu: +1 mỗi đồng minh khác đã kích hoạt kỹ năng, tối đa +3.
  const growth: { s: 0 | 1; i: number; n: number }[] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'ally_skill_growth') continue;
      const n = Math.min(RULES.skills.allySkillGrowthMax, [0, 1, 2].filter((j) => j !== i && fired(s, j)).length + (sides[s].extraAllyActivations ?? 0));
      if (n) growth.push({ s, i, n });
    }
  for (const g of growth) add(g.s, g.i, g.s, g.i, g.n, 'SELF');
  // 7b) Phán Quan: vị trí đối phương đã chọn trước khi lật (mặc định: đối diện); nếu thẻ đó kích hoạt kỹ năng -> -3.
  const judged: { s: 0 | 1; i: number; t: number }[] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'judge_skill_user_3') continue;
      const want = sides[s].targets[u.cardId];
      const t = want !== undefined && Number.isInteger(want) && want >= 0 && want <= 2 ? want : i;
      if (U(opp(s), t) && fired(opp(s), t)) judged.push({ s, i, t });
    }
  for (const j of judged) add(j.s, j.i, opp(j.s), j.t, -RULES.skills.judgePenalty, 'ENEMY_DEBUFF');
  dedupe();
  restrict();

  // 8) Đợt 13 — Hồ Điệp Tinh: mỗi đồng minh khác đã kích hoạt kỹ năng có RULES.skills.allyRetriggerChance (RNG server)
  // tái kích hoạt mọi modifier cộng/trừ chiến lực của đồng minh đó thêm 1 lần. Không tái kích hoạt phong ấn, giải trừ,
  // hồi sinh, Thiên Chiếu hòa->thắng (không phải số). Nhiều bản cùng phe chỉ tính 1. Không có RNG -> không kích hoạt.
  const ECHO_KINDS = new Set<ModKind>(['SELF', 'ALLY_BUFF', 'TRIGGER', 'ENEMY_DEBUFF', 'ANTI']);
  for (const s of [0, 1] as const) {
    const bi = [0, 1, 2].find((i) => live(s, i)?.key === 'ally_retrigger_40');
    if (bi === undefined) continue;
    const bu = U(s, bi)!;
    for (let j = 0; j < 3; j++) {
      if (j === bi || !U(s, j) || !fired(s, j)) continue;
      const src = mods.filter((m) => m.side === s && m.srcSlot === j && m.defId && !m.blocked && !m.echo && m.amount !== 0 && ECHO_KINDS.has(m.kind));
      if (!src.length || !info.rand || info.rand() >= RULES.skills.allyRetriggerChance) continue;
      const who = CARD_BY_ID.get(U(s, j)!.defId)?.displayName ?? U(s, j)!.defId;
      for (const m of src)
        mods.push({ side: s, srcSlot: bi, targetSide: m.targetSide, targetSlot: m.targetSlot, defId: bu.defId, effectKey: bu.key, amount: m.amount, kind: m.targetSide === s ? 'ALLY_BUFF' : 'ENEMY_DEBUFF', label: `Tái kích hoạt ${who}`, echo: true });
    }
  }
  restrict();

  // Debuff từ kỹ năng đối phương đang có hiệu lực trên (s, i).
  const debuffsOn = (s: 0 | 1, i: number) => mods.filter((m) => m.targetSide === s && m.targetSlot === i && m.side === opp(s) && !m.blocked && m.amount < 0 && (m.kind === 'ENEMY_DEBUFF' || m.kind === 'ANTI'));

  // 9) Đợt 13 — Độc Nhãn Tiểu Tăng: bản thân bị kỹ năng đối phương giảm X (snapshot trước bước này, không phản đòn dây chuyền)
  // thì mọi thức thần đối phương có mặt bị -X (X tối đa RULES.skills.mirrorDebuffMax). Nhiều bản cùng phe không cộng.
  const mirrors: { s: 0 | 1; i: number; x: number }[] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || u.key !== 'mirror_debuff') continue;
      const x = Math.min(RULES.skills.mirrorDebuffMax, -debuffsOn(s, i).reduce((a, m) => a + m.amount, 0));
      if (x > 0) mirrors.push({ s, i, x });
    }
  const mirrored = new Set<string>();
  for (const m of mirrors)
    for (let j = 0; j < 3; j++) {
      if (!U(opp(m.s), j) || mirrored.has(`${m.s}|${j}`)) continue;
      mirrored.add(`${m.s}|${j}`);
      add(m.s, m.i, opp(m.s), j, -m.x, 'ENEMY_DEBUFF', 'Phản đòn');
    }
  restrict();

  // 10) Đợt 14b — POST_COMPARE: so sánh tạm sau mọi bước trên (cùng một snapshot, đồng thời hai phe, không lặp):
  // Ngọc Tảo Tiền thắng đối diện -> 1 đồng minh khác +phần chênh lệch +surplusBonus (đợt 37; bản thân giữ nguyên);
  // Lưỡng Diện Phật thắng cặp -> 2 đối thủ còn lại -dualityAmount; thua -> 2 đồng minh còn lại +dualityAmount.
  const cmp = totals();
  const margin = (s: 0 | 1, j: number) => (U(opp(s), j) ? cmp[s][j] - cmp[opp(s)][j] : Infinity);
  const late: { s: 0 | 1; i: number; ts: 0 | 1; t: number; n: number; kind: ModKind; label: string }[] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = live(s, i);
      if (!u || !U(opp(s), i)) continue;
      const d = cmp[s][i] - cmp[opp(s)][i];
      const others = [0, 1, 2].filter((j) => j !== i);
      if (u.key === 'surplus_transfer' && d > 0) {
        const allies = others.filter((j) => U(s, j));
        // Ưu tiên đồng minh đang KHÔNG thắng gần thắng nhất; nếu mọi đồng minh đang thắng thì đồng minh hiệu số thấp nhất (hòa thì slot nhỏ).
        const losing = allies.filter((j) => margin(s, j) <= 0).sort((a, b) => margin(s, b) - margin(s, a) || a - b);
        const t = losing[0] ?? allies.sort((a, b) => margin(s, a) - margin(s, b) || a - b)[0];
        if (t !== undefined) late.push({ s, i, ts: s, t, n: d + RULES.skills.surplusBonus, kind: 'ALLY_BUFF', label: 'Chuyển chiến lực chênh lệch' });
      }
      if (u.key === 'duality_2' && d !== 0) {
        const n = RULES.skills.dualityAmount;
        if (d > 0) for (const j of others) { if (U(opp(s), j)) late.push({ s, i, ts: opp(s), t: j, n: -n, kind: 'ENEMY_DEBUFF', label: 'Lưỡng Diện: thắng' }); }
        else for (const j of others) if (U(s, j)) late.push({ s, i, ts: s, t: j, n, kind: 'ALLY_BUFF', label: 'Lưỡng Diện: thua' });
      }
    }
  for (const l of late) add(l.s, l.i, l.ts, l.t, l.n, l.kind, l.label);
  restrict();

  return { mods, sealed, protectedSlots, restricted, region, finals: totals(), protections, cleanses, nullified, battleDice };
}

/** Thiên Chiếu (đợt 12): phe có Thiên Chiếu còn hiệu lực (không bị phong ấn) thì mọi vị trí hòa chiến lực tính thắng. */
export const DRAW_WIN_KEY = 'light_link';
export const hasDrawWin = (side: SSide, sealed: boolean[]) => [0, 1, 2].some((i) => side.units[i]?.key === DRAW_WIN_KEY && !sealed[i]);

/** RNG xác định cho resolver từ trạng thái RNG bí mật của server + muối (không làm lệch luồng RNG chính). */
export function saltedRand(rngState: number, salt: string): () => number {
  let h = rngState >>> 0;
  for (let k = 0; k < salt.length; k++) h = Math.imul(h ^ salt.charCodeAt(k), 0x9e3779b1) >>> 0;
  const r = new Rng(h);
  return () => r.next();
}

/** Nhật Hòa Phường (đợt 29): thua trận với tỉ số 1-2 thì không mất VP / cấp lãnh địa. */
export const CLOSE_LOSS_KEY = 'close_loss_keep';

/** Slot nào của `side` có đơn vị chưa bị phong ấn với effectKey đó. */
export const liveSlots = (side: SSide, sealed: boolean[], key: string) => [0, 1, 2].filter((i) => side.units[i]?.key === key && !sealed[i]);

/**
 * Đào Hoa Yêu (revive_ally): mỗi trận 1 lần, vị trí đồng minh đầu tiên bị thua được hồi sinh → tính hòa.
 * `lost[i]` = phía này thua ở slot i. Trả về slot được cứu hoặc -1.
 */
export function reviveFirstLoss(side: SSide, sealed: boolean[], lost: boolean[]): number {
  const revivers = [0, 1, 2].filter((j) => side.units[j]?.key === 'revive_ally' && !sealed[j]);
  if (!revivers.length) return -1;
  return [0, 1, 2].find((i) => lost[i] && side.units[i] && revivers.some((j) => j !== i)) ?? -1;
}
