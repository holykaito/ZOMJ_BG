import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BOSS_CONFIG, CARD_BY_ID, CARD_DEFINITIONS, ELEMENTS, EVENT_CONFIG, REGIONS, RULES, boostedIn, elementsOfRegion, regionsBoosting, type Element, type Rarity } from '@zomj/game-core';
import { ArtCard } from '../../components/ArtCard';
import { LiveArt } from '../../components/LiveArt';
import { assetUrl } from '../../components/ui';
import { ElIcon, TILE_ART, UiIcon, bossArt, eventArt, regionArt } from '../../assets/registry';
import { norm } from '../game/Collection';
import { EVENT_CATEGORY } from '../game/Events';

/**
 * Đồ giám: tra cứu toàn bộ thức thần, lá sự kiện, Boss, lãnh địa. Chỉ hiển thị, đọc thẳng từ data/*.json
 * nên thêm/sửa thẻ là tự có ở đây. Mở được cả ngoài trận (trang chủ, phòng chờ).
 */
type Tab = 'cards' | 'events' | 'bosses' | 'regions';
const TABS: { id: Tab; label: string; count: number; search: string }[] = [
  { id: 'cards', label: 'Thức thần', count: CARD_DEFINITIONS.length, search: 'Tìm tên hoặc kỹ năng…' },
  { id: 'events', label: 'Sự kiện', count: EVENT_CONFIG.events.length, search: 'Tìm lá sự kiện…' },
  { id: 'bosses', label: 'Boss', count: BOSS_CONFIG.bosses.length, search: 'Tìm Boss…' },
  { id: 'regions', label: 'Lãnh địa', count: REGIONS.length, search: 'Tìm lãnh địa…' },
];
const RARITIES = (['R', 'SR', 'SSR', 'SP'] as Rarity[]).filter((r) => CARD_DEFINITIONS.some((d) => d.rarity === r));
const CATEGORIES = Object.keys(EVENT_CATEGORY).filter((c) => EVENT_CONFIG.events.some((e) => e.category === c));
const TIER_NAME: Record<string, string> = { EARLY: 'Dễ', MID: 'Trung bình', LATE: 'Khó' };

/** Biểu tượng Đồ giám: sách đóng bìa chàm viền vàng (cùng tông bộ icon UI). */
export function CodexIcon() {
  return (
    <svg className="ui-ico codex-ico" viewBox="0 0 64 64" aria-hidden>
      <path d="M17 8h34a4 4 0 0 1 4 4v42a4 4 0 0 1-4 4H17a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="#8a5f22" />
      <path d="M17 48h35v7H17a3.5 3.5 0 0 1 0-7z" fill="#f3e3bd" />
      <path d="M18 51h34" stroke="#c9ac72" strokeWidth="1.4" />
      <path d="M17 9.5h34a2.5 2.5 0 0 1 2.5 2.5v34H17a7 7 0 0 0-5.5 2.500V15A5.5 5.5 0 0 1 17 9.500z" fill="#1b2450" stroke="#e2b659" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 11v34" stroke="#e2b659" strokeWidth="2" />
      <g fill="#f4c6bf" stroke="#c98a5a" strokeWidth="0.8">
        {[0, 72, 144, 216, 288].map((a) => (
          <path key={a} d="M37 27c-5-3-4.5-9 0-10.5 4.5 1.5 5 7.5 0 10.500z" transform={`rotate(${a} 37 28)`} />
        ))}
      </g>
      <circle cx="37" cy="28" r="2.4" fill="#e2b659" />
      <path d="M44 46v14l-3.5-3-3.5 3V46z" fill="#b5322b" stroke="#e2b659" strokeWidth="1" />
    </svg>
  );
}

const Els = ({ list }: { list: readonly Element[] }) => (
  <span className="cx-els">
    {list.map((e) => (
      <span key={e}>
        <ElIcon element={e} /> {e}
      </span>
    ))}
  </span>
);

