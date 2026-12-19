# Kiến trúc — ZOMJ BG

## Tổng quan

```
Browser (React)  ──intent {actionId, expectedVersion, action}──▶  Server (Socket.IO)
      ▲                                                             │ validate Zod, membership,
      └──────── room:state (RoomView cá nhân hóa) ◀──────────────── │ idempotency, version
                                                                    ▼
                                                    game-core.applyAction (pure)
                                                                    │
                                                         SQLite snapshot (node:sqlite)
```

- **Server authoritative**: xúc xắc, RNG, tiền, điểm, kết quả đều tính ở server. Client chỉ gửi intent.
- **game-core** (`packages/game-core`) là pure TypeScript, dùng chung cho server, client (hiển thị) và test.
- **Không** dùng localStorage làm nguồn sự thật. Client chỉ lưu `{code, playerId, token}` trong `sessionStorage` (theo tab) để kết nối lại.

## game-core

| File | Vai trò |
|---|---|
| `schemas.ts` | Zod schema cho rules/regions/cards, enum hệ, độ hiếm, loại ô |
| `config.ts` | Nạp & validate `data/*.json` lúc khởi động (sai schema → crash sớm) |
| `rng.ts` | mulberry32 có state uint32 lưu trong `GameState.rngState` (replay được) |
| `board.ts` | Build/validate 28 ô, `pickRegions` (4/11 không hoàn lại, hoặc host chọn), `moveForward` (clamp ≥1, wrap, đếm qua START) |
| `cards.ts` | CardInstance, tay khởi đầu 3 R khác tên |
| `engine.ts` | State machine + `applyAction(state, playerId, action)` pure, `defaultActionForPhase` cho timeout, tính VP & winner |
| `view.ts` | `toGameView`: projection theo người xem — bỏ `rngState`, thẻ đối thủ chỉ còn số lượng, garrison công khai |
| `effects.ts` | Registry effectKey → trạng thái (`implemented`/`disabled`) |
| `protocol.ts` | Schema payload socket, `sanitizeName`, kiểu `RoomView`/`Ack` |

### State machine (CLAUDE.md §5)

```
LOBBY → STARTING → TURN_PREP → WAIT_ROLL → ROLL_MODIFIER → MOVING → TILE_ACTION
      → OPTIONAL_ENCOUNTER → TURN_MANAGE → END_TURN → (ROUND_END) → TURN_PREP … / GAME_OVER
```

Milestone 1 dùng: TURN_PREP (tự động), WAIT_ROLL, MOVING (tức thời), TILE_ACTION (chỉ xác nhận), TURN_MANAGE, END_TURN, ROUND_END, GAME_OVER. Các phase khác đã có trong type, sẽ bật ở M2/M3.

Mỗi action thành công tăng `version`. Kết thúc khi hết `maxTableRounds` vòng bàn hoặc cuối vòng có người đạt `targetVP`. Xếp hạng: VP → số lãnh địa → linh thạch → đồng thắng.

## Server

| Module | Vai trò |
|---|---|
| `rooms/RoomManager.ts` | Phòng (mã 6 ký tự), ghế, host, ready, luật phòng, bắt đầu; nhận intent; timer hết giờ; online/offline; chuyển host |
| `sockets/handlers.ts` | Map event Socket.IO → RoomManager; Zod validate; rate limit; broadcast `room:state` cá nhân hóa |
| `storage/sqlite.ts` | Snapshot JSON từng phòng sau mỗi thay đổi; khôi phục khi restart (24h) |
| `security/*` | Token reconnect (random 24 byte, lưu SHA-256, so sánh timing-safe), mã phòng, seed crypto, rate limiter |

### Socket events (client → server, đều có ack `{ok, data}|{ok:false, code, message}`)

`room:create {name}` · `room:join {code,name}` · `room:resume {code,playerId,token}` · `room:leave` · `room:ready {ready}` · `room:settings {...}` (host) · `room:start` (host) · `game:action {actionId, expectedVersion, action}`

Server → client: `room:state` (RoomView).

### Bảo vệ

- `expectedVersion` khác version hiện tại → `STALE_VERSION`. `actionId` đã xử lý → trả `duplicate: true`, không áp dụng lại.
- Kiểm tra membership, người đang lượt, phase trong engine.
- `maxHttpBufferSize` 64 KB, rate limit 20 burst / 10 mỗi giây mỗi socket, tên lọc ký tự điều khiển và `<>`.
- Header `nosniff`, `/assets` phục vụ tĩnh `fallthrough:false`.

