import { useState, type ReactNode } from 'react';
import { BOSS_CONFIG, CARD_BY_ID, RULES, START_CARD_ROUNDS, TILE_META, rarityWeightsAt, type TileType } from '@zomj/game-core';
import { LevelCrest } from '../../board/Board';
import { ArtCard } from '../../components/ArtCard';
import { assetUrl } from '../../components/ui';
import { TILE_ART, UiIcon, bossArt } from '../../assets/registry';

/** Hướng dẫn chơi (đợt 22: ít chữ, nhiều hình). Mọi con số đọc từ data/*.json (RULES/BOSS_CONFIG), không viết cứng. */
const TABS = ['Cơ bản', 'Các ô', 'Lãnh địa', 'Giao tranh', 'Boss', 'Thức thần'] as const;
type Tab = (typeof TABS)[number];

const T = RULES.territory;
const S = RULES.starting;
const G = RULES.gameEnd;
const ST = RULES.specialTiles;
/** Đợt 26: trang hướng dẫn luôn ghi chữ, kèm icon để người mới nhận ra icon ở nơi khác. */
const Coin = () => <span className="hp-word"><UiIcon name="currency" /> linh thạch</span>;
const VP = () => <span className="hp-word"><UiIcon name="victory-point" /> VP</span>;

/** Mỗi loại ô một câu ngắn. */
const TILE_LINE: Record<TileType, ReactNode> = {
  start: <>Đi qua: +{S.passStartReward} <Coin /> và 1 thẻ, thưởng tăng theo vòng</>,
  summon: 'Nhận miễn phí 1 thức thần',
  event: 'Rút 1 lá sự kiện',
  territory: 'Mua, thu phí, tranh giành',
  monster: <>Đấu 3 thẻ ẩn, thắng: +{RULES.monster.winCoins} <Coin />, mỗi vòng thêm {RULES.monster.winCoinsPerRound}</>,
  merchant: <>Mua tối đa {RULES.merchant.maxPurchasesPerVisit} thẻ, bán lại nửa giá</>,
  boss: 'Bắt buộc, cả bàn cùng đánh Boss',
  teleport: 'Bay tới 1 lãnh địa',
  fusion: <>{ST.fusion.inputCount.R} R → 1 SR · {ST.fusion.inputCount.SR} SR → 1 SSR</>,
  vault: <>Gửi {ST.vault.roundsToMature} vòng, lãi {Math.round(ST.vault.interestRate * 100)}%</>,
  shrine: <>Phúc ngẫu nhiên: <Coin />, thẻ hoặc +1 lực</>,
  spring: 'Hồi kỹ năng, xóa hiệu ứng xấu',
  arena: 'Ép 1 đối thủ giao tranh ngay',
  rift: <>Kẹt lại: gieo {ST.rift.escapeFaces.join('/')} hoặc trả {ST.rift.escapeCost} <Coin />. Lần gieo thứ {ST.rift.maxStuckTurns} luôn thoát</>,
};

function Fact({ icon, big, children }: { icon: ReactNode; big: ReactNode; children: ReactNode }) {
  return (
    <div className="hp-fact">
      <span className="hp-ico" aria-hidden>{icon}</span>
      <b>{big}</b>
      <span>{children}</span>
    </div>
  );
}

const TileImg = ({ t }: { t: TileType }) => (TILE_ART[t] ? <img src={assetUrl(TILE_ART[t]!)} alt="" /> : <>{TILE_META[t].icon}</>);

/** Ví dụ 1 trận: 3 cặp thẻ đối diện, so chiến lực từng cặp. */
const DEMO = (() => {
  const pick = (ids: string[]) => ids.filter((id) => CARD_BY_ID.has(id));
  const me = pick(['diem-ma', 'tuyet-nu', 'son-tho']), foe = pick(['bat-nha', 'thanh-co', 'giac']);
  return me.length === 3 && foe.length === 3 ? me.map((id, i) => ({ me: id, foe: foe[i], a: CARD_BY_ID.get(id)!.basePower, b: CARD_BY_ID.get(foe[i])!.basePower })) : [];
})();

