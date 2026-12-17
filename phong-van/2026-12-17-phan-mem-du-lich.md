# Phần mềm du lịch cá nhân: ghi chép phỏng vấn
Ngày: 2026-12-17 · Mục tiêu: chốt các quyết định nền cho kế hoạch trong PLAN.md (mục đích, người dùng, phạm vi, công nghệ, nguồn lực)
Trạng thái: xong (phần nền). Lần sau tiếp tục từ: cập nhật PLAN.md theo các quyết định này, rồi dựng khung dự án.

## Tóm tắt các quyết định
- Mục đích: phần mềm dùng cho bản thân và người thân ("Cho mình và người thân").
- Người làm: người dùng đã biết lập trình; Claude viết code, người dùng xem và sửa.
- Nền tảng: ứng dụng web đơn giản; Claude chọn ngôn ngữ (đề xuất: TypeScript + React/Vite, PWA cài lên màn hình chính). Thay hướng Flutter/di động trong PLAN.md.
- Dữ liệu: giai đoạn đầu chỉ lưu trên trình duyệt, không máy chủ, không tài khoản; chia sẻ bằng xuất/nhập file (đề xuất).
- Thứ tự: Lập kế hoạch → Kỷ niệm → Gợi ý địa điểm.
- Thêm địa điểm: tìm theo tên + bấm lên bản đồ + dán link Google Maps. Link rút gọn: không dùng máy chủ, app hướng dẫn mở link trong Safari rồi copy địa chỉ đầy đủ (câu 15).
- Thiết bị: chủ yếu điện thoại, mở qua trình duyệt → giao diện ưu tiên di động.
- Loại máy: iPhone và iPad → PWA "Thêm vào Màn hình chính", bắt buộc có sao lưu/khôi phục ra file.
- Đồng bộ: không tự động; chuyển giữa các máy và người thân bằng file.
- Bản đầu gồm: chuyến đi, lịch trình theo ngày, bản đồ, ghi chú, đồ cần mang, thông tin đặt chỗ, giờ dự kiến + thời gian di chuyển. Chi tiêu để sau.
- Phạm vi: chỉ trong nước → một múi giờ, VNĐ, tiếng Việt, tìm kiếm giới hạn Việt Nam.
- ~~Bản đồ: Google Maps (thay OpenStreetMap).~~ → thay bằng câu 13.
- Không cần chế độ ngoại tuyến, luôn có mạng.
- Bản đồ: bản đồ miễn phí (Leaflet + OpenStreetMap) trong app, nút "Mở trong Google Maps" ở từng địa điểm để chỉ đường. Không cần khoá API hay thẻ thanh toán.
- Triển khai: GitHub (hiểu là GitHub Pages, chờ xác nhận). Toàn bộ app là web tĩnh, không có máy chủ.

## Các câu hỏi
### Câu 1 · Mục đích
- Hỏi: Làm phần mềm để tự dùng, cho người thân, thương mại hoá, hay để học?
- Đã chốt: "Cho mình và người thân".
- Đề xuất, chưa chốt: thiết kế để sau này có thể mở rộng thành sản phẩm cho nhiều người (người dùng chưa nói tới).

### Câu 2 · Ai làm phần mềm
- Hỏi: Đã lập trình chưa, ngôn ngữ nào; làm một mình hay nhờ Claude viết; bao nhiêu giờ mỗi tuần?
- Đã chốt: "Đã biết lập trình".
- Còn bỏ ngỏ: số giờ mỗi tuần -> người dùng. (Làm cùng Claude: đã trả lời ở câu 14.)

### Câu 3 · Nền tảng và ngôn ngữ
- Hỏi: Quen ngôn ngữ/framework nào?
- Đã chốt: "Hãy lập trình web đơn giản, ngôn ngữ bạn có thể tự chọn". Làm **ứng dụng web đơn giản**, để Claude chọn ngôn ngữ.
- Thay đổi so với PLAN.md: bỏ hướng "di động trước + Flutter", chuyển sang web.
- Đề xuất, chưa chốt: TypeScript + React (Vite), dạng PWA (cài được lên màn hình điện thoại, có chế độ ngoại tuyến cơ bản); bản đồ Leaflet + OpenStreetMap; triển khai miễn phí trên Vercel/Netlify. Nơi lưu dữ liệu tuỳ theo câu 4. (Sau đó: ngoại tuyến bỏ ở câu 12; triển khai đổi sang GitHub Pages ở câu 14.)

### Câu 4 · Lưu dữ liệu và chia sẻ
- Hỏi: (a) chỉ lưu trên trình duyệt, (b) lưu trên mây có tài khoản (Supabase), (c) làm (a) trước rồi chuyển (b)?
- Đã chốt: "Làm (a) trước". Giai đoạn đầu chỉ lưu trên trình duyệt (IndexedDB), không cần máy chủ hay tài khoản.
- Đề xuất, chưa chốt: viết tầng lưu trữ tách riêng để sau dễ chuyển lên Supabase; có nút xuất/nhập file (JSON) để sao lưu và gửi cho người thân.
- Còn bỏ ngỏ: có chuyển sang lưu trên mây (b) sau này không, và khi nào -> người dùng.

