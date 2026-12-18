// Hiển thị markdown đơn giản (đủ cho HUONG-DAN.md): tiêu đề, đoạn, danh sách lồng nhau, bảng,
// trích dẫn, đường kẻ, ảnh chụp màn hình; trong dòng: **đậm**, *nghiêng*, `mã`, [link](...). Không dùng thư viện ngoài.
import type { ReactNode } from 'react';

export type Block =
  | { type: 'h'; level: 1 | 2 | 3; text: string; id: string }
  | { type: 'p'; text: string }
  | { type: 'hr' }
  | { type: 'quote'; lines: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'list'; list: List }
  | { type: 'img'; images: { alt: string; src: string }[] };

type List = { ordered: boolean; items: { text: string; children?: List }[] };

/** Mã neo của tiêu đề, giống GitHub: "6. Gửi cho người đi cùng" → "6-gửi-cho-người-đi-cùng" */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

const LIST_RE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
/** Dòng chỉ có một ảnh: ![chú thích](đường dẫn) */
const IMG_RE = /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;

/** Ảnh trong HUONG-DAN.md viết "public/huong-dan/x.jpg" để xem được trên GitHub;
 *  trong app thư mục public/ được phục vụ ở gốc trang. */
export function imageUrl(src: string): string {
  if (/^(https?:|data:)/.test(src)) return src;
  return import.meta.env.BASE_URL + src.replace(/^(\.\/)?public\//, '');
}
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ type: 'h', level: h[1].length as 1 | 2 | 3, text: h[2], id: slugify(h[2]) });
      i++;
    } else if (IMG_RE.test(line)) {
      // Các dòng ảnh liền nhau gom thành một dải ảnh
      const images: { alt: string; src: string }[] = [];
      for (let m = IMG_RE.exec(lines[i] ?? ''); m; m = IMG_RE.exec(lines[i] ?? '')) {
        images.push({ alt: m[1], src: imageUrl(m[2]) });
        i++;
      }
      blocks.push({ type: 'img', images });
    } else if (/^-{3,}\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
    } else if (line.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', lines: quote });
    } else if (line.trim().startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        // Bỏ dòng phân cách |---|---|
        if (!/^\s*\|[\s|:-]+\|\s*$/.test(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', head: rows[0] ?? [], rows: rows.slice(1) });
    } else if (LIST_RE.test(line)) {
      const start = i;
      while (i < lines.length && (LIST_RE.test(lines[i]) || (/^\s+\S/.test(lines[i]) && i > start))) i++;
      blocks.push({ type: 'list', list: parseList(lines.slice(start, i)) });
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>|\||-{3,}\s*$)/.test(lines[i]) && !LIST_RE.test(lines[i]) && !IMG_RE.test(lines[i])) para.push(lines[i++].trim());
      blocks.push({ type: 'p', text: para.join(' ') });
    }
  }
  return blocks;
}

/** Danh sách lồng nhau theo độ thụt đầu dòng */
function parseList(lines: string[]): List {
  const root: List = { ordered: /^\s*\d+\./.test(lines[0]), items: [] };
  const stack: { indent: number; list: List }[] = [{ indent: (LIST_RE.exec(lines[0])?.[1] ?? '').length, list: root }];
  for (const line of lines) {
    const m = LIST_RE.exec(line);
    if (!m) {
      // Dòng nối tiếp của mục trước
      const top = stack[stack.length - 1].list;
      const last = top.items[top.items.length - 1];
      if (last) last.text += ' ' + line.trim();
      continue;
    }
    const indent = m[1].length;
    while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();
    let top = stack[stack.length - 1];
    if (indent > top.indent) {
      const parent = top.list.items[top.list.items.length - 1];
      if (parent) {
        parent.children = { ordered: /\d/.test(m[2]), items: [] };
        stack.push({ indent, list: parent.children });
        top = stack[stack.length - 1];
      }
    }
    top.list.items.push({ text: m[3] });
  }
  return root;
}

/** Định dạng trong dòng. onAnchor: bấm link "#muc" thì cuộn tới mục đó thay vì đổi địa chỉ trang. */
export function inline(text: string, onAnchor: (id: string) => void): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*([^*\s][^*]*?)\*/g;
  let last = 0;
  let k = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<b key={k++}>{inline(m[1], onAnchor)}</b>);
    else if (m[2] !== undefined) out.push(<code key={k++}>{m[2]}</code>);
    else if (m[3] !== undefined) {
      const href = m[4];
      out.push(
        href.startsWith('#') ? (
          <a
            key={k++}
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onAnchor(decodeURIComponent(href.slice(1)));
            }}
          >
            {m[3]}
          </a>
        ) : (
          <a key={k++} href={href} target="_blank" rel="noreferrer">
            {m[3]}
          </a>
        ),
      );
    } else out.push(<i key={k++}>{inline(m[5], onAnchor)}</i>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function ListView({ list, onAnchor }: { list: List; onAnchor: (id: string) => void }) {
  const items = list.items.map((it, n) => (
    <li key={n}>
      {inline(it.text, onAnchor)}
      {it.children && <ListView list={it.children} onAnchor={onAnchor} />}
    </li>
  ));
  return list.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
}

export function BlockView({ block, onAnchor }: { block: Block; onAnchor: (id: string) => void }) {
  switch (block.type) {
    case 'h': {
      const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3';
      return <Tag id={block.id}>{inline(block.text, onAnchor)}</Tag>;
    }
    case 'p':
      return <p>{inline(block.text, onAnchor)}</p>;
    case 'hr':
      return <hr />;
    case 'quote':
      return (
        <blockquote>
          {block.lines.map((l, n) => (
            <p key={n}>{inline(l, onAnchor)}</p>
          ))}
        </blockquote>
      );
    case 'table':
      return (
        <div className="md-table">
          <table>
            <thead>
              <tr>
                {block.head.map((c, n) => (
                  <th key={n}>{inline(c, onAnchor)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, n) => (
                <tr key={n}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c, onAnchor)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'list':
      return <ListView list={block.list} onAnchor={onAnchor} />;
    case 'img':
      return (
        <div className={`md-figs${block.images.length > 1 ? ' many' : ''}`}>
          {block.images.map((im, n) => (
            <figure key={n}>
              {/* Bấm ảnh để xem cỡ thật */}
              <a href={im.src} target="_blank" rel="noreferrer">
                <img src={im.src} alt={im.alt} loading="lazy" width={375} height={812} />
              </a>
              {im.alt && <figcaption>{im.alt}</figcaption>}
            </figure>
          ))}
        </div>
      );
  }
}
