import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrarYOrdenarProductos, validarNuevoProducto } from "../../app/catalogo/validacion.ts";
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
  for (const storeId of ["1", "2"]) {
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
  for (const storeId of [1, 2]) {
    const visible = filtrarYOrdenarProductos(products, { storeId, busqueda: "CAFE", category: "Prueba" });
    assert.equal(visible.length, 1);
    assert.equal(visible[0].presentation, storeId + "00 g");
    assert.equal(visible[0].priceCents, storeId === 1 ? 1250 : 10);
  }
});
