# Kế hoạch: Phần mềm du lịch cá nhân

> Mục tiêu: một ứng dụng web giúp **lập kế hoạch chuyến đi**, **lưu giữ kỷ niệm** và **gợi ý địa điểm**, dùng cho bản thân và người thân, du lịch trong nước.
> Lập: 17/12/2026 · Cập nhật theo buổi phỏng vấn [phong-van/2026-12-17-phan-mem-du-lich.md](phong-van/2026-12-17-phan-mem-du-lich.md)

---

## 1. Các quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Người dùng | Bản thân và người thân; chỉ du lịch Việt Nam |
| Thiết bị | iPhone, iPad; mở qua Safari, "Thêm vào Màn hình chính" (PWA); luôn có mạng |
| Công nghệ | TypeScript + React (Vite); web tĩnh, **không máy chủ** |
| Lưu dữ liệu | ~~Trên trình duyệt (Dexie), không tài khoản~~ → **Firebase** (18/12/2026): đăng nhập email + mật khẩu, Firestore là nơi lưu chính (có bộ nhớ đệm trên máy). Bỏ Dexie, không chuyển dữ liệu cũ |
| Chia sẻ / đồng bộ | Firestore tự đồng bộ giữa các máy; mời người thân vào chuyến bằng mã. Vẫn giữ xuất – nhập file JSON để sao lưu |
| Bản đồ | Leaflet + OpenStreetMap (miễn phí, không khoá API); mỗi địa điểm có nút **"Mở trong Google Maps"** để chỉ đường |
| Thêm địa điểm | Tìm theo tên: **Goong** (21/12/2026; gợi ý khi gõ, dữ liệu Việt Nam sát Google Maps, khoá `VITE_GOONG_API_KEY`), không có khoá thì Nominatim · giới hạn Việt Nam · bấm lên bản đồ · dán link Google Maps (link rút gọn: hướng dẫn mở trong Safari rồi copy địa chỉ đầy đủ) |
| Thời gian di chuyển | OSRM công cộng; lỗi thì ước tính theo khoảng cách; sửa tay được |
| Triển khai | GitHub Pages (chờ xác nhận) |
| Cách làm | Claude viết code, người dùng xem và sửa |

## 2. Tham khảo các dự án đã có

