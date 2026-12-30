import { neon } from "@neondatabase/serverless";
import { getServerEnv } from "./env";

export function getDb() {
  const connectionString = getServerEnv("DATABASE_URL");
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured. See README.md for deployment setup.");
  }
  return neon(connectionString);
}

export interface DbProduct {
  id: string;
  name: string;
  local_name: string;
  category: string;
  pack_size: string;
  price: number | string | null;
  photo_url: string;
  has_photo?: boolean;
  available: boolean;
}

export interface PublicPromotion {
  id: string;
  title: string;
  description: string;
  discount_percent: number;
  product_id: string | null;
}

export function toProduct(row: DbProduct) {
  return {
    id: row.id,
    name: row.name,
    localName: row.local_name,
    category: row.category,
    packSize: row.pack_size,
    price: row.price === null ? null : Number(row.price),
    photo: row.photo_url || (row.has_photo && row.id ? `/api/media/${encodeURIComponent(row.id)}` : ""),
    available: row.available,
  };
}
