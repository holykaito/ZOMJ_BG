import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Ack, GameAction, RoomSettings, RoomView, SessionInfo } from '@zomj/game-core';

/**
 * Phiên lưu sessionStorage (theo tab, giữ khi refresh). Chỉ là khóa kết nối lại;
 * nguồn sự thật luôn là server.
 *
 * Giao thức (chung cho server Node và Cloudflare Durable Object):
 *  - Vào phòng: POST /api/rooms/{create|join|demo} → SessionInfo.
 *  - Sau đó mở WebSocket /ws/<mã> (mỗi phòng một kết nối), gửi room:resume, rồi mọi lệnh khác
 *    dưới dạng {id, ev, p} → {id, ack}; server đẩy {ev:'room:state', v}.
 */
const SESSION_KEY = 'zomj.session';
const loadSession = (): SessionInfo | null => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null;
  }
};
const saveSession = (s: SessionInfo | null) => (s ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) : sessionStorage.removeItem(SESSION_KEY));

export type ConnState = 'connecting' | 'online' | 'offline';

const newActionId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const OFFLINE: Ack<never> = { ok: false, code: 'OFFLINE', message: 'Mất kết nối máy chủ' };
/** Lỗi resume khiến phiên cũ vô dụng (không thử lại). */
const FATAL_RESUME = new Set(['BAD_TOKEN', 'NO_ROOM', 'BAD_REQUEST']);

type Pending = { resolve: (a: Ack<any>) => void; timer: ReturnType<typeof setTimeout> };

async function postEnter<T>(kind: 'create' | 'join' | 'demo', payload: unknown): Promise<Ack<T>> {
  try {
    const r = await fetch(`/api/rooms/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = (await r.json().catch(() => null)) as Ack<T> | null;
    return j ?? { ok: false, code: 'HTTP', message: `Lỗi máy chủ (${r.status})` };
  } catch {
    return OFFLINE;
  }
}

export function useGameClient() {
  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<number, Pending>());
  const seq = useRef(0);
  const [conn, setConn] = useState<ConnState>(() => (loadSession() ? 'connecting' : 'online'));
  const [room, setRoom] = useState<RoomView | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(loadSession);
  const [error, setError] = useState<string | null>(null);
  const [resuming, setResuming] = useState<boolean>(() => !!loadSession());
  const roomRef = useRef<RoomView | null>(null);
  roomRef.current = room;

  const send = useCallback(<T,>(ws: WebSocket | null, event: string, payload: unknown = {}): Promise<Ack<T>> => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.resolve(OFFLINE);
    const id = ++seq.current;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.current.delete(id);
        resolve({ ok: false, code: 'TIMEOUT', message: 'Máy chủ không phản hồi' });
      }, 8000);
      pending.current.set(id, { resolve, timer });
      ws.send(JSON.stringify({ id, ev: event, p: payload }));
    });
  }, []);

  const call = useCallback(<T,>(event: string, payload: unknown = {}) => send<T>(wsRef.current, event, payload), [send]);

  const report = useCallback(<T,>(res: Ack<T>) => {
    if (!res.ok) setError(res.message);
    return res;
  }, []);

  // Một WebSocket cho phòng hiện tại; tự kết nối lại (lùi dần) khi rớt mạng.
  const code = session?.code ?? null;
  useEffect(() => {
    if (!code) {
      setConn('online');
      return;
    }
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    const failAll = () => {
      for (const [id, p] of pending.current) {
        clearTimeout(p.timer);
        p.resolve(OFFLINE);
        pending.current.delete(id);
      }
    };
    const open = () => {
      if (stopped) return;
      setConn((c) => (c === 'online' ? 'connecting' : c));
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}/ws/${encodeURIComponent(code)}`);
      wsRef.current = ws;
      ws.onopen = async () => {
        const saved = loadSession();
        if (!saved || saved.code !== code) return ws.close();
        setResuming(true);
        const res = await send<SessionInfo>(ws, 'room:resume', saved);
        setResuming(false);
        if (stopped) return;
        if (res.ok) {
          attempt = 0;
          setConn('online');
        } else if (FATAL_RESUME.has(res.code)) {
          stopped = true;
          saveSession(null);
          setSession(null);
          setRoom(null);
          setError('Không thể vào lại phòng cũ: ' + res.message);
          ws.close();
        } else ws.close();
      };
      ws.onmessage = (e) => {
        let f: { id?: number; ack?: Ack; ev?: string; v?: RoomView };
        try {
          f = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (f.ev === 'room:state' && f.v) setRoom(f.v);
        else if (typeof f.id === 'number' && f.ack) {
          const p = pending.current.get(f.id);
          if (p) {
            clearTimeout(p.timer);
            pending.current.delete(f.id);
            p.resolve(f.ack);
          }
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        failAll();
        if (stopped) return;
        setConn('offline');
        retry = setTimeout(open, Math.min(5000, 400 * 2 ** attempt++));
      };
    };
    open();
    return () => {
      stopped = true;
      clearTimeout(retry);
      const ws = wsRef.current;
      wsRef.current = null;
      ws?.close();
      failAll();
    };
  }, [code, send]);

  const enter = useCallback(
    async (kind: 'create' | 'join' | 'demo', payload: unknown) => {
      const res = report(await postEnter<SessionInfo>(kind, payload));
      if (res.ok) {
        saveSession(res.data);
        setRoom(null);
        setSession(res.data);
        setError(null);
      }
      return res.ok;
    },
    [report],
  );

  const forget = useCallback(() => {
    saveSession(null);
    setSession(null);
    setRoom(null);
  }, []);

  const api = useMemo(
    () => ({
      createRoom: (name: string) => enter('create', { name }),
      playDemo: (name: string, bots: number) => enter('demo', { name, bots }),
      pickCharacter: async (characterId: string) => void report(await call('room:pick', { characterId })),
      addBot: async () => void report(await call('room:addBot')),
      removeBot: async (botId: string) => void report(await call('room:removeBot', { botId })),
      joinRoom: (code: string, name: string) => enter('join', { code: code.trim().toUpperCase(), name }),
      leaveRoom: async () => {
        const res = report(await call('room:leave'));
        if (res.ok) forget();
      },
      /** Đợt 6: thoát trận đang chơi = bị xử thua; sau đó về trang chủ. */
      leaveGame: async () => {
        const res = report(await call('game:leave'));
        if (res.ok || res.code === 'ALREADY_OUT' || res.code === 'NOT_PLAYING') forget();
      },
      /** Rời giao diện phòng đã kết thúc (không cần server). */
      forget,
      setReady: async (ready: boolean) => void report(await call('room:ready', { ready })),
      updateSettings: async (patch: Partial<RoomSettings>) => void report(await call('room:settings', patch)),
      start: async () => void report(await call('room:start')),
      act: async (action: GameAction) => {
        const v = roomRef.current?.game?.version;
        if (v === undefined) return;
        const res = await call('game:action', { actionId: newActionId(), expectedVersion: v, action });
        if (!res.ok && res.code !== 'STALE_VERSION') setError(res.message);
      },
      /** Chat trong phòng; trả true nếu server nhận. */
      sendChat: async (text: string) => report(await call('room:chat', { text })).ok,
      clearError: () => setError(null),
    }),
    [call, enter, forget, report],
  );

  return { conn, room, session, error, resuming, ...api };
}

export type GameClient = ReturnType<typeof useGameClient>;
