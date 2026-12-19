import { newRoomCode } from '../../apps/server/src/security/tokens';
import { RateLimiter } from '../../apps/server/src/security/rateLimit';
import { json, type Env } from './env';

export { GameRoom } from './GameRoom';
export { AdminStore } from './AdminStore';

/** Mã phòng: 6 ký tự trong bảng chữ của newRoomCode (không có I, O, 0, 1). */
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

/** Giới hạn tốc độ vào phòng theo IP (trong một isolate; đủ để chặn spam đơn giản). */
const enterLimits = new Map<string, RateLimiter>();
function allowEnter(ip: string) {
  if (enterLimits.size > 5000) enterLimits.clear();
  let lim = enterLimits.get(ip);
  if (!lim) enterLimits.set(ip, (lim = new RateLimiter(10, 1)));
  return lim.take();
}

const withSecurityHeaders = (res: Response) => {
  if (res.status === 101) return res;
  const r = new Response(res.body, res);
  r.headers.set('x-content-type-options', 'nosniff');
  r.headers.set('referrer-policy', 'no-referrer');
  return r;
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === '/api/health') return json({ ok: true, runtime: 'cloudflare' });

    // Vào phòng: chọn Durable Object theo mã phòng rồi gọi RPC.
    const enter = /^\/api\/rooms\/(create|join|demo)$/.exec(path);
    if (enter) {
      if (req.method !== 'POST') return json({ ok: false, code: 'BAD_REQUEST', message: 'Chỉ nhận POST' }, 405);
      if (!allowEnter(req.headers.get('cf-connecting-ip') ?? '?')) return json({ ok: false, code: 'RATE_LIMIT', message: 'Thao tác quá nhanh' }, 429);
      const text = await req.text();
      if (text.length > 4096) return json({ ok: false, code: 'BAD_REQUEST', message: 'Dữ liệu quá lớn' }, 413);
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(text || '{}');
        if (!body || typeof body !== 'object') throw new Error();
      } catch {
        return json({ ok: false, code: 'BAD_REQUEST', message: 'Dữ liệu không hợp lệ' }, 400);
      }
      const kind = enter[1] as 'create' | 'join' | 'demo';
      if (kind === 'join') {
        const code = String(body.code ?? '').trim().toUpperCase();
        if (!CODE_RE.test(code)) return json({ ok: false, code: 'NO_ROOM', message: 'Không tìm thấy phòng' });
        return json(await env.ROOMS.get(env.ROOMS.idFromName(code)).enter('join', body, code));
      }
      for (let i = 0; i < 5; i++) {
        const code = newRoomCode();
        const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).enter(kind, body, code);
        if (!res.ok && res.code === 'CODE_TAKEN') continue;
        return json(res);
      }
      return json({ ok: false, code: 'INTERNAL', message: 'Không tạo được mã phòng, thử lại' }, 503);
    }

    // WebSocket của một phòng → đúng Durable Object của phòng đó.
    const ws = /^\/ws\/([A-Za-z0-9]{6})\/?$/.exec(path);
    if (ws) {
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Cần WebSocket', { status: 426 });
      const code = ws[1].toUpperCase();
      if (!CODE_RE.test(code)) return new Response('Không tìm thấy phòng', { status: 404 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }

    // Admin thẻ + ảnh upload.
    if (path.startsWith('/api/admin/') || path === '/api/cards/overrides' || path === '/api/pawns/overrides' || path.startsWith('/card-art/'))
      return withSecurityHeaders(await env.ADMIN.get(env.ADMIN.idFromName('admin')).fetch(req));

    if (path.startsWith('/api/')) return json({ ok: false, message: 'Không tìm thấy' }, 404);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
