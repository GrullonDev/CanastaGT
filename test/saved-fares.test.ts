import assert from "node:assert/strict";
import test from "node:test";
import { currentQuotes, emptyFares, hasSavedFares, readFares, routeKey, selectZone, writeFare, zones } from "../lib/saved-fares.ts";

const route = routeKey(["La Torre", "Paiz"]);
const reverse = routeKey(["Paiz", "La Torre"]);
const first = { ...emptyFares(), zone: "Zona 1" };

test("ofrece solo las zonas disponibles y otro municipio", () => {
  assert.deepEqual(zones, Array.from({ length: 25 }, (_, i) => i + 1)
    .filter(n => ![20, 22, 23].includes(n)).map(n => "Zona " + n).concat("Otro municipio"));
});

test("valida cada zona, recorrido e importe al leer", () => {
  for (const raw of [null, "{", "[]", "null"]) assert.deepEqual(readFares(raw), emptyFares());
  for (const invalid of [-1, 1.5, "0", null, 100_000_000_000]) {
    const rows = { [route]: 0, [reverse]: invalid, broken: 22, '["Paiz","Paiz"]': 33, '["Otra"]': 11 };
    assert.deepEqual(readFares(JSON.stringify({ zone: "Zona 20", fares: { "Zona 1": rows, "Zona 20": rows } })),
      { zone: "", fares: { "Zona 1": { [route]: 0 } } });
  }
});

test("guarda centavos por orden, conserva el último válido y borra solo el recorrido vacío", () => {
  const saved = writeFare(writeFare(first, route, "12,34"), reverse, "0");
  assert.deepEqual(saved.fares[first.zone], { [route]: 1234, [reverse]: 0 });
  assert.deepEqual(readFares(JSON.stringify(saved)), saved);
  assert.equal(writeFare(saved, route, "-1"), saved);
  assert.deepEqual(writeFare(saved, route, "").fares[first.zone], { [reverse]: 0 });
  assert.equal(hasSavedFares(first), true);
  const blank = emptyFares();
  assert.equal(writeFare(blank, route, "3"), blank);
  assert.equal(hasSavedFares(blank), false);
});

test("al elegir zona importa borradores sin sobrescribir cero ni mezclar recorridos de otras zonas", () => {
  const original = writeFare(first, route, "0");
  const blank = selectZone(original, "", new Map());
  const drafts = new Map([[route, "7"], [reverse, "1,25"]]);
  const chosen = selectZone(blank.saved, first.zone, drafts);
  assert.deepEqual(chosen.saved.fares[first.zone], { [route]: 0, [reverse]: 125 });
  assert.deepEqual(currentQuotes(chosen.saved, chosen.drafts), new Map([[route, "0.00"], [reverse, "1,25"]]));
  const other = selectZone(chosen.saved, "Otro municipio", chosen.drafts);
  assert.equal(currentQuotes(other.saved, other.drafts).size, 0);
});
