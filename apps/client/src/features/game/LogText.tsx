import { Fragment, useMemo } from 'react';
import { BOSS_BY_ID, CARD_BY_ID, EVENT_BY_ID, REGION_BY_ID, type GameView } from '@zomj/game-core';
import { rich } from '../../components/Rich';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
interface Known { cls: string; color?: string }
/** Tên có sẵn trong game (vùng, thẻ, Boss, sự kiện) → kiểu chữ. Khớp trước để tên người chơi ngắn (vd "An") không tô nhầm vào "Bình An Kinh". */
const KNOWN = new Map<string, Known>([
  ...[...EVENT_BY_ID.values()].map((e): [string, Known] => [e.name, { cls: 'hl-event' }]),
  ...[...REGION_BY_ID.values()].map((r): [string, Known] => [r.name, { cls: 'hl-region', color: r.color }]),
  ...[...BOSS_BY_ID.values()].map((b): [string, Known] => [b.name, { cls: 'hl-boss' }]),
  ...[...CARD_BY_ID.values()].map((c): [string, Known] => [c.displayName, { cls: `hl-card r-${c.rarity}` }]),
]);
/** Độ hiếm đứng riêng, và số đi liền trước linh thạch / VP / chiến lực. */
const RARITY = 'SSR|SR|SP|R';
/** Kết quả từng vị trí "W/L/T" và chữ kết quả trận. */
const RESULT = '[WLT](?:/[WLT])+|THẮNG|THUA|HÒA';
const OUTCOME: Record<string, string> = { W: 'win', THẮNG: 'win', L: 'lose', THUA: 'lose', T: 'tie', HÒA: 'tie' };
const AMOUNT = '[+−-]?\\d[\\d.]*(?=\\s*(?:linh thạch|💎|VP|chiến lực))';

/** Chữ đen hay trắng trên nền màu phe (theo độ sáng tương đối). */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) > (l + 0.05) / 0.05 ? '#fff' : '#14110a';
}

/**
 * Hàm đổi một dòng (nhật ký, thông báo nhanh) thành chữ có điểm nhấn: người chơi nền màu phe, thức thần màu theo độ hiếm,
 * độ hiếm dạng nhãn, vùng/Boss/sự kiện màu riêng, số linh thạch/VP đậm.
 * `words`: câu giải thích (mô tả ô, sự kiện) giữ chữ "linh thạch"/"VP" thay vì icon (đợt 26).
 */
export function useLogText(game: GameView) {
  const people = [...game.players, ...(game.outPlayers ?? [])];
  const key = people.map((p) => `${p.name}\u0000${p.color}`).join('\u0001');
  return useMemo(() => {
    const color = new Map(people.map((p) => [p.name, p.color]));
    const names = [...new Set([...color.keys(), ...KNOWN.keys()])].filter(Boolean).sort((a, b) => b.length - a.length);
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${names.map(esc).join('|')}|${RARITY}|${RESULT}|${AMOUNT})(?![\\p{L}\\p{N}])`, 'gu');
    return (text: string, words = false) =>
      text.split(re).map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{words ? part : rich(part)}</Fragment>;
        const c = color.get(part);
        if (c) return <b key={i} className="log-name" style={{ background: c, color: inkOn(c) }}>{part}</b>;
        const k = KNOWN.get(part);
        if (k) return <b key={i} className={`hl ${k.cls}`} style={k.color ? { ['--c' as string]: k.color } : undefined}>{part}</b>;
        if (OUTCOME[part]) return <b key={i} className={`out-text ${OUTCOME[part]}`}>{part}</b>;
        if (/^[WLT]\//.test(part)) return <span key={i} className="wlt">{part.split('/').map((r, j) => <b key={j} className={OUTCOME[r]}>{r}</b>)}</span>;
        if (/^[A-Z]/.test(part)) return <b key={i} className={`hl-rar r-${part}`}>{part}</b>;
        return <b key={i} className={`hl-num ${/^[−-]/.test(part) ? 'minus' : ''}`}>{part}</b>;
      });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
