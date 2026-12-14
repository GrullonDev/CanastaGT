import { test } from "node:test";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import assert from "node:assert/strict";
import { fixture } from "../lib/storefront.ts";
import { readPublicCatalog } from "../lib/public-catalog.ts";

const reference = {
  name: "Harina", brand: "Ejemplo", size: 500, unit: "g", price: 1234,
  kind: "normal", condition: "", from: "2026-12-01", store: "Paiz", branch: "Sucursal de prueba",
  source: "https://www.paiz.com.gt/ejemplo/p",
};
const today = "2026-12-13";
const row = { ...fixture.rows[0], confirmed: true };
const data = { ...fixture, rows: [row] };
const snapshot = { approved: true, reuseConfirmed: true, data };

function read(value: unknown) {
  return readPublicCatalog(today, async () => Response.json(value));
}

test("solo GET anónimo a la copia pública aprobada y con permiso de reutilización", async () => {
  const result = await readPublicCatalog(today, async (url, options) => {
    assert.equal(url, "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json");
    assert.equal(options?.method, "GET");
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.headers, undefined);
    assert.equal(options?.redirect, "error");
    assert.equal(options?.cache, "no-store");
    return Response.json(snapshot);
  });
  assert.equal(result.status, "ready");
  assert.equal(result.date, today);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].from, "2026-12-12");
  assert.equal(result.rows[0].price, row.price);
  for (const value of [{ approved: false }, { reuseConfirmed: false }, { approved: "true" }]) {
    assert.equal((await read({ ...snapshot, ...value })).status, "error");
  }
});

test("acceso denegado, fallo de red y JSON inválido nunca muestran ejemplos", async () => {
  for (const request of [
    async () => new Response(null, { status: 403 }),
    async () => new Response(null, { status: 401 }),
    async () => { throw new TypeError("offline"); },
    async () => new Response("{"),
  ]) {
    assert.equal((await readPublicCatalog(today, request)).status, "error");
  }
});

test("catálogo vacío incluso cuando RTDB omite los arreglos vacíos", async () => {
  for (const empty of [{ products: [], rows: [] }, { products: undefined, rows: undefined }]) {
    const result = await read({ ...snapshot, data: { ...data, ...empty } });
    assert.equal(result.status, "ready");
    assert.deepEqual(result.products, []);
    assert.deepEqual(result.rows, []);
  }
});

test("rechaza datos mal formados, otra presentación y observaciones ambiguas", async () => {
  for (const change of [
    { rows: "error" }, { products: [null] }, { stores: ["Paiz"] }, { rows: [row, row] },
    ...[{ price: 0 }, { price: 1.1 }, { price: "10" }, { from: "2026-02-30" },
      { until: "ayer" }, { size: 500 }, { store: "Otra" }, { id: "otro" }].map(fields => ({ rows: [{ ...row, ...fields }] })),
  ]) {
    assert.equal((await read({ ...snapshot, data: { ...data, ...change } })).status, "error");
  }
});

test("no revive precios anteriores al vencer o faltar confirmación, disponibilidad o vigencia", async () => {
  const old = { ...row, from: "2026-12-10" };
  for (const change of [
    { until: "2026-12-12" }, { until: undefined }, { available: false }, { available: undefined },
    { confirmed: false }, { confirmed: undefined }, { condition: "2x1" },
  ]) {
    const result = await read({ ...snapshot, data: { ...data, rows: [{ ...row, ...change }, old] } });
    assert.equal(result.status, "ready");
    assert.deepEqual(result.rows, []);
  }
});

test("una referencia histórica requiere aprobación, permiso, precio normal y fuente de su tienda", async () => {
  const historical = { status: "ready", date: fixture.date, stores: fixture.stores, references: [reference] };
  for (const change of [{ approved: false }, { reuseConfirmed: false }]) {
    assert.equal((await read({ ...snapshot, data: historical, ...change })).status, "error");
  }
  for (const change of [
    { price: 0 }, { from: "2026-12-13" }, { from: "2026-02-30" }, { branch: "" },
    { kind: "promo" }, { condition: "2x1" }, { source: "javascript:alert(1)" },
    { source: "blob:https://www.paiz.com.gt/ejemplo/p" },
    { source: "https://www.paiz.com.gt.example.org/ejemplo/p" }, { store: "Walmart" },
  ]) {
    const result = await read({ ...snapshot, data: { ...historical, references: [{ ...reference, ...change }] } });
    assert.equal(result.status, "error");
  }
  const result = await read({ ...snapshot, data: historical });
  assert.equal(result.status, "ready");
  assert.deepEqual(result.products, []);
  assert.deepEqual(result.rows, []);
  assert.equal(result.references?.[0].price, 1234);
});

test("las referencias no completan canastas ni convierten precios vencidos en ofertas", async () => {
  const expired = { ...row, until: "2026-12-12" };
  const result = await read({ ...snapshot, data: { ...data, rows: [expired], references: [reference] } });
  assert.equal(result.status, "ready");
  assert.deepEqual(result.rows, []);
  assert.equal(result.references?.length, 1);
  const mixed = await read({ ...snapshot, data: { ...data, references: [reference] } });
  assert.equal(mixed.status, "ready");
  assert.equal(mixed.rows.length, 1);
  assert.equal(mixed.rows[0].price, row.price);
  assert.equal(mixed.references?.length, 1);
});

test("la vista pública muestra las fechas observadas y no sustituye errores por ejemplos", async () => {
  const hooks = registerHooks({
    load(url, context, next) {
      if (url.endsWith(".css")) return { format: "module", shortCircuit: true, source: "export default {}" };
      if (!url.endsWith(".tsx")) return next(url, context);
      const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      return { format: "module", shortCircuit: true, source };
    },
  });
  try {
    const { Escaparate } = await import("../components/Escaparate.tsx");
    const render = (state: Awaited<ReturnType<typeof readPublicCatalog>>) =>
      renderToStaticMarkup(createElement(Escaparate, { state, published: true, onRetry() {} }));
    const rows = [row, { ...fixture.rows[1], from: "2026-12-11", confirmed: true }];
    const html = render(await read({ ...snapshot, data: { ...data, rows } }));
    assert.match(html, /Observado el 11 dic 2026, 12 dic 2026/);
    assert.doesNotMatch(html, /Precios ficticios|datos ficticios/);
    const history = render(await read({ ...snapshot, data: {
      status: "ready", stores: fixture.stores, date: fixture.date, references: [reference],
    } }));
    assert.match(history, /Precios históricos de referencia/);
    assert.match(history, /No confirman existencias ni ofertas vigentes/);
    assert.match(history, /Harina · Ejemplo · 500 g/);
    assert.match(history, /Paiz · Sucursal de prueba/);
    assert.match(history, /Q12.34/);
    assert.match(history, /dateTime="2026-12-01"/i);
    assert.ok(history.includes(reference.source));
    assert.doesNotMatch(history, /Tu canasta|Recomendada|Ahorras|Catálogo vacío|datos ficticios/);
    const mixed = render(await read({ ...snapshot, data: { ...data, rows, references: [reference] } }));
    assert.match(mixed, /Precios históricos de referencia/);
    assert.match(mixed, /Tu canasta/);
    const failure = render(await read(null));
    assert.match(failure, /Reintentar/);
    assert.doesNotMatch(failure.replace(/<[^>]*>/g, ""), /Precios ficticios|Arroz|Q[0-9]/);
    assert.match(render({ ...fixture, rows: [] }), /No hay precios vigentes/);
  } finally {
    hooks.deregister();
  }
});
