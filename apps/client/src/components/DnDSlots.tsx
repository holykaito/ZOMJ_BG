import { useState } from 'react';
import { usePointerDrag } from './usePointerDrag';
import { CARD_BY_ID, type CardView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';
import type { UsageInfo } from './usage';
import { powerProps } from './SlotPicker';

/**
 * Kéo thả thẻ (ảnh) vào các vị trí. Chỉ là giao diện: `onChange(order)` trả về thứ tự mới đầy đủ,
 * nơi gọi gửi đúng handler cũ (setTeam / setGarrison).
 * Đợt 9: kéo bằng Pointer Events (chuột + cảm ứng: chạm giữ rồi kéo); chạm thẻ (khay hoặc vị trí) để chọn rồi chạm vị trí
 * để đặt/đổi chỗ; bấm × để bỏ.
 */
export function DnDSlots({
  order,
  cards,
  onChange,
  labels,
  disabled,
  noteFor,
  compact,
  usageFor,
  trayTitle,
  bonusFor,
}: {
  order: (string | null)[];
  /** Thẻ có thể đặt vào (đã lọc: không nghỉ, không bị khóa) + thẻ đang ở trong slot. */
  cards: CardView[];
  onChange: (order: (string | null)[]) => void;
  labels?: string[];
  disabled?: boolean;
  noteFor?: (c: CardView) => string | undefined;
  compact?: boolean;
  /** Băng nhãn rõ trên thẻ ở khay (xuất chiến / trấn thủ vùng nào). */
  usageFor?: (c: CardView) => UsageInfo | undefined;
  trayTitle?: string;
  /** Đợt 34: chiến lực lãnh địa cộng cho thẻ (hiện số xanh). */
  bonusFor?: (c: CardView) => number;
}) {
  const power = (c: CardView) => powerProps({ id: c.id, definitionId: c.definitionId, card: c, bonus: bonusFor?.(c) });
  const [moved, setMoved] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null); // thẻ đang chọn (bấm) chờ bấm vào vị trí
  const byId = new Map(cards.map((c) => [c.id, c]));

  const put = (i: number, id: string) => {
    if (disabled || !byId.has(id)) return;
    const from = order.indexOf(id);
    const usedElsewhere = from < 0 ? noteFor?.(byId.get(id)!) : undefined;
    setMoved(usedElsewhere ? `Đã chuyển ${CARD_BY_ID.get(byId.get(id)!.definitionId)?.displayName} từ ${usedElsewhere.toLowerCase()} sang đây.` : null);
    const next = order.slice();
    if (from >= 0) next[from] = next[i]; // kéo từ vị trí khác: hoán đổi
    next[i] = id;
    if (from < 0) next.forEach((x, j) => j !== i && x === id && (next[j] = null));
    onChange(next);
    setArmed(null);
  };
  /** Bản gọn (màn Lãnh địa): chạm thẻ là vào ô trống đầu tiên; hết ô trống thì chọn thẻ rồi chạm vị trí muốn thay. */
  const pick = (id: string) => {
    const free = compact && !armed ? order.indexOf(null) : -1;
    if (free >= 0) put(free, id);
    else setArmed(armed === id ? null : id);
  };
  const clear = (i: number) => {
    if (disabled) return;
    const next = order.slice();
    next[i] = null;
    onChange(next);
  };
  const drag = usePointerDrag((id, target) => {
    if (target.startsWith('slot:')) put(Number(target.slice(5)), id);
    else if (target === 'tray') {
      const from = order.indexOf(id);
      if (from >= 0) clear(from);
    }
  });
  const nameOf = (id: string) => CARD_BY_ID.get(byId.get(id)?.definitionId ?? '')?.displayName ?? '';
  // Khay: chỉ thẻ CHƯA nằm trong các vị trí này; thẻ dự bị trước, rồi thẻ đang dùng ở chỗ khác; mạnh trước.
  const tray = cards
    .filter((c) => !order.includes(c.id))
    .sort((a, b) => (noteFor?.(a) ? 1 : 0) - (noteFor?.(b) ? 1 : 0) || CARD_BY_ID.get(b.definitionId)!.basePower - CARD_BY_ID.get(a.definitionId)!.basePower);

  return (
    <div className={`dnd ${compact ? 'compact' : ''} ${disabled ? 'disabled' : ''}`}>
      <div className="dnd-slots" style={{ ['--cols' as string]: order.length }}>
        {order.map((id, i) => {
          const c = id ? byId.get(id) : undefined;
          const name = labels?.[i] ?? `Vị trí ${i + 1}`;
          return (
            <div key={i} data-drop={`slot:${i}`} className={`dnd-slot ${drag.over === `slot:${i}` ? 'over' : ''} ${c ? 'filled' : ''} ${armed && !disabled ? 'armed' : ''}`}>
              <div className="bg-label"><i aria-hidden>{i + 1}</i> {name}</div>
              {c ? (
                <div className={`dnd-card ${drag.dragging === c.id ? 'dragging' : ''}`} {...drag.source(c.id, c.definitionId, disabled)}>
                  <ArtCard definitionId={c.definitionId} card={c} {...power(c)} selected={armed === c.id} onOpen={disabled ? undefined : () => (armed && armed !== c.id ? put(i, armed) : setArmed(armed === c.id ? null : c.id))} />
                  {!disabled && (
                    <button className="dnd-x" onClick={() => clear(i)} aria-label={`Bỏ ${CARD_BY_ID.get(c.definitionId)?.displayName} khỏi ${name}`} title="Bỏ khỏi vị trí">
                      ×
                    </button>
                  )}
                </div>
              ) : (
                <button className="art-card empty-slot" disabled={disabled || !armed} onClick={() => armed && put(i, armed)} aria-label={`${name}: trống${armed ? ', bấm để đặt thẻ đã chọn' : ''}`}>
                  <span className="slot-plus" aria-hidden>{disabled ? '–' : '+'}</span>
                  <span className="slot-hint" aria-hidden>{armed && !disabled ? 'Đặt vào đây' : 'Trống'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
      {armed && !disabled && byId.has(armed) && (
        <p className="dnd-armed" role="status">
          <span>
            Đã chọn <b>{nameOf(armed)}</b> — chạm vào vị trí để {order.includes(armed) ? 'đổi chỗ' : 'đặt vào'}.
          </span>
          <button className="btn" onClick={() => setArmed(null)}>
            Hủy
          </button>
        </p>
      )}
      {moved && (
        <p className="dnd-moved" role="status">
          ⚠ {moved}
        </p>
      )}
      <div className="dnd-tray" data-drop="tray" aria-label="Thức thần có thể xếp">
        {trayTitle !== '' && <div className="dnd-tray-head">{trayTitle ?? 'Thức thần của bạn'}</div>}
        <div className="pick-grid">
          {tray.map((c) => {
            const u = usageFor?.(c);
            return (
              <div key={c.id} className={`dnd-card ${noteFor?.(c) ? 'in-use' : ''} ${drag.dragging === c.id ? 'dragging' : ''}`} {...drag.source(c.id, c.definitionId, disabled)}>
                <ArtCard
                  definitionId={c.definitionId}
                  card={c}
                  {...power(c)}
                  className="pickable"
                  selected={armed === c.id}
                  usage={u}
                  note={u ? undefined : noteFor?.(c)}
                  onOpen={disabled ? undefined : () => pick(c.id)}
                />
              </div>
            );
          })}
          {tray.length === 0 && <p className="muted">Không còn thức thần nào khác.</p>}
        </div>
      </div>
      {drag.ghost}
    </div>
  );
}
