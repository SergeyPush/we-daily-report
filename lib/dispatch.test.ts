import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db as appDb } from "@/db";
import { dispatches, reportLinks, reporters } from "@/db/schema";
import { resetDb, type TestDb } from "@/test/db";
import { mockTelegram, tgError } from "@/test/telegram-mock";
import { dispatchLinks } from "./dispatch";

// Реальный Postgres в памяти вместо Neon
vi.mock("@/db", async () => {
  const { createTestDb } = await import("@/test/db");
  return { db: await createTestDb() };
});
const db = appDb as unknown as TestDb;

// Вторник 01.12.2026, 17:05 по Киеву (UTC+2)
const TUESDAY_17 = new Date("2026-12-01T15:05:00Z");

describe("dispatchLinks", () => {
  beforeEach(async () => {
    await resetDb(db);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TUESDAY_17);
    vi.spyOn(console, "error").mockImplementation(() => {}); // алерты пишут в лог
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("вне времени рассылки ничего не делает", async () => {
    vi.setSystemTime(new Date("2026-12-05T15:05:00Z")); // суббота
    const { calls } = mockTelegram();
    await expect(dispatchLinks()).resolves.toEqual({ status: "skipped", reason: "not-dispatch-time" });
    expect(calls).toHaveLength(0);
  });

  it("рассылает ссылки всем активным в группу ссылок", async () => {
    const { calls } = mockTelegram(() => ({ ok: true, result: { message_id: 555 } }));
    await expect(dispatchLinks()).resolves.toEqual({ status: "sent", date: "2026-12-01", count: 4 });

    expect(calls).toHaveLength(1);
    expect(calls[0].chat_id).toBe("links-chat");
    expect(calls[0].text.match(/<a href="https:\/\/test\.app\/r\/[\w-]{43}">/g)).toHaveLength(4);
    expect(calls[0].text).toContain("Юлія Безкровна");

    const links = await db.select().from(reportLinks);
    expect(links).toHaveLength(4);
    expect(links.every((l) => l.reportDate === "2026-12-01")).toBe(true);
    const [d] = await db.select().from(dispatches);
    expect(d).toMatchObject({ dispatchDate: "2026-12-01", tgMessageId: 555 });
  });

  it("повторный вызов в тот же день не шлёт второй раз", async () => {
    const { calls } = mockTelegram();
    await dispatchLinks();
    await expect(dispatchLinks()).resolves.toEqual({ status: "skipped", reason: "already-sent" });
    expect(calls).toHaveLength(1);
  });

  it("force отправляет повторно с теми же ссылками", async () => {
    const { calls } = mockTelegram();
    await dispatchLinks();
    await expect(dispatchLinks({ force: true })).resolves.toMatchObject({ status: "sent" });
    expect(calls).toHaveLength(2);
    expect(calls[1].text).toBe(calls[0].text); // токены не пересоздаются
    expect(await db.select().from(reportLinks)).toHaveLength(4);
  });

  it("ошибка Telegram снимает отметку дня — следующий запуск повторит рассылку", async () => {
    mockTelegram(() => tgError(400, "chat not found"));
    await expect(dispatchLinks()).rejects.toThrow("chat not found");
    expect(await db.select().from(dispatches)).toHaveLength(0);

    const { calls } = mockTelegram();
    await expect(dispatchLinks()).resolves.toMatchObject({ status: "sent" });
    expect(calls).toHaveLength(1);
  });

  it("неактивные сотрудники не получают ссылку", async () => {
    await db.update(reporters).set({ isActive: false }).where(eq(reporters.name, "Ірина"));
    const { calls } = mockTelegram();
    await expect(dispatchLinks()).resolves.toMatchObject({ count: 3 });
    expect(calls[0].text).not.toContain("Ірина");
  });

  it("никого нет — пропуск, день не помечается", async () => {
    await db.update(reporters).set({ isActive: false });
    const { calls } = mockTelegram();
    await expect(dispatchLinks()).resolves.toEqual({ status: "skipped", reason: "no-reporters" });
    expect(calls).toHaveLength(0);
    expect(await db.select().from(dispatches)).toHaveLength(0);
  });
});

