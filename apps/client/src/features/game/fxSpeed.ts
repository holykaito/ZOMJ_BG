import { useSyncExternalStore } from 'react';

/** Tốc độ hoạt ảnh (chỉ trình diễn): "normal" = chậm, dễ đọc (mặc định); "fast" = rút ngắn (~30%). Trình duyệt tự động hóa (E2E) mặc định fast. */
export type FxMode = 'normal' | 'fast';
const KEY = 'zomj.fx';
const listeners = new Set<() => void>();

export function fxMode(): FxMode {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'fast' || v === 'normal') return v;
  } catch {
    /* bỏ qua */
  }
  return navigator.webdriver ? 'fast' : 'normal';
}
export const fxScale = () => (fxMode() === 'fast' ? 0.3 : 1);
/** Quy đổi mili-giây theo tốc độ đã chọn. */
export const fxMs = (n: number) => Math.round(n * fxScale());
export function setFxMode(m: FxMode) {
  try {
    localStorage.setItem(KEY, m);
  } catch {
    /* bỏ qua */
  }
  document.documentElement.classList.toggle('fx-fast', m === 'fast');
  listeners.forEach((l) => l());
}
export function useFxMode(): FxMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    fxMode,
    () => 'normal' as FxMode,
  );
}

// Áp lớp 'fx-fast' ngay khi nạp trang (chế độ nhanh cũng tắt các hiệu ứng nền lặp vô hạn để nhẹ máy).
if (typeof document !== 'undefined') document.documentElement.classList.toggle('fx-fast', fxMode() === 'fast');
