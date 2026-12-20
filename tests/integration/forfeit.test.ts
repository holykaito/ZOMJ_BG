import { describe, expect, it } from 'vitest';
import { RoomManager } from '../../apps/server/src/rooms/RoomManager';

/** Đợt 6: thoát trận / mất kết nối quá hạn bị xử thua (dùng chung cho Node và Cloudflare Durable Object). */
function setup(forfeitMs = 30_000) {
  const rooms = new RoomManager({ store: null, lobbyGraceMs: 1000, actionMs: 60_000, pickMs: 0, forfeitMs, onChange: () => {} });
  const h = rooms.createRoom('A');
  rooms.connect(h.code, h.playerId);
  const b = rooms.joinRoom(h.code, 'B');
  rooms.connect(h.code, b.playerId);
  const c = rooms.joinRoom(h.code, 'C');
  rooms.connect(h.code, c.playerId);
  rooms.setReady(h.code, b.playerId, true);
  rooms.setReady(h.code, c.playerId, true);
  rooms.startGame(h.code, h.playerId);
  return { rooms, h, b, c };
}

describe('Đợt 6: xử thua', () => {
  it('bấm Thoát trận: rời bàn ngay', () => {
    const { rooms, h, b } = setup();
    rooms.leaveGame(h.code, b.playerId);
    const g = rooms.getGame(h.code)!;
    expect(g.turnOrder).not.toContain(b.playerId);
    expect(g.out?.[0]).toMatchObject({ id: b.playerId, reason: 'leave' });
    expect(() => rooms.leaveGame(h.code, b.playerId)).toThrow();
    rooms.dispose();
  });
  it('mất kết nối: nextWake báo hạn 30s, tick đúng hạn thì xử thua; kết nối lại kịp thì không', () => {
    const { rooms, h, b, c } = setup();
    rooms.disconnect(h.code, c.playerId);
    rooms.connect(h.code, c.playerId); // quay lại kịp
    rooms.disconnect(h.code, b.playerId);
    const seat = rooms.getRoom(h.code).seats.find((s) => s.playerId === b.playerId)!;
    const due = seat.disconnectedAt! + 30_000;
    expect(rooms.nextWake(h.code)).toBeLessThanOrEqual(due);
    rooms.tick(h.code, due - 1000);
    expect(rooms.getGame(h.code)!.turnOrder).toContain(b.playerId);
    rooms.tick(h.code, due + 1);
    const g = rooms.getGame(h.code)!;
    expect(g.turnOrder).not.toContain(b.playerId);
    expect(g.turnOrder).toContain(c.playerId);
    expect(g.out?.[0]).toMatchObject({ id: b.playerId, reason: 'disconnect' });
    rooms.dispose();
  });
  it('timer thật: hết hạn thì tự xử thua', async () => {
    const { rooms, h, b } = setup(80);
    rooms.disconnect(h.code, b.playerId);
    await new Promise((r) => setTimeout(r, 250));
    expect(rooms.getGame(h.code)!.turnOrder).not.toContain(b.playerId);
    rooms.dispose();
  });
});
