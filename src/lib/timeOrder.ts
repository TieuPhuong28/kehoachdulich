// Xếp các điểm trong một ngày theo giờ.

/**
 * Thứ tự hiện trong một ngày: điểm có giờ xếp theo giờ; điểm chưa có giờ đi liền sau
 * điểm đứng trước nó (theo order), điểm chưa có giờ ở đầu ngày thì vẫn ở đầu.
 */
export function timeOrder<T extends { order: number; time?: string }>(list: T[]): T[] {
  const byOrder = [...list].sort((a, b) => a.order - b.order);
  const head: T[] = [];
  const blocks: T[][] = [];
  for (const s of byOrder) {
    if (s.time) blocks.push([s]);
    else (blocks.length ? blocks[blocks.length - 1] : head).push(s);
  }
  // sort của JS giữ nguyên thứ tự khi bằng giờ
  blocks.sort((a, b) => a[0].time!.localeCompare(b[0].time!));
  return [...head, ...blocks.flat()];
}
