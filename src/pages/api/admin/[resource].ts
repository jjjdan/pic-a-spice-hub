import type { APIRoute } from "astro";
import { STORE } from "../../../config/store";
import { requireAdmin } from "../../../lib/auth";
import { getDb } from "../../../lib/db";
import { cleanText, isRecord, json, methodNotAllowed, parseJson, withApiErrors } from "../../../lib/http";

export const prerender = false;

const ORDER_STATUSES = ["new", "confirmed", "delivered", "paid", "cancelled"];
const COMPLAINT_STATUSES = ["new", "in_progress", "resolved", "closed"];
const REVIEW_STATUSES = ["pending", "approved", "rejected"];

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
}

function parsePhoto(value: unknown): { data: string | null; type: string | null } | null {
  if (value === undefined || value === null || value === "") return { data: null, type: null };
  if (typeof value !== "string") return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length > 2_000_000) return null;
  return { data: match[2], type: match[1] };
}

async function getResource(resource: string): Promise<Response> {
  const db = getDb();
  switch (resource) {
    case "products": {
      const rows = await db`SELECT id, name, local_name, category, pack_size, price, photo_url,
        (photo_data IS NOT NULL) AS has_photo, available, updated_at
        FROM products ORDER BY category, name`;
      return json({ products: rows });
    }
    case "promotions": {
      const rows = await db`SELECT id, title, description, discount_percent, product_id, starts_at, ends_at, active, created_at
        FROM promotions ORDER BY created_at DESC`;
      return json({ promotions: rows });
    }
    case "orders": {
      const rows = await db`SELECT reference, customer_name, phone, delivery_area, landmark, note, items, subtotal,
        delivery_fee, delivery_fee_pending, total, status, created_at FROM orders ORDER BY created_at DESC LIMIT 300`;
      return json({ orders: rows });
    }
    case "complaints": {
      const rows = await db`SELECT id, customer_name, phone, message, status, admin_note, created_at, updated_at
        FROM complaints ORDER BY created_at DESC LIMIT 300`;
      return json({ complaints: rows });
    }
    case "reviews": {
      const rows = await db`SELECT r.id, r.product_id, p.name AS product_name, r.customer_name, r.rating, r.body,
        r.status, r.created_at FROM reviews r JOIN products p ON p.id = r.product_id
        ORDER BY r.created_at DESC LIMIT 300`;
      return json({ reviews: rows });
    }
    case "analytics": {
      const [visits, orderStats, dailyVisits, orderStatuses, topProducts, complaintCount, reviewCount] = await Promise.all([
        db`SELECT count(*)::integer AS total_visits,
            count(DISTINCT visitor_id)::integer AS unique_visitors,
            count(*) FILTER (WHERE created_at >= now() - interval '24 hours')::integer AS visits_24h,
            count(*) FILTER (WHERE created_at >= now() - interval '30 days')::integer AS visits_30d
            FROM site_visits`,
        db`SELECT count(*)::integer AS order_count,
            count(*) FILTER (WHERE status = 'new')::integer AS new_orders,
            COALESCE(sum(total) FILTER (WHERE status IN ('paid', 'delivered')), 0)::integer AS realized_sales
            FROM orders WHERE created_at >= now() - interval '30 days'`,
        db`SELECT to_char(days.day, 'YYYY-MM-DD') AS day,
            count(v.id)::integer AS visits
            FROM generate_series(
              date_trunc('day', now()) - interval '6 days',
              date_trunc('day', now()),
              interval '1 day'
            ) AS days(day)
            LEFT JOIN site_visits v ON v.created_at >= days.day AND v.created_at < days.day + interval '1 day'
            GROUP BY days.day ORDER BY days.day`,
        db`SELECT status, count(*)::integer AS count
            FROM orders
            WHERE created_at >= now() - interval '30 days'
            GROUP BY status ORDER BY status`,
        db`SELECT line->>'id' AS product_id, line->>'name' AS name,
            sum((line->>'quantity')::integer)::integer AS units
            FROM orders, jsonb_array_elements(items) AS item(line)
            WHERE orders.created_at >= now() - interval '30 days' AND orders.status <> 'cancelled'
            GROUP BY line->>'id', line->>'name' ORDER BY units DESC LIMIT 10`,
        db`SELECT count(*)::integer AS open_complaints FROM complaints WHERE status IN ('new', 'in_progress')`,
        db`SELECT count(*)::integer AS pending_reviews FROM reviews WHERE status = 'pending'`,
      ]);
      return json({
        analytics: {
          ...(visits[0] ?? {}),
          ...(orderStats[0] ?? {}),
          dailyVisits,
          orderStatuses,
          topProducts,
          openComplaints: complaintCount[0]?.open_complaints ?? 0,
          pendingReviews: reviewCount[0]?.pending_reviews ?? 0,
        },
      });
    }
    default:
      return json({ error: "Unknown admin resource." }, 404);
  }
}

