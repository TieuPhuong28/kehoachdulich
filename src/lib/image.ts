// Nén ảnh (ảnh vé, ảnh chụp màn hình) trước khi lưu vào máy, để đỡ tốn dung lượng.

/** Trả về data URL JPEG, cạnh dài nhất tối đa `max` px. */
export async function compressImage(file: File, max = 1600, quality = 0.75): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Không xử lý được ảnh.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    throw new Error('Không đọc được ảnh này. Hãy thử ảnh khác.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
