import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { matchesProductSearch, parseProductsCsv } from "../src/lib/catalog";
import { calculateOrderTotals, discountedUnitPrice } from "../src/lib/pricing";
import { validateOrder } from "../src/lib/order-validation";

const validOrder = {
  idempotencyKey: "70c98fbd-54b3-4f69-9ce5-f5efc14425b2",
  name: "Customer",
  phone: "+256701234567",
  area: "Kampala",
  landmark: "Near the market",
  note: "",
  items: { cumin: 1 },
};

test("delivery charge applies below UGX 100,000 and is free at UGX 100,000", () => {
  assert.deepEqual(calculateOrderTotals([{ price: 49_999, quantity: 1 }]), {
    subtotal: 49_999, deliveryFee: 5_000, total: 54_999, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([{ price: 99_999, quantity: 1 }]), {
    subtotal: 99_999, deliveryFee: 5_000, total: 104_999, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([{ price: 100_000, quantity: 1 }]), {
    subtotal: 100_000, deliveryFee: 0, total: 100_000, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([]), { subtotal: 0, deliveryFee: 0, total: 0, unpricedItems: 0 });
});

test("catalogue search matches names, IDs, categories, and normalized text", async () => {
  const csv = await readFile(new URL("../products.csv", import.meta.url), "utf8");
  const products = parseProductsCsv(csv);
  assert.equal(products.filter((product) => matchesProductSearch(product, "cumin")).length, 1);
  assert.equal(products.filter((product) => matchesProductSearch(product, "jackfruit seed")).length, 1);
  assert.equal(products.filter((product) => matchesProductSearch(product, "whole spices")).length > 0, true);
  assert.equal(products.filter((product) => matchesProductSearch(product, "  CUMIN  ")).length, 1);
  assert.equal(products.filter((product) => matchesProductSearch(product, "missing product")).length, 0);
});

test("discount totals use whole UGX and price-on-request lines do not add a guessed price", () => {
  assert.equal(discountedUnitPrice(5_000, 10), 4_500);
  assert.deepEqual(calculateOrderTotals([
    { price: 5_000, quantity: 2, discountPercent: 10 },
    { price: null, quantity: 1 },
  ]), { subtotal: 9_000, deliveryFee: 5_000, total: 14_000, unpricedItems: 1 });
});

test("CSV parser rejects duplicate product IDs and accepts blank prices", () => {
  const header = "id,name,localName,category,packSize,price,photo,available\n";
  assert.throws(() => parseProductsCsv(`${header}cumin,Cumin,,Spices,,, ,yes\ncumin,More cumin,,Spices,,, ,yes`), /Duplicate product id/);
  const [unpriced] = parseProductsCsv(`${header}coffee,Coffee,,Other,,,,yes`);
  assert.equal(unpriced.price, null);
});

test("order validation rejects invalid phone, honeypot, and over-cap quantities", () => {
  assert.equal(validateOrder(validOrder).ok, true);
  assert.equal(validateOrder({ ...validOrder, phone: "123" }).ok, false);
  assert.equal(validateOrder({ ...validOrder, website: "bot" }).ok, false);
  assert.equal(validateOrder({ ...validOrder, items: { cumin: 100 } }).ok, false);
});

test("database schema makes an order idempotency key unique", async () => {
  const schema = await readFile(new URL("../migrations/001_initial.sql", import.meta.url), "utf8");
  assert.match(schema, /idempotency_key uuid NOT NULL UNIQUE/);
});
