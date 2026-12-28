import { useEffect } from 'react';
import { CARD_BY_ID, EVENT_BY_ID, type Rarity } from '@zomj/game-core';
import { ArtCard } from '../../components/ArtCard';
import { assetUrl } from '../../components/ui';
import { TILE_ART, UiIcon, eventArt } from '../../assets/registry';
import { UPDATES } from './changelog';

/** Biểu tượng bảng cáo thị gỗ có mái (cùng tông bộ icon UI). */
export function UpdatesIcon() {
  return (
    <svg className="ui-ico" viewBox="0 0 64 64" aria-hidden>
      <path d="M14 20h6v40h-6zM44 20h6v40h-6z" fill="#8a5f22" stroke="#5d3d12" strokeWidth="1.5" />
      <path d="M10 22h44v26H10z" fill="#f3e3bd" stroke="#e2b659" strokeWidth="3" />
      <path d="M32 3 60 17v6H4v-6z" fill="#b5322b" stroke="#e2b659" strokeWidth="3" strokeLinejoin="round" />
      <path d="M17 30h30M17 36h30M17 42h18" stroke="#1b2450" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const RANK: Record<Rarity, number> = { SP: 0, SSR: 1, SR: 2, R: 3 };

const BeforeAfter = ({ change }: { change: [string, string] }) => (
  <dl>
    <dt>Trước</dt>
    <dd className="old">{change[0]}</dd>
    <dt className="now">Nay</dt>
    <dd>{change[1]}</dd>
  </dl>
);

export function UpdatesModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const latest = UPDATES[0];
  const cards = latest.cards
    .flatMap((c) => {
      const def = CARD_BY_ID.get(c.id);
      return def ? [{ ...c, def }] : [];
    })
    .sort((a, b) => RANK[a.def.rarity] - RANK[b.def.rarity] || a.def.displayName.localeCompare(b.def.displayName, 'vi'));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal collection updates" role="dialog" aria-modal="true" aria-label="Thông tin cập nhật" onClick={(e) => e.stopPropagation()}>
        <header className="col-head">
          <div className="up-title">
            <h2>Thông tin cập nhật</h2>
            <span>{latest.date}</span>
          </div>
          <button className="icon-btn close" onClick={onClose} aria-label="Đóng thông tin cập nhật" title="Đóng" autoFocus>
            <UiIcon name="close" />
          </button>
        </header>
        <div className="up-scroll">
          {!!latest.rules?.length && (
            <>
              <h3 className="up-sec">Luật chơi</h3>
              <ul className="up-list up-rules">
                {latest.rules.map(({ title, tile, change }) => (
                  <li key={title}>
                    <img className="up-tile-art" src={assetUrl(TILE_ART[tile]!)} alt="" draggable={false} />
                    <div className="up-body">
                      <h3>{title}</h3>
                      <BeforeAfter change={change} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {cards.length > 0 && <h3 className="up-sec">Thức thần ({cards.length})</h3>}
          {cards.length > 0 && <ul className="up-list up-cards">
            {cards.map(({ id, def, power, skill }) => (
              <li key={id}>
                <ArtCard definitionId={id} />
                <div className="up-body">
                  <h3>{def.displayName}</h3>
                  {power && (
                    <p className="up-power">
                      Chiến lực <s>{power[0]}</s> <span aria-label="thành">→</span> <b>{power[1]}</b>
                    </p>
                  )}
                  {skill && <BeforeAfter change={skill} />}
                </div>
              </li>
            ))}
          </ul>}
          {latest.events.length > 0 && <h3 className="up-sec">Sự kiện ({latest.events.length})</h3>}
          {latest.events.length > 0 && <ul className="up-list up-events">
            {latest.events.map(({ id, effect }) => (
              <li key={id}>
                <img className="up-event-art" src={assetUrl(eventArt(id, 'thumb') ?? TILE_ART.event!)} alt="" loading="lazy" draggable={false} />
                <div className="up-body">
                  <h3>{EVENT_BY_ID.get(id)?.name}</h3>
                  <BeforeAfter change={effect} />
                </div>
              </li>
            ))}
          </ul>}
        </div>
      </div>
    </div>
  );
}
