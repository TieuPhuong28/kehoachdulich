// Lịch trình xếp theo giờ; điểm chưa có giờ đi liền sau điểm đứng trước nó.
import { describe, expect, it } from 'vitest';
import { timeOrder } from '../src/lib/timeOrder';

const s = (name: string, order: number, time?: string) => ({ name, order, time });
const names = (list: { name: string }[]) => list.map((x) => x.name).join(' ');

describe('timeOrder', () => {
  it('xếp điểm có giờ theo giờ', () => {
    expect(names(timeOrder([s('B', 0, '14:00'), s('A', 1, '08:00'), s('C', 2, '19:30')]))).toBe('A B C');
  });

  it('điểm chưa có giờ đi theo điểm đứng trước nó', () => {
    // A 14h, x (ăn vặt gần A), B 8h → B lên đầu, x vẫn đi sau A
    expect(names(timeOrder([s('A', 0, '14:00'), s('x', 1), s('B', 2, '08:00')]))).toBe('B A x');
  });

  it('điểm chưa có giờ ở đầu ngày vẫn ở đầu', () => {
    expect(names(timeOrder([s('x', 0), s('B', 1, '10:00'), s('A', 2, '07:00')]))).toBe('x A B');
  });

  it('cùng giờ thì giữ thứ tự cũ; không có giờ nào thì giữ nguyên', () => {
    expect(names(timeOrder([s('A', 0, '09:00'), s('B', 1, '09:00')]))).toBe('A B');
    expect(names(timeOrder([s('y', 1), s('x', 0)]))).toBe('x y');
  });
});
