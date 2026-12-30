import type { APIRoute } from "astro";
import { getDb, toProduct } from "../../lib/db";
import type { DbProduct } from "../../lib/db";
import { json, methodNotAllowed, withApiErrors } from "../../lib/http";

export const prerender = false;

export const GET: APIRoute = withApiErrors(async () => {
  const db = getDb();
  const [rows, promotions] = await Promise.all([
    db`SELECT id, name, local_name, category, pack_size, price, photo_url,
         (photo_data IS NOT NULL) AS has_photo, available
       FROM products WHERE available = true ORDER BY category, name`,
    db`SELECT id, title, description, discount_percent, product_id FROM promotions
       WHERE active = true AND (starts_at IS NULL OR starts_at <= now())
       AND (ends_at IS NULL OR ends_at > now()) ORDER BY created_at DESC`,
  ]);
  return json({ products: rows.map((row) => toProduct(row as unknown as DbProduct)), promotions });
});

export const ALL: APIRoute = () => methodNotAllowed(["GET"]);
