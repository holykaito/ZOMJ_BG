# PROJECT_STATE — ZOMJ BG

_Cập nhật: 2026-12-23 (đợt 26: giảm lag hình động, chữ "linh thạch"/"VP" ở phần giải thích, vị trí đội hình rõ, tên triệu hồi nhỏ) · Milestone hiện tại: **M6 + bot/demo offline hoàn thành** (M1–M5 trước đó) · Tiếp theo: chơi thử với người thật / chỉnh cân bằng (cần chủ dự án)_

Đọc file này trước khi làm tiếp. Chi tiết kiến trúc ở `ARCHITECTURE.md`, kế hoạch ở `ROADMAP.md`, luật gốc ở `CLAUDE.md`.

## Lệnh kiểm tra nhanh

```bash
npm install && npm run test && npm run build
npm run start   # http://localhost:3001
E2E_URL=http://localhost:3001 CHROME_PATH=<chrome> npm run test:e2e      # smoke
E2E_URL=... CHROME_PATH=... npm run test:e2e:m2                         # ô tương tác M2
E2E_URL=... CHROME_PATH=... npm run test:e2e:m3                         # PvP M3
# M4: chạy server với E2E_START_KEYS=dice_plus_2,merchant_refresh,dice_face_coins rồi npm run test:e2e:m4
```

## Đợt 35 (2026-12-29)

Luật: cuối `CLAUDE.md`. Code: `specialtiles.ts` (`doArenaDuel`), `pvp.ts` (`forcedDuelTargets`), `interactions.ts` (`monsterWinCoins`), `RoomManager.ts` (`upgradeGame`), client `Interact.tsx`. Test: `tests/unit/round35.test.ts`, E2E `npm run test:e2e:round10`.

## Thông tin cập nhật (2026-12-25)

Xem cuối `CLAUDE.md`. Code (chỉ client): `features/updates/{changelog.ts,Updates.tsx}`, `styles/updates.css`, nút ở `GameScreen.tsx`. Test: `tests/unit/updates.test.ts`, E2E `npm run test:e2e:updates`.

## Đợt 30 (2026-12-24)

Luật: cuối `CLAUDE.md`, từng lá ở `EVENT_SYSTEM_25.md`/`EVENT_SYSTEM_35_ADDON.md`. Code: `data/events.json`, `events.ts` (`amountAtRound`, `grantByRound`), `economy.ts` (`grantCard` nhiều bậc, `applyStatus` giữ mức mạnh hơn), `pvp.ts` (tiền truy nã), client `Interact.tsx statusLabel`. Test mới: `tests/unit/round30-events.test.ts`.

## Đợt 28 (2026-12-23)

Luật và giao diện: cuối `CLAUDE.md`. Code: `pvp.ts` (hòa vị trí), `mapskills.ts` (hồi chiêu Khôi Lỗi Sư), client `audio/{cues,kit,sound,eventTone}.ts`, `Flow.tsx`, `Board.tsx LevelBanner`, `styles/territory-banner.css`. Test mới: `tests/unit/event-tone.test.ts`, thêm ca hòa ở `m3.test.ts`. Âm thanh mới chỉ đo bằng máy, chưa nghe bằng tai.

## Đợt 26 (2026-12-23)

Luật và giao diện: cuối `CLAUDE.md`. Code (chỉ client): `LiveArt.tsx` (viết lại bộ vẽ), `elementFx.ts` (mới), `tileMotion.ts tileFrag`, `GameScreen.tsx TurnTimer`, `Help.tsx`, `DnDSlots.tsx`, `Collection.tsx`, `LogText.tsx`, `styles/round26.css`. E2E `npm run test:e2e:round26`. Chưa đo trên máy có GPU thật; máy ảo không GPU: bàn cờ 2,7 → 22 khung/giây ở mức đầy đủ, ~60 sau khi tự hạ mức.

## Đợt 25 (2026-12-23)

Luật và giao diện: cuối `CLAUDE.md`. Code: `rules.json` vault, `pvp.ts` (nhật ký), client `audio/{sound,music}.ts`, `AudioPanel.tsx`, `Fx.tsx CardReveal`, `LiveArt.tsx gain`, `LogText.tsx`, `Pvp.tsx`, `styles/round25.css`. Test mới: `tests/unit/round25.test.ts`, E2E `npm run test:e2e:round25`. Vitest 406 PASS; E2E round22–25 PASS. Chưa nghe bằng tai, chưa thử ẩn tab thật trên điện thoại (hệ điều hành có thể tự dừng âm).

## Đợt 24 (2026-12-22)

Luật và giao diện: cuối `CLAUDE.md`. Code: `pvp.ts encounterTargets` (`EncounterBlock`), `engine.ts` (Boss → gặp mặt), `rules.json` fusion R = 3; client `audio/{kit,cues}.ts`, `LiveArt.tsx` (hiệu ứng hệ, `fx2`), `tileMotion.ts REGION_MOTION`, `Interact.tsx ManageModal`, `LogText.tsx`, `styles/round24.css`. Test mới: `tests/unit/round24.test.ts`, E2E `npm run test:e2e:round24`. Vitest 402 PASS. Chưa nghe thử bằng tai và chưa đo tốc độ trên GPU thật.

## Đợt 23 (2026-12-22)

Luật và giao diện: cuối `CLAUDE.md`. Code: `boss.ts favoredBonusOf`, `specialtiles.ts springPass`, `mapskills.ts` (`primeBoostOf`, `skillLocked`), `skills.ts SSide.locked`, `trace.ts lockSteps`, `view.ts` (Linh Khố + log bí mật); client `Rich.tsx`, `tileMotion.ts`, `LiveArt` kind `tile`, `audio/{music.ts,AudioPanel.tsx}`, `styles/round23.css`. Test mới: `tests/unit/round23.test.ts`, E2E `npm run test:e2e:round23`. Kết quả: vitest 370 PASS; build + typecheck Cloudflare PASS; E2E smoke/boss/round8/round10/round21/round22/round23 PASS. Chưa kiểm: tốc độ trên GPU thật, nghe nhạc bằng tai, Safari. m8 fail từ trước (test chờ 6 nhân vật, game có 12).

## Đợt 20 — Linh Khố (2026-12-21)

Luật: cuối `CLAUDE.md`. Bậc gửi `rules.specialTiles.vault.amounts` = 100/200/300/500/700/1000 (trước 100/200/300); lãi 30%, 3 vòng, tối đa 2 khoản giữ nguyên. Hộp thoại ô (`Interact.tsx`): mỗi bậc ghi "Gửi X → nhận Y, +lãi, vòng đáo hạn", dòng vòng đáo hạn + vòng hiện tại, cảnh báo khi đáo hạn sau vòng cuối (chỉ hoàn gốc), danh sách khoản đang gửi. Bảng người chơi (`GameScreen.tsx` + `VaultList`): mỗi khoản 1 dòng "Gốc → nhận · vòng N (còn K vòng)", ai cũng thấy. Log khi gửi ghi lãi %, số nhận, +lãi, vòng bàn đáo hạn; khi nhận ghi gốc + lãi. Test: `round10-tiles.test.ts` (+bậc, +log), E2E `test:e2e:round10` kiểm tra nhãn bậc và dòng ở bảng người chơi (PASS). 358 test.

## Đợt 19 — gameplay (2026-12-21)

Luật: cuối `CLAUDE.md`. (1) Từ chối thách đấu (phòng Giải trí) trả `rules.combat.declineFee` = 50 cho người thách qua `chargeMandatory` (thiếu thì trả hết số có, phần thiếu ghi nợ người thách); hết giờ mặc định vẫn là từ chối (mất phí). Phòng Tranh bá: `retreatFee` 30 → 50 cho đồng bộ, vẫn phải đủ tiền mới rút lui. (2) Yêu quái: mỗi thẻ quái + `rules.monster.roundPowerBonus` (+1 từ vòng 7, +2 từ vòng 14; trước luôn +0, tức 2–3 → 3–4 → 4–5), `interactions.ts monsterRoundBonus`. (3) `Boss.tsx BossRecapModal` chỉ chiếu trận của chính người xem (trận chính hoặc trận bị ép; người không đánh xem trận chính), các người khác chỉ còn 1 dòng kết quả, bỏ nút "Trận tiếp". (4) Linh Lộc Ngự Tiền hệ Thủy + Lôi; Khôi Lỗi Sư chiến lực 4 (seed, SHIKIGAMI_SKILLS.md, Excel `exports/thuc-than-69-2026-12-21.xlsx` tô vàng). Test: `m3.test.ts` (phí từ chối + nợ), `rules2.test.ts` (quái theo vòng), `skills-round14.test.ts`. 357 vitest; E2E boss PASS.

## Event System 35 — EVT26–EVT35 (2026-12-21)

