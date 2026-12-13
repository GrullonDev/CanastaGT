import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const defaults = readFileSync(".env.example", "utf8");
try {
  writeFileSync(".env", defaults.replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=" + randomBytes(32).toString("hex")), {
    flag: "wx", mode: 0o600,
  });
  console.log("Se creó .env. Configura los dos nombres antes de iniciar.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Se conservó el archivo .env existente.");
}
