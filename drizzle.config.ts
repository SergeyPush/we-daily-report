import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// drizzle-kit не читает .env сам: грузим .env.local, затем .env
config({ path: [".env.local", ".env"] });

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
