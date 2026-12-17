import { MAX_PAQUETES } from "../components/formato.ts";
import { storeNames } from "./storefront.ts";

export const basketStorageKey = "canastagt.saved-basket.v1";
type Basket = { budget: number | null; quantities: Record<string, number>; stops: string[] };
export type BasketChange = { budget: number | null } | { id: string; quantity: number | null } | { store: string; checked: boolean };
const empty = (): Basket => ({ budget: null, quantities: Object.create(null), stops: [] });
const integer = (n: unknown, max: number): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= max;

export function readBasket(raw: string | null, ids: ReadonlySet<string>): Basket {
  const basket = empty();
  if (!raw) return basket;
  let data;
  try { data = JSON.parse(raw); } catch { return basket; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return basket;
  if (integer(data.budget, 99_999_999_999)) basket.budget = data.budget;
  if (data.quantities && typeof data.quantities === "object" && !Array.isArray(data.quantities)) {
    for (const [id, n] of Object.entries(data.quantities)) {
      if (ids.has(id) && integer(n, MAX_PAQUETES)) basket.quantities[id] = n;
    }
  }
  if (Array.isArray(data.stops) && data.stops.every((s: string) => storeNames.includes(s)) &&
    new Set(data.stops).size === data.stops.length) basket.stops = data.stops;
  return basket;
}

export function writeBasket(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, ids: ReadonlySet<string>, ...changes: (BasketChange | null)[]) {
  let basket = changes[0] === null ? empty() : readBasket(storage.getItem(basketStorageKey), ids);
  for (const change of changes) {
    if (change === null) { basket = empty(); continue; }
    if ("budget" in change) basket.budget = change.budget;
    else if ("id" in change) {
      if (change.quantity === null) delete basket.quantities[change.id];
      else basket.quantities[change.id] = change.quantity;
    } else if (!change.checked) basket.stops = basket.stops.filter(s => s !== change.store);
    else if (!basket.stops.includes(change.store)) basket.stops.push(change.store);
  }
  if (basket.budget === null && !Object.keys(basket.quantities).length && !basket.stops.length)
    storage.removeItem(basketStorageKey);
  else storage.setItem(basketStorageKey, JSON.stringify(basket));
}
