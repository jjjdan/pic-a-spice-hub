import { createHash } from "node:crypto";
import type { APIRoute } from "astro";
import { getDb } from "./db";
import { getServerEnv } from "./env";

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

class InvalidJsonBody extends Error {}
class OversizedRequest extends Error {}

export function methodNotAllowed(allowed: string[]): Response {
  return new Response("Method not allowed", {
    status: 405,
    headers: { Allow: allowed.join(", "), "x-content-type-options": "nosniff" },
  });
}

export function clientHash(request: Request): string {
  const trustedClientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const secret = getServerEnv("ADMIN_SESSION_SECRET");
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is not configured.");
  return createHash("sha256").update(`${secret}:${trustedClientIp}`).digest("hex");
}

export async function consumeRateLimit(request: Request, action: string, limit: number, windowSeconds: number) {
  const db = getDb();
  const key = `${action}:${clientHash(request)}`;
  const result = await db`
    INSERT INTO request_limits (key, window_started_at, request_count, expires_at)
    VALUES (${key}, now(), 1, now() + make_interval(secs => ${windowSeconds}))
    ON CONFLICT (key) DO UPDATE SET
      window_started_at = CASE
        WHEN request_limits.window_started_at <= now() - make_interval(secs => ${windowSeconds})
        THEN now() ELSE request_limits.window_started_at END,
      request_count = CASE
        WHEN request_limits.window_started_at <= now() - make_interval(secs => ${windowSeconds})
        THEN 1 ELSE request_limits.request_count + 1 END,
      expires_at = now() + make_interval(secs => ${windowSeconds})
    RETURNING request_count
  `;
  if (Math.random() < 0.01) {
    await db`DELETE FROM request_limits WHERE expires_at < now() - interval '24 hours'`;
  }
  return Number(result[0]?.request_count ?? limit + 1) <= limit;
}

export function parseJson<T>(request: Request): Promise<T> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 2_500_000) return Promise.reject(new OversizedRequest());
  return request.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) throw new InvalidJsonBody();
    throw error;
  }) as Promise<T>;
}

export function withApiErrors(route: APIRoute): APIRoute {
  return async (context) => {
    try {
      return await route(context);
    } catch (error) {
      if (error instanceof InvalidJsonBody) return json({ error: "Request body must be valid JSON." }, 400);
      if (error instanceof OversizedRequest) return json({ error: "Request body is too large." }, 413);
      console.error("API request failed:", error);
      return json({ error: "The request could not be completed. Please try again later." }, 500);
    }
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(cleaned)) return null;
  return cleaned;
}

export function validUgandanPhone(value: string): boolean {
  return /^(?:(?:\+?256)|0)7\d{8}$/.test(value.replace(/[\s()-]/g, ""));
}
