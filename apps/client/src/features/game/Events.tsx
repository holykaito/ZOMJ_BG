import { CARD_BY_ID, EVENT_BY_ID, MARK_SOURCE, REGION_BY_ID, type EventStatus, type GameView } from '@zomj/game-core';
import { TILE_ART, UiIcon, eventArt } from '../../assets/registry';
import { PawnImg } from '../../components/Pawn';
import { statusLabel } from '../../components/Interact';
import { assetUrl } from '../../components/ui';
import { Rich } from '../../components/Rich';

/** Đợt 8: bảng "Sự kiện" — hiệu ứng sự kiện đang hoạt động (của mọi người) + các lá vừa rút. Chỉ hiển thị. */
export const EVENT_CATEGORY: Record<string, { label: string; cls: string }> = {
  BENEFICIAL: { label: 'Có lợi', cls: 'good' },
  NEGATIVE: { label: 'Bất lợi', cls: 'bad' },
  INTERACTION: { label: 'Tương tác', cls: 'mix' },
  GLOBAL: { label: 'Toàn bàn', cls: 'global' },
};

/** Hiệu ứng không đến từ lá sự kiện. */
const OTHER_SOURCE: Record<string, { name: string; cat: string }> = { SHRINE: { name: 'Thần Xã', cat: 'BENEFICIAL' }, [MARK_SOURCE]: { name: 'dấu Bỉ Ngạn Hoa', cat: 'NEGATIVE' } };

const STATUS_ICON: Record<string, string> = {
  WAIVE_TOLL: '🎫',
  TERRITORY_DISCOUNT: '🏯',
  NEXT_BATTLE_EVENT_BUFF: '⚔️',
  NEXT_BATTLE_EVENT_WEAKEN: '🩸',
  NEXT_BATTLE_LOSS_DRAW: '🛡️',
  NEXT_BATTLE_EVENT_CURSE: '☠️',
  NEXT_BATTLE_SKILL_LOCK: '🌺',
  SKIP_MOVE: '⛓️',
  EVENT_CARD_LOCK: '🔒',
  BLOCK_TERRITORY_TOLL: '🚧',
  DISABLE_REGION_BONUS: '🌫️',
  MERCHANT_DISCOUNT: '🏮',
  DISABLE_GUARD_COMBAT_BONUS: '🪨',
  FUSION_REDUCED_MATERIALS: '🔥',
  VAULT_NEXT_RATE: '🏦',
  BLOCK_ROLL_SKILLS: '🎲',
  BLOCK_TERRITORY_UPGRADE: '🏚️',
  PVP_BOUNTY: '🎯',
  NEXT_GARRISON_SUPPRESSION: '🌫️',
  BLOCK_DIRECT_PVP: '🕊️',
  SUMMON_EXTRA_CHOICE: '🔮',
};

function durationText(game: GameView, s: EventStatus, ownerName: string | undefined, ownerTurns: number | undefined): string {
  const parts: string[] = [];
  if (s.charges !== undefined) parts.push(`còn ${s.charges} lần`);
  if (s.startsOnOwnTurn !== undefined && ownerTurns !== undefined && s.startsOnOwnTurn > ownerTurns) parts.push(`áp dụng ở lượt kế của ${ownerName ?? '?'}`);
  if (s.expiresAfterOwnTurn !== undefined && ownerTurns !== undefined) {
    const n = s.expiresAfterOwnTurn - ownerTurns;
    parts.push(n <= 0 ? `hết sau lượt này của ${ownerName ?? '?'}` : `còn ${n} lượt của ${ownerName ?? '?'}`);
  }
  if (s.expiresBeforeTurnSerial !== undefined) {
    const k = s.expiresBeforeTurnSerial - game.turnSerial - 1;
    parts.push(k <= 0 ? 'hết khi sang lượt kế' : `còn ${k} lượt chơi`);
  }
  return parts.join(' · ') || 'đến khi được dùng';
}

/** Ai/đâu chịu hiệu ứng: người chơi, lãnh địa, thẻ, hay toàn bàn. */
function useTarget(game: GameView, s: EventStatus) {
  if (s.scope === 'GLOBAL') return { label: 'Toàn bàn', owner: undefined };
  if (s.scope === 'TERRITORY') {
    const t = game.territories.find((x) => x.regionSlot === Number(s.targetId));
    const owner = t?.ownerId ? game.players.find((p) => p.id === t.ownerId) : undefined;
    return { label: t ? `Lãnh địa ${REGION_BY_ID.get(t.regionId)?.name ?? ''}` : 'Lãnh địa', owner };
  }
  if (s.scope === 'CARD') {
    const mine = game.myCards.find((c) => c.id === s.targetId);
    const owner = mine ? game.players.find((p) => p.id === game.myId) : undefined;
    return { label: mine ? `Thẻ ${CARD_BY_ID.get(mine.definitionId)?.displayName ?? ''} của bạn` : 'Một thẻ của đối thủ', owner };
  }
  const p = game.players.find((x) => x.id === s.targetId);
  return { label: p ? (p.id === game.myId ? `${p.name} (bạn)` : p.name) : '?', owner: p };
}

