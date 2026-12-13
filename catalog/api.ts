import { stores, validate, type Product, type Entry } from "./model.ts";

interface Storage {
  list(): Promise<Product[]>;
  save(entry: Entry): Promise<Product>;
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handle(request: Request, db: Storage, env: Record<string, string | undefined> = process.env) {
  const port = env.CATALOG_PORT || "3100";
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if ((host !== "127.0.0.1:" + port && host !== "localhost:" + port) ||
      (origin !== null && origin !== "http://" + host) || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Origen no permitido." }, 403);
  }
  try {
    const available = stores(env);
    if (request.method === "GET") return reply({ stores: available, products: await db.list() });
    if (request.method !== "POST") return reply({ error: "Método no válido." }, 405);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return reply({ error: "Se espera JSON." }, 400);
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return reply({ error: "JSON inválido." }, 400);
    }
    const result = validate(body);
    if ("fields" in result) return reply({ error: "Revisa los campos indicados.", fields: result.fields }, 400);
    return reply({ product: await db.save(result.entry) }, 201);
  } catch {
    return reply({ error: "Catálogo no disponible. Revisa la configuración y PostgreSQL e intenta de nuevo." }, 503);
  }
}
