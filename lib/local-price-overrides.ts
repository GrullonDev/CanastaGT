import type { ReferencePrice } from "./storefront.ts";

type PriceMap = Readonly<Record<string, number>>;
const max = 999_999_999;

function validCents(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;
}

export function parseUserPrice(input: unknown): number | null {
  if (typeof input !== "string") return null;
  const m = /^([0-9]+)(?:[.,]([0-9]{1,2}))?$/.exec(input.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return validCents(cents) ? cents : null;
}

export function getOverrideKey(name: string, brand: string, size: number, unit: string, store: string): string {
  if (!Number.isFinite(size) || size <= 0) throw new Error("Invalid package size");
  return JSON.stringify([name, brand, size, unit, store]);
}

export function getOverrideStatus(map: PriceMap, reference: ReferencePrice | null, name: string, brand: string, size: number, unit: string, store: string) {
  const key = getOverrideKey(name, brand, size, unit, store);
  const manual = map[key];
  if (validCents(manual)) return { type: "override", value: manual } as const;
  if (reference && reference.name === name && reference.brand === brand && reference.size === size &&
      reference.unit === unit && reference.store === store && validCents(reference.price)) {
    return { type: "observed", value: reference.price } as const;
  }
  return { type: "missing" } as const;
}

export function setOverride(map: PriceMap, key: string, cents: number): Record<string, number> {
  if (!validCents(cents)) throw new Error("Invalid price in centavos");
  return { ...map, [key]: cents };
}

export function resetOverride(map: PriceMap, key: string): Record<string, number> {
  const next = { ...map };
  delete next[key];
  return next;
}

