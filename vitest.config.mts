import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": r("./"),
      // "server-only" бросает ошибку вне Next — подменяем пустым модулем
      "server-only": r("./test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next"],
    // Тестовые значения env (реальный .env в тестах не используется)
    env: {
      TELEGRAM_BOT_TOKEN: "test-token",
      TG_LINKS_CHAT_ID: "links-chat",
      TG_REPORTS_CHAT_ID: "reports-chat",
      TG_ALERTS_CHAT_ID: "",
      APP_URL: "https://test.app",
      TZ_NAME: "Europe/Kyiv",
      DISPATCH_HOUR: "17",
    },
  },
});
