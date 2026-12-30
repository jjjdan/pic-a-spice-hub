import type { APIRoute } from "astro";
import { getDb } from "../../../lib/db";
import { json, methodNotAllowed, withApiErrors } from "../../../lib/http";

export const prerender = false;

export const GET: APIRoute = withApiErrors(async ({ params }) => {
  const id = params.id;
  if (!id || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) return json({ error: "Image not found." }, 404);
  const db = getDb();
  const rows = await db`SELECT photo_data, photo_type FROM products WHERE id = ${id}`;
  const row = rows[0] as { photo_data: string | null; photo_type: string | null } | undefined;
  if (!row?.photo_data || !row.photo_type) return json({ error: "Image not found." }, 404);
  return new Response(Buffer.from(row.photo_data, "base64"), {
    headers: {
      "content-type": row.photo_type,
      "cache-control": "public, max-age=60, stale-while-revalidate=300",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
});

export const ALL: APIRoute = () => methodNotAllowed(["GET"]);
