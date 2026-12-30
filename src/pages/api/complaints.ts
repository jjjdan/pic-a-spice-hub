import type { APIRoute } from "astro";
import { getDb } from "../../lib/db";
import { cleanText, consumeRateLimit, isRecord, json, methodNotAllowed, parseJson, validUgandanPhone, withApiErrors } from "../../lib/http";

export const prerender = false;

export const POST: APIRoute = withApiErrors(async ({ request }) => {
  if (!(await consumeRateLimit(request, "complaint", 5, 3600))) return json({ error: "Too many messages. Please try again later." }, 429);
  const body: unknown = await parseJson(request);
  if (!isRecord(body)) return json({ error: "Invalid complaint details." }, 400);
  if (typeof body.website === "string" && body.website.trim()) return json({ error: "Message could not be accepted." }, 400);
  const name = cleanText(body.name, 100);
  const phone = cleanText(body.phone, 30);
  const message = cleanText(body.message, 2000);
  if (!name || !phone || !validUgandanPhone(phone) || !message) {
    return json({ error: "Enter your name, a valid Ugandan phone number, and a message (up to 2,000 characters)." }, 400);
  }
  const db = getDb();
  await db`INSERT INTO complaints (customer_name, phone, message) VALUES (${name}, ${phone}, ${message})`;
  return json({ ok: true, message: "Thanks. Your message has been received." }, 201);
});

export const ALL: APIRoute = () => methodNotAllowed(["POST"]);
