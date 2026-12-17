import assert from "node:assert/strict";
import test from "node:test";
import { currentQuotes, emptyFares, hasSavedFares, locationKey, municipalities, readFares, routeKey, selectLocation, writeFare, zonesFor } from "../lib/saved-fares.ts";

const route = routeKey(["La Torre", "Paiz"]);
const reverse = routeKey(["Paiz", "La Torre"]);
const city = locationKey("Ciudad de Guatemala", "Zona 1");
const mixco = locationKey("Mixco", "Zona 1");

test("solo admite combinaciones completas del catálogo", () => {
  const numbers = [[...Array.from({ length: 19 }, (_, i) => i + 1), 21, 24, 25],
    [1, 2, 4, 5, 8], [1, 7, 8, 10], [1, 2, 4, 6, 7, 8], [1, 2, 4, 10], [1, 2, 3, 4]];
  municipalities.slice(0, -1).forEach((town, i) => {
    assert.deepEqual(zonesFor(town), numbers[i].map(n => "Zona " + n).concat("Otra zona"));
    assert.equal(locationKey(town, ""), "");
  });
  assert.equal(locationKey("Mixco", "Zona 19"), "");
  assert.equal(locationKey("Otro municipio", ""), "Otro municipio");
  assert.deepEqual(zonesFor("Otro municipio"), []);
});

test("ignora los datos corruptos y conserva cada fila válida", () => {
  for (const raw of [null, "{", "[]", "null"]) assert.deepEqual(readFares(raw), emptyFares());
  for (const invalid of [-1, 1.5, "0", null, 100_000_000_000]) {
    const rows = { [route]: 0, [reverse]: invalid, broken: 22, '["Paiz","Paiz"]': 33, '["Otra"]': 11 };
    assert.deepEqual(readFares(JSON.stringify({ location: "Mixco", fares: { [city]: rows, Mixco: rows } })),
      { location: "", fares: { [city]: { [route]: 0 } } });
  }
});

test("traspasa solo al completar, con prioridad para el cero guardado y aislamiento por municipio y orden", () => {
  const saved = writeFare(emptyFares(), city, route, "0");
  const drafts = new Map([[route, "7"], [reverse, "1,25"]]);
  assert.equal(selectLocation(saved, "", drafts), saved);
  const chosen = selectLocation(saved, city, drafts);
  assert.deepEqual(chosen.fares[city], { [route]: 0, [reverse]: 125 });
  assert.deepEqual(readFares(JSON.stringify(chosen)), chosen);
  assert.equal(hasSavedFares(chosen), true);
  assert.equal(hasSavedFares(emptyFares()), false);
  const other = selectLocation(chosen, mixco, new Map());
  assert.equal(currentQuotes(other, mixco, new Map(), route, null).size, 0);
  assert.deepEqual(writeFare(other, city, route, "").fares[city], { [reverse]: 125 });
  assert.equal(writeFare(other, "", route, "3"), other);
});

test("los prefijos solo modifican la vista y descartar el texto inválido recupera 25", () => {
  const saved = writeFare(emptyFares(), city, route, "25");
  for (const invalid of ["5-10", "1,000.00", "3.555"]) {
    let draft = "";
    for (const character of invalid) {
      draft += character;
      assert.equal(currentQuotes(saved, city, new Map(), route, draft).get(route), draft);
      assert.equal(saved.fares[city][route], 2500);
    }
    const finished = writeFare(saved, city, route, draft);
    assert.equal(currentQuotes(finished, city, new Map(), route, null).get(route), "25.00");
  }
});
