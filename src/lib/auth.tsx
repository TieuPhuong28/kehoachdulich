// Đăng nhập bằng email + mật khẩu (Firebase Auth).
// Không dùng đăng nhập bằng link email hay Google: trên iPhone, app đã thêm vào Màn hình chính
// bị bật sang Safari, mà Safari giữ phiên đăng nhập riêng nên app vẫn chưa đăng nhập.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { auth } from './firebase';

interface AuthState {
  /** undefined = đang kiểm tra phiên đăng nhập cũ; null = chưa đăng nhập */
  user: User | null | undefined;
}

const AuthContext = createContext<AuthState>({ user: undefined });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(auth.currentUser ?? undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return <AuthContext.Provider value={{ user }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Người đang đăng nhập. Chỉ dùng bên trong phần app đã qua màn đăng nhập. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('Chưa đăng nhập');
  return user;
}

export class AuthError extends Error {}

/** Lỗi của Firebase → câu tiếng Việt dễ hiểu */
function explain(e: unknown): AuthError {
  const code = e instanceof FirebaseError ? e.code : '';
  const map: Record<string, string> = {
    'auth/invalid-email': 'Email chưa đúng dạng, ví dụ ten@gmail.com.',
    'auth/missing-email': 'Hãy nhập email.',
    'auth/missing-password': 'Hãy nhập mật khẩu.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng.',
    'auth/user-not-found': 'Email hoặc mật khẩu không đúng.',
    'auth/user-disabled': 'Tài khoản này đã bị khoá.',
    'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy chọn "Đăng nhập", hoặc "Quên mật khẩu" nếu không nhớ.',
    'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
    'auth/password-does-not-meet-requirements': 'Mật khẩu chưa đủ mạnh. Dùng ít nhất 6 ký tự.',
    'auth/too-many-requests': 'Thử sai quá nhiều lần. Đợi vài phút rồi thử lại, hoặc bấm "Quên mật khẩu".',
    'auth/network-request-failed': 'Không kết nối được. Kiểm tra mạng rồi thử lại.',
  };
  return new AuthError(map[code] ?? `Có lỗi khi đăng nhập${code ? ` (${code})` : ''}. Thử lại sau ít phút.`);
}

export async function signIn(email: string, password: string) {
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (e) {
    throw explain(e);
  }
}

export async function signUp(name: string, email: string, password: string) {
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) await updateProfile(user, { displayName: name.trim() });
  } catch (e) {
    throw explain(e);
  }
}

/** Gửi thư đặt lại mật khẩu. Firebase không cho biết email có tài khoản hay không. */
export async function resetPassword(email: string) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (e) {
    throw explain(e);
  }
}

export const signOut = () => fbSignOut(auth);
