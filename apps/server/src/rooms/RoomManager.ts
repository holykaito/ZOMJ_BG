import {
  CARD_DEFINITIONS,
  GameError,
  REGIONS,
  RULES,
  applyAction,
  forfeitPlayer,
  createGame,
  actorId,
  defaultTurnAction,
  bossRaidDefault,
  awaiting,
  botAction,
  CHARACTER_BY_ID,
  SELECTABLE_CHARACTERS,
  assignCharacters,
  sanitizeName,
  sanitizeChat,
  CHAT_HISTORY,
  toGameView,
  paceMarks,
  presentationMs,
  type PaceMarks,
  type ActionEnvelope,
  type GameAction,
  type GameState,
  type RoomSettings,
  type RoomView,
  type SessionInfo,
} from '@zomj/game-core';
import { hashToken, newId, newRoomCode, newSeed, newToken, tokenMatches } from '../security/tokens';
import type { RoomStoreLike } from './types';
import type { RoomRecord, SeatRecord } from './types';

type Timer = ReturnType<typeof setTimeout>;

export class RoomError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export interface RoomManagerOptions {
  store: RoomStoreLike | null;
  /** Giữ chỗ trong lobby khi mất kết nối (ms). */
  lobbyGraceMs: number;
  /** Thời gian hành động mỗi phase (ms). Mặc định rules.maxActionSeconds. */
  actionMs?: number;
  /** Khi người đang lượt offline, server tự xử lý mặc định sau (ms). */
  offlineActionMs?: number;
  /** Độ trễ bot trước khi hành động (ms) để người xem theo dõi được. */
  botMs?: number;
  /** Đợt 8: chờ client trình diễn xong (xúc xắc, đi, popup, màn chiến đấu) trước khi bot hành động; cộng vào hạn của người chơi. Mặc định tắt (test), main.ts bật. */
  pacing?: boolean;
  /** Thời gian giành nhân vật (ms). 0 = bỏ qua bước chọn, chia tự động. */
  pickMs?: number;
  /** Mất kết nối giữa trận quá thời gian này thì bị xử thua (ms). Mặc định 30s. */
  forfeitMs?: number;
  onChange: (code: string) => void;
}

const MAX_PROCESSED = 300;

/** Trận đang chơi lưu trước đợt 35 còn ô Điện Hoán Linh ('exchange'): đổi sang Đấu Linh Đài. */
function upgradeGame(game: GameState | null | undefined) {
  if (!game) return;
  for (const t of game.tiles) {
    if ((t.type as string) === 'exchange') t.type = 'arena';
    if (t.bloom && (t.bloom.was as string) === 'exchange') t.bloom.was = 'arena';
  }
  if ((game.pending?.kind as string) === 'exchange') game.pending = { kind: 'arena', options: [] };
}

export class RoomManager {
  readonly rooms = new Map<string, RoomRecord>();
  /** code -> playerId -> số kết nối đang mở. */
  private online = new Map<string, Map<string, number>>();
  private timers = new Map<string, Timer>();
  private lobbyTimers = new Map<string, Timer>();
  private actionMs: number;
  private offlineActionMs: number;
  private botMs: number;
  private pickMs: number;
  private pickTimers = new Map<string, Timer>();
  private forfeitTimers = new Map<string, Timer>();
  private forfeitMs: number;
  /** Đợt 8: mốc trạng thái lần trước + thời điểm client trình diễn xong (theo phòng). */
  private lastMarks = new Map<string, PaceMarks>();
  private paceUntil = new Map<string, number>();
  /** Đợt 9: hạn chung của đợt đánh Boss cùng lúc (mọi người cùng một đồng hồ). */
  private raidDeadline = new Map<string, { key: string; at: number }>();
  /** Mốc thời gian các tin chat gần đây theo `${code}:${playerId}` (chống spam). */
  private chatTimes = new Map<string, number[]>();

  constructor(private opts: RoomManagerOptions) {
    this.actionMs = opts.actionMs ?? RULES.maxActionSeconds * 1000;
    this.offlineActionMs = opts.offlineActionMs ?? 5000;
    this.botMs = opts.botMs ?? 900;
    this.pickMs = opts.pickMs ?? 25_000;
    this.forfeitMs = opts.forfeitMs ?? 30_000;
  }

