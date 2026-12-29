import { RULES } from './config';
import type { Region, Rules } from './schemas';
import type { Rng } from './rng';
import type { Tile, TileType } from './types';

const ST = RULES.specialTiles;

/** Nhãn ngắn + icon cho từng loại ô (UI). */
export const TILE_META: Record<TileType, { label: string; icon: string; description: string }> = {
  start: { label: 'Xuất phát', icon: '⛩️', description: `Đi qua hoặc dừng tại đây nhận +${RULES.starting.passStartReward} linh thạch (+${RULES.starting.passStartRoundBonus} mỗi vòng bàn, tối đa thêm ${RULES.starting.passStartMaxBonus}) và 1 thức thần ngẫu nhiên.` },
  summon: { label: 'Triệu hồi', icon: '🔮', description: 'Dừng tại đây triệu hồi miễn phí 1 thức thần.' },
  event: { label: 'Sự kiện', icon: '📜', description: 'Rút 1 lá sự kiện từ chồng bài.' },
  territory: { label: 'Lãnh địa', icon: '🏯', description: 'Mua lãnh địa trống. Về lãnh địa của mình nhận linh thạch. Vào lãnh địa đối thủ: tự nộp phí rồi giao tranh.' },
  monster: { label: 'Yêu quái', icon: '👹', description: 'Giao tranh với 3 thức thần ngẫu nhiên (chiến lực ẩn) để nhận linh thạch, mỗi vòng thưởng nhiều hơn một chút (có thể từ chối).' },
  merchant: { label: 'Thương hội', icon: '🏮', description: `Mua tối đa ${RULES.merchant.maxPurchasesPerVisit} thẻ từ ${RULES.merchant.offerCount} thẻ chào bán; bán thẻ dự bị lấy nửa giá.` },
  boss: { label: 'Boss', icon: '🎭', description: 'Bắt buộc giao tranh với Boss; mọi người chơi khác cũng bị ép đánh cùng lúc. Thắng nhận linh thạch, VP và thẻ SR; thua mất một ít linh thạch.' },
  teleport: { label: 'Dịch chuyển', icon: '🌀', description: 'Dịch chuyển tới 1 trong 4 lãnh địa hoặc bỏ qua.' },
  fusion: { label: 'Điện Dung Hợp', icon: '🔥', description: `Ghép ${ST.fusion.inputCount.R} thức thần R thành 1 SR, hoặc ${ST.fusion.inputCount.SR} SR thành 1 SSR ngẫu nhiên (thẻ dự bị/xuất chiến). Có thể bỏ qua.` },
  vault: { label: 'Linh Khố', icon: '🏦', description: `Gửi ${ST.vault.amounts.join('/')} linh thạch vào kho; sau ${ST.vault.roundsToMature} vòng bàn nhận lại gốc + ${Math.round(ST.vault.interestRate * 100)}% lợi tức. Tối đa ${ST.vault.maxActiveDeposits} khoản cùng lúc.` },
  shrine: { label: 'Thần Xã', icon: '⛩️', description: 'Thần ban phúc ngẫu nhiên: linh thạch, 1 thức thần, hoặc cường hóa trận giao tranh kế tiếp (+1 chiến lực mỗi thẻ).' },
  spring: { label: 'Suối Linh Tuyền', icon: '💧', description: 'Làm mới hồi chiêu kỹ năng của mọi thức thần và xóa các hiệu ứng sự kiện bất lợi của bản thân.' },
  arena: { label: 'Đấu Linh Đài', icon: '⚔️', description: `Chọn 1 đối thủ ở bất kỳ đâu và ép họ giao tranh ngay, không được từ chối. Thắng: lấy tối đa ${RULES.combat.pvpDirectReward} linh thạch của đối thủ và +${RULES.gameEnd.pvpWinVP} VP. Có thể bỏ qua.` },
  rift: { label: 'Khe Nứt Thời Không', icon: '🕳️', description: `Bị kẹt cho tới khi gieo ra ${ST.rift.escapeFaces.join(' hoặc ')}, hoặc trả ${ST.rift.escapeCost} linh thạch để thoát trước khi gieo. Kẹt ${ST.rift.maxStuckTurns} lượt thì được thả.` },
};

/** Board 28 ô từ rules.json; kiểm tra tính hợp lệ. */
export function buildBoard(rules: Rules = RULES): Tile[] {
  const tiles = rules.board.tiles
    .slice()
    .sort((a, b) => a.index - b.index)
    .map((t) => (t.regionSlot === undefined ? { index: t.index, type: t.type } : { index: t.index, type: t.type, regionSlot: t.regionSlot }));
  validateBoard(tiles, rules);
  return tiles;
}

export function validateBoard(tiles: Tile[], rules: Rules = RULES): void {
  if (tiles.length !== rules.board.tileCount) throw new Error(`Board phải có ${rules.board.tileCount} ô, nhận ${tiles.length}`);
  tiles.forEach((t, i) => {
    if (t.index !== i) throw new Error(`Index ô không liên tục tại ${i}`);
  });
  if (tiles[0].type !== 'start') throw new Error('Ô 0 phải là Xuất phát');
  const territories = tiles.filter((t) => t.type === 'territory');
  if (territories.length !== rules.board.regionsPerGame) throw new Error('Số ô lãnh địa phải bằng regionsPerGame');
  const slots = territories.map((t) => t.regionSlot).sort();
  slots.forEach((s, i) => {
    if (s !== i) throw new Error('regionSlot của lãnh địa phải là 0..n-1, mỗi slot đúng 1 ô');
  });
  if (tiles.filter((t) => t.type === 'start').length !== 1) throw new Error('Chỉ có 1 ô Xuất phát');
  if (tiles.filter((t) => t.type === 'teleport').length !== 1) throw new Error('Chỉ giữ đúng 1 ô Dịch chuyển');
}

/**
 * Chọn vùng cho trận: không hoàn lại, vị trí 0..3 ngẫu nhiên.
 * Nếu host chọn thủ công thì kiểm tra hợp lệ và giữ thứ tự host chọn.
 */
export function pickRegions(rng: Rng, regions: readonly Region[], count: number, manualIds: string[] | null = null): string[] {
  if (manualIds) {
    const ids = new Set(regions.map((r) => r.id));
    if (manualIds.length !== count) throw new Error(`Cần chọn đúng ${count} vùng`);
    if (new Set(manualIds).size !== count) throw new Error('Các vùng phải khác nhau');
    for (const id of manualIds) if (!ids.has(id)) throw new Error(`Vùng không tồn tại: ${id}`);
    return manualIds.slice();
  }
  return rng.sample(regions.map((r) => r.id), count);
}

export interface MoveResult {
  to: number;
  /** Số lần vượt/dừng START trên đường đi thường. */
  startPasses: number;
}

/**
 * Di chuyển theo chiều kim đồng hồ. Số bước tối thiểu 1 (clamp),
 * wrap 27 -> 0. Dừng đúng START hoặc đi ngang START đều tính 1 lần vượt.
 */
export function moveForward(from: number, steps: number, tileCount: number = RULES.board.tileCount): MoveResult {
  const s = Math.max(1, Math.floor(steps));
  const raw = from + s;
  return { to: raw % tileCount, startPasses: Math.floor(raw / tileCount) };
}
