import { useEffect, useRef, useState } from 'react';
import { goongUsable, resolveSuggestion, suggestPlaces, type SearchResult, type Suggestion } from './geocode';

/**
 * Có Goong thì gợi ý ngay khi gõ (sau khi ngừng gõ một chút). Không có, hoặc Goong từ chối khoá,
 * thì phải bấm "Tìm": Nominatim không cho gợi ý theo từng chữ gõ.
 */
export const liveSearch = goongUsable;
const DELAY = 350;

/**
 * Trạng thái cho một ô tìm địa điểm: gợi ý khi gõ (Goong) hoặc khi bấm Tìm,
 * và lấy toạ độ khi chọn một gợi ý.
 */
export function usePlaceSearch(near?: { lat: number; lng: number }) {
  const [query, setQueryState] = useState('');
  const [results, setResults] = useState<Suggestion[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const ctrl = useRef<AbortController>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const nearRef = useRef(near);
  nearRef.current = near;

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      ctrl.current?.abort();
    },
    [],
  );

  async function search(text = query): Promise<Suggestion[] | undefined> {
    clearTimeout(timer.current);
    ctrl.current?.abort();
    const q = text.trim();
    if (!q) {
      setResults(undefined);
      return;
    }
    const c = (ctrl.current = new AbortController());
    setLoading(true);
    setError(undefined);
    try {
      const r = await suggestPlaces(q, c.signal, nearRef.current);
      if (c.signal.aborted) return;
      setResults(r);
      return r;
    } catch {
      if (!c.signal.aborted) setError('Không tìm được, kiểm tra mạng rồi thử lại.');
    } finally {
      if (ctrl.current === c) setLoading(false);
    }
  }

  /** Đổi chữ trong ô; có Goong thì tự gợi ý. Chuỗi là link thì không tìm. */
  function setQuery(text: string) {
    setQueryState(text);
    if (!liveSearch()) return;
    clearTimeout(timer.current);
    if (text.trim().length < 2 || /https?:\/\//.test(text)) {
      ctrl.current?.abort();
      setLoading(false);
      setResults(undefined);
      return;
    }
    timer.current = setTimeout(() => void search(text), DELAY);
  }

  /** Lấy toạ độ cho gợi ý đã chọn; lỗi thì báo và trả undefined */
  async function pick(s: Suggestion): Promise<SearchResult | undefined> {
    setLoading(true);
    setError(undefined);
    try {
      return await resolveSuggestion(s);
    } catch {
      setError('Không lấy được vị trí của nơi này, thử lại.');
    } finally {
      setLoading(false);
    }
  }

  function clear() {
    clearTimeout(timer.current);
    ctrl.current?.abort();
    setQueryState('');
    setResults(undefined);
    setError(undefined);
    setLoading(false);
  }

  return { query, setQuery, results, setResults, loading, error, search, pick, clear };
}