### Câu 5 · Thứ tự ưu tiên
- Hỏi: Bản đầu tập trung vào lập kế hoạch, kỷ niệm hay gợi ý?
- Đã chốt: "Đồng ý thứ tự này": 1) Lập kế hoạch (chuyến đi, lịch trình theo ngày, địa điểm trên bản đồ, ghi chú) → 2) Kỷ niệm (nhật ký, ảnh theo ngày) → 3) Gợi ý địa điểm.

### Câu 6 · Cách thêm địa điểm
- Hỏi: Tìm theo tên (Nominatim), bấm lên bản đồ, dán link Google Maps?
- Đã chốt: "Cần cả link Google Maps". Có cả ba cách: tìm theo tên, bấm lên bản đồ, dán link Google Maps.
- Lưu ý kỹ thuật: link rút gọn (maps.app.goo.gl) phải mở ra link đầy đủ mới lấy được toạ độ; trình duyệt không tự làm được (bị chặn CORS) → cần một hàm máy chủ nhỏ miễn phí (Vercel/Netlify Function). Link đầy đủ (có toạ độ trong URL) thì xử lý ngay trên trình duyệt được.
- ~~Đề xuất: chấp nhận thêm một hàm máy chủ nhỏ cho việc này.~~ → đã thay bằng câu 15 (không dùng máy chủ).

### Câu 7 · Thiết bị
- Hỏi: Dùng chủ yếu trên điện thoại, máy tính, hay cả hai?
- Đã chốt: "Tôi sẽ dùng điện thoại để mở trang web". Dùng chủ yếu trên điện thoại, qua trình duyệt.
- Hệ quả: thiết kế ưu tiên màn hình điện thoại; vì chỉ dùng một máy nên lưu trên trình duyệt (câu 4) vẫn hợp lý. Ảnh lưu trên trình duyệt điện thoại có thể bị xoá nếu máy hết dung lượng (đặc biệt Safari trên iPhone) → cần sao lưu định kỳ.

### Câu 8 · Loại máy
- Hỏi: Android hay iPhone?
- Đã chốt: "iphone, ipad". Dùng iPhone và iPad (Safari/iOS).
- Hệ quả: phải "Thêm vào Màn hình chính" (PWA) để dữ liệu ổn định hơn; Safari có thể xoá dữ liệu web nếu lâu không mở hoặc máy thiếu dung lượng → bắt buộc có sao lưu ra file và nhắc sao lưu; giao diện cần hợp cả màn hình iPhone lẫn iPad. iPhone và iPad là hai trình duyệt riêng, dữ liệu không tự đồng bộ giữa hai máy.
- Đề xuất, chưa chốt: nút sao lưu/khôi phục + lời nhắc sao lưu sau mỗi chuyến đi; nén ảnh trước khi lưu.

### Câu 9 · Đồng bộ giữa các máy
- Hỏi: Chấp nhận chuyển dữ liệu bằng file, hay đưa lưu trên mây vào ngay?
- Đã chốt: "Chuyển bằng file". Bản đầu không đồng bộ tự động; chuyển giữa iPhone/iPad/người thân bằng xuất–nhập file (AirDrop/Zalo).
- Đề xuất, chưa chốt: xuất/nhập **từng chuyến đi** (không chỉ toàn bộ dữ liệu) để gửi cho người thân; khi nhập trùng chuyến đi thì hỏi ghi đè hay giữ cả hai. Xem lại việc lên mây nếu chuyển file thấy phiền.

### Câu 10 · Tính năng thêm trong bản đầu
- Hỏi: Thêm (a) đồ cần mang, (b) chi tiêu, (c) thông tin đặt chỗ, (d) giờ dự kiến + thời gian di chuyển?
- Đã chốt: "Làm (a), (c), (d)". Bản đầu có: danh sách đồ cần mang; thông tin đặt chỗ (vé, khách sạn, mã, ảnh vé); giờ dự kiến từng điểm + thời gian di chuyển. Chi tiêu (b) để sau.
- Lưu ý kỹ thuật: thời gian di chuyển cần dịch vụ chỉ đường. Máy chủ OSRM công cộng miễn phí nhưng giới hạn lượt dùng, không cam kết ổn định.
- Đề xuất, chưa chốt: dùng OSRM công cộng, nếu lỗi thì ước tính theo khoảng cách đường chim bay × hệ số; người dùng sửa tay được.

### Câu 11 · Phạm vi địa lý
- Hỏi: Chỉ trong nước hay cả nước ngoài?
- Đã chốt: "Chỉ trong nước". Chỉ du lịch Việt Nam.
- Hệ quả: một múi giờ (UTC+7), một đơn vị tiền (VNĐ), giao diện tiếng Việt; tìm kiếm địa điểm giới hạn trong Việt Nam (Nominatim `countrycodes=vn`) cho kết quả chính xác hơn. Bản đồ "nơi đã đến" tô theo 34 tỉnh/thành.

