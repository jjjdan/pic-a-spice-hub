import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { matchesProductSearch, parseProductsCsv } from "../src/lib/catalog";
import { getDeliveryFee } from "../src/lib/delivery";
import { calculateOrderTotals, discountedUnitPrice } from "../src/lib/pricing";
import { validateOrder } from "../src/lib/order-validation";
import { getProductPhoto, productPhotoFallbacks } from "../src/data/product-photos";
import { createAdminCookie, isAdminRequest } from "../src/lib/auth";

const validOrder = {
  idempotencyKey: "70c98fbd-54b3-4f69-9ce5-f5efc14425b2",
  name: "Customer",
  phone: "+256701234567",
  area: "Kampala",
  landmark: "Near the market",
  deliveryZone: "outside",
  deliveryBand: "10-15",
  note: "",
  items: { cumin: 1 },
};

test("delivery charge applies below UGX 100,000 and is free at UGX 100,000", () => {
  assert.deepEqual(calculateOrderTotals([{ price: 49_999, quantity: 1 }], 5_000), {
    subtotal: 49_999, deliveryFee: 5_000, total: 54_999, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([{ price: 99_999, quantity: 1 }], 13_250), {
    subtotal: 99_999, deliveryFee: 13_250, total: 113_249, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([{ price: 100_000, quantity: 1 }], 13_250), {
    subtotal: 100_000, deliveryFee: 0, total: 100_000, unpricedItems: 0,
  });
  assert.deepEqual(calculateOrderTotals([], 5_000), { subtotal: 0, deliveryFee: 0, total: 0, unpricedItems: 0 });
});

test("delivery selection charges local rate through 10 km and YellowBIRD rates beyond", () => {
  assert.equal(getDeliveryFee("local"), 5_000);
  assert.equal(getDeliveryFee("local", null), 5_000);
  assert.equal(getDeliveryFee("local", "10-15"), null);
  assert.equal(getDeliveryFee("outside", "5-10"), null);
  assert.equal(getDeliveryFee("outside", "10-15"), 13_250);
  assert.equal(getDeliveryFee("outside", "15-20"), 17_500);
  assert.equal(getDeliveryFee("outside", "30-40"), 32_350);
  assert.equal(getDeliveryFee("outside"), null);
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

test("product photos use local images only when no database photo is set", () => {
  assert.equal(getProductPhoto("cloves"), "/images/products/cloves.webp");
  assert.equal(getProductPhoto("turmeric"), "/images/products/turmeric.webp");
  assert.equal(getProductPhoto("vanilla"), "/images/products/vanilla.webp");
  assert.equal(getProductPhoto("moringa"), "/images/products/moringa.webp");
  assert.equal(getProductPhoto("turmeric", "/api/media/turmeric"), "/api/media/turmeric");
  assert.equal(getProductPhoto("new-product"), "");
});

test("every bundled product photo maps to a catalogue product and WebP asset", async () => {
  const csv = await readFile(new URL("../products.csv", import.meta.url), "utf8");
  const productIds = new Set(parseProductsCsv(csv).map((product) => product.id));
  assert.equal(productPhotoFallbacks.size, 31);
  for (const [productId, photoPath] of productPhotoFallbacks) {
    assert.ok(productIds.has(productId), `Unknown product ID: ${productId}`);
    const image = await readFile(new URL(`../public${photoPath}`, import.meta.url));
    assert.equal(image.toString("ascii", 0, 4), "RIFF");
    assert.equal(image.toString("ascii", 8, 12), "WEBP");
  }
});

test("discount totals use whole UGX and price-on-request lines do not add a guessed price", () => {
  assert.equal(discountedUnitPrice(5_000, 10), 4_500);
  assert.deepEqual(calculateOrderTotals([
    { price: 5_000, quantity: 2, discountPercent: 10 },
    { price: null, quantity: 1 },
  ], 5_000), { subtotal: 9_000, deliveryFee: 5_000, total: 14_000, unpricedItems: 1 });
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
  assert.equal(validateOrder({ ...validOrder, deliveryBand: "5-10" }).ok, false);
  assert.equal(validateOrder({ ...validOrder, deliveryBand: "over-40" }).ok, false);
  assert.equal(validateOrder({ ...validOrder, deliveryBand: "pending" }).ok, true);
  assert.equal(validateOrder({ ...validOrder, deliveryZone: "local", deliveryBand: null }).ok, true);
  assert.equal(validateOrder({ ...validOrder, deliveryZone: "local", deliveryBand: "10-15" }).ok, false);
});

test("database schema makes an order idempotency key unique", async () => {
  const schema = await readFile(new URL("../migrations/001_initial.sql", import.meta.url), "utf8");
  assert.match(schema, /idempotency_key uuid NOT NULL UNIQUE/);
});

test("admin login session expires after one hour", () => {
  const previousSecret = process.env.ADMIN_SESSION_SECRET;
  process.env.ADMIN_SESSION_SECRET = "test-admin-session-secret-with-at-least-32-characters";
  try {
    const cookie = createAdminCookie();
    assert.match(cookie, /Max-Age=3600/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.equal(isAdminRequest(new Request("https://example.test/api/admin/session", {
      headers: { cookie: cookie.split(";")[0] },
    })), true);
    assert.equal(isAdminRequest(new Request("https://example.test/api/admin/session")), false);
    const legacyPayload = Buffer.from(JSON.stringify({ exp: Date.now() + 60 * 60 * 1000 })).toString("base64url");
    const legacySignature = createHmac("sha256", process.env.ADMIN_SESSION_SECRET).update(legacyPayload).digest("base64url");
    assert.equal(isAdminRequest(new Request("https://example.test/api/admin/session", {
      headers: { cookie: `pic_admin=${legacyPayload}.${legacySignature}` },
    })), false);
  } finally {
    if (previousSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = previousSecret;
  }
});
