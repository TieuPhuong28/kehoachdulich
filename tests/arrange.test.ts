// Xếp Muốn làm vào ngày: chọn mục, đề bài cho AI, đọc câu trả lời.
import { describe, expect, it } from 'vitest';
import type { Stop, Wish } from '../src/data/db';
import { arrangeCandidates, arrangePrompt, nearestStop, readPicks } from '../src/lib/arrange';

const stop = (id: string, day: number, lat: number, lng: number, order = 0): Stop => ({ id, tripId: 't', day, order, name: id, lat, lng }) as Stop;
const wish = (id: string, extra: Partial<Wish> = {}): Wish => ({ id, tripId: 't', kind: 'place', name: id, order: 0, done: false, ...extra }) as Wish;

// Đà Lạt: chợ ở trung tâm; Langbiang ở phía bắc ~12 km
const stops = [stop('Chợ Đà Lạt', 0, 11.943, 108.437), stop('Langbiang', 1, 12.047, 108.44)];

describe('xếp Muốn làm vào ngày', () => {
  it('chỉ xếp mục chưa làm, có vị trí, chưa thành điểm', () => {
    const ws = [
      wish('Hồ Xuân Hương', { lat: 11.941, lng: 108.441 }),
      wish('Bánh căn', { kind: 'food' }),
      wish('Đã đi', { lat: 1, lng: 1, done: true }),
      wish('Đã xếp', { lat: 11.94, lng: 108.44 }),
    ];
    const { todo, noPlace } = arrangeCandidates(ws, [...stops, { ...stop('x', 0, 0, 0), wishId: 'Đã xếp' }]);
    expect(todo.map((w) => w.id)).toEqual(['Hồ Xuân Hương']);
    expect(noPlace.map((w) => w.id)).toEqual(['Bánh căn']);
  });

  it('đo điểm gần nhất theo ngày', () => {
    const w = wish('Hồ Xuân Hương', { lat: 11.941, lng: 108.441 });
    expect(nearestStop(w, stops, 0)!.km).toBeLessThan(1);
    expect(nearestStop(w, stops, 1)!.km).toBeGreaterThan(10);
    expect(nearestStop(w, stops)!.stop.id).toBe('Chợ Đà Lạt');
  });

  it('đề bài có mã W, khoảng cách và ngày trống', () => {
    const todo = [wish('Hồ Xuân Hương', { lat: 11.941, lng: 108.441 }), wish('Quảng trường', { lat: 11.939, lng: 108.445, day: 0 })];
    const p = arrangePrompt({ tripText: 'Chuyến đi: Đà Lạt', dayLabels: ['T2', 'T3', 'T4'], stops, todo });
    expect(p).toContain('W1. Hồ Xuân Hương');
    expect(p).toContain('Ngày 1: 4');
    expect(p).toContain('gần Chợ Đà Lạt');
    expect(p).toContain('Ngày 3 (T4): CHƯA CÓ ĐIỂM');
    expect(p).toContain('Gần các mục khác: W2');
    expect(p).toContain('đang định làm vào Ngày 1');
  });

  it('đọc câu trả lời: bỏ mã lạ, ngày ngoài chuyến; mục bị quên thì để sau', () => {
    const todo = [wish('A', { lat: 11.941, lng: 108.441 }), wish('B', { lat: 12.04, lng: 108.44 }), wish('C', { lat: 11.9, lng: 108.4 })];
    const picks = readPicks(
      [
        { id: 'w1', day: 1, why: 'Gần chợ' },
        { id: 'W2', day: 9, why: '?' },
        { id: 'W9', day: 1 },
      ],
      todo,
      stops,
      2,
    );
    expect(picks[0]).toMatchObject({ day: 0, why: 'Gần chợ' });
    expect(picks[0].after?.stop.id).toBe('Chợ Đà Lạt');
    expect(picks[1].day).toBeUndefined();
    expect(picks[2].day).toBeUndefined();
    expect(picks[2].why).toBe('AI chưa xếp mục này.');
  });
});

describe('nơi ở trong xếp ngày', () => {
  it('ngày trống nhưng có nơi ở: đo khoảng cách tới nơi ở', () => {
    const w = wish('Thác', { lat: 11.901, lng: 108.449 });
    const lodging = [{}, {}, { end: { name: 'Homestay Cầu Đất', lat: 11.9, lng: 108.45 } }];
    const p = arrangePrompt({ tripText: 'x', dayLabels: ['a', 'b', 'c'], stops, todo: [w], lodging });
    expect(p).toMatch(/Ngày 3: 15\d m \(gần nơi ở Homestay Cầu Đất\)/);
    expect(p).toContain('tối ngủ ở Homestay Cầu Đất');
  });
});