Đặc tả: `EVENT_SYSTEM_35_ADDON.md` (phụ lục V0.4) của Toàn. Bộ bài 25 → 35 lá (10/7/9/9), `data/events.json eventDeckVersion=3`, schema `length(35)`; 25 lá cũ giữ nguyên id/handler. Trận cũ đã lưu giữ đúng bộ 25 lá đã xáo (bộ bài lưu id trong state; `EventDeckState.version` chỉ có ở trận mới).
Handler mới 10/10 (tổng 35/35, `missingEventHandlers()` rỗng): `events.ts` (EVT26–35, `regionElements`, swap EVT31 `moveCard` dời hồi chiêu theo lượt chủ mới), `economy.ts` (`rollSkillsBlocked`, `upgradeBlocked`, `directPvpBlocked`, `settleVault`), `specialtiles.ts` (`fusionNeed` EVT26, `vaultRateFor` EVT28, `refundVaultAtEnd`), `engine.ts doRoll` (EVT29 sau cổng thoát Khe Nứt mặt thô), `interactions.ts` (EVT30 chặn `doUpgrade` + không mở hộp nâng cấp; EVT35 `summonCandidates` → pending `summonPick` tối đa 3), `pvp.ts` (EVT32 thưởng truy nã trong PvP trực tiếp thật; EVT33 `suppressGarrison` RNG muối theo battleId, `BattleSetup.absentCardId`, `PvpRecap.absentDefinitionId/bounty`; EVT34 chặn `encounterTargets`/EVT18). Status mới: `FUSION_REDUCED_MATERIALS, VAULT_NEXT_RATE, BLOCK_ROLL_SKILLS, BLOCK_TERRITORY_UPGRADE, PVP_BOUNTY, NEXT_GARRISON_SUPPRESSION (ownerId), BLOCK_DIRECT_PVP, SUMMON_EXTRA_CHOICE`. Lựa chọn sự kiện mới `ELEMENT` (EVT27), `SWAP` = "đối thủ:thẻ của mình" (EVT31). Suối Linh Tuyền xóa thêm BLOCK_ROLL_SKILLS/BLOCK_TERRITORY_UPGRADE/PVP_BOUNTY (rules.json). Bot: dùng `fusionNeed`, không nâng cấp khi EVT30. Client: nhãn/icon status, hộp chọn hệ/hoán đổi, nút nâng cấp tắt khi EVT30, recap PvP ghi vắng mặt/truy nã, tiêu đề chọn thẻ triệu hồi.
Thay đổi chung theo đặc tả: thắng tự động do trấn thủ rỗng KHÔNG còn tiêu trạng thái "trận kế tiếp" (EVT06/07/10/15, Thần Xã); hết trận còn khoản Linh Khố chưa đáo hạn → hoàn gốc không lãi trước khi xét tie-break (không sinh VP). Thố Hoàn hóa giải được cả EVT32/EVT33 nhắm vào mình (Toàn đồng ý).
Khác đặc tả (giữ luật Toàn đã chốt): Dung Hợp R cần 2 (đặc tả 3) và không thu phí → EVT26 có lợi khi ghép SR ra SSR (3→2 SR, Toàn xác nhận); ghép R vốn đã 2 thẻ nên phiếu giữ lại; Linh Khố lãi 30%, tối đa 2 khoản, đáo hạn đầu LƯỢT của chủ → EVT28 đáo hạn sớm mọi khoản; phiếu lãi 50% (Toàn chốt, `rateBasisPoints` 5000, thay mức thường, không cộng dồn); Hoa Điểu Quyển không còn "rút 2 giữ 1" → EVT35 luôn 2 ứng viên (không có nhánh 3); Khe Nứt phí 150, tự thả lần trượt thứ 3; Hoán Linh không phí; 1 ô Boss (không phải 2); Thần Xã 40/30/30.
Test: `tests/unit/events35.test.ts` (24: schema/deck, từng lá kích hoạt/no-op/hạn/tiêu, Suối Linh Tuyền, Thần Xã, mô phỏng bot 4 và 6 người x 15 trận: 0 action bị từ chối, bộ bài bảo toàn 35). Tổng 356/356 vitest; build + typecheck Cloudflare OK; E2E m2 PASS.

## Đợt 14b — 4 thức thần SSR + Yên Yên La mới (2026-12-21)

Luật: cuối `CLAUDE.md`, `SHIKIGAMI_SKILLS.md` #58, #66–#69, số liệu `rules.json skills` (dualityAmount, coinSeal*, diceFacePower*). Engine: `skills.ts` bước 10 POST_COMPARE (Ngọc Tảo Tiền, Lưỡng Diện Phật), `SUnit.primed`; `economy.ts credit → coinSeal` (Bì Sa, `CardInstance.sealProgress/seals`); `mapskills.ts dicePrime/consumePrime` (Bất Tương, `CardInstance.primed`), `foeSwap` (Yên Yên La, gọi trong `pvp.ts`, `PvpRecap.swaps`, `COOLDOWNS.foe_swap_2`=3). Bỏ `anti_scout`/`scoutBlocked`; registry không còn partial. Client: ArtCard "印N", "+3!"; Pvp.tsx ghi chú đổi chỗ. Test: `skills-round14.test.ts` describe "Đợt 14b". 332 test. Mô phỏng 40 trận 4 bot (14 thẻ mới): 40/40 kết thúc, 0 action bị từ chối, mọi kỹ năng mới đều kích hoạt. Ảnh 14 thẻ đợt 14/14b: ảnh của Toàn, WebP 768×1024.

## Đợt 14 — 10 thức thần SR mới (2026-12-21)

Luật: cuối `CLAUDE.md`, từng thẻ `SHIKIGAMI_SKILLS.md` #56–#65, số liệu `rules.json skills` (foxChain*, bamboo*, diceStep*, pveBoost, poorPvpBoost, vpRestore, song*, puppetRange, dreamNullifyChance). Engine: `skills.ts` (Thực Mộng Mô ở bước SEAL → `SResult.nullified`; Yêu Hồ, Vạn Niên Trúc, Hải Phường Chủ, Hấp Huyết Cơ (`SSide.coins`), Khiêu Ca (`SUnit.charge`) ở BASE; `scoutBlocked` cho Yên Yên La), `mapskills.ts` (Yêu Cầm Sư trong `diceOptions`, `vpRestore`/`vpSnapshot` gọi cuối `applyAction`, `songOnPveLoss`/`consumeSong`, `puppetTargets`/`doPuppetMove`), action `puppetMove`, `CardInstance.songCharge`, `CardView.songCharge` (ArtCard "♪N"), `GameView.mySkills.puppet` (nút 🎎 trong `MapSkillBar`), trace "Vô hiệu hóa". Bot: dùng Khôi Lỗi Sư đẩy lùi người nhiều VP nhất. `anti_scout` = partial (chưa có thẻ dò xét). Test: `tests/unit/skills-round14.test.ts` (13). Mô phỏng 40 trận 4 bot (mỗi bot 1 thẻ mới xuất chiến): 40/40 kết thúc, 0 action bị từ chối. Ảnh: xem đợt 14b.

## Đợt 13 — 10 thức thần mới, đều hạng R (2026-12-21)

Luật: cuối `CLAUDE.md`, từng thẻ `SHIKIGAMI_SKILLS.md` #46–#55, số liệu `rules.json skills` (summonStepPlus, waterFoeGrowthMax, lossGrowthMax, badEventDodgeChance, passStealCoins, passStopChance, mirrorDebuffMax, allyRetriggerChance, srWeaken*). Engine: `skills.ts` (Cổ Độc Sư, Hà Đồng ở BASE; bước 8–9: Hồ Điệp Tinh echo → Độc Nhãn mirror; `SMod.echo`), `boss.ts` (`mirrorSrc` cho debuff thường của Boss), `mapskills.ts` (`passStop`, `passSteal`, `forcedMoveImmune`, `dodgeBadEvent`, `lossGrowth`, Cổ Lung Hỏa trong `diceOptions`), `engine.ts movePlayer` (Khiêu Muội → lá phong → Cửu Mệnh Miêu), `events.ts` (Thố Hoàn, Lý Ngư với EVT14/22), `pvp.ts`/`interactions.ts`/`engine.ts` (Khiêu Đệ sau trận thua), hộ vệ Boss/quái lộ hệ cho resolver. `LastRoll.trapBy`, `CardView.runtimeBonus` (ArtCard hiện "+N"). Bot: chọn Cổ Lung Hỏa. Test: `tests/unit/skills-round13.test.ts`; test cũ phụ thuộc may rủi của tay khởi đầu được làm chắc (kết thúc lượt bằng `defaultTurnAction`; `tests/unit/_legacy.ts legacyHands` thay thẻ mới trong tay khởi đầu ở test cơ chế cũ). Ảnh 10 thẻ: ảnh của Toàn, cắt giữa về 3:4, WebP 768×1024 q85 ở `assets/cards/<id>.webp`.

## Đợt 10 — 6 ô mới trên bàn cờ (2026-12-21)

Chi tiết luật: cuối `CLAUDE.md` ("Đổi luật đợt 10"); số liệu `rules.json specialTiles`. Engine: `game-core/src/specialtiles.ts` (landSpecial, doFuse, doExchange, doVaultDeposit, payMaturedVault ở `beginTurn`, isStuck/riftRollEscapes trong `doRoll`, doRiftPay); actions `fuse`, `exchangeCard`, `vaultDeposit`, `riftPay`; pending `fusion`/`exchange`/`vault`; `PlayerState.rift/vault` (optional, snapshot cũ nạp được); `LastRoll.stuck`; `PlayerPublicView.riftFailed/vault`. Bot: `bot.ts` (dung hợp thẻ dự bị, đổi thẻ dự bị yếu, gửi kho khi ≥ 400 dư, trả phí thoát khi ≥ 400). Client: hộp thoại trong `Interact.tsx`, nút/ghi chú Khe Nứt + 🏦 trong `GameScreen.tsx`, Board/Flow bỏ hoạt ảnh đi khi gieo trượt. Ảnh ô: `assets/ui/tiles/{fusion,vault,shrine,spring,exchange,rift}.webp` 256×256 (ảnh của Toàn, cắt từ `assets/source/tiles-round10.png` sheet 3×2 ô 512px). Test: `tests/unit/round10-tiles.test.ts` (16), E2E `npm run test:e2e:round10` (tsx, trong tiến trình). Mô phỏng 40 trận 4 bot: 0 action bị từ chối.

## Đợt 9b — gieo thêm, Boss cùng lúc, thương hội, nâng cấp, đổi đội cảm ứng (2026-12-20)

