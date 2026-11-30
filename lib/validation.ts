import { z } from "zod";

// Ограничение длины полей: итоговое сообщение должно влезть в лимит Telegram (4096)
export const FIELD_MAX = 3000;

export const reportSchema = z.object({
  token: z.string().min(10).max(100),
  doneToday: z
    .string()
    .trim()
    .min(1, "Опишіть, що було зроблено")
    .max(FIELD_MAX, `Максимум ${FIELD_MAX} символів`),
  problems: z
    .string()
    .trim()
    .max(FIELD_MAX, `Максимум ${FIELD_MAX} символів`)
    .transform((v) => v || null), // пустая строка -> null
});

export const reporterSchema = z.object({
  name: z.string().trim().min(1, "Вкажіть імʼя").max(100),
});

export type ReportInput = z.infer<typeof reportSchema>;

type ReportText = { doneToday: string; problems: string | null };

// Совпадает ли новый текст отчёта с сохранённым (пустые «проблемы» = null).
// Используется, чтобы не слать в Telegram повторное «Оновлено» без изменений.
export function isSameReport(prev: ReportText, next: ReportText): boolean {
  return prev.doneToday === next.doneToday && (prev.problems || null) === (next.problems || null);
}
