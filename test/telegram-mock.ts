import { vi } from "vitest";

type TgBody = { chat_id: string; text: string; parse_mode: string };
type TgReply = Record<string, unknown>;

/**
 * Подменяет global fetch ответами Telegram Bot API.
 * reply(body, n) — ответ на n-й вызов (с 1); по умолчанию ok с message_id = n.
 * Если reply бросает — имитируется сетевая ошибка.
 */
export function mockTelegram(reply?: (body: TgBody, n: number) => TgReply) {
  const calls: TgBody[] = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as TgBody;
    calls.push(body);
    const n = calls.length;
    return Response.json(reply ? reply(body, n) : { ok: true, result: { message_id: n } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

export const tgOk = (id = 1) => ({ ok: true, result: { message_id: id } });
export const tgError = (code: number, description = "error", retry_after?: number) => ({
  ok: false,
  error_code: code,
  description,
  ...(retry_after ? { parameters: { retry_after } } : {}),
});
