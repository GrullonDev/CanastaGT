import { execFile } from "node:child_process";
import type { Entry, Product } from "./model.ts";

// psql 16 viene en la imagen de PostgreSQL. Los datos viajan por stdin, nunca por el shell.
export function execute(sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile("podman", [
      "compose", "-f", "compose.catalogo.yml", "exec", "-T", "db",
      "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "catalogo", "-d", "catalogo",
    ], { cwd: process.env.CATALOG_ROOT ?? process.cwd(), timeout: 15000, maxBuffer: 16 * 1024 * 1024 },
    (error, stdout) => {
      if (error) reject(new Error("No se pudo consultar PostgreSQL."));
      else resolve(stdout.trim());
    });
    child.stdin?.on("error", () => reject(new Error("No se pudo enviar la consulta.")));
    child.stdin?.end(sql + "\n");
  });
}

const columns = `id::text AS id, store_id AS "storeId", name, brand, category, presentation,
  price_cents AS "priceCents", to_char(observed_on, 'YYYY-MM-DD') AS "observedOn"`;

export async function list(): Promise<Product[]> {
  const result = await execute(`SELECT coalesce(json_agg(p), '[]'::json)
    FROM (SELECT ${columns} FROM products ORDER BY observed_on DESC, products.id DESC) p;`);
  return JSON.parse(result);
}

export function insertQuery(entry: Entry) {
  // Un parámetro de protocolo extendido. Base64 evita metacomandos en la línea de psql.
  const data = Buffer.from(JSON.stringify(entry)).toString("base64");
  return `WITH input AS (SELECT convert_from(decode($1, 'base64'), 'UTF8')::jsonb AS v),
    saved AS (
      INSERT INTO products (store_id, name, brand, category, presentation, price_cents, observed_on)
      SELECT (v->>'storeId')::smallint, v->>'name', v->>'brand', v->>'category',
             v->>'presentation', (v->>'priceCents')::integer, (v->>'observedOn')::date FROM input
      ON CONFLICT (store_id, name, brand, category, presentation, observed_on, price_cents)
      DO UPDATE SET name = excluded.name
      RETURNING ${columns}
    )
    SELECT row_to_json(saved) FROM saved
    \\bind ${data}
    \\g`;
}

export async function save(entry: Entry): Promise<Product> {
  return JSON.parse(await execute(insertQuery(entry)));
}
