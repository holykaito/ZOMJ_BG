import { useState } from 'react';
import { CARD_BY_ID, type CardView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';

/**
 * Kéo thả thẻ (ảnh) vào các vị trí. Chỉ là giao diện: `onChange(order)` trả về thứ tự mới đầy đủ,
 * nơi gọi gửi đúng handler cũ (setTeam / setGarrison). Có đường thay thế cho bàn phím/chạm:
 * bấm thẻ trong khay rồi bấm vị trí (hoặc ngược lại), bấm × để bỏ.
 */
const MIME = 'application/x-zomj-card';

export function DnDSlots({
  order,
  cards,
  onChange,
  labels,
  disabled,
  noteFor,
  compact,
}: {
  order: (string | null)[];
  /** Thẻ có thể đặt vào (đã lọc: không nghỉ, không bị khóa) + thẻ đang ở trong slot. */
  cards: CardView[];
  onChange: (order: (string | null)[]) => void;
  labels?: string[];
  disabled?: boolean;
  noteFor?: (c: CardView) => string | undefined;
  compact?: boolean;
}) {
  const [over, setOver] = useState<number | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null); // thẻ đang chọn (bấm) chờ bấm vào vị trí
  const byId = new Map(cards.map((c) => [c.id, c]));

  const put = (i: number, id: string) => {
    if (disabled || !byId.has(id)) return;
    const from = order.indexOf(id);
    const usedElsewhere = from < 0 ? noteFor?.(byId.get(id)!) : undefined;
    setMoved(usedElsewhere ? `${CARD_BY_ID.get(byId.get(id)!.definitionId)?.displayName} đang "${usedElsewhere}" — đã chuyển sang đây.` : null);
    const next = order.slice();
    if (from >= 0) next[from] = next[i]; // kéo từ vị trí khác: hoán đổi
    next[i] = id;
    if (from < 0) next.forEach((x, j) => j !== i && x === id && (next[j] = null));
    onChange(next);
    setArmed(null);
  };
  const clear = (i: number) => {
    if (disabled) return;
    const next = order.slice();
    next[i] = null;
    onChange(next);
  };
  const dragStart = (e: React.DragEvent, id: string) => {
    if (disabled) return e.preventDefault();
    e.dataTransfer.setData(MIME, id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const dropOn = (e: React.DragEvent, i: number) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData(MIME) || e.dataTransfer.getData('text/plain');
    if (id) put(i, id);
  };
  const tray = cards.slice().sort((a, b) => CARD_BY_ID.get(b.definitionId)!.basePower - CARD_BY_ID.get(a.definitionId)!.basePower);

  return (
    <div className={`dnd ${compact ? 'compact' : ''} ${disabled ? 'disabled' : ''}`}>
      <div className="dnd-slots" style={{ ['--cols' as string]: order.length }}>
        {order.map((id, i) => {
          const c = id ? byId.get(id) : undefined;
          const name = labels?.[i] ?? `Vị trí ${i + 1}`;
          return (
            <div
              key={i}
              className={`dnd-slot ${over === i ? 'over' : ''} ${c ? 'filled' : ''} ${armed && !disabled ? 'armed' : ''}`}
              onDragOver={(e) => {
                if (disabled) return;
                e.preventDefault();
                setOver(i);
              }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => dropOn(e, i)}
            >
              <div className="bg-label">{name}</div>
              {c ? (
                <div className="dnd-card" draggable={!disabled} onDragStart={(e) => dragStart(e, c.id)}>
                  <ArtCard definitionId={c.definitionId} card={c} onOpen={armed ? () => put(i, armed) : undefined} />
                  {!disabled && (
                    <button className="dnd-x" onClick={() => clear(i)} aria-label={`Bỏ ${CARD_BY_ID.get(c.definitionId)?.displayName} khỏi ${name}`} title="Bỏ khỏi vị trí">
                      ×
                    </button>
                  )}
                </div>
              ) : (
                <button className="art-card empty-slot" disabled={disabled || !armed} onClick={() => armed && put(i, armed)} aria-label={`${name}: trống${armed ? ', bấm để đặt thẻ đã chọn' : ''}`}>
                  {disabled ? 'Trống' : armed ? 'Đặt vào đây' : 'Kéo thẻ vào'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {moved && (
        <p className="dnd-moved" role="status">
          ⚠ {moved}
        </p>
      )}
      <div className="dnd-tray" aria-label="Thức thần có thể xếp">
        <div className="dnd-tray-head">{disabled ? 'Thức thần của bạn' : 'Kéo thẻ vào vị trí (hoặc bấm thẻ rồi bấm vị trí). Nhãn cam = đang được dùng ở chỗ khác, kéo vào sẽ chuyển.'}</div>
        <div className="pick-grid">
          {tray.map((c) => {
            const at = order.indexOf(c.id);
            return (
              <div key={c.id} className={`dnd-card ${at < 0 && noteFor?.(c) ? 'in-use' : ''}`} draggable={!disabled} onDragStart={(e) => dragStart(e, c.id)}>
                <ArtCard
                  definitionId={c.definitionId}
                  card={c}
                  className="pickable"
                  selected={armed === c.id}
                  note={at >= 0 ? `Vị trí ${at + 1}` : noteFor?.(c)}
                  onOpen={disabled ? undefined : () => setArmed(armed === c.id ? null : c.id)}
                />
              </div>
            );
          })}
          {tray.length === 0 && <p className="muted">Không có thức thần phù hợp.</p>}
        </div>
      </div>
    </div>
  );
}
