import type { RoomRecord, RoomStoreLike } from '../../apps/server/src/rooms/types';

/**
 * Snapshot phòng trong SQLite của Durable Object (mỗi object giữ đúng một phòng).
 * Bảng chỉ có một dòng `id = 1` (INTEGER PRIMARY KEY = rowid, không có index phụ)
 * nên mỗi lần lưu chỉ tính 1 "row written" của gói Free. Bảng được tạo lười để
 * mã phòng sai (join nhầm) không để lại dữ liệu rác.
 */
export class DoRoomStore implements RoomStoreLike {
  private ready = false;
  updatedAt = 0;
  constructor(private sql: SqlStorage) {}

  private hasTable() {
    if (!this.ready) this.ready = this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'room'").toArray().length > 0;
    return this.ready;
  }

  save(room: RoomRecord) {
    if (!this.hasTable()) {
      this.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY, code TEXT NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL, data TEXT NOT NULL)');
      this.ready = true;
    }
    this.updatedAt = Date.now();
    this.sql.exec(
      'INSERT INTO room (id, code, status, updated_at, data) VALUES (1, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET code=excluded.code, status=excluded.status, updated_at=excluded.updated_at, data=excluded.data',
      room.code,
      room.status,
      this.updatedAt,
      JSON.stringify(room),
    );
  }

  delete(_code: string) {
    if (this.hasTable()) this.sql.exec('DELETE FROM room');
  }

  loadOne(): RoomRecord | null {
    if (!this.hasTable()) return null;
    const row = this.sql.exec<{ data: string; updated_at: number }>('SELECT data, updated_at FROM room WHERE id = 1').toArray()[0];
    if (!row) return null;
    this.updatedAt = row.updated_at;
    return JSON.parse(row.data) as RoomRecord;
  }

  loadActive(maxAgeMs: number): RoomRecord[] {
    const r = this.loadOne();
    return r && r.status !== 'finished' && this.updatedAt > Date.now() - maxAgeMs ? [r] : [];
  }

  /** Sau khi object xóa sạch storage. */
  reset() {
    this.ready = false;
    this.updatedAt = 0;
  }

  close() {}
}
