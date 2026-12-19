import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RoomRecord } from '../rooms/types';

/**
 * Snapshot phòng/trận vào SQLite (node:sqlite, không cần native build).
 * Nguồn sự thật lúc chạy là bộ nhớ server; snapshot cho phép khôi phục khi restart.
 */
export class RoomStore {
  private db: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      data TEXT NOT NULL
    )`);
  }
  save(room: RoomRecord) {
    this.db
      .prepare('INSERT INTO rooms (code, status, updated_at, data) VALUES (?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET status=excluded.status, updated_at=excluded.updated_at, data=excluded.data')
      .run(room.code, room.status, Date.now(), JSON.stringify(room));
  }
  delete(code: string) {
    this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code);
  }
  loadActive(maxAgeMs: number): RoomRecord[] {
    const rows = this.db.prepare("SELECT data FROM rooms WHERE status != 'finished' AND updated_at > ?").all(Date.now() - maxAgeMs) as { data: string }[];
    return rows.map((r) => JSON.parse(r.data) as RoomRecord);
  }
  close() {
    this.db.close();
  }
}
