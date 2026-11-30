import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockTelegram, tgError, tgOk } from "@/test/telegram-mock";
import { sendMessage } from "./telegram";

describe("sendMessage", () => {
  beforeEach(() => {
    // Фейковые таймеры: backoff и retry_after не тормозят тесты
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Запускает sendMessage, прокручивая таймеры до завершения
  async function run(text = "hi") {
    const p = sendMessage("chat-1", text);
    p.catch(() => {}); // ошибку проверяем ниже, не даём ей стать unhandled
    await vi.runAllTimersAsync();
    return p;
  }

  it("успех: возвращает message_id и шлёт HTML без превью", async () => {
    const { calls } = mockTelegram(() => tgOk(42));
    await expect(run()).resolves.toBe(42);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ chat_id: "chat-1", parse_mode: "HTML", link_preview_options: { is_disabled: true } });
  });

  it("4xx (кроме 429) не повторяется", async () => {
    const { calls } = mockTelegram(() => tgError(400, "Bad Request: chat not found"));
    await expect(run()).rejects.toThrow("Telegram 400: Bad Request: chat not found");
    expect(calls).toHaveLength(1);
  });

  it("5xx повторяется и может закончиться успехом", async () => {
    const { calls } = mockTelegram((_, n) => (n === 1 ? tgError(502, "Bad Gateway") : tgOk(7)));
    await expect(run()).resolves.toBe(7);
    expect(calls).toHaveLength(2);
  });

  it("429 ждёт retry_after и повторяет", async () => {
    const { calls } = mockTelegram((_, n) => (n === 1 ? tgError(429, "Too Many Requests", 3) : tgOk(8)));
    const p = sendMessage("chat-1", "hi");
    await vi.advanceTimersByTimeAsync(2999);
    expect(calls).toHaveLength(1); // ещё ждём
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe(8);
    expect(calls).toHaveLength(2);
  });

  it("сетевые ошибки: 3 попытки, затем ошибка", async () => {
    const { calls } = mockTelegram(() => {
      throw new TypeError("fetch failed");
    });
    await expect(run()).rejects.toThrow("fetch failed");
    expect(calls).toHaveLength(3);
  });

  it("обрезает сообщение до лимита Telegram (4096)", async () => {
    const { calls } = mockTelegram();
    await run("x".repeat(5000));
    expect(calls[0].text).toHaveLength(4096);
    expect(calls[0].text.endsWith("…")).toBe(true);
  });
});
