import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve, sep } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const host = "127.0.0.1:9000";
assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, host);
assert.equal(process.env.GCLOUD_PROJECT, "demo-canasta");
const emulator = `http://${host}/catalog/public.json?ns=demo-canasta-default-rtdb`;
const endpoint = "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json";
const base = "https://grullondev.github.io/CanastaGT/";
const reference = {
  name: "Azúcar blanca", brand: "Don Justo Cabal", size: 1, unit: "kg", kind: "normal",
  store: "Paiz", branch: "Sucursal de prueba", from: "2025-01-02", price: 987654,
  condition: "", source: "https://www.paiz.com.gt/ejemplo/p",
};
const data = {
  status: "ready", date: "2025-01-03", stores: ["La Torre", "Paiz", "Walmart", "Maxi Despensa"],
  references: [reference],
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  console.log(process.platform, "Chrome", browser.version());
  for (const [width, height] of [[390, 844], [1440, 1000]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width === 390, serviceWorkers: "block" });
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
      return route.fulfill({ path: file });
    });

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
      assert.equal(reads.length, 1);
      if (scenario === "approved") {
        assert.equal(reads[0], 200);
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
      // El enlace del catálogo lleva a Inicio, no directamente a la demo.
      reads.length = 0;
      await page.getByRole("link", { name: "Comparador ficticio", exact: true }).click();
      await page.waitForURL(base);
      await page.getByRole("heading", { name: "Precios observados", exact: true }).waitFor();
      await status.filter({ hasText: expected[scenario] }).waitFor({ timeout: 15000 });
      assert.equal(reads.length, 1);
      assert.doesNotMatch(await page.innerText("main"), /Precios ficticios de demostración|Recomendada|Ahorras/);

      if (scenario === "approved") {
        const item = page.locator("article").filter({ hasText: reference.brand })
          .locator("li").filter({ hasText: reference.store });
        assert.match(await item.innerText(), /Precio observado.*Q9,876\.54/);
        assert.equal(await item.locator("time").getAttribute("datetime"), reference.from);
        assert.equal(await item.locator("a").getAttribute("href"), reference.source);

        await page.getByRole("button", { name: "Probar demo", exact: true }).click();
        await page.getByRole("heading", { name: "¿Una tienda o dos?", exact: true }).waitFor();
        assert.match(await page.innerText("main"), /Precios ficticios de demostración/);
        assert.doesNotMatch(await page.innerText("main"), /9,876\.54|Precio por confirmar/);
        assert.equal(reads.length, 1);

        await page.getByRole("button", { name: "Volver a precios observados", exact: true }).click();
        await status.filter({ hasText: expected.approved }).waitFor({ timeout: 15000 });
        assert.match(await item.innerText(), /Precio observado.*Q9,876\.54/);
        assert.equal(reads.length, 2);
      } else {
        assert.doesNotMatch(await page.innerText("main"), /Q\s*\d/);
      }

      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      console.log(width, scenario, "OK");
    }
    assert.deepEqual(failures, []);
    await page.close();
  }
} finally {
  await browser.close();
}
