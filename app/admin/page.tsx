import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { reporters, reports, type Report } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatZonedDateTime, zonedToday } from "@/lib/time";
import { ActionButton } from "./ActionButton";
import { AdminNav } from "./AdminNav";
import { dispatchNow, retryNow } from "./actions";

// Отчёты за выбранный день + кто не сдал
export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <main className="mx-auto max-w-4xl px-5 py-6">
      <AdminNav active="reports" />
      <Suspense fallback={<p className="mt-8 text-muted">Завантаження…</p>}>
        <ReportsForDay searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ReportsForDay({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : zonedToday();

  const [people, dayReports] = await Promise.all([
    db.select().from(reporters).orderBy(asc(reporters.sortOrder), asc(reporters.id)),
    db.select().from(reports).where(eq(reports.reportDate, date)),
  ]);
  const byReporter = new Map(dayReports.map((r) => [r.reporterId, r]));
  // Показываем активных + неактивных, если они сдали отчёт в этот день
  const rows = people.filter((p) => p.isActive || byReporter.has(p.id));
  const missing = rows.filter((p) => !byReporter.has(p.id)).length;

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        {/* GET-форма: дата попадает в ?date= */}
        <form className="flex items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Дата</span>
            <input type="date" name="date" defaultValue={date} className="field py-2" />
          </label>
          <button className="btn-ghost">Показати</button>
        </form>
        <div className="flex flex-wrap gap-3">
          <ActionButton action={retryNow} label="Дослати в TG" pendingLabel="Надсилаємо…" />
          <ActionButton action={dispatchNow} label="Розіслати посилання" pendingLabel="Розсилаємо…" variant="primary" />
        </div>
      </div>

      <p className="mt-6 text-sm text-muted">
        Здали: <b className="text-ink">{rows.length - missing}</b> з {rows.length}
        {missing > 0 && <span className="text-danger"> · не здали: {missing}</span>}
      </p>

      <ul className="mt-3 space-y-3">
        {rows.map((p) => (
          <li key={p.id} className="rounded-xl border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{p.name}</span>
              <Status report={byReporter.get(p.id)} />
            </div>
            <ReportBody report={byReporter.get(p.id)} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Status({ report }: { report?: Report }) {
  if (!report) return <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs text-danger">не здано</span>;
  const tg =
    report.tgStatus === "sent"
      ? { text: "у TG ✓", cls: "bg-accent-soft text-accent" }
      : { text: report.tgStatus === "failed" ? "TG: помилка" : "TG: очікує", cls: "bg-amber-100 text-amber-800" };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs ${tg.cls}`}>{tg.text}</span>;
}

function ReportBody({ report }: { report?: Report }) {
  if (!report) return null;
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="whitespace-pre-wrap">{report.doneToday}</p>
      {report.problems && (
        <p className="whitespace-pre-wrap text-muted">
          <b className="font-medium">Проблеми:</b> {report.problems}
        </p>
      )}
      <p className="text-xs text-muted tabular-nums">
        {formatZonedDateTime(report.submittedAt)}
        {report.updatedAt && ` · оновлено ${formatZonedDateTime(report.updatedAt)}`}
      </p>
    </div>
  );
}
