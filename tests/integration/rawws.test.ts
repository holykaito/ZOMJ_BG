import { afterEach, describe, expect, it } from 'vitest';
import type { Ack, RoomView, SessionInfo } from '@zomj/game-core';
import { RoomManager } from '../../apps/server/src/rooms/RoomManager';
import { startServer } from './helpers';

/** Client WebSocket thuần (giao thức chung Node `/ws/:code` và Cloudflare Durable Object). */
class RawClient {
  ws: WebSocket;
  state: RoomView | null = null;
  private id = 0;
  private pend = new Map<number, (a: Ack) => void>();
  private waiters: Array<() => void> = [];
  constructor(url: string, code: string) {
    this.ws = new WebSocket(`${url.replace('http', 'ws')}/ws/${code}`);
    this.ws.onmessage = (e) => {
      const f = JSON.parse(String(e.data));
      if (f.ev === 'room:state') {
        this.state = f.v;
        this.waiters.slice().forEach((w) => w());
      } else this.pend.get(f.id)?.(f.ack);
    };
  }
  open() {
    return new Promise<void>((r) => (this.ws.readyState === WebSocket.OPEN ? r() : this.ws.addEventListener('open', () => r(), { once: true })));
  }
  call<T = unknown>(ev: string, p: unknown = {}): Promise<Ack<T>> {
    return new Promise((r) => {
      this.pend.set(++this.id, r as (a: Ack) => void);
      this.ws.send(JSON.stringify({ id: this.id, ev, p }));
    });
  }
  waitFor(pred: (v: RoomView) => boolean, ms = 5000) {
    return new Promise<RoomView>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), ms);
      const check = () => {
        if (this.state && pred(this.state)) {
          clearTimeout(t);
          this.waiters = this.waiters.filter((w) => w !== check);
          resolve(this.state);
        }
      };
      this.waiters.push(check);
      check();
    });
  }
}

