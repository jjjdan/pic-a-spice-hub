import type { APIRoute } from "astro";
import { createAdminCookie, verifyAdminPassword } from "../../../lib/auth";
import { consumeRateLimit, isRecord, json, methodNotAllowed, parseJson, withApiErrors } from "../../../lib/http";

export const prerender = false;

export const POST: APIRoute = withApiErrors(async ({ request }) => {
  if (!(await consumeRateLimit(request, "admin-login", 5, 900))) return json({ error: "Too many sign-in attempts. Try again later." }, 429);
  const body: unknown = await parseJson(request);
  if (!isRecord(body) || !(await verifyAdminPassword(body.password))) {
    return json({ error: "The admin password is incorrect." }, 401);
  }
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "set-cookie": createAdminCookie(),
    },
  });
});

export const ALL: APIRoute = () => methodNotAllowed(["POST"]);
