// Подписанная cookie админ-сессии: "<expiresUnix>.<hmacHex>".
// Только Web Crypto, чтобы работало и в proxy.ts, и в серверных компонентах.

export const SESSION_COOKIE = "dr_admin";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 дней

async function hmac(data: string): Promise<string> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Сравнение строк за постоянное время (защита от timing-атак)
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionValue(now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + SESSION_TTL_SEC;
  return `${exp}.${await hmac(`admin.${exp}`)}`;
}

export async function verifySessionValue(value: string | undefined, now = Date.now()): Promise<boolean> {
  if (!value) return false;
  const [expStr, sig] = value.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp * 1000 < now) return false;
  return safeEqual(sig, await hmac(`admin.${exp}`));
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  // Сравниваем хэши, чтобы длина пароля не влияла на время
  const [a, b] = await Promise.all([hmac(`pw.${input}`), hmac(`pw.${expected}`)]);
  return safeEqual(a, b);
}