### Timeout

Mỗi phase cần hành động có `deadline` = `rules.maxActionSeconds` (30s). Hết hạn → server áp dụng `defaultActionForPhase`. Người đang lượt offline → 5s (giả định vận hành, chỉnh trong `RoomManager` options).

## Client

- `net/useGameClient.ts`: kết nối Socket.IO, tự `room:resume` khi reconnect/refresh, gửi intent với `actionId` UUID + `expectedVersion`.
- `board/`: lưới 8×8 viền = 28 ô; index 0 ở góc trên-trái, chạy chiều kim đồng hồ; lãnh địa slot 0–3 ở giữa cạnh trên/phải/dưới/trái. Nội thất: 4 vùng tam giác clip-path dùng ảnh `assets/regions/<id>.webp`, đường mòn chéo nối vùng, nhãn/cờ chủ/3 slot trấn thủ là DOM overlay. Token Âm Dương Sư SVG màu seat, cluster khi chung ô, animation từng bước (tắt khi reduced-motion).
- `components/Card.tsx`: thẻ 2D placeholder; `imageUrl` trong seed sẽ thay ảnh khi import (M5); fallback placeholder khi lỗi ảnh.
- Responsive: desktop 3 cột + tray; ≤1200px thu hẹp; ≤900px board trên, panel dạng tab.

## Test

- `tests/unit`: board/region sampler (330 tổ hợp), di chuyển, seed 45 thẻ, engine, view không lộ bí mật, deterministic.
- `tests/integration`: server Socket.IO thật trên cổng ngẫu nhiên, 2 và 6 client, stale/replay, reconnect, host disconnect, timeout, restart từ SQLite.
- `tests/e2e/smoke.mjs`: Playwright 2 browser context (desktop 1440 + mobile 390), chơi 1 vòng, refresh, kiểm tra tràn ngang, ảnh chụp.

## Boss System 7

- `data/bosses.json` (schema Zod `BossConfigSchema`) là nguồn duy nhất cho tier/thưởng/7 Boss; VP thắng = `rules.gameEnd.bossWinVP`.
- `boss.ts`: `tierFor(round)`, `bossUnits(tier)`, `pickBossDefinitions`, `resolveBossBattle` (pure) — pipeline: ếch (trước seal) → block/bảo hộ → modifier nội tại + skill/event (ledger) → echo BOSS07 → snapshot sơ bộ duy nhất (nhện BOSS02, hook `lateEntries`) → so sánh cuối (clamp 0) → W/L/T từng slot.
- Ledger entry gồm sourceSide/sourceKind (`SKILL`|`BOSS_TRAIT`|`EVENT`), subtype `BOSS_SKILL`, blocked reason; recap công khai dựng từ ledger.
- `engine.ts`: encounter tạo khi dừng ở ô Boss (BOSS04 sinh `hiddenMirage` bằng RNG server, không vào view); action `bossFight {bossInstanceId, order[3]}` (strict) hoặc `resolveTile` = bỏ qua; WIN → `DEFEATED_WAIT`, hồi sinh ở `respawnBosses` sau khi tăng `tableRound`.
- Test E2E: `npm run test:e2e:boss` (server in-process, sắp xếp ô Boss chỉ trong test).


## M2 — thêm module (game-core)

- `ctx.ts`: GameError/log/getPlayer dùng chung (tránh import vòng với engine).
- `economy.ts`: `credit` (trả nợ trước), `debitAvailable`, `chargeMandatory` (nợ), cấp thẻ có fallback, status helpers (`applyStatus` không cộng dồn), `tollQuote`, `upgradeCost`.
- `events.ts`: bộ bài 24 lá (mỗi lá đúng 1 nơi: draw/discard/pending), `EVENT_HANDLERS` typed theo effectKey, `drawAndResolveEvent`/`resolveEventChoice`, `expireStatuses` (turnSerial), `battleEventEntries` (đưa vào ledger Boss/Yêu quái), hook `eventHooks.enterTile` (engine đăng ký cho EVT05).
- `interactions.ts`: `landOn` theo loại ô, các `do*` cho action M2, `pendingView`.
- `engine.ts`: `enterTile` = landOn + Boss encounter → `settle` (hết pending → TURN_MANAGE).
- Thêm sự kiện mới: sửa `data/events.json` + thêm handler cùng effectKey; test `missingEventHandlers()` bắt thiếu.

