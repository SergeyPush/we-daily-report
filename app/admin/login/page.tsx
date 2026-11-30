import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">WisExpert</p>
      <h1 className="mt-1.5 mb-6 text-2xl font-semibold">Адмінка звітів</h1>
      <LoginForm />
    </main>
  );
}
