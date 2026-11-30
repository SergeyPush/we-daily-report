import { describe, expect, it } from "vitest";
import { escapeHtml } from "./html";
import { linksMessage, reportMessage } from "./messages";
import { createSessionValue, verifySessionValue } from "./session";
import { addDays, formatZonedDateTime, isDispatchTime, zonedToday } from "./time";
import { isSameReport, reportSchema } from "./validation";

describe("escapeHtml", () => {
  it("экранирует спецсимволы HTML", () => {
    expect(escapeHtml(`<b>"a" & b</b>`)).toBe("&lt;b&gt;&quot;a&quot; &amp; b&lt;/b&gt;");
  });
  it("не трогает markdown-символы, которые ломали n8n", () => {
    expect(escapeHtml("snake_case *bold* [x]")).toBe("snake_case *bold* [x]");
  });
});

describe("time (Europe/Kyiv)", () => {
  it("зима: 15:00 UTC = 17:00 Kyiv", () => {
    expect(isDispatchTime(new Date("2026-12-01T15:05:00Z"))).toBe(true); // вторник
    expect(isDispatchTime(new Date("2026-12-01T14:05:00Z"))).toBe(false);
  });
  it("лето: 14:00 UTC = 17:00 Kyiv", () => {
    expect(isDispatchTime(new Date("2026-07-01T14:10:00Z"))).toBe(true); // среда
  });
  it("выходные пропускаются", () => {
    expect(isDispatchTime(new Date("2026-12-05T15:00:00Z"))).toBe(false); // суббота
  });
  it("дата по Киеву, а не по UTC", () => {
    expect(zonedToday(new Date("2026-11-30T22:30:00Z"))).toBe("2026-12-01");
  });
  it("форматирование как в n8n Edit Fields", () => {
    expect(formatZonedDateTime(new Date("2026-11-30T15:42:10.123Z"))).toBe("2026-11-30 17:42:10");
  });
  it("addDays через границу месяца", () => {
    expect(addDays("2026-11-30", 2)).toBe("2026-12-02");
  });
});

describe("messages", () => {
  it("сообщение со ссылками", () => {
    const msg = linksMessage([{ name: "Ірина", url: "https://x.app/r/abc" }]);
    expect(msg).toBe('Заповніть, будь ласка, форму натиснувши своє імʼя\n<a href="https://x.app/r/abc">Ірина</a>');
  });
  it("отчёт экранирует ввод и подставляет прочерк", () => {
    const msg = reportMessage({
      date: "2026-11-30",
      reporter: "Катерина",
      doneToday: "a < b",
      problems: null,
      submittedAt: "2026-11-30 17:00:00",
    });
    expect(msg).toContain("<b>Зроблено сьогодні:</b> a &lt; b");
    expect(msg).toContain("<b>Які були проблеми:</b> —");
    expect(msg).not.toContain("Оновлено");
  });
});

describe("reportSchema", () => {
  it("пустые проблемы -> null, обрезка пробелов", () => {
    const r = reportSchema.parse({ token: "x".repeat(43), doneToday: "  done ", problems: "  " });
    expect(r).toMatchObject({ doneToday: "done", problems: null });
  });
  it("обязательное поле", () => {
    expect(reportSchema.safeParse({ token: "x".repeat(43), doneToday: " ", problems: "" }).success).toBe(false);
  });
});

describe("isSameReport", () => {
  const prev = { doneToday: "done", problems: null };
  it("тот же текст — без изменений (null и пустая строка равны)", () => {
    expect(isSameReport(prev, { doneToday: "done", problems: null })).toBe(true);
    expect(isSameReport({ doneToday: "done", problems: "" }, prev)).toBe(true);
  });
  it("изменилось любое поле — есть изменения", () => {
    expect(isSameReport(prev, { doneToday: "done!", problems: null })).toBe(false);
    expect(isSameReport(prev, { doneToday: "done", problems: "issue" })).toBe(false);
  });
});

describe("session", () => {
  process.env.SESSION_SECRET = "test-secret";
  it("валидная подпись проходит, подделка — нет", async () => {
    const v = await createSessionValue();
    expect(await verifySessionValue(v)).toBe(true);
    expect(await verifySessionValue(v.replace(/.$/, (c) => (c === "0" ? "1" : "0")))).toBe(false);
  });
  it("истёкшая сессия отклоняется", async () => {
    const v = await createSessionValue(Date.now() - 31 * 24 * 3600 * 1000);
    expect(await verifySessionValue(v)).toBe(false);
  });
});
