import { useState } from 'react';
import { CARD_BY_ID, PLACEHOLDER_SHIKIGAMI_IMAGE, primeBoostOf, type CardView } from '@zomj/game-core';
import { assetUrl } from './ui';
import { CARD_BACK, ElIcon, UiIcon } from '../assets/registry';
import type { UsageInfo } from './usage';
import { LiveArt } from './LiveArt';

/** Màu số chiến lực theo thay đổi so với gốc: tăng xanh, giảm đỏ. */
export const powerTone = (power?: number, base?: number) => (power === undefined || base === undefined || power === base ? '' : power > base ? 'up' : 'down');

/** Thẻ "art-first" (ảnh nhân vật chiếm toàn thẻ; tên + chiến lực ở thanh dưới). Mọi số liệu lấy từ định nghĩa/trạng thái thật. */
export function ArtCard({
  definitionId,
  card,
  power,
  base,
  onOpen,
  selected,
  className,
  note,
  usage,
  live = false,
}: {
  definitionId: string;
  card?: CardView;
  /** Chiến lực hiển thị (mặc định basePower; recap truyền giá trị cuối). */
  power?: number;
  /** Chiến lực gốc để so: `power` cao hơn → xanh, thấp hơn → đỏ (đợt 23). */
  base?: number;
  onOpen?: () => void;
  selected?: boolean;
  className?: string;
  note?: string;
  /** Băng nhãn rõ "đang dùng ở đâu" (xuất chiến / trấn thủ vùng nào). */
  usage?: UsageInfo;
  /** Tranh động liên tục (màn chiến đấu, triệu hồi, xem chi tiết). Mặc định chỉ động khi rê chuột. */
  live?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const def = CARD_BY_ID.get(definitionId);
  if (!def) return <div className="art-card missing">?</div>;
  const resting = card && card.restUntilTurn !== null;
  const body = (
    <>
      <img
        className="ac-art"
        src={assetUrl(def.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE)}
        alt=""
        loading="lazy"
        draggable={false}
        onError={(e) => ((e.currentTarget as HTMLImageElement).src = assetUrl(PLACEHOLDER_SHIKIGAMI_IMAGE))}
      />
      {(live || hover) && !resting && <LiveArt src={assetUrl(def.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE)} element={def.elements[0]} element2={def.elements[1]} className="ac-art" />}
      {live && (def.rarity === 'SSR' || def.rarity === 'SP') && <span className="ac-foil" aria-hidden />}
      <span className="ac-rarity">{def.rarity}</span>
      <span className="ac-elements">
        {def.elements.map((e) => (
          <ElIcon key={e} element={e} />
        ))}
      </span>
      {resting && (
        <span className="ac-rest" title="Thức thần bị đánh bại: đang hồi phục">
          <b>{card!.restTurns ?? 1}</b>
          <small>lượt hồi</small>
        </span>
      )}
      {(resting || note) && <span className="ac-badge">{resting ? 'Nghỉ' : note}</span>}
      {usage && (
        <span className={`ac-usage u-${usage.kind}`} title={`${usage.title} · ${usage.detail}`}>
          <b>{usage.kind === 'active' ? '⚔' : '🏯'} {usage.title}</b>
          <small>{usage.detail}</small>
        </span>
      )}
      <span className="ac-plate">
        <span className="ac-name">{def.displayName}</span>
        <span className={`ac-power ${powerTone(power, base)}`} title="Chiến lực">
          <UiIcon name="battle" /> {power ?? def.basePower + (card?.runtimeBonus ?? 0)}
          {power === undefined && card?.runtimeBonus ? <small className="ac-runtime" title="Chiến lực tích lũy">+{card.runtimeBonus}</small> : null}
          {power === undefined && card?.songCharge ? <small className="ac-runtime" title="Điểm tích Khiêu Ca (đủ 3: trận kế tiếp +3)">♪{card.songCharge}</small> : null}
          {power === undefined && card?.seals ? <small className="ac-runtime" title="Ấn ký Bì Sa Thiên Môn (đủ 3: +1 VP)">印{card.seals}</small> : null}
          {power === undefined && card?.primed ? <small className="ac-runtime" title={`${def.displayName}: trận kế tiếp +${primeBoostOf(def.effectKey)}`}>+{primeBoostOf(def.effectKey)}!</small> : null}
        </span>
      </span>
    </>
  );
  const cls = `card art-card ${usage ? `has-usage u-${usage.kind}` : ''} rarity-${def.rarity} ${selected ? 'selected' : ''} ${resting ? 'resting' : ''} ${className ?? ''}`;
  const aria = `${def.displayName}, ${def.rarity}, chiến lực ${power ?? def.basePower + (card?.runtimeBonus ?? 0)}${usage ? `, ${usage.title} ${usage.detail}` : ''}`;
  const hov = { onPointerEnter: () => setHover(true), onPointerLeave: () => setHover(false) };
  return onOpen ? (
    <button {...hov} className={cls} onClick={onOpen} aria-label={aria} title={def.effectText}>
      {body}
    </button>
  ) : (
    <div {...hov} className={cls} role="group" aria-label={aria} title={def.effectText}>
      {body}
    </div>
  );
}

/** Mặt sau thẻ thức thần (thẻ úp: chưa lật / bị giữ kín). Ảnh giữ nguyên tỉ lệ (contain), không méo. */
export function CardBack({ className = '', label = 'Thức thần chưa lật', size = 'full' }: { className?: string; label?: string; size?: 'full' | 'thumb' }) {
  return (
    <div className={`art-card card-back ${className}`} role="img" aria-label={label}>
      <img className="cb-art" src={assetUrl(CARD_BACK[size])} alt="" draggable={false} />
    </div>
  );
}
