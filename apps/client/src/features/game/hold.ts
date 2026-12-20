/**
 * Giữ thông báo/hiệu ứng kết quả lại trong lúc màn hình chiến đấu đang mở (đợt 6):
 * kết quả trận phải được xem trên màn chiến đấu trước, rồi mới tới thông báo/hiệu ứng.
 */
let holding = false;
const waiters: (() => void)[] = [];

export function setPresentHold(v: boolean) {
  holding = v;
  if (!v) waiters.splice(0).forEach((f) => f());
}

/** Chạy ngay nếu không bị giữ; nếu đang giữ thì chạy khi màn chiến đấu đóng. */
export function whenFree(fn: () => void) {
  if (holding) waiters.push(fn);
  else fn();
}
