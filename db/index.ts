import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// HTTP-драйвер Neon: без пула соединений, подходит для serverless.
// Ограничение: нет интерактивных транзакций, поэтому логика построена на upsert/ON CONFLICT.
const sql = neon(process.env.DATABASE_URL!);

export const db = drizzle(sql, { schema });
