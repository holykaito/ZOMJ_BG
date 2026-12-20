import { PawnImg } from '../components/Pawn';
import { useEffect, useRef, useState } from 'react';
import { BOSS_BY_ID, NEUTRAL_REGION_IMAGE, REGION_BY_ID, TILE_META, type GameView, type PlayerPublicView } from '@zomj/game-core';
import { assetUrl } from '../components/ui';
import { ELEMENT_ART, ElIcon, TileArt, UiIcon, regionArt } from '../assets/registry';
import { GRID, tileCell } from './layout';

/** Hiển thị vị trí từng ô theo animation bước-một-ô khi có lượt gieo mới. */
function useAnimatedPositions(game: GameView) {
  const [pos, setPos] = useState<Record<string, number>>(() => Object.fromEntries(game.players.map((p) => [p.id, p.position])));
  const [moving, setMoving] = useState<string | null>(null);
  const lastRollId = useRef(game.lastRoll?.rollId ?? 0);
  useEffect(() => {
    const roll = game.lastRoll;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const base = Object.fromEntries(game.players.map((p) => [p.id, p.position]));
    if (!roll || roll.rollId === lastRollId.current || reduce) {
      lastRollId.current = roll?.rollId ?? 0;
      setMoving(null);
      setPos(base);
      return;
    }
    lastRollId.current = roll.rollId;
    let step = 0;
    setPos({ ...base, [roll.playerId]: roll.from });
    setMoving(roll.playerId);
    const id = setInterval(() => {
      step++;
      const at = (roll.from + step) % game.tiles.length;
      setPos((p) => ({ ...p, [roll.playerId]: at }));
      if (at === roll.to || step >= roll.value) {
        clearInterval(id);
        setTimeout(() => setMoving(null), 400);
      }
    }, 260);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.lastRoll?.rollId, game.version]);
  return { pos, moving };
}

const ZONES = ['top', 'right', 'bottom', 'left'] as const;

