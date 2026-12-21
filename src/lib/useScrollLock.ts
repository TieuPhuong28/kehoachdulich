import { useEffect } from 'react';

/**
 * Giữ yên trang phía sau khi đang mở bảng trượt từ dưới lên.
 * Chỉ `overflow: hidden` thì Safari trên iPhone vẫn cuộn trang sau,
 * nên ghim body lại đúng chỗ đang xem rồi trả về vị trí cũ khi đóng.
 */
export function useScrollLock() {
  useEffect(() => {
    const y = window.scrollY;
    const s = document.body.style;
    const prev = { position: s.position, top: s.top, left: s.left, right: s.right, overflow: s.overflow };
    s.position = 'fixed';
    s.top = `-${y}px`;
    s.left = '0';
    s.right = '0';
    s.overflow = 'hidden';
    return () => {
      Object.assign(s, prev);
      window.scrollTo(0, y);
    };
  }, []);
}