async function createResource(request: Request, resource: string): Promise<Response> {
  const body: unknown = await parseJson(request);
  if (!isRecord(body)) return json({ error: "Invalid request data." }, 400);
  const db = getDb();

  if (resource === "products") {
    const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
    const name = cleanText(body.name, 100);
    const category = cleanText(body.category, 80);
    const localName = typeof body.localName === "string" ? body.localName.trim().slice(0, 100) : "";
    const packSize = typeof body.packSize === "string" ? body.packSize.trim().slice(0, 80) : "";
    const price = body.price === "" || body.price === null ? null : Number(body.price);
    const photo = parsePhoto(body.photoData);
    const photoUrl = typeof body.photoUrl === "string" ? body.photoUrl.trim() : "";
    const available = body.available !== false;
    if (!validId(id) || !name || !category || (price !== null && (!Number.isSafeInteger(price) || price < 0 || price > 1_000_000_000)) ||
      !photo || (photoUrl && !/^https:\/\//i.test(photoUrl))) {
      return json({ error: "Check the product ID, name, category, non-negative whole-number price, and HTTPS photo URL." }, 400);
    }
    const duplicate = await db`SELECT id FROM products WHERE id = ${id} LIMIT 1`;
    if (duplicate[0]) return json({ error: "That product ID already exists. Edit the existing product instead." }, 409);
    await db`INSERT INTO products (id, name, local_name, category, pack_size, price, photo_url, photo_data, photo_type, available)
      VALUES (${id}, ${name}, ${localName}, ${category}, ${packSize}, ${price}, ${photoUrl}, ${photo.data}, ${photo.type}, ${available})`;
    return json({ ok: true }, 201);
  }

  if (resource === "promotions") {
    const title = cleanText(body.title, 120);
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
    const percent = body.discountPercent === "" || body.discountPercent === undefined ? 0 : Number(body.discountPercent);
    const productId = body.productId ? (validId(body.productId) ? body.productId : null) : null;
    const startsAt = typeof body.startsAt === "string" && body.startsAt ? new Date(body.startsAt) : null;
    const endsAt = typeof body.endsAt === "string" && body.endsAt ? new Date(body.endsAt) : null;
    if (!title || !Number.isInteger(percent) || percent < 0 || percent > 90 ||
      (body.productId && !productId) || (startsAt && !Number.isFinite(startsAt.getTime())) ||
      (endsAt && !Number.isFinite(endsAt.getTime())) || (startsAt && endsAt && startsAt >= endsAt)) {
      return json({ error: "Check the promotion title, 0–90% discount, product, and date range." }, 400);
    }
    await db`INSERT INTO promotions (title, description, discount_percent, product_id, starts_at, ends_at)
      VALUES (${title}, ${description}, ${percent}, ${productId}, ${startsAt?.toISOString() ?? null}, ${endsAt?.toISOString() ?? null})`;
    return json({ ok: true }, 201);
  }

  return json({ error: "This resource cannot be created." }, 405);
}

async function updateResource(request: Request, resource: string): Promise<Response> {
  const body: unknown = await parseJson(request);
  if (!isRecord(body)) return json({ error: "Invalid update data." }, 400);
  const db = getDb();
  const id = typeof body.id === "string" ? body.id : "";

  if (resource === "products") {
    if (!validId(id)) return json({ error: "Invalid product ID." }, 400);
    const name = cleanText(body.name, 100);
    const category = cleanText(body.category, 80);
    const localName = typeof body.localName === "string" ? body.localName.trim().slice(0, 100) : "";
    const packSize = typeof body.packSize === "string" ? body.packSize.trim().slice(0, 80) : "";
    const price = body.price === "" || body.price === null ? null : Number(body.price);
    const photo = parsePhoto(body.photoData);
    const photoUrl = typeof body.photoUrl === "string" ? body.photoUrl.trim() : "";
    const available = body.available !== false;
    if (!name || !category || (price !== null && (!Number.isSafeInteger(price) || price < 0 || price > 1_000_000_000)) || !photo || (photoUrl && !/^https:\/\//i.test(photoUrl))) {
      return json({ error: "Check the product details, non-negative whole-number price, and image URL." }, 400);
    }
    const rows = await db`UPDATE products SET
      name = ${name}, local_name = ${localName}, category = ${category}, pack_size = ${packSize},
      price = ${price}, photo_url = ${photoUrl},
      photo_data = COALESCE(${photo.data}, photo_data),
      photo_type = COALESCE(${photo.type}, photo_type),
      available = ${available}, updated_at = now()
      WHERE id = ${id} RETURNING id`;
    if (!rows[0]) return json({ error: "Product not found." }, 404);
    if (body.removePhoto === true) {
      await db`UPDATE products SET photo_data = NULL, photo_type = NULL, photo_url = '' WHERE id = ${id}`;
    }
    return json({ ok: true });
  }

  if (resource === "promotions") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid promotion ID." }, 400);
    const active = body.active === true;
    const rows = await db`UPDATE promotions SET active = ${active} WHERE id = ${id}::uuid RETURNING id`;
    return rows[0] ? json({ ok: true }) : json({ error: "Promotion not found." }, 404);
  }

  if (resource === "orders") {
    if (Object.hasOwn(body, "deliveryFee")) {
      if (typeof body.deliveryFee !== "number" || !Number.isSafeInteger(body.deliveryFee) || body.deliveryFee < 0 || body.deliveryFee > 1_000_000) {
        return json({ error: "Delivery fee must be a whole amount from UGX 0 to UGX 1,000,000." }, 400);
      }
      const deliveryFee = body.deliveryFee;
      const rows = await db`UPDATE orders SET
        delivery_fee = CASE WHEN subtotal >= ${STORE.freeDeliveryThreshold} THEN 0 ELSE ${deliveryFee} END,
        total = subtotal + CASE WHEN subtotal >= ${STORE.freeDeliveryThreshold} THEN 0 ELSE ${deliveryFee} END,
        delivery_fee_pending = false
        WHERE reference = ${id} RETURNING reference`;
      return rows[0] ? json({ ok: true }) : json({ error: "Order not found." }, 404);
    }
    if (!ORDER_STATUSES.includes(String(body.status))) return json({ error: "Invalid order status." }, 400);
    const status = String(body.status);
    const rows = await db`UPDATE orders SET status = ${status}
      WHERE reference = ${id}
        AND (NOT delivery_fee_pending OR ${status} NOT IN ('delivered', 'paid'))
      RETURNING reference`;
    if (!rows[0] && ["delivered", "paid"].includes(status)) {
      const existing = await db`SELECT delivery_fee_pending FROM orders WHERE reference = ${id} LIMIT 1`;
      if (existing[0]?.delivery_fee_pending) {
        return json({ error: "Confirm the delivery fee before marking this order delivered or paid." }, 409);
      }
    }
    return rows[0] ? json({ ok: true }) : json({ error: "Order not found." }, 404);
  }

  if (resource === "complaints") {
    if (!/^[0-9a-f-]{36}$/i.test(id) || !COMPLAINT_STATUSES.includes(String(body.status))) {
      return json({ error: "Invalid complaint update." }, 400);
    }
    const note = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 1000) : "";
    const rows = await db`UPDATE complaints SET status = ${String(body.status)}, admin_note = ${note}, updated_at = now()
      WHERE id = ${id}::uuid RETURNING id`;
    return rows[0] ? json({ ok: true }) : json({ error: "Complaint not found." }, 404);
  }

  if (resource === "reviews") {
    if (!/^[0-9a-f-]{36}$/i.test(id) || !REVIEW_STATUSES.includes(String(body.status))) {
      return json({ error: "Invalid review update." }, 400);
    }
    const rows = await db`UPDATE reviews SET status = ${String(body.status)} WHERE id = ${id}::uuid RETURNING id`;
    return rows[0] ? json({ ok: true }) : json({ error: "Review not found." }, 404);
  }

  return json({ error: "This resource cannot be updated." }, 405);
}

export const ALL: APIRoute = withApiErrors(async ({ request, params }) => {
  if (!requireAdmin(request)) return json({ error: "Sign in required." }, 401);
  const resource = params.resource ?? "";
  switch (request.method) {
    case "GET": return getResource(resource);
    case "POST": return createResource(request, resource);
    case "PUT": return updateResource(request, resource);
    default: return methodNotAllowed(["GET", "POST", "PUT"]);
  }
});
