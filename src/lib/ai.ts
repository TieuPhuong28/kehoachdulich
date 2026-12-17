// Gọi Google Gemini thẳng từ trình duyệt bằng API key miễn phí của người dùng.
// Key chỉ lưu trên máy này (localStorage), không nằm trong file sao lưu.
// Gửi key bằng header x-goog-api-key để key không nằm trên đường link.

const API = 'https://generativelanguage.googleapis.com/v1beta';
const KEY = 'ai:gemini-key';
const MODEL = 'ai:gemini-model';
/**
 * Bí danh luôn trỏ tới bản Flash-Lite mới nhất. Thử thật (12/2026) với key miễn phí:
 * flash-lite trả lời ~2–7 giây; bản flash đầy đủ mất ~30 giây trở lên kể cả câu ngắn.
 */
export const DEFAULT_MODEL = 'gemini-flash-lite-latest';

export const getAiKey = () => localStorage.getItem(KEY) ?? '';
export const setAiKey = (key: string) => (key.trim() ? localStorage.setItem(KEY, key.trim()) : localStorage.removeItem(KEY));
export const getAiModel = () => localStorage.getItem(MODEL) || DEFAULT_MODEL;
export const setAiModel = (m: string) => localStorage.setItem(MODEL, m);
export const hasAiKey = () => !!getAiKey();

export class AiError extends Error {}

function explain(status: number, message = ''): string {
  const detail = message ? ` (Google: ${message.slice(0, 200)})` : '';
  if (status === 400 && /api key/i.test(message)) return 'API key không đúng. Vào Cài đặt kiểm tra lại key.';
  if (status === 400 && /location|region|country/i.test(message)) return `Gemini chưa hỗ trợ dùng miễn phí ở khu vực này.${detail}`;
  if (status === 403) return `Key không có quyền dùng Gemini. Tạo key mới tại aistudio.google.com/apikey.${detail}`;
  if (status === 404) return `Không tìm thấy mô hình AI này. Vào Cài đặt chọn mô hình khác.${detail}`;
  if (status === 429 && /limit:\s*0\b/.test(message)) return `Mô hình này không có lượt miễn phí. Vào Cài đặt chọn bản "flash" khác.${detail}`;
  if (status === 429) return 'Đã dùng hết lượt miễn phí lúc này. Đợi một lúc (hoặc sang ngày mai) rồi thử lại.';
  if (status >= 500) return 'AI của Google đang quá tải (thường chỉ vài phút). Thử lại sau ít phút.';
  return `AI trả lỗi (${status}).${detail}`;
}

/** Lỗi do mô hình (không có / không có lượt miễn phí): đổi sang mô hình khác có thể chạy được */
class ModelError extends Error {}
/** Mô hình đang quá tải (503), thường chỉ tạm thời: thử lại hoặc tạm dùng mô hình khác */
class BusyError extends ModelError {}

