import { BOSS_BY_ID, BOSS_CONFIG, CARD_BY_ID, CARD_DEFINITIONS } from './config';
import type { BossDefinition, BossTier } from './schemas';
import type { Rng } from './rng';
import type { BattleTrace, TraceStep } from './trace';

/**
 * Hệ thống 7 Boss (BOSS_SYSTEM_7.md V0.3). Module thuần: tier, spawn, và pipeline 3v3 Boss.
 * Kỹ năng thức thần chưa có handler (M4) nên phía người chơi chỉ có BASE; các hook
 * `playerSkillEntries` / `lateEntries` / `eventEntries` cho phép M4/M2 cắm vào mà không đổi pipeline.
 */

export type BossTierId = BossTier['id'];
export type BossSlotIndex = 0 | 1 | 2;
export type BossStateName = 'AVAILABLE' | 'IN_BATTLE' | 'DEFEATED_WAIT';

export interface BossInstance {
  bossInstanceId: string;
  definitionId: string;
  tileIndex: number;
  spawnedAtRound: number;
  state: BossStateName;
  respawnAtRound?: number;
}

/** Dữ liệu private của một lần tiếp cận: BOSS04 giữ bí mật đến khi khóa đội hình. */
export interface BossEncounterState {
  encounterId: string;
  bossInstanceId: string;
  playerId: string;
  tableRound: number;
  tierId: BossTierId;
  /** CHỈ server: không đưa vào view. */
  hiddenMirage?: { slot: 0 | 2; amount: number };
}

/** Recap công khai sau trận (không chứa dữ liệu bí mật đang chờ). */
export interface BossBattleRecapPublic {
  battleId: string;
  bossInstanceId: string;
  bossDefinitionId: string;
  playerId: string;
  tableRound: number;
  tierId: BossTierId;
  slots: BossBattleResult['slots'];
  overall: BossBattleResult['overall'];
  frogSlot: number | null;
  blockedSupportSlot: number | null;
  extraSpiders: number[];
  mirage: { slot: 0 | 2; amount: number } | null;
  trace?: BattleTrace;
  reward: { coins: number; baseCoins: number; bonusCoins: number; fallbackCoins: number; vp: number; cardDefinitionId: string | null; cardRarity: string | null } | null;
  restCardId: string | null;
  /** Đợt 7b: linh thạch bị mất khi thua Boss (0 nếu không thua/không có tiền). */
  lossCoins?: number;
}

export interface BossUnitInfo {
  slot: BossSlotIndex;
  kind: 'CORE' | 'GUARD_GROUP';
  guardCount: number;
  basePower: number;
  /** Hộ vệ dùng thức thần độ hiếm theo độ khó (R/SR/SSR); chỉ có khi truyền seed. */
  guardCardId?: string;
}