  /** Khôi phục phòng từ snapshot khi khởi động lại server. */
  restore(maxAgeMs = 24 * 3600 * 1000) {
    if (!this.opts.store) return 0;
    const rooms = this.opts.store.loadActive(maxAgeMs);
    let restored = 0;
    for (const r of rooms) {
      // Snapshot của phiên bản state cũ (thiếu bộ bài sự kiện...) không thể chơi tiếp: bỏ qua thay vì làm sập server.
      if (r.game && !Array.isArray((r.game as Partial<GameState>).eventDeck?.drawPile)) {
        console.warn(`[zomj] Bỏ qua phòng ${r.code}: snapshot phiên bản cũ`);
        continue;
      }
      upgradeGame(r.game);
      restored++;
      r.seats.forEach((s) => (s.disconnectedAt = Date.now()));
      this.rooms.set(r.code, r);
      if (r.status === 'lobby') r.seats.forEach((s) => this.scheduleLobbyRemoval(r, s.playerId));
      if (r.status === 'picking') this.finalizePick(r);
      else this.scheduleTimeout(r);
      if (r.status === 'playing') r.seats.forEach((s) => this.scheduleForfeit(r, s.playerId));
    }
    return restored;
  }

  // ---------- lobby ----------

  /** `fixedCode`: mã do bên ngoài cấp (Cloudflare: mỗi mã là một Durable Object). */
  createRoom(rawName: string, fixedCode?: string): SessionInfo {
    const name = this.requireName(rawName);
    let code = fixedCode ?? newRoomCode();
    if (fixedCode && this.rooms.has(code)) throw new RoomError('CODE_TAKEN', 'Mã phòng đã tồn tại');
    while (!fixedCode && this.rooms.has(code)) code = newRoomCode();
    const settings: RoomSettings = {
      maxPlayers: RULES.players.default,
      mode: RULES.defaultRoomMode,
      restEnabled: false, // đợt 5: thức thần bại trận không còn nghỉ
      manualRegionIds: null,
    };
    const room: RoomRecord = { code, createdAt: Date.now(), hostId: '', status: 'lobby', settings, seats: [], game: null, processedActions: [] };
    const session = this.addSeat(room, name);
    room.hostId = session.playerId;
    this.rooms.set(code, room);
    this.persist(room);
    return session;
  }

  joinRoom(code: string, rawName: string): SessionInfo {
    const room = this.getRoom(code);
    const name = this.requireName(rawName);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Phòng đã bắt đầu; chỉ người chơi cũ có thể vào lại');
    if (room.seats.length >= room.settings.maxPlayers) throw new RoomError('ROOM_FULL', 'Phòng đã đủ người');
    if (room.seats.some((s) => s.name.toLowerCase() === name.toLowerCase())) throw new RoomError('NAME_TAKEN', 'Tên đã có người dùng trong phòng');
    const session = this.addSeat(room, name);
    this.changed(room);
    return session;
  }

  /** Kết nối lại bằng reconnect token ngẫu nhiên. */
  resume(code: string, playerId: string, token: string): SessionInfo {
    const room = this.getRoom(code);
    const seat = room.seats.find((s) => s.playerId === playerId);
    if (!seat || !tokenMatches(token, seat.tokenHash)) throw new RoomError('BAD_TOKEN', 'Phiên không hợp lệ hoặc đã hết hạn');
    return { code: room.code, playerId, token };
  }

  leave(code: string, playerId: string) {
    const room = this.getRoom(code);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Không thể rời khi trận đang diễn ra');
    this.removeSeat(room, playerId);
  }

  setReady(code: string, playerId: string, ready: boolean) {
    const room = this.getRoom(code);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Trận đã bắt đầu');
    this.seat(room, playerId).ready = ready;
    this.changed(room);
  }

  updateSettings(code: string, playerId: string, patch: Partial<RoomSettings>) {
    const room = this.getRoom(code);
    this.requireHost(room, playerId);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Không chỉnh luật phòng giữa trận');
    const next = { ...room.settings, ...patch };
    if (next.maxPlayers < Math.max(RULES.players.min, room.seats.length) || next.maxPlayers > RULES.players.max)
      throw new RoomError('BAD_SETTINGS', `Số người phải từ ${Math.max(RULES.players.min, room.seats.length)} đến ${RULES.players.max}`);
    if (next.manualRegionIds) {
      const ids = new Set(REGIONS.map((r) => r.id));
      if (new Set(next.manualRegionIds).size !== RULES.board.regionsPerGame || next.manualRegionIds.some((id) => !ids.has(id)))
        throw new RoomError('BAD_SETTINGS', 'Cần chọn 4 vùng khác nhau hợp lệ');
    }
    room.settings = next;
    // Đổi luật -> mọi người xác nhận sẵn sàng lại.
    room.seats.forEach((s) => (s.ready = s.playerId === room.hostId ? s.ready : false));
    this.changed(room);
  }