function StatusCard({ game, s }: { game: GameView; s: EventStatus }) {
  const ev = EVENT_BY_ID.get(s.sourceEventId);
  const source = ev?.name ?? OTHER_SOURCE[s.sourceEventId]?.name;
  const cat = EVENT_CATEGORY[ev?.category ?? OTHER_SOURCE[s.sourceEventId]?.cat ?? 'GLOBAL'] ?? EVENT_CATEGORY.GLOBAL;
  const { label, owner } = useTarget(game, s);
  const mine = owner?.id === game.myId;
  return (
    <li className={`ev-status cat-${cat.cls} ${mine ? 'mine' : ''}`} style={owner ? { ['--seat' as string]: owner.color } : undefined}>
      <span className="ev-ico" aria-hidden>
        {STATUS_ICON[s.statusKey] ?? '📜'}
      </span>
      <div className="ev-body">
        <strong>{statusLabel(s)}</strong>
        <span className="ev-src">
          Từ {ev ? 'lá ' : ''}<em>{source ?? s.sourceEventId}</em> · <span className={`ev-cat ${cat.cls}`}>{cat.label}</span>
        </span>
        {ev?.description && <small className="ev-desc">{ev.description}</small>}
      </div>
      <div className="ev-target">
        {owner ? <PawnImg characterId={owner.characterId} color={owner.color} className="ev-av" /> : <span className="ev-globe" aria-hidden>🌐</span>}
        <span>{label}</span>
        <small className="ev-dur">⏳ {durationText(game, s, owner?.name, owner?.turnCount)}</small>
      </div>
    </li>
  );
}

export function EventsModal({ game, onClose }: { game: GameView; onClose: () => void }) {
  const recent = (game.recentEvents ?? []).slice().reverse();
  const nameOf = (id: string) => game.players.find((p) => p.id === id);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal panel events-modal" role="dialog" aria-modal="true" aria-label="Sự kiện đang hoạt động" onClick={(e) => e.stopPropagation()}>
        <header className="ev-head">
          <img src={assetUrl(TILE_ART.event!)} alt="" aria-hidden className="ev-head-art" />
          <div>
            <h2>Sự kiện</h2>
            <p className="muted">
              Bộ bài còn <strong>{game.eventDeckCounts.draw}</strong> lá · đã dùng {game.eventDeckCounts.discard}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Đóng bảng sự kiện" title="Đóng" autoFocus>
            <UiIcon name="close" />
          </button>
        </header>
        <section>
          <h3 className="ribbon">Đang hoạt động ({game.statuses.length})</h3>
          {game.statuses.length === 0 ? (
            <p className="hint ev-empty">Hiện không có hiệu ứng sự kiện nào đang hoạt động.</p>
          ) : (
            <ul className="ev-list">
              {game.statuses.map((s, i) => (
                <StatusCard key={`${s.statusKey}-${s.targetId}-${i}`} game={game} s={s} />
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 className="ribbon">Lá vừa rút</h3>
          {recent.length === 0 ? (
            <p className="hint ev-empty">Chưa ai rút lá sự kiện nào.</p>
          ) : (
            <ol className="ev-recent">
              {recent.map((r) => {
                const ev = EVENT_BY_ID.get(r.eventId);
                const p = nameOf(r.playerId);
                const cat = EVENT_CATEGORY[ev?.category ?? 'GLOBAL'] ?? EVENT_CATEGORY.GLOBAL;
                const art = eventArt(r.eventId, 'thumb');
                return (
                  <li key={r.serial} className={`ev-card cat-${cat.cls} ${art ? 'has-art' : ''}`} style={p ? { ['--seat' as string]: p.color } : undefined}>
                    {art && <img className="ev-card-art" src={assetUrl(art)} alt="" loading="lazy" />}
                    <div className="ev-card-top">
                      {p && <PawnImg characterId={p.characterId} color={p.color} className="ev-av" />}
                      <span className="ev-who">
                        <strong>{p?.name ?? '?'}</strong>
                        <small>Vòng {r.round}</small>
                      </span>
                      <span className={`ev-cat ${cat.cls}`}>{cat.label}</span>
                    </div>
                    <h4>{ev?.name ?? r.eventId}</h4>
                    {ev?.description && <p className="ev-desc">{ev.description}</p>}
                    {r.note && <p className="ev-note"><Rich>{r.note}</Rich></p>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