async function call(path: string, init: RequestInit & { key?: string; timeoutMs?: number } = {}) {
  const key = init.key ?? getAiKey();
  if (!key) throw new AiError('Chưa có API key. Vào Cài đặt để dán key Gemini miễn phí.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 90000);
  try {
    const res = await fetch(`${API}/${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg: string = data?.error?.message ?? '';
      if (res.status === 404 || (res.status === 429 && /limit:\s*0\b/.test(msg))) throw new ModelError(explain(res.status, msg));
      if (res.status === 503 || res.status === 500) throw new BusyError(explain(res.status, msg));
      throw new AiError(explain(res.status, msg));
    }
    return data;
  } catch (e) {
    if (e instanceof AiError || e instanceof ModelError) throw e;
    if ((e as Error).name === 'AbortError') throw new AiError('AI trả lời quá lâu. Thử lại nhé.');
    throw new AiError('Không kết nối được AI. Kiểm tra mạng rồi thử lại.');
  } finally {
    clearTimeout(timer);
  }
}

/** Các mô hình dùng được với key này (để chọn trong Cài đặt). Dùng luôn để kiểm tra key. */
export async function listModels(key?: string): Promise<string[]> {
  const data = await call('models?pageSize=200', { key, timeoutMs: 15000 }).catch((e) => {
    throw e instanceof ModelError ? new AiError(e.message) : e;
  });
  const models = (data.models ?? []) as { name: string; supportedGenerationMethods?: string[] }[];
  return models
    .filter(
      (m) =>
        m.supportedGenerationMethods?.includes('generateContent') &&
        /gemini/.test(m.name) &&
        /(flash|pro)/.test(m.name) &&
        !/(embedding|image|tts|audio|live|vision|transcribe|banana|robotics|computer-use|customtools)/.test(m.name),
    )
    .map((m) => m.name.replace(/^models\//, ''));
}

/**
 * Xếp các mô hình nên thử: bản "flash-lite" (nhanh nhất với gói miễn phí) mới nhất trước,
 * rồi flash, cuối cùng các bản khác. Bản thử nghiệm xếp sau.
 */
export function rankModels(models: string[]): string[] {
  const version = (m: string) => Number(m.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const score = (m: string) =>
    (m === DEFAULT_MODEL ? 1000 : 0) +
    (/flash-lite/.test(m) ? 500 : /flash/.test(m) ? 300 : 0) +
    (/(preview|exp|thinking|latest)/.test(m) && m !== DEFAULT_MODEL ? -200 : 0) +
    version(m) * 10;
  return [...new Set(models)].sort((a, b) => score(b) - score(a));
}

/** Kiểu dữ liệu trả về theo chuẩn của Gemini (OpenAPI rút gọn) */
export type Schema =
  | { type: 'STRING'; enum?: string[]; description?: string }
  | { type: 'INTEGER' | 'NUMBER' | 'BOOLEAN'; description?: string }
  | { type: 'ARRAY'; items: Schema; description?: string }
  | { type: 'OBJECT'; properties: Record<string, Schema>; required?: string[]; description?: string };

async function generateWith<T>(model: string, system: string, prompt: string, schema?: Schema): Promise<T | string> {
  const data = await call(`models/${model}:generateContent`, {
    method: 'POST',
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: schema ? { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.7 } : { temperature: 0 },
    }),
  });
  const cand = data.candidates?.[0];
  const text: string | undefined = cand?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('');
  if (!text) {
    if (data.promptFeedback?.blockReason || cand?.finishReason === 'SAFETY') throw new AiError('AI từ chối trả lời yêu cầu này.');
    throw new AiError('AI không trả lời. Thử lại nhé.');
  }
  if (!schema) return text;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError('AI trả lời không đúng định dạng. Thử lại nhé.');
  }
}

/**
 * Gọi AI bằng mô hình đã chọn. Mô hình không có hoặc hết lượt miễn phí thì tự thử
 * các bản flash khác, và nhớ bản chạy được cho lần sau.
 */
async function withFallback<T>(run: (model: string) => Promise<T>): Promise<T> {
  const first = getAiModel();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    return await run(first);
  } catch (e) {
    if (!(e instanceof ModelError)) throw e;
    // Quá tải: đợi chút rồi thử lại đúng mô hình đó một lần
    if (e instanceof BusyError) {
      await wait(2000);
      try {
        return await run(first);
      } catch (e2) {
        if (!(e2 instanceof ModelError)) throw e2;
      }
    }
    const others = rankModels(await listModels()).filter((m) => m !== first).slice(0, 4);
    for (const m of others) {
      try {
        const result = await run(m);
        // Mô hình cũ hỏng hẳn thì đổi luôn; chỉ quá tải thì lần sau vẫn dùng lại mô hình cũ
        if (!(e instanceof BusyError)) setAiModel(m);
        return result;
      } catch (e2) {
        if (!(e2 instanceof ModelError)) throw e2;
      }
    }
    throw new AiError(e.message);
  }
}

/** Hỏi AI và nhận về JSON đúng khuôn `schema`. */
export async function generateJSON<T>(system: string, prompt: string, schema: Schema): Promise<T> {
  return withFallback((m) => generateWith<T>(m, system, prompt, schema) as Promise<T>);
}

/** Hỏi thử một câu ngắn để chắc key + mô hình dùng được. Trả về tên mô hình chạy được. */
export async function testAi(): Promise<string> {
  await withFallback((m) => generateWith<string>(m, 'Trả lời đúng một từ.', 'Nói "OK".'));
  return getAiModel();
}
