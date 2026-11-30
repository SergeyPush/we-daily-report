import {
  bigint,
  boolean,
  date,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// Сотрудники, которые сдают ежедневный отчёт
export const reporters = pgTable("reporters", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Персональная ссылка сотрудника на конкретный день (заменяет ?Репортер=&Дата=)
export const reportLinks = pgTable(
  "report_links",
  {
    token: text("token").primaryKey(),
    reporterId: integer("reporter_id")
      .notNull()
      .references(() => reporters.id),
    reportDate: date("report_date", { mode: "string" }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.reporterId, t.reportDate)],
);

// Статус доставки отчёта в Telegram
export type TgStatus = "pending" | "sent" | "failed";

// Отчёты: один на сотрудника в день
export const reports = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    reporterId: integer("reporter_id")
      .notNull()
      .references(() => reporters.id),
    reportDate: date("report_date", { mode: "string" }).notNull(),
    doneToday: text("done_today").notNull(),
    problems: text("problems"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    tgStatus: text("tg_status").$type<TgStatus>().notNull().default("pending"),
    tgMessageId: bigint("tg_message_id", { mode: "number" }),
    tgAttempts: integer("tg_attempts").notNull().default(0),
  },
  (t) => [unique().on(t.reporterId, t.reportDate)],
);

// Журнал рассылок ссылок: PK по дате обеспечивает идемпотентность cron
export const dispatches = pgTable("dispatches", {
  dispatchDate: date("dispatch_date", { mode: "string" }).primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  tgMessageId: bigint("tg_message_id", { mode: "number" }),
});

export type Reporter = typeof reporters.$inferSelect;
export type Report = typeof reports.$inferSelect;
