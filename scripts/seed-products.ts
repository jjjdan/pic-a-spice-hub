import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { parseProductsCsv } from "../src/lib/catalog";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set DATABASE_URL before seeding the product catalogue.");

const csv = await readFile(new URL("../products.csv", import.meta.url), "utf8");
const products = parseProductsCsv(csv);

const database = neon(connectionString);
for (const product of products) {
  await database`INSERT INTO products (id, name, local_name, category, pack_size, price, photo_url, available)
    VALUES (${product.id}, ${product.name}, ${product.localName}, ${product.category},
      ${product.packSize}, ${product.price}, ${product.photo}, ${product.available})
    ON CONFLICT (id) DO NOTHING`;
}

console.info(`Seeded ${products.length} products. Existing products and admin-edited prices were preserved.`);