const post = async (url: string, kind: string, body: unknown) => (await (await fetch(`${url}/api/rooms/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()) as Ack<SessionInfo>;

let stop: (() => Promise<void>) | null = null;
afterEach(async () => {
  await stop?.();
  stop = null;
});

describe('WebSocket thuần /ws/:code + vào phòng qua HTTP', () => {
  it('tạo/vào phòng qua HTTP, resume qua WS, nhận state, chơi được, lệnh vào phòng bị chặn trên WS', async () => {
    const { app, url } = await startServer();
    stop = app.close;
    const host = await post(url, 'create', { name: 'Chủ' });
    expect(host.ok).toBe(true);
    if (!host.ok) return;
    const guest = await post(url, 'join', { code: host.data.code, name: 'Khách' });
    expect(guest.ok).toBe(true);
    if (!guest.ok) return;
    // Chưa mở WebSocket: ghế ở trạng thái chờ kết nối.
    expect(app.rooms.isOnline(host.data.code, host.data.playerId)).toBe(false);

    const a = new RawClient(url, host.data.code);
    const b = new RawClient(url, host.data.code);
    await Promise.all([a.open(), b.open()]);
    expect((await a.call('room:resume', host.data)).ok).toBe(true);
    expect((await b.call('room:resume', guest.data)).ok).toBe(true);
    await a.waitFor((v) => v.seats.length === 2 && v.seats.every((s) => s.online));
    expect((await a.call('room:create', { name: 'x' })).ok).toBe(false);

    expect((await b.call('room:ready', { ready: true })).ok).toBe(true);
    expect((await a.call('room:start')).ok).toBe(true);
    const v = await b.waitFor((s) => !!s.game);
    const cur = v.game!.currentPlayerId === host.data.playerId ? a : b;
    const res = await cur.call<{ version: number }>('game:action', { actionId: crypto.randomUUID(), expectedVersion: v.game!.version, action: { type: 'roll' } });
    expect(res.ok, JSON.stringify(res) + v.game!.phase).toBe(true);
    await a.waitFor((s) => s.game!.version > v.game!.version);
    a.ws.close();
    b.ws.close();
  });

  it('resume sai phòng (khác mã trên URL) hoặc sai token bị từ chối; mã phòng ngoài URL không mở được', async () => {
    const { app, url } = await startServer();
    stop = app.close;
    const h = await post(url, 'create', { name: 'A' });
    const other = await post(url, 'create', { name: 'B' });
    if (!h.ok || !other.ok) throw new Error('create failed');
    const c = new RawClient(url, h.data.code);
    await c.open();
    expect(await c.call('room:resume', other.data)).toMatchObject({ code: 'BAD_TOKEN' });
    expect(await c.call('room:resume', { ...h.data, token: 'x'.repeat(32) })).toMatchObject({ code: 'BAD_TOKEN' });
    expect(await c.call('room:ready', { ready: true })).toMatchObject({ code: 'NO_SESSION' });
    c.ws.close();
  });

  it('demo qua HTTP: bot chờ tới khi người thật kết nối WebSocket rồi mới chơi', async () => {
    const { app, url } = await startServer({ botMs: 20, actionMs: 150, offlineActionMs: 150 });
    stop = app.close;
    const d = await post(url, 'demo', { name: 'Solo', bots: 2 });
    if (!d.ok) throw new Error('demo failed');
    const c = new RawClient(url, d.data.code);
    await c.open();
    expect((await c.call('room:resume', d.data)).ok).toBe(true);
    // Trước khi người thật kết nối, ván không tự chạy quá lượt của họ; sau khi kết nối thì bot/timer chạy tiếp.
    const v = await c.waitFor((s) => !!s.game);
    await c.waitFor((s) => s.game!.version > v.game!.version + 3, 8000);
    c.ws.close();
  });
});

describe('RoomManager: nextWake/tick (lưới an toàn khi timer bị mất — Durable Object)', () => {
  it('tick chạy hành động mặc định khi đã quá hạn, nextWake trả về hạn đó', () => {
    const rooms = new RoomManager({ store: null, lobbyGraceMs: 1000, actionMs: 60_000, pickMs: 0, onChange: () => {} });
    const s = rooms.createRoom('A');
    rooms.connect(s.code, s.playerId);
    rooms.addBot(s.code, s.playerId);
    rooms.startGame(s.code, s.playerId);
    const g = rooms.getGame(s.code)!;
    const wake = rooms.nextWake(s.code);
    expect(wake).toBe(g.deadline);
    const v = g.version;
    rooms.tick(s.code, wake! - 1);
    expect(rooms.getGame(s.code)!.version).toBe(v);
    rooms.tick(s.code, wake! + 1);
    expect(rooms.getGame(s.code)!.version).toBeGreaterThan(v);
    rooms.dispose();
  });

  it('ghế vào qua HTTP mà không bao giờ kết nối thì bị dọn khỏi lobby', () => {
    const rooms = new RoomManager({ store: null, lobbyGraceMs: 1000, pickMs: 0, onChange: () => {} });
    const h = rooms.createRoom('A');
    rooms.connect(h.code, h.playerId);
    const g = rooms.joinRoom(h.code, 'B');
    rooms.markPending(h.code, g.playerId);
    const wake = rooms.nextWake(h.code)!;
    expect(wake).toBeGreaterThan(Date.now());
    rooms.tick(h.code, wake + 1);
    expect(rooms.getRoom(h.code).seats.map((x) => x.name)).toEqual(['A']);
    rooms.dispose();
  });

  it('rehydrate giữ hạn chọn nhân vật và đếm lại kết nối', () => {
    const rooms = new RoomManager({ store: null, lobbyGraceMs: 1000, pickMs: 30_000, onChange: () => {} });
    const h = rooms.createRoom('A');
    rooms.connect(h.code, h.playerId);
    rooms.addBot(h.code, h.playerId);
    rooms.startGame(h.code, h.playerId);
    const rec = structuredClone(rooms.getRoom(h.code));
    rooms.dispose();
    const fresh = new RoomManager({ store: null, lobbyGraceMs: 1000, pickMs: 30_000, onChange: () => {} });
    fresh.rehydrate(rec, new Map([[h.playerId, 1]]));
    expect(fresh.getRoom(h.code).status).toBe('picking');
    expect(fresh.isOnline(h.code, h.playerId)).toBe(true);
    expect(fresh.nextWake(h.code)).toBe(rec.pick!.deadline);
    fresh.dispose();
  });
});
