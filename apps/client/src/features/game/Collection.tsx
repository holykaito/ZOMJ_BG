import { useMemo, useState } from 'react';
import { CARD_BY_ID, ELEMENTS, type CardView, type Element, type GameView, type Rarity } from '@zomj/game-core';
import { ArtCard } from '../../components/ArtCard';
import { DnDSlots } from '../../components/DnDSlots';
import { cardUsage, cardUsageInfo } from '../../components/usage';
import { ELEMENT_ART, ElIcon, UiIcon } from '../../assets/registry';

type Act = (a: Record<string, unknown>) => void;
const RARITIES: Rarity[] = ['R', 'SR', 'SSR', 'SP'];
/** Bỏ dấu để tìm kiếm (dùng chung với Đồ giám). */
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

/** Cửa sổ Thức thần + Đội hình (bộ lọc theo độ hiếm/hệ, tìm kiếm, đội xuất chiến). Dữ liệu từ game.myCards. */
export function CollectionModal({ game, act, myTurn, initialTab, onClose, onOpenCard }: { game: GameView; act: Act; myTurn: boolean; initialTab: 'cards' | 'team'; onClose: () => void; onOpenCard: (c: CardView) => void }) {
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [element, setElement] = useState<Element | 'all'>('all');
  const canEdit = myTurn && (game.phase === 'WAIT_ROLL' || game.phase === 'TURN_MANAGE');
  const locked = (c: CardView) => game.statuses.some((s) => s.statusKey === 'EVENT_CARD_LOCK' && s.targetId === c.id);
  const team = [0, 1, 2].map((i) => game.myCards.find((c) => c.assignment.kind === 'active' && c.assignment.slot === i) ?? null);
  const teamPower = team.reduce((a, c) => a + (c ? CARD_BY_ID.get(c.definitionId)!.basePower : 0), 0);
  const presentRarities = RARITIES.filter((r) => game.myCards.some((c) => CARD_BY_ID.get(c.definitionId)?.rarity === r));
  const presentElements = ELEMENTS.filter((e) => game.myCards.some((c) => CARD_BY_ID.get(c.definitionId)?.elements.includes(e)));

  const list = useMemo(
    () =>
      game.myCards
        .filter((c) => {
          const d = CARD_BY_ID.get(c.definitionId)!;
          return (rarity === 'all' || d.rarity === rarity) && (element === 'all' || d.elements.includes(element)) && (!q.trim() || norm(d.displayName).includes(norm(q.trim())));
        })
        .sort((a, b) => CARD_BY_ID.get(b.definitionId)!.basePower - CARD_BY_ID.get(a.definitionId)!.basePower),
    [game.myCards, q, rarity, element],
  );

  const side = (
    <aside className="col-side" aria-label="Đội hình xuất chiến">
      <h3 className="ribbon">Đội hình xuất chiến</h3>
      <ol className="team-mini">
        {team.map((c, i) => {
          const d = c ? CARD_BY_ID.get(c.definitionId) : null;
          return (
            <li key={i} className={d ? '' : 'empty'}>
              <i className="slot-no" title={`Vị trí ${i + 1}`}>{i + 1}</i>
              {d ? (
                <>
                  <ArtCard definitionId={d.id} card={c!} className="mini" />
                  <span className="mini-meta">
                    <strong>{d.displayName}</strong>
                    <span>
                      <UiIcon name="battle" /> {d.basePower}
                    </span>
                  </span>
                </>
              ) : (
                <span className="muted">Vị trí {i + 1}: trống</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="power-total">
        <UiIcon name="battle" /> Chiến lực: <strong>{teamPower}</strong>
      </div>
      <button className="btn primary" onClick={onClose}>
        <UiIcon name="confirm" /> Xong
      </button>
    </aside>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal collection" role="dialog" aria-modal="true" aria-label="Thức thần và đội hình" onClick={(e) => e.stopPropagation()}>
        <header className="col-head">
          <div className="col-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'cards'} className={tab === 'cards' ? 'on' : ''} onClick={() => setTab('cards')}>
              <UiIcon name="cards" /> Thức thần <small>({game.myCards.length})</small>
            </button>
            <button role="tab" aria-selected={tab === 'team'} className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>
              <UiIcon name="battle" /> Đội hình
            </button>
          </div>
          <button className="icon-btn close" onClick={onClose} aria-label="Đóng" title="Đóng" autoFocus>
            <UiIcon name="close" />
          </button>
        </header>
        <div className="col-body">
          <div className="col-main">
            {tab === 'cards' ? (
              <>
                <div className="col-filters">
                  <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thức thần…" aria-label="Tìm thức thần" />
                  <div className="filter-group" role="group" aria-label="Độ hiếm">
                    <span>Độ hiếm</span>
                    <button className={rarity === 'all' ? 'on' : ''} aria-pressed={rarity === 'all'} onClick={() => setRarity('all')}>
                      Tất cả
                    </button>
                    {presentRarities.map((r) => (
                      <button key={r} className={`r-${r} ${rarity === r ? 'on' : ''}`} aria-pressed={rarity === r} onClick={() => setRarity(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <div className="filter-group" role="group" aria-label="Hệ">
                    <span>Hệ</span>
                    {presentElements.map((e) => (
                      <button key={e} className={`el ${element === e ? 'on' : ''}`} aria-pressed={element === e} aria-label={e} title={e} onClick={() => setElement(element === e ? 'all' : e)}>
                        <ElIcon element={e} />
                        {!ELEMENT_ART[e] && <small>{e}</small>}
                      </button>
                    ))}
                    <button className={element === 'all' ? 'on' : ''} aria-pressed={element === 'all'} onClick={() => setElement('all')}>
                      Tất cả
                    </button>
                  </div>
                </div>
                <div className="hand hand-grid">
                  {list.map((c) => (
                    <ArtCard key={c.id} definitionId={c.definitionId} card={c} onOpen={() => onOpenCard(c)} usage={cardUsageInfo(game, c)} />
                  ))}
                  {list.length === 0 && <p className="muted">Không có thức thần phù hợp bộ lọc.</p>}
                </div>
              </>
            ) : (
              <div className="team-edit">
                <p className="hint">{canEdit ? 'Chạm thức thần rồi chạm vị trí để đặt/đổi chỗ, hoặc giữ thẻ rồi kéo vào vị trí (đổi ngay).' : 'Chỉ đổi đội hình được ở lượt của bạn, trước khi gieo hoặc ở bước quản lý.'}</p>
                <DnDSlots
                  order={team.map((c) => c?.id ?? null)}
                  cards={game.myCards.filter((x) => team.some((t) => t?.id === x.id) || (x.restUntilTurn === null && !locked(x)))}
                  disabled={!canEdit}
                  noteFor={(c) => cardUsage(game, c)}
                  usageFor={(c) => cardUsageInfo(game, c)}
                  onChange={(order) => act({ type: 'setTeam', order })}
                />
              </div>
            )}
          </div>
          {side}
        </div>
      </div>
    </div>
  );
}
