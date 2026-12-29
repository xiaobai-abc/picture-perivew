import { createHmac, timingSafeEqual } from "node:crypto";
import { ADMIN_PASSWORD } from "./config";

export const AUTH_COOKIE = "pp_admin";

/** token = HMAC(口令, 固定域标签)：换口令即全体会话失效，无需存服务端状态 */
function expectedToken(): string {
  return createHmac("sha256", ADMIN_PASSWORD).update("picture-preview-admin-v1").digest("hex");
}

export function makeAdminCookieValue(): string {
  return expectedToken();
}

export function isAuthed(req: Request): boolean {
  return tokenValid(extractToken(req.headers.get("cookie") ?? ""));
}

/** 供 Server Component（next/headers cookies()）使用 */
export function tokenValid(token: string): boolean {
  if (!ADMIN_PASSWORD || !token) return false;
  const a = Buffer.from(token, "hex");
  const b = Buffer.from(expectedToken(), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function extractToken(cookie: string): string {
  const m = new RegExp(`(?:^|; )${AUTH_COOKIE}=([0-9a-f]+)`).exec(cookie);
  return m?.[1] ?? "";
}

export function checkPassword(pw: string): boolean {
  if (!ADMIN_PASSWORD) return false;
  const a = Buffer.from(pw);
  const b = Buffer.from(ADMIN_PASSWORD);
  return a.length === b.length && timingSafeEqual(a, b);
}
