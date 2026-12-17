// Tạo biểu tượng PNG (cho iPhone/iPad) từ public/icon.svg. Chạy: npm run icons
import sharp from 'sharp';
const src = 'public/icon.svg';
for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  await sharp(src).resize(size, size).png().toFile(`public/${file}`);
  console.log('đã tạo', file);
}
