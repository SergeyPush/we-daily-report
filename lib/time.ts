// Работа со временем в часовом поясе компании (по умолчанию Europe/Kyiv).
// Используем Intl, без сторонних библиотек: DST учитывается автоматически.

export const TZ = process.env.TZ_NAME || "Europe/Kyiv";
export const DISPATCH_HOUR = Number(process.env.DISPATCH_HOUR || 17);

// Части даты/времени в указанном поясе
function zonedParts(now: Date, tz = TZ) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}:${get("second")}`,
    hour: Number(get("hour")),
    weekday: get("weekday"), // Mon..Sun
  };
}

// Сегодняшняя дата в TZ, формат YYYY-MM-DD
export function zonedToday(now = new Date(), tz = TZ): string {
  return zonedParts(now, tz).date;
}

// Дата-время в TZ, формат "YYYY-MM-DD HH:mm:ss" (как Edit Fields в n8n)
export function formatZonedDateTime(d: Date, tz = TZ): string {
  const p = zonedParts(d, tz);
  return `${p.date} ${p.time}`;
}

// Будний день и нужный час? Защита от повторной/запоздалой доставки расписания
export function isDispatchTime(now = new Date(), tz = TZ, hour = DISPATCH_HOUR): boolean {
  const p = zonedParts(now, tz);
  const weekend = p.weekday === "Sat" || p.weekday === "Sun";
  return !weekend && p.hour === hour;
}

// Прибавить дни к дате YYYY-MM-DD (календарно, без учёта TZ)
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
