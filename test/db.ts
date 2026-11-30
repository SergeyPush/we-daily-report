import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";

// In-memory Postgres (PGlite) с теми же миграциями, что и прод (включая сид 4 сотрудников)
export async function createTestDb() {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;

// Очистка данных между тестами; сотрудников возвращаем к исходному состоянию
export async function resetDb(db: TestDb) {
  await db.execute(sql`truncate reports, report_links, dispatches restart identity`);
  await db.execute(sql`update reporters set is_active = true`);
}
