import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID } from '@zomj/game-core';
import { eventTone } from '../../apps/client/src/audio/eventTone';

const game = (vps: [number, number, number], ownsLand = false) =>
  ({ myId: 'me', players: ['me', 'b', 'c'].map((id, i) => ({ id, totalVP: vps[i] })), territories: ownsLand ? [{ ownerId: 'me' }] : [] }) as unknown as Parameters<typeof eventTone>[2];

describe('Đợt 28: âm thanh sự kiện theo lợi/hại với người đang xem', () => {
  const g = game([5, 3, 9]);
  it('tự rút: lá có lợi, lá bất lợi, lá bình thường', () => {
    expect(['EVT01', 'EVT13', 'EVT28'].map((e) => eventTone(e, 'me', g))).toEqual(['good', 'good', 'good']);
    expect(['EVT08', 'EVT09', 'EVT30'].map((e) => eventTone(e, 'me', g))).toEqual(['bad', 'bad', 'bad']);
    expect(['EVT14', 'EVT18', 'EVT20', 'EVT22', 'EVT31'].map((e) => eventTone(e, 'me', g))).toEqual(Array(5).fill('plain'));
  });
  it('người khác rút lá riêng của họ thì bình thường; lá toàn bàn xét theo mình', () => {
    expect(['EVT01', 'EVT08', 'EVT13'].map((e) => eventTone(e, 'b', g))).toEqual(['plain', 'plain', 'plain']);
    expect(eventTone('EVT21', 'b', g)).toBe('good');
    expect([eventTone('EVT19', 'b', g), eventTone('EVT19', 'b', game([5, 3, 9], true))]).toEqual(['plain', 'bad']);
    expect([[1, 3, 9], [9, 3, 1], [5, 3, 9], [4, 4, 4]].map((v) => eventTone('EVT25', 'b', game(v as [number, number, number])))).toEqual(['good', 'bad', 'plain', 'plain']);
  });
  it('mọi lá trong bộ bài đều có kết quả', () => {
    for (const id of EVENT_BY_ID.keys()) expect(['good', 'bad', 'plain']).toContain(eventTone(id, 'me', g));
  });
});
