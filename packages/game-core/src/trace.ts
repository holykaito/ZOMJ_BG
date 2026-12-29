import { CARD_BY_ID, CARD_DEFINITIONS } from './config';
import type { SMod, SResult, SSide } from './skills';

/**
 * Chuỗi xử lý trận (chỉ để hiển thị, KHÔNG ảnh hưởng kết quả): các bước theo thứ tự áp dụng,
 * client chạy từng giai đoạn, nháy thẻ nguồn và hiện pop-up. side 0 = người chơi/tấn công, 1 = đối thủ/Boss/Yêu quái.
 */
/** SUPPORT (đợt 8): thẻ hỗ trợ cộng chiến lực vào vị trí giữa trong trận Boss. */
export type TraceStage = 'SEAL' | 'REGION' | 'SUPPORT' | 'SKILL' | 'EVENT' | 'BOSS' | 'LATE';
export interface TraceStep {
  stage: TraceStage;
  /** Phía của nguồn (thẻ/Boss/sự kiện). */
  side: 0 | 1;
  /** Slot nguồn (null khi không có, ví dụ lãnh địa/sự kiện). */
  srcSlot: number | null;
  /** Định nghĩa thức thần nguồn ('' nếu không phải thẻ). */
  defId: string;
  /** Nguồn là Boss (id Boss) khi stage BOSS. */
  bossId?: string;
  effectKey: string;
  label: string;
  amount: number;
  targetSide: 0 | 1;
  targetSlot: number;
  /** Phong ấn: mục tiêu mất kỹ năng (amount = 0). */
  seal?: boolean;
  blocked?: string;
}
export interface BattleTrace {
  /** Chiến lực gốc theo [phía][slot] (trước mọi hiệu ứng). */
  base: [number[], number[]];
  steps: TraceStep[];
  finals: [number[], number[]];
}

const SEALERS = new Set(['seal_opposite', 'seal_weaken_adjacent_2', 'guard_seal']);

/** Đợt 23: các bước "bị khóa kỹ năng" do Bỉ Ngạn Hoa (người chơi đã giẫm dấu trước trận). */
export function lockSteps(side: SSide, s: 0 | 1): TraceStep[] {
  const defId = CARD_DEFINITIONS.find((d) => d.effectKey === 'mark_tile_vp')?.id ?? '';
  return [0, 1, 2]
    .filter((i) => side.locked?.[i] && side.units[i])
    .map((i) => ({ stage: 'SEAL', side: (1 - s) as 0 | 1, srcSlot: null, defId, effectKey: 'mark_tile_vp', label: 'Khóa kỹ năng', amount: 0, targetSide: s, targetSlot: i, seal: true }));
}

const stepOfMod = (m: SMod): TraceStep => ({
  stage: m.kind === 'EXTRA' ? 'EVENT' : 'SKILL',
  side: m.side,
  srcSlot: m.kind === 'EXTRA' ? null : m.srcSlot,
  defId: m.defId,
  effectKey: m.effectKey,
  label: m.label,
  amount: m.amount,
  targetSide: m.targetSide,
  targetSlot: m.targetSlot,
  blocked: m.blocked,
});

/** Dựng trace từ kết quả resolveSkills (PvP, Yêu quái; phía thứ hai có thể là Boss/Yêu quái không kỹ năng). */
export function traceFromSkills(sides: [SSide, SSide], res: SResult, regionLabel?: string | null): BattleTrace {
  const base: [number[], number[]] = [[0, 0, 0], [0, 0, 0]];
  const steps: TraceStep[] = [];
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = sides[s].units[i];
      if (u) base[s][i] = u.base;
    }
  for (const s of [0, 1] as const) steps.push(...lockSteps(sides[s], s));
  // 1) Phong ấn
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      const u = sides[s].units[i];
      if (!u || !SEALERS.has(u.key) || res.sealed[s][i]) continue;
      const target = sides[(1 - s) as 0 | 1].units[i];
      if (!target || !res.sealed[(1 - s) as 0 | 1][i]) continue;
      steps.push({ stage: 'SEAL', side: s, srcSlot: i, defId: u.defId, effectKey: u.key, label: 'Phong ấn', amount: 0, targetSide: (1 - s) as 0 | 1, targetSlot: i, seal: true });
    }
  // 1b) Đợt 14: Thực Mộng Mô vô hiệu hóa kỹ năng (hiển thị như phong ấn).
  for (const n of res.nullified ?? []) {
    const u = sides[n.side].units[n.srcSlot]!;
    steps.push({ stage: 'SEAL', side: n.side, srcSlot: n.srcSlot, defId: u.defId, effectKey: u.key, label: 'Vô hiệu hóa', amount: 0, targetSide: (1 - n.side) as 0 | 1, targetSlot: n.targetSlot, seal: true });
  }
  // 2) Hệ lãnh địa + tích lũy
  for (const s of [0, 1] as const)
    for (let i = 0; i < 3; i++) {
      if (res.region[s][i]) steps.push({ stage: 'REGION', side: s, srcSlot: null, defId: '', effectKey: 'REGION', label: regionLabel ?? 'Hệ lãnh địa', amount: res.region[s][i], targetSide: s, targetSlot: i });
      const u = sides[s].units[i];
      if (u && u.runtime) steps.push({ stage: 'REGION', side: s, srcSlot: i, defId: u.defId, effectKey: 'RUNTIME', label: 'Tích lũy', amount: u.runtime, targetSide: s, targetSlot: i });
    }
  // Đợt 37: Bất Tương Hồ Thiền lắc trượt -> vẫn hiện 1 bước (không cộng/trừ) để người chơi thấy kết quả.
  for (const d of res.battleDice ?? []) {
    if (d.hit) continue;
    const u = sides[d.side].units[d.srcSlot]!;
    steps.push({ stage: 'SKILL', side: d.side, srcSlot: d.srcSlot, defId: u.defId, effectKey: u.key, label: 'Xúc xắc', amount: 0, targetSide: d.side, targetSlot: d.srcSlot, blocked: `lắc ra ${d.face}, không kích hoạt` });
  }
  // 3) Kỹ năng / sự kiện theo thứ tự resolver
  for (const m of res.mods) steps.push(stepOfMod(m));
  return { base, steps, finals: [res.finals[0].slice(), res.finals[1].slice()] };
}

/** Tên hiển thị của nguồn (tiện cho log/test). */
export const traceSourceName = (st: TraceStep) => (st.defId ? CARD_BY_ID.get(st.defId)?.displayName ?? st.defId : st.label);