  // ---------- bot ----------

  private isBot(room: RoomRecord, playerId: string) {
    return room.seats.some((s) => s.playerId === playerId && s.bot);
  }

  addBot(code: string, playerId: string) {
    const room = this.getRoom(code);
    this.requireHost(room, playerId);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Trận đã bắt đầu');
    if (room.seats.length >= room.settings.maxPlayers) throw new RoomError('ROOM_FULL', 'Phòng đã đủ người');
    let n = 1;
    while (room.seats.some((x) => x.name === `Bot ${n}`)) n++;
    const name = `Bot ${n}`;
    const s = this.addSeat(room, name);
    const seat = room.seats.find((x) => x.playerId === s.playerId)!;
    seat.bot = true;
    seat.ready = true;
    this.changed(room);
  }

  removeBot(code: string, playerId: string, botId: string) {
    const room = this.getRoom(code);
    this.requireHost(room, playerId);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Trận đã bắt đầu');
    if (!this.isBot(room, botId)) throw new RoomError('NOT_BOT', 'Ghế này không phải bot');
    this.removeSeat(room, botId);
  }

  /** Chơi demo: tạo phòng + `bots` bot + bắt đầu ngay (1–7 bot). */
  createDemo(rawName: string, bots: number, fixedCode?: string): SessionInfo {
    const n = Math.max(1, Math.min(RULES.players.max - 1, Math.floor(bots)));
    const session = this.createRoom(rawName, fixedCode);
    const room = this.getRoom(session.code);
    room.settings.maxPlayers = Math.max(2, n + 1);
    for (let i = 0; i < n; i++) this.addBot(room.code, session.playerId);
    this.startGame(room.code, session.playerId);
    return session;
  }

  startGame(code: string, playerId: string) {
    const room = this.getRoom(code);
    this.requireHost(room, playerId);
    if (room.status !== 'lobby') throw new RoomError('IN_PROGRESS', 'Trận đã bắt đầu');
    if (room.seats.length < RULES.players.min) throw new RoomError('NOT_ENOUGH', `Cần ít nhất ${RULES.players.min} người`);
    if (room.seats.some((s) => !s.ready && s.playerId !== room.hostId)) throw new RoomError('NOT_READY', 'Còn người chưa sẵn sàng');
    for (const s of room.seats) this.clearLobbyTimer(room.code, s.playerId);
    if (this.pickMs <= 0) {
      room.pick = { deadline: null, chosen: {} };
      this.finalizePick(room);
      return;
    }
    // Giai đoạn giành nhân vật: ai bấm trước được trước, mỗi nhân vật chỉ một người; bot nhận phần còn lại khi chốt.
    room.status = 'picking';
    room.pick = { deadline: Date.now() + this.pickMs, chosen: {} };
    this.schedulePick(room);
    this.changed(room);
  }

  pickCharacter(code: string, playerId: string, characterId: string) {
    const room = this.getRoom(code);
    this.seat(room, playerId);
    if (room.status !== 'picking' || !room.pick) throw new RoomError('NOT_PICKING', 'Chưa đến lúc chọn nhân vật');
    const c = CHARACTER_BY_ID.get(characterId);
    if (!c || c.extra) throw new RoomError('BAD_CHARACTER', 'Nhân vật không hợp lệ');
    if (room.pick.chosen[playerId]) throw new RoomError('ALREADY_PICKED', 'Bạn đã chọn nhân vật rồi');
    if (Object.values(room.pick.chosen).includes(characterId)) throw new RoomError('CHARACTER_TAKEN', 'Nhân vật này đã có người chọn');
    room.pick.chosen[playerId] = characterId;
    // Chốt sớm khi mọi người thật đang online đã chọn, hoặc nhân vật thật đã hết.
    const humans = room.seats.filter((s) => !s.bot && this.isOnline(room.code, s.playerId));
    const taken = Object.keys(room.pick.chosen).length;
    if (humans.every((h) => room.pick!.chosen[h.playerId]) || taken >= SELECTABLE_CHARACTERS.length) this.finalizePick(room);
    else this.changed(room);
  }

