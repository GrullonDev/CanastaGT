import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve, sep } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = "https://grullondev.github.io/CanastaGT/";
const endpoint = "https://canasta-gt-default-rtdb.firebaseio.com/catalog/public.json";
const stores = ["La Torre", "Paiz", "Walmart", "Maxi Despensa"];
const hosts = ["latorre", "paiz", "walmart", "maxidespensa"];
const references = stores.map((store, i) => ({
  name: "Harina", brand: "Ejemplo", size: (i + 1) * 100, unit: "g", store,
  branch: "Central", from: "2025-01-02", price: 100, kind: "normal", condition: "",
  source: `https://www.${hosts[i]}.com.gt/sintetico-${i}/p`,
}));
const longList = Array.from({ length: 24 }, (_, i) => ({ ...references[0], size: (i + 1) * 100 }));
// Dos paquetes disponibles en cuatro tiendas permiten cuatro recorridos individuales y seis pares.
longList.push(...references.slice(1).map(p => ({ ...p, size: longList[0].size })));
const alternative = { ...references[0], store: "Paiz", source: references[1].source, price: 50 };
const unknown = "No podemos darte ese valor de traslado en este momento";
const missingFare = "Falta indicar el traslado de este recorrido. Selecciona sus tiendas para agregarlo.";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  console.log("Chrome", browser.version());
  for (const [width, height] of [[390, 844], [1440, 1000]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    let scenario = "approved";
    let release;
    const loading = new Promise(done => { release = done; });
    await context.route("**/*", async route => {
      const request = route.request();
      if (request.url() === endpoint) {
        assert.equal(request.method(), "GET");
        assert.equal(request.headers().authorization, undefined);
        await loading;
        if (scenario === "error") return route.abort("failed");
        return route.fulfill({ json: { approved: true, reuseConfirmed: true, data: {
          status: "ready", stores, date: "2025-01-03",
          references: scenario === "approved" ? [...references, alternative] :
            scenario === "long" ? longList : scenario === "four" ? references : [],
        } }, headers: { "Access-Control-Allow-Origin": "*" } });
      }
      if (!request.url().startsWith(base)) {
        failures.push(request.url());
        return route.abort();
      }
      const file = resolve("out", new URL(request.url()).pathname.slice("/CanastaGT/".length) || "index.html");
      assert.ok(file.startsWith(resolve("out") + sep));
      return route.fulfill({ path: file });
    });

    const budget = page.getByLabel("Presupuesto (Q)", { exact: true });
    const quantity = i => page.getByLabel(`Cantidad de Harina Ejemplo ${references[i].size} g`, { exact: true });
    const stop = i => page.getByRole("checkbox", { name: stores[i], exact: true });
    const fare = page.getByLabel("Traslado del recorrido (Q)", { exact: true });
    const card = route => page.locator("article").filter({ has: page.getByRole("heading", { name: route.join(" → "), exact: true, level: 3 }) });
    const main = page.locator("main:visible");
    const noDemo = async () => assert.doesNotMatch(await main.innerText(), /Precios ficticios de demostración|¿Una tienda o dos\?/);
    await page.goto(base);
    await page.getByRole("heading", { name: "Arma tu canasta sin salirte del presupuesto", exact: true }).waitFor();
    await main.getByText("Consultando precios observados…").waitFor();
    await noDemo();
    release();
    await budget.waitFor();
    if (width === 390) {
      const field = await budget.boundingBox();
      assert.ok(field && field.y >= 0 && field.y + field.height <= height);
    }
    await budget.fill("2");
    await quantity(0).fill("2");
    const unknownMessage = page.getByText(unknown, { exact: true });
    assert.equal(await unknownMessage.count(), 0);
    if (!(await stop(0).isChecked())) await stop(0).check();
    assert.equal(await fare.inputValue(), "");
    await card([stores[0]]).getByText(unknown, { exact: true }).waitFor();
    const summary = page.getByRole("region", { name: "Resumen de tu compra", exact: true });
    for (const view of [card([stores[0]]), summary]) {
      await view.getByText(unknown, { exact: true }).waitFor();
      const text = await view.innerText();
      assert.match(text, /Subtotal de productos\s+Q2\.00/);
      assert.doesNotMatch(text, /total estimado|saldo|te faltan|te quedan|tu compra coincide exactamente con tu presupuesto/i);
    }
    assert.equal(await unknownMessage.count(), 2);
    await summary.getByText("Los precios pueden haber cambiado y no confirmamos existencias.").waitFor();
    for (const route of [[stores[1]], stores.slice(0, 2)]) {
      const other = card(route);
      await other.getByText(missingFare, { exact: true }).waitFor();
      assert.doesNotMatch(await other.innerText(), /total estimado/i);
    }
    const capture = async name => {
      if (process.env.PAGES_QA_SCREENSHOTS) {
        await page.screenshot({ path: resolve(process.env.PAGES_QA_SCREENSHOTS, name + ".png") });
      }
    };
    if (width === 390) {
      await fare.evaluate(input => input.scrollIntoView({ block: "center" }));
      await capture("mobile-blank");
      await fare.fill("-1");
      assert.equal(await fare.getAttribute("aria-invalid"), "true");
      assert.match(await main.getByRole("alert").innerText(), /traslado no puede ser negativo/i);
      assert.doesNotMatch(await summary.innerText(), /Ingresa un presupuesto/);
      await capture("mobile-invalid");
    }
    await fare.fill("0");
    await card([stores[0]]).getByText(/Q0\.00/).first().waitFor();
    await card([stores[0]]).getByText("Tu compra coincide exactamente con tu presupuesto.", { exact: true }).waitFor();
    assert.match(await card([stores[0]]).innerText(), /Total estimado\s+Q2\.00/);
    assert.equal(await unknownMessage.count(), 0);
    await budget.fill("1.99");
    assert.match(await card([stores[0]]).innerText(), /Te faltan\s+Q0\.01/);
    assert.match(await main.innerText(), /podría|podrían/i);

    await stop(0).uncheck();
    await stop(1).check();
    assert.equal(await fare.inputValue(), "");
    await card([stores[1]]).getByText(unknown, { exact: true }).waitFor();
    await fare.fill("3");
    await stop(1).uncheck();
    await stop(0).check();
    assert.equal(await fare.inputValue(), "0");
    await fare.fill("");
    await card([stores[0]]).getByText(unknown, { exact: true }).waitFor();

    await budget.fill("5");
    for (let i = 1; i < stores.length; i++) {
      await quantity(i).fill("1");
      await stop(i).check();
    }
    assert.equal(await fare.inputValue(), "");
    await fare.fill("0");
    const four = card(stores);
    await four.waitFor();
    // Los dos paquetes iniciales pueden repartirse entre La Torre y Paiz.
    assert.match(await four.innerText(), /Total estimado\s+Q4\.50/);
    assert.match(await four.innerText(), /Mejor entre los planes completos con total conocido/);
    assert.match(await four.innerText(), /Q0\.50/);
    for (const ref of references) {
      assert.ok(await four.locator(`a[href="${ref.source}"]`).count());
    }
    assert.ok(await four.locator('time[datetime="2025-01-02"]').count() >= 4);
    await stop(0).uncheck();
    await stop(0).check();
    assert.equal(await fare.inputValue(), "", "El orden también identifica el recorrido");
    await card([...stores.slice(1), stores[0]]).getByText(unknown).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

    const town = page.getByRole("combobox", { name: "Tu municipio", exact: true });
    const zone = page.getByRole("combobox", { name: "Tu zona", exact: true });
    const clear = page.getByRole("button", { name: "Borrar ubicación y traslados guardados" });
    const storageKey = "canastagt.saved-fares.v2";
    assert.equal(await town.inputValue(), "");
    assert.equal(await zone.count(), 0);
    assert.equal(await clear.count(), 0);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
    await fare.fill("1.25");
    await town.selectOption("Ciudad de Guatemala");
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
    await zone.selectOption("Zona 1");
    assert.equal(await fare.inputValue(), "1.25");
    await zone.selectOption("Zona 2");
    assert.equal(await fare.inputValue(), "");
    await page.getByText("Aún no tienes un traslado guardado para esta zona y este recorrido.").waitFor();
    assert.equal(await main.getByText("Total estimado", { exact: false }).count(), 0);
    await fare.fill("0");
    assert.equal(await page.locator("#fare-status").count(), 0);
    await zone.selectOption("Zona 1");
    assert.equal(await fare.inputValue(), "1.25");
    await page.getByText("Usamos el traslado que guardaste para Ciudad de Guatemala, Zona 1. Puedes cambiarlo.").waitFor();
    await fare.fill("25");
    assert.equal(await page.locator("#fare-status").count(), 0);
    await fare.blur();
    const persisted = () => page.evaluate(key => localStorage.getItem(key), storageKey);
    const baseline = await persisted();
    for (const invalid of ["5-10", "1,000.00", "3.555"]) {
      await fare.fill("");
      for (const character of invalid) {
        await fare.pressSequentially(character);
        assert.equal(await persisted(), baseline);
      }
      await fare.blur();
      assert.equal(await fare.inputValue(), invalid);
      assert.equal(await fare.getAttribute("aria-describedby"), "fare-error");
      assert.ok(await page.locator("#fare-error").isVisible());
      assert.equal(await page.locator("#fare-status").count(), 0);
      assert.equal(await persisted(), baseline);
      await stop(0).uncheck();
      await stop(0).check();
      assert.equal(await fare.inputValue(), "25.00");
    }
    await town.selectOption("Mixco");
    await zone.selectOption("Zona 1");
    assert.equal(await fare.inputValue(), "");
    await fare.fill("8");
    await town.selectOption("Ciudad de Guatemala");
    await zone.selectOption("Zona 1");
    assert.equal(await fare.inputValue(), "25.00");
    await fare.fill("2");
    await page.reload();
    await zone.locator('option:checked').filter({ hasText: /^Zona 1$/ }).waitFor({ state: "attached" });
    assert.equal(await zone.inputValue(), "Zona 1");
    for (const i of [1, 2, 3, 0]) await stop(i).check();
    assert.equal(await fare.inputValue(), "25.00");
    await fare.fill("");
    await zone.selectOption("Zona 2");
    assert.equal(await fare.inputValue(), "0.00");
    await zone.selectOption("Zona 1");
    assert.equal(await fare.inputValue(), "");
    for (const select of [town, zone]) assert.ok(await select.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
    for (const control of [town, zone, clear, fare]) assert.ok((await control.boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await fare.fill("7");
    await page.evaluate(key => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (item, value) {
        if (item === key) window.wroteDuringClear = true;
        return original.call(this, item, value);
      };
      window.addEventListener("focusin", event => {
        if (event.target.matches("select")) window.storageAtFocus = localStorage.getItem(key);
      }, { once: true });
    }, storageKey);
    const beforeClear = await persisted();
    await clear.evaluate(button => button.click());
    assert.equal(await page.evaluate(() => window.wroteDuringClear), undefined);
    assert.equal(await page.evaluate(() => window.storageAtFocus), beforeClear);
    assert.equal(await fare.inputValue(), "");
    assert.ok(await town.evaluate(el => el === document.activeElement));
    assert.equal(await town.inputValue(), "");
    assert.equal(await zone.count(), 0);
    assert.equal(await clear.count(), 0);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), null);
    await page.evaluate(key => localStorage.setItem(key, "{"), storageKey);
    await page.reload();
    await town.waitFor();
    assert.equal(await town.inputValue(), "");
    assert.equal(await zone.count(), 0);
    await town.selectOption("Otro municipio");
    await stop(0).check();
    await fare.fill("3");
    await fare.blur();
    const peer = await page.context().newPage();
    await peer.goto(page.url());
    await peer.getByRole("button", { name: "Borrar ubicación y traslados guardados" }).click();
    await peer.close();
    await stop(1).check();
    await fare.fill("4");
    await fare.blur();
    const afterClear = JSON.parse(await persisted());
    assert.deepEqual(afterClear.fares, { "Otro municipio": { [JSON.stringify(stores.slice(0, 2))]: 400 } });
    assert.equal(afterClear.location, "");
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException("Sin espacio", "QuotaExceededError"); };
    });
    await fare.fill("6");
    await fare.blur();
    assert.equal(await fare.inputValue(), "6.00");
    assert.deepEqual(JSON.parse(await persisted()), afterClear);
    await clear.click();
    assert.equal(await persisted(), null);
    assert.equal(await fare.inputValue(), "");

    scenario = "four";
    await page.reload();
    await budget.fill("4");
    for (let i = 0; i < stores.length; i++) {
      await quantity(i).fill("1");
      await stop(i).check();
    }
    await fare.fill("0.01");
    assert.match(await four.innerText(), /Te faltan\s+Q0\.01/);
    assert.match(await main.innerText(), /Un recorrido sin traslado conocido podría ajustarse/);
    assert.doesNotMatch(await main.innerText(), /superan tu presupuesto/);

    if (width === 1440) {
      scenario = "long";
      await page.reload();
      await budget.fill("10");
      assert.equal(await page.getByRole("textbox", { name: /^Cantidad de / }).count(), 24);
      await quantity(0).fill("2");
      await stop(0).check();
      await fare.fill("3");
      await fare.evaluate(input => input.scrollIntoView({ block: "center" }));
      assert.ok(await fare.evaluate(input => document.activeElement === input && scrollY > innerHeight));
      assert.match(await summary.innerText(), /Subtotal de productos\s+Q2\.00/);
      assert.match(await summary.innerText(), /Traslado\s+Q3\.00/);
      assert.match(await summary.innerText(), /Total estimado\s+Q5\.00/);
      assert.match(await summary.innerText(), /Te quedan\s+Q5\.00/);
      const box = await summary.boundingBox();
      const field = await fare.boundingBox();
      assert.ok(box && field && box.x >= field.x + field.width);
      for (const rect of [box, field]) assert.ok(rect.y >= 0 && rect.y + rect.height <= height);
      await capture("desktop-long-fare");

      const cards = main.getByRole("article");
      const count = await cards.count();
      assert.ok(count >= 10);
      for (const index of [0, Math.floor(count / 2), count - 1]) {
        await cards.nth(index).evaluate(card => card.scrollIntoView({ block: "start" }));
        const overlaps = await summary.evaluate(panel => {
          const sticky = panel.getBoundingClientRect();
          return [...document.querySelectorAll("main article, main article b")].filter(element => {
            const rect = element.getBoundingClientRect();
            return Math.max(0, sticky.top, rect.top) < Math.min(innerHeight, sticky.bottom, rect.bottom)
              && Math.max(0, sticky.left, rect.left) < Math.min(innerWidth, sticky.right, rect.right);
          }).map(element => element.textContent.slice(0, 80));
        });
        assert.deepEqual(overlaps, [], `Resumen superpuesto al recorrer la tarjeta ${index + 1}`);
        if (index === Math.floor(count / 2)) await capture("desktop-routes");
      }
    }

    for (scenario of ["empty", "error"]) {
      await page.reload();
      await main.getByText(scenario === "empty" ? /no hay/i : /no se pudo/i).first().waitFor();
      await noDemo();
      assert.equal(await quantity(0).count(), 0);
      assert.equal(await page.getByRole("link", { name: "Catálogo", exact: true }).count(), 1);
    }
    await page.getByRole("button", { name: "Probar demo", exact: true }).click();
    await page.getByRole("heading", { name: "¿Una tienda o dos?", exact: true }).waitFor();
    assert.deepEqual(failures, []);
    await context.close();
    console.log(width, "presupuesto, recorridos, cuatro paradas y estados OK");
  }
} finally {
  await browser.close();
}