Chi tiết luật: cuối `CLAUDE.md` ("Đổi luật đợt 9b"). Engine: `markBonusRoll` + `settle` (engine.ts, `turnCtx.bonusRolls/bonusPending`, `GameView.bonusRoll`); `startBossRaid`/`maybeFinishBossRaid`/`bossRaidDefault` (raid tạo lúc dừng ở ô Boss, `interrupt.bossRaid.mirages`); pending `upgrade` (interactions.ts landOn); `merchant.boughtCount`. Server: `RoomManager.timeoutTarget` + hạn chung `raidDeadline`, hết hạn tự xếp cho tất cả. Client: `components/usePointerDrag.tsx` dùng trong `DnDSlots` và `SlotPicker` (bỏ HTML5 drag). Test: `tests/unit/round9.test.ts`; `tests/setup.ts` tắt gieo thêm cho test cũ. E2E `boss.mjs` kiểm tra người bị ép thấy màn Boss ngay và gửi trước. Ảnh điện thoại: `/mnt/project-files/dot9/`.

## Đổi kỹ năng đợt 9 (2026-12-20)

7 thức thần đổi theo Toàn (chi tiết: cuối `CLAUDE.md`, từng mục trong `SHIKIGAMI_SKILLS.md`; số liệu `rules.json skills`): Huy Dạ Cơ `step_coin_chance`, Tọa Phu 100, Truy Nguyệt Thần `dice_face_coins`, Tu Tá Chi Nam nhận thưởng START, Phán Quan `judge_skill_user_3`, Bỉ Ngạn Hoa `mark_tile_vp` (state `tileMarks`), Cô Hoạch Điểu `ally_skill_growth`. Đã gỡ: action `encounterSteal`, `previewSwap`, interrupt `preview`, `GameView.eventPreview`, `encounter.stealCards`. Test: `tests/unit/skills-round9.test.ts`. E2E m4 dùng `E2E_START_KEYS=dice_plus_2,merchant_refresh,dice_face_coins`.

## Thay đổi luật theo chủ dự án (2026-12-19)

- Ngưỡng thắng sớm: **15 VP khi ≤3 người, 20 VP khi ≥4 người** (`rules.json` → `gameEnd.targetVP=20`, `gameEnd.smallTable={maxPlayers:3,targetVP:15}`, hàm `targetVPFor`). Dùng số người thực tế của trận.
- Tối đa **8 người** (`players.max=8`, 8 màu ghế, lobby chọn 2–8). Đã test 8 client Socket.IO + 8 trình duyệt.
- `SHIKIGAMI_SKILLS.md` (đặc tả 45 kỹ năng) đã nhận; sẽ triển khai ở M4 sau khi có M2 (kinh tế/ô) và M3 (battle) vì hầu hết stage phụ thuộc chúng. Registry hiện vẫn `disabled`.

- **Điều chỉnh thức thần (2026-12-19):** `diem-ma` → key `seal_weaken_adjacent_2` (phong ấn đối diện + -2 một thẻ địch liền kề mục tiêu, chọn trước khi lật, bỏ xem sự kiện); `truy-nguyet-than` → key `encounter_steal_30` (cùng ô trong lượt mình, lấy ≤30, hồi chiêu 2, không cần giao tranh). Đã cập nhật seed, registry (tự sinh từ seed, vẫn `disabled`), `SHIKIGAMI_SKILLS.md`, test.

- **Sự kiện (2026-12-19):** chủ dự án đã cung cấp `EVENT_SYSTEM_25.md` (25 lá, thay bộ 12 lá cũ; mỗi lá 1 bản, xáo chung 1/25). Quyết định: **không lá nào cộng/trừ VP trực tiếp** (VP chỉ từ sở hữu lãnh địa, thắng PvP, đánh bại Boss). Triển khai ở M2. Câu hỏi mở cũ về 12 lá và VP sự kiện: **đã đóng**.
  - Cần chủ dự án xác nhận: EVT12 (Lãnh Địa Suy Vong) giảm 1 cấp lãnh địa nên làm giảm VP sở hữu gián tiếp — giữ hay đổi? Hiện giữ nguyên theo file.
  - File ghi "2–6 người"; đã thay bằng 2–8 theo quyết định mới. EVT25/EVT19/EVT22 sẽ tính theo số người thực tế.

## Boss System 7 (V0.3) — triển khai 2026-12-19

Thay hoàn toàn Boss cố định [5,6,7]/+150 cũ (đã xóa `rules.boss`; VP thắng đọc từ `gameEnd.bossWinVP`, một nguồn duy nhất). Cấu hình: `data/bosses.json` (7 Boss, 3 tier, thưởng, bonus). Code: `packages/game-core/src/boss.ts` (+ tích hợp `engine.ts`, `view.ts`), UI `apps/client/src/components/Boss.tsx`.

| Hạng mục | Trạng thái |
|---|---|
| Tier theo vòng bàn tuyệt đối (1/6/13), 3 slot, nhóm hộ vệ 2/3/4, base = guard + (n-1)×1 | Done |
| Spawn 2 Boss khác nhau lúc STARTING; chết → hồi sinh đầu vòng sau, loại cả 2 Boss hiện có + trùng batch; không respawn khi hết trận | Done |
| Chỉ mở encounter khi DỪNG ở ô Boss (đi ngang/chưa hồi sinh/đã battle/không có thẻ hợp lệ thì không); đánh hoặc bỏ qua (timeout = bỏ qua) | Done |
| 7 nội tại (smoke_suppress, venom_spawn, frog_transform, mirage_guard, quake_crush, chorus_protect, echo_support) | Done — handler chạy 7/7 |
| Kết quả thắng ≥2 vị trí; hòa không thưởng; thưởng tier + bonus 0/50/100 (không cộng dồn), +2 VP, 1 SR (fallback R, rồi +50 coins) | Done |
| Thua: nghỉ 1 thẻ thua (đầu tiên) nếu phòng bật nghỉ; hòa không nghỉ | Done (người chơi chưa được *chọn* thẻ nghỉ — luôn lấy slot thua đầu tiên, đúng mặc định timeout) |
| BOSS04 bí mật: chỉ lộ slot bị ẩn + dải 0–2; lưu server, khôi phục sau restart không đổi | Done |
| Idempotent: actionId trùng, stale bossInstance, payload tự chế (`.strict()`), sai lượt | Done |
| UI: ô Boss trên board, panel thông tin, hộp thoại gặp Boss (xếp 3 slot), recap công khai | Done |
| **Tích hợp 45 kỹ năng** (ma trận §7) | **Partial** — pipeline có hook (`playerSkillEntries`, `protectedPlayerSlots`, `lateEntries`) và đã test bằng modifier giả lập (block, bảo hộ, ếch khóa nguồn, Tỳ Mộc-like cùng snapshot, echo). Handler thật của 45 skill chưa có (M4) nên chưa kiểm được từng thẻ. |
| **Tích hợp 25 sự kiện** (ma trận §8) | **Partial** — hook `eventEntries` có sẵn; deck sự kiện chưa triển khai (M2), nên EVT05/06/10/11/15/18/20/24 chưa kiểm được trong trận Boss. |
| Nợ phí (credit/debt pipeline) | Chưa có hệ thống nợ (M2): thưởng cộng thẳng linh thạch |
| `runtimePowerBonus` của thẻ | Chưa lưu trên CardInstance (M3/M4); pipeline đã nhận tham số |

Quy ước ghi chú theo spec: Boss dùng ngưỡng thắng ≥2 vị trí (khác luật "nhiều vị trí hơn" chung) — chỉ áp dụng cho Boss.

**Lưu ý cân bằng (chưa tự đổi):** 3 thẻ R khởi đầu (chiến lực 2–3) thua chắc tier EARLY (guard 4, Boss 6) nếu chưa có thẻ mạnh hơn. Cần playtest; không đổi thông số.

## M8 — Quân cờ nhân vật, giành nhân vật, màu người chơi (2026-12-19)
- 12 token tròn (`game-core/src/characters.ts`, ảnh `assets/pawns/<id>.webp` 256px; thay 6 nhân vật Âm Dương Sư + 2 ô dự phòng cũ, Toàn 2026-12-20): cau-be-soi #3e8ed0 Xanh lam, ca-do #e0453a Đỏ, meo-ruou #9b2f4a Đỏ đô, gau-truc #4caf5a Lục, cao-bi-ngo #9a63c9 Tím, thu-nuoc #2fb5b0 Lục lam, meo-den #aab2bd Bạc, meo-halloween #ee7d2b Cam, gau-den-tim #e0709a Hồng, capybara #a9743f Nâu, meo-choang-den #b5cc3a Xanh chanh, meo-vang #e8c030 Vàng. Mỗi người chọn 1 token chưa ai lấy (tối đa 8 người); bàn cờ hiển thị token tròn viền màu, không số ghế.
- Luồng: chủ phòng bấm Bắt đầu → `status: 'picking'` (25s, `PICK_SECONDS`, 0 = bỏ qua) → ai bấm trước được trước, mỗi nhân vật một người (`room:pick`), từ chối trùng/đã chọn/ô dự phòng → chốt khi mọi người thật đã chọn hoặc hết giờ: người chưa chọn lấy nhân vật trống đầu tiên, bot lấy ngẫu nhiên phần còn lại → tạo ván. Màu người chơi (`PlayerState.color`, `characterId`) lấy từ nhân vật, không còn theo ghế.
- UI: màn chọn nhân vật (`features/pick`), quân cờ trên bàn bằng ảnh nhân vật + glow/huy hiệu màu, avatar viền màu ở danh sách người chơi, token trấn thủ và viền vùng chiếm hữu theo màu chủ. Chưa đổi viền thẻ thức thần trong tay (vẫn theo độ hiếm).
- Test: vitest 184/184 (chia nhân vật thuần, first-come/trùng/hết giờ/8 người qua Socket.IO, admin quân cờ), E2E `m8` PASS (cần server KHÔNG đặt PICK_SECONDS=0). Các E2E cũ (smoke, m2–m7) chạy với `PICK_SECONDS=0`; integration helper đặt `pickMs: 0`.

