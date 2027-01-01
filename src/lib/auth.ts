import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerEnv } from "./env";

const COOKIE_NAME = "pic_admin";
const SESSION_SECONDS = 60 * 60;

function sessionSecret(): string {
  const secret = getServerEnv("ADMIN_SESSION_SECRET");
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET must be set to at least 32 characters.");
  return secret;
}

function signature(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function createAdminCookie(): string {
  const issuedAt = Date.now();
  const payload = Buffer.from(JSON.stringify({ iat: issuedAt, exp: issuedAt + SESSION_SECONDS * 1000 })).toString("base64url");
  const value = `${payload}.${signature(payload)}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${SESSION_SECONDS}${secure}`;
}

export function clearAdminCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=0${secure}`;
}

export function isAdminRequest(request: Request): boolean {
  const cookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return false;
  const value = cookie.slice(COOKIE_NAME.length + 1);
  const separator = value.lastIndexOf(".");
  if (separator <= 0) return false;
  const payload = value.slice(0, separator);
  const supplied = Buffer.from(value.slice(separator + 1));
  const expected = Buffer.from(signature(payload));
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { iat?: number; exp?: number };
    return typeof data.iat === "number"
      && typeof data.exp === "number"
      && data.iat <= Date.now()
      && data.exp > Date.now()
      && data.exp <= data.iat + SESSION_SECONDS * 1000;
  } catch {
    return false;
  }
}

export async function verifyAdminPassword(value: unknown): Promise<boolean> {
  const configured = getServerEnv("ADMIN_PASSWORD");
  if (!configured || typeof value !== "string") return false;
  const candidate = createHmac("sha256", sessionSecret()).update(value).digest();
  const expected = createHmac("sha256", sessionSecret()).update(configured).digest();
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function requireAdmin(request: Request): boolean {
  return isAdminRequest(request);
}
