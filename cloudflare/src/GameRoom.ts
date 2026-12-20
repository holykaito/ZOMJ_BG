import { DurableObject } from 'cloudflare:workers';
import { CreateRoomSchema, type Ack, type GameState, type SessionInfo } from '@zomj/game-core';
import { RoomError, RoomManager } from '../../apps/server/src/rooms/RoomManager';
import { DemoSchema, ENTER_EVENTS, dispatch, enterViaHttp, parseFrame, type ConnSession, type ServerFrame } from '../../apps/server/src/sockets/dispatch';
import { RateLimiter } from '../../apps/server/src/security/rateLimit';
import { DoRoomStore } from './roomStore';
import type { Env } from './env';

/** Phòng không có hoạt động lẫn kết nối quá lâu thì xóa hẳn (giống bản Node bỏ snapshot > 24h). */
const IDLE_WIPE_MS = 24 * 3600 * 1000;
/** Alarm chỉ là lưới an toàn cho setTimeout (khi object bị ngủ đông/dời đi), nên đặt trễ hơn hạn một chút. */
const ALARM_SLACK_MS = 1500;

/** Dữ liệu gắn với từng WebSocket, còn nguyên sau khi object ngủ đông. */
interface Attachment extends ConnSession {
  pathCode: string;
}

/**
 * Một phòng chơi = một Durable Object (tên = mã phòng). Dùng lại nguyên RoomManager + game-core
 * của bản Node; chỉ thay lớp vận chuyển (WebSocket Hibernation API) và nơi lưu (SQLite của object).
 */
