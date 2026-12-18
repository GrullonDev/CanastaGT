import assert from "node:assert/strict";
import test from "node:test";
import { routeOptions, coverageMessage } from "../lib/route-options.ts";
import { planBudget } from "../lib/budget-planner.ts";

const stores = ["La Torre", "Paiz", "Walmart", "Maxi Despensa"];
const prices = stores.map((store, i) => ({ id: "a", name: "Azúcar", brand: "Ejemplo", size: 500, unit: "g",
  store, branch: "Central", source: "ejemplo", from: "2025-01-02", price: i + 1, kind: "normal" as const, condition: "" }));
const basket = [{ id: "a", quantity: 4 }];

test("orden, selección en orden inverso y reserva de la mejor tienda individual", () => {
  const result = planBudget(100, basket, prices, [{ stops: stores.slice(0, 2), cents: 1 },
    { stops: stores.slice(1, 3), cents: 30 }]);
  const reversed = stores.slice(0, 2).reverse();
  const options = routeOptions(result, reversed);
  assert.deepEqual(options.visible.map(p => p.stops), [stores.slice(0, 2), [stores[0]], reversed]);
  assert.equal(options.selected, options.visible[2]);
  assert.deepEqual(options.plans.slice(0, 6).map(p => p.stops), [stores.slice(0, 2), stores.slice(1, 3), ...stores.map(s => [s])]);
  assert.equal(options.more.length, options.plans.length - 3);
  const unknown = options.plans.slice(6);
  assert.deepEqual(unknown.map(p => p.stops), [...unknown].sort((a,b) => a.subtotal - b.subtotal || a.stops.length - b.stops.length).map(p => p.stops));
});

test("cobertura por presentación, paradas sobrantes y referencias excluidas", () => {
  const rows = prices.slice(1, 3);
  const result = planBudget(100, basket, rows, []);
  assert.equal(coverageMessage(result, [stores[0]], ["a"], rows),
    "La Torre no tiene precio de referencia para Azúcar Ejemplo 500 g. Sí hay en Paiz y Walmart. Agrega una de esas tiendas o quita el producto.");
  assert.match(coverageMessage(result, [stores[0], stores[3]], ["a"], rows), /^Ninguna de las tiendas elegidas/);
  for (const stops of [[stores[0], stores[1]], stores.slice(1, 3)]) {
    const one = planBudget(100, [{ id: "a", quantity: 1 }], rows, []);
    assert.equal(routeOptions(one, stops).selected, undefined);
    assert.equal(coverageMessage(one, stops, ["a"], rows), "Tu canasta se completa sin visitar todas estas tiendas. Quita una parada.");
  }
  const excluded = { ...result, ambiguousStores: ["Paiz"], missingIds: ["b"] };
  assert.match(coverageMessage(excluded, [stores[0]], ["a","b"], rows), /Sí hay en Walmart\./);
  assert.equal(coverageMessage(excluded, ["Paiz"], ["b"], rows), "");
});

test("nombra solo las tiendas válidas si se eligió una ambigua", () => {
  const rows = [prices[1]];
  const result = { ...planBudget(100, basket, rows, []), ambiguousStores: ["Maxi Despensa"] };
  const rest = " precio de referencia para Azúcar Ejemplo 500 g. Sí hay en Paiz. Agrega una de esas tiendas o quita el producto.";
  assert.equal(coverageMessage(result, ["Maxi Despensa", "La Torre"], ["a"], rows), "La Torre no tiene" + rest);
  assert.equal(coverageMessage(result, ["La Torre", "Maxi Despensa", "Walmart"], ["a"], rows), "La Torre y Walmart no tienen" + rest);
});
