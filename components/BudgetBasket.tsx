"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { latestReference } from "../app/productos/references.ts";
import { priceDates } from "../lib/price-dates.ts";
import { hoyEnGuatemala } from "../app/catalogo/validacion.ts";
import { planBudget } from "../lib/budget-planner.ts";
import { coverageMessage, routeOptions } from "../lib/route-options.ts";
import { type BasketChange, basketStorageKey, readBasket, writeBasket } from "../lib/saved-basket.ts";
import { currentQuotes, emptyFares, fareStorageKey, hasSavedFares, readFares, routeKey, locationKey, municipalities, selectLocation, writeFare, zonesFor } from "../lib/saved-fares.ts";
import type { SavedFares } from "../lib/saved-fares.ts";
import { storeNames } from "../lib/storefront.ts";
import { fechaCorta, formatoQ, leerPaquetes, leerTraslado } from "./formato.ts";
import styles from "../app/BudgetHome.module.css";

type Prices = Parameters<typeof planBudget>[2];
type Result = ReturnType<typeof planBudget>;
type Plan = Result["ranked"][number] | Result["unavailable"][number];
const label = (p: Prices[number]) => [p.name, p.brand, p.size, p.unit].join(" ");

function basketDates(prices: Prices, selected: Set<string>) {
  const branches = new Map<string, Set<string>>();
  const groups = new Map<string, Prices>();
  for (const price of prices) {
    if (selected.size && !selected.has(price.id)) continue;
    const storeBranches = branches.get(price.store) ?? new Set<string>();
    storeBranches.add(price.branch);
    branches.set(price.store, storeBranches);
    const key = JSON.stringify([price.id, price.store]);
    const group = groups.get(key) ?? [];
    group.push(price);
    groups.set(key, group);
  }
  const dates = [];
  for (const group of groups.values()) {
    const latest = latestReference(group);
    if (latest && branches.get(latest.store)?.size === 1) dates.push(latest.from);
  }
  return priceDates(dates, hoyEnGuatemala());
}

