import { z } from 'zod';
import {
  ActionEnvelopeSchema,
  ChatSchema,
  CreateRoomSchema,
  JoinRoomSchema,
  ReadySchema,
  ResumeSchema,
  SettingsSchema,
  type Ack,
  type SessionInfo,
} from '@zomj/game-core';
import { RoomError, type RoomManager } from '../rooms/RoomManager';

/**
 * Lớp lệnh dùng chung cho mọi kiểu kết nối (Socket.IO, WebSocket thuần trên Node,
 * WebSocket của Cloudflare Durable Object). Mọi payload được validate bằng Zod.
 */
export interface ConnSession {
  code?: string;
  playerId?: string;
}

export interface ConnHooks {
  /** Gắn kết nối vào phiên (đã kiểm tra token). */
  bind(s: SessionInfo): void;
  /** Gỡ kết nối khỏi phòng (sau room:leave). */
  unbind(): void;
}

export const DemoSchema = z.object({ name: z.string().max(40), bots: z.number().int().min(1).max(7) });

type Handler = { schema: z.ZodTypeAny; run: (rooms: RoomManager, conn: ConnSession, hooks: ConnHooks, p: any) => unknown };

const member = (conn: ConnSession) => {
  if (!conn.code || !conn.playerId) throw new RoomError('NO_SESSION', 'Bạn chưa vào phòng');
  return { code: conn.code, playerId: conn.playerId };
};

/** Lệnh vào phòng (tạo/vào/demo) — trên Cloudflare đi qua HTTP vì phải chọn Durable Object theo mã phòng trước. */
export const ENTER_EVENTS = ['room:create', 'room:join', 'room:demo'] as const;

const HANDLERS: Record<string, Handler> = {
  'room:create': { schema: CreateRoomSchema, run: (r, _c, h, { name }) => { const s = r.createRoom(name); h.bind(s); return s; } },
  'room:join': { schema: JoinRoomSchema, run: (r, _c, h, { code, name }) => { const s = r.joinRoom(code, name); h.bind(s); return s; } },
  'room:demo': { schema: DemoSchema, run: (r, _c, h, { name, bots }) => { const s = r.createDemo(name, bots); h.bind(s); return s; } },
  'room:resume': { schema: ResumeSchema, run: (r, _c, h, { code, playerId, token }) => { const s = r.resume(code, playerId, token); h.bind(s); return s; } },
  'room:leave': { schema: z.object({}), run: (r, c, h) => { const m = member(c); r.leave(m.code, m.playerId); h.unbind(); } },
  'room:ready': { schema: ReadySchema, run: (r, c, _h, { ready }) => { const m = member(c); r.setReady(m.code, m.playerId, ready); } },
  'room:settings': { schema: SettingsSchema, run: (r, c, _h, patch) => { const m = member(c); r.updateSettings(m.code, m.playerId, patch); } },
  'room:addBot': { schema: z.object({}), run: (r, c) => { const m = member(c); r.addBot(m.code, m.playerId); } },
  'room:removeBot': { schema: z.object({ botId: z.string().max(40) }), run: (r, c, _h, { botId }) => { const m = member(c); r.removeBot(m.code, m.playerId, botId); } },
  'room:pick': { schema: z.object({ characterId: z.string().max(40) }), run: (r, c, _h, { characterId }) => { const m = member(c); r.pickCharacter(m.code, m.playerId, characterId); } },
  'room:chat': { schema: ChatSchema, run: (r, c, _h, { text }) => { const m = member(c); r.chat(m.code, m.playerId, text); } },
  'room:start': { schema: z.object({}), run: (r, c) => { const m = member(c); r.startGame(m.code, m.playerId); } },
  'game:leave': { schema: z.object({}), run: (r, c) => { const m = member(c); r.leaveGame(m.code, m.playerId); } },
  'game:action': { schema: ActionEnvelopeSchema, run: (r, c, _h, env) => { const m = member(c); return r.act(m.code, m.playerId, env); } },
};

export const SOCKET_EVENTS = Object.keys(HANDLERS);

/** Chạy một lệnh, luôn trả Ack (không ném lỗi ra ngoài). */
export function dispatch(rooms: RoomManager, conn: ConnSession, hooks: ConnHooks, event: string, payload: unknown, opts: { allow?: (event: string) => boolean } = {}): Ack {
  const h = HANDLERS[event];
  if (!h || (opts.allow && !opts.allow(event))) return { ok: false, code: 'BAD_REQUEST', message: 'Lệnh không hợp lệ' };
  const parsed = h.schema.safeParse(payload ?? {});
  if (!parsed.success) return { ok: false, code: 'BAD_REQUEST', message: 'Dữ liệu không hợp lệ' };
  try {
    return { ok: true, data: h.run(rooms, conn, hooks, parsed.data) ?? null };
  } catch (e) {
    if (e instanceof RoomError) return { ok: false, code: e.code, message: e.message };
    console.error(`[zomj] ${event}`, e);
    return { ok: false, code: 'INTERNAL', message: 'Lỗi máy chủ' };
  }
}

/**
 * Vào phòng qua HTTP (create/join/demo). Người chơi chưa mở WebSocket nên được đánh dấu "đang chờ kết nối";
 * client sẽ mở `/ws/<code>` và gửi room:resume ngay sau đó.
 */
export function enterViaHttp(rooms: RoomManager, event: string, payload: unknown): Ack {
  if (!(ENTER_EVENTS as readonly string[]).includes(event)) return { ok: false, code: 'BAD_REQUEST', message: 'Lệnh không hợp lệ' };
  let bound: SessionInfo | null = null;
  const res = dispatch(rooms, {}, { bind: (s) => (bound = s), unbind: () => {} }, event, payload);
  if (res.ok && bound) rooms.markPending((bound as SessionInfo).code, (bound as SessionInfo).playerId);
  return res;
}

/** Khung tin nhắn WebSocket thuần (Node `/ws/:code` và Cloudflare). */
export type ClientFrame = { id: number; ev: string; p?: unknown };
export type ServerFrame = { id: number; ack: Ack } | { ev: 'room:state'; v: unknown };

export function parseFrame(raw: unknown): ClientFrame | null {
  if (typeof raw !== 'string' || raw.length > 64 * 1024) return null;
  try {
    const f = JSON.parse(raw);
    if (f && typeof f === 'object' && Number.isInteger(f.id) && typeof f.ev === 'string') return f as ClientFrame;
  } catch {
    /* bỏ qua */
  }
  return null;
}
