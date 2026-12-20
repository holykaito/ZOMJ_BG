import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_MAX_LEN, SEAT_COLORS, type ChatMessage, type RoomView } from '@zomj/game-core';
import type { GameClient } from '../net/useGameClient';
import { PawnImg } from './Pawn';

const PREVIEW_MS = 4000;

/**
 * Chat giữa người chơi cùng phòng: nút nổi (có số tin chưa đọc) + khung chat gọn.
 * Nội dung luôn render dạng text (React tự escape) — không có HTML từ người chơi.
 */
export function ChatDock({ client, room, myId }: { client: GameClient; room: RoomView; myId: string }) {
  const chat = room.chat ?? [];
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const lastId = chat.at(-1)?.id ?? null;
  const [readId, setReadId] = useState<string | null>(lastId);
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const readIdx = readId ? chat.findIndex((m) => m.id === readId) : -1;
  const unread = open ? 0 : chat.slice(readIdx + 1).filter((m) => m.playerId !== myId).length;

  useEffect(() => {
    if (open) setReadId(lastId);
  }, [open, lastId]);

  // Tin mới của người khác khi khung đang đóng: hiện bong bóng xem trước vài giây.
  const seenRef = useRef(lastId);
  useEffect(() => {
    if (lastId === seenRef.current) return;
    seenRef.current = lastId;
    const m = chat.at(-1);
    if (!m || open || m.playerId === myId) return;
    setPreview(m);
    const t = window.setTimeout(() => setPreview((p) => (p?.id === m.id ? null : p)), PREVIEW_MS);
    return () => window.clearTimeout(t);
  }, [lastId]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = listRef.current;
    if (open && el) el.scrollTop = el.scrollHeight;
  }, [open, lastId]);

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const ok = await client.sendChat(t);
    setSending(false);
    if (ok) setText('');
    inputRef.current?.focus({ preventScroll: true });
  };

  const avatar = (playerId: string) => {
    const p = room.game?.players.find((x) => x.id === playerId);
    if (p) return { characterId: p.characterId ?? null, color: p.color };
    const s = room.seats.find((x) => x.playerId === playerId);
    return { characterId: s?.characterId ?? null, color: s ? SEAT_COLORS[s.seat] ?? '#888' : '#888' };
  };

  return (
    <div className={`chat-dock ${open ? 'open' : ''}`}>
      {open && (
        <section className="chat-panel" role="dialog" aria-label="Trò chuyện trong phòng">
          <header className="chat-head">
            <strong>Trò chuyện</strong>
            <button className="icon-btn chat-close" onClick={() => setOpen(false)} aria-label="Đóng khung chat">
              ✕
            </button>
          </header>
          <ol className="chat-list" ref={listRef} aria-live="polite">
            {chat.length === 0 && <li className="chat-empty">Chưa có tin nhắn. Chào mọi người một câu nhé!</li>}
            {chat.map((m) => {
              const a = avatar(m.playerId);
              const mine = m.playerId === myId;
              return (
                <li key={m.id} className={`chat-msg ${mine ? 'mine' : ''}`} style={{ ['--seat' as string]: a.color }}>
                  <span className="chat-av" aria-hidden>
                    <PawnImg characterId={a.characterId} color={a.color} />
                  </span>
                  <span className="chat-body">
                    <span className="chat-meta">
                      <span className="chat-name">{mine ? 'Bạn' : m.name}</span>
                      <time dateTime={new Date(m.at).toISOString()}>{new Date(m.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time>
                    </span>
                    <span className="chat-text">{m.text}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <form className="chat-form" onSubmit={submit}>
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX_LEN))}
              maxLength={CHAT_MAX_LEN}
              placeholder="Nhắn cho cả phòng…"
              aria-label="Nội dung tin nhắn"
              enterKeyHint="send"
              autoComplete="off"
            />
            <button className="btn primary" type="submit" disabled={!text.trim() || sending}>
              Gửi
            </button>
          </form>
        </section>
      )}
      {!open && preview && (
        <button className="chat-preview" onClick={() => setOpen(true)} style={{ ['--seat' as string]: avatar(preview.playerId).color }}>
          <span className="chat-av" aria-hidden>
            <PawnImg {...avatar(preview.playerId)} />
          </span>
          <span className="chat-body">
            <span className="chat-name">{preview.name}</span>
            <span className="chat-text">{preview.text}</span>
          </span>
        </button>
      )}
      {!open && (
        <button className="chat-launch" onClick={() => setOpen(true)} aria-label={unread ? `Trò chuyện: ${unread} tin mới` : 'Trò chuyện'} title="Trò chuyện">
          <span aria-hidden>💬</span>
          {unread > 0 && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
    </div>
  );
}
