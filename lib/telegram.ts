import "server-only";
import { escapeHtml } from "./html";

// Лимит Telegram на длину сообщения
const TG_MAX_LENGTH = 4096;

type TgResponse =
  | { ok: true; result: { message_id: number } }
  | { ok: false; error_code: number; description: string; parameters?: { retry_after?: number } };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Отправка сообщения через Bot API с повторами.
 * 3 попытки, backoff 0.5/1/2 с; на 429 ждём retry_after.
 * Возвращает message_id или бросает ошибку.
 */
export async function sendMessage(chatId: string, html: string, attempts = 3): Promise<number> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");

  // Обрезаем слишком длинные сообщения, чтобы Telegram не отклонил их
  const text = html.length > TG_MAX_LENGTH ? html.slice(0, TG_MAX_LENGTH - 1) + "…" : html;

  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as TgResponse;
      if (data.ok) return data.result.message_id;

      lastError = new Error(`Telegram ${data.error_code}: ${data.description}`);
      // 4xx (кроме 429) повторять бессмысленно: неверный чат, разметка и т.п.
      if (data.error_code >= 400 && data.error_code < 500 && data.error_code !== 429) break;
      if (data.error_code === 429 && data.parameters?.retry_after) {
        await sleep(data.parameters.retry_after * 1000);
        continue;
      }
    } catch (err) {
      lastError = err; // сетевая ошибка
    }
    if (i < attempts - 1) await sleep(500 * 2 ** i);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

// Алерт об ошибке в служебный чат. Никогда не бросает: алерт не должен ронять основной поток
export async function sendAlert(context: string, err: unknown): Promise<void> {
  const chatId = process.env.TG_ALERTS_CHAT_ID;
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[alert] ${context}:`, err);
  if (!chatId) return;
  try {
    await sendMessage(chatId, `⚠️ <b>daily-report</b>: ${escapeHtml(context)}\n<pre>${escapeHtml(message)}</pre>`, 1);
  } catch (e) {
    console.error("[alert] failed to deliver alert", e);
  }
}
