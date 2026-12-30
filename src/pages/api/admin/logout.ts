import type { APIRoute } from "astro";
import { clearAdminCookie, requireAdmin } from "../../../lib/auth";
import { json, methodNotAllowed } from "../../../lib/http";

export const prerender = false;

export const POST: APIRoute = ({ request }) => {
  if (!requireAdmin(request)) return json({ error: "Sign in required." }, 401);
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "set-cookie": clearAdminCookie() },
  });
};

export const ALL: APIRoute = () => methodNotAllowed(["POST"]);
