import { useEffect, useState } from 'react';
import { CARD_BY_ID, CHARACTER_BY_ID } from '@zomj/game-core';
import { PickScreen } from './features/pick/PickScreen';
import { AdminCards } from './features/admin/AdminCards';
import { useGameClient } from './net/useGameClient';
import { Home } from './features/home/Home';
import { Lobby } from './features/lobby/Lobby';
import { GameScreen } from './features/game/GameScreen';
import { Rich } from './components/Rich';
import { setMusicMode } from './audio/sound';
import { AudioPanel } from './audio/AudioPanel';
import { sceneStyle } from './assets/registry';
import { ChatDock } from './components/Chat';

/** Gộp metadata/ảnh cosmetic từ server (manifest) vào bản định nghĩa thẻ phía client. */
function useCardOverrides() {
  const [, setN] = useState(0);
  useEffect(() => {
    fetch('/api/cards/overrides')
      .then((r) => (r.ok ? r.json() : {}))
      .then((m: Record<string, Record<string, unknown>>) => {
        for (const [id, o] of Object.entries(m)) {
          const d = CARD_BY_ID.get(id) as unknown as Record<string, unknown> | undefined;
          if (!d) continue;
          for (const k of ['displayName', 'effectText', 'roles'] as const) if (o[k] !== undefined) d[k] = o[k];
          if (typeof o.imageUrl === 'string') d.imageUrl = o.imageUrl;
        }
        setN((n) => n + 1);
      })
      .catch(() => undefined);
    fetch('/api/pawns/overrides')
      .then((r) => (r.ok ? r.json() : {}))
      .then((m: Record<string, { imageUrl?: string }>) => {
        for (const [id, o] of Object.entries(m)) {
          const c = CHARACTER_BY_ID.get(id) as unknown as { image: string | null } | undefined;
          if (c && typeof o.imageUrl === 'string') c.image = o.imageUrl;
        }
        setN((n) => n + 1);
      })
      .catch(() => undefined);
  }, []);
}

export function App() {
  useCardOverrides();
  if (location.pathname === '/admin') return <AdminCards />;
  return <Game />;
}

function Game() {
  const client = useGameClient();
  const { room, session, error, conn, resuming } = client;
  const inGame = !!(session && room?.game);
  useEffect(() => {
    if (!inGame) setMusicMode('lobby');
  }, [inGame]);

  let body;
  if (session && room && room.game) body = <GameScreen client={client} room={room} myId={session.playerId} />;
  else if (session && room && room.status === 'picking' && room.pick) body = <PickScreen client={client} room={room} myId={session.playerId} />;
  else if (session && room) body = <Lobby client={client} room={room} myId={session.playerId} />;
  else if (session) body = <div className="center-msg scene-bg" style={sceneStyle('lobby')}>{resuming ? 'Đang kết nối lại phòng…' : 'Đang vào phòng…'}</div>;
  else body = <Home client={client} />;

  return (
    <>
      {conn !== 'online' && (
        <div className="conn-banner" role="status">
          {conn === 'connecting' ? 'Đang kết nối máy chủ…' : 'Mất kết nối — đang thử lại…'}
        </div>
      )}
      {error && (
        <div className="toast" role="alert" onClick={client.clearError}>
          <Rich>{error}</Rich> <button aria-label="Đóng thông báo">✕</button>
        </div>
      )}
      {!inGame && <AudioPanel className="floating" />}
      {body}
      {session && room && <ChatDock client={client} room={room} myId={session.playerId} />}
    </>
  );
}
