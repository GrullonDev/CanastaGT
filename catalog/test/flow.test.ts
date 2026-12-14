import { test } from "node:test";
import assert from "node:assert/strict";
import { observarHoyGt, filtrarYOrdenarProductos, validarNuevoProducto } from "../../app/catalogo/validacion.ts";
import { handle } from "../api.ts";
import type { Entry, Product } from "../model.ts";

test("el formulario, la API y el filtro conservan tienda, presentación y centavos", async () => {
  const rows: Product[] = [];
  const db = {
    list: async () => rows,
    save: async (entry: Entry) => {
      const row = { id: String(rows.length + 1), ...entry };
      rows.push(row);
      return row;
    },
  };
  const host = "127.0.0.1:3100";
  const headers = { host, "content-type": "application/json", origin: "http://" + host };
  const url = headers.origin + "/api/catalogo";
  const env = { CATALOG_PORT: "3100", CATALOG_STORE_1: "Uno", CATALOG_STORE_2: "Dos" };
  const get = async () => (await handle(new Request(url, { headers }), db, env)).json();
  const { stores } = await get();
  for (const storeId of ["1", "2", "3", "4"]) {
    const result = validarNuevoProducto({
      storeId, category: "Prueba", name: "Café ficticio", brand: "",
      presentation: storeId + "00 g", price: storeId === "1" ? "12,50" : "00000000.10",
      observedOn: "2024-02-29",
    }, stores, "2024-03-01");
    assert(result.ok);
    const post = new Request(url, { method: "POST", headers, body: JSON.stringify(result.payload) });
    const response = await handle(post, db, env);
    assert.equal(response.status, 201);
  }
  const { products } = await get();
  for (const storeId of [1, 2, 3, 4]) {
    const visible = filtrarYOrdenarProductos(products, { storeId, busqueda: "CAFE", category: "Prueba" });
    assert.equal(visible.length, 1);
    assert.equal(visible[0].presentation, storeId + "00 g");
    assert.equal(visible[0].priceCents, storeId === 1 ? 1250 : 10);
  }
});

test("un formulario abierto cruza medianoche en Guatemala junto con la API", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-13T05:59:59Z") });
  let max = "";
  const cancelar = observarHoyGt(fecha => { max = fecha; });
  t.after(cancelar);
  const stores = [{ id: 1, name: "Uno" }, { id: 2, name: "Dos" }] as const;
  const form = {
    storeId: "1", category: "Prueba", name: "Café ficticio", brand: "Marca",
    presentation: "500 g", price: "12,50", observedOn: "2026-12-13",
  };
  const original = { ...form };
  const cliente = () => validarNuevoProducto(form, [...stores]);
  const host = "127.0.0.1:3100";
  const origin = "http://" + host;
  const servidor = () => handle(new Request(origin + "/api/catalogo", {
    method: "POST", headers: { host, origin, "content-type": "application/json" },
    body: JSON.stringify({ ...form, storeId: 1 }),
  }), { list: async () => [], save: async entry => ({ ...entry, id: "1" }) }, { CATALOG_PORT: "3100" });

  assert.equal(max, "2026-12-12");
  assert.equal(cliente().ok, false);
  assert.equal((await servidor()).status, 400);
  t.mock.timers.tick(1000);
  assert.equal(max, "2026-12-13");
  assert.equal(cliente().ok, true);
  assert.equal((await servidor()).status, 201);
  assert.deepEqual(form, original);
  form.observedOn = "2026-12-14";
  assert.equal(cliente().ok, false);
  assert.equal((await servidor()).status, 400);
});
