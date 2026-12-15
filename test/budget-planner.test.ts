import { test } from "node:test";
import assert from "node:assert/strict";
import { historicalPrices, planBudget } from "../lib/budget-planner.ts";
import { storeNames } from "../lib/storefront.ts";
import { readPublicCatalog } from "../lib/public-catalog.ts";

const prices = storeNames.flatMap((store, i) => storeNames.map((_, j) => ({
  id: String(j), name: "Producto " + j, brand: "Ejemplo", size: 100, unit: "g",
  store, branch: "Central", from: "2026-12-01", source: "Registro ficticio", price: i === j ? 10 : 100,
})));
const basket = storeNames.map((_, i) => ({ id: String(i), quantity: 1 }));
const fares = Array.from({ length: 15 }, (_, i) => ({
  stops: storeNames.filter((_, j) => (i + 1) & (1 << j)), cents: 0,
}));

test("quince combinaciones completas, cuatro paradas ganan y un centavo decide", () => {
  const result = planBudget(40, basket, prices, fares);
  assert.equal(result.ranked.length, 15);
  for (const p of result.ranked) {
    assert.deepEqual(new Set(p.allocations.map(a => a.store)), new Set(p.stops));
    assert.equal(new Set(p.allocations.map(a => a.id)).size, 4);
    assert.equal(p.total, 10 * p.stops.length + 100 * (4 - p.stops.length));
  }
  assert.equal(result.best?.balance, 0);
  assert.equal(result.decision, "dentro-del-presupuesto");
  const over = planBudget(39, basket, prices, fares);
  assert.equal(over.best?.balance, -1);
  assert.equal(over.decision, "presupuesto-insuficiente");
});

test("transporte cambia ganador, conserva orden y desempata por paradas", () => {
  const four = fares[14];
  for (const cents of [90, 91]) {
    const result = planBudget(500, basket, prices, [
      fares[6], { ...four, cents }, { stops: [...four.stops].reverse(), cents: 200 },
    ]);
    assert.deepEqual(result.best?.stops, fares[6].stops);
    assert.equal(result.ranked[2].transport, 200);
    assert.deepEqual(result.ranked[2].stops, [...four.stops].reverse());
  }
});

test("un costo omitido mantiene la estimación sin veredicto", () => {
  const unknown = planBudget(40, basket, prices, []);
  assert.equal(unknown.best, null);
  assert.equal(unknown.decision, "falta-transporte");
  for (const p of unknown.unavailable) {
    assert.equal("total" in p || "balance" in p, false);
  }
  assert.equal(planBudget(40, basket, prices, [fares[14]]).best?.transport, 0);
});

test("canasta exacta, cantidades y entradas inválidas", () => {
  assert.equal(planBudget(40, basket, prices.slice(0, 3), fares).decision, "canasta-incompleta");
  assert.throws(() => planBudget(40, basket, [...prices, { ...prices[0], brand: "Otra" }], fares));
  assert.equal(planBudget(40, [{ id: "0", quantity: 3 }], prices, fares).best?.total, 30);
  for (const invalid of [-1, 0.5, NaN, Infinity, 2 ** 53]) {
    assert.throws(() => planBudget(invalid, basket, prices, fares));
    assert.throws(() => planBudget(40, [{ id: "0", quantity: invalid }], prices, fares));
    assert.throws(() => planBudget(40, basket, prices, [{ ...fares[0], cents: invalid }]));
  }
});

test("snapshot público con referencias únicamente conserva fuente y fecha históricas", async () => {
  const ref = { ...prices[0], kind: "normal", condition: "", source: "https://www.latorre.com.gt/ejemplo/p" };
  const snapshot = await readPublicCatalog("2026-12-14", async () => Response.json({
    approved: true, reuseConfirmed: true,
    data: { status: "ready", stores: storeNames, date: ref.from, references: [ref] },
  }));
  assert.ok(snapshot.status === "ready");
  assert.deepEqual(snapshot.rows, []);
  assert.deepEqual(snapshot.products, []);
  const product = { ...ref, id: "harina-exacta" };
  assert.equal(historicalPrices({ ...snapshot, products: [product] })[0].id, product.id);
  assert.throws(() => historicalPrices({ ...snapshot, products: [product, { ...product, id: "otro" }] }));
  const refs = historicalPrices(snapshot);
  const result = planBudget(10, [{ id: refs[0].id, quantity: 1 }], refs, [fares[0]]);
  assert.equal(result.basis, "estimaciones-históricas");
  assert.equal(result.best?.allocations[0].source, ref.source);
  assert.equal(result.best?.allocations[0].from, ref.from);
});

test("una tarifa pendiente solo impide decidir si el subtotal aún cabe", () => {
  const result = planBudget(40, basket, prices, [fares[6]]);
  assert.equal(result.decision, "falta-transporte");
  assert.equal(result.best?.total, 130);
  assert.equal(result.best?.balance, -90);
  assert.equal(planBudget(39, basket, prices, [fares[6]]).decision, "presupuesto-insuficiente");
  assert.equal(planBudget(39, basket, prices, []).decision, "presupuesto-insuficiente");
  assert.equal(planBudget(130, basket, prices, [fares[6]]).decision, "dentro-del-presupuesto");
});

test("una cadena con sucursales ambiguas queda excluida de todos los planes", () => {
  const conflict = { ...prices[0], branch: "Otra" };
  const refs = [...prices.slice(0, 8), conflict];
  const result = planBudget(500, basket, refs, fares);
  assert.deepEqual(result.ambiguousStores, [storeNames[0]]);
  assert.deepEqual(result.missingIds, []);
  assert.deepEqual(result.ranked.map(plan => plan.stops), [[storeNames[1]]]);
  assert.deepEqual(planBudget(500, basket, refs, []).unavailable.map(p => p.stops), [[storeNames[1]]]);
  const incomplete = planBudget(500, basket, [...prices.slice(0, 7), conflict], fares);
  assert.deepEqual(incomplete.ambiguousStores, [storeNames[0]]);
  assert.deepEqual(incomplete.missingIds, ["3"]);
  assert.equal(incomplete.decision, "canasta-incompleta");
  assert.equal(incomplete.best, null);
});

test("presentaciones fraccionarias conservan su identidad exacta", () => {
  const ref = { ...prices[0], size: 2.5, unit: "kg" };
  const other = { ...ref, id: "otro", size: 2.25, price: 1 };
  const result = planBudget(10, [basket[0]], [other, ref], fares);
  assert.equal(result.best?.allocations[0].size, 2.5);
  assert.equal(result.best?.total, 10);
  assert.throws(() => planBudget(10, [basket[0]], [ref, { ...other, id: ref.id }], fares));
  for (const size of [0, -1, Infinity, NaN]) {
    assert.throws(() => planBudget(10, [basket[0]], [{ ...ref, size }], fares));
  }
  assert.throws(() => planBudget(10, [basket[0]], [{ ...ref, price: 1.5 }], fares));
});
