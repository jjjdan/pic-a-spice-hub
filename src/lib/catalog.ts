import Papa from "papaparse";

export interface Product {
  id: string;
  name: string;
  localName: string;
  category: string;
  packSize: string;
  price: number | null;
  photo: string;
  available: boolean;
}

export function matchesProductSearch(product: Product, query: string): boolean {
  const normalize = (value: string) => value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim()
    .replace(/\s+/g, " ");
  const needle = normalize(query);
  if (!needle) return true;
  return normalize(`${product.id} ${product.name} ${product.localName} ${product.category}`).includes(needle);
}

const REQUIRED_COLUMNS = ["id", "name", "localName", "category", "packSize", "price", "photo", "available"];

export function parseProductsCsv(csv: string): Product[] {
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });
  if (parsed.errors.length) {
    throw new Error(`Could not parse products.csv: ${parsed.errors.map((error) => error.message).join("; ")}`);
  }
  if (!REQUIRED_COLUMNS.every((column) => parsed.meta.fields?.includes(column))) {
    throw new Error(`products.csv must contain these columns: ${REQUIRED_COLUMNS.join(", ")}`);
  }

  const seenIds = new Set<string>();
  return parsed.data.map((row, index) => {
    const id = row.id?.trim();
    const name = row.name?.trim();
    const category = row.category?.trim();
    const priceText = row.price?.trim() ?? "";

    if (!id || !name || !category) {
      throw new Error(`products.csv row ${index + 2} is missing an id, name, or category`);
    }
    if (seenIds.has(id)) throw new Error(`Duplicate product id in products.csv: ${id}`);
    seenIds.add(id);

    const price = priceText ? Number(priceText) : null;
    if (price !== null && (!Number.isSafeInteger(price) || price < 0)) {
      throw new Error(`Invalid price for product "${id}" in products.csv`);
    }
    const availableText = row.available?.trim().toLowerCase();
    if (!["yes", "no", "true", "false"].includes(availableText ?? "")) {
      throw new Error(`Invalid availability for product "${id}" in products.csv`);
    }

    return {
      id,
      name,
      localName: row.localName?.trim() ?? "",
      category,
      packSize: row.packSize?.trim() ?? "",
      price,
      photo: row.photo?.trim() ?? "",
      available: availableText === "yes" || availableText === "true",
    };
  });
}
