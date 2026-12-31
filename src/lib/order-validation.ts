import { cleanText, isRecord, validUgandanPhone } from "./http";
import { getDeliveryFee, isDeliverySelectionBand, isDeliveryZone, type DeliverySelectionBand, type DeliveryZone } from "./delivery";

export interface ValidOrder {
  idempotencyKey: string;
  name: string;
  phone: string;
  area: string;
  landmark: string;
  deliveryZone: DeliveryZone;
  deliveryBand: DeliverySelectionBand | null;
  note: string;
  items: Record<string, number>;
}

export type OrderValidation =
  | { ok: true; value: ValidOrder }
  | { ok: false; message: string };

function validItems(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.length <= 60 && entries.every(([id, quantity]) =>
    /^[a-z0-9][a-z0-9-]{0,79}$/.test(id) && Number.isInteger(quantity) && Number(quantity) >= 1 && Number(quantity) <= 99,
  );
}

export function validateOrder(body: unknown): OrderValidation {
  if (!isRecord(body)) return { ok: false, message: "Invalid order details." };
  if (typeof body.website === "string" && body.website.trim()) {
    return { ok: false, message: "Order could not be accepted." };
  }
  const name = cleanText(body.name, 100);
  const phone = cleanText(body.phone, 30);
  const area = cleanText(body.area, 100);
  const landmark = cleanText(body.landmark, 200);
  const deliveryZone = isDeliveryZone(body.deliveryZone) ? body.deliveryZone : null;
  const deliveryBand = body.deliveryBand === "" || body.deliveryBand === null
    ? null
    : isDeliverySelectionBand(body.deliveryBand) ? body.deliveryBand : undefined;
  const note = typeof body.note === "string" ? body.note.trim() : "";
  const idempotencyKey = typeof body.idempotencyKey === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotencyKey)
    ? body.idempotencyKey
    : null;

  const validDeliverySelection = deliveryZone === "local"
    ? deliveryBand === null
    : deliveryZone === "outside" && (deliveryBand === "pending" || getDeliveryFee("outside", deliveryBand) !== null);
  if (!name || !phone || !validUgandanPhone(phone) || !area || !landmark || !validDeliverySelection ||
    deliveryBand === undefined || note.length > 200 ||
    !validItems(body.items) || !idempotencyKey) {
    return {
      ok: false,
      message: "Check your name, Ugandan phone number, delivery area, landmark, delivery zone and distance band, note, and item quantities.",
    };
  }
  if (!deliveryZone || deliveryBand === undefined) return { ok: false, message: "Invalid delivery selection." };

  return {
    ok: true,
    value: { idempotencyKey, name, phone, area, landmark, deliveryZone, deliveryBand, note, items: body.items },
  };
}
