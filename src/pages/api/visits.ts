import type { APIRoute } from "astro";
import { getDb } from "../../lib/db";
import { consumeRateLimit, json, methodNotAllowed, parseJson, withApiErrors } from "../../lib/http";

export const prerender = false;

export const POST: APIRoute = withApiErrors(async ({ request }) => {
  if (!(await consumeRateLimit(request, "visit", 180, 3600))) return json({ error: "Visit limit reached." }, 429);
  const body: unknown = await parseJson(request);
  if (typeof body !== "object" || body === null || Array.isArray(body)) return json({ error: "Invalid visit." }, 400);
  const data = body as { visitorId?: unknown; path?: unknown; productId?: unknown };
  const visitorId = typeof data.visitorId === "string" && /^[0-9a-f-]{36}$/i.test(data.visitorId) ? data.visitorId : null;
  const path = typeof data.path === "string" && data.path.startsWith("/") && data.path.length <= 200 && !pathHasBadChars(data.path) ? data.path : null;
  const productId = typeof data.productId === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(data.productId) ? data.productId : null;
  if (!visitorId || !path) return json({ error: "Invalid visit." }, 400);
  const db = getDb();
  await db`INSERT INTO site_visits (visitor_id, page_path, product_id)
    SELECT ${visitorId}::uuid, ${path}, ${productId}
    WHERE NOT EXISTS (
      SELECT 1 FROM site_visits
      WHERE visitor_id = ${visitorId}::uuid AND page_path = ${path}
        AND created_at > now() - interval '30 minutes'
    )`;
  return new Response(null, { status: 204 });
});

function pathHasBadChars(value: string) {
  return /[\u0000-\u001f<>]/.test(value);
}

export const ALL: APIRoute = () => methodNotAllowed(["POST"]);
