import { Suspense } from "react";
import { connection } from "next/server";
import { getLinkContext } from "@/lib/reports";
import { ReportForm } from "./ReportForm";

// Страница отчёта по персональной ссылке.
// Статичная «рамка» отдаётся сразу, данные по токену стримятся внутри Suspense (Cache Components).
export default function ReportPage({ params }: PageProps<"/r/[token]">) {
  return (
    <main className="mx-auto max-w-xl px-5 py-8 sm:py-14">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">WisExpert</p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Щоденний звіт</h1>
      <Suspense fallback={<Skeleton />}>
        <ReportContent params={params} />
      </Suspense>
    </main>
  );
}

async function ReportContent({ params }: { params: PageProps<"/r/[token]">["params"] }) {
  const { token } = await params;
  // Проверка срока ссылки и «сегодня» зависят от текущего времени — только при запросе
  await connection();
  const ctx = await getLinkContext(token);

  if (!ctx) {
    return (
      <Notice title="Посилання недійсне">
        Можливо, воно застаріло. Скористайтеся свіжим посиланням із Telegram.
      </Notice>
    );
  }

  return (
    <>
      {/* Имя и дата фиксированы ссылкой — не редактируются */}
      <dl className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-line bg-card p-4 text-sm">
        <div>
          <dt className="text-muted">Репортер</dt>
          <dd className="mt-0.5 font-medium">{ctx.reporterName}</dd>
        </div>
        <div>
          <dt className="text-muted">Дата</dt>
          <dd className="mt-0.5 font-medium tabular-nums">{formatDate(ctx.reportDate)}</dd>
        </div>
      </dl>

      <div className="mt-6">
        {ctx.editable ? (
          <>
            {ctx.report && (
              <p className="mb-4 text-sm text-muted">Звіт уже надіслано. Можна відредагувати до кінця наступного дня.</p>
            )}
            <ReportForm
              token={ctx.token}
              isEdit={!!ctx.report}
              initial={{ doneToday: ctx.report?.doneToday ?? "", problems: ctx.report?.problems ?? "" }}
            />
          </>
        ) : (
          <SubmittedReport doneToday={ctx.report!.doneToday} problems={ctx.report!.problems} />
        )}
      </div>
    </>
  );
}

// Отчёт за прошедший день: только просмотр
function SubmittedReport({ doneToday, problems }: { doneToday: string; problems: string | null }) {
  return (
    <div className="space-y-4 rounded-xl border border-line bg-card p-5">
      <p className="text-sm text-muted">Звіт надіслано. Редагування закрито.</p>
      <section>
        <h2 className="text-sm font-medium text-muted">Зроблено</h2>
        <p className="mt-1 whitespace-pre-wrap">{doneToday}</p>
      </section>
      <section>
        <h2 className="text-sm font-medium text-muted">Проблеми</h2>
        <p className="mt-1 whitespace-pre-wrap">{problems || "—"}</p>
      </section>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 rounded-xl border border-line bg-card p-5">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mt-6 animate-pulse space-y-4" aria-busy="true">
      <div className="h-16 rounded-xl bg-line/60" />
      <div className="h-40 rounded-xl bg-line/60" />
      <div className="h-24 rounded-xl bg-line/60" />
    </div>
  );
}

// YYYY-MM-DD -> DD.MM.YYYY
function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
