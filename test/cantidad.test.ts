import { test } from "node:test";
import assert from "node:assert/strict";
import { leerPaquetes } from "../components/formato.ts";

test("cantidades válidas de 0 a 99", () => {
  for (const [texto, n] of [["0", 0], ["1", 1], ["2", 2], ["99", 99], [" 7 ", 7], ["007", 7]] as const) {
    assert.deepEqual(leerPaquetes(texto), { ok: true, paquetes: n });
  }
});

test("lo que no es entero de 0 a 99 es error y nunca se convierte", () => {
  for (const texto of ["1.5", "1,5", "-3", "abc", "1e1", "100", "", "  ", "0.0", "2 3", "١"]) {
    const r = leerPaquetes(texto);
    assert.equal(r.ok, false, `"${texto}" debía ser inválido`);
    if (!r.ok) assert.ok(r.mensaje.length > 0);
  }
});
