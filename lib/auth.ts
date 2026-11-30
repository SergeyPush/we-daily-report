import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, verifySessionValue } from "./session";

// Data Access Layer: реальная проверка прав (proxy.ts — только оптимистичный редирект).
// Вызывать в каждой админ-странице и Server Action.
export async function requireAdmin(): Promise<void> {
  // Cache Components: проверка срока сессии использует Date.now(),
  // поэтому явно помечаем рендер как «только при запросе»
  await connection();
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionValue(value))) redirect("/admin/login");
}
