import { Fragment, useMemo } from 'react';
import { BOSS_BY_ID, CARD_BY_ID, EVENT_BY_ID, REGION_BY_ID, type GameView } from '@zomj/game-core';
import { rich } from '../../components/Rich';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Tên có sẵn trong game (vùng, thẻ, Boss, sự kiện): khớp trước để tên người chơi ngắn (vd "An") không tô nhầm vào "Bình An Kinh". */
const gameNames = () => [...REGION_BY_ID.values()].map((r) => r.name).concat([...CARD_BY_ID.values()].map((c) => c.displayName), [...BOSS_BY_ID.values()].map((b) => b.name), [...EVENT_BY_ID.values()].map((e) => e.name));

/** Chữ đen hay trắng trên nền màu phe (theo độ sáng tương đối). */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) > (l + 0.05) / 0.05 ? '#fff' : '#14110a';
}

/** Trả về hàm đổi một dòng nhật ký thành chữ có tên người chơi tô đúng màu phe (nền = màu phe, chữ tự chọn đen/trắng cho dễ đọc). */
export function useLogText(game: GameView) {
  const people = [...game.players, ...(game.outPlayers ?? [])];
  const key = people.map((p) => `${p.name}\u0000${p.color}`).join('\u0001');
  return useMemo(() => {
    const color = new Map(people.map((p) => [p.name, p.color]));
    const names = [...new Set([...color.keys(), ...gameNames()])].filter(Boolean).sort((a, b) => b.length - a.length);
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${names.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    return (text: string) =>
      text.split(re).map((part, i) => {
        const c = i % 2 ? color.get(part) : undefined;
        return c ? (
          <b key={i} className="log-name" style={{ background: c, color: inkOn(c) }}>
            {part}
          </b>
        ) : (
          <Fragment key={i}>{rich(part)}</Fragment>
        );
      });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