export class GameRoom extends DurableObject<Env> {
  private store: DoRoomStore;
  private rooms: RoomManager;
  private code: string | null = null;
  private alarmAt: number | null = null;
  private limiters = new WeakMap<WebSocket, RateLimiter>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.store = new DoRoomStore(ctx.storage.sql);
    this.rooms = new RoomManager({
      store: this.store,
      lobbyGraceMs: Number(env.LOBBY_RECONNECT_GRACE_SECONDS ?? 60) * 1000,
      pickMs: env.PICK_SECONDS !== undefined && env.PICK_SECONDS !== '' ? Number(env.PICK_SECONDS) * 1000 : undefined,
      pacing: env.PACING !== '0',
      forfeitMs: env.FORFEIT_SECONDS ? Number(env.FORFEIT_SECONDS) * 1000 : undefined,
      onChange: (code) => this.onChange(code),
    });
    void ctx.blockConcurrencyWhile(async () => {
      this.alarmAt = await ctx.storage.getAlarm();
      const room = this.store.loadOne();
      if (!room) return;
      if (room.game && !Array.isArray((room.game as Partial<GameState>).eventDeck?.drawPile)) {
        console.warn(`[zomj] Bỏ phòng ${room.code}: snapshot phiên bản cũ`);
        await this.wipe();
        return;
      }
      this.code = room.code;
      this.rooms.rehydrate(room, this.liveCounts());
      this.ensureAlarm();
    });
  }

  // ---------- vào phòng (RPC từ Worker) ----------

  /** create/demo: tạo phòng với mã = tên object. join: vào phòng có sẵn. */
  async enter(kind: 'create' | 'join' | 'demo', payload: unknown, code: string): Promise<Ack<SessionInfo>> {
    try {
      if (kind === 'join') return enterViaHttp(this.rooms, 'room:join', { ...(payload as object), code }) as Ack<SessionInfo>;
      if (this.rooms.rooms.size) return { ok: false, code: 'CODE_TAKEN', message: 'Mã phòng đã tồn tại' };
      const parsed = (kind === 'create' ? CreateRoomSchema : DemoSchema).safeParse(payload ?? {});
      if (!parsed.success) return { ok: false, code: 'BAD_REQUEST', message: 'Dữ liệu không hợp lệ' };
      const p = parsed.data as { name: string; bots?: number };
      const s = kind === 'create' ? this.rooms.createRoom(p.name, code) : this.rooms.createDemo(p.name, p.bots ?? 1, code);
      this.code = code;
      this.rooms.markPending(code, s.playerId);
      return { ok: true, data: s };
    } catch (e) {
      if (e instanceof RoomError) return { ok: false, code: e.code, message: e.message };
      console.error('[zomj] enter', e);
      return { ok: false, code: 'INTERNAL', message: 'Lỗi máy chủ' };
    } finally {
      this.ensureAlarm();
    }
  }

  // ---------- WebSocket ----------

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Cần WebSocket', { status: 426 });
    const pathCode = (/^\/ws\/([A-Za-z0-9]+)/.exec(new URL(request.url).pathname)?.[1] ?? '').toUpperCase();
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ pathCode } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const f = parseFrame(typeof message === 'string' ? message : null);
    if (!f) return;
    const send = (frame: ServerFrame) => {
      try {
        ws.send(JSON.stringify(frame));
      } catch {
        /* socket đã đóng */
      }
    };
    let limiter = this.limiters.get(ws);
    if (!limiter) this.limiters.set(ws, (limiter = new RateLimiter()));
    if (!limiter.take()) return send({ id: f.id, ack: { ok: false, code: 'RATE_LIMIT', message: 'Thao tác quá nhanh' } });

    const att = (ws.deserializeAttachment() ?? { pathCode: '' }) as Attachment;
    // Mỗi WebSocket chỉ thuộc về phòng của object này.
    if (f.ev === 'room:resume' && String((f.p as { code?: unknown } | undefined)?.code ?? '').toUpperCase() !== att.pathCode)
      return send({ id: f.id, ack: { ok: false, code: 'BAD_TOKEN', message: 'Phiên không hợp lệ hoặc đã hết hạn' } });
    const conn: ConnSession = { code: att.code, playerId: att.playerId };
    const hooks = {
      bind: (s: SessionInfo) => {
        if (att.code && att.playerId) this.rooms.disconnect(att.code, att.playerId);
        att.code = s.code;
        att.playerId = s.playerId;
        ws.serializeAttachment(att); // trước connect() để bản broadcast đầu tiên tới được socket này
        this.rooms.connect(s.code, s.playerId);
      },
      unbind: () => {
        delete att.code;
        delete att.playerId;
        ws.serializeAttachment(att);
      },
    };
    const ack = dispatch(this.rooms, conn, hooks, f.ev, f.p, { allow: (e) => !(ENTER_EVENTS as readonly string[]).includes(e) });
    send({ id: f.id, ack });
    this.ensureAlarm();
  }

  async webSocketClose(ws: WebSocket, code: number) {
    this.dropSocket(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      /* đã đóng */
    }
  }

  async webSocketError(ws: WebSocket) {
    this.dropSocket(ws);
  }

  private dropSocket(ws: WebSocket) {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (att?.code && att.playerId) {
      ws.serializeAttachment({ pathCode: att.pathCode });
      this.rooms.disconnect(att.code, att.playerId);
    }
    this.ensureAlarm();
  }

  /** Số kết nối còn sống theo người chơi (dựng lại sau khi object thức dậy). */
  private liveCounts() {
    const m = new Map<string, number>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att?.playerId && ws.readyState === WebSocket.OPEN) m.set(att.playerId, (m.get(att.playerId) ?? 0) + 1);
    }
    return m;
  }

  private onChange(code: string) {
    this.code = code;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att?.code !== code || !att.playerId) continue;
      try {
        ws.send(JSON.stringify({ ev: 'room:state', v: this.rooms.view(code, att.playerId) } satisfies ServerFrame));
      } catch {
        /* người chơi đã bị xóa hoặc socket đã đóng */
      }
    }
  }

  // ---------- hẹn giờ ----------

  async alarm() {
    this.alarmAt = null;
    const code = this.code;
    if (code && this.rooms.rooms.has(code)) {
      this.rooms.tick(code);
      if (Date.now() - this.store.updatedAt > IDLE_WIPE_MS && this.ctx.getWebSockets().length === 0) {
        await this.wipe();
        return;
      }
    }
    this.ensureAlarm();
  }

  /**
   * Bộ hẹn giờ chính vẫn là setTimeout của RoomManager. Alarm chỉ để đánh thức object nếu nó bị
   * dừng giữa chừng, và để dọn phòng bỏ hoang. Chỉ ghi alarm khi thực sự cần (mỗi lần ghi tính 1 row).
   */
  private ensureAlarm() {
    const code = this.code;
    if (!code) return;
    if (!this.rooms.rooms.has(code)) {
      void this.wipe();
      return;
    }
    const wake = this.rooms.nextWake(code);
    const idle = (this.store.updatedAt || Date.now()) + IDLE_WIPE_MS;
    const want = Math.min(wake === null ? Infinity : wake + ALARM_SLACK_MS, idle);
    if (this.alarmAt === null || this.alarmAt > want + 5000) {
      this.alarmAt = want;
      void this.ctx.storage.setAlarm(want);
    }
  }

  /** Xóa sạch phòng (hết người hoặc bỏ hoang): giải phóng dung lượng gói Free. */
  private async wipe() {
    this.code = null;
    this.alarmAt = null;
    this.rooms.dispose();
    this.rooms.rooms.clear();
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, 'room closed');
      } catch {
        /* bỏ qua */
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.store.reset();
  }
}
