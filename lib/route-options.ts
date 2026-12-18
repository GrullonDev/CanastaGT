import type { planBudget } from "./budget-planner.ts";
import { storeNames } from "./storefront.ts";

type Result = ReturnType<typeof planBudget>;
type Plan = Result["ranked"][number] | Result["unavailable"][number];

export function routeOptions(result: Result, stops: string[]) {
  const plans: Plan[] = [...result.ranked, ...result.unavailable];
  const group = plans.find(p => p.stops.length === stops.length && stops.every(s => p.stops.includes(s)));
  let selected = plans.find(p => JSON.stringify(p.stops) === JSON.stringify(stops));
  if (group && !selected) {
    selected = { stops, subtotal: group.subtotal, allocations: group.allocations, status: "transporte-desconocido" };
    if ("total" in group) plans.push(selected);
    else plans[plans.indexOf(group)] = selected;
  }
  const redundant = (plan: Plan) => plans.some(p => p.stops.length < plan.stops.length &&
    p.stops.every(s => plan.stops.includes(s)) && p.subtotal <= plan.subtotal);
  plans.sort((a, b) => {
    if ("total" in a) return "total" in b ? a.total - b.total : -1;
    if ("total" in b) return 1;
    return Number(redundant(a)) - Number(redundant(b)) || a.subtotal - b.subtotal || a.stops.length - b.stops.length;
  });
  const keep = new Set([selected, plans.find(p => p.stops.length === 1)].filter(p => p !== undefined));
  for (const p of plans) if (keep.size < 3) keep.add(p);
  return { plans, selected, visible: plans.filter(p => keep.has(p)), more: plans.filter(p => !keep.has(p)) };
}

export function coverageMessage(result: Result, stops: string[], ids: string[], prices: Parameters<typeof planBudget>[2]) {
  const eligible = stops.filter(s => !result.ambiguousStores.includes(s));
  if (!eligible.length) return "";
  const messages: string[] = [];
  for (const id of ids) {
    if (result.missingIds.includes(id)) continue;
    const rows = prices.filter(p => p.id === id && !result.ambiguousStores.includes(p.store));
    const stores = storeNames.filter(s => rows.some(p => p.store === s));
    if (!rows.length || stores.some(s => eligible.includes(s))) continue;
    const p = rows[0];
    const subject = eligible.length === 1 ? eligible[0] + " no tiene" : eligible.length < stops.length
      ? new Intl.ListFormat("es").format(eligible) + " no tienen" : "Ninguna de las tiendas elegidas tiene";
    messages.push(subject + " precio de referencia para " + [p.name, p.brand, p.size, p.unit].join(" ") +
      ". Sí hay en " + new Intl.ListFormat("es").format(stores) + ".");
  }
  if (messages.length) return messages.join(" ") + " Agrega una de esas tiendas o quita el producto.";
  if (result.missingIds.length || stops.some(s => result.ambiguousStores.includes(s))) return "";
  return "Tu canasta se completa sin visitar todas estas tiendas. Quita una parada.";
}