  private schedulePick(room: RoomRecord) {
    const old = this.pickTimers.get(room.code);
    if (old) clearTimeout(old);
    const ms = Math.max(0, (room.pick?.deadline ?? Date.now()) - Date.now());
    const t = setTimeout(() => {
      this.pickTimers.delete(room.code);
      const r = this.rooms.get(room.code);
      if (r && r.status === 'picking') this.finalizePick(r);
    }, ms);
    t.unref?.();
    this.pickTimers.set(room.code, t);
  }

  /** Chốt nhân vật (người chưa chọn/bot nhận phần còn lại) rồi tạo ván. */
  private finalizePick(room: RoomRecord) {
    const t = this.pickTimers.get(room.code);
    if (t) clearTimeout(t);
    this.pickTimers.delete(room.code);
    const chosen = assignCharacters(
      room.pick?.chosen ?? {},
      [...room.seats].sort((a, b) => Number(!!a.bot) - Number(!!b.bot) || a.seat - b.seat).map((s) => ({ id: s.playerId, bot: !!s.bot })),
    );
    room.pick = { deadline: null, chosen };
    room.game = createGame({
      players: room.seats.map((s) => ({ id: s.playerId, name: s.name, seat: s.seat, characterId: chosen[s.playerId] })),
      settings: room.settings,
      seed: newSeed(),
    });
    applyE2EStartKeys(room.game);
    room.status = 'playing';
    this.afterGameChange(room);
  }

  // ---------- game ----------

  /** Intent từ client: kiểm tra membership, idempotency, version rồi giao engine. */
  act(code: string, playerId: string, env: ActionEnvelope): { duplicate: boolean; version: number } {
    const room = this.getRoom(code);
    this.seat(room, playerId);
    if (!room.game || room.status !== 'playing') throw new RoomError('NO_GAME', 'Trận chưa bắt đầu');
    const key = `${playerId}:${env.actionId}`;
    if (room.processedActions.includes(key)) return { duplicate: true, version: room.game.version };
    if (env.expectedVersion !== room.game.version) throw new RoomError('STALE_VERSION', 'Trạng thái đã thay đổi, vui lòng thử lại');
    try {
      room.game = applyAction(room.game, playerId, env.action);
    } catch (e) {
      if (e instanceof GameError) throw new RoomError(e.code, e.message);
      throw e;
    }
    room.processedActions.push(key);
    if (room.processedActions.length > MAX_PROCESSED) room.processedActions.splice(0, room.processedActions.length - MAX_PROCESSED);
    this.afterGameChange(room);
    return { duplicate: false, version: room.game.version };
  }

  /** Đợt 6: nút "Thoát trận" — xử thua ngay. */
  leaveGame(code: string, playerId: string) {
    const room = this.getRoom(code);
    if (room.status !== 'playing' || !room.game) throw new RoomError('NOT_PLAYING', 'Không có trận đang diễn ra');
    if (!room.game.turnOrder.includes(playerId)) throw new RoomError('ALREADY_OUT', 'Bạn đã rời trận');
    this.forfeit(room, playerId, 'leave');
  }

  private forfeit(room: RoomRecord, playerId: string, reason: 'leave' | 'disconnect') {
    this.clearForfeit(room.code, playerId);
    if (room.status !== 'playing' || !room.game || !room.game.turnOrder.includes(playerId)) return;
    room.game = forfeitPlayer(room.game, playerId, reason);
    if (room.hostId === playerId) this.transferHost(room, true);
    this.afterGameChange(room);
  }

  private scheduleForfeit(room: RoomRecord, playerId: string, ms = this.forfeitMs) {
    const seat = room.seats.find((s) => s.playerId === playerId);
    if (!seat || seat.bot || room.status !== 'playing' || !room.game?.turnOrder.includes(playerId) || this.isOnline(room.code, playerId)) return;
    this.clearForfeit(room.code, playerId);
    const key = `${room.code}:${playerId}`;
    const t = setTimeout(() => {
      this.forfeitTimers.delete(key);
      const r = this.rooms.get(room.code);
      if (r && !this.isOnline(r.code, playerId)) this.forfeit(r, playerId, 'disconnect');
    }, Math.max(0, ms));
    t.unref?.();
    this.forfeitTimers.set(key, t);
  }

  private clearForfeit(code: string, playerId: string) {
    const key = `${code}:${playerId}`;
    const t = this.forfeitTimers.get(key);
    if (t) clearTimeout(t);
    this.forfeitTimers.delete(key);
  }

