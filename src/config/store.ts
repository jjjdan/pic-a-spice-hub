export const STORE = {
  name: "PIC A SPICE HUB",
  tagline: "Authentic and natural taste of nature",
  currency: "UGX",
  deliveryFee: 5_000,
  localDeliveryMaxKm: 10,
  freeDeliveryThreshold: 100_000,
  packSizePlaceholder: "Pack size to be confirmed",
} as const;

export function formatUGX(amount: number): string {
  return new Intl.NumberFormat("en-UG", { maximumFractionDigits: 0 }).format(amount);
}
