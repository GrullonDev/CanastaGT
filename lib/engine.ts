import type { Comparison, Item, Observation, Plan } from "./contract.ts";

function check(ok: boolean, message = "Datos inválidos"): asserts ok {
  if (!ok) throw new RangeError(message);
}

function positive(n: number) {
  return Number.isSafeInteger(n) && n > 0;
}

function validDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);
}

const header = "producto_id,producto,marca,presentacion_cantidad,presentacion_unidad,tienda_id,sucursal_id,canal,fecha_observacion,fecha_vencimiento,moneda,precio_centavos,disponibilidad,condicion,fuente";

// Formato restringido del piloto, sin comillas ni campos multilínea.
export function parseCsv(csv: string): Observation[] {
  const [first, ...lines] = csv.trim().split(/\r?\n/);
  check(first === header, "Encabezado inválido");
  const sites = new Map<string, string>();
  const products = new Map<string, string>();
  const seen = new Set<string>();
  const rows = lines.map((line, i) => {
    const cells = line.split(",").map(s => s.trim());
    const [id, name, brand, amount, unit, store, site, channel, from, until,
      currency, cents, stock, condition, source] = cells;
    const size = Number(amount), price = Number(cents);
    const location = [site, channel].join(",");
    const product = [name, brand, size, unit].join(",");
    const key = [store, id, from].join(",");
    check(cells.length === 15 && !line.includes('"') &&
      cells.every((v, j) => j === 13 || v.length > 0) &&
      /^\d+$/.test(amount) && positive(size) && /^\d+$/.test(cents) && positive(price) &&
      validDate(from) && validDate(until) && from <= until &&
      currency === "GTQ" && source === "sintetica" &&
      ["disponible", "no_disponible", "sin_confirmar", "agotado"].includes(stock) &&
      (!sites.has(store) || sites.get(store) === location) &&
      (!products.has(id) || products.get(id) === product) &&
      !seen.has(key), "Fila inválida o contradictoria " + (i + 2));
    seen.add(key);
    sites.set(store, location);
    products.set(id, product);
    return { id, size, unit, store, price, from, until, available: stock === "disponible", condition };
  });
  check(sites.size >= 2 && sites.size <= 4, "Se requieren entre dos y cuatro tiendas");
  return rows;
}

function cheaper(current: Plan | null, next: Plan | undefined) {
  return next && (!current || next.total < current.total) ? next : current;
}

export function compare(items: Item[], rows: Observation[], date: string, travel: number): Comparison {
  check(validDate(date) && Number.isSafeInteger(travel) && travel >= 0);
  check(items.length > 0 && new Set(items.map(x => x.id)).size === items.length);
  for (const item of items) {
    check(!!item.id && !!item.unit && positive(item.size) && positive(item.quantity));
  }
  const stores = [...new Set(rows.map(r => r.store))].sort();
  check(stores.length <= 4);
  // Conservar la última observación incluso si retira una oferta anterior.
  const offers = stores.map(store => items.map(item => {
    let latest: Observation | undefined;
    for (const row of rows) {
      if (row.store !== store || row.id !== item.id || row.size !== item.size ||
          row.unit !== item.unit || row.from > date) continue;
      check(validDate(row.from) && validDate(row.until) && positive(row.price));
      if (!latest || latest.from < row.from) latest = row;
    }
    if (!latest?.available || latest.condition || latest.until < date) return null;
    const packages = Math.ceil(item.quantity / item.size);
    const subtotal = packages * latest.price;
    check(positive(subtotal));
    return { ...item, store, packages, subtotal };
  }));

  // Cada estado guarda el plan mínimo para las tiendas efectivamente usadas.
  // Al exigir dos bits para la división, ambas tiendas reciben una compra.
  let states = new Map<number, Plan>([[0, { purchases: [], subtotal: 0, travel: 0, total: 0 }]]);
  for (let i = 0; i < items.length; i++) {
    const next = new Map<number, Plan>();
    for (const [mask, plan] of states) {
      offers.forEach((list, index) => {
        const purchase = list[i];
        const used = mask | (1 << index);
        if (!purchase || (used !== mask && (mask & (mask - 1)))) return;
        const subtotal = plan.subtotal + purchase.subtotal;
        const extra = (used & (used - 1)) ? travel : 0;
        const total = subtotal + extra;
        check(positive(total));
        if (total < (next.get(used)?.total ?? Infinity)) {
          next.set(used, { purchases: [...plan.purchases, purchase], subtotal, travel: extra, total });
        }
      });
    }
    states = next;
  }
  let single: Plan | null = null;
  let split: Plan | null = null;
  for (const [mask, plan] of states) {
    if (mask & (mask - 1)) split = cheaper(split, plan);
    else single = cheaper(single, plan);
  }
  const netSavings = single && split ? single.total - split.total : null;
  return {
    single, split, netSavings,
    best: single && (!split || single.total <= split.total) ? "single" : split ? "split" : null,
    savingsPercent: single && netSavings !== null ? Math.round(netSavings * 1000 / single.total) / 10 : null,
  };
}
