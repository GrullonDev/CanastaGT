import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const port = process.env.CATALOG_PORT || "3100";
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error("CATALOG_PORT inválido.");
}
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", "catalog", "-H", "127.0.0.1", "-p", port], {
  stdio: "inherit",
  env: { ...process.env, CATALOG_ROOT: process.cwd() },
});
child.on("exit", code => { process.exitCode = code ?? 1; });
