import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { groupDigits } from '../lib/money';

/** Vị trí con trỏ ngay sau chữ số thứ `n` (không tính dấu chấm) trong chuỗi đã định dạng */
function caretAfterDigits(text: string, n: number) {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i]) && ++seen === n) return i + 1;
  }
  return text.length;
}

/**
 * Ô nhập tiền: bàn phím số, tự thêm dấu chấm ngăn nghìn.
 * Nút "000" gõ nhanh nghìn (bàn phím số của iPhone không có).
 * Sửa ở giữa số vẫn giữ đúng chỗ con trỏ; xoá ngay sau dấu chấm thì xoá chữ số trước nó.
 */
export default function MoneyInput({
  label,
  value,
  onChange,
  autoFocus,
  hint,
}: {
  label: string;
  value?: number;
  onChange: (v: number | undefined) => void;
  autoFocus?: boolean;
  hint?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  /** Số chữ số đứng trước con trỏ, để đặt lại con trỏ sau khi định dạng lại */
  const digitsBeforeCaret = useRef<number>(undefined);
  const text = value === undefined ? '' : groupDigits(value);

  useLayoutEffect(() => {
    const input = ref.current;
    const n = digitsBeforeCaret.current;
    if (!input || n === undefined || document.activeElement !== input) return;
    digitsBeforeCaret.current = undefined;
    const pos = caretAfterDigits(input.value, n);
    input.setSelectionRange(pos, pos);
  });

  const set = (raw: string, caret: number) => {
    // Bỏ số 0 ở đầu thì con trỏ cũng lùi theo
    const before = raw.slice(0, caret).replace(/\D/g, '');
    const all = raw.replace(/\D/g, '');
    const trimmed = all.replace(/^0+(?=\d)/, '');
    const digits = trimmed.slice(0, 13);
    digitsBeforeCaret.current = Math.min(digits.length, Math.max(0, before.length - (all.length - trimmed.length)));
    onChange(digits ? Number(digits) : undefined);
  };

  // Xoá qua dấu chấm: xoá luôn chữ số bên cạnh, không đứng yên
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const { selectionStart: s, selectionEnd: end, value: v } = input;
    if (s === null || s !== end) return;
    if (e.key === 'Backspace' && s > 0 && v[s - 1] === '.') input.setSelectionRange(s - 1, s - 1);
    if (e.key === 'Delete' && v[s] === '.') input.setSelectionRange(s + 1, s + 1);
  };

  return (
    <label className="money-field">
      {label}
      <span className="money-input">
        <input
          ref={ref}
          inputMode="numeric"
          value={text}
          onChange={(e) => set(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onKeyDown={onKeyDown}
          placeholder="0"
          autoFocus={autoFocus}
          enterKeyHint="done"
        />
        <span className="unit">đ</span>
        <button
          type="button"
          className="btn small"
          disabled={!value}
          onClick={() => {
            onChange((value ?? 0) * 1000);
            ref.current?.focus();
          }}
        >
          000
        </button>
      </span>
      {hint && <span className="muted small">{hint}</span>}
    </label>
  );
}
