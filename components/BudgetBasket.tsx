"use client";

import { useEffect, useState } from "react";
import { planBudget } from "../lib/budget-planner.ts";
import { currentQuotes, emptyFares, fareStorageKey, hasSavedFares, readFares, routeKey, selectZone, writeFare, zones } from "../lib/saved-fares.ts";
import type { SavedFares } from "../lib/saved-fares.ts";
import { storeNames } from "../lib/storefront.ts";
import { fechaCorta, formatoQ, leerPaquetes, leerTraslado } from "./formato.ts";
import styles from "../app/BudgetHome.module.css";

type Prices = Parameters<typeof planBudget>[2];
type Result = ReturnType<typeof planBudget>;
type Plan = Result["ranked"][number] | Result["unavailable"][number];
const label = (p: Prices[number]) => [p.name, p.brand, p.size, p.unit].join(" ");

function PlanTotals({ plan, isSelected }: { plan: Plan; isSelected: boolean }) {
  return <>
    <p>Subtotal de productos <b>{formatoQ(plan.subtotal)}</b></p>
    {"total" in plan ? <>
      <p>Traslado <b>{formatoQ(plan.transport)}</b></p>
      <p className={styles.total}>Total estimado <b>{formatoQ(plan.total)}</b></p>
      <p className={styles.balance}>{plan.balance === 0 ? "Tu compra coincide exactamente con tu presupuesto." : <>{plan.balance > 0 ? "Te quedan" : "Te faltan"} <b>{formatoQ(Math.abs(plan.balance))}</b></>}</p>
    </> : <p>{isSelected ? "No podemos darte ese valor de traslado en este momento" : "Falta indicar el traslado de este recorrido. Selecciona sus tiendas para agregarlo."}</p>}
  </>;
}

function PlanCard({ plan, best, isSelected }: { plan: Plan; best: boolean; isSelected: boolean }) {
  return <article className={styles.card}>
    <h3>{plan.stops.join(" → ")}</h3>
    {best && <strong>Mejor entre los planes completos con total conocido</strong>}
    <PlanTotals plan={plan} isSelected={isSelected} />
    {plan.stops.map(store => <section key={store}><h4>{store}</h4>
      <ul>{plan.allocations.filter(p => p.store === store).map(p =>
        <li key={p.id}>{p.quantity} × {label(p)} · {formatoQ(p.price)} por paquete
          <small><time dateTime={p.from}>{fechaCorta(p.from)}</time> · {p.branch} · <a href={p.source}>Ver fuente en {store}</a></small>
        </li>)}</ul></section>)}
  </article>;
}

