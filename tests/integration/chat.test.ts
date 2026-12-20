import { afterEach, describe, expect, it } from 'vitest';
import { CHAT_HISTORY, CHAT_MAX_LEN, sanitizeChat } from '@zomj/game-core';
import { setupRoom, sleep, startServer } from './helpers';

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const c of cleanup.reverse()) await c();
  cleanup = [];
});

describe('Chat trong phòng', () => {
  it('sanitizeChat: bỏ ký tự điều khiển, gộp khoảng trắng, cắt độ dài', () => {
    expect(sanitizeChat('  a\u0000b\n\n c\u202e ')).toBe('a b c');
    expect(sanitizeChat('x'.repeat(500))).toHaveLength(CHAT_MAX_LEN);
    expect(sanitizeChat(42)).toBe('');
  });

  it('gửi tới mọi người cùng phòng, có tên người gửi; HTML giữ nguyên dạng chữ; chặn trống/quá dài/spam; giữ tối đa CHAT_HISTORY tin', async () => {
    const s = await startServer();
    cleanup.push(() => s.app.close());
    const { clients, host } = await setupRoom(s.url, 2);
    cleanup.push(() => clients.forEach((c) => c.close()));
    const guest = clients[1];

    expect((await host.emit('room:chat', { text: '<img src=x onerror=alert(1)> chào' })).ok).toBe(true);
    const v = await guest.waitFor((x) => x.chat.length === 1);
    expect(v.chat[0]).toMatchObject({ playerId: host.session!.playerId, name: 'Chủ phòng', text: '<img src=x onerror=alert(1)> chào' });

    expect((await guest.emit('room:chat', { text: '   ' })).ok).toBe(false);
    expect((await guest.emit('room:chat', { text: 'x'.repeat(1001) })).ok).toBe(false);
    expect((await guest.emit('room:chat', {})).ok).toBe(false);

    // Spam: tin thứ hai gửi ngay lập tức bị chặn.
    expect((await guest.emit('room:chat', { text: 'một' })).ok).toBe(true);
    const spam = await guest.emit('room:chat', { text: 'hai' });
    expect(spam.ok).toBe(false);
    expect(!spam.ok && spam.code).toBe('RATE_LIMIT');

    // Không phải thành viên thì không chat được.
    const outsider = new (await import('./helpers')).TestClient(s.url);
    cleanup.push(() => outsider.close());
    await outsider.connected();
    expect((await outsider.emit('room:chat', { text: 'lạ' })).ok).toBe(false);

    // Lịch sử giới hạn (dùng RoomManager trực tiếp, bỏ qua giới hạn tốc độ bằng cách xen kẽ thời gian giả).
    const rooms = s.app.rooms;
    const room = rooms.getRoom(host.session!.code);
    for (let i = 0; i < CHAT_HISTORY + 10; i++) room.chat!.push({ id: `t${i}`, playerId: host.session!.playerId, name: 'Chủ phòng', text: `#${i}`, at: i });
    await sleep(800);
    expect((await host.emit('room:chat', { text: 'cuối' })).ok).toBe(true);
    const last = await guest.waitFor((x) => x.chat.at(-1)?.text === 'cuối');
    expect(last.chat).toHaveLength(CHAT_HISTORY);
  });

  it('bot không chat; chat trong trận không đổi version game', async () => {
    const s = await startServer();
    cleanup.push(() => s.app.close());
    const { clients, host } = await setupRoom(s.url, 2);
    cleanup.push(() => clients.forEach((c) => c.close()));
    await host.must('room:settings', { maxPlayers: 3 });
    await host.must('room:addBot', {});
    const withBot = await host.waitFor((v) => v.seats.some((x) => x.isBot));
    const botId = withBot.seats.find((x) => x.isBot)!.playerId;
    expect(() => s.app.rooms.chat(host.session!.code, botId, 'bíp')).toThrow();

    await clients[1].must('room:ready', { ready: true });
    await host.waitFor((v) => v.seats.every((x) => x.ready || x.isHost));
    await host.must('room:start', {});
    const g = await host.waitFor((v) => v.status === 'playing' && !!v.game);
    const version = g.game!.version;
    await host.must('room:chat', { text: 'chúc may mắn' });
    const after = await clients[1].waitFor((v) => v.chat.some((m) => m.text === 'chúc may mắn'));
    expect(after.game!.version).toBe(version);
  });
});
