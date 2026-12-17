import { useState } from 'react';
import type { Trip } from '../data/db';
import { exportData } from '../lib/backup';

/** Bảng "Gửi chuyến đi": nói rõ gửi gì trước khi mở bảng Chia sẻ / tải file. */
export default function ShareSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  // Giống điều kiện trong exportData: có gửi được file qua bảng Chia sẻ không
  const [canShare] = useState(() => {
    try {
      return !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] });
    } catch {
      return false;
    }
  });

  async function send() {
    setBusy(true);
    try {
      await exportData(trip.id);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" role="dialog" aria-label="Gửi chuyến đi" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <b className="center big">Gửi "{trip.name}"</b>
        <p className="small muted share-what">
          App sẽ tạo <b>một file</b> chứa toàn bộ chuyến đi này: lịch trình, Muốn làm, đặt chỗ (cả mã và ảnh vé), đồ mang và chi phí.
        </p>
        <ol className="share-steps small">
          <li>{canShare ? 'Chọn Zalo, AirDrop… để gửi cho người thân.' : 'File được tải về máy, rồi bạn gửi file đó qua Zalo, email…'}</li>
          <li>Người nhận mở app, bấm <b>Nhập file</b> ở màn hình Chuyến đi.</li>
        </ol>
        <p className="small muted">Cũng dùng được để sao lưu riêng chuyến này.</p>
        <div className="row">
          <button className="btn" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn primary" onClick={send} disabled={busy}>
            {busy ? '…' : canShare ? 'Gửi file' : 'Tải file về'}
          </button>
        </div>
      </div>
    </div>
  );
}
