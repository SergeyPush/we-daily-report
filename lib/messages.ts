import { escapeHtml } from "./html";

// Шаблоны сообщений Telegram (HTML). Тексты перенесены из n8n-воркфлоу.

export function linksMessage(items: { name: string; url: string }[]): string {
  const lines = items.map((i) => `<a href="${escapeHtml(i.url)}">${escapeHtml(i.name)}</a>`);
  return ["Заповніть, будь ласка, форму натиснувши своє імʼя", ...lines].join("\n");
}

export function reportMessage(r: {
  date: string;
  reporter: string;
  doneToday: string;
  problems: string | null;
  submittedAt: string;
  isUpdate?: boolean;
}): string {
  const lines = [
    r.isUpdate ? "✏️ <b>Оновлено</b>" : null,
    `<b>Дата:</b> ${escapeHtml(r.date)}`,
    `<b>Репортер:</b> ${escapeHtml(r.reporter)}`,
    `<b>Зроблено сьогодні:</b> ${escapeHtml(r.doneToday)}`,
    `<b>Які були проблеми:</b> ${r.problems ? escapeHtml(r.problems) : "—"}`,
    `<b>Submitted:</b> ${escapeHtml(r.submittedAt)}`,
  ];
  return lines.filter(Boolean).join("\n");
}