export function Board({ game, selected, onSelect, focusTile = null, overlay, botIds }: { game: GameView; selected: number | null; onSelect: (i: number) => void; focusTile?: number | null; overlay?: React.ReactNode; botIds?: Set<string> }) {
  const { pos, moving } = useAnimatedPositions(game);
  const byTile = new Map<number, PlayerPublicView[]>();
  for (const p of game.players) {
    const i = pos[p.id] ?? p.position;
    byTile.set(i, [...(byTile.get(i) ?? []), p]);
  }
  const playerById = new Map(game.players.map((p) => [p.id, p]));
  const bossByTile = new Map(game.bosses.map((b) => [b.tileIndex, b]));

  return (
    <div className="board" style={{ ['--grid' as string]: GRID }} role="grid" aria-label="Bàn cờ 28 ô">
      <div className="board-inner" style={{ backgroundImage: `url(${assetUrl(NEUTRAL_REGION_IMAGE)})` }}>
        {game.territories.map((t) => {
          const region = REGION_BY_ID.get(t.regionId);
          const owner = t.ownerId ? playerById.get(t.ownerId) : null;
          const zone = ZONES[t.regionSlot];
          return (
            <button
              key={t.regionSlot}
              className={`zone zone-${zone} el-${region ? ELEMENT_ART[region.element] ?? 'neutral' : 'none'} ${owner ? 'owned' : ''} ${selected === t.tileIndex ? 'selected' : ''}`}
              style={{ ['--region' as string]: region?.color ?? '#777', ...(owner ? { ['--seat' as string]: owner.color } : {}) }}
              onClick={() => onSelect(t.tileIndex)}
              aria-label={`Vùng ${region?.name}, ${owner ? `chủ ${owner.name} cấp ${t.level}` : 'chưa có chủ'}`}
            >
              <img
                className="zone-art"
                src={assetUrl(region ? regionArt(region.id, 'md') : NEUTRAL_REGION_IMAGE)}
                alt=""
                onError={(e) => ((e.currentTarget as HTMLImageElement).src = assetUrl(NEUTRAL_REGION_IMAGE))}
              />
              <span className="zone-label">
                <span className="zone-name">{region?.name}</span>
                <span className="zone-meta">
                  {region && (
                    <>
                      <ElIcon element={region.element} /> {region.element}
                    </>
                  )}
                  {' · '}
                  {owner ? (
                    <span className="owner-flag" style={{ ['--seat' as string]: owner.color }}>
                      <UiIcon name="territory" /> {owner.name} · Cấp {t.level}
                    </span>
                  ) : (
                    'Chưa có chủ'
                  )}
                </span>
                <span className="garrison-slots" aria-label="Trấn thủ">
                  {[0, 1, 2].map((i) => {
                    const g = owner?.garrisonSlots.some((x) => x.territorySlot === t.regionSlot && x.slot === i);
                    return <span key={i} className={`g-slot ${g ? 'filled' : ''}`} style={g && owner ? { ['--seat' as string]: owner.color } : undefined} />;
                  })}
                </span>
              </span>
            </button>
          );
        })}
        <svg className="zone-seams" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 0L100 100M100 0L0 100" className="seam" />
          <path d="M0 0L100 100M100 0L0 100" className="road" />
        </svg>
        <div className="board-center">
          <div className="center-title">Bách Quỷ Kỳ Trận</div>
          <div className="center-round">
            Vòng {game.tableRound}/{game.maxTableRounds}
          </div>
        </div>
      </div>

      {overlay && <div className="board-overlay">{overlay}</div>}

      {game.tiles.map((tile) => {
        const { row, col } = tileCell(tile.index);
        const meta = TILE_META[tile.type];
        const terr = tile.type === 'territory' ? game.territories.find((t) => t.tileIndex === tile.index) : undefined;
        const region = terr ? REGION_BY_ID.get(terr.regionId) : undefined;
        const owner = terr?.ownerId ? playerById.get(terr.ownerId) : undefined;
        const here = byTile.get(tile.index) ?? [];
        const boss = bossByTile.get(tile.index);
        const bossName = boss ? BOSS_BY_ID.get(boss.definitionId)?.name : undefined;
        const isCorner = (row === 0 || row === GRID - 1) && (col === 0 || col === GRID - 1);
        const label = region ? region.name : bossName ? `${bossName}${boss!.state === 'DEFEATED_WAIT' ? ' ✝' : ''}` : meta.label;
        const activeHere = here.some((p) => p.id === game.currentPlayerId);
        const mark = (game.tileMarks ?? []).find((m) => m.tile === tile.index);
        const markOwner = mark ? playerById.get(mark.ownerId) : undefined;
        return (
          <button
            key={tile.index}
            role="gridcell"
            data-tile={tile.index}
            className={`tile tile-${tile.type} ${region ? `el-${ELEMENT_ART[region.element] ?? 'neutral'}` : ''} ${owner ? 'tile-owned' : ''} ${isCorner ? 'corner' : ''} ${selected === tile.index ? 'selected' : ''} ${here.length ? 'occupied' : ''} ${activeHere ? 'active-turn' : ''} ${focusTile === tile.index ? 'focus' : ''} ${game.lastRoll?.to === tile.index ? 'landed' : ''}`}
            style={{ gridRow: row + 1, gridColumn: col + 1, ['--region' as string]: region?.color, ...(owner ? { ['--seat' as string]: owner.color } : {}) }}
            onClick={() => onSelect(tile.index)}
            aria-label={`Ô ${tile.index}: ${region ? `Lãnh địa ${region.name}` : bossName ? `Boss ${bossName}` : meta.label}${here.length ? `, có ${here.map((p) => p.name).join(', ')}` : ''}`}
            title={`${label}${region ? ` (${region.element})` : ''}${owner ? ` · Chủ: ${owner.name}` : ''}`}
          >
            <span className="tile-idx">{tile.index}</span>
            <span className="tile-media">
              <TileArt type={tile.type} regionId={region?.id} bossId={boss?.definitionId} fallback={region ? region.icon : meta.icon} />
            </span>
            {region ? (
              <span className="tile-name terr-plate">
                <ElIcon element={region.element} />
                <span className="tp-name">{label}</span>
                {owner && terr && terr.level > 0 && (
                  <span className="tp-level" aria-label={`Cấp ${terr.level}`}>
                    {'★'.repeat(terr.level)}
                  </span>
                )}
              </span>
            ) : (
              <span className="tile-name">{label}</span>
            )}
            {mark && (
              <span className="tile-mark" style={{ ['--seat' as string]: markOwner?.color }} title={`Bỉ Ngạn Hoa của ${markOwner?.name ?? '?'}: đối thủ đầu tiên dừng ở đây mất 1 VP`} aria-label="Ô bị Bỉ Ngạn Hoa đánh dấu">
                🌺
              </span>
            )}
            {owner && (
              <span className="tile-owner" style={{ background: owner.color }} title={`Chủ: ${owner.name}`}>
                <UiIcon name="territory" />
              </span>
            )}
            {here.length > 0 && (
              <span className={`pawns n${Math.min(here.length, 8)}`} title={here.map((p) => p.name).join(', ')}>
                {here.map((p) => (
                  <span
                    key={p.id}
                    className={`pawn pawn-round ${game.currentPlayerId === p.id ? 'active' : ''} ${moving === p.id ? 'moving' : ''} ${p.online || botIds?.has(p.id) ? '' : 'offline'}`}
                    style={{ ['--seat' as string]: p.color }}
                    title={p.name}
                  >
                    <PawnImg characterId={p.characterId} color={p.color} token />
                    <span className="pawn-num">{p.seat + 1}</span>
                  </span>
                ))}
                {here.length > 3 && <span className="pawn-count">{here.length}</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
