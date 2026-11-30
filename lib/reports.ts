import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { reportLinks, reporters, reports, type Report } from "@/db/schema";
import { reportMessage } from "./messages";
import { sendAlert, sendMessage } from "./telegram";
import { addDays, formatZonedDateTime, zonedToday } from "./time";
import { isSameReport } from "./validation";

const MAX_TG_ATTEMPTS = 5;

export type LinkContext = {
  token: string;
  reporterId: number;
  reporterName: string;
  reportDate: string;
  report: Report | null;
  // Можно ли ещё отправить/редактировать отчёт
  editable: boolean;
};

// Сколько дней после даты отчёта его ещё можно редактировать (1 = только на следующий день)
const EDIT_GRACE_DAYS = 1;

// Отправленный отчёт можно править в свой день и на следующий (по Киеву)
export function isEditableDay(reportDate: string, now = new Date()): boolean {
  return zonedToday(now) <= addDays(reportDate, EDIT_GRACE_DAYS);
}

/**
 * Находит ссылку по токену. null — ссылки нет или она истекла.
 * Правила: отчёт за день можно править до конца этого дня (Kyiv);
 * если отчёта ещё нет — можно сдать с опозданием, пока ссылка жива.
 */
export async function getLinkContext(token: string): Promise<LinkContext | null> {
  const [row] = await db
    .select({
      token: reportLinks.token,
      reporterId: reportLinks.reporterId,
      reportDate: reportLinks.reportDate,
      expiresAt: reportLinks.expiresAt,
      reporterName: reporters.name,
    })
    .from(reportLinks)
    .innerJoin(reporters, eq(reporters.id, reportLinks.reporterId))
    .where(eq(reportLinks.token, token))
    .limit(1);

  if (!row || row.expiresAt.getTime() < Date.now()) return null;

  const [report] = await db
    .select()
    .from(reports)
    .where(and(eq(reports.reporterId, row.reporterId), eq(reports.reportDate, row.reportDate)))
    .limit(1);

  const editable = report ? isEditableDay(row.reportDate) : true;

  return {
    token: row.token,
    reporterId: row.reporterId,
    reporterName: row.reporterName,
    reportDate: row.reportDate,
    report: report ?? null,
    editable,
  };
}

/**
 * Сохраняет отчёт (insert или update) и отправляет его в Telegram.
 * Отчёт сохраняется даже если Telegram недоступен — его дошлёт retry-cron.
 */
export async function saveReport(
  ctx: LinkContext,
  input: { doneToday: string; problems: string | null },
): Promise<{ report: Report; delivered: boolean; unchanged: boolean }> {
  // Текст не изменился — ничего не пишем и не шлём повторно в Telegram
  if (ctx.report && isSameReport(ctx.report, input)) {
    return { report: ctx.report, delivered: ctx.report.tgStatus === "sent", unchanged: true };
  }

  const isUpdate = ctx.report !== null;

  const [report] = await db
    .insert(reports)
    .values({
      reporterId: ctx.reporterId,
      reportDate: ctx.reportDate,
      doneToday: input.doneToday,
      problems: input.problems,
    })
    .onConflictDoUpdate({
      target: [reports.reporterId, reports.reportDate],
      set: {
        doneToday: input.doneToday,
        problems: input.problems,
        updatedAt: new Date(),
        tgStatus: "pending",
        tgAttempts: 0,
      },
    })
    .returning();

  const delivered = await deliverReport(report, ctx.reporterName, isUpdate);
  return { report, delivered, unchanged: false };
}

// Отправка одного отчёта в чат отчётов + фиксация статуса в БД
async function deliverReport(report: Report, reporterName: string, isUpdate: boolean): Promise<boolean> {
  const text = reportMessage({
    date: report.reportDate,
    reporter: reporterName,
    doneToday: report.doneToday,
    problems: report.problems,
    submittedAt: formatZonedDateTime(report.updatedAt ?? report.submittedAt),
    isUpdate,
  });

  try {
    const messageId = await sendMessage(process.env.TG_REPORTS_CHAT_ID!, text);
    await db
      .update(reports)
      .set({ tgStatus: "sent", tgMessageId: messageId, tgAttempts: sql`${reports.tgAttempts} + 1` })
      .where(eq(reports.id, report.id));
    return true;
  } catch (err) {
    await db
      .update(reports)
      .set({ tgStatus: "failed", tgAttempts: sql`${reports.tgAttempts} + 1` })
      .where(eq(reports.id, report.id));
    await sendAlert(`Звіт #${report.id} (${reporterName}) не доставлено в Telegram`, err);
    return false;
  }
}

/**
 * Повторная отправка недоставленных отчётов (замена «тихих» падений в n8n).
 * Берём только pending/failed старше 2 минут, чтобы не пересечься с отправкой из формы.
 */
export async function retryFailedReports(): Promise<{ retried: number; delivered: number }> {
  const cutoff = new Date(Date.now() - 2 * 60 * 1000);
  const rows = await db
    .select({ report: reports, reporterName: reporters.name })
    .from(reports)
    .innerJoin(reporters, eq(reporters.id, reports.reporterId))
    .where(
      and(
        inArray(reports.tgStatus, ["pending", "failed"]),
        lt(reports.tgAttempts, MAX_TG_ATTEMPTS),
        lt(sql`coalesce(${reports.updatedAt}, ${reports.submittedAt})`, cutoff),
      ),
    );

  let delivered = 0;
  for (const { report, reporterName } of rows) {
    if (await deliverReport(report, reporterName, report.updatedAt !== null)) delivered++;
  }
  return { retried: rows.length, delivered };
}
