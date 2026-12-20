import type { ChatMessage, GameState, RoomSettings } from '@zomj/game-core';

export interface SeatRecord {
  playerId: string;
  name: string;
  seat: number;
  ready: boolean;
  tokenHash: string;
  /** epoch ms lần mất kết nối gần nhất (null = đang online hoặc chưa từng). */
  disconnectedAt: number | null;
  /** Ghế do bot (server) điều khiển: luôn sẵn sàng/online, không có token. */
  bot?: boolean;
}

export interface RoomRecord {
  code: string;
  createdAt: number;
  hostId: string;
  status: 'lobby' | 'picking' | 'playing' | 'finished';
  settings: RoomSettings;
  seats: SeatRecord[];
  game: GameState | null;
  /** Giai đoạn giành nhân vật sau khi chủ phòng bấm Bắt đầu. */
  pick?: { deadline: number | null; chosen: Record<string, string> } | null;
  /** actionId đã xử lý gần đây (idempotency). */
  processedActions: string[];
  /** Chat gần đây (tối đa CHAT_HISTORY tin). */
  chat?: ChatMessage[];
}

/** Nơi lưu snapshot phòng: SQLite của Node (`storage/sqlite.ts`) hoặc SQLite của Durable Object. */
export interface RoomStoreLike {
  save(room: RoomRecord): void;
  delete(code: string): void;
  loadActive(maxAgeMs: number): RoomRecord[];
  close(): void;
}
