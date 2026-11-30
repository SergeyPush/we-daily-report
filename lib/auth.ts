import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionValue } from "./session";

// Data Access Layer: реальная проверка прав (proxy.ts — только оптимистичный редирект).
// Вызывать в каждой админ-странице и Server Action.
export async function requireAdmin(): Promise<void> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionValue(value))) redirect("/admin/login");
}
