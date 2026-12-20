import { RULES } from '@zomj/game-core';

/**
 * Đợt 9: luật "ra 1/6 được gieo thêm" làm lượt dài hơn ngẫu nhiên. Các test cũ được viết cho 1 lần gieo/lượt,
 * nên mặc định TẮT trong test (giống pacing); test của luật này (tests/unit/round9.test.ts) tự bật lại.
 */
RULES.board.maxBonusRollsPerTurn = 0;
