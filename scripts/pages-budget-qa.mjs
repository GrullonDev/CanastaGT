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
const unknown = "Ingresa el traslado para ver el total.";
const missingFare = "Falta indicar el traslado de este recorrido. Selecciona sus tiendas para agregarlo.";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  console.log("Chrome", browser.version());
  for (const [width, height] of [[320, 700], [390, 844], [1440, 1000]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 400, serviceWorkers: "block" });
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
          references: scenario === "approved" ? [...references, alternative, { ...references[0], from: "2025-01-01", price: 200 }] :
            scenario === "ambiguous" ? [...references.slice(1), ...["Central", "Otra"].map(branch => ({ ...references[0], branch, from: "2025-01-01" }))] :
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
    assert.equal(await page.locator('nav [aria-current="page"]').first().evaluate(el => getComputedStyle(el).textDecorationThickness), "3px");
    assert.equal(await page.locator('nav [aria-current="page"]').first().innerText(), "CanastaGT");
    assert.match(await page.locator('[aria-labelledby="summary-heading"]').innerText(), /Precios observados el 2 ene 2025 \(hace \d+ días\)\. Pueden estar desactualizados\./);
    if (width === 390) {
      const field = await budget.boundingBox();
      assert.ok(field && field.y >= 0 && field.y + field.height <= height);
    }
    const basketKey = "canastagt.saved-basket.v1";
    const savedBasket = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), basketKey);
    const emptyBasket = page.getByRole("button", { name: "Vaciar canasta", exact: true });
    const demo = page.locator("header").getByRole("button", { name: "Probar demo" });
    const saveFailure = "No pudimos guardar en este dispositivo. Tus datos durarán hasta que recargues la página.";
    const clearFailure = "No pudimos borrar los datos guardados en este dispositivo.";
    await budget.fill("2");
    assert.equal(await savedBasket(), null);
    await demo.click();
    const back = page.getByRole("button", { name: "Volver a mi canasta" });
    for (const heading of ["¿Una tienda o dos?", "Arma tu canasta sin salirte del presupuesto"]) {
      assert.ok(await page.getByRole("heading", { name: heading, exact: true }).evaluate(el => document.activeElement === el && scrollY === 0));
      if (heading.startsWith("¿")) {
        const box = await back.boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= height);
        await back.click();
      }
    }
    assert.equal(await budget.inputValue(), "2");
    assert.equal((await savedBasket()).budget, 200);
    for (const field of [budget, quantity(0), quantity(1)]) await field.fill("-1");
    for (const field of [budget, quantity(0), quantity(1)]) {
      assert.equal(await field.getAttribute("aria-invalid"), "true");
      assert.ok(await page.locator("#" + await field.getAttribute("aria-describedby")).isVisible());
    }
    await main.getByText("Corrige los campos marcados para ver la estimación.").waitFor();
    assert.deepEqual((await savedBasket()).quantities, {});
    assert.equal((await savedBasket()).budget, 200);
    await quantity(1).fill("");
    await budget.fill("2");
    await quantity(0).fill("2");
    const unknownMessage = page.getByText(unknown, { exact: true });
    assert.equal(await unknownMessage.count(), 0);
    await main.getByText("Los recorridos sin traslado se ordenan solo por el precio de los productos. El traslado puede cambiar cuál te conviene.").waitFor();
    assert.match(await page.locator('[aria-labelledby="summary-heading"]').innerText(), /Paiz[\s\S]*Q1\.00/);
    await stop(2).check();
    await main.getByText("Walmart no tiene precio de referencia para Harina Ejemplo 100 g. Sí hay en La Torre y Paiz. Agrega una de esas tiendas o quita el producto.").waitFor();
    await stop(3).check();
    await main.getByText(/^Ninguna de las tiendas elegidas tiene precio de referencia para Harina/).waitFor();
    assert.doesNotMatch(await page.locator('[aria-labelledby="summary-heading"]').innerText(), /Subtotal|Total estimado|Quita una parada/);
    await stop(3).uncheck();
    await stop(0).check();
    await main.getByText("Tu canasta se completa sin visitar todas estas tiendas. Quita una parada.").waitFor();
    await stop(2).uncheck();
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
    assert.deepEqual((await savedBasket()).stops, [...stores.slice(1), stores[0]]);
    for (const i of [1, 2, 3, 0]) assert.ok(await stop(i).isChecked());
    assert.equal(await budget.inputValue(), "5.00");
    assert.equal(await quantity(0).inputValue(), "2");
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
    await emptyBasket.click();
    assert.equal(await savedBasket(), null);
    assert.ok(await budget.evaluate(el => el === document.activeElement));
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
    await main.getByText(saveFailure).waitFor();
    assert.equal(await page.locator("#fare-status").count(), 0);
    await page.evaluate(() => {
      window.restoreRemove = Storage.prototype.removeItem;
      Storage.prototype.removeItem = () => { throw Error("Bloqueado"); };
    });
    await clear.click();
    await main.getByText(clearFailure).waitFor();
    assert.deepEqual(JSON.parse(await persisted()), afterClear);
    await page.evaluate(() => { Storage.prototype.removeItem = window.restoreRemove; });
    await clear.click();
    assert.equal(await main.getByText(clearFailure).count(), 0);
    assert.equal(await main.getByText(saveFailure).count(), 0);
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

    {
      await emptyBasket.click();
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
      if (width === 1440) {
        const box = await summary.boundingBox();
        const field = await fare.boundingBox();
        assert.ok(box && field && box.x >= field.x + field.width);
        for (const rect of [box, field]) assert.ok(rect.y >= 0 && rect.y + rect.height <= height);
        await capture("desktop-long-fare");
      }
      const cards = main.getByRole("article");
      assert.equal(await cards.count(), 3);
      const details = main.locator("details");
      await quantity(0).fill("1");
      await details.getByText("Ver 1 recorrido más", { exact: true }).waitFor();
      await quantity(0).fill("2");
      await details.getByText("Ver 7 recorridos más", { exact: true }).click();
      for (const [field, value] of [[budget, "11"], [quantity(0), "3"], [fare, "4"]]) {
        await field.fill(value);
        assert.ok(await details.evaluate(el => el.open));
      }
      await quantity(0).fill("2");
      await details.locator("summary").click();
      await stop(3).check();
      assert.ok(await card([stores[0], stores[3]]).isVisible());
      assert.ok(await card([stores[0]]).isVisible());
      assert.equal(await main.locator("article strong").filter({ hasText: "Mejor" }).count(), 1);
      await details.locator("summary").click();
      const count = await cards.count();
      assert.ok(count >= 10);
      if (width === 1440) for (const index of [0, Math.floor(count / 2), count - 1]) {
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

    await page.evaluate(key => {
      const data = JSON.parse(localStorage.getItem(key));
      data.quantities.despublicado = 99;
      localStorage.setItem(key, JSON.stringify(data));
    }, basketKey);
    await page.reload();
    await summary.getByText(/Subtotal de productos/).waitFor();
    await page.evaluate(() => {
      window.restoreStorage = Storage.prototype.removeItem;
      Storage.prototype.removeItem = () => { throw Error("Bloqueado"); };
    });
    await quantity(0).fill("19");
    const beforeEmpty = await savedBasket();
    await emptyBasket.click();
    await main.getByText(clearFailure).waitFor();
    assert.deepEqual(await savedBasket(), beforeEmpty);
    await page.evaluate(() => { Storage.prototype.removeItem = window.restoreStorage; });
    await emptyBasket.click();
    assert.equal(await savedBasket(), null);
    assert.equal(await main.getByText(clearFailure).count(), 0);
    await page.evaluate(() => {
      window.restoreWrite = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw Error("Bloqueado"); };
    });
    await budget.fill("8");
    await budget.blur();
    await main.getByText(saveFailure).waitFor();
    assert.equal(await budget.inputValue(), "8");
    await page.evaluate(() => { Storage.prototype.setItem = window.restoreWrite; });
    await budget.fill("9");
    await budget.blur();
    assert.equal((await savedBasket()).budget, 900);
    assert.equal(await main.getByText(saveFailure).count(), 0);
    scenario = "ambiguous";
    await page.reload();
    await quantity(0).fill("1");
    await quantity(1).fill("1");
    await stop(2).check();
    await summary.getByText("Sucursales ambiguas en La Torre. Se excluyeron esas tiendas.").waitFor();
    assert.match(await summary.innerText(), /Precios observados el 2 ene 2025 \(hace \d+ días\)\./);
    await summary.getByText("Faltan referencias para Harina Ejemplo 100 g.").waitFor();
    await summary.getByText("Walmart no tiene precio de referencia para Harina Ejemplo 200 g. Sí hay en Paiz. Agrega una de esas tiendas o quita el producto.").waitFor();
    assert.doesNotMatch(await summary.innerText(), /Subtotal|Total estimado|Quita una parada/);
    await town.selectOption("Otro municipio");
    await fare.fill("2.37");
    await emptyBasket.click();
    assert.equal(await town.inputValue(), "Otro municipio");
    await stop(2).check();
    assert.equal(await fare.inputValue(), "2.37");
    const isolatedFares = await persisted();
    await emptyBasket.click();
    assert.equal(await persisted(), isolatedFares);
    scenario = "four";
    await page.reload();
    const section = title => main.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    const basketStatus = section("Presupuesto").getByRole("status");
    const fareStatus = section("Traslado").getByRole("status");
    const failStorage = method => page.evaluate(method => {
      const original = Storage.prototype[method];
      window.restoreMethod = () => { Storage.prototype[method] = original; };
      Storage.prototype[method] = () => { throw Error("Bloqueado"); };
    }, method);
    const recoverStorage = () => page.evaluate(() => window.restoreMethod());

    await failStorage("setItem");
    await town.selectOption("Mixco");
    await zone.selectOption("Zona 1");
    await stop(0).check();
    await fare.fill("25");
    await emptyBasket.click();
    assert.equal(await fareStatus.innerText(), saveFailure);
    assert.equal(await basketStatus.count(), 0);
    await budget.fill("10");
    await budget.blur();
    await clear.click();
    assert.equal(await basketStatus.innerText(), saveFailure);
    assert.equal(await fareStatus.count(), 0);
    await recoverStorage();

    await quantity(0).fill("1");
    await stop(1).check();
    const beforeFailedClear = await savedBasket();
    assert.equal(beforeFailedClear.budget, 1000);
    assert.equal(Object.values(beforeFailedClear.quantities)[0], 1);
    assert.deepEqual(beforeFailedClear.stops, ["Paiz"]);
    await failStorage("removeItem");
    await emptyBasket.click();
    assert.equal(await basketStatus.innerText(), clearFailure);
    await recoverStorage();
    await budget.fill("50");
    await budget.blur();
    assert.equal(await basketStatus.count(), 0);
    assert.deepEqual(await savedBasket(), { budget: 5000, quantities: {}, stops: [] });
    await page.reload();
    await budget.waitFor();
    assert.equal(await budget.inputValue(), "50.00");
    assert.equal(await quantity(0).inputValue(), "");
    assert.equal(await stop(1).isChecked(), false);

    await failStorage("setItem");
    await budget.fill("100");
    await budget.blur();
    assert.equal(await basketStatus.innerText(), saveFailure);
    await recoverStorage();
    await quantity(0).fill("2");
    await quantity(0).blur();
    assert.equal(await basketStatus.count(), 0);
    await page.reload();
    await budget.waitFor();
    assert.equal(await budget.inputValue(), "100.00");
    assert.equal(await quantity(0).inputValue(), "2");
    await town.selectOption("Otro municipio");
    await failStorage("removeItem");
    await clear.click();
    await budget.fill("75");
    await budget.blur();
    assert.equal((await savedBasket()).budget, 7500);
    assert.equal(await fareStatus.innerText(), clearFailure);
    await recoverStorage();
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
