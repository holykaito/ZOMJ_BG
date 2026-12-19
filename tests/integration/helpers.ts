import { io as ioc, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { createApp, type App, type AppOptions } from '../../apps/server/src/app';
import type { Ack, GameAction, RoomView, SessionInfo } from '@zomj/game-core';

export async function startServer(opts: Partial<AppOptions> = {}) {
  const app = createApp({ dbPath: ':memory:', lobbyGraceMs: 300, pickMs: 0, ...opts });
  await new Promise<void>((r) => app.http.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  return { app, url };
}

export class TestClient {
  socket: Socket;
  state: RoomView | null = null;
  session: SessionInfo | null = null;
  private waiters: Array<() => void> = [];

  constructor(url: string) {
    this.socket = ioc(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.on('room:state', (v: RoomView) => {
      this.state = v;
      this.waiters.slice().forEach((w) => w());
    });
  }
  async connected() {
    if (this.socket.connected) return;
    await new Promise<void>((r) => this.socket.once('connect', () => r()));
  }
  emit<T = unknown>(event: string, payload: unknown = {}): Promise<Ack<T>> {
    return new Promise((r) => this.socket.emit(event, payload, r));
  }
  async must<T = unknown>(event: string, payload: unknown = {}): Promise<T> {
    const res = await this.emit<T>(event, payload);
    if (!res.ok) throw new Error(`${event}: ${res.code} ${res.message}`);
    return res.data;
  }
  waitFor(pred: (v: RoomView) => boolean, ms = 10000): Promise<RoomView> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (this.state && pred(this.state)) {
          this.waiters = this.waiters.filter((w) => w !== check);
          clearTimeout(t);
          resolve(this.state);
        }
      };
      const t = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== check);
        reject(new Error('waitFor timeout'));
      }, ms);
      this.waiters.push(check);
      check();
    });
  }
  act(action: GameAction, actionId = randomUUID()) {
    return this.emit('game:action', { actionId, expectedVersion: this.state!.game!.version, action });
  }
  close() {
    this.socket.close();
  }
}

export async function setupRoom(url: string, n: number) {
  const clients = Array.from({ length: n }, () => new TestClient(url));
  await Promise.all(clients.map((c) => c.connected()));
  const host = clients[0];
  host.session = await host.must<SessionInfo>('room:create', { name: 'Chủ phòng' });
  const code = host.session.code;
  await host.must('room:settings', { maxPlayers: Math.max(n, 2) });
  for (let i = 1; i < n; i++) {
    clients[i].session = await clients[i].must<SessionInfo>('room:join', { code, name: `Khách ${i}` });
    await clients[i].must('room:ready', { ready: true });
  }
  await host.waitFor((v) => v.seats.length === n && v.seats.every((s) => s.ready || s.isHost));
  return { clients, host, code };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
