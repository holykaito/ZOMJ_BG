import { useEffect, useState } from 'react';
import type { GameView } from '@zomj/game-core';
import { UiIcon, sceneStyle } from '../../assets/registry';
import { PawnImg } from '../../components/Pawn';

/** Màn hình xếp hạng cuối trận: các hạng lần lượt hiện từ cuối lên đầu. */
export function GameOverRanking({ game, onHome }: { game: GameView; onHome: () => void }) {
  const active = game.players.slice().sort((a, b) => b.totalVP - a.totalVP || b.coins - a.coins);
  // Người bỏ cuộc xếp cuối (ai rời sau xếp trên ai rời trước).
  const out = (game.outPlayers ?? []).slice().reverse().map((o) => ({ id: o.id, name: o.name, color: o.color, characterId: o.characterId, totalVP: 0, coins: 0, out: o.reason }));
  const ranking: { id: string; name: string; color: string; characterId: string | null; totalVP: number; coins: number; out?: 'leave' | 'disconnect' }[] = [...active, ...out];
  const [shown, setShown] = useState(0);
  const [hidden, setHidden] = useState(false);
  const step = typeof navigator !== 'undefined' && navigator.webdriver ? 60 : 900;
  useEffect(() => {
    if (shown >= ranking.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? step * 1.5 : step);
    return () => clearTimeout(t);
  }, [shown, ranking.length, step]);
  if (hidden) {
    return (
      <button className="btn primary go-reopen" onClick={() => setHidden(false)}>
        Xem bảng xếp hạng
      </button>
    );
  }
  const winners = new Set(game.winnerIds ?? []);
  return (
    <div className="go-overlay scene-bg" style={sceneStyle('ranking')} role="dialog" aria-label="Bảng xếp hạng cuối trận">
      <div className="go-panel">
        <h2 className="go-title">Kết thúc trận · Bảng xếp hạng</h2>
        <ol className="go-list">
          {ranking.map((p, i) => {
            // hiện từ hạng cuối lên hạng nhất
            const revealed = ranking.length - i <= shown;
            return (
              <li
                key={p.id}
                className={`go-row ${revealed ? 'in' : ''} ${winners.has(p.id) ? 'winner' : ''} rank-${i + 1}`}
                style={{ ['--seat' as string]: p.color, transitionDelay: '0ms' }}
              >
                <span className="go-rank">{i === 0 ? '👑' : `#${i + 1}`}</span>
                <span className="go-pawn"><PawnImg characterId={p.characterId} color={p.color} /></span>
                <span className="go-name">{p.name}</span>
                {p.out ? (
                  <span className="go-out">{p.out === 'leave' ? 'Bỏ cuộc' : 'Mất kết nối'} · xử thua</span>
                ) : (
                  <>
                    <span className="go-vp"><strong>{p.totalVP}</strong> <UiIcon name="victory-point" label="VP" /></span>
                    <span className="go-coins">{p.coins} <UiIcon name="currency" label="linh thạch" /></span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <div className="go-actions">
          <button className="btn" onClick={() => setHidden(true)}>Xem bàn cờ</button>
          <button className="btn primary big" onClick={onHome}>Về trang chủ</button>
        </div>
      </div>
    </div>
  );
}