## M3 — PvP (game-core)

- `pvp.ts`: `startBattle` → `interrupt.arrange` (lineup bí mật, pool khóa) → `resolveBattle` (ledger mods: sự kiện + buff hệ vùng) → thưởng/phí/capture/rest. `awaiting(state)` cho biết ai được phép hành động; `engine.applyAction` kiểm tra actor theo interrupt, sau mỗi action gọi `settle` (pending/encounter/interrupt → phase kế).
- `defaultTurnAction` + `actorId` dùng cho timer server (thay cho kiểm tra current player cứng).
- View: `interrupt` (lineup/pool chỉ gửi cho chính chủ, chỉ lộ `locked`), `encounter` (thẻ dự bị đối thủ chỉ lộ cho người đang lượt), `lastPvpBattle` (công khai sau lật).
- M4 gắn kỹ năng vào `resolveBattle` qua ledger (`battleEventEntries` đã là mẫu).

## M4 — module kỹ năng
- `skills.ts` (pure): `resolveSkills([sideA, sideB], info)` → mods/sealed/protected/restricted/finals. PvP (`pvp.ts resolveBattle`), Yêu quái (`doMonsterFight`) và Boss (`doBossFight` → `playerSkillEntries`, `lateEntries`) cùng gọi.
- `mapskills.ts`: bảng cooldown, `diceOptions`, `discountOptions`, helper thẻ xuất chiến hợp lệ.
- Luồng xúc xắc: `roll` → (nếu có lựa chọn) phase `ROLL_MODIFIER` + `state.rollCtx` → `rollModify` → `movePlayer`.
- Chọn kỹ năng ở pending: `eventPick`, `summonPick`, `postMove` (xử lý trong `interactions.ts`/`events.ts`).

## M5 — admin thẻ
- `apps/server/src/admin/image.ts`: kiểm ảnh theo magic bytes. `cards.ts`: `CardAssets` (manifest + file), `planImport`, `cardAdminRouter`. Mount ở `app.ts` (`/api`, `/card-art`).
- Dữ liệu cosmetic chỉ ở manifest (`var/card-art/manifest.json`), không sửa `data/shikigami.seed.json` hay engine.

## Cloudflare Workers (2026-12-19)
- Giao thức chung cho client: `POST /api/rooms/{create|join|demo}` → SessionInfo; rồi WebSocket `/ws/<mã>` với khung `{id, ev, p}` → `{id, ack}`, server đẩy `{ev:'room:state', v}`. Lệnh vào phòng bị chặn trên WebSocket; `room:resume` phải đúng mã trên URL. Client: `apps/client/src/net/useGameClient.ts` (tự kết nối lại, lùi dần tới 5s).
- `apps/server/src/sockets/dispatch.ts`: bảng lệnh dùng chung (Socket.IO `handlers.ts`, WebSocket thuần Node `rawWs.ts`, Durable Object). `enterViaHttp` + `RoomManager.markPending` (ghế vào qua HTTP chưa kết nối sẽ bị dọn khỏi lobby sau grace).
- `RoomManager` thêm: `createRoom(name, fixedCode?)`, `rehydrate(record, onlineCounts)`, `nextWake(code)`, `tick(code, now)` (lưới an toàn cho timer), store là interface `RoomStoreLike`.
- `apps/server/src/admin/core.ts`: phần thuần của admin (planImport, CSV, validateCardPatch, mergedCard) dùng chung Node/Worker.
- `cloudflare/` (ngoài workspace npm): `src/index.ts` (Worker: health, vào phòng → RPC `GameRoom.enter`, `/ws/<mã>` → DO, admin → `AdminStore`, còn lại → static assets), `src/GameRoom.ts` (1 DO/phòng, WebSocket Hibernation, attachment `{pathCode, code, playerId}`, alarm dự phòng chỉ ghi khi cần, xóa phòng bỏ hoang 24h), `src/roomStore.ts` (bảng 1 dòng → 1 row written/lần lưu), `src/AdminStore.ts` (manifest + ảnh BLOB trong SQLite, ADMIN_TOKEN bắt buộc), `scripts/prepare-assets.mjs` (client dist + assets trừ source/references → `public/`).
