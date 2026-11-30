import { isAuthorizedCron } from "@/lib/cron";
import { dispatchLinks } from "@/lib/dispatch";

// Вызывается Vercel Schedules: пн–пт 17:00 Europe/Kyiv (см. vercel.json)
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });
  try {
    return Response.json(await dispatchLinks());
  } catch {
    // Алерт уже отправлен внутри dispatchLinks
    return Response.json({ status: "error" }, { status: 500 });
  }
}
