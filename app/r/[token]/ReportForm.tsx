"use client";

import { useActionState, useState } from "react";
import { FIELD_MAX } from "@/lib/constants";
import { submitReport, type ReportFormState } from "./actions";

type Props = {
  token: string;
  initial: { doneToday: string; problems: string };
  isEdit: boolean;
};

export function ReportForm({ token, initial, isEdit }: Props) {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(submitReport, {
    status: "idle",
    values: initial,
  });
  // После успешной отправки показываем подтверждение; «Редагувати» возвращает форму
  const [editing, setEditing] = useState(false);
  const values = state.values ?? initial;

  if (state.status === "success" && !editing) {
    return (
      <div className="rounded-xl border border-accent/30 bg-accent-soft p-5">
        <p className="text-lg font-semibold text-accent">
          {state.unchanged ? "Змін немає — звіт залишився без змін" : "Дякуємо! Звіт надіслано ✓"}
        </p>
        {!state.delivered && !state.unchanged && (
          <p className="mt-2 text-sm text-muted">
            Звіт збережено, але Telegram зараз недоступний. Ми надішлемо його автоматично.
          </p>
        )}
        {state.canEdit ? (
          <button type="button" className="btn-ghost mt-4" onClick={() => setEditing(true)}>
            Редагувати
          </button>
        ) : (
          // Опоздавший отчёт за прошлый день: править уже нельзя
          <p className="mt-2 text-sm text-muted">Звіт за минулий день — редагування закрито.</p>
        )}
      </div>
    );
  }

  return (
    // key сбрасывает defaultValue полей при новом состоянии action
    <form action={action} key={JSON.stringify(values)} onSubmit={() => setEditing(false)} className="space-y-5">
      <input type="hidden" name="token" value={token} />

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">
          Що зроблено сьогодні? <span className="text-danger">*</span>
        </span>
        <textarea
          name="doneToday"
          required
          rows={6}
          maxLength={FIELD_MAX}
          defaultValue={values.doneToday}
          placeholder="Що було зроблено сьогодні?"
          className="field resize-y"
          aria-invalid={!!state.fieldErrors?.doneToday}
        />
        {state.fieldErrors?.doneToday && <span className="mt-1 block text-sm text-danger">{state.fieldErrors.doneToday}</span>}
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Проблеми?</span>
        <textarea
          name="problems"
          rows={4}
          maxLength={FIELD_MAX}
          defaultValue={values.problems}
          placeholder="Які були проблеми?"
          className="field resize-y"
          aria-invalid={!!state.fieldErrors?.problems}
        />
        {state.fieldErrors?.problems && <span className="mt-1 block text-sm text-danger">{state.fieldErrors.problems}</span>}
      </label>

      {state.status === "error" && state.message && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
          {state.message}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-base">
        {pending ? "Надсилаємо…" : isEdit ? "Оновити звіт" : "Надіслати звіт"}
      </button>
    </form>
  );
}
