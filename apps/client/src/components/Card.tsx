import { CARD_BY_ID, PLACEHOLDER_SHIKIGAMI_IMAGE, RULES, effectStatus, regionsFavoring, type CardView } from '@zomj/game-core';
import { assetUrl } from './ui';
import { ElIcon } from '../assets/registry';

const assignmentLabel = (c: CardView) =>
  c.assignment.kind === 'active' ? `Xuất chiến ${c.assignment.slot + 1}` : c.assignment.kind === 'garrison' ? 'Trấn thủ' : 'Dự bị';

/** Thẻ thức thần 2D với placeholder; ảnh import (imageUrl) thay thế khi có. */
export function Card({ card, onOpen }: { card: CardView; onOpen?: () => void }) {
  const def = CARD_BY_ID.get(card.definitionId);
  if (!def) return <div className="card missing">Thẻ không rõ</div>;
  const img = assetUrl(def.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE);
  return (
    <button className={`card rarity-${def.rarity}`} onClick={onOpen} aria-label={`${def.displayName}, ${def.rarity}, chiến lực ${def.basePower}`}>
      <div className="card-art">
        <img
          src={img}
          alt=""
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = assetUrl(PLACEHOLDER_SHIKIGAMI_IMAGE);
          }}
        />
        <span className="card-rarity">{def.rarity}</span>
        <span className="card-power" title="Chiến lực">
          {def.basePower}
        </span>
      </div>
      <div className="card-body">
        <div className="card-name">{def.displayName}</div>
        <div className="card-elements">
          {def.elements.map((e) => (
            <span key={e} className="el-badge">
              <ElIcon element={e} /> {e}
            </span>
          ))}
        </div>
        <div className="card-effect">{def.effectText}</div>
        <div className="card-foot">
          <span>{assignmentLabel(card)}</span>
          {card.restUntilTurn !== null && <span className="tag warn">Nghỉ</span>}
        </div>
      </div>
    </button>
  );
}

export function CardDetail({ card, onClose }: { card: CardView; onClose: () => void }) {
  const def = CARD_BY_ID.get(card.definitionId)!;
  const status = effectStatus(def.effectKey);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal panel" role="dialog" aria-modal="true" aria-label={def.displayName} onClick={(e) => e.stopPropagation()}>
        <div className="card-detail">
          <Card card={card} />
          <div>
            <h2>{def.displayName}</h2>
            <p>
              <strong>{def.rarity}</strong> · Chiến lực {def.basePower} · {def.elements.map((e, i) => (
                <span key={e}>
                  {i > 0 && ', '}
                  <ElIcon element={e} /> {e}
                </span>
              ))}
            </p>
            <p>Vai trò: {def.roles.join(', ')}</p>
            <p className="effect-full">{def.effectText}</p>
            {regionsFavoring(def.id).length > 0 && <p>Tại {regionsFavoring(def.id).map((r) => r.name).join(', ')}: +{RULES.combat.regionPowerBonus} chiến lực</p>}
            {status !== 'implemented' && <p className="tag warn">Kỹ năng chưa kích hoạt trong bản hiện tại</p>}
          </div>
        </div>
        <button className="btn" onClick={onClose} autoFocus>
          Đóng
        </button>
      </div>
    </div>
  );
}
