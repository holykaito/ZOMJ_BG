import { PawnImg } from '../components/Pawn';
import { useEffect, useRef, useState } from 'react';
import { BOSS_BY_ID, NEUTRAL_REGION_IMAGE, REGION_BY_ID, TILE_META, type GameView, type PlayerPublicView } from '@zomj/game-core';
import { assetUrl } from '../components/ui';
import { ELEMENT_ART, ElIcon, TileArt, UiIcon, tileArtSrc, regionArt } from '../assets/registry';
import { GRID, tileCell } from './layout';
import { fxMs } from '../features/game/fxSpeed';
import { ROLL_LEAD_MS } from '../features/game/Flow';
import { LiveArt } from '../components/LiveArt';
import { FxCanvas } from '../components/Particles';
import { play } from '../audio/sound';

/** Hiển thị vị trí từng ô theo animation bước-một-ô khi có lượt gieo mới. */
function useAnimatedPositions(game: GameView) {
  const [pos, setPos] = useState<Record<string, number>>(() => Object.fromEntries(game.players.map((p) => [p.id, p.position])));
  const [moving, setMoving] = useState<string | null>(null);
  const lastRollId = useRef(game.lastRoll?.rollId ?? 0);
  const anim = useRef<string | null>(null); // playerId đang chạy hoạt ảnh đi
  const latest = useRef(game.players);
  latest.current = game.players;
  const baseOf = () => Object.fromEntries(latest.current.map((p) => [p.id, p.position]));
  // Đồng bộ vị trí khi trạng thái đổi, nhưng không cắt ngang hoạt ảnh của quân đang đi (đợt 8).
  useEffect(() => {
    const base = baseOf();
    setPos((p) => (anim.current ? { ...base, [anim.current]: p[anim.current] ?? base[anim.current] } : base));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.version, game.players]);
  useEffect(() => {
    const roll = game.lastRoll;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Đợt 10: gieo trượt ở Khe Nứt (stuck) -> quân đứng yên, không chạy hoạt ảnh đi.
    if (!roll || roll.rollId === lastRollId.current || reduce || roll.stuck) {
      lastRollId.current = roll?.rollId ?? 0;
      return;
    }
    lastRollId.current = roll.rollId;
    let step = 0;
    anim.current = roll.playerId;
    setPos((p) => ({ ...p, [roll.playerId]: roll.from }));
    setMoving(roll.playerId);
    // Đợt 8: chờ xúc xắc quay xong rồi quân mới bắt đầu đi.
    let id = 0;
    let end = 0;
    const lead = window.setTimeout(() => {
      id = window.setInterval(() => {
        step++;
        const at = (roll.from + step) % game.tiles.length;
        setPos((p) => ({ ...p, [roll.playerId]: at }));
        play('step');
        if (at === roll.to || step >= roll.value) {
          clearInterval(id);
          anim.current = null;
          setPos(baseOf()); // vị trí thật (có thể đã đổi thêm do sự kiện)
          end = window.setTimeout(() => setMoving(null), 400);
        }
      }, 260);
    }, fxMs(ROLL_LEAD_MS));
    return () => {
      clearTimeout(lead);
      clearInterval(id);
      clearTimeout(end);
      anim.current = null;
      setMoving(null);
      setPos(baseOf());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.lastRoll?.rollId]);
  return { pos, moving };
}

const ZONES = ['top', 'right', 'bottom', 'left'] as const;
const LEVEL_NAME = ['Đã bị phá', 'Đồn', 'Thành', 'Đại thành'] as const;

/** Đợt 8: huy hiệu cấp lãnh địa — 3 sao (đã đạt sáng / chưa đạt mờ), màu đồng → bạc → vàng theo cấp. */
export function LevelCrest({ level, className, showName = true }: { level: number; className?: string; showName?: boolean }) {
  return (
    <span className={`lv-crest lv-${level} ${className ?? ''}`} role="img" aria-label={`Cấp ${level} trên 3`} title={`Cấp ${level}/3`}>
      <span className="lv-stars" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= level ? 'on' : 'off'}>★</span>
        ))}
      </span>
      <span className="lv-text" aria-hidden>
        Cấp {level}
        {showName && LEVEL_NAME[level] ? ` · ${LEVEL_NAME[level]}` : ''}
      </span>
    </span>
  );
}

