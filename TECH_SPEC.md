# WE Daily Report: технические характеристики

## 1. Стек

| Слой | Выбор | Почему |
|---|---|---|
| Фреймворк | **Next.js 16** (App Router, Cache Components), React 19, TypeScript 5 (strict) | Фронт и бэк в одном проекте, Server Actions вместо API для формы |
| Стили | Tailwind CSS v4 | Тот же подход, что в wise-expert |
| Формы | `useActionState` + Server Actions + zod | Две простые формы: RHF не нужен, валидация zod на сервере |
| БД | **Neon Postgres** (serverless) | По требованию. Ветки `main`/`dev` |
| Драйвер / ORM | `@neondatabase/serverless` (HTTP) + **Drizzle ORM** + `drizzle-kit` | Лёгкий, хорошо работает в serverless, типизированные миграции |
| Даты | `Intl.DateTimeFormat` (без зависимостей) | Расчёты в `Europe/Kyiv`, DST учитывается |
| Telegram | Прямые вызовы Bot API через `fetch` | Одна функция `sendMessage`, SDK не нужен |
| Хостинг | **Vercel** (Fluid Compute, Node runtime) | Встроенный Cron, деплой из git |
| Планировщик | Vercel Schedules (`vercel.json` → `schedules`, `timezone: Europe/Kyiv`) | Заменяет Schedule Trigger из n8n, DST учитывается платформой |
| Тесты | Vitest | Как в wise-expert |
| Линт / формат | ESLint (next config) + Prettier | |

## 2. Структура проекта

```
we-daily-report/
├─ app/
│  ├─ r/[token]/page.tsx          # форма отчёта (RSC + client form)
│  ├─ r/[token]/ReportForm.tsx    # 'use client', react-hook-form
│  ├─ r/[token]/actions.ts        # Server Action submitReport
│  ├─ admin/
│  │  ├─ login/page.tsx
│  │  ├─ page.tsx                 # отчёты + кто не сдал
│  │  └─ reporters/page.tsx       # CRUD сотрудников
│  ├─ api/cron/
│  │  ├─ dispatch-links/route.ts  # рассылка ссылок
│  │  └─ retry-failed/route.ts    # повтор неотправленных в TG
│  └─ layout.tsx
├─ db/
│  ├─ schema.ts                   # Drizzle-схема
│  ├─ index.ts                    # клиент neon-http
│  └─ seed.ts                     # 4 текущих сотрудника
├─ lib/
│  ├─ telegram.ts                 # sendMessage, escapeHtml, retry
│  ├─ messages.ts                 # шаблоны сообщений
│  ├─ time.ts                     # kyivToday(), isDispatchTime()
│  ├─ tokens.ts                   # генерация токенов
│  ├─ auth.ts                     # админ-сессия
│  └─ validation.ts               # zod-схемы
├─ proxy.ts                       # защита /admin (в Next 16 middleware → proxy)
├─ drizzle/                       # SQL-миграции
├─ vercel.json
└─ .env.example
```

## 3. Модель данных (Postgres)

```sql
-- сотрудники
CREATE TABLE reporters (
  id          serial PRIMARY KEY,
  name        text NOT NULL,              -- "Юлія Безкровна"
  is_active   boolean NOT NULL DEFAULT true,
  sort_order  int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- персональная ссылка на конкретный день
CREATE TABLE report_links (
  token        text PRIMARY KEY,           -- 32 байта, base64url
  reporter_id  int NOT NULL REFERENCES reporters(id),
  report_date  date NOT NULL,
  expires_at   timestamptz NOT NULL,       -- report_date + 2 дня
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, report_date)
);

-- отчёты
CREATE TABLE reports (
  id              serial PRIMARY KEY,
  reporter_id     int NOT NULL REFERENCES reporters(id),
  report_date     date NOT NULL,
  done_today      text NOT NULL,           -- "Що зроблено сьогодні?"
  problems        text,                    -- "Проблеми?"
  submitted_at    timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz,
  tg_status       text NOT NULL DEFAULT 'pending', -- pending | sent | failed
  tg_message_id   bigint,
  tg_attempts     int NOT NULL DEFAULT 0,
  UNIQUE (reporter_id, report_date)        -- один отчёт на человека в день
);

-- журнал рассылок (идемпотентность cron)
CREATE TABLE dispatches (
  dispatch_date  date PRIMARY KEY,
  sent_at        timestamptz NOT NULL DEFAULT now(),
  tg_message_id  bigint
);
```

## 4. Эндпоинты и действия

| Маршрут | Тип | Доступ | Описание |
|---|---|---|---|
| `/r/[token]` | Page (RSC) | Публичный по токену | Форма или «уже отправлен» / «ссылка недействительна» |
| `submitReport` | Server Action | По токену | Валидация, upsert `reports`, отправка в TG |
| `/api/cron/dispatch-links` | GET | `Authorization: Bearer ${CRON_SECRET}` | Рассылка ссылок |
| `/api/cron/retry-failed` | GET | `CRON_SECRET` | Повтор `tg_status in (pending, failed)` старше 2 мин, при `tg_attempts < 5` |
| `/admin/*` | Pages + Actions | Cookie-сессия | Админка |

