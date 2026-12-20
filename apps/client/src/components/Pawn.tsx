import { CHARACTER_BY_ID } from '@zomj/game-core';
import { assetUrl } from './ui';

/** Ảnh quân cờ nhân vật; ô dự phòng (không có ảnh) dùng biểu tượng cũ tô màu. */
export function PawnImg({ characterId, color, className, token }: { characterId: string | null | undefined; color: string; className?: string; token?: boolean }) {
  if (token) return <img className={`pawn-img pawn-token ${className ?? ''}`} src={assetUrl('assets/pawns/token-monk.webp')} alt="" draggable={false} />; // BẢN THỬ: token tròn dùng chung
  const c = characterId ? CHARACTER_BY_ID.get(characterId) : undefined;
  if (c?.image) {
    return <img className={`pawn-img ${className ?? ''}`} src={assetUrl(c.image)} alt="" loading="lazy" draggable={false} />;
  }
  return (
    <svg className={`pawn-img ${className ?? ''}`} viewBox="0 0 100 112" aria-hidden>
      <ellipse cx="50" cy="97" rx="34" ry="12" fill="#172532" stroke={color} strokeWidth="4" />
      <path d="M32 51L22 90Q50 105 78 90L68 51Z" fill={color} stroke="#25374a" strokeWidth="3" />
      <circle cx="50" cy="35" r="19" fill={color} stroke="#25374a" strokeWidth="3" />
      <path d="M26 26L50 6 74 26Z" fill="#293d50" stroke="#c7b27c" strokeWidth="2" />
    </svg>
  );
}
