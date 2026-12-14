import { esFechaValidaIso } from "../app/catalogo/validacion.ts";
import type { Observation } from "./contract.ts";
import { storeNames, type ReferencePrice, type StorefrontState } from "./storefront.ts";

const url = "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json";
type Product = Extract<StorefrontState, { status: "ready" }>["products"][number];
const invalid = "El catálogo publicado tiene datos inválidos.";

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function day(value: unknown): value is string {
  return text(value) && esFechaValidaIso(value);
}

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 999_999_999;
}

const origins = new Map([
  ["La Torre", "https://www.latorre.com.gt"],
  ["Paiz", "https://www.paiz.com.gt"],
  ["Walmart", "https://www.walmart.com.gt"],
  ["Maxi Despensa", "https://www.maxidespensa.com.gt"],
]);

function parseReferences(values: unknown, date: string): ReferencePrice[] | null {
  if (!Array.isArray(values)) return null;
  const references: ReferencePrice[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (!record(value)) return null;
    const { name, brand, size, unit, store, branch, from, price, source } = value;
    if (!text(name) || !text(brand) || !positive(size) || !text(unit) ||
        !text(store) || !text(branch) || !day(from) || from > date ||
        !positive(price) || value.kind !== "normal" || value.condition !== "" ||
        !text(source) || !URL.canParse(source)) return null;
    const url = new URL(source);
    if (url.protocol !== "https:" || url.origin !== origins.get(store) || url.username || url.password ||
        url.search || url.hash || !url.pathname.endsWith("/p")) return null;
    const key = JSON.stringify([name, brand, size, unit, store, branch, from]);
    if (seen.has(key)) return null;
    seen.add(key);
    references.push({ name, brand, size, unit, store, branch, from, price, source: url.href });
  }
  return references;
}

function parseSnapshot(snapshot: unknown, today: string): StorefrontState {
  const error = { status: "error", message: invalid } as const;
  if (!record(snapshot) || snapshot.approved !== true || snapshot.reuseConfirmed !== true) return error;
  const data = snapshot.data;
  if (!record(data)) return error;
  const stores = data.stores;
  if (data.status !== "ready" || !day(data.date) || data.date > today ||
      !Array.isArray(stores) || stores.length !== storeNames.length ||
      !storeNames.every(store => stores.includes(store))) return error;

  // Realtime Database omite las listas vacías al guardar JSON.
  const references = parseReferences(data.references === undefined ? [] : data.references, data.date);
  if (!references) return error;
  const products = data.products === undefined ? [] : data.products;
  const rows = data.rows === undefined ? [] : data.rows;
  if (!Array.isArray(products) || !Array.isArray(rows)) return error;
  const items = new Map<string, Product>();
  for (const product of products) {
    if (!record(product)) return error;
    const { id, name, brand, size, unit } = product;
    if (!text(id) || items.has(id) || !text(name) || !text(brand) || !positive(size) || !text(unit)) return error;
    items.set(id, { id, name, brand, size, unit });
  }

  const latest = new Map<string, Observation>();
  const seen = new Set<string>();
  for (const row of rows) {
    if (!record(row)) return error;
    const { id, store, price, from, until, available, condition, confirmed } = row;
    const product = text(id) && items.get(id);
    if (!product || row.size !== product.size || row.unit !== product.unit ||
        !text(store) || !storeNames.includes(store) || !positive(price) ||
        !day(from) || from > data.date || (until != null && (!day(until) || until < from)) ||
        typeof condition !== "string") return error;
    const key = JSON.stringify([product.id, store]);
    if (seen.has(key + from)) return error;
    seen.add(key + from);
    if ((latest.get(key)?.from ?? "") >= from) continue;
    latest.set(key, {
      id: product.id, size: product.size, unit: product.unit, store, price, from,
      until: until ?? "", condition, available: available === true && confirmed === true,
    });
  }
  const current = [...latest.values()].filter(row => row.available && !row.condition && row.until >= today);
  return { status: "ready", date: today, stores, products: [...items.values()], rows: current, references };
}

export async function readPublicCatalog(today: string, request = fetch, signal?: AbortSignal): Promise<StorefrontState> {
  let response: Response;
  try {
    response = await request(url, { method: "GET", credentials: "omit", redirect: "error", cache: "no-store", signal });
  } catch {
    return { status: "error", message: "No se pudo conectar con el catálogo." };
  }
  if (!response.ok) {
    return { status: "error", message: response.status === 401 || response.status === 403
      ? "El catálogo público no está autorizado." : "El catálogo no está disponible." };
  }
  try {
    return parseSnapshot(await response.json(), today);
  } catch {
    return { status: "error", message: invalid };
  }
}
