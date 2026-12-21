// Lấy vị trí hiện tại của máy (📍 Tôi đang ở đây). Lỗi thì trả lời nhắn hướng dẫn đúng loại máy.

export type Device = 'ios' | 'android' | 'desktop';

export function deviceKind(): Device {
  const ua = navigator.userAgent;
  // iPad đời mới tự nhận là máy Mac, nhưng có màn hình cảm ứng
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Mở từ biểu tượng trên Màn hình chính (không có thanh địa chỉ) */
const isHomeScreenApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;

/** Lời nhắn khi không lấy được vị trí: một câu nói rõ chuyện gì, kèm các bước sửa */
export interface GeoProblem {
  title: string;
  steps: string[];
}

export class GeoError extends Error {
  constructor(public problem: GeoProblem) {
    super(problem.title);
  }
}

/** Bị từ chối quyền: hướng dẫn theo loại máy */
export function deniedHelp(device = deviceKind(), homeScreen?: boolean): GeoProblem {
  const title = 'App chưa được phép lấy vị trí.';
  if (device === 'ios') {
    return {
      title,
      steps: [
        'Mở Cài đặt → Quyền riêng tư & Bảo mật → Dịch vụ định vị: bật Dịch vụ định vị, rồi vào Trang web Safari → chọn "Khi dùng ứng dụng".',
        (homeScreen ?? isHomeScreenApp())
          ? 'Đóng hẳn app rồi mở lại, bấm 📍 Tôi đang ở đây; khi máy hỏi thì chọn Cho phép.'
          : 'Trong Safari, bấm aA ở thanh địa chỉ → Cài đặt trang web → Vị trí → Cho phép. Rồi thử lại.',
      ],
    };
  }
  if (device === 'android') {
    return {
      title,
      steps: [
        'Bật Vị trí của điện thoại (kéo thanh thông báo xuống, bấm biểu tượng Vị trí).',
        'Trong Chrome, bấm biểu tượng bên trái thanh địa chỉ → Quyền → Vị trí → Cho phép. Rồi thử lại.',
      ],
    };
  }
  return {
    title,
    steps: [
      'Bấm biểu tượng bên trái thanh địa chỉ (ổ khoá hoặc nút cài đặt) → Vị trí → Cho phép, rồi tải lại trang.',
      'Vẫn không được: bật Vị trí của máy tính (Windows: Cài đặt → Quyền riêng tư & bảo mật → Vị trí; Mac: Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Dịch vụ định vị, bật cho trình duyệt).',
    ],
  };
}

/** Lỗi khi lấy vị trí, theo mã lỗi của trình duyệt */
export function geoProblem(code: number, secure = window.isSecureContext, device = deviceKind()): GeoProblem {
  // Trang http (vd. mở bản chạy thử qua địa chỉ 192.168…): trình duyệt luôn từ chối, bật quyền cũng không được
  if (!secure) {
    return {
      title: 'Trình duyệt chỉ cho lấy vị trí khi app mở qua https.',
      steps: ['Mở app bằng địa chỉ https (bản trên GitHub Pages) rồi thử lại.'],
    };
  }
  if (code === 1) return deniedHelp(device);
  if (code === 2) {
    return {
      title: 'Máy chưa xác định được vị trí.',
      steps: [device === 'desktop' ? 'Bật Vị trí của máy tính rồi thử lại.' : 'Bật Vị trí / GPS của điện thoại, ra chỗ thoáng rồi thử lại.'],
    };
  }
  return { title: 'Lấy vị trí lâu quá chưa xong (sóng GPS yếu?).', steps: ['Ra chỗ thoáng rồi thử lại.'] };
}

export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new GeoError({ title: 'Trình duyệt này không lấy được vị trí.', steps: ['Mở app bằng Safari (iPhone) hoặc Chrome.'] }));
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new GeoError(geoProblem(e.code))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}
