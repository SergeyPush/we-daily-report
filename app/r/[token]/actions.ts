"use server";

import { getLinkContext, isEditableDay, saveReport } from "@/lib/reports";
import { reportSchema } from "@/lib/validation";

export type ReportFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: { doneToday?: string; problems?: string };
  // Возвращаем введённое, чтобы не потерять текст при ошибке
  values?: { doneToday: string; problems: string };
  delivered?: boolean;
  // Правка без изменений текста: повторно в Telegram не отправляли
  unchanged?: boolean;
  // Можно ли редактировать после отправки (нет — для опоздавшего отчёта за прошлый день)
  canEdit?: boolean;
};

// Server Action формы отчёта (замена n8n Form Trigger + Telegram)
export async function submitReport(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  const raw = {
    token: String(formData.get("token") ?? ""),
    doneToday: String(formData.get("doneToday") ?? ""),
    problems: String(formData.get("problems") ?? ""),
  };
  const values = { doneToday: raw.doneToday, problems: raw.problems };

  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.flatten().fieldErrors;
    return {
      status: "error",
      message: "Перевірте поля форми",
      fieldErrors: { doneToday: errors.doneToday?.[0], problems: errors.problems?.[0] },
      values,
    };
  }

  // Имя и дату берём из БД по токену — подменить их нельзя
  const ctx = await getLinkContext(parsed.data.token);
  if (!ctx) return { status: "error", message: "Посилання недійсне або застаріле", values };
  if (!ctx.editable) return { status: "error", message: "Звіт за цей день уже не можна змінити", values };

  try {
    const { delivered, unchanged } = await saveReport(ctx, {
      doneToday: parsed.data.doneToday,
      problems: parsed.data.problems,
    });
    return {
      status: "success",
      delivered,
      unchanged,
      canEdit: isEditableDay(ctx.reportDate),
      values: { doneToday: parsed.data.doneToday, problems: parsed.data.problems ?? "" },
    };
  } catch (err) {
    console.error("submitReport failed", err);
    return { status: "error", message: "Не вдалося зберегти звіт. Спробуйте ще раз.", values };
  }
}