/** Đợt 28: cờ treo trên ô lãnh địa — nền màu phe chủ, thành 3 tầng (tầng sáng = cấp đã đạt), viền đồng → bạc → vàng. */
function LevelBanner({ level, color, owner }: { level: number; color: string; owner: string }) {
  return (
    <span className={`tile-lv lv-${level}`} style={{ ['--seat' as string]: color }} role="img" aria-label={`Cấp ${level}, chủ ${owner}`} title={`Cấp ${level}/3 · Chủ: ${owner}`}>
      <svg viewBox="0 0 30 44" aria-hidden focusable="false">
        <path className="lb-cloth" d="M3.5 3H26.5V41L15 35.5L3.5 41Z" />
        <path className="lb-shade" d="M3.5 3H26.5V8H3.5Z" />
        {[1, 2, 3].map((n) => {
          const y = 33 - (n - 1) * 8.2; // chân tầng
          const w = 9.2 - (n - 1) * 1.7; // nửa bề ngang mái
          return (
            <g key={n} className={n <= level ? 'lb-on' : 'lb-off'}>
              <path d={`M${15 - w * 0.58} ${y}V${y - 3.6}H${15 + w * 0.58}V${y}Z`} />
              <path d={`M${15 - w} ${y - 2.9}Q${15 - w * 0.55} ${y - 4} ${15 - w * 0.4} ${y - 7}H${15 + w * 0.4}Q${15 + w * 0.55} ${y - 4} ${15 + w} ${y - 2.9}Z`} />
            </g>
          );
        })}
        <rect className="lb-rod" x="0.8" y="0.8" width="28.4" height="3.6" rx="1.8" />
      </svg>
    </span>
  );
}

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
              data-zone={t.regionSlot}
              data-region={region?.id}
              className={`zone zone-${zone} el-${region ? ELEMENT_ART[region.element] ?? 'neutral' : 'none'} ${owner ? `owned lv-${t.level}` : ''} ${selected === t.tileIndex ? 'selected' : ''}`}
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
              {region && <LiveArt src={assetUrl(regionArt(region.id, 'md'))} element={region.element} kind="scene" className="zone-art" />}
              <span className="zone-label">
                <span className="zone-name">{region?.name}</span>
                {owner && <LevelCrest level={t.level} className="zone-crest" />}
                <span className="zone-meta">
                  {region && (
                    <>
                      <ElIcon element={region.element} /> {region.element}
                    </>
                  )}
                  {' · '}
                  {owner ? (
                    <span className="owner-flag" style={{ ['--seat' as string]: owner.color }}>
                      <UiIcon name="territory" /> {owner.name}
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
        <FxCanvas ambient />
        <div className="board-center">
          <div className="center-title">Bách Quỷ<br />Kỳ Trận</div>
          <RoundDial round={game.tableRound} max={game.maxTableRounds} />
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
        const bossDef = boss ? BOSS_BY_ID.get(boss.definitionId) : undefined;
        const bossName = bossDef?.name;
        const live = tileArtSrc(tile.type, region?.id, boss?.definitionId);
        const isCorner = (row === 0 || row === GRID - 1) && (col === 0 || col === GRID - 1);
        const label = region ? region.name : bossName ? `${bossName}${boss!.state === 'DEFEATED_WAIT' ? ' ✝' : ''}` : meta.label;
        const activeHere = here.some((p) => p.id === game.currentPlayerId);
        const marks = (game.tileMarks ?? []).filter((m) => m.tile === tile.index);
        const maples = (game.mapleMarks ?? []).filter((m) => m.tile === tile.index);
        const shield = terr?.shield ?? null;
        return (
          <button
            key={tile.index}
            role="gridcell"
            data-tile={tile.index}
            data-region={region?.id}
            className={`tile tile-${tile.type} ${region ? `el-${ELEMENT_ART[region.element] ?? 'neutral'}` : ''} ${owner ? 'tile-owned' : ''} ${isCorner ? 'corner' : ''} ${selected === tile.index ? 'selected' : ''} ${here.length ? 'occupied' : ''} ${activeHere ? 'active-turn' : ''} ${focusTile === tile.index ? 'focus' : ''} ${game.lastRoll?.to === tile.index ? 'landed' : ''}`}
            style={{ gridRow: row + 1, gridColumn: col + 1, ['--region' as string]: region?.color, ...(owner ? { ['--seat' as string]: owner.color } : {}) }}
            onClick={() => onSelect(tile.index)}
            aria-label={`Ô ${tile.index}: ${region ? `Lãnh địa ${region.name}` : bossName ? `Boss ${bossName}` : meta.label}${here.length ? `, có ${here.map((p) => p.name).join(', ')}` : ''}`}
            title={`${label}${region ? ` (${region.element})` : ''}${owner ? ` · Chủ: ${owner.name}` : ''}`}
          >
            <span className="tile-idx">{tile.index}</span>
            {owner && terr && <LevelBanner level={terr.level} color={owner.color} owner={owner.name} />}
            <span className="tile-media">
              <TileArt type={tile.type} regionId={region?.id} bossId={boss?.definitionId} fallback={region ? region.icon : meta.icon} />
              {live && <LiveArt src={assetUrl(live)} element={region?.element ?? bossDef?.element} kind={region ? 'scene' : bossDef ? 'figure' : 'tile'} className="tile-art" />}
            </span>
            {region ? (
              <span className="tile-name terr-plate">
                <ElIcon element={region.element} />
                <span className="tp-name">{label}</span>

              </span>
            ) : (
              <span className="tile-name">{label}</span>
            )}
            {marks.length > 0 && (
              <span className="tile-marks">
                {marks.map((m) => {
                  const mo = playerById.get(m.ownerId);
                  return (
                    <span key={m.ownerId} className="tile-mark" style={{ ['--seat' as string]: mo?.color }} title={`Bỉ Ngạn Hoa của ${mo?.name ?? '?'}: đối thủ tiến vào ô này mất 1 VP và có thể bị khóa kỹ năng ở trận kế`} aria-label={`Ô có dấu Bỉ Ngạn Hoa của ${mo?.name ?? '?'}`}>
                      <SpiderLily />
                    </span>
                  );
                })}
              </span>
            )}
            {maples.length > 0 && (
              <span className="tile-maples">
                {maples.map((m) => {
                  const mo = playerById.get(m.ownerId);
                  return (
                    <span key={m.ownerId} className="tile-maple" style={{ ['--seat' as string]: mo?.color }} title={`Lá phong của ${mo?.name ?? '?'}: đối thủ đầu tiên đi qua ô này phải dừng lại`} aria-label={`Ô có lá phong của ${mo?.name ?? '?'}`}>
                      <MapleLeaf />
                    </span>
                  );
                })}
              </span>
            )}
            {tile.bloom && (
              <span className="tile-bloom" title={`Hoa Điểu Quyển của ${playerById.get(tile.bloom.ownerId)?.name ?? '?'}: ô ${TILE_META[tile.bloom.was].label} tạm thành Suối Linh Tuyền`} aria-label="Ô tạm thành Suối Linh Tuyền">
                🌸
              </span>
            )}
            {shield && (
              <span className="tile-shield" title="Lá chắn Nhất Mục Liên: lần phòng thủ thất bại kế tiếp không bị chiếm/hạ cấp" aria-label="Lãnh địa có lá chắn">
                🛡️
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
                    <PawnImg characterId={p.characterId} color={p.color} />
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

/** Đợt 22: số vòng ở tâm bàn cờ. Sang vòng mới: số cũ bay lên, số mới rơi xuống, vòng sáng lan ra. */
function RoundDial({ round, max }: { round: number; max: number }) {
  const last = useRef(round);
  const [turn, setTurn] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (round === last.current) return;
    const from = last.current;
    last.current = round;
    if (round < from) return;
    setTurn({ from, to: round });
    play('round');
    const t = window.setTimeout(() => setTurn(null), fxMs(ROUND_MS));
    return () => clearTimeout(t);
  }, [round]);
  return (
    <div className={`center-round ${turn ? 'turning' : ''}`} style={{ ['--k' as string]: fxMs(1000) / 1000 }} role="status" aria-label={`Vòng ${round} trên ${max}`}>
      <svg className="cr-ring" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="46" pathLength={max} strokeDasharray={`0.86 0.14`} />
        <circle className="on" cx="50" cy="50" r="46" pathLength={max} strokeDasharray={`${Array.from({ length: Math.min(round, max) }, () => '0.86 0.14').join(' ')} 0 ${max}`} />
      </svg>
      {turn && <i key={turn.to} className="cr-wave" aria-hidden />}
      <small>Vòng</small>
      <span className="cr-num">
        {turn && <b key={`o${turn.from}`} className="old" aria-hidden>{turn.from}</b>}
        <b key={round} className="now">{round}</b>
      </span>
      <small className="cr-max">/ {max}</small>
    </div>
  );
}
const ROUND_MS = 2600;

/** Hoa bỉ ngạn đỏ (SVG vẽ bằng code): 6 cánh cong + nhị dài. */
function SpiderLily() {
  const petals = [0, 60, 120, 180, 240, 300];
  return (
    <svg className="spider-lily" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">
      {petals.map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M0 -0.6 Q1.2 -7 8.6 -7.2" fill="none" stroke="#ff4a3d" strokeWidth="0.5" strokeLinecap="round" />
          <circle cx="8.6" cy="-7.2" r="0.7" fill="#ffcf5a" />
          <path d="M0 0 C2.6 -1.6 4.2 -4.6 3.2 -8.2 C4.6 -8.6 5.4 -7.2 4.4 -6.2 C4.6 -3.4 2.6 -0.6 0 0Z" fill="#e01b24" stroke="#80060f" strokeWidth="0.4" />
        </g>
      ))}
      <circle r="1.6" fill="#9b0b16" />
    </svg>
  );
}

/** Lá phong cam (Quỷ Nữ Hồng Diệp, đợt 12) — SVG code-native. */
function MapleLeaf() {
  return (
    <svg className="maple-leaf" viewBox="0 0 32 32" aria-hidden>
      <path
        d="M16 2l2.6 6.2 4.6-2.3-1.2 6 5.8-1.2-2.4 4.6 4.6 2.2-6.6 3.4 1 3.6-6.2-1.3-.6 4.8h-2.2l-.6-4.8-6.2 1.3 1-3.6-6.6-3.4 4.6-2.2-2.4-4.6 5.8 1.2-1.2-6 4.6 2.3z"
        fill="#f07a1a"
        stroke="#8a3a06"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M16 9v21" stroke="#8a3a06" strokeWidth="1.2" />
    </svg>
  );
}