/** Ảnh lớn ở khung chi tiết: thẻ thức thần / Boss phủ hiệu ứng hệ, lãnh địa là cảnh động. */
function Art({ src, element, scene }: { src: string; element: Element; scene?: boolean }) {
  return (
    <div className={`cx-art ${scene ? 'scene' : ''}`}>
      <img src={assetUrl(src)} alt="" />
      <LiveArt key={src} src={assetUrl(src)} element={element} kind={scene ? 'scene' : 'figure'} />
    </div>
  );
}

function Tile({ on, onClick, src, name, element, scene }: { on: boolean; onClick: () => void; src: string; name: string; element: Element; scene?: boolean }) {
  return (
    <button className={`cx-tile ${scene ? 'scene' : ''} ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      <img src={assetUrl(src)} alt="" loading="lazy" draggable={false} />
      <span>
        <ElIcon element={element} /> {name}
      </span>
    </button>
  );
}

/** Đợt 34: lãnh địa cộng chiến lực cho thức thần này. */
const FavoredBy = ({ id }: { id: string }) => {
  const names = regionsBoosting(id).map((r) => r.name);
  return names.length ? <p className="cx-line">Tại {names.join(', ')}: <b>+{RULES.combat.regionPowerBonus} chiến lực</b></p> : null;
};

function CardInfo({ id }: { id: string }) {
  const d = CARD_BY_ID.get(id)!;
  return (
    <>
      <ArtCard key={id} definitionId={id} live className="cx-card" />
      <h3>{d.displayName}</h3>
      <p className="cx-meta">
        <b className={`cx-rar r-${d.rarity}`}>{d.rarity}</b> <Els list={d.elements} />
        <span>Chiến lực <b>{d.basePower}</b></span>
      </p>
      <p className="cx-effect">{d.effectText}</p>
      <FavoredBy id={id} />
      <p className="cx-roles">
        {d.roles.map((r) => (
          <span key={r}>{r}</span>
        ))}
      </p>
    </>
  );
}

function EventDetail({ id }: { id: string }) {
  const e = EVENT_CONFIG.events.find((x) => x.id === id)!;
  const c = EVENT_CATEGORY[e.category] ?? EVENT_CATEGORY.GLOBAL;
  const art = eventArt(id);
  return (
    <>
      <div className={`cx-art cx-event-art ${art ? '' : 'generic'}`}>
        <img src={assetUrl(art ?? TILE_ART.event!)} alt="" />
      </div>
      <h3>{e.name}</h3>
      <p className="cx-meta">
        <span className={`cx-cat cat-${c.cls}`}>{c.label}</span>
      </p>
      <p className="cx-effect">{e.description}</p>
    </>
  );
}

function BossDetail({ id }: { id: string }) {
  const b = BOSS_CONFIG.bosses.find((x) => x.id === id)!;
  const tiers = BOSS_CONFIG.tiers;
  return (
    <>
      <Art src={bossArt(b.id) ?? TILE_ART.boss!} element={b.element} />
      <h3>{b.name}</h3>
      <p className="cx-meta">
        <Els list={[b.element]} />
      </p>
      <p className="cx-effect">
        <b>{b.traitName}.</b> {b.description}
      </p>
      <p className="cx-line">
        Thức thần hệ <Els list={b.favoredElements} /> được <b>+{BOSS_CONFIG.favoredBonus} chiến lực</b>
      </p>
      <table className="cx-table">
        <thead>
          <tr>
            <th>Vòng</th>
            <th>Boss</th>
            <th>Hộ vệ</th>
            <th>Thưởng</th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((t, i) => (
            <tr key={t.id}>
              <td>
                {t.startRound}–{tiers[i + 1] ? tiers[i + 1].startRound - 1 : RULES.gameEnd.maxTableRounds} <small>{TIER_NAME[t.id]}</small>
              </td>
              <td>
                <UiIcon name="battle" label="Chiến lực" /> {t.bossBasePower}
              </td>
              <td>{t.guards[0] + t.guards[1]} thẻ {BOSS_CONFIG.guardRarityByTier[t.id]}</td>
              <td>
                {t.coins} <UiIcon name="currency" label="linh thạch" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cx-line">
        Thắng còn được {RULES.gameEnd.bossWinVP} VP và 1 thẻ SR. Thua mất {BOSS_CONFIG.lossCoins} linh thạch.
      </p>
    </>
  );
}

function RegionDetail({ id, onCard }: { id: string; onCard: (id: string) => void }) {
  const r = REGIONS.find((x) => x.id === id)!;
  const fit = SORTED.filter((d) => boostedIn(r).includes(d.id));
  return (
    <>
      <Art src={regionArt(r.id, 'md')} element={r.element} scene />
      <h3>{r.name}</h3>
      <p className="cx-line">
        Hệ <Els list={elementsOfRegion(r)} />
      </p>
      <p className="cx-line">
        Thức thần cùng hệ, hoặc có tên riêng ở {r.name}, giao tranh tại đây được <b>+{RULES.combat.regionPowerBonus} chiến lực</b>, cả công lẫn thủ.
      </p>
      <h4>Thức thần được cộng ({fit.length})</h4>
      <div className="cx-fit">
        {fit.map((d) => (
          <ArtCard key={d.id} definitionId={d.id} className="mini" onOpen={() => onCard(d.id)} />
        ))}
      </div>
    </>
  );
}

const RANK: Record<Rarity, number> = { SP: 0, SSR: 1, SR: 2, R: 3 };
const SORTED = CARD_DEFINITIONS.slice().sort((a, b) => RANK[a.rarity] - RANK[b.rarity] || b.basePower - a.basePower || a.displayName.localeCompare(b.displayName, 'vi'));

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | 'all'; options: { id: T; node: ReactNode; cls?: string; name?: string }[]; onChange: (v: T | 'all') => void }) {
  return (
    <div className="filter-group" role="group" aria-label={label}>
      <button className={value === 'all' ? 'on' : ''} aria-pressed={value === 'all'} onClick={() => onChange('all')}>
        Tất cả
      </button>
      {options.map((o) => (
        <button key={o.id} className={`${o.cls ?? ''} ${value === o.id ? 'on' : ''}`} aria-pressed={value === o.id} aria-label={o.name} title={o.name} onClick={() => onChange(value === o.id ? 'all' : o.id)}>
          {o.node}
        </button>
      ))}
    </div>
  );
}

export function CodexModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('cards');
  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [element, setElement] = useState<Element | 'all'>('all');
  const [category, setCategory] = useState<string | 'all'>('all');
  /** Mục đang xem; null = mục đầu danh sách (máy tính), chưa mở khung chi tiết (điện thoại). */
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const go = (t: Tab, id: string | null = null) => {
    setTab(t);
    setQ('');
    setRarity('all');
    setElement('all');
    setCategory('all');
    setPicked(id);
  };

  const ids = useMemo(() => {
    const k = norm(q.trim());
    const hit = (...s: string[]) => !k || s.some((x) => norm(x).includes(k));
    if (tab === 'cards') return SORTED.filter((d) => (rarity === 'all' || d.rarity === rarity) && (element === 'all' || d.elements.includes(element)) && hit(d.displayName, d.effectText, ...d.roles)).map((d) => d.id);
    if (tab === 'events') return EVENT_CONFIG.events.filter((e) => (category === 'all' || e.category === category) && hit(e.name, e.description)).map((e) => e.id);
    if (tab === 'bosses') return BOSS_CONFIG.bosses.filter((b) => hit(b.name, b.traitName, b.description)).map((b) => b.id);
    return REGIONS.filter((r) => hit(r.name, ...elementsOfRegion(r))).map((r) => r.id);
  }, [tab, q, rarity, element, category]);

  const cur = picked && ids.includes(picked) ? picked : ids[0];
  const open = !!picked && picked === cur;

  return (
    <div className="modal-backdrop codex-bg" onClick={onClose}>
      <div className="modal collection codex" role="dialog" aria-modal="true" aria-label="Đồ giám" onClick={(e) => e.stopPropagation()}>
        <header className="col-head">
          <div className="col-tabs" role="tablist" aria-label="Đồ giám">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
                {t.label} <small>({t.count})</small>
              </button>
            ))}
          </div>
          <button className="icon-btn close" onClick={onClose} aria-label="Đóng Đồ giám" title="Đóng" autoFocus>
            <UiIcon name="close" />
          </button>
        </header>
        <div className="col-body">
          <div className="col-main">
            <div className="col-filters">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={TABS.find((t) => t.id === tab)!.search} aria-label="Tìm trong Đồ giám" />
              {tab === 'cards' && (
                <>
                  <Choice label="Độ hiếm" value={rarity} onChange={setRarity} options={RARITIES.map((r) => ({ id: r, node: r, cls: `r-${r}` }))} />
                  <Choice label="Hệ" value={element} onChange={setElement} options={ELEMENTS.map((e) => ({ id: e, node: <ElIcon element={e} />, cls: 'el', name: e }))} />
                </>
              )}
              {tab === 'events' && <Choice label="Loại sự kiện" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ id: c, node: EVENT_CATEGORY[c].label }))} />}
            </div>
            <div className={`hand-grid cx-grid cx-${tab}`} key={tab}>
              {tab === 'cards' && ids.map((id) => <ArtCard key={id} definitionId={id} selected={id === cur} onOpen={() => setPicked(id)} />)}
              {tab === 'bosses' &&
                ids.map((id) => {
                  const b = BOSS_CONFIG.bosses.find((x) => x.id === id)!;
                  return <Tile key={id} on={id === cur} onClick={() => setPicked(id)} src={bossArt(id, 'thumb') ?? TILE_ART.boss!} name={b.name} element={b.element} />;
                })}
              {tab === 'regions' &&
                ids.map((id) => {
                  const r = REGIONS.find((x) => x.id === id)!;
                  return <Tile key={id} scene on={id === cur} onClick={() => setPicked(id)} src={regionArt(id, 'thumb')} name={r.name} element={r.element} />;
                })}
              {tab === 'events' &&
                ids.map((id) => {
                  const e = EVENT_CONFIG.events.find((x) => x.id === id)!;
                  const c = EVENT_CATEGORY[e.category] ?? EVENT_CATEGORY.GLOBAL;
                  const art = eventArt(id, 'thumb');
                  return (
                    <button key={id} className={`cx-event cat-${c.cls} ${id === cur ? 'on' : ''}`} aria-pressed={id === cur} onClick={() => setPicked(id)}>
                      <img className={art ? '' : 'generic'} src={assetUrl(art ?? TILE_ART.event!)} alt="" loading="lazy" draggable={false} />
                      <span className="cx-event-text">
                        <span className={`cx-cat cat-${c.cls}`}>{c.label}</span>
                        <strong>{e.name}</strong>
                        <span>{e.description}</span>
                      </span>
                    </button>
                  );
                })}
              {ids.length === 0 && <p className="muted">Không tìm thấy mục nào.</p>}
            </div>
          </div>
          {cur && (
            <aside className={`col-side cx-side ${open ? 'open' : ''}`} aria-label="Chi tiết" key={cur}>
              <button className="btn cx-back" onClick={() => setPicked(null)}>
                <UiIcon name="back" /> Danh sách
              </button>
              {tab === 'cards' && <CardInfo id={cur} />}
              {tab === 'events' && <EventDetail id={cur} />}
              {tab === 'bosses' && <BossDetail id={cur} />}
              {tab === 'regions' && <RegionDetail id={cur} onCard={(id) => go('cards', id)} />}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

/** Nút mở Đồ giám dùng ngoài trận (trang chủ, phòng chờ). */
export function CodexButton({ className = 'btn' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${className} codex-btn`} onClick={() => setOpen(true)}>
        <CodexIcon /> Đồ giám
      </button>
      {/* Khung cha có backdrop-filter sẽ nhốt cửa sổ `fixed` bên trong nó, nên gắn thẳng vào body. */}
      {open && createPortal(<CodexModal onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
