import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { SessionInfo } from '@zomj/game-core';
import type { RoomManager } from '../rooms/RoomManager';
import { RateLimiter } from '../security/rateLimit';
import { ENTER_EVENTS, dispatch, parseFrame, type ConnSession, type ServerFrame } from './dispatch';

/**
 * WebSocket thuần ở `/ws/:code` — cùng giao thức với bản Cloudflare (Durable Object),
 * để một bản client chạy được trên cả hai.
 */
export class RawWsHub {
  private wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  private conns = new Map<WebSocket, ConnSession>();

  constructor(http: HttpServer, private rooms: RoomManager) {
    http.on('upgrade', (req, socket, head) => {
      const m = /^\/ws\/([A-Za-z0-9]{4,8})\/?(?:\?.*)?$/.exec(req.url ?? '');
      if (!m) return; // để Socket.IO xử lý /socket.io
      this.wss.handleUpgrade(req, socket, head, (ws) => this.accept(ws, m[1].toUpperCase()));
    });
  }

  private accept(ws: WebSocket, pathCode: string) {
    const conn: ConnSession = {};
    const limiter = new RateLimiter();
    this.conns.set(ws, conn);
    const send = (f: ServerFrame) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(f));
    const hooks = {
      bind: (s: SessionInfo) => {
        if (conn.code && conn.playerId) this.rooms.disconnect(conn.code, conn.playerId);
        conn.code = s.code;
        conn.playerId = s.playerId;
        this.rooms.connect(s.code, s.playerId);
      },
      unbind: () => {
        conn.code = conn.playerId = undefined;
      },
    };
    ws.on('message', (raw) => {
      const f = parseFrame(raw.toString());
      if (!f) return;
      if (!limiter.take()) return send({ id: f.id, ack: { ok: false, code: 'RATE_LIMIT', message: 'Thao tác quá nhanh' } });
      // Kết nối thuộc về đúng một phòng (theo URL), giống Durable Object.
      const p = f.p as { code?: unknown } | undefined;
      if (f.ev === 'room:resume' && String(p?.code ?? '').toUpperCase() !== pathCode)
        return send({ id: f.id, ack: { ok: false, code: 'BAD_TOKEN', message: 'Phiên không hợp lệ hoặc đã hết hạn' } });
      send({ id: f.id, ack: dispatch(this.rooms, conn, hooks, f.ev, f.p, { allow: (e) => !(ENTER_EVENTS as readonly string[]).includes(e) }) });
    });
    ws.on('close', () => {
      this.conns.delete(ws);
      if (conn.code && conn.playerId) this.rooms.disconnect(conn.code, conn.playerId);
    });
    ws.on('error', () => ws.close());
  }

  broadcast(code: string) {
    if (!this.rooms.rooms.has(code)) return;
    for (const [ws, c] of this.conns) {
      if (c.code !== code || !c.playerId || ws.readyState !== ws.OPEN) continue;
      try {
        ws.send(JSON.stringify({ ev: 'room:state', v: this.rooms.view(code, c.playerId) } satisfies ServerFrame));
      } catch {
        /* người chơi đã bị xóa khỏi phòng */
      }
    }
  }

  close() {
    for (const ws of this.conns.keys()) ws.terminate();
    this.wss.close();
  }
}
