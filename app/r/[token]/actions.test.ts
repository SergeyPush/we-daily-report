import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db as appDb } from "@/db";
import { reportLinks } from "@/db/schema";
import { resetDb, type TestDb } from "@/test/db";
import { mockTelegram } from "@/test/telegram-mock";
import { submitReport } from "./actions";

// Реальный Postgres в памяти вместо Neon
vi.mock("@/db", async () => {
  const { createTestDb } = await import("@/test/db");
  return { db: await createTestDb() };
});
const db = appDb as unknown as TestDb;

// «Сейчас»: вторник 01.12.2026, 18:00 по Киеву
const NOW = new Date("2026-12-01T16:00:00Z");

function form(token: string, doneToday = "done", problems = "") {
  const fd = new FormData();
  fd.set("token", token);
  fd.set("doneToday", doneToday);
  fd.set("problems", problems);
  return fd;
}

async function addLink(token: string, reportDate: string) {
  await db.insert(reportLinks).values({
    token,
    reporterId: 1,
    reportDate,
    expiresAt: new Date(NOW.getTime() + 2 * 86400_000),
  });
}

describe("submitReport: можно ли редактировать после отправки", () => {
  beforeEach(async () => {
    await resetDb(db);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    mockTelegram();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("отчёт за сегодня — кнопка «Редагувати» доступна", async () => {
    await addLink("today-token-123", "2026-12-01");
    const res = await submitReport({ status: "idle" }, form("today-token-123"));
    expect(res).toMatchObject({ status: "success", canEdit: true });
  });

  it("отчёт за вчера — на следующий день ещё можно редактировать", async () => {
    await addLink("yday-token-1234", "2026-11-30");
    const res = await submitReport({ status: "idle" }, form("yday-token-1234"));
    expect(res).toMatchObject({ status: "success", canEdit: true });

    const edit = await submitReport({ status: "idle" }, form("yday-token-1234", "changed"));
    expect(edit).toMatchObject({ status: "success", canEdit: true });
  });

  it("опоздавший отчёт за позавчера — редактирование закрыто", async () => {
    await addLink("late-token-1234", "2026-11-29");
    const res = await submitReport({ status: "idle" }, form("late-token-1234"));
    expect(res).toMatchObject({ status: "success", canEdit: false });

    // И повторная отправка действительно отклоняется
    const again = await submitReport({ status: "idle" }, form("late-token-1234", "changed"));
    expect(again).toMatchObject({ status: "error", message: "Звіт за цей день уже не можна змінити" });
  });
});