| Dự án | Học được gì |
|---|---|
| [TREK](https://github.com/mauriceboe/TREK) (AGPL-3.0) | Lịch trình theo ngày kéo thả + bản đồ song song; đồ cần mang, ngân sách, nhật ký |
| [AdventureLog](https://github.com/seanmorley15/AdventureLog) (GPL-3.0) | Bản đồ "nơi tôi đã đến"; liên kết thư viện ảnh |
| [TRIP](https://github.com/itskovacs/trip) | Tối giản: điểm quan tâm + bản đồ là đủ dùng |
| [FacilMap](https://github.com/FacilMap/facilpad) | Chia sẻ bằng link, không cần tài khoản |
| [ITINERA](https://alphaxiv.org/abs/2402.07204) | AI tự viết lịch trình hay đi vòng, bịa thông tin → AI chỉ chọn từ dữ liệu thật + thuật toán tối ưu quãng đường |
| [TravelAI](https://github.com/1216-dev/TravelAI), [smart-ryokou](https://github.com/chanon-mike/smart-ryokou), [AI travel agent](https://www.mintlify.com/Shubhamsaboo/awesome-llm-apps/examples/ai-travel-agent) | Hỏi sở thích → lịch trình nháp; xuất `.ics` |

> TREK và AdventureLog dùng giấy phép GPL/AGPL: **chỉ tham khảo ý tưởng, không chép mã**.

## 3. Lộ trình

### Giai đoạn 0 · Khung dự án (xong)
- Vite + React + TypeScript, React Router (HashRouter để chạy trên GitHub Pages)
- Tầng dữ liệu Dexie, tách riêng để sau này đổi sang lưu trên mây
- Bản đồ Leaflet, giao diện ưu tiên điện thoại
- PWA (manifest, biểu tượng, service worker), GitHub Actions tự đưa lên GitHub Pages

### Giai đoạn 1 · Lập kế hoạch (đã code xong 17/12/2026, chờ thử trên iPhone thật)
Giao diện theo bản phác `giao-dien/index.html`: 3 tab Lịch trình · Đặt chỗ · Đồ mang, danh sách chuyến đi chia
"Sắp tới / Đã đi", ảnh bìa, thời gian "ở lại" cho từng điểm.
- Tạo / sửa / xoá chuyến đi (tên, điểm đến, ngày đi – về, ghi chú)
- Lịch trình theo từng ngày; thêm, sắp xếp lại, chuyển điểm sang ngày khác
- Thêm địa điểm: tìm theo tên, bấm lên bản đồ, dán link Google Maps
- Bản đồ mỗi ngày một màu, có đường nối; nút "Mở trong Google Maps"
- Giờ dự kiến từng điểm + thời gian di chuyển giữa các điểm
- Thông tin đặt chỗ: vé, khách sạn, mã đặt chỗ, ảnh vé
- Danh sách đồ cần mang (có mẫu)
- Xuất / nhập file JSON, sao lưu toàn bộ
- Thời tiết (Open-Meteo, không cần key): "thường gặp" khi còn hơn 15 ngày, dự báo trong 15 ngày, theo giờ hôm nay, thực tế khi đã đi; lưu ý tự động (mưa, rét, băng giá, sương mù, nắng gắt, gió mạnh)
- Bản phác 2 (17/12/2026): 3 tab Lịch trình / Muốn làm / Chuẩn bị. Lịch trình có lưu ý trong ngày, ⚠ lưu ý và 🍜 món nên ăn ở từng điểm, nút "Đã tới". Muốn làm (điểm đến, đồ ăn, check-in) đánh dấu thành tựu 🏆, xếp vào ngày, gợi ý món theo vùng. Chuẩn bị gom đặt chỗ + đồ mang cho cả chuyến
- Màn Tổng kết khi chuyến đã đi: bản đồ đường đi từng ngày + huy hiệu thành tựu, số điểm/km/món/check-in, hành trình theo giờ đã tới, thời tiết thực tế, "Để dành lần sau" chép sang chuyến mới
- Chi phí (17/12/2026): tab 💰 Chi phí, mỗi khoản có tiền dự kiến và tiền đã chi, theo nhóm (di chuyển, chỗ ở, ăn uống, vé, mua sắm, khác), theo ngày và theo điểm. Tiền vé/phòng nhập trong Đặt chỗ. So kế hoạch với thực tế, khoản phát sinh, tổng kết chi tiêu
- Điểm đến chính (17/12/2026): dán link Google Maps (kể cả link rút gọn maps.app.goo.gl, đọc qua dịch vụ trung gian Jina Reader / unshorten.me) hoặc tìm tên. Dùng cho bản đồ (🏠), thời tiết, ưu tiên kết quả tìm điểm gần đó, và AI
- Trợ lý AI miễn phí (Google Gemini, key của người dùng lưu trên máy, Cài đặt ⚙️): ✨ AI lên lịch trình (chọn ngày, nhịp độ, sở thích; kiểm tra vị trí trên OpenStreetMap trước khi thêm) và ✨ Gợi ý điểm đến / món ăn / check-in cho Muốn làm

- Sửa sau buổi dùng thử (17/12/2026): bản đồ thu gọn trên điện thoại (cuộn trang được, nút Mở rộng), đặt chỗ có trạng thái Chưa đặt / Đã đặt và lời nhắc "Cần chuẩn bị" (chưa đặt, thiếu chiều về, thiếu chỗ ở) ở danh sách và đầu chuyến, xe/nhận phòng hiện trong lịch ngày, gợi ý giờ trống "ăn trưa?", nút "Đã tới" chỉ hiện khi chuyến đã bắt đầu, bảng Gửi giải thích trước khi gửi file

### Giai đoạn 2 · Kỷ niệm
- Nhật ký theo ngày, ảnh nén trước khi lưu, gắn ảnh vào địa điểm
- Dòng thời gian chuyến đi; bản đồ "nơi đã đến" theo 34 tỉnh/thành
- ⚠️ Ảnh trong Safari bị giới hạn dung lượng và có thể bị xoá → cân nhắc chuyển lên mây (Supabase) ở giai đoạn này

### Giai đoạn 3 · Gợi ý địa điểm
- Gợi ý quanh điểm đến theo sở thích (dữ liệu OpenStreetMap / danh sách tự soạn)
- ⚠️ Nếu dùng AI (Claude API) thì cần một hàm máy chủ nhỏ để giữ khoá API bí mật (ví dụ Cloudflare Workers). Quyết định khi tới giai đoạn này.

### Đăng nhập và lưu trên mây (Firebase, bắt đầu 18/12/2026)
Quyết định: email + mật khẩu (đăng nhập bằng link email/Google bị bật sang Safari, không về app trên Màn hình chính);
bắt buộc đăng nhập; Firestore thay hẳn Dexie, **không chuyển dữ liệu cũ**; ảnh nén lưu trong Firestore (không dùng Storage).

1. **Chuẩn bị Firebase**: cài SDK, cấu hình đọc từ `.env` / biến GitHub Actions, `firestore.rules` + bài kiểm tra quy tắc trên Emulator
2. **Đăng nhập**: màn Đăng nhập / Tạo tài khoản / Quên mật khẩu; chưa đăng nhập thì về màn đăng nhập; Cài đặt có email và Đăng xuất
3. **Tầng dữ liệu**: viết lại `repo.ts` trên Firestore, giữ nguyên tên hàm/hook; `backup.ts`, `shareHtml.ts` đọc từ Firestore; gỡ Dexie
4. **Mời người thân**: mã mời, quyền xem / sửa, danh sách thành viên
5. **Hoàn thiện**: thử trên iPhone/iPad thật (hai máy cùng sửa, mất mạng), cập nhật hướng dẫn

Cấu trúc Firestore:
```
users/{uid}              email, tên hiển thị
trips/{tripId}           các trường của chuyến + ownerId, memberIds[], roles{uid: owner|editor|viewer}
  stops | bookings | packingItems | wishes | expenses | images /{id}
invites/{code}           tripId, role, createdBy, expiresAt
```
`trip.members` (tên để chia tiền) khác `memberIds` (tài khoản được vào chuyến).

### Sau này (khi cần)
- Ghi chi tiêu, chia tiền
- Lưu trên mây + đồng bộ giữa iPhone, iPad và người thân
- Hàm máy chủ đọc link Google Maps rút gọn

## 4. Mô hình dữ liệu

```
trips         (id, tên, điểm đến, ngày bắt đầu, ngày kết thúc, ghi chú, tạo lúc, sửa lúc)
stops         (id, tripId, ngày thứ, thứ tự, tên, lat, lng, địa chỉ, giờ dự kiến, ghi chú, link Google Maps)
bookings      (id, tripId, loại: bay/tàu/xe/khách sạn/khác, tiêu đề, mã đặt chỗ, thời gian, ghi chú, ảnh)
packingItems  (id, tripId, tên, đã chuẩn bị)
```

## 5. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| Safari xoá dữ liệu web | Cài thành app (PWA), xin lưu trữ lâu dài, nhắc sao lưu ra file |
| Nominatim / OSRM công cộng giới hạn lượt dùng | Chỉ gọi khi người dùng bấm; có phương án ước tính thay thế |
| Tìm theo tên kém chính xác hơn Google | Dán link Google Maps; bấm lên bản đồ |
| Dữ liệu không tự đồng bộ giữa máy | Xuất – nhập file; xem lại việc lên mây sau khi dùng thử |

## 6. Việc còn bỏ ngỏ
- Xác nhận triển khai bằng GitHub Pages (`tenban.github.io`)
- Số giờ mỗi tuần dành cho dự án
- Thời điểm chuyển sang lưu trên mây (nếu có)
