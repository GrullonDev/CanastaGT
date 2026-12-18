import { referenceFor } from "../app/productos/references.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import variants from "../app/productos/variantes.json" with { type: "json" };
import { fixture } from "../lib/storefront.ts";

test("el catálogo solo contiene nombres, presentaciones y tiendas, sin precios ni datos de revisión", () => {
  assert.equal(variants.length, 24);
  assert.equal(new Set(variants.map(p => JSON.stringify([p.name, p.presentation]))).size, 24);
  assert.equal(variants.flatMap(p => p.stores).length, 57);
  for (const variant of variants) {
    assert.deepEqual(Object.keys(variant).sort(), ["name", "presentation", "stores"]);
    assert.equal(new Set(variant.stores).size, variant.stores.length);
    assert.ok(variant.stores.length && variant.stores.every(s => fixture.stores.includes(s)));
  }
});

test("las presentaciones sin equivalencia se conservan por separado", () => {
  for (const [brand, count] of [["Aceite vegetal", 2], ["Maseca", 2], ["Mister Huevo", 4], ["Caña Real", 3]] as const) {
    assert.equal(variants.filter(p => p.name.includes(brand)).length, count);
  }
  const sugar = variants.filter(p => p.name.includes("Caña Real") && p.presentation === "2.5 kg");
  assert.equal(sugar.length, 2);
  assert.deepEqual(sugar.find(p => p.name.includes("sin especificar"))?.stores, ["La Torre"]);
  assert.deepEqual(new Set(sugar.find(p => p.name.includes("fortificada"))?.stores), new Set(["Paiz", "Walmart", "Maxi Despensa"]));
});

test("una referencia solo se muestra para la variante, presentación y tienda exactas", () => {
  const example = {
    name: "Harina", brand: "Ejemplo", size: 500, unit: "g",
    store: "Paiz", price: 1234, from: "2026-01-02", branch: "Prueba", source: "https://www.paiz.com.gt/ejemplo/p",
  };
  const lookup = (refs: typeof example[]) => referenceFor(refs, "Harina Ejemplo", "500 g", "Paiz");
  assert.equal(lookup([example]), example);
  const older = { ...example, from: "2026-01-01" };
  assert.equal(lookup([older, example]), example);
  assert.equal(lookup([example, older]), example);
  assert.equal(lookup([example, older, { ...example, branch: "Otra" }]), undefined);
  assert.equal(lookup([]), undefined);
  for (const change of [{ name: "Otra" }, { brand: "Otra" }, { size: 100 }, { unit: "ml" }, { store: "Walmart" }]) {
    assert.equal(lookup([{ ...example, ...change }]), undefined);
  }
  assert.equal(lookup([example, { ...example, price: 1250 }]), undefined);
});
