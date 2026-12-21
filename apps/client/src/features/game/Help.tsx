import { useState } from 'react';
import { BOSS_CONFIG, RULES, TILE_META } from '@zomj/game-core';
import { UiIcon } from '../../assets/registry';

/** Đợt 7b: trợ giúp chi tiết theo chủ đề. Mọi con số đọc từ data/*.json (RULES/BOSS_CONFIG), không viết cứng. */
const TABS = ['Cơ bản', 'Các ô', 'Lãnh địa', 'Giao tranh', 'Boss', 'Thức thần', 'Điều khiển'] as const;
type Tab = (typeof TABS)[number];

export function HelpModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('Cơ bản');
  const T = RULES.territory;
  const S = RULES.starting;
  const G = RULES.gameEnd;
  const tiers = BOSS_CONFIG.tiers;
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
              <h3>Mục tiêu</h3>
              <p>
                Gom điểm thắng (VP). Trận kết thúc sau {G.maxTableRounds} vòng bàn, hoặc cuối vòng bàn có người đạt {G.targetVP} VP ({G.smallTable.targetVP} VP nếu bàn từ {G.smallTable.maxPlayers} người trở xuống). Người nhiều VP nhất thắng; hòa thì xét số lãnh địa, rồi linh thạch.
              </p>
              <ul>
                <li>
                  <strong>VP thành tích:</strong> thắng PvP gặp mặt +{G.pvpWinVP}, thắng Boss +{G.bossWinVP}, một số sự kiện.
                </li>
                <li>
                  <strong>VP sở hữu:</strong> mỗi lãnh địa cấp 1/2/3 = 1/2/3 VP, mất ngay khi mất lãnh địa.
                </li>
              </ul>
              <h3>Một lượt chơi</h3>
              <ol>
                <li>
                  <strong>Gieo xúc xắc</strong> (1 viên 6 mặt, server gieo). Một số thức thần cho chỉnh số bước 1 lần mỗi lượt. Ra {RULES.board.bonusRollFaces.join(' hoặc ')} thì xử lý ô xong được <strong>gieo thêm</strong> (tối đa {RULES.board.maxBonusRollsPerTurn} lần/lượt).
                </li>
                <li>
                  <strong>Đi theo chiều kim đồng hồ.</strong> Qua hoặc dừng ở Xuất phát nhận {S.passStartReward} linh thạch + {S.passStartRoundBonus} mỗi vòng bàn đã qua (cộng thêm tối đa {S.passStartMaxBonus}) và 1 thức thần ngẫu nhiên (R; từ vòng 7 là SR; từ vòng 14 là SSR).
                </li>
                <li>
                  <strong>Xử lý ô đang đứng</strong> (xem mục “Các ô”). Mỗi lượt tối đa {RULES.combat.maxBattlesPerTurn} trận giao tranh.
                </li>
                <li>
                  <strong>Quản lý:</strong> đổi đội hình, trấn thủ, nâng cấp lãnh địa (chỉ khi đang đứng ở lãnh địa của mình), rồi <em>Kết thúc lượt</em>.
                </li>
              </ol>
              <p className="muted">
                Mỗi bước có giới hạn {RULES.maxActionSeconds} giây. Hết giờ, server tự chọn mặc định (bỏ qua việc tùy chọn, tự làm việc bắt buộc). Linh thạch không bao giờ âm; phí bắt buộc thiếu thì ghi nợ, khoản thu sau trả nợ trước.
              </p>
            </>
          )}
          {tab === 'Các ô' && (
            <table>
              <tbody>
                {(Object.keys(TILE_META) as (keyof typeof TILE_META)[]).map((k) => (
                  <tr key={k}>
                    <th>
                      {TILE_META[k].icon} {TILE_META[k].label}
                    </th>
                    <td>{TILE_META[k].description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === 'Lãnh địa' && (
            <>
              <p>Bàn cờ có 4 lãnh địa (mỗi lãnh địa 1 ô, rút ngẫu nhiên từ 11 vùng). Mỗi vùng mang 1 hệ: thức thần cùng hệ được +{RULES.combat.regionPowerBonus} chiến lực khi đánh tại đó (cả công lẫn thủ).</p>
              <table>
                <thead>
                  <tr>
                    <th>Cấp</th>
                    <th>Phí qua đường</th>
                    <th>Chủ về nhận</th>
                    <th>Giá tiếp quản</th>
                    <th>Nâng lên cấp này</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((lv) => (
                    <tr key={lv}>
                      <td>{lv}</td>
                      <td>{T.tollByLevel[String(lv)]}</td>
                      <td>{T.ownVisitCoins[String(lv)]}</td>
                      <td>{T.capturePriceByLevel[String(lv)]}</td>
                      <td>{lv === 1 ? `Mua ${T.purchasePrice}` : T.upgradeCosts[String(lv)]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul>
                <li><strong>Ô trống:</strong> có thể mua cấp 1 và đặt 0–3 thức thần trấn thủ.</li>
                <li><strong>Lãnh địa của mình:</strong> nhận linh thạch theo cấp, được đổi trấn thủ, được nâng cấp (tối đa 1 lần mỗi lượt).</li>
                <li>
                  <strong>Lãnh địa đối thủ:</strong> tự nộp phí qua đường, rồi tự tuyên chiến nếu bạn có thẻ xuất chiến. Thua hoặc hòa: nộp thêm 1 lần phí. Thắng: lãnh địa cấp 1 có thể tiếp quản (trả chủ cũ giá theo cấp, không đủ tiền thì lãnh địa thành vô chủ); lãnh địa cấp {T.warLossDowngradeFromLevel}+ bị hạ 1 cấp, vẫn của chủ cũ.
                </li>
                <li><strong>Phòng thủ:</strong> số vị trí thắng bằng nhau thì bên phòng thủ thắng. Trấn thủ rỗng thì bên tấn công thắng ngay.</li>
                <li><strong>Trấn thủ bí mật:</strong> người khác chỉ thấy số ô có quân, không thấy thức thần nào cho tới khi giao tranh. Mỗi thẻ trấn thủ đúng hệ vùng tăng 10% phí qua đường (tối đa +30%).</li>
              </ul>
            </>
          )}
          {tab === 'Giao tranh' && (
            <>
              <p>Mọi trận đều là 3 vị trí đối diện nhau: trái – giữa – phải. Hai bên lật cùng lúc, áp kỹ năng, rồi so chiến lực từng cặp.</p>
              <ul>
                <li>Không có máu, không khắc hệ. Vị trí trống tự thua trước thẻ có mặt; trống gặp trống là hòa.</li>
                <li>Thắng trận = thắng <strong>nhiều vị trí hơn</strong> đối phương (vd 1 thắng + 2 hòa là thắng).</li>
                <li>Trước khi lật có {RULES.combat.battleSelectionTimeoutSeconds} giây bí mật đổi chỗ các thẻ đã xếp; đối phương không thấy thứ tự.</li>
                <li>
                  <strong>Gặp mặt:</strong> dừng cùng ô với người khác có thể thách đấu hoặc giao dịch (đi ngang không tính). Thắng: lấy tối đa {RULES.combat.pvpDirectReward} linh thạch + {G.pvpWinVP} VP; mỗi cặp chỉ 1 lần mỗi vòng bàn. Từ chối (phòng Giải trí) phải trả người thách {RULES.combat.declineFee} linh thạch; phòng Tranh bá: rút lui bằng {RULES.combat.retreatFee} linh thạch.
                </li>
                <li><strong>Yêu quái:</strong> 3 thức thần R ẩn, mạnh dần theo vòng bàn ({RULES.monster.roundPowerBonus.map((t) => `+${t.bonus} chiến lực từ vòng ${t.fromRound}`).join(', ')}). Thắng nhận {RULES.monster.winCoins} linh thạch, thua không mất gì, có thể từ chối.</li>
                <li>Màn kết quả tự đóng sau khi trình diễn xong (có thể bấm Đóng sớm, hoặc bấm vào thẻ để xem hiệu ứng). Nút ⏩ trên thanh trên đổi tốc độ hoạt ảnh.</li>
              </ul>
            </>
          )}
          {tab === 'Boss' && (
            <>
              <p>
                Ô Boss có 1 Boss cùng 2 nhóm hộ vệ. Dừng ở ô Boss là <strong>bắt buộc giao chiến</strong> (không có bỏ qua). Khi có người tới Boss, <strong>mọi người chơi khác cũng vào màn đánh Boss ngay, cùng lúc</strong> (mỗi người tự xếp đội, không chờ nhau).
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Giai đoạn</th>
                    <th>Từ vòng</th>
                    <th>Chiến lực Boss</th>
                    <th>Thưởng thắng</th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((t) => (
                    <tr key={t.id}>
                      <td>{{ EARLY: 'Dễ', MID: 'Trung bình', LATE: 'Khó' }[t.id] ?? t.id}</td>
                      <td>{t.startRound}</td>
                      <td>{t.bossBasePower}</td>
                      <td>{t.coins} linh thạch</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul>
                <li>Thắng (nhiều vị trí hơn thua): linh thạch theo giai đoạn + {G.bossWinVP} VP + 1 thẻ SR. Thắng Boss và 1 hộ vệ: +{BOSS_CONFIG.bonusCorePlusOneGuard}; thắng cả 3: +{BOSS_CONFIG.bonusSweep}.</li>
                <li>Thua: mất {BOSS_CONFIG.lossCoins} linh thạch (có bao nhiêu mất bấy nhiêu, không ghi nợ). Hòa: không được, không mất.</li>
                <li>Boss bị hạ sẽ hồi sinh (Boss khác) ở vòng bàn sau. Mỗi Boss có 1 nội tại riêng, bấm ô Boss để xem.</li>
                {BOSS_CONFIG.supportSlotEnabled && (
                  <li>
                    <strong>Đội Boss 4 vị trí:</strong> ở màn gặp Boss bạn xếp tự do 4 vị trí từ thẻ xuất chiến và dự bị (không dùng thẻ trấn thủ). Boss chính đối đầu 2 thẻ giữa (vị trí 2 và 3): chiến lực gốc hai thẻ cộng lại (thẻ vị trí 3 không dùng kỹ năng).
                  </li>
                )}
                <li>Nội tại Boss không làm thẻ của bạn tụt dưới {BOSS_CONFIG.bossDebuffFloor} chiến lực.</li>
                <li>Hết giờ ở màn Boss: tự đánh với đội đang xếp. Người bị ép đánh dùng đội xuất chiến bình thường (3 vị trí).</li>
              </ul>
            </>
          )}
          {tab === 'Thức thần' && (
            <ul>
              <li>Mỗi thẻ ở đúng 1 nơi: <strong>Xuất chiến</strong> (3 vị trí đánh trận), <strong>Trấn thủ</strong> (giữ lãnh địa) hoặc <strong>Dự bị</strong>.</li>
              <li>Mở <em>Đội hình</em> để chọn 3 thẻ xuất chiến; mở <em>Thức thần</em> xem cả kho và kỹ năng (bấm thẻ để xem chi tiết).</li>
              <li>Độ hiếm R / SR / SSR. Tối đa bản sao cùng tên: R {RULES.maxCopiesPerName.R}, SR {RULES.maxCopiesPerName.SR}, SSR {RULES.maxCopiesPerName.SSR}.</li>
              <li>Triệu hồi: R/SR/SSR = {RULES.rarityWeights.R}/{RULES.rarityWeights.SR}/{RULES.rarityWeights.SSR}; sau vòng {RULES.rarityRoundBonus.startRound} tỉ lệ SR/SSR tăng dần. Thẻ cùng hệ với 4 vùng trên bàn dễ ra hơn.</li>
              <li>
                Thương hội: giá R {RULES.merchant.prices.R} / SR {RULES.merchant.prices.SR} / SSR {RULES.merchant.prices.SSR}, mua tối đa {RULES.merchant.maxPurchasesPerVisit} thẻ mỗi lần ghé. Bán thẻ dự bị được {Math.round(RULES.merchant.sellRatio * 100)}% giá (phải giữ ít nhất {RULES.merchant.minCardsAfterSell} thẻ).
              </li>
              <li>Kỹ năng chỉ có hiệu lực khi thẻ ở đúng chỗ: kỹ năng trận khi xuất chiến, kỹ năng phòng thủ khi trấn thủ, kỹ năng bản đồ trong lượt của bạn.</li>
            </ul>
          )}
          {tab === 'Điều khiển' && (
            <ul>
              <li>Bấm một ô để xem thông tin (bảng nhỏ tự ẩn sau vài giây; rê chuột vào để giữ lại).</li>
              <li>Bấm lãnh địa của bạn trong lượt để đổi thức thần trấn thủ.</li>
              <li>Thanh trên: phóng to/thu nhỏ bàn cờ, toàn màn hình, tốc độ hoạt ảnh, âm thanh, Thoát (bị xử thua).</li>
              <li>Bấm tên người chơi ở danh sách bên trái để tìm quân cờ trên bàn.</li>
              <li>Mất kết nối quá 30 giây giữa trận sẽ bị xử thua; mở lại trang trong thời gian đó để tiếp tục.</li>
            </ul>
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
