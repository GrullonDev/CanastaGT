import test from "node:test";
import assert from "node:assert/strict";
import type { ReferencePrice } from "../lib/storefront.ts";
import { getOverrideKey, getOverrideStatus, parseUserPrice, resetOverride, setOverride } from "../lib/local-price-overrides.ts";

const identity = ["Frijol", "Ejemplo", 500, "g", "Paiz"] as const;
const key = getOverrideKey(...identity);
const observed: ReferencePrice = { name: "Frijol", brand: "Ejemplo", size: 500, unit: "g", store: "Paiz", branch: "Sucursal sin confirmar", from: "2026-12-13", price: 1500, source: "https://example.com/frijol" };

test("parses quetzales exactly and rejects ambiguous or out-of-range input", () => {
  for (const [raw, expected] of [["10.50", 1050], ["5,2", 520], ["250", 25000], ["0.01", 1], ["9999999.99", 999999999], ["1,000", null], ["12abc", null], ["1e2", null], ["0", null], ["-1", null], ["10000000", null], [undefined, null]] as const) {
    assert.equal(parseUserPrice(raw), expected);
  }
});
test("keeps personal price across refresh and resets to latest reference", () => {
  const empty = {};
  const personal = setOverride(empty, key, 1200);
  assert.deepEqual(empty, {});
  const updated = { ...observed, price: 1800 };
  assert.deepEqual(getOverrideStatus(personal, updated, ...identity), { type: "override", value: 1200 });
  assert.deepEqual(getOverrideStatus(resetOverride(personal, key), updated, ...identity), { type: "observed", value: 1800 });
  assert.equal(personal[key], 1200);
});
test("accepts a personal price without an observation, but never returns zero", () => {
  assert.deepEqual(getOverrideStatus(setOverride({}, key, 1200), null, ...identity), { type: "override", value: 1200 });
  assert.deepEqual(getOverrideStatus({}, null, ...identity), { type: "missing" });
});
test("separates package sizes and stores and allows decimal sizes", () => {
  const personal = setOverride({}, key, 1200);
  assert.notEqual(getOverrideKey("Frijol", "Ejemplo", 2.5, "kg", "Paiz"), key);
  assert.deepEqual(getOverrideStatus(personal, observed, "Frijol", "Ejemplo", 1000, "g", "Paiz"), { type: "missing" });
  assert.deepEqual(getOverrideStatus(personal, observed, "Frijol", "Ejemplo", 500, "g", "La Torre"), { type: "missing" });
});
test("rejects invalid values even when loaded from saved data", () => {
  for (const cents of [0, -1, NaN, Infinity, 12.5, 1_000_000_000]) {
    assert.throws(() => setOverride({}, key, cents));
    assert.deepEqual(getOverrideStatus({[key]: cents}, {...observed, price: cents}, ...identity), {type:"missing"});
  }
});

