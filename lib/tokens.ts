import { randomBytes } from "node:crypto";

// Токен персональной ссылки: 32 случайных байта в base64url (43 символа)
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}
