import type { AdminStore } from './AdminStore';
import type { GameRoom } from './GameRoom';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<GameRoom>;
  ADMIN: DurableObjectNamespace<AdminStore>;
  /** Mật khẩu trang /admin (wrangler secret). Không đặt = admin bị tắt. */
  ADMIN_TOKEN?: string;
  LOBBY_RECONNECT_GRACE_SECONDS?: string;
  /** Thời gian giành nhân vật (giây). 0 = chia tự động (chỉ dùng cho test). */
  PICK_SECONDS?: string;
  /** Đợt 8: '0' tắt chờ trình diễn (bot/hạn chờ). */
  PACING?: string;
  /** Mất kết nối giữa trận quá số giây này bị xử thua (mặc định 30). */
  FORFEIT_SECONDS?: string;
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
