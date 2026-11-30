import { isAuthorizedCron } from "@/lib/cron";
import { retryFailedReports } from "@/lib/reports";

// Повторная отправка отчётов, которые не дошли до Telegram (каждые 15 мин)
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await retryFailedReports());
}
