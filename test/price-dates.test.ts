import assert from "node:assert/strict";
import test from "node:test";
import { priceDates } from "../lib/price-dates.ts";

const today = "2026-12-18";
test("observaciones únicas, repetidas y antigüedad en días de calendario", () => {
  for (const [date, expected] of [
    [today, "18 dic 2026 (hoy)"], ["2026-12-17", "17 dic 2026 (ayer)"],
    ["2026-12-13", "13 dic 2026 (hace 5 días)"],
  ]) assert.equal(priceDates([date, date], today), "Precios observados el " + expected + ".");
});

test("el rango respeta el orden cronológico y avisa desde los 30 días", () => {
  assert.equal(priceDates(["2026-12-13", "2026-12-10"], today),
    "Precios observados entre el 10 dic 2026 y el 13 dic 2026.");
  assert.doesNotMatch(priceDates(["2026-11-19"], today), /desactualizados/);
  assert.match(priceDates([today, "2026-11-18"], today), /Pueden estar desactualizados\.$/);
});

test("omite observaciones inválidas y futuras", () => {
  assert.equal(priceDates([], today), "");
  assert.equal(priceDates(["2026-02-30", "invalid", "2026-12-19"], today), "");
  assert.equal(priceDates([today], "invalid"), "");
});
