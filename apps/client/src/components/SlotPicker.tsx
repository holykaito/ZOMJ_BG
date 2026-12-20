import { useState, type ReactNode } from 'react';
import { CARD_BY_ID, type CardView } from '@zomj/game-core';
import { ArtCard } from './ArtCard';

export interface SlotOption {
  id: string;
  definitionId: string;
  card?: CardView;
}

/**
 * Chọn thức thần cho từng vị trí bằng thẻ (thay dropdown). Chỉ thay giao diện: onSet(i, id|null) chính là handler cũ
 * (cùng quy tắc chuyển/xóa thẻ trùng ở nơi gọi). Hàng `top` (đối thủ) dùng cùng grid cột nên thẳng cột với hàng thẻ của người chơi.
 */
/** Màn chuẩn bị chiến đấu không cần nhãn "Xuất chiến" (chỉ giữ nhãn Trấn thủ để khỏi đổi nhầm). */
const noWar = (t?: string) => (t?.startsWith('Xuất chiến') ? undefined : t);

export function SlotPicker({ order, options, onSet, top, middle, labels, usage, reorderOnly = true }: { reorderOnly?: boolean; middle?: ReactNode; order: (string | null)[]; options: SlotOption[]; onSet: (i: number, id: string | null) => void; top?: ReactNode[]; labels?: string[]; usage?: (o: SlotOption) => string | undefined }) {
  const [open, setOpen] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const byId = new Map(options.map((o) => [o.id, o]));
  const cols = order.length;
  const MIME = 'application/x-zomj-card';
  const dragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData(MIME, id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const idOf = (e: React.DragEvent) => e.dataTransfer.getData(MIME) || e.dataTransfer.getData('text/plain');
  /** Thả vào vị trí i: nếu kéo từ vị trí khác thì hoán đổi (dùng chính handler cũ onSet, gọi lần lượt). */
  const dropOn = (e: React.DragEvent, i: number) => {
    e.preventDefault();
    setOver(null);
    const id = idOf(e);
    if (!id || !byId.has(id)) return;
    const from = order.indexOf(id);
    if (from === i) return;
    const prev = order[i];
    onSet(i, id);
    if (from >= 0 && prev) onSet(from, prev);
    setOpen(null);
  };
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
  const dropOnTray = (e: React.DragEvent) => {
    e.preventDefault();
    const id = idOf(e);
    const from = id ? order.indexOf(id) : -1;
    if (from >= 0) onSet(from, null);
  };
  return (
    <div className="slot-picker">
      <div className="battle-grid" style={{ ['--cols' as string]: cols }}>
        {top?.map((t, i) => (
          <div key={`t${i}`} className="bg-top">
            {t}
          </div>
        ))}
        {middle && <div className="bg-mid">{middle}</div>}
        {order.map((id, i) => {
          const o = id ? byId.get(id) : undefined;
          const name = o ? CARD_BY_ID.get(o.definitionId)?.displayName : null;
          return (
            <div
              key={`p${i}`}
              className={`bg-slot ${open === i ? 'open' : ''} ${over === i ? 'over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(i);
              }}
              onDragLeave={() => setOver((x) => (x === i ? null : x))}
              onDrop={(e) => dropOn(e, i)}
            >
              <div className="bg-label">{labels?.[i] ?? `Vị trí ${i + 1}`}</div>
              {o ? (
                <div className="dnd-card" draggable onDragStart={(e) => dragStart(e, o.id)}>
                  <ArtCard definitionId={o.definitionId} card={o.card} onOpen={() => (reorderOnly ? clickSlot(i) : setOpen(open === i ? null : i))} selected={open === i} note={o.card && usage ? noWar(usage(o)) : undefined} />
                </div>
              ) : (
                <button className={`art-card empty-slot ${open === i ? 'selected' : ''}`} onClick={() => (reorderOnly ? clickSlot(i) : setOpen(open === i ? null : i))} aria-label={`${labels?.[i] ?? `Vị trí ${i + 1}`}: trống`}>
                  Trống
                  {!reorderOnly && <small>Kéo thẻ vào hoặc bấm</small>}
                </button>
              )}
              <span className="sr-only">{name ? `Đã chọn ${name}` : 'Chưa chọn'}</span>
            </div>
          );
        })}
      </div>
      {reorderOnly ? (
        <p className="hint reorder-hint">{open !== null ? `Bấm vị trí muốn đổi chỗ với ${labels?.[open] ?? `vị trí ${open + 1}`}.` : 'Kéo thẻ qua lại (hoặc bấm 2 vị trí) để đổi chỗ. Muốn đổi thức thần khác, hãy chỉnh ở mục Đội hình trước trận.'}</p>
      ) : (
      <div className="pick-tray" role="group" aria-label="Chọn thức thần" onDragOver={(e) => e.preventDefault()} onDrop={dropOnTray}>
        <div className="pick-tray-head">
          <strong>{open !== null ? `Chọn cho ${labels?.[open] ?? `vị trí ${open + 1}`}` : 'Kéo thẻ vào vị trí, kéo qua lại giữa các vị trí để đổi chỗ (hoặc bấm vị trí rồi bấm thẻ)'}</strong>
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
              <div key={o.id} className="dnd-card" draggable onDragStart={(e) => dragStart(e, o.id)}>
                <ArtCard
                  definitionId={o.definitionId}
                  card={o.card}
                  className="pickable"
                  selected={open !== null && order[open] === o.id}
                  note={at >= 0 && at !== open ? `Đang ở vị trí ${at + 1}` : noWar(usage?.(o))}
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
    </div>
  );
}
