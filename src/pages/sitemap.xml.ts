import type { APIRoute } from "astro";
import { getDb } from "../lib/db";
import { getServerEnv } from "../lib/env";
import { withApiErrors } from "../lib/http";
import { slugify } from "../data/products";

export const prerender = false;

export const GET: APIRoute = withApiErrors(async () => {
  const siteUrl = getServerEnv("SITE_URL")?.replace(/\/+$/, "");
  if (!siteUrl) return new Response("SITE_URL is not configured", { status: 503 });
  const db = getDb();
  const [products, categories] = await Promise.all([
    db`SELECT id FROM products WHERE available = true ORDER BY id`,
    db`SELECT DISTINCT category FROM products WHERE available = true ORDER BY category`,
  ]);
  const urls = [
    `${siteUrl}/`,
    `${siteUrl}/about/`,
    ...categories.map((row) => `${siteUrl}/categories/${slugify(String(row.category))}/`),
    ...products.map((row) => `${siteUrl}/products/${encodeURIComponent(String(row.id))}/`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
    .map((url) => `<url><loc>${escapeXml(url)}</loc></url>`).join("")}</urlset>`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
});

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (character) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", "\"": "&quot;",
  })[character] ?? character);
}
