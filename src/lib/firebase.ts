// Kết nối Firebase: đăng nhập (Auth) và nơi lưu dữ liệu (Firestore).
// Cấu hình đọc từ biến môi trường VITE_FIREBASE_* (file .env khi chạy trên máy,
// biến của GitHub Actions khi build). Cấu hình web của Firebase không phải bí mật:
// an toàn nằm ở quy tắc firestore.rules.
import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

/** Thiếu cấu hình thì app báo rõ thay vì lỗi khó hiểu của Firebase */
export const firebaseConfigured = !!(config.apiKey && config.projectId && config.appId);

export const app = initializeApp(config);

/**
 * initializeAuth thay cho getAuth: không kèm phần mở cửa sổ đăng nhập Google (không dùng),
 * giữ phiên đăng nhập trong IndexedDB để app trên Màn hình chính không phải đăng nhập lại.
 */
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'vi';

/** Bộ nhớ đệm trên máy: mở lại app thấy ngay dữ liệu, mất sóng vẫn xem và sửa được */
export const firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  // Trường undefined thì bỏ qua (như IndexedDB), thay vì báo lỗi
  ignoreUndefinedProperties: true,
});

// Chạy với Firebase Emulator trên máy: đặt VITE_FIREBASE_EMULATOR=1 trong .env.local
if (env.DEV && env.VITE_FIREBASE_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
}
