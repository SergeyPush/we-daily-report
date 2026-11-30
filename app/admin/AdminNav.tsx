import Link from "next/link";
import { logout } from "./actions";

// Шапка админки (статичная, без runtime-данных)
export function AdminNav({ active }: { active: "reports" | "reporters" }) {
  const tab = (href: string, label: string, key: typeof active) => (
    <Link
      href={href}
      className={`rounded-md px-3 py-1.5 text-sm ${active === key ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
    >
      {label}
    </Link>
  );
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
      <div className="flex items-center gap-4">
        <span className="font-semibold">Звіти WisExpert</span>
        <nav className="flex gap-1">
          {tab("/admin", "Звіти", "reports")}
          {tab("/admin/reporters", "Співробітники", "reporters")}
        </nav>
      </div>
      <form action={logout}>
        <button className="text-sm text-muted hover:text-ink">Вийти</button>
      </form>
    </header>
  );
}
