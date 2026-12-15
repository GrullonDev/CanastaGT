import { esFechaValidaIso } from "../app/catalogo/validacion.ts";
import { storeNames, type ReferencePrice, type StorefrontState } from "./storefront.ts";

type Price = ReferencePrice & { id: string };
type Selection = { id: string; quantity: number };
type Fare = { stops: string[]; cents: number };
type Allocation = Price & { quantity: number };
type BasketCost = { subtotal: number; allocations: Allocation[] };
type Route = BasketCost & { stops: string[] };
type Known = Route & { transport: number; total: number; balance: number };
const identity = (p: Pick<ReferencePrice, "name" | "brand" | "size" | "unit">) => JSON.stringify([p.name, p.brand, p.size, p.unit]);

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RangeError(message);
}

function integer(value: number, min = 0) {
  check(Number.isSafeInteger(value) && value >= min, "Importe o cantidad inválidos");
  return value;
}

// La copia pública aprobada puede contener únicamente referencias sin ID.
export function historicalPrices(snapshot: Extract<StorefrontState, { status: "ready" }>): Price[] {
  const reserved = new Set(snapshot.products.map(product => product.id));
  return (snapshot.references ?? []).map(p => {
    const descriptor = identity(p);
    const matches = snapshot.products.filter(product => identity(product) === descriptor);
    check(matches.length <= 1, "Variante ambigua");
    let id = descriptor;
    while (reserved.has(id)) id = "#" + id;
    return { ...p, id: matches[0]?.id ?? id };
  });
}

export function planBudget(budget: number, basket: Selection[], approvedPrices: Price[], fares: Fare[]) {
  integer(budget);
  const ids = new Set<string>();
  check(basket.length, "Canasta vacía");
  for (const { id, quantity } of basket) {
    integer(quantity, 1);
    check(id?.trim() && !ids.has(id), "Selección ambigua");
    ids.add(id);
  }
  const variants = new Map<string, string>();
  const latest = new Map<string, Price>();
  const branches = new Map<string, string>();
  const ambiguous = new Set<string>();
  const seen = new Set<string>();
  for (const p of approvedPrices) {
    integer(p.price, 1);
    check(Number.isFinite(p.size) && p.size > 0, "Tamaño inválido");
    check([p.id, p.name, p.brand, p.unit, p.branch, p.source].every(v => v?.trim()) &&
      storeNames.includes(p.store) && esFechaValidaIso(p.from), "Referencia inválida");
    check(!variants.has(p.id) || variants.get(p.id) === identity(p), "Variante ambigua");
    variants.set(p.id, identity(p));
    if (!ids.has(p.id)) continue;
    if (branches.has(p.store) && branches.get(p.store) !== p.branch) ambiguous.add(p.store);
    branches.set(p.store, p.branch);
    const key = JSON.stringify([p.id, p.store]);
    const dated = JSON.stringify([key, p.branch, p.from]);
    check(!seen.has(dated), "Observación ambigua");
    seen.add(dated);
    if ((latest.get(key)?.from ?? "") < p.from) latest.set(key, p);
  }

  for (const [key, price] of latest) {
    if (ambiguous.has(price.store)) latest.delete(key);
  }
  const covered = new Set([...latest.values()].map(p => p.id));
  const missingIds = [...ids].filter(id => !covered.has(id));

  const bit = (store: string) => 1 << storeNames.indexOf(store);
  const quotes = new Map<number, Fare[]>();
  const itineraries = new Set<string>();
  for (const fare of fares) {
    integer(fare.cents);
    const { stops } = fare;
    const key = JSON.stringify(stops);
    check(stops.length && stops.every(s => storeNames.includes(s)) &&
      new Set(stops).size === stops.length && !itineraries.has(key), "Itinerario inválido");
    itineraries.add(key);
    const mask = stops.reduce((m, s) => m | bit(s), 0);
    quotes.set(mask, [...quotes.get(mask) ?? [], fare]);
  }

  let costs = new Map<number, BasketCost>([[0, { subtotal: 0, allocations: [] }]]);
  for (const { id, quantity } of basket) {
    const next = new Map<number, BasketCost>();
    const prices = storeNames.map(store => latest.get(JSON.stringify([id, store])));
    for (let mask = 1; mask < 16; mask++) {
      const used = prices.filter((_, i) => mask & (1 << i));
      if (used.length > quantity || used.some(p => !p)) continue;
      const sorted = (used as Price[]).sort((a, b) => a.price - b.price);
      // Una unidad por parada utilizada. El resto va al menor precio.
      const allocations = sorted.map((p, i) => ({ ...p, quantity: i ? 1 : quantity - used.length + 1 }));
      const itemCost = allocations.reduce((sum, p) => integer(sum + p.price * p.quantity), 0);
      for (const [previous, cost] of costs) {
        const combined = mask | previous;
        const subtotal = integer(cost.subtotal + itemCost);
        if (subtotal < (next.get(combined)?.subtotal ?? Infinity))
          next.set(combined, { subtotal, allocations: [...cost.allocations, ...allocations] });
      }
    }
    costs = next;
  }
  const ranked: Known[] = [];
  const unavailable: (Route & { status: "transporte-desconocido" })[] = [];
  for (const [mask, cost] of costs) {
    const routes = quotes.get(mask);
    if (!routes) unavailable.push({ ...cost, stops: storeNames.filter(s => mask & bit(s)), status: "transporte-desconocido" });
    for (const { stops, cents } of routes ?? []) {
      const total = integer(cost.subtotal + cents);
      ranked.push({ ...cost, stops, transport: cents, total, balance: budget - total });
    }
  }
  ranked.sort((a, b) => a.total - b.total || a.stops.length - b.stops.length ||
    JSON.stringify(a.stops).localeCompare(JSON.stringify(b.stops), "es"));
  const best = ranked[0] ?? null;
  let decision = "canasta-incompleta";
  if (best && best.balance >= 0) decision = "dentro-del-presupuesto";
  else if (unavailable.some(plan => plan.subtotal <= budget)) decision = "falta-transporte";
  else if (best || unavailable.length) decision = "presupuesto-insuficiente";
  return { basis: "estimaciones-históricas" as const, budget, ranked, unavailable, best,
    decision, missingIds, ambiguousStores: storeNames.filter(store => ambiguous.has(store)),
    scope: "Planes con costo total conocido" };
}
