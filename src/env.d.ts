interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  /** '1' = dùng Firebase Emulator khi chạy npm run dev */
  readonly VITE_FIREBASE_EMULATOR?: string;
  /** Khoá API Goong (tìm địa điểm); không có thì tìm bằng OpenStreetMap */
  readonly VITE_GOONG_API_KEY?: string;
}
