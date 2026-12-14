import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compare, parseCsv } from "../lib/engine.ts";

const csv = readFileSync("data/piloto.csv", "utf8");
const rows = parseCsv(csv);
const date = "2026-12-12";
const items = [
  { id: "arroz", size: 1000, unit: "g", quantity: 1000 },
  { id: "frijol", size: 500, unit: "g", quantity: 500 },
];

test("Q300 frente a Q275 más Q20 de viaje", () => {
  const result = compare(items, rows, date, 2000);
  assert.equal(result.single?.total, 30000);
  assert.equal(result.split?.subtotal, 27500);
  assert.equal(result.split?.total, 29500);
  assert.equal(result.netSavings, 500);
  assert.equal(result.savingsPercent, 1.7);
  assert.equal(result.best, "split");
});

test("viaje igual o superior al ahorro", () => {
  for (const travel of [2500, 2501, 3000]) {
    assert.equal(compare(items, rows, date, travel).best, "single");
  }
});

test("sin referencia completa no hay porcentaje", () => {
  const result = compare(items, [rows[1], rows[2]], date, 0);
  assert.equal(result.single, null);
  assert.equal(result.best, "split");
  assert.equal(result.savingsPercent, null);
  assert.equal(result.netSavings, null);
});

test("faltantes, presentaciones distintas y ofertas no elegibles", () => {
  for (const patch of [{size: 500}, {unit: "kg"}, {available: false},
    {condition: "membresía"}, {from: "2026-12-13"},
    {from: "2026-12-01", until: "2026-12-11"}]) {
    assert.equal(compare(items, [rows[1], {...rows[2], ...patch}], date, 0).best, null);
  }
  assert.equal(compare(items, [rows[0]], date, 0).best, null);
  assert.equal(compare(items, rows, "2026-12-20", 0).best, null);
});

test("última observación y vencimiento inclusivo", () => {
  const updated = [...rows, {...rows[2], from: "2026-12-13", available: false}];
  assert.equal(compare(items, updated, "2026-12-19", 0).single?.total, 30000);
  assert.equal(compare(items, updated, "2026-12-19", 0).best, "single");
});

test("paquetes enteros y desempate independiente del orden del CSV", () => {
  const tied = rows.map(r => ({...r, price: 500}));
  const basket = [{...items[0], quantity: 1001}];
  const result = compare(basket, tied, date, 0);
  assert.equal(result.single?.total, 1000);
  assert.equal(result.single?.purchases[0].store, "tienda_demo_a");
  assert.deepEqual(compare(basket, tied.reverse(), date, 0), result);
});

test("tres mínimos individuales no permiten visitar tres tiendas", () => {
  const third = {...rows[0], id: "otro", store: "c", price: 100};
  const basket = [...items, {...items[0], id: "otro"}];
  const result = compare(basket, [...rows, third, {...third, store: rows[0].store, price: 200}], date, 0);
  assert.equal(result.split?.total, 27700);
});

test("validación de captura y dinero", () => {
  assert.equal(parseCsv(readFileSync("data/precios.ejemplo.csv", "utf8")).length, 2);
  for (const bad of ["15.3", "-1", "0", "1e3", "9007199254740992"]) {
    assert.throws(() => parseCsv(csv.replace("15000", bad)));
  }
  for (const bad of [csv.replace("GTQ", "USD"), csv.replace("12-19", "02-30"),
    csv.replace("1000", "999"), csv.replaceAll("demo_b", "demo_a")]) {
    assert.throws(() => parseCsv(bad));
  }
  assert.throws(() => compare(items, rows, date, -1));
});

test("todas las coberturas de tres productos en cuatro tiendas", () => {
  const basket = [...items, {...items[0], id: "otro"}];
  const prices = [110, 200, 350, 390, 140, 210, 240, 470, 130, 180, 300, 100];
  const catalog = prices.map((price, i) => ({
    ...rows[0], ...basket[Math.floor(i / 4)], price, store: String(i % 4),
  }));
  for (let mask = 0; mask < 4096; mask++) {
    const selected = catalog.filter((_, i) => mask & (1 << i));
    let single = Infinity, split = Infinity;
    for (const a of selected.filter(r => r.id === "arroz")) {
      for (const b of selected.filter(r => r.id === "frijol")) {
        for (const c of selected.filter(r => r.id === "otro")) {
          const count = new Set([a.store, b.store, c.store]).size;
          const total = a.price + b.price + c.price;
          if (count === 1) single = Math.min(single, total);
          if (count === 2) split = Math.min(split, total + 50);
        }
      }
    }
    const result = compare(basket, selected, date, 50);
    assert.equal(result.single?.total ?? Infinity, single);
    assert.equal(result.split?.total ?? Infinity, split);
  }
});

test("las seis parejas cubren la canasta sin inventar una referencia individual", () => {
  const lines = csv.trim().split("\n");
  const four = parseCsv([...lines, lines[1].replace("demo_a", "demo_c"), lines[2].replace("demo_a", "demo_d")].join("\n"));
  const stores = [...new Set(four.map(r => r.store))];
  assert.equal(stores.length, 4);
  for (const [i, a] of stores.entries()) {
    for (const b of stores.slice(i + 1)) {
      const offers = [{ ...rows[0], store: a }, { ...rows[1], store: b }];
      const result = compare(items, offers, date, 100);
      assert.equal(result.split?.total, 30100);
      assert.equal(result.savingsPercent, null);
      assert.equal(result.best, "split");
      assert.equal(compare(items, [offers[0], { ...offers[1], size: 501 }], date, 0).best, null);
    }
  }
});
