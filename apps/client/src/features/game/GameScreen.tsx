import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CARD_BY_ID, CHARACTER_BY_ID, REGION_BY_ID, RULES, TILE_META, lastWarLog, type CardView, type GameView, type RoomView } from '@zomj/game-core';
import type { GameClient } from '../../net/useGameClient';
import { Board, LevelCrest } from '../../board/Board';
import { ArtCard, CardBack } from '../../components/ArtCard';
import { CardDetail } from '../../components/Card';
import { CollectionModal } from './Collection';
import { Flash, FlowBanners, useFlow } from './Flow';
import { FxLayer } from './Fx';
import { setFxMode, useFxMode } from './fxSpeed';
import { PawnImg } from '../../components/Pawn';
import { Dice } from '../../components/Dice';
import { EncounterModal, InterruptModal, PvpRecapModal } from '../../components/Pvp';
import { HelpModal } from './Help';
import { EventsModal } from './Events';
import { CodexIcon, CodexModal } from '../codex/Codex';
import { UpdatesIcon, UpdatesModal } from '../updates/Updates';
import { ManageModal, MonsterRecapModal, PendingModal, StatusStrip, VaultPanel } from '../../components/Interact';
import { BossEncounterModal, BossInfo, BossRecapModal } from '../../components/Boss';
import { assetUrl } from '../../components/ui';
import { ElIcon, TILE_ART, UiIcon, sceneStyle } from '../../assets/registry';
import { play, preloadBattleMusic, setMusicMode } from '../../audio/sound';
import { AudioPanel } from '../../audio/AudioPanel';
import { GameOverRanking } from './GameOver';
import { setPresentHold } from './hold';
import { ClaimScene } from './Claim';
import { useLogText } from './LogText';

function useCountdown(deadline: number | null) {
  const left = () => (deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null);
  const [, setSecs] = useState(left);
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setSecs(left()), 250);
    return () => clearInterval(id);
  }, [deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  return left();
}

/** Đồng hồ lượt. Tách riêng để mỗi giây chỉ vẽ lại con số này, không vẽ lại cả màn chơi (đợt 26). 5 giây cuối kêu tích tắc. */
function TurnTimer({ deadline, tick }: { deadline: number | null; tick: boolean }) {
  const secs = useCountdown(deadline);
  useEffect(() => {
    if (tick && secs !== null && secs > 0 && secs <= 5) play('tick');
  }, [secs]); // eslint-disable-line react-hooks/exhaustive-deps
  if (secs === null) return null;
  return (
    <div className={`timer ${secs <= 5 ? 'low' : ''}`}>
      <UiIcon name="timer" label="Thời gian còn lại" /> {secs}s
    </div>
  );
}

const PHASE_LABEL: Partial<Record<GameView['phase'], string>> = {
  WAIT_ROLL: 'Chờ gieo xúc xắc',
  ROLL_MODIFIER: 'Chỉnh xúc xắc',
  TILE_ACTION: 'Xử lý ô',
  OPTIONAL_ENCOUNTER: 'Gặp mặt',
  TURN_MANAGE: 'Quản lý lượt',
  GAME_OVER: 'Kết thúc',
};

const INFO_AUTOHIDE_MS = 5000;

