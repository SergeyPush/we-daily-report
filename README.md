# daily-report

Ежедневные отчёты WisExpert. Заменяет n8n-воркфлоу **Link creator** и **Wisexpert Daily Report Form**.
Подробности: [PLAN.md](PLAN.md), [TECH_SPEC.md](TECH_SPEC.md).

## Как работает

1. Пн–пт в 17:00 (Kyiv) Vercel Schedules вызывает `/api/cron/dispatch-links`. Каждый активный сотрудник получает персональную ссылку `/r/<token>`, ссылки уходят в TG-группу.
2. Сотрудник открывает ссылку и заполняет форму. Отчёт сохраняется в Neon и отправляется в чат отчётов.
3. Если Telegram был недоступен, `/api/cron/retry-failed` дошлёт отчёт (каждые 15 мин).
4. `/admin`: отчёты за день, кто не сдал, ручная рассылка, список сотрудников.

## Запуск локально

```bash
cp .env.example .env     # заполнить значения
npm i
npm run db:migrate       # создаст таблицы + 4 сотрудника из n8n
npm run dev
```

Проверить рассылку локально (`force` нет, сработает только в 17:xx пн–пт; иначе — кнопка в /admin):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/dispatch-links
```

## Скрипты

| Команда | Что делает |
|---|---|
| `npm run dev` / `build` | Next.js |
| `npm test` | Vitest (unit) |
| `npm run typecheck` | генерация типов роутов + tsc |
| `npm run db:generate` | новая миграция из `db/schema.ts` |
| `npm run db:migrate` | применить миграции к `DATABASE_URL` |

## Деплой (Vercel)

1. `vercel link` → проект `we-daily-report` (домен `we-daily-report.vercel.app`).
2. Добавить env из `.env.example` (`vercel env add …`) для Production.
3. `npm run db:migrate` против production-базы Neon.
4. Деплой. Расписания из `vercel.json` активируются в production автоматически.