/** Các vòng tiêu biểu trong bảng tỉ lệ: vòng 1, ngay sau mỗi mốc giảm SSR, và vòng đạt mức cao nhất. */
const ODDS_ROUNDS = [1, ...RULES.ssrEarlyScale.map((x) => x.untilRound + 1), RULES.rarityRoundBonus.maxRound];

export function HelpModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('Cơ bản');
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal panel settings help-modal" role="dialog" aria-modal="true" aria-label="Trợ giúp" onClick={(e) => e.stopPropagation()}>
        <h2>Hướng dẫn chơi</h2>
        <div className="help-tabs" role="tablist" aria-label="Chủ đề">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className="btn" onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="help-body" role="tabpanel">
          {tab === 'Cơ bản' && (
            <>
              <div className="hp-goal">
                <UiIcon name="victory-point" />
                <p>
                  Trận kết thúc khi hết một vòng mà có người đạt <b>{G.targetVP} <VP /></b>, hoặc sau <b>{G.maxTableRounds} vòng</b>. Ai nhiều <VP /> nhất thì thắng.
                  <small>Bàn {G.smallTable.maxPlayers} người trở xuống: {G.smallTable.targetVP} <VP /></small>
                </p>
              </div>
              <div className="hp-facts hp-terms">
                <Fact icon={<UiIcon name="currency" />} big="Linh thạch">Tiền: mua lãnh địa, mua thẻ, trả phí</Fact>
                <Fact icon={<UiIcon name="victory-point" />} big="VP">Điểm thắng: ai nhiều hơn thì thắng</Fact>
              </div>
              <h3>Kiếm VP</h3>
              <div className="hp-facts">
                <Fact icon={<UiIcon name="territory" />} big={`+${[1, 2, 3].map((l) => RULES.territory.vpByLevel[String(l)]).join(" / ")}`}>Giữ lãnh địa cấp 1 / 2 / 3</Fact>
                <Fact icon={<TileImg t="boss" />} big={`+${G.bossWinVP}`}>Thắng Boss</Fact>
                <Fact icon={<UiIcon name="battle" />} big={`+${G.pvpWinVP}`}>Thắng người chơi khác</Fact>
              </div>
              <h3>Một lượt</h3>
              <ol className="hp-steps">
                <li><span aria-hidden>🎲</span><b>Gieo</b><small>Ra {RULES.board.bonusRollFaces.join(' / ')}: gieo thêm, tối đa {RULES.board.maxBonusRollsPerTurn} lần</small></li>
                <li><span aria-hidden><TileImg t="start" /></span><b>Đi</b><small>Qua Xuất phát nhận thưởng</small></li>
                <li><span aria-hidden><TileImg t="event" /></span><b>Xử lý ô</b><small>{RULES.combat.maxBattlesPerTurn > 0 ? `Tối đa ${RULES.combat.maxBattlesPerTurn} trận mỗi lượt, không tính Boss` : 'Giao tranh và rút lá sự kiện nhiều lần được trong một lượt'}</small></li>
                <li><span aria-hidden><UiIcon name="cards" /></span><b>Sắp xếp</b><small>Đội hình, trấn thủ, nâng cấp</small></li>
              </ol>
              <h3>Thưởng qua Xuất phát</h3>
              <div className="hp-facts">
                <Fact icon={<UiIcon name="currency" />} big={<>+{S.passStartReward} linh thạch</>}>Mỗi vòng thêm {S.passStartRoundBonus}, tối đa thêm {S.passStartMaxBonus}</Fact>
                <Fact icon={<UiIcon name="cards" />} big="1 thức thần">Thẻ R; từ vòng {START_CARD_ROUNDS.SR} là SR, từ vòng {START_CARD_ROUNDS.SSR} là SSR</Fact>
              </div>
            </>
          )}
          {tab === 'Các ô' && (
            <ul className="hp-tiles">
              {(Object.keys(TILE_META) as TileType[]).map((k) => (
                <li key={k}>
                  <span className="hp-tile-art" aria-hidden><TileImg t={k} /></span>
                  <b>{TILE_META[k].label}</b>
                  <span>{TILE_LINE[k]}</span>
                </li>
              ))}
            </ul>
          )}
          {tab === 'Lãnh địa' && (
            <>
              <div className="hp-levels">
                {[1, 2, 3].map((lv) => (
                  <div key={lv} className={`hp-level lv-${lv}`}>
                    <LevelCrest level={lv} />
                    <dl>
                      <div><dt>{lv === 1 ? 'Giá mua' : 'Nâng cấp'}</dt><dd>{lv === 1 ? T.purchasePrice : T.upgradeCosts[String(lv)]} <Coin /></dd></div>
                      <div><dt>VP</dt><dd>{T.vpByLevel[String(lv)]} <VP /></dd></div>
                      <div><dt>Khách trả phí</dt><dd>{T.tollByLevel[String(lv)]} <Coin /></dd></div>
                      <div><dt>Chủ ghé nhận</dt><dd>{T.ownVisitCoins[String(lv)]} <Coin /></dd></div>
                    </dl>
                  </div>
                ))}
              </div>
              <h3>Vào lãnh địa đối thủ</h3>
              <ol className="hp-steps">
                <li><span aria-hidden><UiIcon name="currency" /></span><b>Nộp phí</b><small>Tự động</small></li>
                <li><span aria-hidden><UiIcon name="battle" /></span><b>Giao tranh</b><small>Hòa: chủ nhà thắng</small></li>
                <li className="good"><span aria-hidden>🏯</span><b>Thắng</b><small>Cấp {T.warLossDowngradeFromLevel} trở lên: hạ 1 cấp. Cấp 0: được tiếp quản, trả {T.capturePriceByLevel['0']} <Coin /></small></li>
                <li className="bad"><span aria-hidden>💸</span><b>Thua</b><small>Nộp thêm 1 lần phí</small></li>
              </ol>
              <p className="hp-tip">Vừa mua hoặc tiếp quản: cấp 1, lượt sau mới nâng cấp được. Lãnh địa <b>cấp 0</b> vẫn của chủ cũ nhưng không thu phí, không có VP; chủ về đó dựng lại cấp 1 với giá {T.upgradeCosts['1']} <Coin />.</p>
              <p className="hp-tip">Thẻ cùng hệ với vùng: <b>+{RULES.combat.regionPowerBonus} chiến lực</b>, cả công lẫn thủ. Không đủ tiền tiếp quản: lãnh địa thành <b>vô chủ</b>.</p>
            </>
          )}
          {tab === 'Giao tranh' && (
            <>
              {DEMO.length === 3 && (
                <div className="hp-duel" role="img" aria-label="Ví dụ: ba cặp thẻ đối diện, so chiến lực từng cặp">
                  {DEMO.map((d, i) => (
                    <div key={i} className="hp-pair">
                      <ArtCard definitionId={d.foe} />
                      <span className={`hp-cmp ${d.a > d.b ? 'win' : d.a < d.b ? 'lose' : ''}`}>
                        {d.a} : {d.b} <b>{d.a > d.b ? 'Thắng' : d.a < d.b ? 'Thua' : 'Hòa'}</b>
                      </span>
                      <ArtCard definitionId={d.me} />
                    </div>
                  ))}
                </div>
              )}
              <p className="hp-tip">Lật cùng lúc, so từng cặp. <b>Thắng nhiều cặp hơn là thắng trận.</b> Ô trống tự thua.</p>
              <div className="hp-facts hp-pairs">
                <Fact icon={<UiIcon name="battle" />} big="Người chơi">Dừng cùng ô thì được thách đấu. Thắng: lấy tối đa {RULES.combat.pvpDirectReward} <Coin /> của đối thủ, +{G.pvpWinVP} <VP /></Fact>
                <Fact icon="🏳️" big="Không nhận đấu">Trả người thách {RULES.combat.declineFee} <Coin /></Fact>
                <Fact icon={<TileImg t="monster" />} big="Yêu quái">Thắng: {RULES.monster.winCoins} <Coin />, mỗi vòng thêm {RULES.monster.winCoinsPerRound} (tối đa {RULES.monster.winCoinsMax}). Thua không mất gì</Fact>
                <Fact icon={<UiIcon name="territory" />} big="Lãnh địa">Trấn thủ được giữ kín tới lúc đánh. Số cặp thắng ngang nhau thì chủ giữ đất</Fact>
              </div>
            </>
          )}
          {tab === 'Boss' && (
            <>
              <p className="hp-tip">Ai dừng ở ô Boss thì <b>cả bàn cùng đánh</b>, mỗi người một trận riêng.</p>
              <div className="hp-levels">
                {BOSS_CONFIG.tiers.map((t, i) => (
                  <div key={t.id} className={`hp-level boss-${t.id}`}>
                    <img className="hp-boss" src={assetUrl(bossArt(`BOSS0${i * 2 + 1}`, 'thumb') ?? TILE_ART.boss!)} alt="" />
                    <strong>{{ EARLY: 'Dễ', MID: 'Trung bình', LATE: 'Khó' }[t.id] ?? t.id}</strong>
                    <dl>
                      <div><dt>Từ vòng</dt><dd>{t.startRound}</dd></div>
                      <div><dt>Chiến lực</dt><dd>{t.bossBasePower}</dd></div>
                      <div><dt>Thưởng</dt><dd>{t.coins} <Coin /></dd></div>
                    </dl>
                  </div>
                ))}
              </div>
              <div className="hp-facts hp-pairs">
                <Fact icon={<UiIcon name="victory-point" />} big="Thắng"><Coin /> +{G.bossWinVP} <VP /> và 1 thẻ SR</Fact>
                <Fact icon="💥" big="Thua">Mất {BOSS_CONFIG.lossCoins} <Coin /></Fact>
                {BOSS_CONFIG.supportSlotEnabled && <Fact icon={<UiIcon name="cards" />} big="4 thẻ">Hai thẻ giữa cộng lực đánh Boss</Fact>}
                <Fact icon="✨" big={`+${BOSS_CONFIG.favoredBonus} chiến lực`}>Cho mỗi thẻ có hệ hợp với Boss</Fact>
              </div>
            </>
          )}
          {tab === 'Thức thần' && (
            <>
              <div className="hp-facts">
                <Fact icon={<UiIcon name="battle" />} big="Xuất chiến">3 thẻ ra trận</Fact>
                <Fact icon={<UiIcon name="territory" />} big="Trấn thủ">Tối đa 3 thẻ giữ mỗi lãnh địa</Fact>
                <Fact icon={<UiIcon name="cards" />} big="Dự bị">Chưa dùng, bán hoặc ghép được</Fact>
              </div>
              <h3>Tỉ lệ triệu hồi</h3>
              {ODDS_ROUNDS.map((round) => {
                const w = rarityWeightsAt(round);
                const pct = (r: 'R' | 'SR' | 'SSR') => Math.round((100 * w[r]) / (w.R + w.SR + w.SSR));
                return (
                  <div key={round} className="hp-odds-row">
                    <span>Vòng {round}</span>
                    <div className="hp-odds">
                      {(['R', 'SR', 'SSR'] as const).map((r) => (
                        <div key={r} className={`hp-odd r-${r}`} style={{ flexGrow: pct(r) }}>
                          <b>{r}</b> {pct(r)}%
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
              <p className="hp-tip">Thương hội cũng theo tỉ lệ này.</p>
              <h3>Giá ở Thương hội</h3>
              <div className="hp-facts">
                {(['R', 'SR', 'SSR'] as const).map((r) => (
                  <Fact key={r} icon={<b className={`hp-rar r-${r}`}>{r}</b>} big={<>{RULES.merchant.prices[r]} linh thạch</>}>Bán lại {Math.floor(RULES.merchant.prices[r] * RULES.merchant.sellRatio)}</Fact>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="help-actions">
          <button className="btn primary" onClick={onClose} autoFocus>
            <UiIcon name="confirm" /> Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