### Расписание (`vercel.json`)
```json
{
  "schedules": {
    "dispatch-links": { "schedule": "0 17 * * 1-5", "timezone": "Europe/Kyiv", "path": "/api/cron/dispatch-links", "requestMethod": "GET" },
    "retry-failed":   { "schedule": "*/15 * * * *", "path": "/api/cron/retry-failed", "requestMethod": "GET" }
  }
}
```
- Часовой пояс задаётся в расписании, переход на летнее/зимнее время учитывает Vercel.
- На Hobby jitter 15 мин: рассылка приходит между 17:00 и 17:15.
- `isDispatchTime()` дополнительно проверяет будний день и час 17 по Киеву: после сбоя Vercel может доставить пропущенный запуск с опозданием.
- `*/15` — минимальный интервал на Hobby.
- Используется `path`-target с `CRON_SECRET`, а не private `function`-target: для Next.js App Router так проще и роут можно дёрнуть вручную.

## 5. Telegram

- `POST https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`
- `parse_mode: "HTML"`, весь пользовательский ввод экранируется (`& < >`). Это исправляет поломку Markdown, которая есть в n8n.
- `link_preview_options: { is_disabled: true }`.
- Повторы: 3 попытки, backoff 0.5 / 1 / 2 с. При HTTP 429 ждём `retry_after`.
- Лимит сообщения 4096 символов: поля формы ограничены 3000 символами (zod), сообщение обрезается с «…».

Шаблоны:
```
// рассылка
Заповніть, будь ласка, форму натиснувши своє імʼя
<a href="https://…/r/TOKEN">Юлія Безкровна</a>
…

// отчёт
<b>Дата:</b> 2026-11-30
<b>Репортер:</b> Юлія Безкровна
<b>Зроблено сьогодні:</b> …
<b>Які були проблеми:</b> —
<b>Submitted:</b> 2026-11-30 17:42:10
```
При редактировании отчёта отправляется новое сообщение с префиксом `✏️ Оновлено`, а `tg_message_id` обновляется.

## 6. Безопасность

- Токены ссылок: `crypto.randomBytes(32).toString('base64url')`, срок жизни до `report_date + 2 дня`. Редактировать отчёт можно в день отчёта и на следующий день, до 23:59 по Киеву (`EDIT_GRACE_DAYS = 1`).
- Имя и дата берутся из БД по токену, а не из query. Подмена невозможна.
- Cron-роуты проверяют `CRON_SECRET`.
- Админка: `ADMIN_PASSWORD` из env, сравнение через `timingSafeEqual`. Сессия хранится в cookie (`httpOnly`, `secure`, `sameSite=lax`), подписанной `SESSION_SECRET` (HMAC), TTL 30 дней.
- Rate limit на вход в админку: 5 попыток за 15 мин по IP (таблица или Vercel WAF rule).
- `noindex` на всех страницах (`robots: { index: false }`).

## 7. Переменные окружения

```bash
DATABASE_URL=postgres://…neon.tech/…?sslmode=require
TELEGRAM_BOT_TOKEN=…                 # WisExpert Bot
TG_LINKS_CHAT_ID=-1002860413760      # группа, куда приходят ссылки
TG_REPORTS_CHAT_ID=-4833586020       # чат для отчётов
TG_ALERTS_CHAT_ID=…                  # алерты об ошибках (личка админа)
APP_URL=https://report.wisexpert.…   # база для ссылок
CRON_SECRET=…
ADMIN_PASSWORD=…
SESSION_SECRET=…
TZ_NAME=Europe/Kyiv
DISPATCH_HOUR=17
```

## 8. Нефункциональные требования

| Параметр | Значение |
|---|---|
| Нагрузка | ~4 пользователя, ~20 отчётов в неделю. Хватит бесплатных тарифов Neon и Vercel Hobby (с оговоркой про cron) |
| Время ответа формы | < 1 с (p95), включая холодный старт Neon |
| Доставка в TG | ≥ 99%, неудачные отправки повторяются автоматически |
| Мобильная версия | Обязательна, сначала мобильная вёрстка (ссылки открывают из Telegram) |
| Язык UI | Украинский |
| Браузеры | Последние Chrome, Safari iOS, встроенный браузер Telegram |
| Бэкапы | Neon PITR (point-in-time restore) |
| Логи | Vercel Runtime Logs, ошибки TG и cron дублируются в `TG_ALERTS_CHAT_ID` |

## 9. Тестирование

- **Unit (Vitest):** `escapeHtml`, `isDispatchTime` (зима/лето, выходные), сборка сообщений, zod-схемы, генерация токенов.
- **Интеграционные:** Server Action на ветке Neon `dev` с мок-`fetch` для Telegram.
- **Ручная приёмка:** тестовый TG-чат и полный цикл: рассылка, клик, отправка, сообщение, редактирование.

## 10. Соответствие n8n → приложение

| n8n-нода | Замена |
|---|---|
| Schedule Trigger `0 17 * * 1-5` | Vercel Cron + `isDispatchTime()` |
| Code in JavaScript (сборка ссылок) | `dispatch-links` + `report_links` (токены вместо `?Репортер=`) |
| Telegram «Send a text message» (ссылки) | `lib/telegram.ts` → `TG_LINKS_CHAT_ID` |
| Form Trigger `wisexpert-daily-report` | `/r/[token]` + `ReportForm` |
| Edit Fields (формат `submittedAt`) | `date-fns-tz` → `yyyy-MM-dd HH:mm:ss` (Kyiv) |
| Telegram (отчёт) | `lib/telegram.ts` → `TG_REPORTS_CHAT_ID` |
| Error handling workflow | try/catch + алерт в `TG_ALERTS_CHAT_ID` |
