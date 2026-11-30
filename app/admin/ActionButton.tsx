"use client";

import { useActionState } from "react";
import type { ActionState } from "./actions";

// Кнопка, запускающая server action без полей и показывающая результат
export function ActionButton({
  action,
  label,
  pendingLabel,
  variant = "ghost",
}: {
  action: (prev: ActionState) => Promise<ActionState>;
  label: string;
  pendingLabel: string;
  variant?: "primary" | "ghost";
}) {
  const [state, run, pending] = useActionState<ActionState>(action, {});
  return (
    <form action={run} className="flex items-center gap-3">
      <button className={variant === "primary" ? "btn-primary" : "btn-ghost"} disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
      {state.message && (
        <span className={`text-sm ${state.ok ? "text-accent" : "text-danger"}`}>{state.message}</span>
      )}
    </form>
  );
}
