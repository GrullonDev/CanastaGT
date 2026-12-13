import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { execute } from "./db.ts";
import { stores } from "./model.ts";

stores(process.env);
const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const deadline = Date.now() + 60000;
for (;;) {
  try {
    // El servidor temporal de initdb acepta sockets pero todavía no escucha por TCP.
    const ready = await execute("SELECT 1 WHERE current_setting('listen_addresses') <> '';");
    if (ready === "1") break;
  } catch {
    // Durante el arranque aún puede no existir el contenedor o su socket.
  }
  if (Date.now() >= deadline) throw new Error("No se pudo conectar. Revisa Podman y el servicio db.");
  await wait(1000);
}
await execute(schema);
console.log("Catálogo listo.");
