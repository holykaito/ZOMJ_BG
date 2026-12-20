import express from 'express';
import { createServer, type Server as HttpServer } from 'node:http';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { RoomManager } from './rooms/RoomManager';
import { broadcastRoom, registerSocketHandlers } from './sockets/handlers';
import { RawWsHub } from './sockets/rawWs';
import { enterViaHttp } from './sockets/dispatch';
import { RateLimiter } from './security/rateLimit';
import { RoomStore } from './storage/sqlite';
import { CHARACTER_BY_ID } from '@zomj/game-core';
import { CardAssets, cardAdminRouter } from './admin/cards';

export interface AppOptions {
  dbPath: string;
  lobbyGraceMs?: number;
  actionMs?: number;
  offlineActionMs?: number;
  botMs?: number;
  pickMs?: number;
  pacing?: boolean;
  forfeitMs?: number;
  /** Thư mục gốc repo (chứa assets/ và apps/client/dist). */
  rootDir?: string;
  /** Thư mục lưu ảnh thẻ + manifest (mặc định var/card-art cạnh DB). */
  cardArtDir?: string;
  adminToken?: string;
}

export interface App {
  http: HttpServer;
  io: Server;
  rooms: RoomManager;
  close(): Promise<void>;
}

const here = dirname(fileURLToPath(import.meta.url));
/** apps/server/src hoặc apps/server/dist -> gốc repo. */
export const DEFAULT_ROOT = resolve(here, '../../..');

export function createApp(opts: AppOptions): App {
  const root = opts.rootDir ?? DEFAULT_ROOT;
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  // Vào phòng qua HTTP (giao thức chung với bản Cloudflare); sau đó client mở WebSocket /ws/<mã>.
  const enterLimits = new Map<string, RateLimiter>();
  app.post('/api/rooms/:action(create|join|demo)', express.json({ limit: '4kb' }), (req, res) => {
    const ip = req.socket.remoteAddress ?? '?';
    if (enterLimits.size > 5000) enterLimits.clear();
    const lim = enterLimits.get(ip) ?? new RateLimiter(10, 1);
    enterLimits.set(ip, lim);
    if (!lim.take()) return void res.status(429).json({ ok: false, code: 'RATE_LIMIT', message: 'Thao tác quá nhanh' });
    res.json(enterViaHttp(rooms, `room:${(req.params as Record<string, string>).action}`, req.body));
  });
  // Asset tĩnh (ảnh vùng, placeholder) phục vụ offline từ repo.
  app.use('/assets', express.static(resolve(root, 'assets'), { fallthrough: false, maxAge: '1h' }));
  const assets = new CardAssets(opts.cardArtDir ?? (opts.dbPath === ':memory:' ? mkdtempSync(resolve(tmpdir(), 'zomj-art-')) : resolve(dirname(resolve(opts.dbPath)), 'card-art')));
  const pawns = new CardAssets(resolve(assets.dir, 'pawns'), (id) => CHARACTER_BY_ID.has(id), '/card-art/pawns');
  app.use('/card-art', (_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    next();
  }, express.static(assets.dir, { fallthrough: false, maxAge: '1h', index: false, dotfiles: 'deny', extensions: [] }));
  const clientDist = resolve(root, 'apps/client/dist');
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^\/(?!api|socket\.io|ws\/|assets|card-art).*/, (_req, res) => res.sendFile(resolve(clientDist, 'index.html')));
  }

  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 64 * 1024, cors: { origin: false }, destroyUpgrade: false });
  const store = new RoomStore(opts.dbPath);
  let hub: RawWsHub | undefined;
  const rooms = new RoomManager({
    store,
    lobbyGraceMs: opts.lobbyGraceMs ?? 60_000,
    actionMs: opts.actionMs,
    offlineActionMs: opts.offlineActionMs,
    botMs: opts.botMs,
    pickMs: opts.pickMs,
    pacing: opts.pacing,
    forfeitMs: opts.forfeitMs,
    onChange: (code) => {
      void broadcastRoom(io, rooms, code);
      hub?.broadcast(code);
    },
  });
  app.use('/api', cardAdminRouter({ assets, pawns, gameRunning: () => [...rooms.rooms.values()].some((r) => r.game && r.game.phase !== 'GAME_OVER'), token: opts.adminToken }));
  const restored = rooms.restore();
  if (restored) console.log(`[zomj] Khôi phục ${restored} phòng từ snapshot`);
  registerSocketHandlers(io, rooms);
  hub = new RawWsHub(http, rooms);

  return {
    http,
    io,
    rooms,
    close: () =>
      new Promise<void>((done) => {
        rooms.dispose();
        hub?.close();
        io.close(() => {
          store.close();
          done();
        });
      }),
  };
}
