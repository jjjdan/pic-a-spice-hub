import { STORE } from "../config/store";

export interface PricedLine {
  price: number | null;
  quantity: number;
  discountPercent?: number;
}

export interface OrderTotals {
  subtotal: number;
  deliveryFee: number;
  total: number;
  unpricedItems: number;
}

export function discountedUnitPrice(price: number, discountPercent = 0): number {
  if (!Number.isSafeInteger(price) || price < 0) throw new RangeError("Price must be a non-negative whole number.");
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 90) {
    throw new RangeError("Discount must be a whole percent between 0 and 90.");
  }
  return Math.floor(price * (100 - discountPercent) / 100);
}

export function calculateOrderTotals(lines: PricedLine[], quotedDeliveryFee: number): OrderTotals {
  if (!Number.isSafeInteger(quotedDeliveryFee) || quotedDeliveryFee < 0) {
    throw new RangeError("Delivery fee must be a non-negative whole number.");
  }
  let subtotal = 0;
  let unpricedItems = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      throw new RangeError("Quantity must be a whole number between 1 and 99.");
    }
    if (line.price === null) {
      unpricedItems += line.quantity;
      continue;
    }
    subtotal += discountedUnitPrice(line.price, line.discountPercent) * line.quantity;
    if (!Number.isSafeInteger(subtotal)) throw new RangeError("Order total exceeds the supported amount.");
  }
  const deliveryFee = lines.length === 0 || subtotal >= STORE.freeDeliveryThreshold ? 0 : quotedDeliveryFee;
  return { subtotal, deliveryFee, total: subtotal + deliveryFee, unpricedItems };
}
