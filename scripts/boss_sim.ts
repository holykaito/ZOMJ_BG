/**
 * Mô phỏng cân bằng Boss (đợt 8): chạy trận Boss THẬT qua engine (kỹ năng, nội tại, ảo ảnh...) với bộ thẻ giả lập theo vòng.
 * Bộ thẻ: 3 R đầu trận + ~0,5 thẻ/vòng (triệu hồi/xuất phát/thương hội) theo trọng số độ hiếm của vòng đó.
 * Đội: 3 thẻ mạnh nhất xuất chiến (thứ tự ngẫu nhiên), thẻ hỗ trợ = thẻ dự bị mạnh nhất (nếu có).
 * Chạy: npx tsx scripts/boss_sim.ts [số trận mỗi giai đoạn=3000] [--no-support]
 */
import { BOSS_CONFIG, CARD_DEFINITIONS, RULES, Rng, applyAction, createGame, tierFor, type CardInstance, type GameState } from '@zomj/game-core';
import { rollSkip } from '../tests/unit/_roll';

const N = Number(process.argv[2] ?? 3000);
const noSupport = process.argv.includes('--no-support');
const CARDS_PER_ROUND = 0.5;
// Thử giá trị khác mà không sửa data: --boss=5,7,9 (chiến lực Boss chính EARLY,MID,LATE), --late-guards=1,1
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
if (arg('boss')) arg('boss')!.split(',').map(Number).forEach((v, i) => { BOSS_CONFIG.tiers[i].bossBasePower = v; });
if (arg('late-guards')) BOSS_CONFIG.tiers[2].guards = arg('late-guards')!.split(',').map(Number) as [number, number];
const byRarity = (r: string) => CARD_DEFINITIONS.filter((d) => d.rarity === r);

function rarityAt(rng: Rng, round: number): 'R' | 'SR' | 'SSR' {
  const b = (RULES as unknown as { rarityRoundBonus?: { startRound: number; maxRound: number; perRound: Record<string, number> } }).rarityRoundBonus;
  const w = { R: RULES.rarityWeights.R, SR: RULES.rarityWeights.SR, SSR: RULES.rarityWeights.SSR };
  if (b && round > b.startRound) {
    const k = Math.min(round, b.maxRound) - b.startRound;
    w.SR += (b.perRound.SR ?? 0) * k;
    w.SSR += (b.perRound.SSR ?? 0) * k;
  }
  let x = rng.int(Math.round(w.R + w.SR + w.SSR));
  if ((x -= w.R) < 0) return 'R';
  return x - w.SR < 0 ? 'SR' : 'SSR';
}

function deck(rng: Rng, round: number): string[] {
  const out = rng.sample(byRarity('R').map((d) => d.id), 3);
  const extra = Math.floor(CARDS_PER_ROUND * (round - 1) + rng.int(2));
  for (let k = 0; k < extra; k++) {
    const at = 1 + Math.floor(k / CARDS_PER_ROUND);
    const pool = byRarity(rarityAt(rng, at));
    out.push(pool[rng.int(pool.length)].id);
  }
  return out;
}

const pw = (id: string) => CARD_DEFINITIONS.find((d) => d.id === id)!.basePower;
type Agg = { n: number; W: number; L: number; D: number };
const agg = new Map<string, Agg>();
const bump = (k: string, o: 'WIN' | 'LOSS' | 'DRAW') => {
  const a = agg.get(k) ?? { n: 0, W: 0, L: 0, D: 0 };
  a.n++;
  a[o === 'WIN' ? 'W' : o === 'LOSS' ? 'L' : 'D']++;
  agg.set(k, a);
};

const rng = new Rng(20261220);
for (const [tierName, lo, hi] of [['EARLY', 1, 7], ['MID', 8, 15], ['LATE', 16, 20]] as const) {
  for (let t = 0; t < N; t++) {
    const round = lo + rng.int(hi - lo + 1);
    const s: GameState = createGame({ players: [{ id: 'a', name: 'A', seat: 0 }, { id: 'b', name: 'B', seat: 1 }], settings: { maxPlayers: 4, mode: 'casual', restEnabled: false, manualRegionIds: null }, seed: 1 + rng.int(1e9) });
    s.tableRound = round;
    const boss = s.bosses.find((b) => b.tileIndex === 7)!;
    boss.definitionId = BOSS_CONFIG.bosses[rng.int(BOSS_CONFIG.bosses.length)].id;
    const pid = s.turnOrder[s.currentTurnIndex];
    const p = s.players.find((x) => x.id === pid)!;
    const ids = deck(rng, round).sort((a, b) => pw(b) - pw(a));
    const tmpl = p.cards[0];
    const top = rng.shuffle([0, 1, 2]);
    p.cards = ids.map((def, i) => ({ ...tmpl, id: `${pid}-x${i}`, definitionId: def, assignment: i < 3 ? { kind: 'active', slot: top[i] } : { kind: 'reserve' } }) as CardInstance);
    p.position = (7 - new Rng(s.rngState).die(RULES.board.diceSides) + 28) % 28;
    const landed = rollSkip(s, pid);
    if (!landed.bossEncounter) continue;
    const me = landed.players.find((x) => x.id === pid)!;
    const order = [0, 1, 2].map((sl) => me.cards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === sl)?.id ?? null);
    const support = noSupport ? null : me.cards.filter((c) => c.assignment.kind === 'reserve').sort((a, b) => pw(b.definitionId) - pw(a.definitionId))[0]?.id ?? null;
    const w = applyAction(landed, pid, { type: 'bossFight', bossInstanceId: landed.bossEncounter.bossInstanceId, order, ...(support ? { support } : {}) });
    const r = w.lastBossBattle!;
    bump(tierName, r.overall);
    bump(`${tierName} ${r.bossDefinitionId}`, r.overall);
    bump(`${tierName} core`, r.slots[1].result === 'W' ? 'WIN' : r.slots[1].result === 'L' ? 'LOSS' : 'DRAW');
  }
}
const pct = (a: Agg, k: 'W' | 'L' | 'D') => `${Math.round((100 * a[k]) / a.n)}%`.padStart(4);
console.log(`Mô phỏng ${N} trận/giai đoạn ${noSupport ? '(KHÔNG thẻ hỗ trợ)' : '(có thẻ hỗ trợ)'} — tier: Boss ${BOSS_CONFIG.tiers.map((t) => `${t.id} ${t.bossBasePower}`).join(', ')}`);
for (const [k, a] of [...agg.entries()].sort()) console.log(`${k.padEnd(14)} thắng ${pct(a, 'W')}  hòa ${pct(a, 'D')}  thua ${pct(a, 'L')}  (n=${a.n})`);
void tierFor;
