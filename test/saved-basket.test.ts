import assert from "node:assert/strict";
import test from "node:test";
import { basketStorageKey, readBasket, writeBasket } from "../lib/saved-basket.ts";

const ids = new Set(["a", "b"]);
test("lectura estricta conserva solo datos publicados y válidos", () => {
  for (const raw of ["{", "[]", "null", "5"]) assert.deepEqual(readBasket(raw, ids), readBasket(null, ids));
  for (const stops of [["Paiz", "Paiz"], ["Desconocida"], "Paiz"]) {
    const saved = readBasket(JSON.stringify({ budget: "123", stops, quantities: { a: 2, b: 100, antiguo: 4 } }), ids);
    assert.deepEqual([saved.budget, saved.stops, Object.entries(saved.quantities)], [null, [], [["a", 2]]]);
  }
  for (const n of [-1, 0.5, 1e12]) assert.equal(readBasket(JSON.stringify({ budget: n }), ids).budget, null);
});

test("relee la última edición, conserva el orden de visita y borra solo la canasta", () => {
  const items = new Map([["otras-preferencias", "1"]]);
  const storage = { getItem: (key: string) => items.get(key) ?? null, removeItem: (key: string) => items.delete(key),
    setItem: (key: string, value: string) => items.set(key, value) };
  writeBasket(storage, ids, { budget: 235 });
  const peer = JSON.parse(items.get(basketStorageKey)!);
  peer.quantities.b = 3;
  items.set(basketStorageKey, JSON.stringify(peer));
  writeBasket(storage, ids, { id: "a", quantity: 1 });
  for (const store of ["Walmart", "Paiz", "Walmart"]) writeBasket(storage, ids, { store, checked: true });
  writeBasket(storage, ids, { id: "a", quantity: null });
  assert.deepEqual(JSON.parse(items.get(basketStorageKey)!), { budget: 235, quantities: { b: 3 }, stops: ["Walmart","Paiz"] });
  writeBasket(storage, ids, null);
  assert.deepEqual([...items], [["otras-preferencias","1"]]);
});

test("reaplica en orden sobre los datos actuales y un vaciado descarta lo anterior", () => {
  let raw: string | null = JSON.stringify({ budget: 100, quantities: { b: 3 }, stops: ["Paiz"] });
  const storage = { getItem: () => raw, setItem: (_: string, value: string) => { raw = value; },
    removeItem: () => { raw = null; } };
  writeBasket(storage, ids, { budget: 200 }, { id: "a", quantity: 1 }, { budget: 300 });
  assert.deepEqual(JSON.parse(raw!), { budget: 300, quantities: { a: 1, b: 3 }, stops: ["Paiz"] });
  writeBasket(storage, ids, null, { budget: 5000 });
  assert.deepEqual(JSON.parse(raw!), { budget: 5000, quantities: {}, stops: [] });
});
