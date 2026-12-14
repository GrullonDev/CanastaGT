import { storeNames } from "../lib/storefront.ts";

export type Entry = {
  storeId: number;
  name: string;
  brand: string | null;
  category: string;
  presentation: string;
  priceCents: number;
  observedOn: string;
};

export type Product = Entry & { id: string };

export function stores(env: Record<string, string | undefined>) {
  const names = storeNames.map((name, i) => (env[`CATALOG_STORE_${i + 1}`] ?? name).trim());
  if (names.some((name, i) => !name || names.slice(0, i).some(other =>
    name.localeCompare(other, "es", { sensitivity: "base" }) === 0))) {
    throw new Error("Configura supermercados con nombres distintos.");
  }
  return names.map((name, index) => ({ id: index + 1, name }));
}

export function validate(input: unknown, now = new Date()): { entry: Entry } | { fields: Record<string, string> } {
  const values: Record<string, unknown> = input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {};
  const fields: Record<string, string> = {};
  function text(key: string, max: number) {
    const raw = values[key];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value || value.length > max || value.includes("\0")) fields[key] = `Escribe entre 1 y ${max} caracteres.`;
    return value;
  }
  const name = text("name", 120);
  const brand = values.brand == null || (typeof values.brand === "string" && !values.brand.trim())
    ? null : text("brand", 80);
  const category = text("category", 80);
  const presentation = text("presentation", 120);
  const { storeId, price, observedOn } = values;
  if (typeof storeId !== "number" || !Number.isInteger(storeId) || storeId < 1 || storeId > storeNames.length) fields.storeId = "Elige un supermercado.";
  const amount = typeof price === "string" && /^0*(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(price);
  const priceCents = amount ? Number(amount[1]) * 100 + Number((amount[2] ?? "").padEnd(2, "0")) : 0;
  if (!priceCents) fields.price = "Ingresa de Q0.01 a Q9999999.99 sin separadores de miles.";

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Guatemala" }).format(now);
  const date = typeof observedOn === "string" ? observedOn : "";
  const parsed = new Date(date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "0001-01-01" || date > today ||
      !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    fields.observedOn = "Elige una fecha válida que no sea futura.";
  }
  if (Object.keys(fields).length || typeof storeId !== "number") return { fields };
  return { entry: { storeId, name, brand, category, presentation, priceCents, observedOn: date } };
}
