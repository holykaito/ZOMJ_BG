import { useState, type ReactNode } from 'react';
import { CARD_BY_ID, type CardView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';
import { usePointerDrag } from './usePointerDrag';

export interface SlotOption {
  id: string;
  definitionId: string;
  card?: CardView;
  /** Đợt 23: chiến lực cộng thêm ở trận sắp đánh (hệ được Boss cộng, lãnh địa cộng). */
  bonus?: number;
}
export const powerProps = (o: SlotOption) => {
  if (!o.bonus) return {};
  const base = (CARD_BY_ID.get(o.definitionId)?.basePower ?? 0) + (o.card?.runtimeBonus ?? 0);
  return { power: base + o.bonus, base };
};

/**
 * Chọn thức thần cho từng vị trí bằng thẻ (thay dropdown). Chỉ thay giao diện: onSet(i, id|null) chính là handler cũ
 * (cùng quy tắc chuyển/xóa thẻ trùng ở nơi gọi). Hàng `top` (đối thủ) dùng cùng grid cột nên thẳng cột với hàng thẻ của người chơi.
 */
/** Màn chuẩn bị chiến đấu không cần nhãn "Xuất chiến" (chỉ giữ nhãn Trấn thủ để khỏi đổi nhầm). */
const noWar = (t?: string) => (t?.startsWith('Xuất chiến') ? undefined : t);

export function SlotPicker({ order, options, onSet, top, topCols, middle, labels, usage, reorderOnly = true }: { reorderOnly?: boolean; topCols?: string[]; middle?: ReactNode; order: (string | null)[]; options: SlotOption[]; onSet: (i: number, id: string | null) => void; top?: ReactNode[]; labels?: string[]; usage?: (o: SlotOption) => string | undefined }) {
  const [open, setOpen] = useState<number | null>(null);
  const byId = new Map(options.map((o) => [o.id, o]));
  const cols = order.length;
  /** Thả vào vị trí i: nếu kéo từ vị trí khác thì hoán đổi (dùng chính handler cũ onSet, gọi lần lượt). */
  const dropAt = (id: string, i: number) => {
    if (!byId.has(id)) return;
    const from = order.indexOf(id);
    if (from === i) return;
    const prev = order[i];
    onSet(i, id);
    if (from >= 0 && prev) onSet(from, prev);
    setOpen(null);
  };
  // Đợt 9: kéo bằng Pointer Events (chuột + cảm ứng: chạm giữ rồi kéo).
  const drag = usePointerDrag((id, target) => {
    if (target.startsWith('slot:')) dropAt(id, Number(target.slice(5)));
    else if (target === 'tray') {
      const from = order.indexOf(id);
      if (from >= 0) onSet(from, null);
    }
  });
  /** Đợt 6: màn chiến đấu chỉ đổi vị trí giữa các thẻ đã xếp (chọn thẻ ở mục Đội hình trước trận). */
  const swap = (from: number, to: number) => {
    if (from === to) return;
    const a = order[from];
    const b = order[to];
    if (a) onSet(to, a);
    if (b) onSet(from, b);
    else onSet(from, null);
  };
  const clickSlot = (i: number) => {
    if (open === null) {
      if (order[i]) setOpen(i);
      return;
    }
    swap(open, i);
    setOpen(null);
  };
  return (
    <div className="slot-picker">
      <div className="battle-grid" style={{ ['--cols' as string]: cols }}>
        {top?.map((t, i) => (
          <div key={`t${i}`} className="bg-top" style={topCols?.[i] ? { gridColumn: topCols[i] } : undefined}>
            {t}
          </div>
        ))}
        {middle && <div className="bg-mid">{middle}</div>}
        {order.map((id, i) => {
          const o = id ? byId.get(id) : undefined;
          const name = o ? CARD_BY_ID.get(o.definitionId)?.displayName : null;
          return (
            <div key={`p${i}`} data-drop={`slot:${i}`} className={`bg-slot ${open === i ? 'open' : ''} ${drag.over === `slot:${i}` ? 'over' : ''}`}>
              <div className="bg-label">{labels?.[i] ?? `Vị trí ${i + 1}`}</div>
              {o ? (
                <div className={`dnd-card ${drag.dragging === o.id ? 'dragging' : ''}`} {...drag.source(o.id, o.definitionId)}>
                  <ArtCard definitionId={o.definitionId} card={o.card} {...powerProps(o)} onOpen={() => (reorderOnly ? clickSlot(i) : setOpen(open === i ? null : i))} selected={open === i} note={o.card && usage ? noWar(usage(o)) : undefined} />
                </div>
              ) : (
                <button className={`art-card empty-slot ${open === i ? 'selected' : ''}`} onClick={() => (reorderOnly ? clickSlot(i) : setOpen(open === i ? null : i))} aria-label={`${labels?.[i] ?? `Vị trí ${i + 1}`}: trống`}>
                  <span className="slot-plus" aria-hidden>{reorderOnly ? '–' : '+'}</span>
                </button>
              )}
              <span className="sr-only">{name ? `Đã chọn ${name}` : 'Chưa chọn'}</span>
            </div>
          );
        })}
      </div>
      {reorderOnly ? (
        open !== null ? <p className="hint reorder-hint">{`Bấm vị trí muốn đổi chỗ với ${labels?.[open] ?? `vị trí ${open + 1}`}.`}</p> : null
      ) : (
      <div className="pick-tray" role="group" aria-label="Chọn thức thần" data-drop="tray">
        <div className="pick-tray-head">
          {open !== null && <strong>{`Chọn cho ${labels?.[open] ?? `vị trí ${open + 1}`}`}</strong>}
          {open !== null && (
            <>
              <button className="btn" onClick={() => { onSet(open, null); setOpen(null); }}>
                Bỏ trống
              </button>
              <button className="btn" onClick={() => setOpen(null)}>
                Xong
              </button>
            </>
          )}
        </div>
        <div className="pick-grid">
          {options.map((o) => {
            const at = order.indexOf(o.id);
            return (
              <div key={o.id} className={`dnd-card ${drag.dragging === o.id ? 'dragging' : ''}`} {...drag.source(o.id, o.definitionId)}>
                <ArtCard
                  definitionId={o.definitionId}
                  card={o.card}
                  {...powerProps(o)}
                  className="pickable"
                  selected={open !== null && order[open] === o.id}
                  note={at >= 0 ? labels?.[at] ?? `Vị trí ${at + 1}` : noWar(usage?.(o))}
                  onOpen={() => {
                    const target = open !== null ? open : order.findIndex((x) => x === null);
                    if (target < 0) return;
                    onSet(target, o.id);
                    setOpen(null);
                  }}
                />
              </div>
            );
          })}
          {options.length === 0 && <p className="muted">Không có thức thần hợp lệ.</p>}
        </div>
      </div>
      )}
      {drag.ghost}
    </div>
  );
}
