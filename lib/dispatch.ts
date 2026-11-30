import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dispatches, reportLinks, reporters } from "@/db/schema";
import { linksMessage } from "./messages";
import { sendAlert, sendMessage } from "./telegram";
import { addDays, isDispatchTime, zonedToday } from "./time";
import { generateToken } from "./tokens";

// Сколько дней после даты отчёта ссылка остаётся рабочей (для опоздавших)
const LINK_TTL_DAYS = 2;

export type DispatchResult =
  | { status: "sent"; date: string; count: number }
  | { status: "skipped"; reason: "not-dispatch-time" | "already-sent" | "no-reporters" };

export function appUrl(): string {
  // На Vercel без явного APP_URL берём production-домен проекта
  const url =
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    "http://localhost:3000";
  return url.replace(/\/$/, "");
}

/**
 * Замена n8n "Link creator": создаёт персональные ссылки на сегодня
 * и отправляет их в группу. force=true — ручной запуск из админки
 * (игнорирует проверку времени и повторную отправку).
 */
export async function dispatchLinks({ force = false } = {}): Promise<DispatchResult> {
  const now = new Date();
  if (!force && !isDispatchTime(now)) return { status: "skipped", reason: "not-dispatch-time" };

  const date = zonedToday(now);

  // Идемпотентность: первая успешная вставка «захватывает» день
  const claimed = await db.insert(dispatches).values({ dispatchDate: date }).onConflictDoNothing().returning();
  if (claimed.length === 0 && !force) return { status: "skipped", reason: "already-sent" };

  try {
    const active = await db
      .select()
      .from(reporters)
      .where(eq(reporters.isActive, true))
      .orderBy(asc(reporters.sortOrder), asc(reporters.id));

    if (active.length === 0) {
      await db.delete(dispatches).where(eq(dispatches.dispatchDate, date));
      return { status: "skipped", reason: "no-reporters" };
    }

    // Создаём ссылки; если на сегодня ссылка уже есть — оставляем старую (она могла уйти в чат)
    const expiresAt = new Date(`${addDays(date, LINK_TTL_DAYS)}T23:59:59Z`);
    await db
      .insert(reportLinks)
      .values(active.map((r) => ({ token: generateToken(), reporterId: r.id, reportDate: date, expiresAt })))
      .onConflictDoNothing();

    const links = await db
      .select({ token: reportLinks.token, reporterId: reportLinks.reporterId })
      .from(reportLinks)
      .where(eq(reportLinks.reportDate, date));
    const tokenByReporter = new Map(links.map((l) => [l.reporterId, l.token]));

    const base = appUrl();
    const items = active.map((r) => ({ name: r.name, url: `${base}/r/${tokenByReporter.get(r.id)}` }));

    const messageId = await sendMessage(process.env.TG_LINKS_CHAT_ID!, linksMessage(items));
    await db.update(dispatches).set({ tgMessageId: messageId, sentAt: new Date() }).where(eq(dispatches.dispatchDate, date));

    return { status: "sent", date, count: items.length };
  } catch (err) {
    // Снимаем «захват» дня (только если захватили сами), чтобы рассылку можно было повторить
    if (claimed.length > 0) {
      await db.delete(dispatches).where(eq(dispatches.dispatchDate, date)).catch(() => {});
    }
    await sendAlert("Не вдалося розіслати посилання", err);
    throw err;
  }
}
