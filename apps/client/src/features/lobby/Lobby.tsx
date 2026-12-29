import { REGIONS, RULES, elementsOfRegion, targetVPFor, type RoomView } from '@zomj/game-core';
import type { GameClient } from '../../net/useGameClient';
import { CodexButton } from '../codex/Codex';
import { sceneStyle } from '../../assets/registry';
import { SEAT_COLORS } from '@zomj/game-core';

export function Lobby({ client, room, myId }: { client: GameClient; room: RoomView; myId: string }) {
  const me = room.seats.find((s) => s.playerId === myId);
  const isHost = room.hostId === myId;
  const s = room.settings;
  const allReady = room.seats.every((x) => x.ready || x.isHost);
  const canStart = isHost && room.seats.length >= RULES.players.min && allReady;
  const link = `${location.origin}/?room=${room.code}`;
  const manual = s.manualRegionIds;

  const setManual = (i: number, id: string) => {
    const next = (manual ?? REGIONS.slice(0, 4).map((r) => r.id)).slice();
    next[i] = id;
    void client.updateSettings({ manualRegionIds: next });
  };

  return (
    <main className="lobby scene-bg" style={sceneStyle('lobby')}>
      <section className="panel lobby-main">
        <header className="lobby-head">
          <div>
            <h1 className="title small">Phòng chờ</h1>
            <div className="room-code" aria-label={`Mã phòng ${room.code}`}>
              {room.code}
            </div>
          </div>
          <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(link)} title={link}>
            Sao chép link mời
          </button>
        </header>

        <ul className="seat-list">
          {Array.from({ length: s.maxPlayers }, (_, i) => {
            const seat = room.seats.find((x) => x.seat === i);
            return (
              <li key={i} className={`seat ${seat ? '' : 'empty'}`}>
                <span className="seat-dot" style={{ background: SEAT_COLORS[i] }} aria-hidden />
                {seat ? (
                  <>
                    <span className="seat-name">
                      {seat.name}
                      {seat.playerId === myId && <em> (bạn)</em>}
                    </span>
                    {seat.isBot && <span className="tag">Bot</span>}
                    {seat.isBot && isHost && (
                      <button className="btn ghost" aria-label={`Xóa ${seat.name}`} onClick={() => client.removeBot(seat.playerId)}>
                        Xóa
                      </button>
                    )}
                    {seat.isHost && <span className="tag gold">Chủ phòng</span>}
                    {!seat.online && <span className="tag warn">Mất kết nối</span>}
                    {!seat.isHost && !seat.isBot && <span className={`tag ${seat.ready ? 'ok' : ''}`}>{seat.ready ? 'Sẵn sàng' : 'Chưa sẵn sàng'}</span>}
                  </>
                ) : (
                  <span className="seat-name muted">Ghế trống</span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="lobby-actions">
          {!isHost && me && (
            <button className={`btn ${me.ready ? '' : 'primary'}`} onClick={() => client.setReady(!me.ready)}>
              {me.ready ? 'Hủy sẵn sàng' : 'Sẵn sàng'}
            </button>
          )}
          {isHost && (
            <button className="btn primary" disabled={!canStart} onClick={client.start}>
              Bắt đầu trận
            </button>
          )}
          {isHost && s.maxPlayers > room.seats.length && (
            <button className="btn" onClick={client.addBot}>
              Thêm bot
            </button>
          )}
          <CodexButton className="btn ghost" />
          <button className="btn ghost" onClick={client.leaveRoom}>
            Rời phòng
          </button>
        </div>
        {isHost && !canStart && <p className="hint">Cần ít nhất {RULES.players.min} người và tất cả đã sẵn sàng.</p>}
      </section>

      <section className="panel lobby-settings" aria-label="Luật phòng">
        <h2>Luật phòng</h2>
        <fieldset disabled={!isHost}>
          <label className="field">
            <span>Số người tối đa</span>
            <select value={s.maxPlayers} onChange={(e) => client.updateSettings({ maxPlayers: Number(e.target.value) })}>
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n} disabled={n < room.seats.length}>
                  {n} người
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Chế độ</span>
            <select value={s.mode} onChange={(e) => client.updateSettings({ mode: e.target.value as 'casual' | 'challenge' })}>
              <option value="casual">Giải trí</option>
              <option value="challenge">Tranh bá</option>
            </select>
          </label>
          <p className="hint">
            {s.mode === 'casual' ? `Từ chối thách đấu: trả ${RULES.combat.declineFee} linh thạch cho người thách.` : `Không được từ chối thách đấu; rút lui: trả ${RULES.combat.retreatFee} linh thạch.`}
          </p>
          <label className="check">
            <input type="checkbox" checked={false} disabled onChange={(e) => client.updateSettings({ restEnabled: e.target.checked })} />
            <span>Trạng thái nghỉ sau khi thua giao tranh</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!manual} onChange={(e) => client.updateSettings({ manualRegionIds: e.target.checked ? REGIONS.slice(0, 4).map((r) => r.id) : null })} />
            <span>Tự chọn 4 vùng (mặc định ngẫu nhiên)</span>
          </label>
          {manual && (
            <div className="region-picks">
              {manual.map((id, i) => (
                <select key={i} value={id} aria-label={`Vùng ${i + 1}`} onChange={(e) => setManual(i, e.target.value)}>
                  {REGIONS.map((r) => (
                    <option key={r.id} value={r.id} disabled={r.id !== id && manual.includes(r.id)}>
                      {r.icon} {r.name} ({elementsOfRegion(r).join(', ')})
                    </option>
                  ))}
                </select>
              ))}
            </div>
          )}
        </fieldset>
        {!isHost && <p className="hint">Chỉ chủ phòng chỉnh được luật.</p>}
        <p className="hint">
          {RULES.board.tileCount} ô · {RULES.gameEnd.maxTableRounds} vòng · thắng sớm khi đạt {targetVPFor(s.maxPlayers)} VP cuối vòng ({RULES.gameEnd.smallTable.targetVP} VP nếu ≤{RULES.gameEnd.smallTable.maxPlayers} người)
        </p>
      </section>
    </main>
  );
}