function PlanTotals({ plan, isSelected }: { plan: Plan; isSelected: boolean }) {
  return <>
    <p>Subtotal de productos <b>{formatoQ(plan.subtotal)}</b></p>
    {"total" in plan ? <>
      <p>Traslado <b>{formatoQ(plan.transport)}</b></p>
      <p className={styles.total}>Total estimado <b>{formatoQ(plan.total)}</b></p>
      <p className={styles.balance}>{plan.balance === 0 ? "Tu compra coincide exactamente con tu presupuesto." : <>{plan.balance > 0 ? "Te quedan" : "Te faltan"} <b>{formatoQ(Math.abs(plan.balance))}</b></>}</p>
    </> : <p>{isSelected ? "Ingresa el traslado para ver el total." : "Falta indicar el traslado de este recorrido. Selecciona sus tiendas para agregarlo."}</p>}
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

const saveFailure = "No pudimos guardar en este dispositivo. Tus datos durarán hasta que recargues la página.";
const clearFailure = "No pudimos borrar los datos guardados en este dispositivo.";

function usePendingWrites<T>() {
  const pending = useRef<T[]>([]);
  const [warning, setWarning] = useState("");
  function write(change: T, commit: (changes: T[]) => void, deleting: boolean, reset: boolean) {
    const changes = reset ? [change] : [...pending.current, change];
    try {
      commit(changes);
      pending.current = [];
      setWarning("");
    } catch {
      pending.current = changes;
      setWarning(previous => deleting || previous === clearFailure ? clearFailure : saveFailure);
    }
  }
  return { write, warning, setWarning };
}

export function BudgetBasket({ prices }: { prices: Prices }) {
  const [budget, setBudget] = useState("");
  const [quantities, setQuantities] = useState<Map<string, string>>(new Map());
  const [stops, setStops] = useState<string[]>([]);
  const [saved, setSaved] = useState(emptyFares);
  const [municipality, setMunicipality] = useState("");
  const [zone, setZone] = useState("");
  const [sessionQuotes, setSessionQuotes] = useState(new Map<string, string>());
  const [draft, setDraft] = useState<string | null>(null);
  const municipalitySelect = useRef<HTMLSelectElement>(null);
  const clearing = useRef<"basket" | "fares" | null>(null);
  const latestSaved = useRef(saved);
  const ids = useMemo(() => new Set(prices.map(p => p.id)), [prices]);
  const basketFieldEdited = useRef(false);
  const budgetInput = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const basketWrites = usePendingWrites<BasketChange | null>();
  const fareWrites = usePendingWrites<(latest: SavedFares) => SavedFares>();
  const location = locationKey(municipality, zone);
  const showFareStatus = Boolean(location) && draft === null && !fareWrites.warning;
  const key = routeKey(stops);
  const quotes = currentQuotes(saved, location, sessionQuotes, key, draft);

  const { setWarning: warnBasket } = basketWrites;
  const { setWarning: warnFares } = fareWrites;
  useEffect(() => {
    try {
      const restored = readFares(localStorage.getItem(fareStorageKey));
      const [town, area = ""] = restored.location.split(", ");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- El almacenamiento solo se lee tras montar.
      setSaved(restored);
      latestSaved.current = restored;
      setMunicipality(town);
      setZone(area);
    } catch { warnFares(saveFailure); }
    try {
      const basket = readBasket(localStorage.getItem(basketStorageKey), ids);
      setBudget(basket.budget === null ? "" : (basket.budget / 100).toFixed(2));
      setQuantities(new Map(Object.entries(basket.quantities).map(([id, n]) => [id, String(n)])));
      setStops(basket.stops);
    } catch { warnBasket(saveFailure); }
  }, [ids, warnBasket, warnFares]);

  function saveBasket(change: BasketChange | null, deleting = false) {
    if (clearing.current === "basket") return;
    basketWrites.write(change, edits => writeBasket(localStorage, ids, ...edits), deleting, change === null);
  }
  function persist(update: (latest: SavedFares) => SavedFares, deleting = false) {
    let next = update(latestSaved.current);
    const reset = update === emptyFares;
    fareWrites.write(update, edits => {
      if (reset) {
        localStorage.removeItem(fareStorageKey);
        return;
      }
      const stored = readFares(localStorage.getItem(fareStorageKey));
      next = edits.reduce((value, edit) => edit(value), stored);
      if (hasSavedFares(next)) localStorage.setItem(fareStorageKey, JSON.stringify(next));
      else localStorage.removeItem(fareStorageKey);
    }, deleting, reset);
    latestSaved.current = next;
    setSaved(next);
  }
  function finishEdit() {
    if (draft === null) return sessionQuotes;
    setDraft(null);
    if (location) {
      if (!draft.trim() || leerTraslado(draft).ok) persist(latest => writeFare(latest, location, key, draft), !draft.trim());
      return sessionQuotes;
    }
    const next = new Map(sessionQuotes);
    if (!draft.trim()) next.delete(key);
    else if (leerTraslado(draft).ok) next.set(key, draft);
    setSessionQuotes(next);
    return next;
  }
  function changeLocation(town: string, area: string) {
    const session = finishEdit();
    const next = locationKey(town, area);
    if (next) {
      persist(latest => selectLocation(latest, next, session));
      setSessionQuotes(new Map());
    }
    setMunicipality(town);
    setZone(area);
  }
  function changeStops(store: string, checked: boolean) {
    finishEdit();
    setStops(checked ? [...stops, store] : stops.filter(s => s !== store));
    saveBasket({ store, checked });
  }
  const variants = new Map(prices.map(p => [p.id, p]));
  const money = leerTraslado(budget);
  const basket = [];
  let error = "";
  const quantityErrors = new Map<string, string>();
  for (const [id, raw] of quantities) {
    if (!raw.trim()) continue;
    const n = leerPaquetes(raw);
    if (!n.ok) quantityErrors.set(id, n.mensaje);
    else if (n.paquetes) basket.push({ id, quantity: n.paquetes });
  }
  const observedDates = basketDates(prices, new Set(basket.map(item => item.id)));
  let fareError = "";
  const fares = [];
  for (const [route, raw] of quotes) {
    if (!raw.trim()) continue;
    const fare = leerTraslado(raw);
    if (fare.ok) fares.push({ stops: JSON.parse(route) as string[], cents: fare.centavos });
    else if (route === key) fareError = "Revisa el traslado del recorrido. " + fare.mensaje;
  }
  let result: Result | undefined;
  const invalid = Boolean(budget.trim() && !money.ok || quantityErrors.size || fareError);
  if (money.ok && basket.length && !invalid) {
    try { result = planBudget(money.centavos, basket, prices, fares); }
    catch { error = "No se pudo calcular la canasta con estas referencias y cantidades."; }
  }
  const { plans, selected, visible, more } = result ? routeOptions(result, stops) :
    { plans: [], selected: undefined, visible: [], more: [] };
  // Cada orden de visita tiene su propia tarifa. El subtotal es común al grupo de tiendas.
  const uncertain = money.ok && result && plans.some(plan => {
    if (plan.subtotal > money.centavos) return false;
    const orders = plan.stops.reduce((count, _, index) => count * (index + 1), 1);
    const quoted = result.ranked.filter(p => p.stops.length === plan.stops.length &&
      p.stops.every(store => plan.stops.includes(store)));
    return quoted.length < orders;
  });
  const summaryPlan = stops.length ? selected : plans[0];
  const cards = (items: Plan[]) => items.map(p => <PlanCard key={routeKey(p.stops)} plan={p} isSelected={p === selected} best={p === result?.best} />);
  const coverage = result && !selected && coverageMessage(result, stops, basket.map(p => p.id), prices);
  return <div className={styles.layout}>
    <div className={styles.inputs}>
      <section className={styles.card}>
        <h2>Presupuesto</h2>
        <div className={styles.budget}>
          <label htmlFor="basket-budget">Presupuesto (Q)</label>
          <span><b aria-hidden="true">Q</b><input ref={budgetInput} aria-invalid={Boolean(budget.trim() && !money.ok)} aria-describedby={budget.trim() && !money.ok ? "budget-error" : undefined}
            onBlur={() => {
              if (!basketFieldEdited.current) return;
              basketFieldEdited.current = false;
              if (!budget.trim()) saveBasket({ budget: null }, true);
              else if (money.ok) saveBasket({ budget: money.centavos });
            }} id="basket-budget" inputMode="decimal" placeholder="0.00" value={budget} onChange={e => { basketFieldEdited.current = true; setBudget(e.target.value); }} /></span>
        </div>
        {budget.trim() && !money.ok && <p id="budget-error" role="alert">{money.mensaje.replace("El traslado", "El presupuesto")}</p>}
        {basketWrites.warning ? <p role="status">{basketWrites.warning}</p> : <small>Guardamos tu canasta solo en este dispositivo.</small>}
        {(budget || [...quantities.values()].some(Boolean) || stops.length > 0 || basketWrites.warning === clearFailure) && <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => {
          finishEdit();
          clearing.current = "basket";
          budgetInput.current?.focus();
          clearing.current = null;
          basketFieldEdited.current = false;
          setBudget("");
          setQuantities(new Map());
          setStops([]);
          saveBasket(null, true);
        }}>Vaciar canasta</button>}
      </section>
      <section className={styles.card}>
        <h2>Productos</h2>
        <p>Indica cuántos paquetes quieres de cada presentación.</p>
        {[...variants.values()].map((p, i) => <div key={p.id}><label><span><b>{p.name}</b><small>{p.brand} · {p.size} {p.unit}</small></span>
          <input aria-label={`Cantidad de ${label(p)}`} inputMode="numeric" placeholder="0"
            aria-invalid={quantityErrors.has(p.id)} aria-describedby={quantityErrors.has(p.id) ? `quantity-error-${i}` : undefined}
            onBlur={e => {
              if (!basketFieldEdited.current) return;
              basketFieldEdited.current = false;
              const raw = e.target.value;
              const n = leerPaquetes(raw);
              if (!raw.trim()) saveBasket({ id: p.id, quantity: null }, true);
              else if (n.ok) saveBasket({ id: p.id, quantity: n.paquetes });
            }}
            value={quantities.get(p.id) ?? ""} onChange={e => { basketFieldEdited.current = true; setQuantities(new Map(quantities).set(p.id, e.target.value)); }} />
        </label>{quantityErrors.has(p.id) && <p id={`quantity-error-${i}`} role="alert">{quantityErrors.get(p.id)}</p>}</div>)}
      </section>
      <section className={styles.card}>
        <h2>Traslado</h2><p>Marca las tiendas en el orden de visita. Puedes comparar la canasta aunque desconozcas el traslado.</p>
        <label className={styles.zone}>Tu municipio
          <select ref={municipalitySelect} value={municipality} onChange={e => changeLocation(e.target.value, "")}>
            <option value="">Sin especificar</option>
            {municipalities.map(town => <option key={town}>{town}</option>)}
          </select>
        </label>
        {zonesFor(municipality).length > 0 && <label className={styles.zone}>Tu zona
          <select value={zone} onChange={e => changeLocation(municipality, e.target.value)}>
            <option value="">Sin especificar</option>
            {zonesFor(municipality).map(area => <option key={area}>{area}</option>)}
          </select>
        </label>}
        {fareWrites.warning ? <p role="status">{fareWrites.warning}</p> : <small>Si eliges tu zona, guardamos tu ubicación y tus traslados solo en este dispositivo.</small>}
        {(hasSavedFares(saved) || fareWrites.warning === clearFailure) && <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => {
          clearing.current = "fares";
          municipalitySelect.current?.focus();
          clearing.current = null;
          setDraft(null);
          setSessionQuotes(new Map());
          setMunicipality("");
          setZone("");
          persist(emptyFares, true);
        }}>Borrar ubicación y traslados guardados</button>}
        {storeNames.map(store => <label key={store}><input type="checkbox" checked={stops.includes(store)}
          onChange={e => changeStops(store, e.target.checked)} />{store}</label>)}
        {stops.length > 0 && <><strong>{stops.join(" → ")}</strong>
          <label className={styles.fare}>Traslado del recorrido (Q)<input aria-invalid={Boolean(fareError)} aria-describedby={[showFareStatus && "fare-status", fareError && "fare-error"].filter(Boolean).join(" ") || undefined} inputMode="decimal" value={quotes.get(key) ?? ""}
            onChange={e => setDraft(e.target.value)} onBlur={() => {
              if (!clearing.current && !fareError) finishEdit();
            }} placeholder="Desconocido" /></label>
          {showFareStatus && <small id="fare-status">{saved.fares[location]?.[key] !== undefined
            ? `Usamos el traslado que guardaste para ${location}. Puedes cambiarlo.`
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
        {observedDates && <p>{observedDates}</p>}
        {invalid && <p>Corrige los campos marcados para ver la estimación.</p>}
        {!result && !error && !invalid && <p>Ingresa un presupuesto y la cantidad de al menos un producto para ver la estimación.</p>}
        {summaryPlan && <><strong>{summaryPlan.stops.join(" → ")}</strong><PlanTotals plan={summaryPlan} isSelected={stops.length > 0} /></>}
        {result && <>
        {result.ambiguousStores.length > 0 && <p>Sucursales ambiguas en {result.ambiguousStores.join(", ")}. Se excluyeron esas tiendas.</p>}
        {result.missingIds.length > 0 && <p>Faltan referencias para {result.missingIds.map(id => variants.has(id) ? label(variants.get(id)!) : id).join(", ")}.</p>}
        {coverage && <p>{coverage}</p>}
        {uncertain && !result.ranked.some(p => p.balance >= 0) && <p>Un recorrido sin traslado conocido podría ajustarse a tu presupuesto.</p>}
        {result.decision === "presupuesto-insuficiente" && !uncertain && <p>Las estimaciones de la canasta completa superan tu presupuesto.</p>}
        </>}
      </section>
    </div>
    {result && plans.length > 0 && <section className={styles.results}><h2>Detalle de los recorridos</h2>
      {(expanded ? plans : visible).some(p => !("total" in p)) && <p>Los recorridos sin traslado se ordenan solo por el precio de los productos. El traslado puede cambiar cuál te conviene.</p>}
      <div className={styles.plans}>{cards(visible)}</div>
      {more.length > 0 && <details open={expanded} onToggle={e => setExpanded(e.currentTarget.open)}>
        <summary>Ver {more.length} {more.length === 1 ? "recorrido" : "recorridos"} más</summary>
        <div className={styles.plans}>{cards(more)}</div>
      </details>}
    </section>}
  </div>;
}