## M7 — Bot & demo offline (2026-12-19)
- Ghế bot (`SeatRecord.bot`): host bấm "Thêm bot"/"Xóa" ở sảnh (socket `room:addBot`/`room:removeBot`), bot luôn sẵn sàng/online, không làm chủ phòng. Nút "Chơi demo với bot" ở trang chủ (`room:demo`, 1–7 bot) tạo phòng + bot + vào trận ngay.
- Chính sách bot `game-core/src/bot.ts` (`botAction`): chỉ dùng hành động hợp lệ của engine, không đặc quyền. Mua đất khi dư ≥150, mua thẻ thương hội rẻ nhất khi dư ≥200, nâng cấp khi dư ≥250, đôi khi thách đấu; còn lại dùng hành động mặc định của engine. Bị engine từ chối thì rơi về mặc định.
- Người chơi mất kết nối cũng dùng chính sách này sau `offlineActionMs` (thay cho hành động mặc định trơn). Bot chờ `botMs` (900ms) mỗi bước để người xem theo dõi; bot dừng khi không còn người thật online và chạy tiếp khi họ quay lại.
- Test: vitest 178/178 (3 test bot: quyền host, demo chơi tới GAME_OVER, dừng/tiếp tục), E2E `m7` PASS. Sửa tràn ngang trang chủ ở 390px.
- Hạn chế: bot khá đơn giản (không tối ưu đội hình/kỹ năng, không giao dịch), chưa có mức độ khó; chưa chạy bot không cần server (demo vẫn cần chạy server local — `start.bat`).

## M6 — Hoàn thiện & QA (2026-12-19)
- Test trọn trận: integration 6 người qua Socket.IO, server tự xử lý hết hạn (actionMs 25ms) tới GAME_OVER, mọi client cùng version/winner. E2E `m6.mjs`: 6 trình duyệt (1440/1024/390), 36 lượt qua UI, đo tràn ngang, refresh giữ trận.
- Lỗi tìm được và đã sửa: tràn ngang ở sảnh/trang admin trên 390px (grid 1fr + fieldset min-content); server từng sập khi ghi snapshot SQLite lỗi (nay chỉ log, trận tiếp tục).
- Âm thanh nguyên bản (WebAudio tổng hợp, mặc định TẮT, nhớ lựa chọn): xúc xắc, đến lượt, thắng/thua giao tranh & Boss, kết thúc trận. Nút bật/tắt ở bảng người chơi.
- a11y: vùng trạng thái lượt (`role=status`), nhật ký `aria-live`, focus-visible, reduced-motion; kiểm nút có tên/ảnh có alt.
- Ảnh vùng đã là WebP ~130–150KB; ảnh thẻ upload kiểm ≤5MB/2048px. Hướng dẫn HTTPS/backup: `docs/DEPLOY.md`.
- Lưu ý E2E: m5 cần server không có trận đang chạy (UI khóa sửa thẻ); chạy m5 trước m2/m3 hoặc restart server. Chưa làm: bot/pass khi disconnect và demo offline với bot (tùy chọn trong roadmap — hiện server tự chơi mặc định khi hết giờ), âm thanh chưa có nhạc nền, chưa kiểm bằng trình đọc màn hình thật, chưa playtest cân bằng với người thật.

## M5 — Quản lý thẻ & import ảnh (2026-12-19)
- Trang `/admin` (client) + API `/api/admin/*` (`apps/server/src/admin/{cards,image}.ts`). Chỉ loopback (hoặc header `x-admin-token` nếu đặt env `ADMIN_TOKEN`), yêu cầu header `x-requested-with: zomj-admin` + kiểm Origin (chống CSRF).
- Tìm tên/id, lọc hạng/hệ/vai trò, preview thẻ 3:4 + portrait, sửa **tên, mô tả, vai trò, alt** (chiến lực/hạng/hệ/effectKey bị khóa — đổi bằng seed). Khóa sửa metadata/import khi có phòng đang chơi (HTTP 423); upload/khôi phục ảnh vẫn được.
- Ảnh: PNG/JPEG/WebP kiểm magic bytes + kích thước (≤5MB, ≤2048px, SVG/khác bị chặn), tên file do server sinh (`<id>-<hex8>.<ext>`), lưu `var/card-art/` + `manifest.json` (`assetId`, `imageUrl`, alt…), phục vụ `/card-art/` với CSP `default-src 'none'`. Không có base64 trong game state. Upload hàng loạt theo tên file = id; file lạ phải map tay. Restore placeholder xóa file + manifest.
- Import/export JSON & CSV: preview diff, server tính lại lúc commit, từ chối id trùng/lạ, hạng/hệ sai; trường khóa bị bỏ qua kèm cảnh báo; tối đa 500 dòng/1MB.
- Client gộp `/api/cards/overrides` vào định nghĩa thẻ khi khởi động (tên/mô tả/vai trò/ảnh, fallback placeholder khi lỗi).
- Test: vitest 174/174 (8 test M5: ảnh xấu/SVG/size, CSV, import, API, CSRF, path traversal, khóa giữa trận); E2E m5 PASS (+ smoke/m2/m3, không tràn ngang 1024/390).
- Chưa làm / hạn chế: import ảnh pawn Âm Dương Sư (chưa có pawn art — placeholder), thêm thẻ mới qua import (cố ý chặn), `alt` chưa hiển thị trong thẻ ở game (mới ở trang admin), manifest nằm cạnh DB (backup cùng `var/`).

## M4 — 45 kỹ năng thức thần (2026-12-19)
- `game-core/src/skills.ts`: resolver thuần 3v3 dùng chung PvP/Yêu quái/Boss — seal đồng thời → bảo hộ/hạn chế → modifier nền → giải trừ (Vũ Nữ) → Tỳ Mộc một lần → phản buff (Trậm, tối đa 3) → final. EVT24 tắt buff phòng thủ.
- `mapskills.ts`: xúc xắc (Sơn Thố, Tiểu Lộc Nam, Liêm Dứu, Dĩ Tân Chân Thiên; 1 modifier/lượt, hồi chiêu theo lượt cá nhân), giảm giá (Thiết Thử/Sơn Đồng/Giác/Linh Lộc; 1 nguồn/giao dịch, loại trừ EVT04), Thanh Oa refresh, Hồng Diệp (2 chọn 1), Phán Quan (xem lá kế), Hoa Điểu (2 chọn 1 + bảo hộ), Tọa Phu +40 khi vượt START.
- Hậu chiến (pvp.ts): Tửu Thôn tăng runtime (cap 3), Thanh Hành Đăng +50, Bỉ Ngạn Hoa xem/đổi + trộm 40, Anh Hoa Yêu hồi thẻ dự bị, Đào Hoa hồi đồng minh vừa nghỉ, Tu Tá di chuyển 0–2 (không kích hoạt ô/START), Truy Nguyệt Thần (Nguyệt Dẫn, trộm 30, cd 2 chỉ khi lấy >0).
- Boss: kỹ năng người chơi vào ledger (`sourceKind SKILL`), bảo hộ slot, Tỳ Mộc qua `lateEntries` với snapshot thật. Không đổi tham số Boss.
- Luật hành động mới: `rollModify`, `summonChoose`, `merchantRefresh`, `postMove`, `encounterSteal`, `previewSwap`, `lockLineup.targets`, `buy/upgrade.discount`. Phase mới `ROLL_MODIFIER` (timeout = giữ nguyên).
- UI: modal chỉnh xúc xắc, chọn sự kiện/thẻ, chọn giảm giá, preview Bỉ Ngạn, chọn mục tiêu liền kề khi khóa đội, nút Nguyệt Dẫn, gợi ý Phán Quan, 🔒 phong ấn trong recap.
- Kiểm thử (lúc giao M4): vitest 151/151 (29 test M4: từng kỹ năng trigger/non-trigger, Bát Nhã vs Diêm Ma, Vũ Nữ -2/-1, Trậm vs +2 lãnh địa, Tỳ Mộc 1 lần, Tuyết Nữ, Nhất Mục Liên; xúc xắc; Boss ledger); E2E smoke/m2/m3 PASS.
- ~~Còn hạn chế partial~~ → đã xử lý ở review M4 bên dưới.

### Review M4 (Opus, 2026-12-19)
- **Sửa lỗi so với spec:** (1) chống cộng lặp: cùng definitionId + effectKey + target trong một stage chỉ áp 1 lần (2 Đại Thiên Cẩu, 2 Huỳnh Thảo...) — `skills.ts` `dedupe`. (2) Boss: Vũ Nữ giờ giải trừ debuff thường (BOSS_SKILL) lớn nhất trên đồng minh liền kề (`boss.ts` `playerCleanses`); nguồn bảo hộ/giải trừ bị biến ếch không phát (`playerProtections`). (3) Anh Hoa Yêu (thắng) và Đào Hoa Yêu (thua) trước đây chỉ chạy ở PvP; nay chạy cả Yêu quái và Boss (`mapskills.ts` `pvePostBattle`, nguồn bị ếch/phong ấn bỏ qua). (4) Boss/Yêu quái miễn phong ấn (`SSide.sealImmune`), nên nhánh -2 của Diêm Ma không loại nhầm slot Boss "đã bị ấn".
- **Registry:** 45/45 `implemented` (5 key trước là partial nay có ghi chú phạm vi Boss đúng ma trận §7 BOSS_SYSTEM_7).
- **Test mới** `tests/unit/m4-engine.test.ts` (15): giảm giá Thiết Thử/Sơn Đồng/Giác/Linh Lộc (1 nguồn, thiếu tiền, Giác sai lãnh địa/đang nghỉ), Thanh Oa, Hồng Diệp (lá bỏ xuống cuối, timeout lá đầu), Phán Quan (chỉ người đang lượt thấy, không rút), hậu chiến PvP (Tửu Thôn cap 3, Bỉ Ngạn +40, Tu Tá 0–2 không kích hoạt ô/START, Thanh Hành Đăng 1 lần/definition, Anh Hoa + bị phong ấn, Đào Hoa), PvE Anh Hoa/Đào Hoa, Boss Vũ Nữ/ếch/bảo hộ, Bát Nhã + Diêm Ma vs Boss, chống cộng lặp.
- **Flaky đã sửa (test-only):** integration Boss roll vào ROLL_MODIFIER khi tay khởi đầu có thẻ xúc xắc (khóa hồi chiêu trong `arrange`); multiplayer bot kẹt khi EVT18 tạo interrupt (thêm `drainInterrupts`); `waitFor` 4s → 10s.
- **E2E M4** `npm run test:e2e:m4` — server phải chạy với `E2E_START_KEYS=dice_plus_2,merchant_refresh,dice_face_coins` (biến môi trường chỉ cho test, gán effectKey cho 3 thẻ khởi đầu; `RoomManager.applyE2EStartKeys`). Kiểm: chỉnh xúc xắc qua modal, Truy Nguyệt Thần +50 (mặt 1/6), làm mới Thương hội, PvP, không tràn ngang/lỗi console (1440 + 390).
- **Kết quả:** vitest 166/166 (153 unit + 13 integration), chạy lặp 5 lần không flaky; build sạch; E2E smoke + m3 + m4 PASS.
- **Giả định còn lại (đổi được):** Anh Hoa tự chọn thẻ dự bị đang nghỉ đầu tiên (chưa có UI chọn); Trậm (ANTI) không bị bảo hộ Nhất Mục Liên/Hoa Điểu chặn (coi là hủy buff, không phải debuff).

