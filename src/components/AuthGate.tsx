import type { ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { firebaseConfigured } from '../lib/firebase';
import Login from '../pages/Login';

/** Chưa đăng nhập thì hiện màn đăng nhập thay cho cả app. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  if (!firebaseConfigured)
    return (
      <div className="page splash">
        <div>
          <div className="splash-icon">⚠️</div>
          <p>App chưa có cấu hình Firebase.</p>
          <p className="muted small">Chép .env.example thành .env và điền cấu hình web của Firebase.</p>
        </div>
      </div>
    );

  // Đang đọc phiên đăng nhập đã lưu trên máy (thường dưới 1 giây)
  if (user === undefined)
    return (
      <div className="page splash" aria-busy>
        <div className="splash-icon">🧳</div>
      </div>
    );

  if (!user) return <Login />;
  return <>{children}</>;
}