/** Seed chọn thức thần hộ vệ: tất định theo (Boss, vòng) nên không đụng dòng RNG của trận. */
export interface GuardSeed {
  bossInstanceId: string;
  round: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Thức thần của hộ vệ ở slot 0/2: độ hiếm theo tier; hai bên khác nhau nếu pool đủ lớn. */
export function guardCardsFor(tier: BossTier, seed: GuardSeed): [string, string] {
  const rarity = BOSS_CONFIG.guardRarityByTier[tier.id];
  const pool = CARD_DEFINITIONS.filter((d) => d.rarity === rarity).map((d) => d.id).sort();
  const a = hash(`${seed.bossInstanceId}:${seed.round}:L`) % pool.length;
  let b = hash(`${seed.bossInstanceId}:${seed.round}:R`) % pool.length;
  if (b === a && pool.length > 1) b = (b + 1) % pool.length;
  return [pool[a], pool[b]];
}

export function tierFor(round: number): BossTier {
  const tiers = BOSS_CONFIG.tiers.slice().sort((a, b) => a.startRound - b.startRound);
  let t = tiers[0];
  for (const x of tiers) if (x.startRound <= round) t = x;
  return t;
}

/** Slot 0 = cánh trái, 1 = Boss chính, 2 = cánh phải. guardSlotBase = guardBase + (count-1)*extra. */
export function bossUnits(tier: BossTier, seed?: GuardSeed): BossUnitInfo[] {
  const cards = seed ? guardCardsFor(tier, seed) : null;
  const g = (count: number, i: 0 | 1) => (cards ? (CARD_DEFINITIONS.find((d) => d.id === cards[i])!.basePower) : tier.guardBasePower) + (count - 1) * BOSS_CONFIG.extraGuardPower;
  return [
    { slot: 0, kind: 'GUARD_GROUP', guardCount: tier.guards[0], basePower: g(tier.guards[0], 0), guardCardId: cards?.[0] },
    { slot: 1, kind: 'CORE', guardCount: 0, basePower: tier.bossBasePower },
    { slot: 2, kind: 'GUARD_GROUP', guardCount: tier.guards[1], basePower: g(tier.guards[1], 1), guardCardId: cards?.[1] },
  ];
}

/** Chọn k định nghĩa Boss khác nhau (không hoàn lại) từ pool đã loại `exclude`. */
export function pickBossDefinitions(rng: Rng, k: number, exclude: readonly string[] = []): string[] {
  const pool = BOSS_CONFIG.bosses.map((b) => b.id).filter((id) => !exclude.includes(id));
  if (pool.length < k) throw new Error('Pool Boss không đủ');
  return rng.sample(pool, k);
}

// ---------------------------------------------------------------------------
// Pipeline giao tranh
// ---------------------------------------------------------------------------

export type Stage = 'PROTECT_AND_RESTRICT' | 'BASE_MODIFIERS' | 'PRELIMINARY_TRIGGER' | 'FINAL';

export interface LedgerEntry {
  id: string;
  sourceSide: 'PLAYER' | 'BOSS';
  sourceKind: 'SKILL' | 'BOSS_TRAIT' | 'EVENT' | 'RUNTIME';
  /** BOSS_SKILL = debuff thường của Boss lên người chơi (bảo hộ/giải trừ được). */
  subtype?: 'BOSS_SKILL';
  sourceId: string;
  /** Slot nguồn (player: slot thẻ; boss: slot đơn vị). */
  sourceSlot: number;
  effectKey: string;
  targetSide: 'PLAYER' | 'BOSS';
  targetSlot: number;
  amount: number;
  stage: Stage;
  dedupeKey?: string;
  /** Lý do bị chặn (không tính vào điểm nhưng vẫn hiện trong recap). */
  blocked?: string;
}

export interface BossPlayerSlot {
  cardId: string;
  definitionId: string;
  basePower: number;
  runtimePowerBonus?: number;
}

export interface Snapshot {
  player: number[];
  boss: number[];
}

export interface BossBattleInput {
  tier: BossTier;
  /** Có seed thì hộ vệ dùng thức thần (độ hiếm theo tier). */
  guardSeed?: GuardSeed;
  bossDefinitionId: string;
  slots: [BossPlayerSlot | null, BossPlayerSlot | null, BossPlayerSlot | null];
  /** Đợt 8: thẻ hỗ trợ đứng cùng thẻ ở vị trí giữa (cộng chiến lực gốc, không kích hoạt kỹ năng, không bị nội tại Boss nhắm riêng). */
  support?: BossPlayerSlot | null;
  rng: Rng;
  mirage?: { slot: 0 | 2; amount: number } | null;
  eventEntries?: LedgerEntry[];
  /** EVT07: mọi vị trí thua (có thẻ) tính hòa. */
  lossDraw?: boolean;
  /** Slot người chơi có Đào Hoa Yêu còn hiệu lực (chưa bị phong ấn/ếch). */
  reviveSrc?: number[];
  /** Đợt 12: slot người chơi có Thiên Chiếu còn hiệu lực -> vị trí hòa chiến lực tính thắng (nguồn bị ếch thì không). */
  drawWinSrc?: number[];
  /** Modifier từ kỹ năng người chơi (M4). Boss lọc theo block/bảo hộ/ếch. */
  playerSkillEntries?: LedgerEntry[];
  /** Slot người chơi được bảo hộ khỏi debuff thường của Boss (vd. Nhất Mục Liên, M4). */
  protectedPlayerSlots?: number[];
  /** Bảo hộ có nguồn (M4): nguồn bị biến ếch thì không phát bảo hộ. Có thì dùng thay protectedPlayerSlots. */
  playerProtections?: { sourceSlot: number; targetSlot: number }[];
  /** Giải trừ (Vũ Nữ, đợt 12): xóa mọi debuff thường của Boss trên slot mục tiêu; nguồn bị ếch thì không. */
  playerCleanses?: { sourceSlot: number; targetSlot: number }[];
  /** Đợt 13: slot có Độc Nhãn Tiểu Tăng (bị debuff thường của Boss -X thì mọi đơn vị Boss -X, tối đa mirrorMax). */
  mirrorSrc?: number[];
  mirrorMax?: number;
  /** Hook preliminary (vd. Tỳ Mộc): nhận snapshot, trả modifier muộn. */
  lateEntries?: (snap: Snapshot) => LedgerEntry[];
}

export type SlotResult = 'W' | 'L' | 'T';
export type BossOverall = 'WIN' | 'LOSS' | 'DRAW';

export interface BossSlotRecap {
  slot: BossSlotIndex;
  playerCardId: string | null;
  playerDefinitionId: string | null;
  playerBase: number;
  /** Đợt 8: thẻ hỗ trợ (chỉ ở vị trí giữa = Boss chính); chiến lực gốc đã cộng vào playerFinal. */
  supportCardId?: string | null;
  supportDefinitionId?: string | null;
  supportBase?: number;
  bossKind: 'CORE' | 'GUARD_GROUP';
  bossGuardCount: number;
  bossGuardCardId?: string;
  bossBase: number;
  playerFinal: number;
  bossFinal: number;
  result: SlotResult;
  saved?: 'revive' | 'event';
  /** Đợt 12: hòa chiến lực được Thiên Chiếu tính thắng. */
  lightWin?: boolean;
  playerMods: { effectKey: string; amount: number; kind: string; blocked?: string }[];
  bossMods: { effectKey: string; amount: number; kind: string; blocked?: string }[];
}

export interface BossBattleResult {
  slots: BossSlotRecap[];
  playerWins: number;
  bossWins: number;
  overall: BossOverall;
  /** 0 / 50 / 100 — chỉ khác 0 khi WIN. */
  bonusCoins: number;
  frogSlot: number | null;
  blockedSupportSlot: number | null;
  extraSpiders: number[];
  mirage: { slot: 0 | 2; amount: number } | null;
  ledger: LedgerEntry[];
  trace: BattleTrace;
}

const present = (s: BossBattleInput['slots']) => s.map((x) => x !== null);

/** Mức cao nhất/thấp nhất theo basePower gốc; hòa chọn slot index thấp nhất. */
function extreme(slots: BossBattleInput['slots'], dir: 'max' | 'min'): number | null {
  let best: number | null = null;
  for (let i = 0; i < 3; i++) {
    const s = slots[i];
    if (!s) continue;
    if (best === null) best = i;
    else if (dir === 'max' ? s.basePower > slots[best]!.basePower : s.basePower < slots[best]!.basePower) best = i;
  }
  return best;
}

/** Đợt 23: điểm cộng hệ của 1 thẻ khi đánh Boss (0 nếu không thuộc hệ được ưu ái; trùng cả hai hệ vẫn chỉ 1 lần). */
export function favoredBonusOf(bossId: string, definitionId: string): number {
  const fav = BOSS_BY_ID.get(bossId)?.favoredElements ?? [];
  return CARD_BY_ID.get(definitionId)?.elements.some((e) => fav.includes(e)) ? BOSS_CONFIG.favoredBonus : 0;
}

export function resolveBossBattle(input: BossBattleInput): BossBattleResult {
  const def: BossDefinition = BOSS_BY_ID.get(input.bossDefinitionId)!;
  if (!def) throw new Error(`Boss không tồn tại: ${input.bossDefinitionId}`);
  const units = bossUnits(input.tier, input.guardSeed);
  const slots = input.slots;
  const isIn = present(slots);
  const ledger: LedgerEntry[] = [];
  let seq = 0;
  const add = (e: Omit<LedgerEntry, 'id'>) => {
    const full = { ...e, id: `L${seq++}` };
    ledger.push(full);
    return full;
  };
  const key = def.effectKey;
  const bossSrc = (effectKey: string, targetSide: 'PLAYER' | 'BOSS', targetSlot: number, amount: number, subtype?: 'BOSS_SKILL', stage: Stage = 'BASE_MODIFIERS', sourceSlot = 1) =>
    add({ sourceSide: 'BOSS', sourceKind: subtype ? 'SKILL' : 'BOSS_TRAIT', subtype, sourceId: def.id, sourceSlot, effectKey, targetSide, targetSlot, amount, stage });

  // 3. PRE_BATTLE_CONTROL: BOSS03 biến ếch TRƯỚC seal; RNG server, chỉ chọn thẻ có thật.
  let frogSlot: number | null = null;
  if (key === 'frog_transform') {
    const cand = [0, 1, 2].filter((i) => isIn[i]);
    if (cand.length) frogSlot = cand[input.rng.int(cand.length)];
  }

  // 5. PROTECT_AND_RESTRICT
  let blockSlot: number | null = null;
  if (key === 'smoke_suppress') blockSlot = extreme(slots, 'max');
  const chorus = key === 'chorus_protect';
  // frogSlot đã chọn ở trên (trước SEAL/bảo hộ): nguồn bị ếch không phát bảo hộ/giải trừ.
  const protectedSlots = new Set(
    input.playerProtections ? input.playerProtections.filter((x) => x.sourceSlot !== frogSlot).map((x) => x.targetSlot) : (input.protectedPlayerSlots ?? []),
  );

  // 6. BASE_MODIFIERS — nội tại Boss
  const P = (i: number) => slots[i]!;
  if (key === 'smoke_suppress') {
    for (let i = 0; i < 3; i++) if (isIn[i]) bossSrc(key, 'PLAYER', i, def.params.allPlayerPowerDelta as number, 'BOSS_SKILL');
  }
  if (key === 'venom_spawn') {
    const t = extreme(slots, 'min');
    if (t !== null) bossSrc(key, 'PLAYER', t, def.params.poisonPowerDelta as number, 'BOSS_SKILL');
  }
  if (key === 'frog_transform' && frogSlot !== null) bossSrc(key, 'PLAYER', frogSlot, (def.params.powerDelta as number) ?? 0, 'BOSS_SKILL');
  if (key === 'mirage_guard' && input.mirage) bossSrc(key, 'BOSS', input.mirage.slot, input.mirage.amount);
  if (key === 'quake_crush') {
    bossSrc(key, 'BOSS', 1, def.params.selfPowerBonus as number);
    const t = extreme(slots, 'max');
    if (t !== null) bossSrc(key, 'PLAYER', t, def.params.targetPowerDelta as number, 'BOSS_SKILL');
  }
  if (chorus) for (const g of [0, 2]) bossSrc(key, 'BOSS', g, def.params.guardPowerBonus as number);

  // Đợt 8: thẻ hỗ trợ cộng chiến lực gốc vào vị trí giữa (không phải kỹ năng: ếch/Tử Vụ/Thiên Âm không áp).
  const support = input.support && slots[1] ? input.support : null;
  if (support)
    add({ sourceSide: 'PLAYER', sourceKind: 'RUNTIME', sourceId: support.definitionId, sourceSlot: 1, effectKey: 'boss_support', targetSide: 'PLAYER', targetSlot: 1, amount: support.basePower + (support.runtimePowerBonus ?? 0), stage: 'BASE_MODIFIERS' });

  // Đợt 23: hệ được ưu ái theo Boss (+favoredBonus mỗi thẻ, gồm cả thẻ thứ hai đấu Boss chính). Hiệu ứng nền: không bị ếch/bảo hộ/Tử Vụ chặn.
  const favored = (definitionId: string) => favoredBonusOf(def.id, definitionId);
  [...slots.map((s, i) => ({ s, i })), { s: support, i: 1 }].forEach(({ s, i }) => {
    const n = s ? favored(s.definitionId) : 0;
    if (n) add({ sourceSide: 'PLAYER', sourceKind: 'RUNTIME', sourceId: s!.definitionId, sourceSlot: i, effectKey: s === support ? 'boss_element_support' : 'boss_element', targetSide: 'PLAYER', targetSlot: i, amount: n, stage: 'BASE_MODIFIERS' });
  });

  // Modifier người chơi/sự kiện: lọc theo ếch, block, bảo hộ guard.
  // Đợt 8 (bớt "vô hiệu hoàn toàn"): Tử Vụ chỉ giới hạn hỗ trợ lên lá mạnh nhất ở tối đa +maxAllyBuff (không chặn hết);
  // Hộ Hồn Linh Khúc: mỗi hộ vệ chỉ miễn debuff kỹ năng ĐẦU TIÊN nhắm vào nó.
  let smokeLeft = (def.params.maxAllyBuff as number | undefined) ?? 0;
  const chorusUsed = new Set<number>();
  const filterPlayerEntry = (e: LedgerEntry): LedgerEntry => {
    if (e.sourceSide === 'PLAYER' && e.sourceKind === 'SKILL') {
      if (frogSlot !== null && e.sourceSlot === frogSlot) e.blocked = 'Nguồn đang bị biến thành ếch';
      else if (e.targetSide === 'PLAYER' && e.amount > 0 && e.targetSlot !== e.sourceSlot && e.targetSlot === blockSlot) {
        if (smokeLeft <= 0) e.blocked = 'Không nhận thêm hỗ trợ (Tử Vụ)';
        else if (e.amount > smokeLeft) {
          e.amount = smokeLeft;
          smokeLeft = 0;
        } else smokeLeft -= e.amount;
      } else if (e.targetSide === 'BOSS' && e.amount < 0 && chorus && (e.targetSlot === 0 || e.targetSlot === 2) && !chorusUsed.has(e.targetSlot)) {
        chorusUsed.add(e.targetSlot);
        e.blocked = 'Hộ vệ miễn debuff đầu tiên (Hộ Hồn Linh Khúc)';
      }
    }
    return e;
  };
  for (const e of input.eventEntries ?? []) add({ ...e });
  for (const e of input.playerSkillEntries ?? []) filterPlayerEntry(add({ ...e }));

  // Bảo hộ người chơi chặn debuff thường của Boss (không chặn restriction/transform/trait dương).
  for (const e of ledger) if (e.subtype === 'BOSS_SKILL' && e.targetSide === 'PLAYER' && protectedSlots.has(e.targetSlot)) e.blocked = 'Được bảo hộ';

  // CLEANSE (đợt 12): Vũ Nữ xóa MỌI debuff thường (BOSS_SKILL) trên các vị trí mục tiêu (bản thân + 1 đồng minh ngẫu nhiên);
  // không xóa event/transform/trait.
  for (const c of input.playerCleanses ?? []) {
    if (c.sourceSlot === frogSlot || !slots[c.targetSlot]) continue;
    for (const e of ledger) if (e.subtype === 'BOSS_SKILL' && e.targetSide === 'PLAYER' && e.targetSlot === c.targetSlot && e.amount < 0 && !e.blocked) e.blocked = 'Vũ Nữ giải trừ';
  }

  // Đợt 13: Độc Nhãn Tiểu Tăng phản đòn debuff thường của Boss (không tính ếch).
  // Phản đòn là debuff kỹ năng của người chơi lên Boss: đi qua filterPlayerEntry (Hộ Hồn Linh Khúc vẫn miễn lần đầu).
  const bossDebuffsOn = (i: number) => ledger.filter((e) => e.subtype === 'BOSS_SKILL' && e.effectKey !== 'frog_transform' && e.targetSide === 'PLAYER' && e.targetSlot === i && e.amount < 0 && !e.blocked);
  const mirrorSrc = (input.mirrorSrc ?? []).filter((j) => j !== frogSlot && slots[j]);
  if (mirrorSrc.length) {
    const j = mirrorSrc[0];
    const x = Math.min(input.mirrorMax ?? 3, -bossDebuffsOn(j).reduce((a, e) => a + e.amount, 0));
    if (x > 0)
      for (let t = 0; t < 3; t++)
        filterPlayerEntry(add({ sourceSide: 'PLAYER', sourceKind: 'SKILL', sourceId: slots[j]!.definitionId, sourceSlot: j, effectKey: 'mirror_debuff', targetSide: 'BOSS', targetSlot: t, amount: -x, stage: 'BASE_MODIFIERS' }));
  }

  // BOSS07: mỗi modifier buff đồng minh hợp lệ (đếm lượt, không đếm điểm), cap theo slot.
  const echoCount = [0, 0, 0];
  const echoSeen = new Set<string>();
  const applyEcho = (from: LedgerEntry[]) => {
    if (key !== 'echo_support') return;
    const cap = def.params.maxPerBossSlot as number;
    const per = def.params.perAppliedAllySkillBuff as number;
    for (const e of from) {
      if (e.sourceSide !== 'PLAYER' || e.sourceKind !== 'SKILL' || e.targetSide !== 'PLAYER' || e.amount <= 0 || e.blocked) continue;
      if (e.sourceSlot === e.targetSlot) continue;
      const dk = e.dedupeKey ?? `${e.sourceId}|${e.effectKey}|${e.targetSlot}`;
      if (echoSeen.has(dk)) continue;
      echoSeen.add(dk);
      if (echoCount[e.targetSlot] >= cap) continue;
      echoCount[e.targetSlot] += per;
      add({ sourceSide: 'BOSS', sourceKind: 'BOSS_TRAIT', sourceId: def.id, sourceSlot: 1, effectKey: key, targetSide: 'BOSS', targetSlot: e.targetSlot, amount: per, stage: 'BASE_MODIFIERS' });
    }
  };
  applyEcho(ledger.slice());

  const totals = (): Snapshot => {
    const player = [0, 1, 2].map((i) => {
      const s = slots[i];
      if (!s) return 0;
      let v = s.basePower + (s.runtimePowerBonus ?? 0);
      let bossDelta = 0;
      for (const e of ledger) {
        if (e.targetSide !== 'PLAYER' || e.targetSlot !== i || e.blocked) continue;
        if (e.sourceSide === 'BOSS') bossDelta += e.amount;
        else v += e.amount;
      }
      // Đợt 8: nội tại Boss không đưa thẻ xuống dưới sàn (không "vô hiệu hoàn toàn"); thẻ vốn thấp hơn sàn giữ nguyên.
      const floor = Math.min(Math.max(0, v), BOSS_CONFIG.bossDebuffFloor ?? 0);
      return Math.max(0, bossDelta < 0 ? Math.max(v + bossDelta, floor) : v + bossDelta);
    });
    const boss = [0, 1, 2].map((i) => {
      let v = units[i].basePower;
      for (const e of ledger) if (e.targetSide === 'BOSS' && e.targetSlot === i && !e.blocked) v += e.amount;
      return Math.max(0, v);
    });
    return { player, boss };
  };

  // 7. PRELIMINARY_COMPARE: một snapshot duy nhất, không tính lại.
  const snap = totals();
  const spiders: number[] = [];
  if (key === 'venom_spawn') {
    const max = def.params.maxExtraSpiders as number;
    for (const g of [0, 2]) {
      if (spiders.length >= max) break;
      if (isIn[g] && snap.player[g] > snap.boss[g]) {
        spiders.push(g);
        bossSrc(key, 'BOSS', g, def.params.reinforcePerLosingGuard as number, undefined, 'PRELIMINARY_TRIGGER', g);
      }
    }
  }
  if (input.lateEntries) {
    const late = input.lateEntries({ player: snap.player.slice(), boss: snap.boss.slice() }).map((e) => filterPlayerEntry(add({ ...e, stage: 'PRELIMINARY_TRIGGER' })));
    // Bảo hộ/hạn chế áp cho entry muộn; echo chỉ đếm modifier mới.
    for (const e of late) if (e.subtype === 'BOSS_SKILL' && e.targetSide === 'PLAYER' && protectedSlots.has(e.targetSlot)) e.blocked = 'Được bảo hộ';
    applyEcho(late);
  }

  // 8. FINAL_COMPARE
  const fin = totals();
  const drawWin = (input.drawWinSrc ?? []).some((j) => j !== frogSlot);
  const recaps: BossSlotRecap[] = [0, 1, 2].map((i) => {
    const s = slots[i];
    const tie = !!s && fin.player[i] === fin.boss[i];
    const result: SlotResult = !s ? 'L' : fin.player[i] > fin.boss[i] ? 'W' : fin.player[i] < fin.boss[i] ? 'L' : drawWin ? 'W' : 'T';
    const mods = (side: 'PLAYER' | 'BOSS') =>
      ledger.filter((e) => e.targetSide === side && e.targetSlot === i).map((e) => ({ effectKey: e.effectKey, amount: e.amount, kind: e.subtype ?? e.sourceKind, blocked: e.blocked }));
    return {
      slot: i as BossSlotIndex,
      playerCardId: s?.cardId ?? null,
      playerDefinitionId: s?.definitionId ?? null,
      playerBase: s?.basePower ?? 0,
      ...(i === 1 && support ? { supportCardId: support.cardId, supportDefinitionId: support.definitionId, supportBase: support.basePower } : {}),
      bossKind: units[i].kind,
      bossGuardCount: units[i].guardCount,
      bossGuardCardId: units[i].guardCardId,
      bossBase: units[i].basePower,
      playerFinal: fin.player[i],
      bossFinal: fin.boss[i],
      result,
      ...(tie && drawWin ? { lightWin: true } : {}),
      playerMods: mods('PLAYER'),
      bossMods: mods('BOSS'),
    };
  });
  if (input.lossDraw)
    recaps.forEach((r) => { if (r.result === 'L' && r.playerCardId) { r.result = 'T'; r.saved = 'event'; } });
  // Đào Hoa Yêu: nguồn bị biến thành ếch không phát kỹ năng (BOSS_SYSTEM_7 §7, SHIKIGAMI_SKILLS #01).
  const revivers = (input.reviveSrc ?? []).filter((j) => j !== frogSlot);
  if (revivers.length) {
    const r = recaps.find((x) => x.result === 'L' && x.playerCardId && revivers.some((j) => j !== x.slot));
    if (r) { r.result = 'T'; r.saved = 'revive'; }
  }
  const playerWins = recaps.filter((r) => r.result === 'W').length;
  const bossWins = recaps.filter((r) => r.result === 'L').length;
  const overall = overallOf(recaps.map((r) => r.result));
  let bonusCoins = 0;
  if (overall === 'WIN') bonusCoins = bonusFor(recaps.map((r) => r.result));
  const stageOrder: Record<Stage, number> = { PROTECT_AND_RESTRICT: 0, BASE_MODIFIERS: 1, PRELIMINARY_TRIGGER: 2, FINAL: 3 };
  const steps: TraceStep[] = ledger
    .slice()
    .sort((a, b) => stageOrder[a.stage] - stageOrder[b.stage])
    .map((e) => {
      const fromBoss = e.sourceSide === 'BOSS';
      const isEvent = e.sourceKind === 'EVENT';
      if (e.effectKey === 'boss_support')
        return { stage: 'SUPPORT', side: 0, srcSlot: 1, defId: e.sourceId, effectKey: e.effectKey, label: 'Thẻ thứ hai đấu Boss', amount: e.amount, targetSide: 0, targetSlot: 1 } as TraceStep;
      if (e.effectKey === 'boss_element' || e.effectKey === 'boss_element_support')
        return { stage: 'REGION', side: 0, srcSlot: null, defId: e.sourceId, effectKey: e.effectKey, label: 'Hệ khắc Boss', amount: e.amount, targetSide: 0, targetSlot: e.targetSlot } as TraceStep;
      return {
        stage: isEvent ? 'EVENT' : fromBoss ? 'BOSS' : e.stage === 'PRELIMINARY_TRIGGER' ? 'LATE' : 'SKILL',
        side: fromBoss ? 1 : 0,
        srcSlot: isEvent ? null : e.sourceSlot,
        defId: fromBoss || isEvent ? '' : e.sourceId,
        bossId: fromBoss ? e.sourceId : undefined,
        effectKey: e.effectKey,
        label: e.effectKey,
        amount: e.amount,
        targetSide: e.targetSide === 'PLAYER' ? 0 : 1,
        targetSlot: e.targetSlot,
        blocked: e.blocked,
      } as TraceStep;
    });
  const trace: BattleTrace = {
    base: [[0, 1, 2].map((i) => (slots[i] ? slots[i]!.basePower + (slots[i]!.runtimePowerBonus ?? 0) : 0)), units.map((u) => u.basePower)],
    steps,
    finals: [fin.player.slice(), fin.boss.slice()],
  };
  return { slots: recaps, playerWins, bossWins, overall, bonusCoins, frogSlot, blockedSupportSlot: blockSlot, extraSpiders: spiders, mirage: input.mirage ?? null, ledger, trace };
}

/** Đợt 6: thắng khi thắng nhiều vị trí hơn thua; ngược lại thua; bằng nhau hòa. */
export function overallOf(res: readonly SlotResult[]): BossOverall {
  // Đợt 6: thắng nhiều vị trí hơn thua là thắng (giống Yêu quái/PvP).
  const w = res.filter((r) => r === 'W').length;
  const l = res.filter((r) => r === 'L').length;
  return w > l ? 'WIN' : l > w ? 'LOSS' : 'DRAW';
}

/** Thưởng thêm theo kết quả CUỐI (không cộng dồn): core W + đúng 1 guard W = 50; thắng cả 3 = 100. */
export function bonusFor(res: SlotResult[] | readonly SlotResult[]): number {
  const guardWins = [res[0], res[2]].filter((r) => r === 'W').length;
  if (res[1] === 'W' && guardWins === 2) return BOSS_CONFIG.bonusSweep;
  if (res[1] === 'W' && guardWins === 1) return BOSS_CONFIG.bonusCorePlusOneGuard;
  return 0;
}
