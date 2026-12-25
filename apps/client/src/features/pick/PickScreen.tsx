import { useEffect, useState } from 'react';
import { SELECTABLE_CHARACTERS, type RoomView } from '@zomj/game-core';
import type { GameClient } from '../../net/useGameClient';
import { PawnImg } from '../../components/Pawn';
import { UiIcon, sceneStyle } from '../../assets/registry';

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
    <main className="pick scene-bg" style={sceneStyle('lobby')}>
      <section className="panel pick-card" aria-label="Chọn nhân vật">
        <h1 className="title small">Chọn token của bạn</h1>
        <p className="hint" role="status">
          {pick.mine ? 'Đang chờ những người khác…' : allTaken ? 'Token đã hết: bạn sẽ được chia tự động.' : null}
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
                  aria-label={`Token màu ${c.colorName}${by ? `, đã chọn bởi ${nameOf(by)}` : ''}`}
                  onClick={() => client.pickCharacter(c.id)}
                >
                  <PawnImg characterId={c.id} color={c.color} />
                  {by && <span className="pick-owner">{mine ? 'Bạn' : nameOf(by)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
