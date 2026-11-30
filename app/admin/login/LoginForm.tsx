"use client";

import { useActionState } from "react";
import { login, type ActionState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      <input
        type="password"
        name="password"
        required
        autoFocus
        autoComplete="current-password"
        placeholder="Пароль"
        className="field"
      />
      {state.message && <p className="text-sm text-danger">{state.message}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>
        {pending ? "Входимо…" : "Увійти"}
      </button>
    </form>
  );
}