### Câu 12 · Dùng khi mất mạng / bản đồ
- Hỏi: Có cần dùng ngoại tuyến, tải sẵn bản đồ không?
- Đã chốt: "Về bản đồ tôi muốn sử dụng google map, tôi sẽ luôn sử dụng internet". Muốn dùng **Google Maps**; không cần chế độ ngoại tuyến (luôn có mạng).
- Thay đổi: bỏ ý dùng Leaflet/OpenStreetMap ở câu 3; bỏ tính năng tải sẵn bản đồ.
- Lưu ý kỹ thuật: nhúng Google Maps vào web cần khoá API và tài khoản Google Cloud **có gắn thẻ thanh toán**; có hạn mức miễn phí hằng tháng, đủ cho một gia đình nhưng nên đặt giới hạn để tránh phát sinh phí.
- (Đã trả lời ở câu 13.)

### Câu 13 · Cách dùng Google Maps
- Hỏi: (a) nhúng Google Maps (cần khoá API + thẻ thanh toán) hay (b) bản đồ miễn phí trong app + nút "Mở trong Google Maps"?
- Đã chốt: "b". Bản đồ trong app dùng Leaflet + OpenStreetMap (miễn phí, không khoá API); mỗi địa điểm có nút **"Mở trong Google Maps"** để chỉ đường bằng app Google Maps.
- Hệ quả: tìm địa điểm bằng Nominatim (kém chính xác hơn Google) → dán link Google Maps (câu 6) là cách bù đắp quan trọng; thời gian di chuyển dùng OSRM (câu 10). Không cần tài khoản Google Cloud.
- Thay đổi: thay một phần câu 12. Vẫn "dùng Google Maps" nhưng để chỉ đường, không nhúng bản đồ Google.

### Câu 14 · Ai viết code, triển khai ở đâu
- Hỏi: Claude viết hay người dùng tự viết; đưa lên Vercel?
- Đã chốt: "Claude viết, tôi sửa, đưa lên git.io". Claude viết phần lớn code, người dùng xem và sửa. Triển khai lên GitHub.
- Cách hiểu (cần xác nhận): "git.io" nhiều khả năng là **GitHub Pages** (địa chỉ `tenban.github.io`); git.io vốn là dịch vụ rút gọn link của GitHub, đã ngừng nhận link mới.
- Hệ quả: GitHub Pages chỉ phục vụ file tĩnh, **không chạy được hàm máy chủ**, nên không tự mở được link Google Maps rút gọn (câu 6).
- Còn bỏ ngỏ: xác nhận GitHub Pages -> người dùng. (Link rút gọn: đã trả lời ở câu 15.)

### Câu 15 · Link Google Maps rút gọn
- Hỏi: (a) thêm hàm nhỏ trên Cloudflare Workers, hay (b) không máy chủ, hướng dẫn mở link trong Safari rồi copy địa chỉ đầy đủ?
- Đã chốt: "b". Không dùng máy chủ. Link đầy đủ (có toạ độ) đọc trực tiếp; link `maps.app.goo.gl` thì app hiện hướng dẫn mở trong Safari, copy địa chỉ đầy đủ rồi dán lại.
- Đề xuất, chưa chốt: thêm Cloudflare Worker sau nếu bước thêm này thấy phiền.

## Việc còn bỏ ngỏ
- Xác nhận "git.io" nghĩa là GitHub Pages (`tenban.github.io`) -> người dùng.
- Số giờ mỗi tuần dành cho dự án -> người dùng.
- Có chuyển sang lưu trên mây (Supabase) sau này không, khi nào -> người dùng, sau khi dùng thử việc chuyển bằng file.
- Người dùng chưa trả lời câu "Còn điều gì chưa hỏi tới không?" -> người dùng.

## Mâu thuẫn / chỗ cần xem lại (Claude ghi, chưa tự quyết)
- **Gợi ý địa điểm bằng AI (giai đoạn 3) cần máy chủ:** gọi Claude API phải giữ khoá API bí mật, không đặt trong web tĩnh trên GitHub Pages được. Đến giai đoạn 3 cần chọn: thêm một hàm máy chủ (Cloudflare Workers…), hoặc làm gợi ý không dùng AI (dữ liệu OpenStreetMap / danh sách tự soạn).
- **Ảnh kỷ niệm (giai đoạn 2) lưu trên trình duyệt Safari** có giới hạn dung lượng và có thể bị xoá → cần nén ảnh mạnh, sao lưu thường xuyên; có thể là lý do sớm chuyển lên mây.
- **PLAN.md đã lỗi thời** ở các điểm: Flutter/di động trước, Supabase ngay từ đầu, Google Places, ngoại tuyến. Cần cập nhật theo file này.
- Câu 1 nói "cho mình và người thân" nhưng bản đầu không có tài khoản/đồng bộ → người thân chỉ nhận chuyến đi qua file. Người dùng đã chấp nhận ở câu 9.
