// Trang "Hướng dẫn sử dụng": hiển thị HUONG-DAN.md ở thư mục gốc. Sửa file đó là trang này đổi theo.
import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import guideText from '../../HUONG-DAN.md?raw';
import { BlockView, parseMarkdown } from '../lib/markdown';

export default function Guide() {
  const blocks = useMemo(() => parseMarkdown(guideText), []);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // Tiêu đề # của file trùng với tiêu đề trang nên không hiện lại
  const title = blocks.find((b) => b.type === 'h' && b.level === 1);
  const sections = blocks.filter((b) => b.type === 'h' && b.level === 2);

  // Cuộn tới mục: dùng ?muc=... vì địa chỉ trang đã dùng dấu # cho HashRouter
  const goTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    navigate(`/guide?muc=${encodeURIComponent(id)}`, { replace: true });
  };
  useEffect(() => {
    const id = params.get('muc');
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
    // Chỉ khi mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="page guide">
      <header className="topbar">
        <Link to="/" className="back icon" aria-label="Về danh sách chuyến đi">
          ‹
        </Link>
        <div className="title">
          <h1>📖 Hướng dẫn sử dụng</h1>
        </div>
      </header>

      <nav className="guide-toc" aria-label="Mục lục">
        {sections.map(
          (s) =>
            s.type === 'h' && (
              <button key={s.id} onClick={() => goTo(s.id)}>
                {s.text}
              </button>
            ),
        )}
      </nav>

      <article className="guide-body">
        {blocks.map((b, n) => (b === title ? null : <BlockView key={n} block={b} onAnchor={goTo} />))}
      </article>

      <button className="btn guide-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        ↑ Về mục lục
      </button>
    </div>
  );
}
