import { STORE } from "../config/store";

export const YELLOWBIRD_ZONE_2_BANDS = [
  { id: "1-2", label: "1–2 km", maxKm: 2, fee: 4_000 },
  { id: "2-5", label: "2–5 km", maxKm: 5, fee: 5_600 },
  { id: "5-10", label: "5–10 km", maxKm: 10, fee: 9_000 },
  { id: "10-15", label: "10–15 km", maxKm: 15, fee: 13_250 },
  { id: "15-20", label: "15–20 km", maxKm: 20, fee: 17_500 },
  { id: "20-25", label: "20–25 km", maxKm: 25, fee: 21_750 },
  { id: "25-30", label: "25–30 km", maxKm: 30, fee: 26_000 },
  { id: "30-40", label: "30–40 km", maxKm: 40, fee: 32_350 },
] as const;

export type DeliveryZone = "local" | "outside";
export type DeliveryBand = typeof YELLOWBIRD_ZONE_2_BANDS[number]["id"];
export type DeliverySelectionBand = DeliveryBand | "pending";

export function isDeliveryZone(value: unknown): value is DeliveryZone {
  return value === "local" || value === "outside";
}

export function isDeliveryBand(value: unknown): value is DeliveryBand {
  return YELLOWBIRD_ZONE_2_BANDS.some((band) => band.id === value);
}

export function isDeliverySelectionBand(value: unknown): value is DeliverySelectionBand {
  return value === "pending" || isDeliveryBand(value);
}

export function getDeliveryFee(zone: DeliveryZone, band: DeliverySelectionBand | null = null): number | null {
  if (zone === "local") return band === null ? STORE.deliveryFee : null;
  if (band === null || band === "pending") return null;
  const selectedBand = YELLOWBIRD_ZONE_2_BANDS.find((item) => item.id === band);
  return selectedBand && selectedBand.maxKm > STORE.localDeliveryMaxKm ? selectedBand.fee : null;
}
