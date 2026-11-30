// Экранирование для Telegram parse_mode=HTML (иначе пользовательский ввод ломает разметку).
// Вынесено отдельно от telegram.ts (server-only), чтобы тестировать без окружения Next.
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
