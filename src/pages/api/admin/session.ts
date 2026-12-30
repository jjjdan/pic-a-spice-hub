import type { APIRoute } from "astro";
import { requireAdmin } from "../../../lib/auth";
import { json, methodNotAllowed } from "../../../lib/http";

export const prerender = false;
export const GET: APIRoute = ({ request }) => json({ authenticated: requireAdmin(request) });
export const ALL: APIRoute = () => methodNotAllowed(["GET"]);
