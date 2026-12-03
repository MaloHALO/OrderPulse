import { ApiError } from "./api";

/**
 * Преобразует ошибку DRF в карту «поле → текст» для показа в формах.
 * DRF возвращает {field: ["msg"]} или {detail: "msg"}.
 */
export function fieldErrors(e: unknown): Record<string, string> {
  if (e instanceof ApiError) {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(e.detail)) {
      if (Array.isArray(value)) out[key] = value.join(" ");
      else if (typeof value === "string") out[key] = value;
      else out[key] = JSON.stringify(value);
    }
    if (Object.keys(out).length === 0) out.detail = e.message;
    return out;
  }
  if (e instanceof Error) return { detail: e.message };
  return { detail: "Неизвестная ошибка" };
}
