import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AiError, DEFAULT_MODEL, getAiKey, getAiModel, listModels, rankModels, setAiKey, setAiModel, testAi } from '../lib/ai';

export default function Settings() {
  const [key, setKey] = useState(getAiKey());
  const [show, setShow] = useState(false);
  const [models, setModels] = useState<string[]>();
  const [model, setModel] = useState(getAiModel());
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);

  async function check() {
    const k = key.trim();
    if (!k) return setStatus({ ok: false, text: 'Hãy dán key trước.' });
    if (/\s/.test(k)) return setStatus({ ok: false, text: 'Key có dấu cách hoặc xuống dòng ở giữa. Hãy copy lại key cho đúng.' });
    setBusy(true);
    setStatus({ ok: true, text: 'Đang kiểm tra key…' });
    try {
      // Bước 1: key có đúng không
      const list = await listModels(k);
      setAiKey(k);
      setModels(list);
      // Mô hình đang chọn không có trong danh sách của key này thì chọn bản flash tốt nhất
      if (!list.includes(getAiModel()) && getAiModel() !== DEFAULT_MODEL) setAiModel(rankModels(list)[0] ?? DEFAULT_MODEL);
      // Bước 2: hỏi thử AI một câu
      setStatus({ ok: true, text: 'Key đúng. Đang hỏi thử AI…' });
      const used = await testAi();
      setModel(used);
      setStatus({ ok: true, text: `✓ AI trả lời được (mô hình ${used}). Đã lưu key trên máy này, giờ dùng được ✨ AI.` });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof AiError ? e.message : `Không kiểm tra được: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="back icon" aria-label="Về danh sách chuyến đi">
          ‹
        </Link>
        <div className="title">
          <h1>Cài đặt</h1>
        </div>
      </header>

      <div className="form">
        <h2 className="sec">
          <span>✨ Trợ lý AI (Google Gemini, miễn phí)</span>
        </h2>
        <div className="card ai-help">
          <p>AI giúp lên lịch trình cơ bản và gợi ý điểm đến, món ăn, chỗ check-in. Cần một API key miễn phí của Google:</p>
          <ol>
            <li>
              Mở{' '}
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                aistudio.google.com/apikey
              </a>{' '}
              và đăng nhập tài khoản Google.
            </li>
            <li>Bấm "Create API key", rồi copy key.</li>
            <li>Dán vào ô dưới và bấm "Kiểm tra và lưu".</li>
          </ol>
          <p className="muted small">
            Key chỉ lưu trên máy này, không nằm trong file sao lưu hay file gửi chuyến đi. Mỗi máy (iPhone, iPad) cần dán key một lần.
            Khi dùng AI, tên chuyến đi, nơi đến, ngày đi, các điểm và mục Muốn làm được gửi tới Google. Với gói miễn phí, Google có thể
            dùng nội dung này để cải thiện sản phẩm, nên đừng ghi thông tin riêng tư vào yêu cầu gửi AI. Gói miễn phí giới hạn số lần
            dùng mỗi ngày.
          </p>
        </div>

        <label>
          API key Gemini
          <span className="inline">
            <input
              type={show ? 'text' : 'password'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="AIza…"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="button" className="btn" onClick={() => setShow((v) => !v)}>
              {show ? 'Ẩn' : 'Hiện'}
            </button>
          </span>
        </label>
        <div className="row wrap">
          <button className="btn primary" onClick={check} disabled={busy}>
            {busy ? 'Đang kiểm tra…' : 'Kiểm tra và lưu'}
          </button>
          {getAiKey() && (
            <button
              className="btn danger"
              onClick={() => {
                if (!confirm('Xoá API key khỏi máy này?')) return;
                setAiKey('');
                setKey('');
                setModels(undefined);
                setStatus({ ok: true, text: 'Đã xoá key.' });
              }}
            >
              Xoá key
            </button>
          )}
        </div>
        {status && <p className={status.ok ? 'notice info' : 'error'}>{status.text}</p>}

        {models && models.length > 0 && (
          <label>
            Mô hình AI
            <select
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setAiModel(e.target.value);
              }}
            >
              <option value={DEFAULT_MODEL}>Flash-Lite mới nhất (nên dùng, nhanh)</option>
              {rankModels(models)
                .filter((m) => m !== DEFAULT_MODEL)
                .map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
            </select>
            <span className="muted small">Bản "flash-lite" trả lời trong vài giây. Bản "flash" và "pro" có thể mất 30 giây trở lên với gói miễn phí.</span>
          </label>
        )}
      </div>
    </div>
  );
}
