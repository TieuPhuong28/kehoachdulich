import { useState, type FormEvent } from 'react';
import { AuthError, resetPassword, signIn, signUp } from '../lib/auth';

type Mode = 'login' | 'signup' | 'reset';

const TITLES: Record<Mode, string> = {
  login: 'Đăng nhập',
  signup: 'Tạo tài khoản',
  reset: 'Quên mật khẩu',
};

/** Màn đăng nhập: hiện thay cho cả app khi chưa đăng nhập. */
export default function Login() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  function switchTo(m: Mode) {
    setMode(m);
    setError('');
    setInfo('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'signup' && password.length < 6) return setError('Mật khẩu cần ít nhất 6 ký tự.');
    setBusy(true);
    try {
      if (mode === 'login') await signIn(email, password);
      else if (mode === 'signup') await signUp(name, email, password);
      else {
        await resetPassword(email);
        setInfo(`Nếu ${email.trim()} đã có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu trong vài phút (xem cả thư mục Spam). Đặt mật khẩu mới xong thì quay lại đây đăng nhập.`);
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof AuthError ? err.message : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page login">
      <section className="login-card">
        <div className="login-hero" aria-hidden>
          🧳
        </div>
        <h1>Du lịch của mình</h1>
        <p className="muted small">
          {mode === 'signup'
            ? 'Tạo tài khoản để lưu chuyến đi trên mây, mở được trên iPhone, iPad và cùng người thân lên kế hoạch.'
            : mode === 'reset'
              ? 'Nhập email đã dùng để tạo tài khoản. App sẽ gửi thư để bạn đặt mật khẩu mới.'
              : 'Đăng nhập để xem và lên kế hoạch các chuyến đi.'}
        </p>

        <form className="form" onSubmit={submit}>
          <h2 className="login-title">{TITLES[mode]}</h2>

          {mode === 'signup' && (
            <label>
              Tên của bạn
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Đào" autoComplete="name" />
            </label>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ten@gmail.com"
              autoComplete={mode === 'signup' ? 'email' : 'username'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
              required
            />
          </label>

          {mode !== 'reset' && (
            <label>
              Mật khẩu
              <span className="inline">
                <input
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Ít nhất 6 ký tự' : ''}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
                <button type="button" className="btn" onClick={() => setShow((v) => !v)}>
                  {show ? 'Ẩn' : 'Hiện'}
                </button>
              </span>
            </label>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {info && <p className="notice info">{info}</p>}

          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Đang xử lý…' : mode === 'reset' ? 'Gửi thư đặt lại mật khẩu' : TITLES[mode]}
          </button>
        </form>

        <div className="login-links small">
          {mode === 'login' && (
            <>
              <button type="button" className="link" onClick={() => switchTo('reset')}>
                Quên mật khẩu?
              </button>
              <span>
                Chưa có tài khoản?{' '}
                <button type="button" className="link" onClick={() => switchTo('signup')}>
                  Tạo tài khoản
                </button>
              </span>
            </>
          )}
          {mode !== 'login' && (
            <button type="button" className="link" onClick={() => switchTo('login')}>
              ‹ Quay lại đăng nhập
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