## M3 — PvP 3v3, tuyên chiến, gặp mặt, giao dịch, EVT18 (2026-12-19)

**Module mới**: `packages/game-core/src/pvp.ts` (trận, gặp mặt, thách đấu, tuyên chiến/tiếp quản, giao dịch, thẻ nghỉ, view interrupt). Engine: phase `OPTIONAL_ENCOUNTER`, `state.interrupt` (tương tác ngoài lượt), `pairLog`, `lastPvpBattle`.

**Interrupt** (chặn game cho tới khi người liên quan phản hồi; người *không* đang lượt được phép hành động): `challenge` (bị thách), `arrange` (2 bên khóa đội trong 12s), `rest` (bên thua chọn thẻ nghỉ), `trade` (xác nhận giao dịch). Hành động: `respondChallenge`, `lockLineup`, `chooseRest`, `respondTrade`. Hành động của người đang lượt: `encounterSkip`, `challenge`, `proposeTrade`, `declareWar`, `captureTerritory`. Hết giờ server dùng `defaultTurnAction(state)` (thay `defaultActionForPhase` trong RoomManager; hàm cũ còn cho test): bị thách → từ chối (Giải trí) / rút lui nếu đủ 30, không thì đánh (Tranh bá); arrange → giữ thứ tự hiện tại; rest → thẻ vị trí thấp nhất; giao dịch → hủy.

**Luật đã làm** (theo CLAUDE.md §7–9): gặp mặt chỉ khi *dừng* cùng ô bằng di chuyển thường (không sau dịch chuyển/EVT05/skip move) và chưa dùng battle; chọn ≤1 đối thủ: bỏ qua / thách đấu / giao dịch. Giải trí: từ chối miễn phí; Tranh bá: rút lui trả 30 cho người thách. Trận 3 vị trí lật đồng thời, so chiến lực, slot rỗng thua slot có thẻ, hai slot rỗng hòa; thắng = nhiều vị trí thắng hơn. Trực tiếp: thắng chuyển tối đa 100 + 1 VP, hòa không thưởng, cặp đã đánh không thách lại trong vòng bàn (nên cap VP/cặp luôn đúng). Tuyên chiến ở ô đối thủ (nút cạnh "Nộp phí"): defender dùng thẻ trấn thủ hợp lệ, +2 hệ vùng cho cả hai (EVT20 tắt), hòa vị trí thuộc defender; garrison rỗng → attacker thắng ngay; thắng: qua miễn phí + tùy chọn tiếp quản 100 (cấp 1, trấn thủ cũ về dự bị); thua/hòa: trả 2× phí hiệu lực (EVT16 → 0, EVT03 không miễn), thiếu tiền ghi nợ. Giao dịch: chỉ thẻ dự bị không khóa, hai phía đều phải có đối ứng, kiểm tra lại khi xác nhận (atomic). Thẻ nghỉ: bên thua (khi bật luật) chọn 1 thẻ thua. EVT18 đã vào bộ bài (25 lá): chọn đối thủ đủ điều kiện ở bất kỳ ô nào, không thể từ chối, tiêu battle budget, không di chuyển.

**Giả định M3** (đổi được): lineup chỉ chọn trong thẻ đã chốt lúc thách đấu (attacker: active; defender: active, hoặc garrison khi tuyên chiến); người tiếp nhận thấy thẻ dự bị của người cùng ô để lập giao dịch; EVT06/10/15 áp dụng cho cả 2 bên; thời hạn phản hồi/giao dịch 15s, sắp xếp đội 12s; tuyên chiến không có VP (chỉ PvP trực tiếp +1 VP). Skill thức thần vẫn chưa kích hoạt (M4), nên chưa có preview/swap/seal.

**Kiểm thử M3**: 117/117 test (19 test M3 mới: gặp mặt, hai chế độ phòng, khóa lineup bí mật, hòa/slot rỗng, giao dịch, tuyên chiến/tiếp quản/phí 2×/EVT16/EVT20, EVT18, bot ngẫu nhiên 2/3/4/6/8 người có PvP). E2E smoke + m2 + m3 PASS (m3: gặp mặt → thách đấu → khóa đội 2 trình duyệt → lật → chọn thẻ nghỉ → recap, desktop + 390px, không tràn ngang/lỗi console).

## M2 — tương tác ô, kinh tế, 25 sự kiện (2026-12-19)

**Module mới** (`packages/game-core/src`): `economy.ts` (tiền/nợ, cấp thẻ, status, báo giá phí), `events.ts` (bộ bài 24 lá + handler typed theo effectKey, hạn status, hook battle), `interactions.ts` (triệu hồi, thương hội, yêu quái, dịch chuyển, mua/nâng cấp, đổi đội/trấn thủ, view `pending`), `ctx.ts`. Dữ liệu: `data/events.json` (25 lá, có `status` implemented/partial/disabled).

**Luồng ô**: sau khi gieo → `landOn` + Boss encounter → nếu còn `pending` (mua/phí/thương hội/yêu quái/dịch chuyển/sự kiện cần chọn) thì phase `TILE_ACTION` chờ; hết thì tự sang `TURN_MANAGE`. `resolveTile` = hành động mặc định/bỏ qua (phí = nộp, sự kiện = lựa chọn đầu, còn lại bỏ qua; lặp tới khi xong). `resolveTile` ở TURN_MANAGE là no-op vô hại.
**Action mới** (đều `.strict()`): `buyTerritory{useDiscount?}`, `payToll`, `merchantBuy{offerIndex}`, `monsterFight{order[3]}`, `teleportTo{territorySlot}`, `eventChoose{choice}`, `setTeam{order[3]}`, `setGarrison{territorySlot,cardIds≤3}`, `upgrade{territorySlot,useDiscount?}`. Đổi đội/trấn thủ: WAIT_ROLL hoặc TURN_MANAGE; nâng cấp: TURN_MANAGE, 1 lần/lượt.
**RNG**: `applyAction` tạo 1 `Rng` từ `rngState` và truyền xuống mọi hàm; ghi lại cuối action.

**Quyết định/giả định M2** (đổi được nếu chủ dự án muốn):
- Triệu hồi/thương hội dùng chung `pickDefinition` (tier 60/30/10 → thẻ ×2 nếu hệ có trong 4 vùng; tier hết bản thì thử tier khác; hết hết: +50). Thẻ vào **dự bị**. Thương hội: giá R80/SR180/SSR350 (EVT23 = nửa giá, làm tròn xuống), chưa có refresh (đợi kỹ năng M4).
- Phí qua đường ở ô lãnh địa đối thủ hiện **chỉ có "nộp phí"** (tuyên chiến = M3). Phí bắt buộc thiếu tiền → ghi nợ; thu nhập sau đó trả nợ trước. EVT03 (miễn phí) tự dùng khi nộp; EVT16 chặn thu phí → 0.
- Yêu quái: 3 vị trí 2/3/4, thắng ≥2 = +80; thua ≥2 vị trí + bật nghỉ → thẻ thua đầu tiên nghỉ 1 lượt (như Boss). Sự kiện EVT06/10/15 áp dụng cho Yêu quái và Boss.
- (Đã cập nhật ở M3) EVT18 đã vào bộ bài (25 lá). EVT06/10/15 đã chạy với Boss/Yêu quái; EVT20/24 (tắt buff vùng/trấn thủ) mới ghi trạng thái, có tác dụng khi có trận lãnh địa (M3) và kỹ năng (M4). EVT12 giữ như file: hạ 1 cấp đất cấp ≥2 (hoặc mất 50).
- Dịch chuyển/EVT05 vào ô đích xử lý đúng 1 lần, không thưởng START, không kích hoạt thêm ô Dịch chuyển; EVT05 có thể kích hoạt Boss.
- Snapshot SQLite cũ (thiếu `eventDeck`) bị bỏ qua khi khởi động; lỗi trong timer mặc định không còn làm sập server.

## Trạng thái tính năng

