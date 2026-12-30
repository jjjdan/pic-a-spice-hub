import source from "../../products.csv?raw";
import { parseProductsCsv, type Product } from "../lib/catalog";

export type { Product } from "../lib/catalog";
export const products: Product[] = parseProductsCsv(source);

export const categories = [...new Set(products.map((product) => product.category))];

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function productUrl(product: Product): string {
  return `/products/${product.id}/`;
}

export function categoryUrl(category: string): string {
  return `/categories/${slugify(category)}/`;
}