export function GameScreen({ client, room, myId }: { client: GameClient; room: RoomView; myId: string }) {
  const game = room.game!;
  const me = game.players.find((p) => p.id === myId);
  const current = game.players.find((p) => p.id === game.currentPlayerId);
  const myTurn = game.currentPlayerId === myId;
  const [selected, setSelected] = useState<number | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [openCard, setOpenCard] = useState<CardView | null>(null);
  const [collection, setCollection] = useState<null | 'cards' | 'team'>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const iAmOut = !!game.outPlayers?.some((p) => p.id === myId);
  const [logOpen, setLogOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const rootRef = useRef<HTMLElement>(null);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void (rootRef.current ?? document.documentElement).requestFullscreen?.().catch(() => undefined);
  };
  const [manageOpen, setManageOpen] = useState(false);
  const [manageSlot, setManageSlot] = useState<number | undefined>(undefined);
  const botIds = useMemo(() => new Set(room.seats.filter((x) => x.isBot).map((x) => x.playerId)), [room.seats]);
  // Đợt 22: trận đang chiếu được chốt lại (id + bản chụp trạng thái) và chỉ đóng khi xem xong / bấm Đóng.
  // Trước đây lượt gieo mới của người khác làm màn trận tắt giữa chừng rồi chiếu lại từ đầu.
  const playing = useRef<{ kind: 'mon' | 'pvp' | 'boss'; id: string; game: GameView } | null>(null);
  const flow = useFlow(game, botIds, !!playing.current);
  const flowStage = flow.stage;
  /*
   * Đợt 21 — thứ tự trình diễn: xúc xắc → đi → popup "đến ô" → màn xâm nhập → màn chiến đấu → kết quả → phần thưởng → hộp thoại kế tiếp.
   * Server trả kết quả ngay một lần, nên ở đây giữ lại mọi thứ có thể lộ trước (số liệu, nhật ký, cờ lãnh địa, thẻ bay) cho tới khi chiếu xong.
   */
  const mon = game.lastMonsterBattle;
  const pvp = game.lastPvpBattle;
  const recap = game.lastBossBattle;
  /** Mọi trận đã xem: mỗi trận chỉ chiếu đúng một lần. */
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set([mon, pvp, recap].flatMap((b) => (b ? [b.battleId] : []))));
  const warLog = lastWarLog(game.log) ?? null;
  const [warSeen, setWarSeen] = useState(warLog?.seq ?? 0);
  const warPending = !!warLog && warLog.seq > warSeen;
  const monNew = !!mon && !seen.has(mon.battleId);
  const pvpNew = !!pvp && !seen.has(pvp.battleId);
  const recapNew = !!recap && !seen.has(recap.battleId);
  const stageClear = !flowStage && !warPending;
  if (!playing.current && stageClear) {
    if (monNew) playing.current = { kind: 'mon', id: mon.battleId, game };
    else if (pvpNew) playing.current = { kind: 'pvp', id: pvp.battleId, game };
    // Boss đánh cùng lúc: chờ mọi người bị ép đánh xếp đội xong mới chiếu.
    else if (recapNew && !(game.bossEncounter && myTurn) && game.interrupt?.kind !== 'bossRaid') playing.current = { kind: 'boss', id: recap.battleId, game };
  }
  const battle = playing.current;
  const closeBattle = () => {
    if (!battle || playing.current?.id !== battle.id) return;
    playing.current = null;
    setSeen((s) => new Set(s).add(battle.id));
  };
  // Đợt 22: màn "lãnh địa có chủ mới" chiếu sau trận (nếu có), trước khi bàn cờ đổi màu.
  const [claimSeen, setClaimSeen] = useState(game.claim?.serial ?? 0);
  const claimNew = !!game.claim && game.claim.serial > claimSeen;
  const showClaim = claimNew && stageClear && !battle && !monNew && !pvpNew && !recapNew;
  const held = !stageClear || !!battle || monNew || pvpNew || recapNew || claimNew;
  const lastShown = useRef(game);
  if (!held) lastShown.current = game;
  /** Trạng thái được phép hiện ra lúc này: bản trước khi có kết quả nếu đang giữ. */
  const shown = held ? lastShown.current : game;
  const logText = useLogText(game);
  // Lượt gieo mới tới trong lúc đang xem trận: quân cờ + xúc xắc chờ xem xong mới chạy.
  const rollView = useRef(game.lastRoll);
  if (!battle) rollView.current = game.lastRoll;
  const lastRoll = rollView.current;
  const logItems = useMemo(
    () =>
      shown.log
        .slice()
        .reverse()
        .map((l) => (
          <li key={l.seq} style={{ ['--seat' as string]: shown.players.find((x) => x.id === l.playerId)?.color ?? 'transparent' }}>
            {logText(l.text)}
          </li>
        )),
    [shown.log, logText], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const shownMe = shown.players.find((p) => p.id === myId);
  const boardGame = useMemo<GameView>(() => {
    if (shown === game) return game;
    const r = lastRoll;
    const newRoll = !!r && r.rollId !== (shown.lastRoll?.rollId ?? 0);
    // Quân cờ vẫn đi theo lượt gieo mới; phần còn lại của bàn cờ giữ nguyên.
    return { ...shown, version: game.version, lastRoll: r, currentPlayerId: game.currentPlayerId, players: shown.players.map((p) => (newRoll && p.id === r.playerId ? { ...p, position: r.to } : p)) };
  }, [shown, game, lastRoll]);
  const selBoss = selected !== null ? shown.bosses.find((b) => b.tileIndex === selected) : undefined;

  useEffect(() => {
    if (lastRoll) setSelected(lastRoll.to);
  }, [lastRoll?.rollId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fx = useFxMode();
  useEffect(() => {
    document.documentElement.classList.toggle('fx-fast', fx === 'fast');
  }, [fx]);
  useEffect(() => {
    if (lastRoll) play('roll');
  }, [lastRoll?.rollId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (myTurn && game.phase === 'WAIT_ROLL') play('turn');
  }, [myTurn && !game.guest, game.guest?.by ?? game.currentPlayerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const over = game.phase === 'GAME_OVER' && !held;
  useEffect(() => {
    if (over) play('over');
  }, [over]);
  useEffect(() => {
    const t = window.setTimeout(preloadBattleMusic, 1500); // sau nhạc trong trận
    return () => { clearTimeout(t); setMusicMode('lobby'); };
  }, []);
  // Đợt 24: nhạc giao tranh / Boss vào ngay khi thông báo hiện ra và giữ tới khi xem xong kết quả.
  const popup = flow.items.find((i) => i.kind === 'arrive' || i.kind === 'event');
  const it = game.interrupt?.kind;
  const bossOn = !!game.bossEncounter || it === 'bossRaid' || recapNew;
  const fightOn = warPending || monNew || pvpNew || it === 'challenge' || it === 'arrange' || game.pending?.kind === 'monster';
  const music = battle
    ? battle.kind === 'boss' ? 'boss' : 'battle'
    : flowStage
      ? !popup
        ? null // giữa hai popup / quân đang đi: giữ nguyên bài đang phát, không báo trước
        : bossOn && popup.tile === 'boss' ? 'boss' : fightOn && (popup.tile === 'territory' || popup.tile === 'monster') ? 'battle' : 'calm'
      : bossOn ? 'boss' : fightOn ? 'battle' : 'calm';
  useEffect(() => {
    if (music) setMusicMode(music);
  }, [music]);

  const ranking = useMemo(() => shown.players.slice().sort((a, b) => b.totalVP - a.totalVP || b.coins - a.coins), [shown.players]);
  const sortedCards = useMemo(
    () => game.myCards.slice().sort((a, b) => (a.assignment.kind === 'active' ? 0 : 1) - (b.assignment.kind === 'active' ? 0 : 1) || (a.assignment.kind === 'active' && b.assignment.kind === 'active' ? a.assignment.slot - b.assignment.slot : 0)),
    [game.myCards],
  );

  const selTile = selected !== null ? game.tiles[selected] : null;
  const selTerr = selTile?.type === 'territory' ? shown.territories.find((t) => t.tileIndex === selTile.index) : undefined;
  const selRegion = selTerr ? REGION_BY_ID.get(selTerr.regionId) : undefined;
  const selOwner = selTerr?.ownerId ? shown.players.find((p) => p.id === selTerr.ownerId) : undefined;
  const garrison = selOwner && selTerr ? selOwner.garrison.filter((c) => c.assignment.kind === 'garrison' && c.assignment.territorySlot === selTerr.regionSlot).sort((a, b) => (a.assignment.kind === 'garrison' && b.assignment.kind === 'garrison' ? a.assignment.slot - b.assignment.slot : 0)) : [];
  const hiddenGarrison = selOwner && selTerr ? selOwner.garrisonSlots.filter((x) => x.territorySlot === selTerr.regionSlot).length : 0;
  const garrisonPower = garrison.reduce((a, c) => a + (CARD_BY_ID.get(c.definitionId)?.basePower ?? 0), 0);

  const leader = ranking[0] && ranking[0].totalVP > 0 && (ranking.length < 2 || ranking[0].totalVP > ranking[1].totalVP) ? ranking[0].id : null;
  const seatOrder = useMemo(() => shown.players.slice().sort((a, b) => a.seat - b.seat), [shown.players]);
  const [fxShowing, setFxShowing] = useState(false); // thẻ đang bay
  const [fxWaiting, setFxWaiting] = useState(false); // thẻ đang xếp hàng (không chặn hộp thoại khi chính nó đang bị giữ)
  useLayoutEffect(() => setPresentHold(held), [held]);
  useEffect(() => () => setPresentHold(false), []);
  const busy = flow.busy || warPending || fxShowing || (fxWaiting && !held) || !!battle || claimNew;
  // Đợt 9: đánh Boss cùng lúc — khi màn xếp đội Boss đã mở thì giữ nguyên (không đóng/reset khi người khác gửi đội
  // và hoạt ảnh của họ chạy), tránh mất thứ tự đang xếp.
  const [bossShown, setBossShown] = useState<string | null>(null);
  const encShown = game.bossEncounter && (myTurn || game.bossEncounter.forced) && !busy ? game.bossEncounter.encounterId : null;
  useEffect(() => {
    if (encShown) setBossShown(encShown);
  }, [encShown]);
  // Đợt 6: bấm vào vùng trống thì đóng bảng thông tin ô.
  const swallowZone = useRef(false);
  useEffect(() => {
    if (!infoOpen) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || el.closest('.tile-drawer, [data-tile], .modal, .modal-backdrop, select, input, a')) return;
      // Vùng lãnh địa lớn ở giữa bàn được coi là vùng trống khi bảng thông tin đang mở.
      if (el.closest('button') && !el.closest('.zone')) return;
      if (el.closest('.zone')) { swallowZone.current = true; window.setTimeout(() => (swallowZone.current = false), 500); }
      setInfoOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [infoOpen]); // hàng đợi tuần tự: xử lý xong popup/hoạt ảnh rồi mới tới hành động kế
  // Đợt 7b: popup thông tin ô là tạm thời — tự ẩn sau INFO_AUTOHIDE_MS (tạm dừng khi rê chuột/chạm vào popup).
  const [infoHover, setInfoHover] = useState(false);
  useEffect(() => {
    if (!infoOpen || infoHover) return;
    const t = window.setTimeout(() => setInfoOpen(false), INFO_AUTOHIDE_MS);
    return () => window.clearTimeout(t);
  }, [infoOpen, infoHover, selected]);
  useEffect(() => {
    if (!infoOpen) setInfoHover(false);
  }, [infoOpen]);
  const [focusTile, setFocusTile] = useState<number | null>(null);
  const focusPlayer = (pos: number) => {
    setSelected(pos);
    setInfoOpen(true);
    setFocusTile(pos);
    setTimeout(() => setFocusTile((f) => (f === pos ? null : f)), 1500);
  };
  const phaseText = over ? 'Kết thúc' : held ? 'Đang diễn ra…' : PHASE_LABEL[game.phase] ?? game.phase;
  const waitingFor = !myTurn && current ? `Đang chờ ${current.name}${botIds.has(current.id) ? ' (Bot)' : ''}` : null;

  return (
    <main className="game scene-bg" ref={rootRef} style={{ ...sceneStyle('game'), ['--zoom' as string]: zoom }}>
      <header className="game-head">
        <span className="brand">Bách Quỷ Kỳ Trận</span>
        <span className="head-info">
          Phòng: <strong>{room.code}</strong>
        </span>
        <span className="head-info">
          Vòng <strong>{shown.tableRound}</strong> / {game.maxTableRounds}
        </span>
        <div className="board-tools" role="toolbar" aria-label="Công cụ bàn cờ">
          <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))} disabled={zoom <= 0.7} aria-label="Thu nhỏ bàn cờ" title="Thu nhỏ">
            <UiIcon name="zoom-out" />
          </button>
          <button className="icon-btn zoom-reset" onClick={() => setZoom(1)} disabled={zoom === 1} aria-label="Đặt lại kích thước bàn cờ" title="Đặt lại 100%">
            {Math.round(zoom * 100)}%
          </button>
          <button className="icon-btn" onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))} disabled={zoom >= 1.45} aria-label="Phóng to bàn cờ" title="Phóng to">
            <UiIcon name="zoom-in" />
          </button>
          <button className="icon-btn" onClick={toggleFullscreen} aria-label="Toàn màn hình" title="Toàn màn hình">
            <UiIcon name="fullscreen" />
          </button>
          <button className="icon-btn" aria-pressed={fx === 'fast'} onClick={() => setFxMode(fx === 'fast' ? 'normal' : 'fast')} aria-label={fx === 'fast' ? 'Hoạt ảnh: nhanh' : 'Hoạt ảnh: chậm'} title={fx === 'fast' ? 'Hoạt ảnh: nhanh (bấm để chạy chậm)' : 'Hoạt ảnh: chậm (bấm để chạy nhanh)'}>
            <UiIcon name="speed" />
          </button>
          <AudioPanel />
          <button className="btn leave-btn" onClick={() => (iAmOut || game.phase === 'GAME_OVER' ? client.forget() : setLeaveOpen(true))} aria-label="Thoát trận" title="Thoát trận">
            🚪 Thoát
          </button>
          <button className="icon-btn" onClick={() => setUpdatesOpen(true)} aria-label="Thông tin cập nhật" title="Thông tin cập nhật">
            <UpdatesIcon />
          </button>
          <button className="icon-btn" onClick={() => setHelpOpen(true)} aria-label="Trợ giúp" title="Trợ giúp">
            <UiIcon name="help" />
          </button>
        </div>
      </header>

      <aside className="panel side-left" aria-label="Người chơi">
        <h2>Người chơi</h2>
        <ol className="score-list compact">
          {seatOrder.map((p) => {
            const isBot = botIds.has(p.id);
            const ch = CHARACTER_BY_ID.get(p.characterId ?? '');
            return (
              <li key={p.id} className={`${p.id === game.currentPlayerId ? 'current' : ''} ${p.id === myId ? 'me' : ''}`} style={{ ['--seat' as string]: p.color }}>
                <button className="seat-av" onClick={() => focusPlayer(p.position)} aria-label={`${p.name}: xem ô ${p.position}`} title={`${p.name} · ${ch?.name ?? ''} · bấm để xem ô ${p.position}`}>
                  <PawnImg characterId={p.characterId} color={p.color} />
                  <span className="seat-no">{p.seat + 1}</span>
                </button>
                <span className="p-name" title={p.name}>
                  {p.id === leader && <UiIcon name="leader" label="Dẫn đầu" className="leader-ico" />}
                  {p.name}
                </span>
                <span className="p-tags">
                  {p.id === myId && <span className="pill me">Bạn</span>}
                  {isBot && <span className="pill bot" title="Người chơi máy">Bot</span>}
                  {p.id === game.currentPlayerId && !over && <span className="pill turn">Lượt</span>}
                  {!p.online && !isBot && <span className="pill off">Mất kết nối</span>}
                  {p.riftFailed !== null && <span className="pill rift" role="img" aria-label="Kẹt ở Khe Nứt Thời Không" title="Kẹt ở Khe Nứt Thời Không">🕳️</span>}
                </span>
                <span className="p-sub">
                  <span title="Linh thạch" data-hud="coins" data-pid={p.id}>
                    <UiIcon name="currency" label="Linh thạch" /> <Flash value={p.coins} />
                    {p.debtTotal > 0 ? ` (nợ ${p.debtTotal})` : ''}
                  </span>
                  <span data-hud="vp" data-pid={p.id} title={`VP: thành tích ${p.achievementVP} + sở hữu ${p.ownershipVP}`}>
                    <UiIcon name="victory-point" label="VP" /> <Flash value={p.totalVP} />
                  </span>
                  <span title="Số thức thần" data-hud="cards" data-pid={p.id}>
                    <UiIcon name="cards" label="Thức thần" /> <Flash value={p.cardCount} />
                  </span>
                  <span title="Vị trí hiện tại">Ô {p.position}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </aside>

      <section className="board-area">
        <Board game={boardGame} selected={selected} onSelect={(i) => {
          if (swallowZone.current) { swallowZone.current = false; return; }
          setSelected(i);
          setInfoOpen(true);
        }} focusTile={focusTile} botIds={botIds} overlay={
          <>
        {selTile && infoOpen && (
          <aside className="drawer tile-drawer autohide" aria-label="Thông tin ô" key={selected ?? -1} style={{ ['--autohide' as string]: `${INFO_AUTOHIDE_MS}ms` }} data-paused={infoHover || undefined} onPointerEnter={() => setInfoHover(true)} onPointerLeave={() => setInfoHover(false)} onFocus={() => setInfoHover(true)}>
            <div className="tile-detail ctx">
              <button className="icon-btn ctx-close" onClick={() => setInfoOpen(false)} aria-label="Đóng thông tin ô" title="Đóng">
                <UiIcon name="close" />
              </button>
              {selBoss ? (
                <BossInfo boss={selBoss} />
              ) : selRegion ? (
                <>
                  <h3 className="banner-title">{selRegion.name}</h3>
                  <dl className="info-rows">
                    <div>
                      <dt>
                        <UiIcon name="territory" /> Chủ sở hữu
                      </dt>
                      <dd className={selOwner ? '' : 'none'}>
                        {selOwner ? (
                          <>
                            <span className="owner-dot" style={{ background: selOwner.color }} /> {selOwner.name}
                          </>
                        ) : (
                          'Chưa có'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Hệ</dt>
                      <dd>
                        <ElIcon element={selRegion.element} /> {selRegion.element}
                      </dd>
                    </div>
                    {!selOwner && (
                      <div>
                        <dt>Giá mua</dt>
                        <dd>{RULES.territory.purchasePrice} <UiIcon name="currency" label="linh thạch" /></dd>
                      </div>
                    )}
                  </dl>
                  {selOwner && (
                    <div className="lv-ladder" aria-label="Cấp lãnh địa">
                      <LevelCrest level={selTerr!.level} />
                      <ol>
                        {[0, 1, 2, 3].map((lv) => (
                          <li key={lv} className={`${lv === selTerr!.level ? 'cur' : ''} ${lv < selTerr!.level ? 'past' : ''}`}>
                            <b>Cấp {lv}</b>
                            <span>Phí {RULES.territory.tollByLevel[String(lv)]} <UiIcon name="currency" label="linh thạch" /></span>
                            <span>{RULES.territory.vpByLevel[String(lv)]} <UiIcon name="victory-point" label="VP" /></span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {selOwner && (
                    <div className="garrison-view">
                      <div className="gv-head">
                        <strong>
                          <UiIcon name="battle" /> Trấn thủ ({selOwner.id === game.myId ? garrison.length : hiddenGarrison}/3){selOwner.id === game.myId ? ` · ${garrisonPower}` : ''}
                        </strong>
                        {selOwner.id === game.myId && (
                          <button className="btn primary" disabled={!(myTurn && (game.phase === 'WAIT_ROLL' || game.phase === 'TURN_MANAGE')) || busy} title="Chỉ đổi được trong lượt của bạn (trước khi gieo hoặc sau khi xử lý ô)" onClick={() => { setManageSlot(selTerr!.regionSlot); setManageOpen(true); }}>
                            Đổi trấn thủ
                          </button>
                        )}
                      </div>
                      <div className="gv-cards">
                        {selOwner.id === game.myId
                          ? [0, 1, 2].map((i) => {
                              const c = garrison[i];
                              return c ? <ArtCard key={i} definitionId={c.definitionId} card={c} className="mini" /> : <div key={i} className="art-card empty-slot mini">Trống</div>;
                            })
                          : [0, 1, 2].map((i) =>
                              i < hiddenGarrison ? (
                                <CardBack key={i} className="hidden-garrison mini" label="Thức thần trấn thủ (ẩn)" size="thumb" />
                              ) : (
                                <div key={i} className="art-card empty-slot mini">Trống</div>
                              ),
                            )}
                      </div>
                      {selOwner.id !== game.myId && <p className="hint">Thức thần trấn thủ được giữ bí mật cho tới khi giao tranh.</p>}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {TILE_ART[selTile.type] && <img className="detail-thumb tile" src={assetUrl(TILE_ART[selTile.type])} alt={TILE_META[selTile.type].label} />}
                  <h3>
                    {!TILE_ART[selTile.type] && `${TILE_META[selTile.type].icon} `}
                    {TILE_META[selTile.type].label}
                  </h3>
                  <p className="muted">Ô {selTile.index}</p>
                  <p>{TILE_META[selTile.type].description}</p>
                  {selTile.bloom && <p className="hint">🌸 Hoa Điểu Quyển của {game.players.find((p) => p.id === selTile.bloom!.ownerId)?.name ?? '?'} biến ô {TILE_META[selTile.bloom.was].label} thành suối, tới hết lượt này.</p>}
                </>
              )}
            </div>
          </aside>
        )}
        {(
          <aside className="drawer log-drawer" aria-label="Nhật ký" hidden={!logOpen}>
            <div className="drawer-head">
              <strong>
                <UiIcon name="history" /> Nhật ký
              </strong>
              <button className="icon-btn" onClick={() => setLogOpen(false)} aria-label="Đóng nhật ký" title="Đóng">
                <UiIcon name="close" />
              </button>
            </div>
            <ol className="log" aria-live="polite">
              {logItems}
            </ol>
          </aside>
        )}
          </>
        } />
      </section>

      <aside className="panel side-right" aria-label="Lượt chơi">
        <div className="actions">
          <StatusStrip game={shown} onOpenEvents={() => setEventsOpen(true)} />
          <div className={`turn-card ${myTurn ? 'mine' : ''}`} role="status">
            {iAmOut && !over ? (
              <strong>Bạn đã rời trận (bị xử thua). Bạn vẫn có thể xem tiếp.</strong>
            ) : over ? (
              <strong>Thắng: {game.winnerIds?.map((id) => game.players.find((p) => p.id === id)?.name).join(', ')}</strong>
            ) : (
              <>
                <div className="tc-who">
                  <span className="seat-dot small" style={{ background: current?.color }} />
                  {game.guest ? <strong>{myTurn ? 'Bạn bị đẩy: xử lý ô này' : `${current?.name} bị đẩy, đang xử lý ô`}</strong> : myTurn ? <strong>Lượt của bạn</strong> : <strong>Lượt của {current?.name}</strong>}
                </div>
                <div className="tc-phase">{waitingFor ? `${waitingFor} · ${phaseText}` : phaseText}</div>
                {current && current.riftFailed !== null && !over && (
                  <div className="bonus-note rift-note" role="status">
                    🕳️ {myTurn ? 'Bạn' : current.name} đang kẹt ở Khe Nứt Thời Không: gieo ra {RULES.specialTiles.rift.escapeFaces.join(' hoặc ')} để thoát ({current.riftFailed}/{RULES.specialTiles.rift.maxStuckTurns} lần trượt, lần thứ {RULES.specialTiles.rift.maxStuckTurns} được thả).
                  </div>
                )}
                {game.bonusRoll && (game.bonusRoll.waiting || game.bonusRoll.pending) && (
                  <div className="bonus-note" role="status">🎲 Ra {RULES.board.bonusRollFaces.join(' hoặc ')}: {game.bonusRoll.waiting ? 'được gieo thêm 1 lần!' : 'xử lý ô xong sẽ được gieo thêm.'}</div>
                )}
                <TurnTimer deadline={game.deadline} tick={myTurn || !!game.interrupt?.awaiting.includes(myId)} />
              </>
            )}
          </div>
          <div className="action-row">
            <Dice value={lastRoll?.value ?? null} rollId={lastRoll?.rollId ?? 0} />
            {over ? (
              <button className="btn primary big" onClick={client.forget}>
                Về trang chủ
              </button>
            ) : game.phase === 'WAIT_ROLL' ? (
              <button className={`btn primary big ${game.bonusRoll?.waiting ? 'bonus-roll' : ''}`} disabled={!myTurn || busy} onClick={() => client.act({ type: 'roll' })}>
                {game.bonusRoll?.waiting ? '🎲 Gieo thêm' : me?.riftFailed !== null && myTurn ? 'Gieo thoát' : 'Gieo xúc xắc'}
              </button>
            ) : game.phase === 'ROLL_MODIFIER' ? (
              <button className="btn primary big" disabled={!myTurn} onClick={() => client.act({ type: 'rollModify', kind: 'none' })}>
                Giữ nguyên ({game.roll?.value})
              </button>
            ) : game.phase === 'TILE_ACTION' ? (
              <button className="btn primary big" disabled={!myTurn || busy || !!game.bossEncounter} onClick={() => client.act({ type: 'resolveTile' })}>
                {game.bossEncounter ? 'Đánh Boss…' : game.pending ? 'Bỏ qua' : 'Tiếp tục'}
              </button>
            ) : (
              <button className="btn primary big" disabled={!myTurn || busy || game.phase !== 'TURN_MANAGE'} onClick={() => client.act({ type: 'endTurn' })}>
                Kết thúc lượt
              </button>
            )}
          </div>
          {!over && myTurn && !busy && game.mySkills && <MapSkillBar game={game} act={(a) => client.act(a as never)} />}
          {!over && game.phase === 'WAIT_ROLL' && myTurn && me && me.riftFailed !== null && (
            <button className="btn rift-pay" disabled={busy || me.coins < RULES.specialTiles.rift.escapeCost} onClick={() => client.act({ type: 'riftPay' })} title="Trả linh thạch để thoát Khe Nứt rồi gieo bình thường">
              🕳️ Trả {RULES.specialTiles.rift.escapeCost} <UiIcon name="currency" label="linh thạch" /> để thoát Khe Nứt
            </button>
          )}
          {me && (
            <div className="my-res" title="Tài nguyên của bạn">
              <span>
                <UiIcon name="currency" label="Linh thạch" /> <Flash value={(shownMe ?? me).coins} />
              </span>
              <span>
                <UiIcon name="victory-point" label="VP" /> <Flash value={(shownMe ?? me).totalVP} />
              </span>
            </div>
          )}
          {shownMe && shownMe.vault.length > 0 && <VaultPanel deposits={shownMe.vault} round={shown.tableRound} />}
          <nav className="menu-grid" aria-label="Chức năng">
            <button className="menu-btn" onClick={() => setCollection('cards')}>
              <UiIcon name="cards" /> <span>Thức thần <span className="nowrap">(<Flash value={shown.myCards.length} />)</span></span>
            </button>
            <button className="menu-btn" onClick={() => setCollection('team')}>
              <UiIcon name="battle" /> <span>Đội hình</span>
            </button>
            <button className="menu-btn" disabled={!(myTurn && (game.phase === 'WAIT_ROLL' || game.phase === 'TURN_MANAGE'))} onClick={() => { setManageSlot(undefined); setManageOpen(true); }}>
              <UiIcon name="territory" /> <span>Lãnh địa</span>
            </button>
            <button className="menu-btn" aria-pressed={logOpen} onClick={() => setLogOpen((o) => !o)}>
              <UiIcon name="history" /> <span>Nhật ký</span>
            </button>
            <button className="menu-btn codex-open" onClick={() => setCodexOpen(true)}>
              <CodexIcon /> <span>Đồ giám</span>
            </button>
          </nav>
        </div>
      </aside>

      {collection && <CollectionModal game={game} act={(a) => client.act(a as never)} myTurn={myTurn} initialTab={collection} onClose={() => setCollection(null)} onOpenCard={setOpenCard} />}
      {leaveOpen && (
        <div className="modal-backdrop" onClick={() => setLeaveOpen(false)}>
          <div className="modal panel" role="dialog" aria-modal="true" aria-label="Xác nhận thoát trận" onClick={(e) => e.stopPropagation()}>
            <h2>Thoát trận?</h2>
            <p>Thoát giữa trận sẽ bị <strong>xử thua</strong>: bạn rời bàn cờ, lãnh địa trở về vô chủ, thức thần và linh thạch không còn. Mất kết nối quá 30 giây cũng bị xử thua như vậy.</p>
            <div className="modal-actions">
              <button className="btn danger" onClick={() => { setLeaveOpen(false); void client.leaveGame(); }}>Thoát và chịu thua</button>
              <button className="btn primary" onClick={() => setLeaveOpen(false)} autoFocus>Ở lại</button>
            </div>
          </div>
        </div>
      )}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {updatesOpen && <UpdatesModal onClose={() => setUpdatesOpen(false)} />}
      {codexOpen && <CodexModal onClose={() => setCodexOpen(false)} />}
      {eventsOpen && <EventsModal game={game} onClose={() => setEventsOpen(false)} />}

      {game.bossEncounter && (myTurn || game.bossEncounter.forced) && (!busy || bossShown === game.bossEncounter.encounterId) && (
        <BossEncounterModal
          key={game.bossEncounter.encounterId}
          game={game}
          onFight={(bossInstanceId, order, support) => client.act(game.bossEncounter?.forced ? { type: 'bossRaidFight', order, support } : { type: 'bossFight', bossInstanceId, order, support })}
        />
      )}
      {game.phase === 'OPTIONAL_ENCOUNTER' && myTurn && !busy && !game.interrupt && game.encounter && <EncounterModal key={`enc-${game.turnSerial}`} game={game} act={(a) => client.act(a as never)} />}
      {game.interrupt && !busy && <InterruptModal key={`${game.interrupt.kind}-${game.version}`} game={game} act={(a) => client.act(a as never)} />}
      {battle?.kind === 'mon' && <MonsterRecapModal key={battle.id} game={battle.game} onClose={closeBattle} />}
      {battle?.kind === 'pvp' && <PvpRecapModal key={battle.id} game={battle.game} onClose={closeBattle} />}
      {showClaim && <ClaimScene key={game.claim!.serial} game={game} claim={game.claim!} onDone={() => setClaimSeen(game.claim!.serial)} />}
      {game.phase === 'ROLL_MODIFIER' && myTurn && game.roll && stageClear && (
        <div className="modal-backdrop">
          <div className="modal panel boss-modal" role="dialog" aria-modal="true" aria-label="Chỉnh xúc xắc">
            <h2>🎲 Xúc xắc: {game.roll.value}</h2>
            <p className="hint">Chọn tối đa 1 kỹ năng chỉnh xúc xắc trong lượt này (hồi chiêu tính theo lượt của bạn).</p>
            <div className="modal-actions">
              {game.roll.options.map((o, i) => {
                const c = game.myCards.find((x) => x.id === o.cardId);
                const name = c ? CARD_BY_ID.get(c.definitionId)?.displayName : o.cardId;
                return (
                  <button key={i} className="btn" onClick={() => client.act(o.kind === 'delta' ? { type: 'rollModify', kind: 'delta', cardId: o.cardId, delta: o.delta } : { type: 'rollModify', kind: o.kind, cardId: o.cardId })}>
                    {name}: {o.kind === 'reroll' ? 'gieo lại' : o.kind === 'flip' ? `mặt đối diện → ${game.roll!.value + o.delta}` : `${o.delta > 0 ? '+' : ''}${o.delta} → ${Math.max(1, game.roll!.value + o.delta)}${c && CARD_BY_ID.get(c.definitionId)?.effectKey === 'summon_step_1' ? ' (🏮 tới ô Triệu hồi)' : c && CARD_BY_ID.get(c.definitionId)?.effectKey === 'dice_24_step_1' ? ' (🎻 đi thêm 1 ô)' : ''}`}
                  </button>
                );
              })}
              <button className="btn primary" onClick={() => client.act({ type: 'rollModify', kind: 'none' })}>
                Giữ nguyên
              </button>
            </div>
          </div>
        </div>
      )}
      {game.pending && myTurn && !busy && !game.interrupt && !game.bossEncounter && <PendingModal key={`${game.pending.kind}-${game.version}`} game={game} act={(a) => client.act(a as never)} />}
      {manageOpen && <ManageModal game={game} act={(a) => client.act(a as never)} onlySlot={manageSlot} onClose={() => setManageOpen(false)} />}
      {battle?.kind === 'boss' && <BossRecapModal key={battle.id} game={battle.game} onClose={closeBattle} />}
      {openCard && <CardDetail card={openCard} onClose={() => setOpenCard(null)} />}
      <FlowBanners items={flow.items} text={logText} />
      <FxLayer game={game} myId={myId} warLog={!flowStage && !battle && warPending ? warLog : null} onWarDone={setWarSeen} onShowing={setFxShowing} onWaiting={setFxWaiting} />
      {over && !busy && <GameOverRanking game={game} onHome={client.forget} />}
    </main>
  );
}

/** Đợt 12: kỹ năng bản đồ chủ động — Quỷ Nữ Hồng Diệp (lá phong), Nhất Mục Liên (lá chắn lãnh địa); đợt 14: Khôi Lỗi Sư (đẩy người chơi). */
function MapSkillBar({ game, act }: { game: GameView; act: (a: unknown) => void }) {
  const sk = game.mySkills!;
  const [foe, setFoe] = useState<string | null>(null);
  const foes = sk.shield?.foes ?? [];
  const sealed = foe && foes.includes(foe) ? foe : foes[0];
  const tileName = (i: number) => {
    const t = game.territories.find((x) => x.tileIndex === i);
    return t ? REGION_BY_ID.get(t.regionId)?.name ?? `Ô ${i}` : TILE_META[game.tiles[i].type].label;
  };
  return (
    <div className="map-skills" role="group" aria-label="Kỹ năng bản đồ">
      {sk.maple && (
        <div className="ms-row">
          <span className="ms-title">🍁 Lá phong</span>
          {sk.maple.tiles.map((t) => (
            <button key={t} className="btn small" onClick={() => act({ type: 'placeMaple', tile: t })} title="Đối thủ đầu tiên đi qua ô này phải dừng lại">
              Ô {t} · {tileName(t)}
            </button>
          ))}
        </div>
      )}
      {sk.puppet && (
        <div className="ms-row">
          <span className="ms-title">🎎 Khôi Lỗi</span>
          {sk.puppet.targets.map((t) => {
            const name = game.players.find((x) => x.id === t.id)?.name ?? t.id;
            return (
              <span key={t.id} className="ms-pair">
                <button className="btn small" onClick={() => act({ type: 'puppetMove', targetId: t.id, dir: -1 })} title={`Đẩy ${name} lùi 1 ô (tới ô ${t.tiles[1]} · ${tileName(t.tiles[1])}), người đó phải xử lý ô mới`}>
                  ◀ {name}
                </button>
                <button className="btn small" onClick={() => act({ type: 'puppetMove', targetId: t.id, dir: 1 })} title={`Đẩy ${name} tiến 1 ô (tới ô ${t.tiles[0]} · ${tileName(t.tiles[0])}), người đó phải xử lý ô mới`}>
                  {name} ▶
                </button>
              </span>
            );
          })}
        </div>
      )}
      {sk.shield && (
        <div className="ms-row">
          {foes.length > 0 && (
            <>
              <span className="ms-title">📿 Niêm phong</span>
              {foes.map((id) => {
                const q = game.players.find((x) => x.id === id);
                return (
                  <button key={id} className="btn small ms-foe" style={{ ['--seat' as string]: q?.color }} aria-pressed={id === sealed} onClick={() => setFoe(id)} title={`Khóa 1 thức thần xuất chiến ngẫu nhiên của ${q?.name} trong ${RULES.skills.sealFoeTurns} lượt`}>
                    {q?.name}
                  </button>
                );
              })}
            </>
          )}
          <span className="ms-title">🛡️ Lá chắn</span>
          {sk.shield.slots.map((slot) => {
            const t = game.territories.find((x) => x.regionSlot === slot)!;
            return (
              <button key={slot} className="btn small" onClick={() => act({ type: 'shieldTerritory', territorySlot: slot, ...(sealed ? { targetId: sealed } : {}) })} title="Lần phòng thủ thất bại kế tiếp không bị chiếm hay hạ cấp">
                {REGION_BY_ID.get(t.regionId)?.name ?? `Vùng ${slot + 1}`}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