  private afterGameChange(room: RoomRecord) {
    const g = room.game!;
    if (g.phase === 'GAME_OVER') room.status = 'finished';
    if (this.opts.pacing) {
      const add = presentationMs(this.lastMarks.get(room.code) ?? null, g);
      const now = Date.now();
      if (add > 0) this.paceUntil.set(room.code, Math.max(now, this.paceUntil.get(room.code) ?? 0) + add);
      this.lastMarks.set(room.code, paceMarks(g));
    }
    this.scheduleTimeout(room);
    this.changed(room);
  }

  /** Không đợi vô hạn: hết hạn thì server thực hiện hành động mặc định. */
  private scheduleTimeout(room: RoomRecord) {
    const prev = this.timers.get(room.code);
    if (prev) clearTimeout(prev);
    this.timers.delete(room.code);
    const g = room.game;
    if (!g || room.status !== 'playing') {
      if (g) g.deadline = null;
      return;
    }
    const def = this.timeoutTarget(room, g);
    if (!def) {
      g.deadline = null;
      return;
    }
    const pid = def.playerId;
    const bot = this.isBot(room, pid);
    // Bot dừng khi không còn người thật nào online (không chạy ván vô chủ); tiếp tục khi có người kết nối lại.
    if (bot && !room.seats.some((s) => !s.bot && this.isOnline(room.code, s.playerId))) {
      g.deadline = null;
      return;
    }
    // Đợt 8: chờ hoạt ảnh/popup đang chiếu xong rồi mới tính giờ (bot cũng không hành động chồng lên).
    const show = this.opts.pacing ? Math.max(0, (this.paceUntil.get(room.code) ?? 0) - Date.now()) : 0;
    let ms = show + (bot ? this.botMs : this.isOnline(room.code, pid) ? Math.min(this.actionMs, def.seconds * 1000) : this.offlineActionMs);
    // Đợt 9: đánh Boss cùng lúc — người thật dùng chung 1 hạn (không reset mỗi khi có người gửi đội).
    const it = g.interrupt;
    if (it?.kind === 'bossRaid' && !bot && this.isOnline(room.code, pid)) {
      const key = `${it.bossInstanceId}:${g.turnSerial}`;
      const prevDl = this.raidDeadline.get(room.code);
      if (prevDl?.key === key) ms = Math.max(0, prevDl.at - Date.now());
      else this.raidDeadline.set(room.code, { key, at: Date.now() + ms });
    }
    g.deadline = Date.now() + ms;
    const version = g.version;
    const t = setTimeout(() => this.onTimeout(room.code, version), ms);
    t.unref?.();
    this.timers.set(room.code, t);
  }

  private onTimeout(code: string, version: number) {
    const room = this.rooms.get(code);
    const g = room?.game;
    if (!room || !g || g.version !== version || room.status !== 'playing') return;
    const def = this.timeoutTarget(room, g);
    if (!def) return;
    try {
      room.game = this.runAuto(room, g, def);
      // Đợt 9: hết hạn chung của đợt đánh Boss -> tự xếp đội cho mọi người còn lại cùng lúc.
      for (let guard = 0; guard < 10 && room.game.interrupt?.kind === 'bossRaid'; guard++) {
        const next = this.timeoutTarget(room, room.game);
        if (!next || this.isBot(room, next.playerId)) break;
        room.game = this.runAuto(room, room.game, next);
      }
    } catch (e) {
      // Không để lỗi trong timer làm sập server: ghi log và hẹn lại.
      console.error(`[zomj] Lỗi hành động mặc định phòng ${code}:`, e instanceof Error ? e.message : e);
      return;
    }
    this.afterGameChange(room);
  }

  /**
   * Ai sẽ bị xử lý mặc định khi hết giờ. Đợt 9: trong đợt đánh Boss cùng lúc, bot/người offline được xử lý trước
   * (nhịp bot, không bắt người thật chờ); người thật dùng chung 1 hạn.
   */
  private timeoutTarget(room: RoomRecord, g: GameState): { playerId: string; action: GameAction; seconds: number } | null {
    const def = defaultTurnAction(g);
    if (!def || g.interrupt?.kind !== 'bossRaid') return def;
    const autoId = awaiting(g).find((id) => this.isBot(room, id) || !this.isOnline(room.code, id));
    return autoId ? { ...bossRaidDefault(g, autoId), seconds: def.seconds } : def;
  }

