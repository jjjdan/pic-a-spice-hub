import { randomUUID } from "node:crypto";
import type { APIRoute } from "astro";
import { STORE } from "../../config/store";
import { getDb } from "../../lib/db";
import { getServerEnv } from "../../lib/env";
import { consumeRateLimit, json, methodNotAllowed, parseJson, withApiErrors } from "../../lib/http";
import { validateOrder } from "../../lib/order-validation";

export const prerender = false;

export const POST: APIRoute = withApiErrors(async ({ request }) => {
  if (!(await consumeRateLimit(request, "order", 8, 3600))) return json({ error: "Too many order attempts. Please wait before trying again." }, 429);
  const validation = validateOrder(await parseJson<unknown>(request));
  if (!validation.ok) return json({ error: validation.message }, 400);
  const { idempotencyKey, name, phone, area, landmark, note, items } = validation.value;

  const db = getDb();
  const reference = `PA-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const existing = await db`SELECT reference, subtotal, delivery_fee, total
    FROM orders WHERE idempotency_key = ${idempotencyKey}::uuid LIMIT 1`;
  if (existing[0]) {
    const saved = existing[0] as { reference: string; subtotal: number | string; delivery_fee: number | string; total: number | string };
    return json({
      ok: true,
      reference: saved.reference,
      subtotal: Number(saved.subtotal),
      deliveryFee: Number(saved.delivery_fee),
      total: Number(saved.total),
    });
  }
  const itemsJson = JSON.stringify(items);
  const rows = await db`
    WITH requested AS (
      SELECT key AS product_id, value::integer AS quantity
      FROM jsonb_each_text(${itemsJson}::jsonb)
    ),
    priced AS (
      SELECT
        p.id,
        p.name,
        p.price AS base_price,
        r.quantity,
        COALESCE((
          SELECT MAX(pr.discount_percent)
          FROM promotions pr
          WHERE pr.active = true
            AND (pr.product_id IS NULL OR pr.product_id = p.id)
            AND (pr.starts_at IS NULL OR pr.starts_at <= now())
            AND (pr.ends_at IS NULL OR pr.ends_at > now())
        ), 0) AS discount_percent
      FROM requested r
      LEFT JOIN products p ON p.id = r.product_id
    ),
    totals AS (
      SELECT
        count(*) AS item_count,
        bool_and(id IS NOT NULL AND base_price IS NOT NULL AND (
          SELECT available FROM products WHERE products.id = priced.id
        )) AS valid,
        COALESCE(SUM((base_price * (100 - discount_percent) / 100)::bigint * quantity), 0)::bigint AS subtotal,
        COALESCE(jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'quantity', quantity,
          'unitPrice', (base_price * (100 - discount_percent) / 100)::integer,
          'lineTotal', (base_price * (100 - discount_percent) / 100)::integer * quantity
        )), '[]'::jsonb) AS items
      FROM priced
    )
    INSERT INTO orders (
      reference, idempotency_key, customer_name, phone, delivery_area, landmark, note,
      items, subtotal, delivery_fee, total
    )
    SELECT
      ${reference}, ${idempotencyKey}::uuid, ${name}, ${phone}, ${area}, ${landmark}, ${note},
      totals.items, totals.subtotal,
      CASE WHEN totals.subtotal >= ${STORE.freeDeliveryThreshold} THEN 0 ELSE ${STORE.deliveryFee} END,
      totals.subtotal + CASE WHEN totals.subtotal >= ${STORE.freeDeliveryThreshold} THEN 0 ELSE ${STORE.deliveryFee} END
    FROM totals
    WHERE totals.valid = true AND totals.item_count = jsonb_object_length(${itemsJson}::jsonb)
    ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = orders.idempotency_key
    RETURNING reference, subtotal, delivery_fee, total, items
  `;
  if (!rows[0]) {
    return json({ error: "One or more selected products are unavailable or have no confirmed price. Please refresh the catalogue." }, 409);
  }

  const order = rows[0] as { reference: string; subtotal: number | string; delivery_fee: number | string; total: number | string; items: unknown };
  const subtotal = Number(order.subtotal);
  const deliveryFee = Number(order.delivery_fee);
  const total = Number(order.total);
  const resendKey = getServerEnv("RESEND_API_KEY");
  const orderEmail = getServerEnv("ORDER_EMAIL");
  const fromEmail = getServerEnv("FROM_EMAIL");
  if (resendKey && orderEmail && fromEmail) {
    try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${resendKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [orderEmail],
          subject: `New shop order ${order.reference}`,
          text: `Order ${order.reference}\nCustomer: ${name}\nPhone: ${phone}\nDelivery: ${area}, ${landmark}\nItems: ${JSON.stringify(order.items)}\nSubtotal: UGX ${subtotal}\nDelivery: UGX ${deliveryFee}\nTotal: UGX ${total}\nNote: ${note}`,
        }),
      });
      if (!emailResponse.ok) console.error("Order notification email failed:", emailResponse.status, await emailResponse.text());
    } catch (error) {
      console.error("Order notification email request failed:", error);
    }
  } else {
    console.warn("Order notification email is not configured. Order is saved in Neon:", order.reference);
  }

  return json({ ok: true, reference: order.reference, subtotal, deliveryFee, total }, 201);
});

export const ALL: APIRoute = () => methodNotAllowed(["POST"]);
