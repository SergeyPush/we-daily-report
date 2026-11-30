"use client";

import { useActionState } from "react";
import { addReporter, type ActionState } from "../actions";

export function AddReporterForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(addReporter, {});
  return (
    <form action={action} className="mt-4 flex gap-2">
      <input name="name" required placeholder="Імʼя нового співробітника" className="field py-2" />
      <button className="btn-primary shrink-0" disabled={pending}>
        Додати
      </button>
      {state.message && !state.ok && <span className="self-center text-sm text-danger">{state.message}</span>}
    </form>
  );
}