  /** Bot và người đang offline dùng chính sách bot; bị engine từ chối thì dùng hành động mặc định. */
  private runAuto(room: RoomRecord, g: GameState, def: { playerId: string; action: GameAction }): GameState {
    const bot = this.isBot(room, def.playerId);
    if (bot || !this.isOnline(room.code, def.playerId)) {
      try {
        return applyAction(g, def.playerId, botAction(g, def.playerId, def.action, { away: !bot }));
      } catch {
        /* rơi về hành động mặc định */
      }
    }
    return applyAction(g, def.playerId, def.action);
  }

  // ---------- kết nối ----------

  connect(code: string, playerId: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    const m = this.online.get(code) ?? new Map<string, number>();
    this.online.set(code, m);
    m.set(playerId, (m.get(playerId) ?? 0) + 1);
    const seat = room.seats.find((s) => s.playerId === playerId);
    if (seat) seat.disconnectedAt = null;
    this.clearLobbyTimer(code, playerId);
    this.clearForfeit(code, playerId);
    // Người đang lượt quay lại: cấp lại thời hạn đầy đủ.
    if (room.game && room.status === 'playing') this.scheduleTimeout(room);
    this.changed(room);
  }

  disconnect(code: string, playerId: string) {
    const room = this.rooms.get(code);
    const m = this.online.get(code);
    if (!room || !m) return;
    const n = (m.get(playerId) ?? 1) - 1;
    if (n > 0) {
      m.set(playerId, n);
      return;
    }
    m.delete(playerId);
    const seat = room.seats.find((s) => s.playerId === playerId);
    if (!seat) return;
    seat.disconnectedAt = Date.now();
    if (room.hostId === playerId) this.transferHost(room);
    if (room.status === 'lobby') this.scheduleLobbyRemoval(room, playerId);
    if (room.game && room.status === 'playing') {
      this.scheduleTimeout(room);
      this.scheduleForfeit(room, playerId);
    }
    this.changed(room);
  }

  isOnline(code: string, playerId: string) {
    if (this.rooms.get(code)?.seats.some((s) => s.playerId === playerId && s.bot)) return true;
    return (this.online.get(code)?.get(playerId) ?? 0) > 0;
  }

  /**
   * Chat trong phòng (lobby/chọn nhân vật/trong trận/kết thúc). Không ảnh hưởng luật hay version trận.
   * Bot không chat. Giới hạn: CHAT_BURST tin / CHAT_WINDOW_MS và cách nhau tối thiểu CHAT_GAP_MS.
   */
  chat(code: string, playerId: string, raw: string) {
    const room = this.getRoom(code);
    const seat = this.seat(room, playerId);
    if (seat.bot) throw new RoomError('BAD_REQUEST', 'Bot không chat');
    const text = sanitizeChat(raw);
    if (!text) throw new RoomError('BAD_CHAT', 'Tin nhắn trống');
    const key = `${code}:${playerId}`;
    const now = Date.now();
    const times = (this.chatTimes.get(key) ?? []).filter((t) => now - t < CHAT_WINDOW_MS);
    if (times.length >= CHAT_BURST || (times.length && now - times[times.length - 1] < CHAT_GAP_MS)) throw new RoomError('RATE_LIMIT', 'Gửi tin nhắn quá nhanh, đợi một chút');
    times.push(now);
    this.chatTimes.set(key, times);
    const chat = (room.chat ??= []);
    chat.push({ id: newId('m'), playerId, name: seat.name, text, at: now });
    if (chat.length > CHAT_HISTORY) chat.splice(0, chat.length - CHAT_HISTORY);
    this.changed(room);
  }

