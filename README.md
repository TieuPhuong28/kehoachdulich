# Du lịch của mình

Ứng dụng web lập kế hoạch chuyến đi trong nước, dùng trên iPhone và iPad. Xem kế hoạch tổng thể ở [PLAN.md](PLAN.md), cách dùng theo một chuyến đi ở [HUONG-DAN.md](HUONG-DAN.md).

- Dữ liệu chỉ lưu trên trình duyệt của máy đang dùng (không có máy chủ, không tài khoản).
- Chuyển dữ liệu sang máy khác hoặc cho người thân: **Gửi chuyến đi** / **Sao lưu tất cả** → AirDrop, Zalo, Lưu vào Tệp; bên nhận bấm **Nhập file**.
- Bản đồ: OpenStreetMap; nút **Chỉ đường** mở Google Maps.
- Tìm địa điểm: Goong (dữ liệu Việt Nam sát Google Maps, gợi ý ngay khi gõ) nếu có khoá; không có khoá thì tìm bằng OpenStreetMap.

## Chạy trên máy tính

Cần Node.js 20 trở lên.

```powershell
npm install
```

```powershell
npm run dev
```

Mở địa chỉ hiện ra (thường là http://localhost:5173).

Đăng nhập và dữ liệu dùng Firebase (dự án `travel-planner-294ee`). Cấu hình nằm trong file `.env`
(chép từ `.env.example`, lấy ở Firebase Console → Project settings → Your apps → Travel Planner).

Chạy thử với Firebase Emulator (tài khoản và dữ liệu giả trên máy, không đụng dữ liệu thật):

```powershell
npm run emulators:auth
```

```powershell
npm run dev:emulator
```

Kiểm tra quy tắc bảo mật Firestore (cần Java 25 trở lên; GitHub Actions tự chạy khi đẩy code):

```powershell
npm run test:rules
```

Thử trên iPhone cùng mạng Wi-Fi: chạy `npm run dev -- --host` rồi mở địa chỉ `Network` hiện ra trên Safari.

## Khoá Goong (tìm địa điểm)

Không bắt buộc, nhưng tìm quán ăn, homestay, địa chỉ sẽ khớp Google Maps hơn nhiều.

1. Đăng ký ở [account.goong.io](https://account.goong.io), vào **Keys** → tạo một **API Key** (không cần Map Key).
2. Ở thẻ **Giới hạn** của khoá, thêm tên miền của app, ví dụ `http*://tenban.github.io/*` và `http*://localhost:*/*`. Khoá nằm trong app nên ai mở app cũng thấy được; giới hạn tên miền để người khác không dùng ké.
3. Chạy trên máy: thêm `VITE_GOONG_API_KEY=<khoá>` vào file `.env`. Đưa lên GitHub Pages: thêm biến `VITE_GOONG_API_KEY` ở **Settings → Secrets and variables → Actions → Variables**.

Gói miễn phí khoảng 30.000 lượt/tháng (xem [goong.io/pricing](https://goong.io/pricing)). Mỗi lần gõ tìm tốn 1 lượt, chọn một kết quả tốn thêm 1 lượt. Khoá sai hoặc hết lượt thì app tự quay về tìm bằng OpenStreetMap.

## Đưa lên GitHub Pages

1. Tạo một repository trên GitHub và đẩy mã nguồn lên nhánh `main`.
2. Trên GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Mỗi lần đẩy lên `main`, GitHub Actions tự build và đưa lên `https://<tên-bạn>.github.io/<tên-repo>/`.

## Cài lên iPhone / iPad

Mở địa chỉ trên bằng **Safari** → nút Chia sẻ → **Thêm vào Màn hình chính**.
Nên dùng từ biểu tượng trên màn hình chính: Safari ít xoá dữ liệu của app đã cài hơn so với trang web mở thường.

## Cấu trúc mã nguồn

```
src/
  data/db.ts          Khai báo cơ sở dữ liệu (IndexedDB qua Dexie)
  data/repo.ts        Mọi thao tác đọc/ghi. Muốn lưu lên mây sau này thì sửa ở đây
  lib/gmaps.ts        Đọc toạ độ từ link Google Maps, tạo link chỉ đường
  lib/geocode.ts      Tìm địa điểm theo tên, chỉ trong Việt Nam (Goong, dự phòng Nominatim)
  lib/goong.ts        Gọi Goong: gợi ý khi gõ, toạ độ của gợi ý, tên của một điểm
  lib/usePlaceSearch.ts  Hook cho các ô tìm địa điểm
  lib/backup.ts       Xuất / nhập file JSON
  components/         Bản đồ, bảng thêm điểm
  pages/              Danh sách chuyến đi, form chuyến đi, trang lịch trình
scripts/icons.mjs     Tạo biểu tượng PNG từ public/icon.svg (npm run icons)
```
