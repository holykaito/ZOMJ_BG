import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArtCard } from './ArtCard';

/**
 * Đợt 9: kéo thả thẻ bằng Pointer Events — chạy được cả chuột lẫn màn hình cảm ứng (HTML5 drag & drop không chạy trên điện thoại).
 * - Chuột: nhấn giữ rồi kéo > 6px là bắt đầu kéo.
 * - Cảm ứng: chạm GIỮ ~0,2 giây (không di ngón) rồi kéo; vuốt ngay thì vẫn cuộn trang như thường.
 * Đích thả đánh dấu bằng thuộc tính `data-drop="<khóa>"`. Chạm nhanh (không kéo) vẫn là click bình thường.
 */
type Pending = { id: string; defId: string; x0: number; y0: number; touch: boolean; active: boolean; timer: number | null };
type Drag = { id: string; defId: string; x: number; y: number; over: string | null };

const HOLD_MS = 200;
const MOUSE_SLOP = 6;
const TOUCH_SLOP = 10;

export function usePointerDrag(onDrop: (id: string, target: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const pend = useRef<Pending | null>(null);
  const suppressClick = useRef(0);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const cleanupRef = useRef<() => void>(() => undefined);

  useEffect(() => () => cleanupRef.current(), []);

  const targetAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop ?? null;

  const begin = (e: React.PointerEvent, id: string, defId: string) => {
    if (e.button > 0) return;
    cleanupRef.current();
    const touch = e.pointerType !== 'mouse';
    const p: Pending = { id, defId, x0: e.clientX, y0: e.clientY, touch, active: false, timer: null };
    pend.current = p;
    const activate = (x: number, y: number) => {
      p.active = true;
      navigator.vibrate?.(12);
      setDrag({ id, defId, x, y, over: targetAt(x, y) });
    };
    let last = { x: e.clientX, y: e.clientY };
    if (touch) p.timer = window.setTimeout(() => activate(last.x, last.y), HOLD_MS);
    const move = (ev: PointerEvent) => {
      last = { x: ev.clientX, y: ev.clientY };
      const dist = Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0);
      if (!p.active) {
        if (!touch && dist > MOUSE_SLOP) activate(ev.clientX, ev.clientY);
        else if (touch && dist > TOUCH_SLOP) cleanup(); // vuốt để cuộn, không phải kéo thẻ
        return;
      }
      setDrag((d) => (d ? { ...d, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY) } : d));
    };
    const up = (ev: PointerEvent) => {
      if (p.active) {
        suppressClick.current = Date.now() + 400;
        const over = targetAt(ev.clientX, ev.clientY);
        cleanup();
        if (over) dropRef.current(id, over);
        return;
      }
      cleanup();
    };
    // Đang kéo bằng ngón tay: chặn cuộn trang.
    const touchMove = (ev: TouchEvent) => {
      if (p.active && ev.cancelable) ev.preventDefault();
    };
    const cleanup = () => {
      if (p.timer !== null) window.clearTimeout(p.timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('touchmove', touchMove);
      if (pend.current === p) pend.current = null;
      setDrag(null);
      cleanupRef.current = () => undefined;
    };
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('touchmove', touchMove, { passive: false });
  };

  /** Props gắn vào phần tử nguồn (bọc thẻ). */
  const source = (id: string, defId: string, disabled?: boolean) => ({
    onPointerDown: disabled ? undefined : (e: React.PointerEvent) => begin(e, id, defId),
    onClickCapture: (e: React.MouseEvent) => {
      if (Date.now() < suppressClick.current) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    onContextMenu: disabled ? undefined : (e: React.MouseEvent) => e.preventDefault(),
    'data-dragging': drag?.id === id ? 'true' : undefined,
  });

  const ghost: ReactNode = drag ? (
    <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
      <ArtCard definitionId={drag.defId} />
    </div>
  ) : null;

  return { source, over: drag?.over ?? null, dragging: drag?.id ?? null, ghost };
}
