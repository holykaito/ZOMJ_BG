import { useEffect, useRef, useState } from 'react';
import { fxMs } from '../features/game/fxSpeed';

/** Đợt 7b: màn kết quả giao tranh tự đóng sau khi trình diễn xong (chế độ nhanh rút ngắn theo fxMs). */
export const AUTO_CLOSE_MS = 6000;

/** Đếm ngược khi `active`; hết giờ gọi onClose đúng 1 lần. Trả về số giây còn lại (null khi chưa chạy). */
export function useAutoClose(active: boolean, onClose: () => void, ms = AUTO_CLOSE_MS): number | null {
  const cb = useRef(onClose);
  cb.current = onClose;
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!active) {
      setLeft(null);
      return;
    }
    const end = Date.now() + fxMs(ms);
    let fired = false;
    const tick = () => {
      const rest = end - Date.now();
      if (rest <= 0) {
        if (!fired) {
          fired = true;
          cb.current();
        }
        return;
      }
      setLeft(Math.ceil(rest / 1000));
    };
    tick();
    const t = window.setInterval(tick, 200);
    return () => window.clearInterval(t);
  }, [active, ms]);
  return left;
}

/** Nút đóng có đếm ngược tự đóng. Tên truy cập giữ nguyên `label` (số đếm chỉ hiển thị). */
export function AutoCloseButton({ done, onClose, label = 'Đóng', className = 'btn', autoFocus, children }: { done: boolean; onClose: () => void; label?: string; className?: string; autoFocus?: boolean; children?: React.ReactNode }) {
  const left = useAutoClose(done, onClose);
  return (
    <button className={`${className} auto-close`} onClick={onClose} autoFocus={autoFocus} aria-label={label} title="Tự đóng sau khi xem xong">
      {children ?? label}
      {left !== null && <span className="ac-count" aria-hidden> ({left}s)</span>}
    </button>
  );
}