| Khu vực | Trạng thái | Ghi chú |
|---|---|---|
| Monorepo, config Zod từ data/*.json | Done | `packages/game-core/src/config.ts` |
| Lobby: tạo/vào phòng, link mời, ready, luật phòng, chọn vùng thủ công | Done | |
| Reconnect token, refresh giữ phiên, chuyển host, giữ chỗ lobby 60s | Done | |
| Snapshot SQLite + khôi phục khi restart | Done | `node:sqlite` (Node ≥22.13) |
| Idempotency actionId, expectedVersion, rate limit, validate payload | Done | |
| Board 28 ô + 4 vùng nội thất (ảnh thật), token, xúc xắc, START +200 | Done | |
| Vòng bàn, timeout tự xử lý, kết thúc 20 vòng, xếp hạng/tie-break | Done | VP = sở hữu lãnh địa + Boss (PvP ở M3) |
| Tay khởi đầu 3 R khác tên, tray thẻ, chi tiết thẻ | Done | Placeholder |
| Tương tác ô: triệu hồi, thương hội, yêu quái, dịch chuyển, mua/phí lãnh địa, Boss | Done | M2 |
| 24 sự kiện (EVT18 chờ M3), bộ bài bảo toàn | Done | EVT06/10/15 nối Boss+Yêu quái; EVT20/24 partial |
| Đổi đội / trấn thủ / nâng cấp / nợ | Done | UI "Đội & lãnh địa" |
| Tuyên chiến lãnh địa, tiếp quản, phí 2× khi thua | Done | M3 |
| Battle PvP 3v3, gặp mặt, giao dịch, thẻ nghỉ, EVT18 | Done | M3 (chưa có kỹ năng — M4) |
| Kỹ năng 45 effectKey | Done | M4 + review: 45/45 implemented |
| Admin thẻ & import ảnh | Not started | M5 |

## Kết quả kiểm thử gần nhất (M2)

- M2: `npm run test` **98/98 pass** (68 cũ + 30 M2: dữ liệu, tiền/nợ, phí, mua/nâng cấp, đội/trấn thủ, triệu hồi/thương hội/yêu quái/dịch chuyển, 24 sự kiện qua luồng thật, hạn status, Boss+EVT06, input xấu, bot ngẫu nhiên 2/4/6/8 người chơi hết 20 vòng với bất biến). E2E smoke + `test:e2e:m2` (2 trình duyệt, 1440 + 390, gặp Thương hội/Yêu quái/Boss/sự kiện, mở bảng quản lý, không tràn ngang, không lỗi console) PASS.
- (M1, tham khảo) `npm run test`: 68/68 pass (unit + integration, gồm 30 test Boss unit + 3 Boss Socket.IO; 25 unit trước đó + 10 integration trước đó giữ nguyên, gồm 8 người & ngưỡng 15/20 VP), chạy lặp 3 lần không flaky.
- `npm run build`: typecheck sạch, client 285 KB JS (86 KB gzip), server bundle 64 KB.
- E2E 2 trình duyệt (Chrome headless, 1440 desktop + 390 mobile): tạo/vào phòng, ready, start, chơi 1 vòng bàn, đồng bộ vị trí, refresh giữ thẻ, không tràn ngang ở 1024/390, không lỗi console — PASS.

## Giả định đã đặt (chưa có trong đặc tả — chủ dự án có thể đổi)

1. Host không cần bấm sẵn sàng; bắt đầu khi mọi khách sẵn sàng và ≥2 người. Đổi luật phòng → khách phải sẵn sàng lại.
2. Người đang lượt offline → server tự làm hành động mặc định sau 5s (online: 30s theo `maxActionSeconds`).
3. Ghế lobby mất kết nối được giữ 60s (`LOBBY_RECONNECT_GRACE_SECONDS`).
4. Hướng board: ô 0 góc trên-trái, chiều kim đồng hồ; vùng slot 0–3 = trên/phải/dưới/trái.
5. Thẻ đối thủ chỉ gửi số lượng (coi tay bài là thông tin riêng); garrison công khai.
6. Phiên client lưu `sessionStorage` (mỗi tab là 1 người chơi, cho phép test 2 tab cùng trình duyệt).

## Câu hỏi mở cho chủ dự án (chặn một phần M2+)

- (Đã đóng) 12 lá sự kiện → 25 lá trong EVENT_SYSTEM_25.md; sự kiện không cộng/trừ VP trực tiếp.
- Boss "custom difficulty": đã thay bằng Boss System 7 (tier theo vòng). Cân bằng: thẻ R khởi đầu (2–3) khó thắng Boss EARLY (4/6/4) — chờ playtest.
- Yêu quái thua có làm thẻ nghỉ không? (đang áp dụng theo luật nghỉ chung)
- Lineup tuyên chiến: defender có được bỏ bớt thẻ garrison khỏi đội không? (đang cho sắp xếp tự do trong các thẻ garrison hợp lệ)
- Thương hội có refresh mặc định không? (đang chỉ qua kỹ năng M4)

## Ghi chú kỹ thuật cho phiên sau

- Engine pure: thêm action mới = thêm vào `GameActionSchema` + case trong `applyAction` + `defaultActionForPhase` cho timeout.
- Mọi số luật đọc từ `RULES` (data/rules.json), không hardcode.
- Server build bằng esbuild (`--packages=external`); client Vite output vào `dist/static` để không trùng `/assets` của server.
- `ExperimentalWarning: SQLite` khi chạy là bình thường trên Node 22.

## Card art import (2026-12-19)
- 45/45 thẻ có ảnh: assets/cards/<id>.webp (480x640, từ "Card 5-7"), imageUrl trong data/shikigami.seed.json.
- Toàn xác nhận 2026-12-19: đủ 45/45 ảnh (toa-phu, lam-phong-quan=Lâm Dương Quân (đợt 9 đổi tên thành Phong Dương Quân), binh-dung, quy-nu-hong-diep).

## M9 – Asset UI + dựng UI theo mockup (2026-12-19)
- Sprite sheet gốc giữ ở `assets/source/{tiles,territories,elements,ui}.png`; cắt bằng `python3 scripts/cut_assets.py` (theo bbox thành phần alpha, không chia lưới) -> `assets/ui/{tiles,territories}/*.webp` 256px, `elements/` + `icons/` 128px. Có `cut-report.json`.
- Asset Registry: `apps/client/src/assets/registry.tsx` (TILE_ART theo TileType, territoryArt(regionId), ELEMENT_ART theo Element, UI_ICONS theo id; fallback emoji, không crash). Tra ảnh chỉ qua registry.
- Đã dùng: ô start/summon/event/boss/teleport/merchant(=shop); 11 lãnh địa (ô vòng ngoài + bảng thông tin; ảnh phong cảnh lớn ở giữa giữ nguyên bản cũ); 10 icon hệ; icon UI currency/VP/cards/battle/territory/timer/history/settings/sound/zoom/fullscreen/help/close/confirm/leader.
- Dự phòng (game chưa có chức năng/loại ô): tiles protection, healing, pvp, underworld, treasure; elements multi; icons speed, back, next. Cập nhật 2026-12-19 (Toàn): sheet ô cờ mới, ô 10 = ảnh Yêu quái (tiles/monster.webp, thay spirit-stone); ô 11 của sheet hệ (neutral.webp) = icon hệ Bách Tướng. Chỉ còn dự phòng: Đa hệ (multi).
- UI mới (Board-first, theo 5 mockup): header (Phòng/Vòng), thẻ người chơi gọn (LT/VP, vương miện chỉ khi dẫn đầu rõ ràng), bàn cờ lớn có zoom/toàn màn hình, menu Thức thần/Đội hình/Lãnh địa/Nhật ký/Cài đặt, nhật ký thu gọn, bảng ô theo ngữ cảnh (giấy da) với dữ liệu thật (chủ, hệ, trấn thủ, cấp/phí), cửa sổ Thức thần+Đội hình (`features/game/Collection.tsx`: tìm kiếm, lọc độ hiếm/hệ, đội xuất chiến), `ArtCard`, PvP recap dạng thẻ + VS, Boss encounter dạng hero + thẻ + hiệu ứng. Khay thẻ cố định đã bỏ. Luật/28 ô/Boss/dữ liệu không đổi.
- Tests: vitest 188/188 (thêm assets.test.ts); E2E smoke, m2, m3, m5, m6, m7, m8, boss PASS (đã sửa selector theo UI mới; boss.mjs xử lý ROLL_MODIFIER). m4 E2E chưa chạy lại (cần E2E_START_KEYS).
- Chưa làm: bộ xúc xắc riêng (Toàn tự cung cấp), icon tăng tốc, avatar chân dung (đang dùng quân cờ), hiệu ứng particle/đổ bóng nâng cao, viền thẻ tay theo màu người chơi.

## UI Redesign (BACH_QUY_KY_TRAN_UI_REDESIGN.md) — 2026-12-19
- Không đổi gameplay/engine. Chỉ client + CSS + e2e selectors.
- Asset: tiles.png ô 10 = Yêu quái (TILE_ART.monster); elements ô 11 = Bách Tướng (ELEMENT_ART['Bách Tướng']='neutral'). Spare tile: protection/healing/pvp/underworld/treasure; spare element: multi; UI icon spare: speed/back/next. Thiếu: art riêng từng Boss/guard (bossArt() rỗng, fallback TILE_ART.boss).
- Font: assets/fonts (Be Vietnam Pro, Noto Serif woff2) khai báo trong apps/client/src/styles/redesign.css (token màu, ô cờ, pawn, HUD, drawer, battle, boss, reduced-motion).
- Board: ô = index + icon + tên trên dải sáng; pawn cqh + viền + số + cụm; drawer nằm trong `.board-overlay` (không đổi kích thước bàn); avatar HUD focus ô.
- GameScreen: header gộp công cụ, HUD theo seat order (Bạn/Bot/Lượt), turn-card, menu 2x2, log drawer (hidden khi đóng).
- components/SlotPicker.tsx: chọn slot bằng thẻ (Yêu quái, PvP arrange, Boss) tái dùng handler cũ. ManageModal vẫn dùng select.
- Boss.tsx: TIER_LABEL Đầu/Giữa/Cuối trận; "Chiến lực đội" = tổng base, không dự báo.
- E2E đổi selector: .turn-card, /^Thức thần/, /^Lãnh địa/, Đóng exact/last.
- Test: vitest 188/188; E2E PASS smoke, m2, m3, m5, m6, m7, boss (m3/m6 đôi lúc flaky do timing); m4 chưa chạy lại.
- Chưa làm (P2): animation kết quả, kéo-thả, art từng Boss.

## UI đợt 2 (2026-12-19) — không đổi gameplay
- components/DnDSlots.tsx: kéo thả ảnh thẻ (HTML5 DnD + bấm chọn/bấm vị trí + nút ×). onChange trả order đầy đủ -> act setTeam / setGarrison (handler cũ). Dùng ở Collection (tab Đội hình) và ManageModal (đội + trấn thủ; prop onlySlot).
- Drawer lãnh địa: hiện 3 thẻ trấn thủ (dữ liệu public trong view) + nút "Đổi trấn thủ" cho chủ; bỏ dòng artBrief.
- Board: ô góc 1.5fr, nền ô lãnh địa xanh nhạt, pawn glow + nhịp thở (active) + hop khi di chuyển (.pawn.moving, bước 260ms).
- features/game/Flow.tsx: useFlow (banner Đến lượt / gieo / đến ô đích / dòng nhật ký mới; `busy` trễ modal tile-action của người đang đi đến khi pawn đáp, chỉ client), Flash (nháy xanh/đỏ khi coins/VP/thẻ đổi). PvpRecapModal lật từng vị trí.
- E2E: m2 kéo thả; lib.mjs click cont có timeout 2s (race với modal trễ).
- Chưa làm: màn hình chiến đấu riêng cho Yêu quái đối với người xem (view không có dữ liệu kết quả; cần engine) và hoạt ảnh recap Boss.

## Đổi luật đợt 3 + ảnh Boss (2026-12-19)
- Chi tiết luật: cuối CLAUDE.md ("Đổi luật đợt 3"). Engine: pvp.ts (doCapture, capturePriceOf), interactions.ts (doUpgrade tại chỗ, doMerchantSell, pickDefinition theo vòng), boss.ts (guardCardsFor/bossUnits seed), engine.ts (doBossFight + fightBossCore + raid, thưởng Xuất phát). Data: rules.json, bosses.json.
- Ảnh Boss: assets/source/bosses/BOSS0x.png -> scripts/boss_art.py -> assets/ui/bosses/BOSS0x.webp (512x512, crop alpha, cân diện tích), registry BOSS_ART. Map theo tên: 01 Hoang Cốt Lâu, 02 Địa Thổ Chu, 03 Lung Xa, 04 Thận Khí Lâu, 05 Địa Chấn Niêm, 06 Quỷ Linh Ca Kỹ, 07 Dạ Hoang Thần.
- Test mới: tests/unit/rules2.test.ts; vitest 196 + e2e.
- Trace trận (chỉ hiển thị): game-core/src/trace.ts (BattleTrace/TraceStep, traceFromSkills); PvpRecap.trace, GameState.lastMonsterBattle (MonsterRecap, public), BossBattleRecapPublic.trace. Client: components/BattleReplay.tsx (chuỗi dọc, nháy thẻ nguồn, pop-up, tổng chạy theo bước, so sánh từng vị trí); PvpRecapModal/BossRecapModal/MonsterRecapModal dùng nó.
- SlotPicker (Yêu quái/PvP/Boss) giờ kéo thả: thả vào vị trí = hoán đổi (gọi onSet lần lượt = handler cũ), tray luôn hiện. components/usage.ts: nhãn "Xuất chiến n / Trấn thủ <lãnh địa>" cho thẻ đang dùng; DnDSlots cảnh báo khi chuyển thẻ đang dùng chỗ khác.
- E2E lib.mjs: recap click dùng .last(), đóng "Kết quả Yêu quái"; boss.mjs chọn nút Giữ nguyên trong dialog. Test: vitest 197, E2E smoke/m2/m3/m4/m5/m6/m7/m8/boss PASS.

## Đợt 4: luật + hoạt ảnh (2026-12-19)
- Luật: xem "Đổi luật đợt 4" cuối CLAUDE.md. Code: interactions.ts (landOn: monster pick, own-territory coins, payTollAuto + startBattle WAR), pvp.ts (thua nộp thêm), ctx.ts (fxCard), data/rules.json (ô 20 = event, ownVisitCoins), data/bosses.json (tileIndices [7]).
- Client mới: features/game/Fx.tsx (FxLayer: icon linh thạch/VP bay/bung, thẻ bay, màn xâm nhập lãnh địa), features/game/fxSpeed.ts (chế độ hoạt ảnh chậm/nhanh, nút trên thanh công cụ), Flow.tsx (popup lớn đến ô/sự kiện xếp hàng, banner nhỏ xuống đáy), styles/fx.css (toàn bộ CSS đợt 4), BattleReplay (dạo đầu/phán quyết/clash, props theme/intro/verdict/onDone), Boss.tsx (recap chỉ lộ kết quả khi hoạt ảnh xong, tông đỏ).
- Nền lãnh địa động: lớp .el-<hệ> trên .tile/.zone (Board.tsx), chỉ animate transform/opacity; chế độ nhanh (.fx-fast) tắt hiệu ứng nền lặp.
- Test: vitest 201/201; E2E smoke/m2/m3/m4/m5/m6/m7/m8/boss PASS. E2E lib.mjs: serviceInterrupts chịu hộp thoại tự đóng. tests/e2e/vis.mjs = công cụ chụp ảnh hoạt ảnh thủ công (VIS_OUT, VIS_SECS).
- Chưa làm/hạn chế: quái chưa có kỹ năng thẻ; hoạt ảnh chỉ kiểm bằng ảnh chụp tĩnh ở 1440x900 (chưa xem chuyển động thật/2560); popup đến ô nằm dưới hộp thoại (z-index 35 < 40).

## Đợt 5 (2026-12-19)
Bỏ cơ chế nghỉ + chỉnh kỹ năng (Anh Hoa/Đào Hoa/Thần Điện Ban Ân), thẻ khi về xuất phát, Boss 3 mức theo vòng, hàng đợi tuần tự, bấm lãnh địa đổi trấn giữ, nới hàng ô, popup thức thần trong trận, màn xếp hạng (features/game/GameOver.tsx), docs/DEPLOY.md mục 6 (Cloudflare Tunnel). Toàn chốt kỹ năng mới: Đào Hoa (vị trí thua đầu tiên → hòa, hoạt ảnh hoa đào), Anh Hoa (-1 đối diện, +1 đồng minh yếu nhất), EVT07 (trận kế thua → hòa). 204 vitest; E2E smoke/m2/m3/m4/m5/m6/m7/m8/boss PASS. Tồn đọng: UI "nghỉ" còn sót nhẹ (ArtCard restTurns, thẻ nghỉ interrupt) nhưng không bao giờ kích hoạt.

## Cloudflare Workers (2026-12-19)
- Chạy được trên Cloudflare gói Free: `cloudflare/` (Worker + Durable Object `GameRoom` mỗi phòng + `AdminStore`). Hướng dẫn deploy: `docs/DEPLOY.md` §6. Bản Node/`start.bat` vẫn chạy như cũ (thêm WebSocket `/ws/<mã>` + `POST /api/rooms/*`, Socket.IO giữ cho test).
- Client bỏ socket.io-client, dùng HTTP vào phòng + WebSocket thuần (cùng giao thức hai nơi).
- Admin online: bắt buộc `ADMIN_TOKEN` (`npx wrangler secret put ADMIN_TOKEN`), nhập ở ô "Mã quản trị" trên /admin; xuất JSON/CSV giờ tải bằng fetch có header. Trên Cloudflare không khóa admin khi đang có trận (chỉ cosmetic).
- Test: +6 test `tests/integration/rawws.test.ts`. E2E trên `wrangler dev` (cloudflare/: `npm run dev`, cổng 8787): smoke, m2, m3, m4, m6, m7, m8 PASS; trên Node: smoke, m5, m7 PASS. Thử khởi động lại workerd giữa trận: phòng khôi phục, ván chạy tiếp.
- E2E trên Cloudflare: đặt biến trong `cloudflare/.dev.vars` (PICK_SECONDS=0 cho bộ cũ, bỏ cho m8; E2E_START_KEYS cho m4).
- Giới hạn Free cần nhớ: 100k dòng ghi DO/ngày (~1 dòng mỗi lần lưu phòng → ~100 ván 8 người/ngày), 100k request/ngày.

## Đợt 6 (2026-12-19)
Xem "Đổi luật đợt 6" cuối CLAUDE.md. Code mới: game-core `forfeitPlayer` + `OutPlayer`/`outPlayers` trong view; RoomManager `leaveGame`/forfeit timers (`forfeitMs`, env FORFEIT_SECONDS, cả Node và Cloudflare GameRoom); client `features/game/hold.ts`, `Boss.tsx` (recap nhiều trận), `BattleReplay` popup portal, `SlotPicker` reorderOnly, `Interact.tsx` (ManageModal/Thương hội). Test: vitest 218 (round6.test.ts, forfeit.test.ts); E2E Node smoke/m2/m3/m4/m5/m7/m8/boss PASS; Cloudflare (wrangler dev) smoke/m2/m7 PASS. Chưa chạy lại: m6, E2E m3/m4/m8 trên Cloudflare. Quy trình nhẹ: sửa nhỏ chỉ chạy vitest + E2E liên quan; full Node+Cloudflare khi sắp deploy hoặc sửa engine lớn.

## Đợt 7 (2026-12-20)
Xem "Đổi luật đợt 7" cuối CLAUDE.md. Code: pvp.ts `resolveBattle` (nhánh hạ cấp), schemas.ts + data/rules.json (`territory.warLossDowngradeFromLevel`), types.ts (`PvpRecap.downgraded`), client Pvp.tsx (dòng kết quả). Test: m3.test.ts (hạ cấp 3→2/2→1, hòa số vị trí → phòng thủ thắng), m2/m3 cập nhật ca tiếp quản sang cấp 1. Vitest 220 PASS; build PASS; không chạy E2E (thay đổi engine nhỏ).

## Đợt 7b (2026-12-20)
Xem "Đổi luật đợt 7b" cuối CLAUDE.md. Code: engine.ts (`doResolveTile` gặp Boss = `doBossFight` với `bossDefaultLineup`; `fightBossCore` trừ `BOSS_CONFIG.lossCoins` khi thua), schemas.ts + data/bosses.json (`lossCoins` 40), boss.ts (`BossBattleRecap.lossCoins`), view.ts/types.ts (`garrison` chỉ cho chủ, `garrisonSlots` công khai), board.ts (mô tả ô). Client: components/AutoClose.tsx (đếm ngược tự đóng, dùng ở Pvp/Interact/Boss recap), Boss.tsx (BossEncounterModal mới, không còn onSkip), SlotPicker `middle`, GameScreen (popup ô tự ẩn `INFO_AUTOHIDE_MS`, trấn thủ ẩn "?", bỏ ảnh lãnh địa), features/game/Help.tsx, Board.tsx (bảng tên ô lãnh địa), styles/round7.css, data/regions.json (màu). Test: round7b.test.ts (trấn thủ không lộ trong payload; mặc định hết giờ), boss.test.ts/m2.test.ts/integration boss.test.ts cập nhật sang luật bắt buộc + mất linh thạch; E2E lib chọn "Đánh Boss", boss.mjs chịu được màn tự đóng. Vitest 223 PASS; build PASS; E2E smoke, m2, boss PASS.
Đợt 7c (cùng PR 3): băng nhãn nơi dùng trên thẻ (usage.ts `cardUsageInfo`, ArtCard `usage`, DnDSlots `usageFor`/`trayTitle`, CSS cuối round7.css); ManageModal gọn. Sửa test integration boss (tính cả `lossCoins` khi thua, trước đó fail ngẫu nhiên). Vitest 223 PASS ×4; E2E m3 PASS (lần đầu fail do ván ngẫu nhiên không gặp PvP, chạy lại PASS).
Đợt 7d (cùng PR 3): thay ảnh nền 11 lãnh địa bằng ảnh của Toàn (+ md/thumb), nền chiến tranh lãnh địa (Pvp.tsx class war-bg), scripts/region_art.py. Vitest 223 PASS; build PASS; kiểm tra bằng Playwright (bàn cờ, màn kết quả chiến tranh lãnh địa).
- Đợt 7e: Chuỗi xử lý dễ đọc trên nền ảnh lãnh địa (round7.css).
- Đợt 7f: tranh Boss dọc mới (assets/ui/bosses + thumb), ô Boss trên bàn cờ hiện tranh Boss hiện tại.
- Đợt 7g: nền giao tranh riêng từng Boss (assets/ui/bosses/bg).
- Đợt 8 (Boss): thẻ hỗ trợ vị trí thứ 4 (dự bị, cộng vào vị trí giữa), sàn chiến lực 1 trước nội tại Boss, Tử Vụ/Ca Kỹ/Địa Chấn dịu lại, Boss 5/8/9 (8c: 6/9/12) + hộ vệ khó [1,1]; mô phỏng scripts/boss_sim.ts. Test: tests/unit/round8.test.ts.
- Đợt 8b: đội Boss 4 vị trí chọn tự do (xuất chiến + dự bị) ở màn gặp Boss.

- Đợt 8c: Boss chính đối đầu 2 thẻ giữa; người bị ép đánh không có thẻ thứ hai; bỏ text thừa; nhãn vị trí luôn hiện.

- Đợt 8c (Toàn): chiến lực Boss chính 6 / 9 / 12 (Dễ / Trung bình / Khó). Người bị ép đánh Boss có màn xếp đội riêng như người chủ động (lần lượt từng người, bắt buộc đánh; hết giờ tự xếp: đội xuất chiến + thẻ mạnh nhất còn lại ở vị trí 4). Engine: interrupt `bossRaid`, action `bossRaidFight`.
- Đợt 8d (nhịp game & giao diện): server chờ trình diễn (game-core/src/pace.ts, RoomManager `pacing`, env PACING=0 để tắt) trước khi bot đi + cộng vào hạn chờ; client: xúc xắc → đi → popup → hộp thoại/màn chiến đấu tuần tự (Flow `stage`); màn kết quả chưa xong không có nút đóng; bảng Sự kiện (features/game/Events.tsx, GameState.recentEvents); huy hiệu cấp lãnh địa (Board `LevelCrest`, styles/round8.css); giao dịch có hình thẻ + ô linh thạch sửa (CSS cũ ép input 20px); avatar token trong popup lớn. Vitest 254 PASS; E2E smoke/m2/m3/m7/boss + round8 (mới: `npm run test:e2e:round8`) PASS.
- Chat trong phòng (Toàn, 2026-12-20): lệnh `room:chat` {text} (dispatch.ts → `RoomManager.chat`), `RoomView.chat` (40 tin gần nhất, lưu cùng snapshot phòng), tối đa 200 ký tự (`sanitizeChat`, bỏ ký tự điều khiển), chống spam 5 tin/10 giây + cách nhau ≥0,7 giây, bot không chat, không đổi version trận. Client `components/Chat.tsx` + `styles/chat.css`: nút 💬 nổi góc phải dưới (số tin chưa đọc), bong bóng xem trước 4 giây, khung chat có avatar token; dùng ở phòng chờ, chọn nhân vật và trong trận. Chạy cả Node lẫn Cloudflare (chung dispatch). Vitest 257 PASS; E2E mới `npm run test:e2e:chat` PASS. Không làm riêng cho điện thoại (Toàn: không cần).
- Đợt 12 kỹ năng (Toàn, 2026-12-21; nhánh ghép trên PR 12–14): 11 thức thần — Sơn Đồng/Thiết Thử giảm 50, Vũ Nữ `cleanse_self_ally`, Liêm Dứu hồi chiêu 2, Lang Dạ Xoa Cơ miễn kẹt Khe Nứt, Thiên Chiếu hòa→thắng, Giác `dice_flip`, Quỷ Nữ Hồng Diệp `maple_stop_mark` (action `placeMaple`, `GameState.mapleMarks`), Hoa Điểu Quyển `warp_shrine_spring` (ROLL_MODIFIER kind `warp`), Nhất Mục Liên `territory_shield` (action `shieldTerritory`, `TerritoryState.shield`). Client: `MapSkillBar` (GameScreen), lá phong/lá chắn trên ô (Board), nhãn "Thiên Chiếu · Hòa → Thắng" trong màn giao tranh. Tiểu Lộc Nam hồi chiêu 3→2. Vitest 302 PASS (mới `tests/unit/skills-round12.test.ts`); E2E smoke PASS. Bot chưa dùng các kỹ năng chủ động mới.
- Đợt 21 (Toàn, 2026-12-22): nhịp giao tranh + popup đến ô + âm thanh/nhạc + hình động + danh sách người đánh Boss; xem cuối CLAUDE.md. Code: `GameScreen` (`held`), `Flow`, `Fx`, `hold.ts` (`whenCalm`), `BattleReplay` (`settled`), `audio/sound.ts`, `LiveArt`, `Particles`, `PlayerTag`, `styles/round21.css`, `pace.ts`, `GameState.landing`. E2E mới `npm run test:e2e:round21` (R21_ONLY chọn ca, R21_FX=normal chạy tốc độ thật).
  Kết quả: Vitest 360 PASS; build PASS; E2E smoke/m2/m3/m4/m6/m7/boss/chat/round8/round10/round21 PASS; m5, m8 và Cloudflare chưa chạy lại; chưa đo trên GPU thật.
- Đợt 27 (Toàn, 2026-12-23; nhánh xếp trên PR 26): text thức thần ngắn và đúng luật, vai trò 5 thẻ, Hướng dẫn chơi, "Linh Ngọc" → "linh thạch"; không đổi luật (xem cuối CLAUDE.md). Vitest 406 PASS, build PASS, E2E round26 PASS.

- Dải ánh kim thẻ SSR (`.ac-foil`): dải nghiêng mờ dần hai bên, hòa màu `overlay` thay cho `color-dodge` (hết cháy trắng, hết mép cắt thẳng); vệt sáng trên bảng tên thẻ vừa nhận cũng mờ dần. Chỉ CSS, không đổi luật.
- Đồ giám (Toàn, 2026-12-23): `features/codex/Codex.tsx`, `styles/codex.css`; E2E `npm run test:e2e:codex`. Không đổi luật.
- Đợt 29 (Toàn, 2026-12-24): chỉnh 16 thức thần, xem cuối CLAUDE.md. Hiệu ứng mới: Bạch Vô Thường chặn tăng chiến lực, Nhật Hòa Phường giữ lãnh địa khi thua 1-2, Hoa Điểu Quyển hóa 2 ô thành Suối (`Tile.bloom`), Thanh Oa Từ Khí tăng tỉ lệ SR/SSR. Đợt 29b (Toàn): Khiêu Đệ mạnh nhất 7 (`lossGrowthTotal`), suối của Hoa Điểu Quyển hết khi hết lượt chủ, Nhật Hòa Phường tính cả giao tranh trực tiếp (người thắng không +1 VP). Vitest 420 PASS; build PASS; E2E mới `npm run test:e2e:round29` PASS; các E2E khác chưa chạy lại.
- Tranh lá sự kiện (Toàn, 2026-12-24): 35/35 lá, xem cuối CLAUDE.md. `scripts/event_art.py`, `eventArt()`, `styles/event-art.css`; E2E `npm run test:e2e:event-art`. Không đổi luật.
- Đợt 32 (Toàn, 2026-12-28): bỏ giới hạn 1 trận và 1 lá sự kiện mỗi lượt; viết lại `bot.ts`. Xem cuối CLAUDE.md. Test: `tests/unit/round32.test.ts`.
- Đợt 33 (Toàn, 2026-12-28): phá lãnh địa về cấp 0 rồi mới chiếm, không nâng cấp trong lượt vừa sở hữu, nâng cấp +2 VP. Xem cuối CLAUDE.md. Test: `tests/unit/round33.test.ts`.
