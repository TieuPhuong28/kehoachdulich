// Lời nhắn khi không lấy được vị trí: đúng loại máy, và báo riêng trường hợp trang không chạy https.
import { describe, expect, it } from 'vitest';
import { deniedHelp, geoProblem } from '../src/lib/geo';

describe('lời nhắn vị trí', () => {
  it('trang http: báo cần https, không bảo đi bật quyền', () => {
    const p = geoProblem(1, false, 'ios');
    expect(p.title).toContain('https');
    expect(p.steps.join()).not.toContain('Cài đặt');
  });

  it('iPhone mở trong Safari: Dịch vụ định vị + aA → Cài đặt trang web', () => {
    const p = deniedHelp('ios', false);
    expect(p.steps[0]).toContain('Dịch vụ định vị');
    expect(p.steps[1]).toContain('aA');
  });

  it('iPhone mở từ Màn hình chính: không nhắc thanh địa chỉ', () => {
    expect(deniedHelp('ios', true).steps.join()).not.toContain('aA');
  });

  it('Android và máy tính: chỉ đúng nút cạnh thanh địa chỉ', () => {
    expect(deniedHelp('android').steps.join()).toContain('Chrome');
    expect(deniedHelp('desktop').steps[0]).toContain('thanh địa chỉ');
    expect(deniedHelp('desktop').steps.join()).not.toContain('iPhone');
  });

  it('bị từ chối trên trang https thì hướng dẫn bật quyền; GPS yếu thì nhắc ra chỗ thoáng', () => {
    expect(geoProblem(1, true, 'desktop').title).toContain('chưa được phép');
    expect(geoProblem(2, true, 'android').steps[0]).toContain('GPS');
    expect(geoProblem(3, true, 'ios').steps[0]).toContain('chỗ thoáng');
  });
});