export function BudgetBasket({ prices }: { prices: Prices }) {
  const [budget, setBudget] = useState("");
  const [quantities, setQuantities] = useState<Map<string, string>>(new Map());
  const [stops, setStops] = useState<string[]>([]);
  const [saved, setSaved] = useState(emptyFares);
  const [drafts, setDrafts] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    try {
      const restored = readFares(localStorage.getItem(fareStorageKey));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- El almacenamiento solo se lee tras montar.
      setSaved(restored);
    } catch { /* El formulario también funciona en memoria. */ }
  }, []);

  function persist(next: SavedFares) {
    setSaved(next);
    try {
      if (hasSavedFares(next)) localStorage.setItem(fareStorageKey, JSON.stringify(next));
      else localStorage.removeItem(fareStorageKey);
    } catch { /* Conserva los cambios en memoria si el navegador bloquea el acceso. */ }
  }
  const key = routeKey(stops);
  const quotes = currentQuotes(saved, drafts);
  function changeFare(raw: string) {
    setDrafts(new Map(drafts).set(key, raw));
    const next = writeFare(saved, key, raw);
    if (next !== saved) persist(next);
  }
  function changeZone(zone: string) {
    const next = selectZone(saved, zone, drafts);
    setDrafts(next.drafts);
    persist(next.saved);
  }
  function changeStops(next: string[]) {
    if (saved.zone) setDrafts(new Map());
    setStops(next);
  }
  const variants = new Map(prices.map(p => [p.id, p]));
  const money = leerTraslado(budget);
  const basket = [];
  let error = "";
  for (const [id, raw] of quantities) {
    if (!raw.trim()) continue;
    const n = leerPaquetes(raw);
    if (!n.ok) error = n.mensaje;
    else if (n.paquetes) basket.push({ id, quantity: n.paquetes });
  }
  let fareError = "";
  const fares = [];
  for (const [route, raw] of quotes) {
    if (!raw.trim()) continue;
    const fare = leerTraslado(raw);
    if (fare.ok) fares.push({ stops: JSON.parse(route) as string[], cents: fare.centavos });
    else if (route === key) fareError = "Revisa el traslado del recorrido. " + fare.mensaje;
  }
  let result: Result | undefined;
  if (money.ok && basket.length && !error && !fareError) {
    try { result = planBudget(money.centavos, basket, prices, fares); }
    catch { error = "No se pudo calcular la canasta con estas referencias y cantidades."; }
  }
  // Una cotización en orden inverso no cubre el recorrido seleccionado.
  const plans: Plan[] = result ? [...result.ranked, ...result.unavailable] : [];
  const selected = plans.find(p => p.stops.length === stops.length && stops.every(s => p.stops.includes(s)));
  if (selected && !plans.some(p => JSON.stringify(p.stops) === key && "total" in p)) {
    const preview = { stops, allocations: selected.allocations, subtotal: selected.subtotal, status: "transporte-desconocido" as const };
    const index = plans.findIndex(p => p === selected && !("total" in p));
    if (index < 0) plans.push(preview);
    else plans[index] = preview;
  }
  // Cada orden de visita tiene su propia tarifa. El subtotal es común al grupo de tiendas.
  const uncertain = money.ok && result && plans.some(plan => {
    if (plan.subtotal > money.centavos) return false;
    const orders = plan.stops.reduce((count, _, index) => count * (index + 1), 1);
    const quoted = result.ranked.filter(p => p.stops.length === plan.stops.length &&
      p.stops.every(store => plan.stops.includes(store)));
    return quoted.length < orders;
  });
  const summaryPlan = stops.length ? plans.find(p => JSON.stringify(p.stops) === key) : plans[0];
  return <div className={styles.layout}>
    <div className={styles.inputs}>
      <section className={styles.card}>
        <h2>Presupuesto</h2>
        <div className={styles.budget}>
          <label htmlFor="basket-budget">Presupuesto (Q)</label>
          <span><b aria-hidden="true">Q</b><input id="basket-budget" inputMode="decimal" placeholder="0.00" value={budget} onChange={e => setBudget(e.target.value)} /></span>
        </div>
        {budget && !money.ok && <p role="alert">{money.mensaje}</p>}
      </section>
      <section className={styles.card}>
        <h2>Productos</h2>
        <p>Indica cuántos paquetes quieres de cada presentación.</p>
        {[...variants.values()].map(p => <label key={p.id}><span><b>{p.name}</b><small>{p.brand} · {p.size} {p.unit}</small></span>
          <input aria-label={`Cantidad de ${label(p)}`} inputMode="numeric" placeholder="0"
            value={quantities.get(p.id) ?? ""} onChange={e => setQuantities(new Map(quantities).set(p.id, e.target.value))} />
        </label>)}
      </section>
      <section className={styles.card}>
        <h2>Traslado</h2><p>Marca las tiendas en el orden de visita. Puedes comparar la canasta aunque desconozcas el traslado.</p>
        <label className={styles.zone}>Tu zona (Ciudad de Guatemala)
          <select value={saved.zone} onChange={e => changeZone(e.target.value)}>
            <option value="">Sin especificar</option>
            {zones.map(zone => <option key={zone}>{zone}</option>)}
          </select>
        </label>
        <small>Tu zona y tus traslados se guardan solo en este dispositivo.</small>
        {hasSavedFares(saved) && <button type="button" onClick={() => {
          setDrafts(new Map());
          persist(emptyFares());
        }}>Borrar zona y traslados guardados</button>}
        {storeNames.map(store => <label key={store}><input type="checkbox" checked={stops.includes(store)}
          onChange={e => changeStops(e.target.checked ? [...stops, store] : stops.filter(s => s !== store))} />{store}</label>)}
        {stops.length > 0 && <><strong>{stops.join(" → ")}</strong>
          <label className={styles.fare}>Traslado del recorrido (Q)<input aria-invalid={Boolean(fareError)} aria-describedby={fareError ? "fare-error" : undefined} inputMode="decimal" value={quotes.get(key) ?? ""}
            onChange={e => changeFare(e.target.value)} placeholder="Desconocido" /></label>
          {saved.zone && !drafts.get(key)?.trim() && <small>{saved.fares[saved.zone]?.[key] !== undefined
            ? `Usamos el traslado que guardaste para ${saved.zone}. Puedes cambiarlo.`
            : "Aún no tienes un traslado guardado para esta zona y este recorrido."}</small>}
          {fareError && <p id="fare-error" role="alert">{fareError}</p>}
          <small>Déjalo en blanco si no lo conoces. Escribe 0 si el traslado es gratuito.</small>
        </>}
      </section>
    {error && <p role="alert">{error}</p>}
    </div>
    <div className={styles.summaryColumn}>
      <section className={styles.summary} aria-labelledby="summary-heading"><h2 id="summary-heading">Resumen de tu compra</h2>
        <small>Estimación con precios históricos. Los precios pueden haber cambiado y no confirmamos existencias. Consulta la fecha y la fuente en cada recorrido.</small>
        {fareError && <p>Corrige el importe del traslado para ver la estimación.</p>}
        {!result && !error && !fareError && <p>Ingresa un presupuesto y la cantidad de al menos un producto para ver la estimación.</p>}
        {summaryPlan && <><strong>{summaryPlan.stops.join(" → ")}</strong><PlanTotals plan={summaryPlan} isSelected={stops.length > 0} /></>}
        {result && <>
        {result.ambiguousStores.length > 0 && <p>Sucursales ambiguas en {result.ambiguousStores.join(", ")}. Se excluyeron esas tiendas.</p>}
        {result.missingIds.length > 0 && <p>Faltan referencias para {result.missingIds.map(id => label(variants.get(id)!)).join(", ")}.</p>}
        {stops.length > 0 && !selected && <p>El recorrido seleccionado no cubre la canasta completa usando todas sus paradas.</p>}
        {uncertain && !result.ranked.some(p => p.balance >= 0) && <p>Un recorrido sin traslado conocido podría ajustarse a tu presupuesto.</p>}
        {result.decision === "presupuesto-insuficiente" && !uncertain && <p>Las estimaciones de la canasta completa superan tu presupuesto.</p>}
        </>}
      </section>
    </div>
    {result && plans.length > 0 && <section className={styles.results}><h2>Detalle de los recorridos</h2>
      <div className={styles.plans}>{plans.map(p => <PlanCard key={JSON.stringify(p.stops)} plan={p} isSelected={stops.length > 0 && p === summaryPlan} best={p === result.best} />)}</div>
    </section>}
  </div>;
}
