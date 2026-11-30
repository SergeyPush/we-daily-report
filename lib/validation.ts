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
