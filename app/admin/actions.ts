"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { reporters } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { dispatchLinks } from "@/lib/dispatch";
import { retryFailedReports } from "@/lib/reports";
import { checkPassword, createSessionValue, SESSION_COOKIE, SESSION_TTL_SEC } from "@/lib/session";
import { reporterSchema } from "@/lib/validation";

export type ActionState = { ok?: boolean; message?: string };

// --- Вход / выход ---

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const password = String(formData.get("password") ?? "");
  if (!(await checkPassword(password))) {
    // Небольшая задержка удорожает перебор пароля
    await new Promise((r) => setTimeout(r, 800));
    return { message: "Невірний пароль" };
  }
  (await cookies()).set(SESSION_COOKIE, await createSessionValue(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
  redirect("/admin");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

// --- Рассылка ---

export async function dispatchNow(): Promise<ActionState> {
  await requireAdmin();
  try {
    const res = await dispatchLinks({ force: true });
    revalidatePath("/admin");
    return res.status === "sent"
      ? { ok: true, message: `Надіслано посилань: ${res.count}` }
      : { message: "Немає активних співробітників" };
  } catch {
    return { message: "Помилка розсилки, деталі в алерт-чаті" };
  }
}

export async function retryNow(): Promise<ActionState> {
  await requireAdmin();
  const res = await retryFailedReports();
  revalidatePath("/admin");
  return { ok: true, message: `Повторено: ${res.retried}, доставлено: ${res.delivered}` };
}

// --- Сотрудники ---

export async function addReporter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = reporterSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { message: parsed.error.issues[0].message };
  await db.insert(reporters).values({ name: parsed.data.name, sortOrder: 100 });
  revalidatePath("/admin/reporters");
  return { ok: true };
}

export async function renameReporter(id: number, formData: FormData) {
  await requireAdmin();
  const parsed = reporterSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return;
  await db.update(reporters).set({ name: parsed.data.name }).where(eq(reporters.id, id));
  revalidatePath("/admin/reporters");
}

export async function toggleReporter(id: number, isActive: boolean) {
  await requireAdmin();
  await db.update(reporters).set({ isActive }).where(eq(reporters.id, id));
  revalidatePath("/admin/reporters");
}
