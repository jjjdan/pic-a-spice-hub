import type { APIRoute } from "astro";
import { getDb } from "../../lib/db";
import { cleanText, consumeRateLimit, isRecord, json, methodNotAllowed, parseJson, withApiErrors } from "../../lib/http";

export const prerender = false;

export const GET: APIRoute = withApiErrors(async ({ url }) => {
  const productId = url.searchParams.get("productId") ?? "";
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(productId)) return json({ error: "A valid product is required." }, 400);
  const db = getDb();
  const rows = await db`SELECT customer_name, rating, body, created_at FROM reviews
    WHERE product_id = ${productId} AND status = 'approved' ORDER BY created_at DESC LIMIT 50`;
  return json({ reviews: rows });
});

export const POST: APIRoute = withApiErrors(async ({ request }) => {
  if (!(await consumeRateLimit(request, "review", 5, 3600))) return json({ error: "Too many review attempts. Try again later." }, 429);
  const body: unknown = await parseJson(request);
  if (!isRecord(body)) return json({ error: "Invalid review." }, 400);
  if (typeof body.website === "string" && body.website.trim()) return json({ error: "Review could not be accepted." }, 400);
  const productId = typeof body.productId === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(body.productId) ? body.productId : null;
  const name = cleanText(body.name, 80);
  const text = cleanText(body.body, 1000);
  const rating = Number(body.rating);
  if (!productId || !name || !text || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return json({ error: "Enter your name, a 1–5 star rating, and a review up to 1,000 characters." }, 400);
  }
  const db = getDb();
  const inserted = await db`INSERT INTO reviews (product_id, customer_name, rating, body)
    SELECT id, ${name}, ${rating}, ${text} FROM products WHERE id = ${productId} AND available = true
    RETURNING id`;
  if (!inserted[0]) return json({ error: "Product not found." }, 404);
  return json({ ok: true, message: "Thanks. Your review will appear after it is approved." }, 201);
});

export const ALL: APIRoute = () => methodNotAllowed(["GET", "POST"]);
