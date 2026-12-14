import { test } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../api.ts";
import { insertQuery } from "../db.ts";
import { stores, validate, type Entry, type Product } from "../model.ts";

const item = {
  storeId: 1, name: "Producto ficticio", category: "Pruebas", presentation: "100 g",
  price: "12.50", observedOn: "2024-02-29",
};
const now = new Date("2026-01-02T05:59:59Z");

function valid(changes: Record<string, unknown> = {}) {
  const result = validate({ ...item, ...changes }, now);
  assert("entry" in result);
  return result.entry;
}

test("los centavos no pasan por precios de punto flotante", () => {
  assert.equal(valid().priceCents, 1250);
  assert.equal(valid({ price: "0.1" }).priceCents + valid({ price: "0,20" }).priceCents, 30);
  assert.equal(valid({ price: "9999999,99" }).priceCents, 999999999);
  assert.equal(valid({ price: "0.01" }).priceCents, 1);
  assert.equal(valid().brand, null);
  assert.equal(valid({ brand: "  Marca  " }).brand, "Marca");
});

test("rechaza entradas ambiguas y fechas futuras según Guatemala", () => {
  for (const [key, samples] of Object.entries({
    storeId: [0, 5, 1.5, "1", null], name: ["", "  ", "x".repeat(121), 7, "a\0b"],
    brand: [false, "x".repeat(81)], category: ["", "x".repeat(81)],
    presentation: [" ", "x".repeat(121)],
    price: ["", " ", " 12", "1e3", "0", "-1", "0.00", "1,200.00", "1.200,00", "12.345", "10000000", 12],
    observedOn: ["", "2025-02-29", "2026-02-30", "2026-01-02", "0000-01-01", "2024-2-1"],
  })) {
    for (const value of samples) {
      const result = validate({ ...item, [key]: value }, now);
      assert("fields" in result && result.fields[key], key + String(value));
    }
  }
  assert.equal(valid({ observedOn: "2026-01-01" }).observedOn, "2026-01-01");
});

test("cuatro nombres distintos, identificadores estables", () => {
  assert.deepEqual(stores({ CATALOG_STORE_1: " Uno ", CATALOG_STORE_2: "Dos" }),
    [{ id: 1, name: "Uno" }, { id: 2, name: "Dos" }, { id: 3, name: "Walmart" }, { id: 4, name: "Maxi Despensa" }]);
  assert.deepEqual(stores({}).map(s => s.name), ["La Torre", "Paiz", "Walmart", "Maxi Despensa"]);
  assert.throws(() => stores({ CATALOG_STORE_4: "paiz" }));
  assert.throws(() => stores({ CATALOG_STORE_1: " " }));
  assert.throws(() => stores({ CATALOG_STORE_1: "Úno", CATALOG_STORE_2: "uno" }));
});

test("psql recibe los datos como parámetro sin interpolación SQL", () => {
  const entry = valid({ name: "'; DROP TABLE products; --\n\\q <script>" });
  const query = insertQuery(entry);
  assert(!query.includes("DROP TABLE"));
  const param = query.match(/\\bind (\S+)/)?.[1];
  assert(param);
  assert.deepEqual(JSON.parse(Buffer.from(param, "base64").toString()), entry);
});

const host = "127.0.0.1:3100";
const env = { CATALOG_PORT: "3100" };
function request(input?: unknown, headers = {}) {
  return new Request("http://" + host + "/api/catalogo", {
    method: input === undefined ? "GET" : "POST",
    headers: { host, "content-type": "application/json", ...headers },
    body: typeof input === "string" ? input : JSON.stringify(input),
  });
}

test("API distingue tiendas y presentaciones, sin datos iniciales", async () => {
  const rows: Product[] = [];
  const db = {
    list: async () => rows,
    save: async (entry: Entry) => {
      const row = { id: String(rows.length + 1), ...entry };
      rows.push(row);
      return row;
    },
  };
  assert.deepEqual((await (await handle(request(), db, env)).json()).products, []);
  for (const input of [item, { ...item, storeId: 2 }, { ...item, presentation: "200 g" }]) {
    const response = await handle(request(input), db, env);
    assert.equal(response.status, 201);
    assert.equal((await response.json()).product.priceCents, 1250);
  }
  const result = await (await handle(request(), db, env)).json();
  assert.equal(result.stores.length, 4);
  assert.deepEqual(result.products.map((p: Product) => [p.storeId, p.presentation]),
    [[1, "100 g"], [2, "100 g"], [1, "200 g"]]);
});

test("un fallo de base no parece una lista vacía ni revela detalles", async () => {
  const fail = async () => { throw new Error("detalle interno"); };
  const db = { list: fail, save: fail };
  for (const req of [request(), request(item)]) {
    const response = await handle(req, db, env);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /detalle interno/);
  }
  for (const req of [request("{"), request(null), request(item, { "content-type": "text/plain" }), request({ ...item, price: "1e3" })]) {
    assert.equal((await handle(req, db, env)).status, 400);
  }
  for (const headers of [{ host: "externo.test" }, { origin: "https://externo.test" }]) {
    assert.equal((await handle(request(item, headers), db, env)).status, 403);
  }
});
