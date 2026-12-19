import type { Element } from '@zomj/game-core';

export const assetUrl = (p: string | null | undefined) => (p ? (/^(https?:|data:|\/)/.test(p) ? p : `/${p}`) : '');

/** Icon riêng cho từng hệ (UI) — không dùng màu làm tín hiệu duy nhất. */
export const ELEMENT_ICON: Record<Element, string> = {
  'Bách Tướng': '🏯',
  Hỏa: '🔥',
  Phong: '🌪️',
  Thủy: '🌊',
  Mộc: '🌳',
  Thổ: '⛰️',
  Kim: '🪙',
  Lôi: '⚡',
  Hàn: '❄️',
  Ám: '🌙',
  Quang: '✨',
};

export const RARITY_LABEL = { R: 'R', SR: 'SR', SSR: 'SSR', SP: 'SP' } as const;
