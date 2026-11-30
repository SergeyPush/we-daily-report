// Главная: публичного контента нет, ссылки на форму приходят в Telegram
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <p className="text-sm uppercase tracking-widest text-muted">WisExpert</p>
      <h1 className="mt-2 text-2xl font-semibold">Щоденний звіт</h1>
      <p className="mt-3 text-muted">Посилання на форму надходить у Telegram щодня о 17:00.</p>
    </main>
  );
}
