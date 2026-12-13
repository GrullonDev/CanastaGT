// Prueba explícita para una base de QA aislada. No se ejecuta al iniciar ni con npm test.
import assert from "node:assert/strict";
import { list, save } from "../db.ts";
import type { Entry } from "../model.ts";

if (process.env.COMPOSE_PROJECT_NAME !== "canasta-qa" || !["write", "read"].includes(process.argv[2])) {
  throw new Error("Solo para el proyecto canasta-qa. Usa write o read.");
}
const examples: Entry[] = [
  { storeId: 1, name: "Prueba ficticia 'A'", brand: null, category: "Prueba", presentation: "100 g", priceCents: 10, observedOn: "2024-02-29" },
  { storeId: 2, name: "Prueba ficticia B", brand: "Ficticia", category: "Prueba", presentation: "200 g", priceCents: 20, observedOn: "2024-02-29" },
];
if (process.argv[2] === "write") {
  for (const example of examples) {
    const first = await save(example);
    assert.deepEqual(await save(example), first);
  }
}
const rows = await list();
for (const example of examples) {
  const matches = rows.filter(p => p.name === example.name && p.storeId === example.storeId);
  assert.equal(matches.length, 1);
  assert.match(matches[0].id, /^\d+$/);
  assert.deepEqual(matches[0], { id: matches[0].id, ...example });
}
console.log("Dos tiendas verificadas sin duplicados.");
