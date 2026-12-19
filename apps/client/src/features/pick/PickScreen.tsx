import { useEffect, useState } from 'react';
import { SELECTABLE_CHARACTERS, type RoomView } from '@zomj/game-core';
import type { GameClient } from '../../net/useGameClient';
import { PawnImg } from '../../components/Pawn';
import { UiIcon } from '../../assets/registry';

/** Giành nhân vật: ai bấm trước được trước, mỗi nhân vật một người; hết giờ/bot nhận phần còn lại. */
export function PickScreen({ client, room, myId }: { client: GameClient; room: RoomView; myId: string }) {
  const pick = room.pick!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const secs = pick.deadline ? Math.max(0, Math.ceil((pick.deadline - now) / 1000)) : null;
  const nameOf = (pid: string) => room.seats.find((s) => s.playerId === pid)?.name ?? '?';
  const allTaken = SELECTABLE_CHARACTERS.every((c) => pick.taken[c.id]);
  return (
    <main className="pick">
      <section className="panel pick-card" aria-label="Chọn nhân vật">
        <h1 className="title small">Chọn nhân vật của bạn</h1>
        <p className="hint" role="status">
          {pick.mine ? 'Bạn đã chọn xong. Đang chờ những người khác…' : allTaken ? 'Nhân vật đã hết: bạn sẽ nhận quân dự phòng khi vào trận.' : 'Ai bấm trước được trước — mỗi nhân vật chỉ một người. Người chưa chọn sẽ được chia tự động.'}
          {secs !== null && <span className={`timer ${secs <= 5 ? 'low' : ''}`}> <UiIcon name="timer" /> {secs}s</span>}
        </p>
        <ul className="pick-grid">
          {SELECTABLE_CHARACTERS.map((c) => {
            const by = pick.taken[c.id];
            const mine = by === myId;
            return (
              <li key={c.id}>
                <button
                  className={`pick-char ${by ? 'taken' : ''} ${mine ? 'mine' : ''}`}
                  style={{ ['--seat' as string]: c.color }}
                  disabled={!!by || !!pick.mine}
                  aria-label={`${c.name}, màu ${c.colorName}${by ? `, đã chọn bởi ${nameOf(by)}` : ''}`}
                  onClick={() => client.pickCharacter(c.id)}
                >
                  <PawnImg characterId={c.id} color={c.color} />
                  <span className="pick-name">{c.name}</span>
                  <span className="pick-color">{c.colorName}</span>
                  {by && <span className="pick-owner">{mine ? 'Bạn' : nameOf(by)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint">Bot và người đến sau khi hết nhân vật nhận phần còn lại (người chơi thứ 7–8 dùng quân dự phòng).</p>
      </section>
    </main>
  );
}