  view(code: string, viewerId: string): RoomView {
    const room = this.getRoom(code);
    const onlineIds = new Set(this.online.get(code)?.keys() ?? []);
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      settings: room.settings,
      seats: room.seats.map((s) => ({ playerId: s.playerId, name: s.name, seat: s.seat, ready: s.ready, online: s.bot ? true : onlineIds.has(s.playerId), isHost: s.playerId === room.hostId, ...(s.bot ? { isBot: true } : {}), ...(room.pick?.chosen[s.playerId] ? { characterId: room.pick.chosen[s.playerId] } : {}) })),
      game: room.game ? toGameView(room.game, viewerId, onlineIds) : null,
      chat: room.chat ?? [],
      pick: room.status === 'picking' && room.pick ? { deadline: room.pick.deadline, taken: Object.fromEntries(Object.entries(room.pick.chosen).map(([p, c]) => [c, p])), mine: room.pick.chosen[viewerId] ?? null } : null,
    };
  }

  /**
   * Người vừa vào phòng qua HTTP (chưa mở WebSocket): coi như đang mất kết nối để ghế
   * trong lobby tự được dọn nếu họ không bao giờ kết nối.
   */
  markPending(code: string, playerId: string) {
    const room = this.rooms.get(code);
    const seat = room?.seats.find((s) => s.playerId === playerId);
    if (!room || !seat || this.isOnline(code, playerId)) return;
    seat.disconnectedAt = Date.now();
    if (room.status === 'lobby') this.scheduleLobbyRemoval(room, playerId);
  }

  /**
   * Nạp lại phòng sau khi tiến trình bị dừng tạm (Durable Object ngủ đông/bị dời):
   * khác `restore` ở chỗ giữ nguyên hạn chọn nhân vật và đếm lại kết nối còn sống.
   */
  rehydrate(room: RoomRecord, online: Map<string, number>) {
    upgradeGame(room.game);
    this.rooms.set(room.code, room);
    this.online.set(room.code, new Map(online));
    const now = Date.now();
    for (const s of room.seats) {
      if (s.bot) continue;
      if (online.get(s.playerId)) s.disconnectedAt = null;
      else {
        s.disconnectedAt ??= now;
        if (room.status === 'lobby') this.scheduleLobbyRemoval(room, s.playerId, Math.max(0, s.disconnectedAt + this.opts.lobbyGraceMs - now));
        if (room.status === 'playing') this.scheduleForfeit(room, s.playerId, Math.max(0, s.disconnectedAt + this.forfeitMs - now));
      }
    }
    if (room.status === 'picking') this.schedulePick(room);
    else this.scheduleTimeout(room);
  }

  /** Thời điểm sớm nhất phòng cần được xử lý (hết giờ lượt, hết giờ chọn, dọn ghế lobby); null nếu không có. */
  nextWake(code: string): number | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    const times: number[] = [];
    if (room.status === 'playing' && room.game?.deadline) times.push(room.game.deadline);
    if (room.status === 'playing' && room.game)
      for (const s of room.seats) if (!s.bot && s.disconnectedAt !== null && room.game.turnOrder.includes(s.playerId) && !this.isOnline(code, s.playerId)) times.push(s.disconnectedAt + this.forfeitMs);
    if (room.status === 'picking' && room.pick?.deadline) times.push(room.pick.deadline);
    if (room.status === 'lobby')
      for (const s of room.seats) if (!s.bot && s.disconnectedAt !== null && !this.isOnline(code, s.playerId)) times.push(s.disconnectedAt + this.opts.lobbyGraceMs);
    return times.length ? Math.min(...times) : null;
  }

  /** Dự phòng cho timer bị mất (alarm của Durable Object): chạy mọi việc đã đến hạn. */
  tick(code: string, now = Date.now()) {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.status === 'picking' && room.pick?.deadline && now >= room.pick.deadline) return this.finalizePick(room);
    if (room.status === 'playing' && room.game)
      for (const s of [...room.seats])
        if (!s.bot && s.disconnectedAt !== null && room.game?.turnOrder.includes(s.playerId) && !this.isOnline(code, s.playerId) && now >= s.disconnectedAt + this.forfeitMs) this.forfeit(room, s.playerId, 'disconnect');
    if (room.status === 'playing' && room.game?.deadline && now >= room.game.deadline) return this.onTimeout(code, room.game.version);
    if (room.status === 'lobby')
      for (const s of [...room.seats])
        if (!s.bot && s.disconnectedAt !== null && !this.isOnline(code, s.playerId) && now >= s.disconnectedAt + this.opts.lobbyGraceMs) {
          if (!this.rooms.has(code)) return;
          this.removeSeat(room, s.playerId);
        }
  }

  dispose() {
    for (const t of [...this.timers.values(), ...this.lobbyTimers.values(), ...this.pickTimers.values(), ...this.forfeitTimers.values()]) clearTimeout(t);
    this.forfeitTimers.clear();
    this.pickTimers.clear();
    this.timers.clear();
    this.lobbyTimers.clear();
  }

  // ---------- helpers ----------

  getRoom(code: string): RoomRecord {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) throw new RoomError('NO_ROOM', 'Không tìm thấy phòng');
    return room;
  }

  /** Chỉ dùng cho test/debug. */
  getGame(code: string): GameState | null {
    return this.getRoom(code).game;
  }

  private requireName(raw: string) {
    const name = sanitizeName(raw);
    if (!name) throw new RoomError('BAD_NAME', 'Tên không hợp lệ (1–20 ký tự)');
    return name;
  }

  private requireHost(room: RoomRecord, playerId: string) {
    this.seat(room, playerId);
    if (room.hostId !== playerId) throw new RoomError('NOT_HOST', 'Chỉ chủ phòng được làm việc này');
  }

  private seat(room: RoomRecord, playerId: string): SeatRecord {
    const s = room.seats.find((x) => x.playerId === playerId);
    if (!s) throw new RoomError('NOT_MEMBER', 'Bạn không ở trong phòng này');
    return s;
  }

  private addSeat(room: RoomRecord, name: string): SessionInfo {
    const used = new Set(room.seats.map((s) => s.seat));
    let seat = 0;
    while (used.has(seat)) seat++;
    const playerId = newId('p');
    const token = newToken();
    room.seats.push({ playerId, name, seat, ready: false, tokenHash: hashToken(token), disconnectedAt: null });
    room.seats.sort((a, b) => a.seat - b.seat);
    return { code: room.code, playerId, token };
  }

  private removeSeat(room: RoomRecord, playerId: string) {
    room.seats = room.seats.filter((s) => s.playerId !== playerId);
    this.clearLobbyTimer(room.code, playerId);
    this.chatTimes.delete(`${room.code}:${playerId}`);
    this.online.get(room.code)?.delete(playerId);
    if (room.seats.every((x) => x.bot)) {
      this.rooms.delete(room.code);
      this.lastMarks.delete(room.code);
      this.paceUntil.delete(room.code);
      try {
        this.opts.store?.delete(room.code);
      } catch (e) {
        console.error('[zomj] Không xóa được snapshot phòng', room.code, (e as Error).message);
      }
      return;
    }
    if (room.hostId === playerId) this.transferHost(room, true);
    this.changed(room);
  }

  /** Chuyển chủ phòng cho người online kế tiếp theo seat. */
  private transferHost(room: RoomRecord, force = false) {
    const humans = room.seats.filter((s) => !s.bot);
    const next = humans.find((s) => s.playerId !== room.hostId && this.isOnline(room.code, s.playerId)) ?? (force ? humans.find((s) => s.playerId !== room.hostId) ?? humans[0] : undefined);
    if (next) room.hostId = next.playerId;
  }

  private scheduleLobbyRemoval(room: RoomRecord, playerId: string, ms = this.opts.lobbyGraceMs) {
    this.clearLobbyTimer(room.code, playerId);
    const key = `${room.code}:${playerId}`;
    const t = setTimeout(() => {
      this.lobbyTimers.delete(key);
      const r = this.rooms.get(room.code);
      if (r && r.status === 'lobby' && !this.isOnline(r.code, playerId) && r.seats.some((s) => s.playerId === playerId)) this.removeSeat(r, playerId);
    }, ms);
    t.unref?.();
    this.lobbyTimers.set(key, t);
  }

  private clearLobbyTimer(code: string, playerId: string) {
    const key = `${code}:${playerId}`;
    const t = this.lobbyTimers.get(key);
    if (t) clearTimeout(t);
    this.lobbyTimers.delete(key);
  }

  private persist(room: RoomRecord) {
    // Lỗi lưu snapshot (đĩa đầy/DB khóa) không được làm sập server giữa trận; trạng thái vẫn nằm trong bộ nhớ.
    try {
      this.opts.store?.save(room);
    } catch (e) {
      console.error('[zomj] Không lưu được snapshot phòng', room.code, (e as Error).message);
    }
  }

  private changed(room: RoomRecord) {
    this.persist(room);
    this.opts.onChange(room.code);
  }
}

const CHAT_WINDOW_MS = 10_000;
const CHAT_BURST = 5;
const CHAT_GAP_MS = 700;

/**
 * CHỈ DÙNG CHO E2E: `E2E_START_KEYS=key1,key2,key3` gán effectKey cho 3 thẻ xuất chiến khởi đầu của mọi người chơi
 * (để kiểm UI kỹ năng M4 một cách tất định). Không đặt biến này khi chạy thật.
 */
function applyE2EStartKeys(game: GameState) {
  const env = typeof process !== 'undefined' ? process.env : undefined;
  const keys = (env?.E2E_START_KEYS ?? '').split(',').map((k: string) => k.trim()).filter(Boolean);
  if (!keys.length) return;
  for (const p of game.players)
    p.cards.filter((c) => c.assignment.kind === 'active').forEach((c, i) => {
      const d = CARD_DEFINITIONS.find((x) => x.effectKey === keys[i % keys.length]);
      if (d) c.definitionId = d.id;
    });
}
