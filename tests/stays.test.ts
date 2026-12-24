// Nơi ở từng đêm: mặc định là điểm chính, đêm đặt riêng thì dùng chỗ đó.
import { describe, expect, it } from 'vitest';
import { allStays, basesOfDay, dayBases, nearOfDay, nightCount, stayOf } from '../src/lib/stays';

const main = { name: 'Điểm chính', lat: 10, lng: 100 };
const a = { name: 'Homestay A', lat: 11, lng: 101 };
const b = { name: 'Homestay B', lat: 12, lng: 102 };

describe('nơi ở từng đêm', () => {
  it('3 ngày có 2 đêm; đêm không đặt thì lấy điểm chính', () => {
    const trip = { place: main, stays: { 1: a } };
    expect(nightCount(3)).toBe(2);
    expect(stayOf(trip, 0, 3)).toBe(main);
    expect(stayOf(trip, 1, 3)).toBe(a);
    expect(stayOf(trip, 2, 3)).toBeUndefined();
  });

  it('ngày giữa: sáng đi từ nơi ở đêm trước, tối về nơi ở đêm nay', () => {
    const trip = { stays: { 0: a, 1: b } };
    expect(dayBases(trip, 0, 3)).toEqual({ start: undefined, end: a });
    expect(dayBases(trip, 1, 3)).toEqual({ start: a, end: b });
    expect(dayBases(trip, 2, 3)).toEqual({ start: b, end: undefined });
    expect(nearOfDay(trip, 2, 3)).toBe(b);
  });

  it('bỏ trùng khi sáng đi và tối về cùng chỗ', () => {
    const trip = { place: main };
    expect(basesOfDay(trip, 1, 3)).toEqual([main]);
    expect(allStays({ stays: { 0: a, 1: a, 2: b } }, 4)).toEqual([a, b]);
    expect(allStays({ place: main }, 1)).toEqual([main]);
  });
});
