// Ẩn / hiện bản đồ ở tab Lịch trình. Nhớ trên máy này (localStorage), dùng chung mọi chuyến đi.
import { useSyncExternalStore } from 'react';

const KEY = 'map-hidden';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

let hiddenNow = read();

export function setMapHidden(hidden: boolean) {
  hiddenNow = hidden;
  try {
    if (hidden) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* trình duyệt không cho lưu: vẫn đổi trong lần mở này */
  }
  listeners.forEach((l) => l());
}

export function useMapHidden(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => hiddenNow,
  );
}
