import type { Server, Socket } from 'socket.io';
import type { Ack, SessionInfo } from '@zomj/game-core';
import type { RoomManager } from '../rooms/RoomManager';
import { RateLimiter } from '../security/rateLimit';
import { SOCKET_EVENTS, dispatch, type ConnSession } from './dispatch';

type AckFn = (res: Ack) => void;

/** Đăng ký handler Socket.IO (giữ cho test tích hợp và client cũ). Logic lệnh nằm ở dispatch.ts. */
export function registerSocketHandlers(io: Server, rooms: RoomManager) {
  io.on('connection', (socket: Socket) => {
    const data = socket.data as ConnSession;
    const limiter = new RateLimiter();
    const hooks = {
      bind: (s: SessionInfo) => {
        if (data.code && data.playerId) {
          socket.leave(data.code);
          rooms.disconnect(data.code, data.playerId);
        }
        data.code = s.code;
        data.playerId = s.playerId;
        socket.join(s.code);
        rooms.connect(s.code, s.playerId);
      },
      unbind: () => {
        if (data.code) socket.leave(data.code);
        data.code = data.playerId = undefined;
      },
    };
    for (const event of SOCKET_EVENTS)
      socket.on(event, (payload: unknown, ack?: AckFn) => {
        const reply: AckFn = typeof ack === 'function' ? ack : () => {};
        if (!limiter.take()) return reply({ ok: false, code: 'RATE_LIMIT', message: 'Thao tác quá nhanh' });
        reply(dispatch(rooms, data, hooks, event, payload));
      });
    socket.on('disconnect', () => {
      if (data.code && data.playerId) rooms.disconnect(data.code, data.playerId);
    });
  });
}

/** Gửi RoomView đã cá nhân hóa cho từng socket trong phòng. */
export async function broadcastRoom(io: Server, rooms: RoomManager, code: string) {
  if (!rooms.rooms.has(code)) return;
  const sockets = await io.in(code).fetchSockets();
  for (const s of sockets) {
    const d = s.data as ConnSession;
    if (d.code !== code || !d.playerId) continue;
    try {
      s.emit('room:state', rooms.view(code, d.playerId));
    } catch {
      /* người chơi đã bị xóa khỏi phòng */
    }
  }
}
