import type { APIRoute } from "astro";
import { getServerEnv } from "../lib/env";

export const prerender = false;

export const GET: APIRoute = () => {
  const siteUrl = getServerEnv("SITE_URL")?.replace(/\/+$/, "");
  const sitemap = siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : "";
  return new Response(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n${sitemap}`, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
};
