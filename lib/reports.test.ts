import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db as appDb } from "@/db";
import { reportLinks, reports } from "@/db/schema";
import { resetDb, type TestDb } from "@/test/db";
import { mockTelegram, tgError } from "@/test/telegram-mock";
import { getLinkContext, retryFailedReports, saveReport } from "./reports";

// Реальный Postgres в памяти вместо Neon
vi.mock("@/db", async () => {
  const { createTestDb } = await import("@/test/db");
  return { db: await createTestDb() };
});
const db = appDb as unknown as TestDb;

// «Сейчас»: вторник 01.12.2026, 18:00 по Киеву
const NOW = new Date("2026-12-01T16:00:00Z");
const TODAY = "2026-12-01";
const YESTERDAY = "2026-11-30";
const DAY_BEFORE = "2026-11-29";
const JULIA = 1; // id из сид-миграции

// Ссылка для сотрудника на дату; по умолчанию живёт ещё 2 дня
async function addLink(token: string, reportDate: string, expiresAt = new Date(NOW.getTime() + 2 * 86400_000)) {
  await db.insert(reportLinks).values({ token, reporterId: JULIA, reportDate, expiresAt });
}

async function addReport(reportDate: string, extra: Partial<typeof reports.$inferInsert> = {}) {
  const [r] = await db
    .insert(reports)
    .values({ reporterId: JULIA, reportDate, doneToday: "done", ...extra })
    .returning();
  return r;
}

beforeEach(async () => {
  await resetDb(db);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getLinkContext: правила доступа", () => {
  it("неизвестный токен — null", async () => {
    expect(await getLinkContext("nope")).toBeNull();
  });

  it("истёкшая ссылка — null", async () => {
    await addLink("expired", YESTERDAY, new Date(NOW.getTime() - 1000));
    expect(await getLinkContext("expired")).toBeNull();
  });

  it("сегодня без отчёта — можно отправить", async () => {
    await addLink("t", TODAY);
    expect(await getLinkContext("t")).toMatchObject({ reporterName: "Юлія Безкровна", report: null, editable: true });
  });

  it("сегодня с отчётом — можно редактировать", async () => {
    await addLink("t", TODAY);
    await addReport(TODAY);
    expect(await getLinkContext("t")).toMatchObject({ editable: true });
  });

  it("вчера без отчёта — можно сдать с опозданием", async () => {
    await addLink("t", YESTERDAY);
    expect(await getLinkContext("t")).toMatchObject({ report: null, editable: true });
  });

  it("вчера с отчётом — на следующий день ещё можно редактировать", async () => {
    await addLink("t", YESTERDAY);
    await addReport(YESTERDAY);
    expect(await getLinkContext("t")).toMatchObject({ editable: true });
  });

  it("позавчера с отчётом — редактирование закрыто", async () => {
    await addLink("t", DAY_BEFORE);
    await addReport(DAY_BEFORE);
    expect(await getLinkContext("t")).toMatchObject({ editable: false });
  });
});

describe("saveReport", () => {
  async function ctx() {
    await addLink("t", TODAY).catch(() => {}); // ссылка могла быть создана раньше
    return (await getLinkContext("t"))!;
  }

  it("новый отчёт: сохраняется и уходит в чат отчётов", async () => {
    const { calls } = mockTelegram(() => ({ ok: true, result: { message_id: 10 } }));
    const res = await saveReport(await ctx(), { doneToday: "a < b", problems: null });

    expect(res).toMatchObject({ delivered: true, unchanged: false });
    expect(calls[0].chat_id).toBe("reports-chat");
    expect(calls[0].text).toContain("a &lt; b");
    expect(calls[0].text).not.toContain("Оновлено");
    const [row] = await db.select().from(reports);
    expect(row).toMatchObject({ tgStatus: "sent", tgMessageId: 10, tgAttempts: 1 });
  });

  it("правка с изменениями: перезапись + «Оновлено»", async () => {
    const { calls } = mockTelegram();
    await saveReport(await ctx(), { doneToday: "v1", problems: null });
    await saveReport(await ctx(), { doneToday: "v2", problems: "issue" });

    expect(calls).toHaveLength(2);
    expect(calls[1].text).toContain("Оновлено");
    const rows = await db.select().from(reports);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ doneToday: "v2", problems: "issue" });
    expect(rows[0].updatedAt).not.toBeNull();
  });

  it("правка без изменений: ничего не шлём", async () => {
    const { calls } = mockTelegram();
    await saveReport(await ctx(), { doneToday: "same", problems: null });
    const res = await saveReport(await ctx(), { doneToday: "same", problems: null });

    expect(res).toMatchObject({ unchanged: true, delivered: true });
    expect(calls).toHaveLength(1);
  });

  it("Telegram недоступен: отчёт сохранён со статусом failed", async () => {
    mockTelegram(() => tgError(403, "bot was kicked"));
    const res = await saveReport(await ctx(), { doneToday: "x", problems: null });

    expect(res.delivered).toBe(false);
    const [row] = await db.select().from(reports);
    expect(row).toMatchObject({ doneToday: "x", tgStatus: "failed", tgAttempts: 1 });
  });
});

describe("retryFailedReports", () => {
  const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

  it("досылает старые недоставленные, пропускает свежие и исчерпавшие попытки", async () => {
    const old = await addReport(TODAY, { tgStatus: "failed", tgAttempts: 1, submittedAt: minutesAgo(10) });
    const fresh = await addReport(YESTERDAY, { tgStatus: "pending", submittedAt: minutesAgo(1) });
    // отдельный сотрудник, чтобы не конфликтовать по (reporter_id, report_date)
    const exhausted = await addReport(TODAY, { reporterId: 2, tgStatus: "failed", tgAttempts: 5, submittedAt: minutesAgo(30) });

    const { calls } = mockTelegram();
    await expect(retryFailedReports()).resolves.toEqual({ retried: 1, delivered: 1 });
    expect(calls).toHaveLength(1);

    const status = async (id: number) => (await db.select().from(reports).where(eq(reports.id, id)))[0].tgStatus;
    expect(await status(old.id)).toBe("sent");
    expect(await status(fresh.id)).toBe("pending");
    expect(await status(exhausted.id)).toBe("failed");
  });
});
