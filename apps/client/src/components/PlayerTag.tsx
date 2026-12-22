import type { GameView } from '@zomj/game-core';
import { PawnImg } from './Pawn';
import type { ReplayFace } from './BattleReplay';

/** Quân cờ + màu phe của một người chơi (kể cả người đã rời trận). */
export function faceOf(game: GameView, id: string): ReplayFace | null {
  const p = game.players.find((x) => x.id === id) ?? game.outPlayers?.find((x) => x.id === id);
  return p ? { characterId: p.characterId, color: p.color } : null;
}

/** Tên người chơi kèm ảnh quân cờ và viền màu phe. */
export function PlayerTag({ game, id }: { game: GameView; id: string }) {
  const f = faceOf(game, id);
  const name = game.players.find((x) => x.id === id)?.name ?? game.outPlayers?.find((x) => x.id === id)?.name ?? '?';
  return (
    <span className="player-tag" style={{ ['--seat' as string]: f?.color ?? '#888' }}>
      {f && <PawnImg characterId={f.characterId} color={f.color} />}
      <strong>{name}</strong>
      {id === game.myId && <em>Bạn</em>}
    </span>
  );
}
