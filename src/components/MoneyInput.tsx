import { useRef } from 'react';
import { groupDigits } from '../lib/money';

/**
 * Ô nhập tiền: bàn phím số, tự thêm dấu chấm ngăn nghìn.
 * Nút "000" gõ nhanh nghìn (bàn phím số của iPhone không có).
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
  const set = (text: string) => {
    const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
    onChange(digits ? Number(digits) : undefined);
  };
  return (
    <label className="money-field">
      {label}
      <span className="money-input">
        <input
          ref={ref}
          inputMode="numeric"
          value={value === undefined ? '' : groupDigits(value)}
          onChange={(e) => set(e.target.value)}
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
