import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, sep } from "node:path";

const base = "https://grullondev.github.io/CanastaGT/";
// También se puede verificar la exportación sin navegador ni emulador.
for (const path of ["", "productos.html"]) {
  const html = readFileSync(resolve("out", path || "index.html"), "utf8").split("</head>")[0];
  const meta = key => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]+)"`))?.[1];
  assert.equal(meta("og:title"), html.match(/<title>(.*?)<\/title>/)?.[1]);
  assert.ok(meta("og:description"));
  assert.equal(meta("og:description"), meta("description"));
  assert.equal(meta("og:url"), base + path);
  assert.ok(html.includes(`rel="canonical" href="${base + path}"`));
  assert.equal(meta("og:type"), "website");
  assert.equal(meta("og:locale"), "es_GT");
  assert.equal(meta("twitter:card"), "summary_large_image");
  assert.equal(meta("og:image:type"), "image/png");
  assert.equal(meta("og:image:width"), "1200");
  assert.equal(meta("og:image:height"), "630");
  for (const [url, width, height] of [
    [meta("og:image"), 1200, 630],
    ...[["icon", 48], ["apple-touch-icon", 180]].map(([rel, size]) => {
      const href = html.match(new RegExp(`rel="${rel}" href="([^"]+)"`))?.[1];
      assert.ok(href?.startsWith("/CanastaGT/"));
      return [new URL(href, base).href, size, size];
    }),
  ]) {
    assert.ok(url.startsWith(base));
    const png = readFileSync(resolve("out", new URL(url).pathname.slice("/CanastaGT/".length)));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
  }
}
const variants = JSON.parse(readFileSync("app/productos/variantes.json", "utf8"));
const catalogHtml = readFileSync("out/productos.html", "utf8").split("<script>self.__next_f")[0];
assert.ok(catalogHtml.includes("Consultando precios observados…"));
assert.deepEqual(Array.from(catalogHtml.matchAll(/<article><h2>([^<]+)<\/h2>/g), m => m[1]), variants.map(v => v.name));
const notFound = readFileSync("out/404.html", "utf8");
const head404 = notFound.split("</head>")[0];
assert.ok(head404.includes("<title>Página no encontrada · CanastaGT</title>"));
assert.match(head404, /name="description" content="La página que buscas no está disponible\./);
assert.doesNotMatch(head404, /precios ficticios/i);
assert.doesNotMatch(notFound.split("</nav>")[0], /aria-current=/);
assert.ok(notFound.includes("<h1>No encontramos esta página</h1>"));
for (const [href, label] of [["", "Ir al inicio"], ["productos.html", "Ver el catálogo"]]) {
  assert.ok(notFound.includes(`href="/CanastaGT/${href}">${label}</a>`));
}
if (process.argv.includes("--solo-export")) {
  console.log("Metadatos, PNG y 404 de Pages verificados");
  process.exit(0);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const host = "127.0.0.1:9000";
assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, host);
assert.equal(process.env.GCLOUD_PROJECT, "demo-canasta");
const emulator = `http://${host}/catalog/public.json?ns=demo-canasta-default-rtdb`;
const endpoint = "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json";
const reference = {
  name: "Azúcar blanca", brand: "Don Justo Cabal", size: 1, unit: "kg", kind: "normal",
  store: "Paiz", branch: "Sucursal de prueba", from: "2025-01-02", price: 987654,
  condition: "", source: "https://www.paiz.com.gt/ejemplo/p",
};
const data = {
  status: "ready", date: "2025-01-03", stores: ["La Torre", "Paiz", "Walmart", "Maxi Despensa"],
  references: [reference, { ...reference, from: "2025-01-01", price: 100 }],
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  console.log(process.platform, "Chrome", browser.version());
  for (const [width, height] of [[320, 700], [390, 844], [1440, 1000]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 400, serviceWorkers: "block" });
    const failures = [];
    const reads = [];
    page.on("pageerror", err => failures.push(err.message));
    await page.route("**/*", async route => {
      const req = route.request();
      if (req.url() === endpoint) {
        assert.equal(req.method(), "GET");
        assert.equal(req.headers().authorization, undefined);
        const response = await fetch(emulator, { redirect: "error" });
        reads.push(response.status);
        return route.fulfill({
          status: response.status, body: await response.text(), contentType: "application/json",
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      }
      if (!req.url().startsWith(base)) {
        failures.push(new URL(req.url()).origin);
        return route.abort();
      }
      const file = resolve("out", new URL(req.url()).pathname.slice("/CanastaGT/".length) || "index.html");
      assert.ok(file.startsWith(resolve("out") + sep));
      if (!existsSync(file)) return route.fulfill({ status: 404, path: resolve("out/404.html") });
      return route.fulfill({ path: file });
    });

    const missing = await page.goto(base + "ruta/que-no-existe");
    assert.equal(missing.status(), 404);
    await page.getByRole("heading", { name: "No encontramos esta página" }).waitFor();
    for (const scenario of ["approved", "denied", "empty"]) {
      const snapshot = {
        approved: scenario !== "denied", reuseConfirmed: true,
        data: scenario === "empty" ? { ...data, references: [] } : data,
      };
      const seeded = await fetch(emulator, {
        method: "PUT", redirect: "error", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
      });
      assert.ok(seeded.ok);
      reads.length = 0;
      await page.goto(base + "productos.html");
      const status = page.getByRole("status");
      const expected = { approved: "Precios históricos", denied: "No se pudieron consultar", empty: "No hay precios publicados" };
      await status.filter({ hasText: expected[scenario] }).waitFor({ timeout: 15000 });
      assert.equal(await page.locator("article").count(), 24);
      assert.equal(await page.getByText("Precio por confirmar", { exact: true }).count(), scenario === "approved" ? 56 : 57);
      assert.equal(await page.locator("article time").count(), scenario === "approved" ? 1 : 0);
      assert.ok(await page.getByText("Los productos con precio observado se pueden usar en la canasta del inicio. Los demás aún no tienen precio publicado.", { exact: true }).isVisible());
      assert.equal(await page.locator('nav [aria-current="page"]').first().evaluate(el => getComputedStyle(el).textDecorationThickness), "3px");
      assert.equal(await page.locator('nav [aria-current="page"]').innerText(), "Catálogo");
      assert.deepEqual(await page.locator("section > h2").allTextContents(), scenario === "approved" ? ["Con precio observado (1)", "Precio por confirmar (23)"] : []);
      const ordered = scenario === "approved"
        ? [...variants].sort((a, b) => Number(b.name === reference.name + " " + reference.brand) - Number(a.name === reference.name + " " + reference.brand))
        : variants;
      assert.deepEqual(await page.locator("article :is(h2,h3)").allTextContents(), ordered.map(v => v.name));
      assert.equal(reads.length, 1);
      if (scenario === "approved") {
        assert.equal(reads[0], 200);
        assert.match(await page.locator("article").first().innerText(), /Azúcar blanca Don Justo Cabal/);
        assert.match(await status.innerText(), /Precios observados el 2 ene 2025 \(hace \d+ días\)\. Pueden estar desactualizados\./);
        const item = page.locator("article").filter({ hasText: reference.brand }).locator("li").filter({ hasText: reference.store });
        assert.match(await item.innerText(), /Precio observado.*Q9,876\.54/);
        assert.equal(await item.locator("time").getAttribute("datetime"), reference.from);
        assert.equal(await item.locator("a").getAttribute("href"), reference.source);
      } else {
        assert.ok(scenario === "denied" ? [401, 403].includes(reads[0]) : reads[0] === 200);
        assert.doesNotMatch(await page.innerText("main"), /Q\s*\d/);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.doesNotMatch(await page.innerText("main"), /Recomendada|Ahorras/);
      await page.getByRole("link", { name: "CanastaGT", exact: true }).click();
      await page.waitForURL(base);
      await page.getByRole("heading", { name: "Arma tu canasta sin salirte del presupuesto", exact: true }).waitFor();
      console.log(width, scenario, "OK");
    }
    assert.deepEqual(failures, []);
    await page.close();
  }
} finally {
  await browser.close();
}

await import("./pages-budget-qa.mjs");
