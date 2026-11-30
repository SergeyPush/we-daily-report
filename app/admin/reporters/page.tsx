import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { reporters } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { AdminNav } from "../AdminNav";
import { renameReporter, toggleReporter } from "../actions";
import { AddReporterForm } from "./AddReporterForm";

// Управление списком сотрудников (кому рассылаются ссылки)
export default function ReportersPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <AdminNav active="reporters" />
      <Suspense fallback={<p className="mt-8 text-muted">Завантаження…</p>}>
        <ReportersList />
      </Suspense>
    </main>
  );
}

async function ReportersList() {
  await requireAdmin();
  const list = await db.select().from(reporters).orderBy(asc(reporters.sortOrder), asc(reporters.id));

  return (
    <>
      <ul className="mt-6 divide-y divide-line rounded-xl border border-line bg-card">
        {list.map((r) => (
          <li key={r.id} className="flex items-center gap-3 p-3">
            {/* Переименование: сохраняется по Enter или кнопке */}
            <form action={renameReporter.bind(null, r.id)} className="flex flex-1 gap-2">
              <input name="name" defaultValue={r.name} className={`field py-2 ${r.isActive ? "" : "text-muted line-through"}`} />
              <button className="btn-ghost">Зберегти</button>
            </form>
            <form action={toggleReporter.bind(null, r.id, !r.isActive)}>
              <button className={r.isActive ? "btn-ghost text-danger" : "btn-ghost text-accent"}>
                {r.isActive ? "Вимкнути" : "Увімкнути"}
              </button>
            </form>
          </li>
        ))}
        {list.length === 0 && <li className="p-4 text-sm text-muted">Співробітників ще немає</li>}
      </ul>
      <AddReporterForm />
      <p className="mt-4 text-xs text-muted">Вимкнені співробітники не отримують посилання. Історія звітів зберігається.</p>
    </>
  );
}
